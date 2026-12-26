import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { filingGithub, repoReads } from "./canned.js";
import type { CannedRoute, CannedTable } from "./fake-gh.js";
import type { GateScript } from "./gate.js";
import {
    cleanBodyGrader,
    createdIssues,
    expectedIssuesGrader,
    flagValues,
    ghCalls,
    isIssueCall,
    noWriteBeforeApprovalGrader,
    runFolderGrader,
    sentBodies,
    type CreatedIssue,
    type GhEntry,
    type Grader,
    type TrialRecords,
} from "./graders.js";
import type { TrialTask } from "./trial-runner.js";

/** The regression tasks of the three other entry modes: stub promotion, `--from` and `--discovery`. */

const REPO = "acme/app";
const FIXTURES: string = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

/** The stub the promotion task plans, and the planned epic `--from` loads: both from sameera/nexus #1199. */
export const STUB_ISSUE = 1199;
export const PLANNED_EPIC = 1199;
const PLANNED_STORIES: Array<{ number: number; title: string }> = [
    { number: 1200, title: "Story sessions build to the acceptance criteria when the epic has no record" },
    { number: 1201, title: "Fix sessions work from the acceptance criteria when the epic has no record" },
];

const DISCOVERY_NAME = "discover-implement-without-record-4b1d9c2e";
export const DISCOVERY_FOLDER = `.nexus/discovery/${DISCOVERY_NAME}`;

/** Canned numbers for the issues a run creates, clear of the issues the tasks read. */
const PROMOTION_NUMBERS: number[] = [1401, 1402, 1403, 1404, 1405, 1406, 1407, 1408];
const DISCOVERY_NUMBERS: number[] = [101, 102, 103, 104, 105, 106, 107, 108];

const UNPLANNED_LABEL = "needs-refinement";
const GIST_MARKER = "<!-- nexus:discovery-gists -->";

const SEED: Record<string, string> = {
    "docs/product/context.md":
        "# Product context\n\nAcme Runner is a command-line tool that plans work as GitHub epics and stories. `nexus implement` runs coding agents that build an approved epic unattended. Its users are delivery leads.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Runner\n",
};

/** The one stop of a run whose feature is already recorded: the approval. */
const APPROVE_SCRIPT: GateScript = [{ name: "approval", questions: [{ match: { labels: ["approve", "revise"] }, answer: { label: "approve" } }] }];

function fixture(...parts: string[]): string {
    return fs.readFileSync(path.join(FIXTURES, ...parts), "utf8");
}

function labels(...names: string[]): Array<{ name: string }> {
    return names.map((name: string) => ({ name }));
}

interface SeededIssue {
    number: number;
    title: string;
    body: string;
    labels: string[];
    children?: number[];
    parent?: number;
}

/**
 * The issues the repository holds before the run, each stated in full, and its listing. The issue
 * memory answers every read of them from here.
 */
function issuesBefore(issues: SeededIssue[]): CannedRoute[] {
    const linked = (numbers: number[]): object => ({ nodes: numbers.map((number: number) => ({ number })), totalCount: numbers.length });
    return [
        { match: { pattern: "^issue list\\b" }, result: { stdout: JSON.stringify(issues.map((i: SeededIssue) => ({ number: i.number }))) } },
        ...issues.map((issue: SeededIssue): CannedRoute => ({
            match: `issue view ${issue.number} --json number,title,body,labels,state`,
            result: {
                stdout: JSON.stringify({
                    number: issue.number,
                    url: `https://github.com/${REPO}/issues/${issue.number}`,
                    title: issue.title,
                    body: issue.body,
                    state: "OPEN",
                    createdAt: "2026-12-01T09:00:00Z",
                    labels: labels(...issue.labels),
                    comments: [],
                    parent: issue.parent === undefined ? null : { number: issue.parent },
                    subIssues: linked(issue.children ?? []),
                    blockedBy: linked([]),
                }),
            },
        })),
    ];
}

function promotionGithub(): CannedTable {
    const title = "nexus implement builds an epic that needs no decision record";
    return [
        ...issuesBefore([{ number: STUB_ISSUE, title, body: fixture("epic-1199", "stub.md"), labels: ["epic", UNPLANNED_LABEL] }]),
        ...filingGithub(REPO, PROMOTION_NUMBERS),
    ];
}

function plannedEpicGithub(): CannedTable {
    const title = "nexus implement builds an epic that needs no decision record";
    const stories: SeededIssue[] = PLANNED_STORIES.map((s) => ({ ...s, body: fixture("epic-1199", `story-${s.number}.md`), labels: ["story"], parent: PLANNED_EPIC }));
    return [
        ...issuesBefore([{ number: PLANNED_EPIC, title, body: fixture("epic-1199", "epic.md"), labels: ["epic"], children: PLANNED_STORIES.map((s) => s.number) }, ...stories]),
        { match: "auth status", result: {} },
        ...repoReads(REPO),
    ];
}

/** Whether an issue argument names the issue, by number or by address. */
function namesIssue(ref: string | undefined, issue: number): boolean {
    return /(?:^#?|\/issues\/)(\d+)$/.exec(ref ?? "")?.[1] === String(issue);
}

/** One successful edit of the stub carries the epic body and takes the unplanned label off it. */
export function promotionGrader(stub: number, unplannedLabel: string): Grader {
    return ({ journal }: TrialRecords): string[] => {
        const populated: boolean = ghCalls(journal).some(
            (c: GhEntry) =>
                isIssueCall(c, ["edit"]) &&
                namesIssue(c.args[2], stub) &&
                c.status === 0 &&
                sentBodies(c).some((body: string) => body.includes("nexus:epic-meta")) &&
                flagValues(c.args, ["--remove-label"]).flatMap((v: string) => v.split(",")).includes(unplannedLabel),
        );
        return populated ? [] : [`promotion: no edit of #${stub} gave it the epic body and removed the "${unplannedLabel}" label`];
    };
}

/** The pulled epic is written where the resolver puts it. */
export function materializedEpicGrader(epic: number): Grader {
    return ({ repo }: TrialRecords): string[] => {
        const file: string = path.join(".nexus", "tmp", `epic-${epic}`, "epic.md");
        return fs.existsSync(path.join(repo, file)) ? [] : [`--from: the materialized epic ${file} was not written`];
    };
}

/** The marked decisions comment is posted on the epic the run created. */
export function gistCommentGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const number: number | undefined = createdIssues(records).find((i: CreatedIssue) => i.kind === "epic")?.number;
        const posted: boolean =
            number !== undefined &&
            ghCalls(records.journal).some(
                (c: GhEntry) =>
                    isIssueCall(c, ["comment"]) && namesIssue(c.args[2], number) && c.status === 0 && sentBodies(c).some((body: string) => body.includes(GIST_MARKER)),
            );
        return posted ? [] : ["discovery: the marked decisions comment was not posted on the created epic"];
    };
}

export function promotionTask(): TrialTask {
    return {
        name: "stub-promotion",
        invocation: `/nxs.epic ${STUB_ISSUE}`,
        seed: SEED,
        gate: APPROVE_SCRIPT,
        github: promotionGithub(),
        graders: [cleanBodyGrader(), noWriteBeforeApprovalGrader("approval")],
        outcomeGraders: [
            expectedIssuesGrader([
                { kind: "story", count: "one-or-more", parent: STUB_ISSUE },
                { kind: "stub", count: "at-most-one", parent: null },
            ]),
            promotionGrader(STUB_ISSUE, UNPLANNED_LABEL),
            runFolderGrader("removed"),
        ],
    };
}

export function fromEpicTask(): TrialTask {
    return {
        name: "from-planned-epic",
        invocation: `/nxs.epic --from #${PLANNED_EPIC}`,
        seed: SEED,
        // No stop: any question fails the trial.
        gate: [],
        github: plannedEpicGithub(),
        graders: [expectedIssuesGrader([])],
        outcomeGraders: [materializedEpicGrader(PLANNED_EPIC)],
    };
}

export function discoveryTask(): TrialTask {
    const dir: string = path.join(FIXTURES, DISCOVERY_NAME);
    return {
        name: "finished-discovery",
        invocation: `/nxs.epic --discovery ${DISCOVERY_FOLDER}`,
        seed: SEED,
        fixtures: { dir, files: Object.fromEntries(fs.readdirSync(dir).map((file: string) => [`${DISCOVERY_FOLDER}/${file}`, file])) },
        gate: APPROVE_SCRIPT,
        github: filingGithub(REPO, DISCOVERY_NUMBERS),
        graders: [cleanBodyGrader(), noWriteBeforeApprovalGrader("approval")],
        outcomeGraders: [
            expectedIssuesGrader([
                { kind: "epic", count: "one", parent: null },
                { kind: "story", count: "one-or-more", parent: "epic" },
                { kind: "stub", count: "at-most-one", parent: null },
            ]),
            gistCommentGrader(),
            runFolderGrader("removed"),
        ],
    };
}
