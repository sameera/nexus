/**
 * What a repeat works out before it files: whether an interrupted promotion already happened, and
 * which stories of a run the stage left half filed exist (decision record #1395, D7 and D8).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { shortenFeatureReferences } from "@nexus/delivery-config/epic-feature";
import { deriveFiledBody } from "@nexus/delivery-config/epic-filer/document";
import { type RunResult } from "@nexus/delivery-config/gh";
import { LEDGER_NAME, type Ledger, type LedgerEntry } from "@nexus/delivery-config/story-filer/ledger";
import { stubKeyLines } from "@nexus/delivery-config/stub-key";
import { isDecisionRecord, readChildren, type IssueRead, type Target } from "./epic-file-github.js";
import { type RecordedStory } from "./epic-file-record.js";

/** A body without its line-ending, trailing-space and close-key differences. */
function comparable(body: string): string {
    const keys: string[] = stubKeyLines(body);
    return body
        .split(/\r?\n/)
        .map((line: string) => line.trimEnd())
        .filter((line: string) => !keys.includes(line.trim()))
        .join("\n")
        .trim();
}

/** Whether the stub's issue holds the epic body this run prepared, or null when it cannot be read. */
export function holdsPreparedBody(target: Target, stub: string, filing: string): boolean | null {
    const repo = `${target.repo.owner}/${target.repo.name}`;
    const read: RunResult = target.gh(["issue", "view", stub, "-R", repo, "--json", "body", "--jq", ".body"]);
    if (read.status !== 0) return null;
    // Content saved before the filer shortened a spelled-out feature reference is accepted either way.
    const derived: string = deriveFiledBody(filing);
    const held: string = comparable(read.stdout);
    return held === comparable(derived) || held === comparable(shortenFeatureReferences(derived, () => target.repo));
}

/** The stage's own ledger in the run folder, or null when it is not there or cannot be read. */
export function stageLedger(runDir: string): Ledger | null {
    try {
        const data: unknown = JSON.parse(fs.readFileSync(path.join(runDir, LEDGER_NAME), "utf8"));
        if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
        // An entry that says nothing is kept, as one no story matches.
        return Object.fromEntries(Object.entries(data as Ledger).map(([ref, entry]: [string, LedgerEntry | null]) => [ref, entry ?? {}]));
    } catch {
        return null;
    }
}

export interface StageMatch {
    /** The ledger entries the command's story filer starts from: under its own refs and the stage's. */
    seed: Ledger;
    /** The missing stories that must not be created, since they may exist already. */
    held: string[];
}

/** The children of `epic` apart from its decision record, or null when they cannot be read. */
function childStories(target: Target, epic: string): IssueRead[] | null {
    return readChildren(target, epic)?.filter((issue: IssueRead) => !isDecisionRecord(target, issue)) ?? null;
}

/**
 * The issues the stage filed, in the order it created them, for a draft whose stories may not be
 * readable: every one on its ledger, or without one the children of `epic` titled like a story of
 * the draft.
 */
export function stageIssues(target: Target, ledger: Ledger | null, epic: string | null, drafted: string[]): { title: string; number: string }[] {
    const found: LedgerEntry[] =
        ledger !== null
            ? Object.values(ledger)
            : (epic === null ? [] : (childStories(target, epic) ?? [])).filter((issue: IssueRead) => drafted.includes(issue.title));
    // A continued run holds a story under the stage's reference and under its own.
    const titles: Map<string, string> = new Map(found.flatMap(({ number, title }: LedgerEntry): [string, string][] => (number === undefined ? [] : [[number, title ?? ""]])));
    return [...titles].map(([number, title]: [string, string]) => ({ title, number })).sort((a, b) => Number(a.number) - Number(b.number));
}

/**
 * Match the stories of `epic` that the stage already filed. `filed` is what this command filed itself
 * under its own filing record: it stays as it is, and its issues match no other story. With such a
 * record, a child of the epic that no story matches stops no create.
 */
export function matchStageRun(target: Target, ledger: Ledger | null, epic: string, stories: RecordedStory[], filed?: Ledger): StageMatch {
    const own: Ledger = filed ?? {};
    const seed: Ledger = { ...own };
    const mine: Set<string | undefined> = new Set(Object.values(own).map((entry: LedgerEntry) => entry.number));
    let mayCreate = true;
    if (ledger !== null) {
        for (const [ref, entry] of Object.entries(ledger)) {
            if (entry.number !== undefined && mine.has(entry.number)) continue;
            const story: RecordedStory | undefined = stories.find((s: RecordedStory) => s.title === entry.title);
            if (story === undefined || entry.number === undefined) {
                mayCreate = false;
                continue;
            }
            seed[ref] = entry;
            const key: string = story.ref.slice("STORY-".length);
            if (own[key] === undefined) seed[key] = { ...entry };
        }
    } else {
        const children: IssueRead[] | null = childStories(target, epic);
        const others: IssueRead[] = (children ?? []).filter((issue: IssueRead) => !mine.has(issue.number));
        mayCreate = children !== null && (filed !== undefined || others.length === 0);
        for (const story of stories) {
            const found: IssueRead | undefined = others.find((issue: IssueRead) => issue.title === story.title);
            const entry: LedgerEntry | null = found === undefined ? null : { number: found.number, title: story.title };
            const key: string = story.ref.slice("STORY-".length);
            if (entry !== null && own[key] === undefined) seed[key] = entry;
        }
    }
    const missing: string[] = stories.filter((s: RecordedStory) => seed[s.ref.slice("STORY-".length)] === undefined).map((s: RecordedStory) => s.title);
    return { seed, held: mayCreate ? [] : missing };
}
