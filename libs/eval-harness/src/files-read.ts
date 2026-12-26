/**
 * The instruction and project text that reached the model in one trial, in the order it was first
 * read, named so that two trials' lists can be compared.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { printedFiles, type ShellReads, type Uncertainty } from "./shell-reads.js";

export interface FileRead {
    name: string;
    how: "stage" | "skill" | "agent" | "read" | "shell";
    /** True when only an agent's conversation read it first. */
    subagent: boolean;
    /** Set when the name or the read is not certain; `shell-reads.ts` states when. */
    uncertain?: Uncertainty;
}

export interface FilesReadInput {
    messages: readonly unknown[];
    invocation: string;
    /** The trial's scratch repository, configuration directory and home. */
    repo: string;
    config: string;
    home: string;
    checkout: string;
}

interface Block {
    type?: string;
    id?: string;
    name?: string;
    input?: Record<string, unknown>;
    tool_use_id?: string;
    is_error?: boolean;
    content?: unknown;
}

interface Message {
    type?: string;
    parent_tool_use_id?: string | null;
    message?: { content?: unknown };
}

function blocks(message: Message): Block[] {
    return Array.isArray(message.message?.content) ? (message.message.content as Block[]) : [];
}

function real(dir: string): string {
    return fs.existsSync(dir) ? fs.realpathSync(dir) : dir;
}

/** A component file by its place in the component tree, a scratch file by its place in the scratch repository. */
function namer(input: FilesReadInput): (file: string) => string {
    const places: Array<[string, string]> = [
        [path.join(input.checkout, "components"), ""],
        [input.config, ""],
        [input.repo, ""],
        [input.home, "~"],
        [input.checkout, "checkout"],
    ];
    const roots: Array<[string, string]> = places.flatMap(([dir, prefix]): Array<[string, string]> => [...new Set([path.resolve(dir), real(dir)])].map((root): [string, string] => [root, prefix]));
    return (file: string): string => {
        for (const [root, prefix] of roots) {
            const rel: string = path.relative(root, file);
            if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
                return path.posix.join(prefix, rel.split(path.sep).join("/"));
            }
        }
        return file;
    };
}

/** The first of these component files that the checkout holds, else the name under its kind. */
function component(checkout: string, kind: string, name: string, candidates: string[]): string {
    return candidates.find((c: string) => fs.existsSync(path.join(checkout, "components", c))) ?? `${kind}:${name}`;
}

/** What one tool call other than a shell command loads, as names, with how. */
function loaded(block: Block, input: FilesReadInput, nameOf: (file: string) => string): Array<[string, FileRead["how"]]> {
    const args: Record<string, unknown> = block.input ?? {};
    if (block.name === "Skill" && typeof args.skill === "string") {
        return [[component(input.checkout, "skill", args.skill, [`skills/${args.skill}/SKILL.md`, `commands/${args.skill}.md`]), "skill"]];
    }
    if ((block.name === "Agent" || block.name === "Task") && typeof args.subagent_type === "string") {
        return [[component(input.checkout, "agent", args.subagent_type, [`agents/${args.subagent_type}.md`]), "agent"]];
    }
    if (block.name === "Read" && typeof args.file_path === "string") {
        return [[nameOf(path.resolve(input.repo, args.file_path)), "read"]];
    }
    return [];
}

/** The run folder's name is the stage's own choice, so it differs between two trials of one task. */
const RUN_FOLDER = /^(\.nexus\/tmp\/planning\/)([^/$*?[]+)(?=\/)/;

/** Gives each run folder a fixed name: `<run>`, then `<run-2>` for the next one the trial read from. */
function runFolderNamer(): (name: string) => string {
    const seen: string[] = [];
    return (name: string): string =>
        name.replace(RUN_FOLDER, (_all: string, root: string, folder: string): string => {
            if (!seen.includes(folder)) {
                seen.push(folder);
            }
            const at: number = seen.indexOf(folder) + 1;
            return `${root}${at === 1 ? "<run>" : `<run-${at}>`}`;
        });
}

function textOf(content: unknown): string {
    if (typeof content === "string") {
        return content;
    }
    return Array.isArray(content) ? (content as Array<{ text?: string }>).map((b) => b.text ?? "").join("\n") : "";
}

/** A failed shell command that did run opens with its exit code; one that was refused does not. */
const RAN = /^Exit code \d+/;

/** Null when the stage made no response, so that nothing can be said about what it read. */
export function readFilesRead(input: FilesReadInput): FileRead[] | null {
    const messages = input.messages as Message[];
    if (!messages.some((m) => m.type === "assistant")) {
        return null;
    }
    const results: Map<string | undefined, Block> = new Map(messages.flatMap((m) => blocks(m).filter((b) => b.type === "tool_result")).map((b) => [b.tool_use_id, b]));
    const list: Map<string, FileRead> = new Map();
    const runFolder = runFolderNamer();
    const add = (raw: string, how: FileRead["how"], subagent: boolean, uncertain?: Uncertainty): void => {
        const name: string = runFolder(raw);
        const earlier: FileRead | undefined = list.get(name);
        if (earlier === undefined) {
            list.set(name, { name, how, subagent, ...(uncertain !== undefined ? { uncertain } : {}) });
        } else if (uncertain === undefined && earlier.uncertain !== undefined) {
            // The file was certainly read now, so this is the first reading that is known.
            list.delete(name);
            list.set(name, { name, how, subagent });
        }
    };
    const stage: string | undefined = /^\/([\w.-]+)/.exec(input.invocation)?.[1];
    if (stage !== undefined) {
        add(component(input.checkout, "command", stage, [`commands/${stage}.md`]), "stage", false);
    }
    const nameOf = namer(input);
    // Only the stage's own shell keeps its directory from one command to the next.
    let cwd: string = input.repo;
    for (const message of messages.filter((m) => m.type === "assistant")) {
        const subagent: boolean = typeof message.parent_tool_use_id === "string";
        for (const block of blocks(message).filter((b) => b.type === "tool_use")) {
            const result: Block | undefined = results.get(block.id);
            const failed: boolean = result?.is_error === true;
            const output: string = textOf(result?.content);
            if (block.name === "Bash" && typeof block.input?.command === "string" && (!failed || RAN.test(output))) {
                const reads: ShellReads = printedFiles({ command: block.input.command, cwd: subagent ? input.repo : cwd, home: input.home, output });
                reads.files.forEach((file) => add(nameOf(file.path), "shell", subagent, file.uncertain));
                cwd = subagent || failed ? cwd : reads.cwd;
            } else if (!failed) {
                loaded(block, input, nameOf).forEach(([name, how]) => add(name, how, subagent));
            }
        }
    }
    return [...list.values()];
}
