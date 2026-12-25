/**
 * The instruction and project text that reached the model in one trial, in the order it was first
 * read, named so that two trials' lists can be compared.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { printedFiles } from "./shell-reads.js";

export interface FileRead {
    name: string;
    how: "stage" | "skill" | "agent" | "read" | "shell";
    /** True when only an agent's conversation read it first. */
    subagent: boolean;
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

/** What one tool call loads, as names, with how. */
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
    if (block.name === "Bash" && typeof args.command === "string") {
        return printedFiles(args.command, input.repo, input.home).map((file: string): [string, FileRead["how"]] => [nameOf(file), "shell"]);
    }
    return [];
}

/** Null when the stage made no response, so that nothing can be said about what it read. */
export function readFilesRead(input: FilesReadInput): FileRead[] | null {
    const messages = input.messages as Message[];
    if (!messages.some((m) => m.type === "assistant")) {
        return null;
    }
    const failed: Set<string | undefined> = new Set(
        messages.flatMap((m) => blocks(m).filter((b) => b.type === "tool_result" && b.is_error === true).map((b) => b.tool_use_id)),
    );
    const list: Map<string, FileRead> = new Map();
    const add = (name: string, how: FileRead["how"], subagent: boolean): void => {
        if (!list.has(name)) {
            list.set(name, { name, how, subagent });
        }
    };
    const stage: string | undefined = /^\/([\w.-]+)/.exec(input.invocation)?.[1];
    if (stage !== undefined) {
        add(component(input.checkout, "command", stage, [`commands/${stage}.md`]), "stage", false);
    }
    const nameOf = namer(input);
    for (const message of messages.filter((m) => m.type === "assistant")) {
        for (const block of blocks(message).filter((b) => b.type === "tool_use" && !failed.has(b.id))) {
            for (const [name, how] of loaded(block, input, nameOf)) {
                add(name, how, typeof message.parent_tool_use_id === "string");
            }
        }
    }
    return [...list.values()];
}
