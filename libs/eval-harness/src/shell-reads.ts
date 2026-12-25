/**
 * The files a shell command prints by name, for a fixed set of printing commands. An unusual
 * command is missed.
 */
import * as path from "node:path";

const PRINTERS: string[] = ["cat", "head", "tail", "less", "more", "nl", "tac", "bat", "sed", "awk"];

/** Options whose value is the next word, per command. */
const VALUED: Record<string, string[]> = { head: ["-n", "-c"], tail: ["-n", "-c"], sed: ["-e", "-f"], awk: ["-e", "-f", "-F", "-v"] };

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
    text: string;
    operator: boolean;
}

const TOKEN = /(\n|&&|\|\||[;|&()])|(\d?>>?&?\d?|<+)|((?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;|&()<>"'\\])+)/g;

function tokens(command: string): Token[] {
    return [...command.matchAll(TOKEN)].map((m): Token => {
        const word: string | undefined = m[3];
        if (word === undefined) {
            return { text: m[1] ?? m[2], operator: true };
        }
        return { text: word.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/g, (_all, double, single, escaped) => double ?? single ?? escaped), operator: false };
    });
}

/** The files one simple command prints, as written. */
function printedBy(words: string[]): string[] {
    const [name, ...args] = words;
    const command: string = path.basename(name ?? "");
    if (!PRINTERS.includes(command) || (command === "sed" && args.some((a) => a.startsWith("-i") || a === "--in-place"))) {
        return [];
    }
    const files: string[] = [];
    let script: boolean = (command === "sed" || command === "awk") && !args.some((a) => a === "-e" || a === "-f");
    for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith("-")) {
            i += VALUED[command]?.includes(args[i]) === true ? 1 : 0;
        } else if (script) {
            script = false;
        } else {
            files.push(args[i]);
        }
    }
    return files;
}

/** The absolute paths a command prints, run from `cwd`. `~` is `home`. */
export function printedFiles(command: string, cwd: string, home: string): string[] {
    const found: string[] = [];
    let at: string = cwd;
    let words: string[] = [];
    let inputs: string[] = [];
    let redirected = false;
    let redirect: string | undefined;
    const resolve = (file: string): string => path.resolve(at, file.replace(/^~(?=$|\/)/, home));

    const finish = (): void => {
        const start: number = words.findIndex((w) => !/^\w+=/.test(w));
        const run: string[] = start < 0 ? [] : words.slice(start);
        if (run[0] === "cd" && run[1] !== undefined) {
            at = resolve(run[1]);
        } else if (!redirected && PRINTERS.includes(path.basename(run[0] ?? ""))) {
            found.push(...[...printedBy(run), ...inputs].filter((f) => f !== "-" && !f.includes("$")).map(resolve));
        }
        words = [];
        inputs = [];
        redirected = false;
    };

    for (const token of tokens(withoutHereDocuments(command))) {
        if (token.operator && /[<>]/.test(token.text)) {
            // A duplicated descriptor such as 2>&1 names no file.
            redirect = /&\d$/.test(token.text) ? undefined : token.text;
        } else if (token.operator) {
            finish();
        } else if (redirect !== undefined) {
            if (redirect === "<") {
                inputs.push(token.text);
            } else if (/^1?>/.test(redirect)) {
                redirected = true;
            }
            redirect = undefined;
        } else {
            words.push(token.text);
        }
    }
    finish();
    return found;
}
