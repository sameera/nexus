/**
 * The files a shell command prints by name. This reads the common shapes a stage writes, not the
 * shell language: literal `NAME=value` assignments, `for NAME in <words>` loops, `cd`, groups,
 * pipelines and redirections, over a fixed set of printing commands.
 *
 * What it still misses or assumes:
 * - An unusual printing command (`python`, `xargs cat`, `grep`, `git show`) is missed.
 * - A variable set any other way (a command's output, `read`, a function's argument, `${NAME:-x}`)
 *   stays in the name, and the file is marked unresolved.
 * - A glob is resolved only when its loop echoes the variable, so that the output names each file.
 *   Any other glob stays in the name, and the file is marked unresolved.
 * - A print behind `&&`, `||` or `if` is taken to have run, and a function's body to have run once.
 * - A print whose error text is discarded may have failed, and is marked unconfirmed.
 */
import * as path from "node:path";

const PRINTERS: string[] = ["cat", "head", "tail", "less", "more", "nl", "tac", "bat", "sed", "awk"];

/** Options whose value is the next word, per command. */
const VALUED: Record<string, string[]> = { head: ["-n", "-c"], tail: ["-n", "-c"], sed: ["-e", "-f"], awk: ["-e", "-f", "-F", "-v"] };

/** Words that may stand before a command. */
const LEADING: string[] = ["do", "then", "else", "if", "elif", "while", "until", "!", "time"];

/** Why an entry cannot be relied on: its name holds a variable or a glob, or its print may have failed unseen. */
export type Uncertainty = "unresolved" | "unconfirmed";

export interface PrintedFile {
    /** The absolute path. An unresolved one still holds its variable or glob. */
    path: string;
    uncertain?: Uncertainty;
}

export interface ShellRun {
    command: string;
    cwd: string;
    /** What `~` stands for. */
    home: string;
    /** What the command showed, with its error text. */
    output: string;
}

export interface ShellReads {
    files: PrintedFile[];
    /** The directory the command ended in. */
    cwd: string;
}

/** Drop each here-document's body: it is text the command is given, not commands. */
function withoutHereDocuments(command: string): string {
    const kept: string[] = [];
    let until: string | undefined;
    for (const line of command.split("\n")) {
        if (until !== undefined) {
            until = line.trim() === until ? undefined : until;
            continue;
        }
        until = /(?<!<)<<-?\s*["']?([A-Za-z_]\w*)/.exec(line)?.[1];
        kept.push(line);
    }
    return kept.join("\n");
}

interface Token {
    /** A word as written, with its quotes. */
    text: string;
    operator: boolean;
}

const TOKEN = /(?<![^\s;|&()])#[^\n]*|(\n|&&|\|\||[;|&()])|(\d?>>?&?\d?|<+)|((?:"(?:\\.|[^"\\])*"|'[^']*'|\\[^]|[^\s;|&()<>"'\\])+)/g;

function tokens(command: string): Token[] {
    return [...command.matchAll(TOKEN)]
        .filter((m) => m[1] !== undefined || m[2] !== undefined || (m[3] !== undefined && m[3] !== "\\\n"))
        .map((m): Token => ({ text: m[1] ?? m[2] ?? m[3], operator: m[3] === undefined }));
}

interface Word {
    text: string;
    /** It still holds a variable or a glob. */
    unresolved: boolean;
}

type Variables = Map<string, Word>;

const PART = /"((?:\\.|[^"\\])*)"|'([^']*)'|\\([^])|([^"'\\]+)/g;

/** A word as the shell would pass it on, as far as the known variables say. */
function expand(raw: string, variables: Variables): Word {
    let unresolved = false;
    const substitute = (text: string, quoted: boolean): string => {
        const replaced: string = text.replace(/\$(?:\{(\w+)\}|(\w+))?/g, (all: string, braced?: string, bare?: string): string => {
            const value: Word | undefined = variables.get(braced ?? bare ?? "");
            // An unquoted value of several words is several arguments, which this does not split.
            if (value === undefined || (!quoted && /\s/.test(value.text))) {
                unresolved = true;
                return all;
            }
            unresolved ||= value.unresolved;
            return value.text;
        });
        unresolved ||= !quoted && /[*?[]/.test(text);
        return replaced;
    };
    const text: string = raw.replace(PART, (_all: string, double?: string, single?: string, escaped?: string, bare?: string): string => {
        if (double !== undefined) {
            return substitute(double, true).replace(/\\(["\\$`])/g, "$1");
        }
        return single ?? escaped ?? substitute(bare ?? "", false);
    });
    return { text, unresolved };
}

/** The files one simple command prints, as written. */
function printedBy(words: Word[]): Word[] {
    const [name, ...args] = words;
    const command: string = path.basename(name?.text ?? "");
    if (!PRINTERS.includes(command) || (command === "sed" && args.some((a) => a.text.startsWith("-i") || a.text === "--in-place"))) {
        return [];
    }
    const files: Word[] = [];
    let script: boolean = (command === "sed" || command === "awk") && !args.some((a) => a.text === "-e" || a.text === "-f");
    for (let i = 0; i < args.length; i++) {
        if (args[i].text.startsWith("-")) {
            i += VALUED[command]?.includes(args[i].text) === true ? 1 : 0;
        } else if (script) {
            script = false;
        } else {
            files.push(args[i]);
        }
    }
    return files;
}

const FAILED = /^\w+: (?:can't read |cannot open |error reading )?['"‘]?(.+?)['"’]?(?: for reading)?: (?:No such file or directory|Is a directory|Permission denied)$/gm;

function escapeRegExp(text: string): string {
    return text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

/** The files a loop's glob stood for, from the lines its body echoed about each one. */
function namedByEcho(body: Token[], variable: string, glob: string, variables: Variables, output: string): string[] {
    const mark = "\u0000";
    const marked: Variables = new Map([...variables, [variable, { text: mark, unresolved: false }]]);
    const pattern: string = escapeRegExp(glob).replace(/\\\*/g, "[^/\\n]*").replace(/\\\?/g, "[^/\\n]");
    for (let i = 0; i < body.length; i++) {
        if (body[i].operator || body[i].text !== "echo") {
            continue;
        }
        const end: number = body.findIndex((t, at) => at > i && t.operator);
        const line: string = body
            .slice(i + 1, end < 0 ? body.length : end)
            .map((t) => expand(t.text, marked).text)
            .join(" ");
        if (line.split(mark).length === 2) {
            const [before, after] = line.split(mark).map(escapeRegExp);
            return [...output.matchAll(new RegExp(`^${before}(${pattern})${after}$`, "gm"))].map((m) => m[1]);
        }
    }
    return [];
}

/** Where the block opened before `from` closes, at the words that open and close one. */
function closing(all: Token[], from: number, open: string, close: string): number {
    let depth = 1;
    for (let i = from; i < all.length; i++) {
        const starts: boolean = i === 0 || all[i - 1].operator || LEADING.includes(all[i - 1].text) || all[i - 1].text === "{";
        if (all[i].operator || !starts) {
            continue;
        }
        depth += all[i].text === open ? 1 : all[i].text === close ? -1 : 0;
        if (depth === 0) {
            return i;
        }
    }
    return all.length;
}

/** The files a command prints, and the directory it ends in. */
export function printedFiles({ command, cwd, home, output }: ShellRun): ShellReads {
    const failed: Set<string> = new Set([...output.matchAll(FAILED)].map((m) => m[1]));
    const variables: Variables = new Map();
    let at: string = cwd;
    const resolve = (file: string): string => path.resolve(at, file.replace(/^~(?=$|\/)/, home));

    const run = (all: Token[]): PrintedFile[] => {
        const found: PrintedFile[] = [];
        /** What the pipeline so far prints; a redirection at its end takes it all. */
        let pipeline: PrintedFile[] = [];
        let words: string[] = [];
        let inputs: string[] = [];
        let redirected = false;
        let silenced = false;
        let redirect: string | undefined;
        const outer: string[] = [];

        const finishCommand = (): void => {
            const start: number = words.findIndex((w) => !LEADING.includes(w) && !/^\w+=/.test(w));
            if (start < 0) {
                for (const word of words.filter((w) => !LEADING.includes(w))) {
                    const equals: number = word.indexOf("=");
                    const value: Word = expand(word.slice(equals + 1), variables);
                    // A value not known is left out, so that the name keeps the variable's own.
                    if (value.text.includes("$")) {
                        variables.delete(word.slice(0, equals));
                    } else {
                        variables.set(word.slice(0, equals), value);
                    }
                }
            } else {
                const simple: Word[] = words.slice(start).map((w) => expand(w, variables));
                if (simple[0].text === "cd" && simple[1] !== undefined) {
                    at = simple[1].unresolved ? at : resolve(simple[1].text);
                } else if (PRINTERS.includes(path.basename(simple[0].text))) {
                    const files: Word[] = [...printedBy(simple), ...inputs.map((f) => expand(f, variables))];
                    pipeline.push(
                        ...files
                            .filter((f) => f.text !== "-" && !failed.has(f.text))
                            .map((f): PrintedFile => {
                                const uncertain: Uncertainty | undefined = f.unresolved ? "unresolved" : silenced ? "unconfirmed" : undefined;
                                return { path: resolve(f.text), ...(uncertain !== undefined ? { uncertain } : {}) };
                            }),
                    );
                }
            }
            words = [];
            inputs = [];
            silenced = false;
        };
        const finishPipeline = (): void => {
            finishCommand();
            found.push(...(redirected ? [] : pipeline));
            pipeline = [];
            redirected = false;
        };

        for (let i = 0; i < all.length; i++) {
            const { text, operator } = all[i];
            const first: boolean = words.every((w) => LEADING.includes(w));
            if (operator && /[<>]/.test(text)) {
                // A duplicated descriptor such as 2>&1 names no file.
                redirect = /&\d$/.test(text) ? undefined : text;
            } else if (operator && text === "|") {
                finishCommand();
                pipeline = redirected ? [] : pipeline;
                redirected = false;
            } else if (operator) {
                finishPipeline();
                // A subshell's directory ends with it.
                if (text === "(") {
                    outer.push(at);
                } else if (text === ")") {
                    at = outer.pop() ?? at;
                }
            } else if (redirect !== undefined) {
                if (redirect === "<") {
                    inputs.push(text);
                } else if (/^1?>/.test(redirect)) {
                    redirected = true;
                } else if (redirect.startsWith("2>") && text === "/dev/null") {
                    silenced = true;
                }
                redirect = undefined;
            } else if (first && text === "for" && all[i + 2]?.text === "in") {
                const open: number = all.findIndex((t, n) => n > i && !t.operator && t.text === "do" && all[n - 1].operator);
                if (open < 0) {
                    break;
                }
                const end: number = closing(all, open + 1, "do", "done");
                pipeline.push(...loop(all[i + 1].text, all.slice(i + 3, open), all.slice(open + 1, end)));
                words = [];
                i = end;
            } else if (first && text === "{") {
                const end: number = closing(all, i + 1, "{", "}");
                pipeline.push(...run(all.slice(i + 1, end)));
                words = [];
                i = end;
            } else {
                words.push(text);
            }
        }
        finishPipeline();
        return found;
    };

    const loop = (variable: string, list: Token[], body: Token[]): PrintedFile[] => {
        // Anything but plain words, such as a command's output, leaves the variable unknown.
        const plain: boolean = list.every((t) => !t.operator || /^[;\n]$/.test(t.text));
        const words: Word[] = plain ? list.filter((t) => !t.operator).map((t) => expand(t.text, variables)) : [];
        const values: Array<Word | undefined> = words.flatMap((word): Word[] => {
            const named: string[] = word.unresolved && !word.text.includes("$") ? namedByEcho(body, variable, word.text, variables, output) : [];
            return named.length > 0 ? named.map((text) => ({ text, unresolved: false })) : [word];
        });
        return (plain ? values : [undefined]).flatMap((value) => {
            if (value === undefined) {
                variables.delete(variable);
            } else {
                variables.set(variable, value);
            }
            return run(body);
        });
    };

    const files: PrintedFile[] = run(tokens(withoutHereDocuments(command)));
    return { files, cwd: at };
}
