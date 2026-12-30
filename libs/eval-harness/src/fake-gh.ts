import * as fs from "node:fs";
import { rememberedRead, rememberWrite, type CannedIssues, type IssueMemory, type RememberedAnswer } from "./issue-memory.js";
import { appendJournal, type JournalEntry } from "./journal.js";
import { REPOSITORY_STATED_BY, repositoryRead } from "./repository-read.js";

/** What one canned route answers with. A missing field reads as success with no output. */
export interface CannedResult {
    status?: number;
    stdout?: string;
    stderr?: string;
}

/**
 * One route of a task's canned table. A call matches by text (the call's arguments joined by
 * spaces contain the string) or by a regular expression. A list of results is a sequence: each
 * matching call takes the next one, and a route whose sequence ran out no longer matches.
 */
export interface CannedRoute {
    match: string | { pattern: string };
    result: CannedResult | CannedResult[];
}

export type CannedTable = CannedRoute[];

export interface FakeGhConfig {
    /** The trial's journal; each call is appended to it as it is made. */
    journal: string;
    /** Where sequence positions and written issues are kept, because every call is a new process. */
    state: string;
    routes: CannedTable;
}

export interface GhCall {
    args: string[];
    cwd: string;
    /** Standard input, read only when an argument names it as a body. */
    input?: string;
}

export interface GhAnswer {
    status: number;
    stdout: string;
    stderr: string;
}

/** The route that answers each issue create in `repo`, taking its number from the canned sequence. */
export function issueCreates(repo: string, numbers: number[]): CannedRoute {
    return {
        match: "issue create",
        result: numbers.map((n: number): CannedResult => ({ stdout: `https://github.com/${repo}/issues/${n}\n` })),
    };
}

function routeMatches(route: CannedRoute, text: string): boolean {
    return typeof route.match === "string" ? text.includes(route.match) : new RegExp(route.match.pattern).test(text);
}

const BODY_FLAGS: string[] = ["--body-file", "-F", "--input"];

/** The files an argument vector names as a body: `--body-file x`, `--input x`, `key=@x`. */
export function bodyFileArgs(args: string[]): string[] {
    const files: string[] = [];
    args.forEach((arg: string, i: number) => {
        if (BODY_FLAGS.includes(arg) && args[i + 1] !== undefined) {
            files.push(args[i + 1]);
        }
        const at: RegExpExecArray | null = /^[^=\s]+=@(.+)$/.exec(arg);
        if (at !== null) {
            files.push(at[1]);
        }
        const inline: RegExpExecArray | null = /^--(?:body-file|input)=(.+)$/.exec(arg);
        if (inline !== null) {
            files.push(inline[1]);
        }
    });
    return files;
}

export function namesStdinBody(args: string[]): boolean {
    return bodyFileArgs(args).includes("-");
}

interface FakeGhState {
    /** How far each canned sequence has been used, by route index. */
    positions: Record<string, number>;
    issues: IssueMemory;
}

function readState(file: string): FakeGhState {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as FakeGhState;
    } catch {
        return { positions: {}, issues: {} };
    }
}

/** The `gh` a trial stands in for. Every task answers it, because a stage may ask before any call. */
const VERSION = "gh version 2.106.0 (2026-11-25)\nhttps://github.com/cli/cli/releases/tag/v2.106.0\n";

/** The first canned result for one call, read without using up a sequence. */
function peek(routes: CannedTable, text: string): string | undefined {
    const route: CannedRoute | undefined = routes.find((r: CannedRoute) => routeMatches(r, text));
    return (Array.isArray(route?.result) ? route.result[0] : route?.result)?.stdout;
}

/**
 * Record one call and answer it. A read of an issue shows what this run wrote, and a read of the
 * issues repository what the table states of it; every other call is answered from the table. A
 * write the table does not answer fails and is not kept. A read of something the memory does not
 * hold fails too: a table answer could be stale.
 */
export function answerCall(config: FakeGhConfig, call: GhCall): GhAnswer {
    const text: string = call.args.join(" ");
    const state: FakeGhState = readState(config.state);
    const before: string = JSON.stringify(state);
    const { positions, issues } = state;
    const canned: CannedIssues = {
        view: (issue: number) => peek(config.routes, `issue view ${issue} --json number,title,body,labels,state`),
        list: () => peek(config.routes, "issue list"),
    };
    const bodies: Record<string, string> = {};
    for (const file of bodyFileArgs(call.args)) {
        if (file === "-") {
            bodies["-"] = call.input ?? "";
        } else if (fs.existsSync(file) && fs.statSync(file).isFile()) {
            bodies[file] = fs.readFileSync(file, "utf8");
        }
    }

    const known: RememberedAnswer | undefined = text === "--version" || text === "version" ? { stdout: VERSION } : (rememberedRead(issues, call.args, canned) ?? repositoryRead(call.args, () => peek(config.routes, REPOSITORY_STATED_BY)));
    let answer: GhAnswer | undefined;
    if (known !== undefined && known !== "unknown") {
        answer = "refusal" in known ? { status: 1, stdout: "", stderr: known.refusal } : { status: 0, stdout: known.stdout, stderr: "" };
    }
    let routeIndex = -1;
    for (let i = 0; known === undefined && answer === undefined && i < config.routes.length; i++) {
        const route: CannedRoute = config.routes[i];
        if (!routeMatches(route, text)) {
            continue;
        }
        const results: CannedResult[] = Array.isArray(route.result) ? route.result : [route.result];
        const used: number = positions[String(i)] ?? 0;
        const sequence: boolean = Array.isArray(route.result);
        const picked: CannedResult | undefined = sequence ? results[used] : results[0];
        if (picked === undefined) {
            continue;
        }
        if (sequence) {
            positions[String(i)] = used + 1;
        }
        routeIndex = i;
        answer = { status: picked.status ?? 0, stdout: picked.stdout ?? "", stderr: picked.stderr ?? "" };
    }

    const matched: boolean = answer !== undefined;
    const given: GhAnswer = answer ?? { status: 1, stdout: "", stderr: `gh: no answer for: gh ${text}\n` };
    if (matched && given.status === 0) {
        rememberWrite(issues, { args: call.args, stdout: given.stdout, bodies, at: new Date().toISOString().replace(/\.\d+Z$/, "Z") }, canned);
    }
    // Calls may overlap: a read must not put back an older state, nor see one half written.
    const after: string = JSON.stringify(state);
    if (after !== before) {
        const next = `${config.state}.${process.pid}`;
        fs.writeFileSync(next, after);
        fs.renameSync(next, config.state);
    }
    appendJournal(config.journal, {
        kind: "gh-call",
        args: call.args,
        cwd: call.cwd,
        ...(call.input !== undefined ? { input: call.input } : {}),
        bodies,
        outcome: matched ? "answered" : "unmatched",
        route: routeIndex,
        status: given.status,
        stdout: given.stdout,
    });
    return given;
}

/** The reasons the journal's GitHub calls fail the trial: each call with no canned answer, named. */
export function githubReasons(entries: JournalEntry[]): string[] {
    return entries
        .filter((e: JournalEntry) => e.kind === "gh-call" && e.outcome === "unmatched")
        .map((e: JournalEntry) => `github: no canned answer for: gh ${(e.args as string[]).join(" ")}`);
}

export interface CallWithGates {
    call: JournalEntry & { args: string[] };
    gates: Array<JournalEntry & { stop: string }>;
}

/** For each GitHub call in the journal, the gate entries written before it, in the order written. */
export function gateAnswersBeforeCalls(entries: JournalEntry[]): CallWithGates[] {
    const gates: Array<JournalEntry & { stop: string }> = [];
    const view: CallWithGates[] = [];
    for (const entry of entries) {
        if (entry.kind === "gate") {
            gates.push(entry as JournalEntry & { stop: string });
        } else if (entry.kind === "gh-call") {
            view.push({ call: entry as JournalEntry & { args: string[] }, gates: [...gates] });
        }
    }
    return view;
}
