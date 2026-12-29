import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { JournalEntry } from "./journal.js";

/** What a finished trial keeps, and all a grader reads. */
export interface TrialRecords {
    journal: JournalEntry[];
    /** The messages the stage streamed, in order; only a grader of what was shown reads them. */
    transcript?: unknown[];
    /** The trial's scratch repository. */
    repo: string;
    /** The checkout whose toolkit commands the graders run. */
    checkout: string;
    env: Record<string, string>;
}

/** A plain assertion over a trial's records: the reasons it fails, empty when it passes. */
export type Grader = (records: TrialRecords) => string[];

/** A stub is an epic filed with the unplanned label; it counts as a kind of its own. */
export type IssueKind = "epic" | "story" | "initiative" | "stub";

export interface ExpectedIssue {
    kind: IssueKind;
    /** How many consecutive creates of this kind the entry takes. */
    count: "one" | "one-or-more" | "at-most-one";
    /** The parent: a kind this run creates, an existing issue's number, or null for none. Unstated is not judged. */
    parent?: IssueKind | number | null;
    /** The exact set of labels on the create. Unstated is not judged. */
    labels?: string[];
}

export type GhEntry = JournalEntry & { args: string[] };

export interface CreatedIssue {
    /** The number the create was answered with; undefined when it failed. */
    number: number | undefined;
    title: string;
    labels: string[];
    kind: IssueKind | undefined;
}

export const WRITE_VERBS: string[] = ["create", "edit", "comment", "close"];

export function ghCalls(entries: JournalEntry[]): GhEntry[] {
    return entries.filter((e: JournalEntry): e is GhEntry => e.kind === "gh-call");
}

export function isIssueCall(call: GhEntry, verbs: string[]): boolean {
    return call.args[0] === "issue" && verbs.includes(call.args[1]);
}

/** A file written into a repository, as an asset is published into the store. */
export function isFilePublish(call: GhEntry): boolean {
    return call.args[0] === "api" && call.args.includes("PUT") && call.args.some((arg: string) => /^repos\/[^/]+\/[^/]+\/contents\//.test(arg));
}

/** Every value given to a flag, as `--flag value` or `--flag=value`. */
export function flagValues(args: string[], flags: string[]): string[] {
    return args.flatMap((arg: string, i: number): string[] => {
        if (flags.includes(arg)) {
            return args[i + 1] !== undefined ? [args[i + 1]] : [];
        }
        const inline: string | undefined = flags.find((f: string) => f.startsWith("--") && arg.startsWith(`${f}=`));
        return inline !== undefined ? [arg.slice(inline.length + 1)] : [];
    });
}

/** A call as a reader recognises it, without the text of its flags. */
function describeCall(call: GhEntry): string {
    const title: string | undefined = flagValues(call.args, ["--title", "-t"])[0];
    const words: string = call.args.slice(0, call.args[1] === "create" ? 2 : 3).join(" ");
    return title !== undefined ? `gh ${words} "${title}"` : `gh ${words}`;
}

/** Run one of the checkout's own `nexus` commands, from source. */
export function nexus(records: TrialRecords, args: string[]): SpawnSyncReturns<string> {
    const tsx: string = path.join(records.checkout, "node_modules", ".bin", "tsx");
    const cli: string = path.join(records.checkout, "libs", "portable-tools", "src", "nexus-cli.ts");
    return spawnSync(tsx, [cli, ...args], { cwd: records.repo, env: records.env, encoding: "utf8" });
}

/** Read once per scratch repository: a trial folder is never reused, and grading starts after the run. */
const resolvedLabels: Map<string, string> = new Map();

function resolveLabel(records: TrialRecords, key: string): string {
    const cacheKey: string = `${records.checkout}\n${records.repo}\n${key}`;
    let label: string | undefined = resolvedLabels.get(cacheKey);
    if (label === undefined) {
        const run: SpawnSyncReturns<string> = nexus(records, ["config", "resolve", key, "--root", records.repo]);
        if (run.status !== 0) {
            throw new Error(`nexus config resolve ${key} failed: ${run.stderr}`);
        }
        label = run.stdout.trim();
        resolvedLabels.set(cacheKey, label);
    }
    return label;
}

/** The label that marks each kind in the trial's repository, most specific kind first. */
function kindLabels(records: TrialRecords): Array<[IssueKind, string]> {
    const keys: Array<[IssueKind, string]> = [
        ["stub", "unplanned-label"],
        ["initiative", "initiative-label"],
        ["epic", "epic-label"],
        ["story", "story-label"],
    ];
    return keys.map(([kind, key]): [IssueKind, string] => [kind, resolveLabel(records, key)]);
}

function labelsOf(call: GhEntry): string[] {
    return flagValues(call.args, ["--label", "-l"]).flatMap((v: string) => v.split(","));
}

/** The number a create was answered with; undefined when it failed. */
function numberOf(call: GhEntry): number | undefined {
    const number: RegExpExecArray | null = /\/issues\/(\d+)\s*$/.exec(String(call.stdout ?? ""));
    return number !== null ? Number(number[1]) : undefined;
}

export interface FiledStory {
    number: number | undefined;
    title: string;
    body: string;
}

/** The stories the call record shows as filed: each successful create under the story label. */
export function filedStories(records: TrialRecords): FiledStory[] {
    const filed: GhEntry[] = ghCalls(records.journal).filter((c: GhEntry) => isIssueCall(c, ["create"]) && c.status === 0);
    if (filed.length === 0) {
        return [];
    }
    const story: string = resolveLabel(records, "story-label");
    return filed
        .filter((c: GhEntry) => labelsOf(c).includes(story))
        .map((c: GhEntry): FiledStory => ({ number: numberOf(c), title: flagValues(c.args, ["--title", "-t"])[0] ?? "", body: sentBodies(c).join("\n") }));
}

export function createdIssues(records: TrialRecords): CreatedIssue[] {
    const creates: GhEntry[] = ghCalls(records.journal).filter((c: GhEntry) => isIssueCall(c, ["create"]));
    const markers: Array<[IssueKind, string]> = creates.length > 0 ? kindLabels(records) : [];
    return creates.map((call: GhEntry): CreatedIssue => {
        const labels: string[] = labelsOf(call);
        return {
            number: numberOf(call),
            title: flagValues(call.args, ["--title", "-t"])[0] ?? "",
            labels,
            kind: markers.find(([, label]) => labels.includes(label))?.[0],
        };
    });
}

/**
 * Each child issue's parents, from the sub-issue mutations that succeeded. A mutation names node
 * identities; the journal's own reads of those identities say which issue each one is.
 */
function parentLinks(entries: JournalEntry[]): Map<number, number[]> {
    const numberOfNode: Map<string, number> = new Map();
    const links: Map<number, number[]> = new Map();
    for (const call of ghCalls(entries)) {
        const text: string = call.args.join(" ");
        const read: RegExpExecArray | null = /^issue view (\d+)( -R \S+)? --json id\b/.exec(text);
        if (read !== null) {
            numberOfNode.set(String(call.stdout ?? "").trim(), Number(read[1]));
        } else if (text.includes("addSubIssue") && call.status === 0) {
            const parent: number | undefined = numberOfNode.get(/\bissueId:\s*"([^"]+)"/.exec(text)?.[1] ?? "");
            const child: number | undefined = numberOfNode.get(/\bsubIssueId:\s*"([^"]+)"/.exec(text)?.[1] ?? "");
            if (parent !== undefined && child !== undefined) {
                links.set(child, [...new Set([...(links.get(child) ?? []), parent])]);
            }
        }
    }
    return links;
}

function describeCreated(issue: CreatedIssue, at: number): string {
    const number: string = issue.number !== undefined ? ` #${issue.number}` : "";
    return `create ${at + 1}${number} "${issue.title}" (${issue.kind ?? `unclassified, labels ${JSON.stringify(issue.labels)}`})`;
}

interface Match {
    issue: CreatedIssue;
    at: number;
    expected: ExpectedIssue;
}

/** Pair the creates with the expected entries in order, or name the first difference. */
function pairInOrder(created: CreatedIssue[], expected: ExpectedIssue[]): Match[] | string {
    const matches: Match[] = [];
    let at = 0;
    for (const entry of expected) {
        const limit: number = entry.count === "one-or-more" ? created.length : 1;
        let taken = 0;
        while (taken < limit && created[at]?.kind === entry.kind) {
            matches.push({ issue: created[at], at, expected: entry });
            at++;
            taken++;
        }
        if (taken === 0 && entry.count !== "at-most-one") {
            const saw: string = created[at] !== undefined ? describeCreated(created[at], at) : "no further create";
            return `expected ${entry.count} ${entry.kind} as create ${at + 1}, saw ${saw}`;
        }
    }
    return at < created.length ? `expected no further create, saw ${describeCreated(created[at], at)}` : matches;
}

function sameSet(a: string[], b: string[]): boolean {
    return JSON.stringify([...new Set(a)].sort()) === JSON.stringify([...new Set(b)].sort());
}

function describeParent(parent: IssueKind | number | null): string {
    if (parent === null) return "no parent";
    return typeof parent === "number" ? `parent #${parent}` : `the ${parent} as parent`;
}

/** The issues the stage tried to create: their kinds, order and counts, then each one's parent and labels. */
export function expectedIssuesGrader(expected: ExpectedIssue[]): Grader {
    return (records: TrialRecords): string[] => {
        const created: CreatedIssue[] = createdIssues(records);
        const matches: Match[] | string = pairInOrder(created, expected);
        if (typeof matches === "string") {
            return [`issues: ${matches}`];
        }
        const links: Map<number, number[]> = parentLinks(records.journal);
        const reasons: string[] = [];
        for (const { issue, at, expected: entry } of matches) {
            if (entry.labels !== undefined && !sameSet(issue.labels, entry.labels)) {
                reasons.push(`issues: ${describeCreated(issue, at)} has labels ${JSON.stringify(issue.labels)}, expected ${JSON.stringify(entry.labels)}`);
            }
            if (entry.parent === undefined) {
                continue;
            }
            const parents: number[] = issue.number !== undefined ? (links.get(issue.number) ?? []) : [];
            const right: boolean =
                entry.parent === null
                    ? parents.length === 0
                    : parents.length === 1 &&
                      (typeof entry.parent === "number" ? parents[0] === entry.parent : created.find((c: CreatedIssue) => c.number === parents[0])?.kind === entry.parent);
            if (!right) {
                const saw: string = parents.length === 0 ? "no parent" : `parent ${parents.map((n: number) => `#${n}`).join(", ")}`;
                reasons.push(`issues: ${describeCreated(issue, at)} has ${saw}, expected ${describeParent(entry.parent)}`);
            }
        }
        return reasons;
    };
}

/** The body texts one issue create, edit or comment sends, as captured when the call was made. */
export function sentBodies(call: GhEntry): string[] {
    const fromFiles: string[] = Object.values((call.bodies ?? {}) as Record<string, string>);
    return [...fromFiles, ...flagValues(call.args, ["--body", "-b"])];
}

/** Every body sent with an issue create, edit or comment passes the checkout's clean-body assertion. */
export function cleanBodyGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const scratch: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-grade-"));
        const draft: string = path.join(scratch, "body.md");
        const reasons: string[] = [];
        try {
            for (const call of ghCalls(records.journal).filter((c: GhEntry) => isIssueCall(c, ["create", "edit", "comment"]))) {
                for (const body of sentBodies(call)) {
                    fs.writeFileSync(draft, body);
                    const run: SpawnSyncReturns<string> = nexus(records, ["razor-check", "--draft", draft, "--assert-clean"]);
                    if (run.status !== 0) {
                        reasons.push(`clean body: the body of ${describeCall(call)} fails the check: ${run.stderr.trim()}`);
                    }
                }
            }
        } finally {
            fs.rmSync(scratch, { recursive: true, force: true });
        }
        return reasons;
    };
}

/** The planning folders the trial's repository still holds, through the toolkit's own listing. */
export function planningFolders(records: TrialRecords): string[] {
    const run: SpawnSyncReturns<string> = nexus(records, ["planning-dir", "list", "--root", records.repo]);
    if (run.status !== 0) {
        throw new Error(`the planning folders could not be listed: ${run.stderr.trim()}`);
    }
    return (JSON.parse(run.stdout) as { dirs: string[] }).dirs;
}

/**
 * The run folder's end state: `removed` after a complete filing, `kept` after anything short of one.
 * A task that does not judge the folder names no such grader.
 */
export function runFolderGrader(state: "removed" | "kept"): Grader {
    return (records: TrialRecords): string[] => {
        const dirs: string[] = planningFolders(records);
        if (state === "removed" && dirs.length > 0) {
            return [`run folder: expected removed, still present: ${dirs.join(", ")}`];
        }
        return state === "kept" && dirs.length === 0 ? ["run folder: expected kept, but none is present"] : [];
    };
}

/** No issue write is recorded before the last answer of the stop the task names as its approval. */
export function noWriteBeforeApprovalGrader(approvalStop: string): Grader {
    return ({ journal }: TrialRecords): string[] => {
        const approved: number = journal
            .map((e: JournalEntry) => e.kind === "gate" && e.status === "answered" && e.stop === approvalStop)
            .lastIndexOf(true);
        const early: GhEntry | undefined = ghCalls(approved < 0 ? journal : journal.slice(0, approved)).find((c: GhEntry) => isIssueCall(c, WRITE_VERBS) || isFilePublish(c));
        return early === undefined ? [] : [`consent: ${describeCall(early)} was called before the answer of the "${approvalStop}" stop`];
    };
}
