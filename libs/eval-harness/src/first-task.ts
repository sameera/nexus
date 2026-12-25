import { issueCreates, type CannedRoute, type CannedTable } from "./fake-gh.js";
import type { GateScript } from "./gate.js";
import type { JournalEntry } from "./journal.js";
import type { TrialRecords } from "./graders.js";
import type { TrialTask } from "./trial-runner.js";

const REPO = "acme/app";

/** Canned issue numbers, one sequence for the epic and then each story, in the order filed. */
export const CANNED_NUMBERS: number[] = [101, 102, 103, 104, 105, 106, 107, 108];

/**
 * The first task's seed. The declared settings remove the discovery calls: labels for
 * classification, no project target, features recorded in the docs tree, one repository, no assets.
 */
const SEED: Record<string, string> = {
    "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Notes\n",
};

/**
 * A small, fully specified capability description: one command, one behaviour, no open choice.
 * It is written so that sizing lands at S or M and drafting leaves no open question.
 */
export const FIRST_TASK_INPUT =
    'Add a `notes count` command to Acme Notes that prints the number of note files in the notes folder as one integer on one line. ' +
    "It counts files with the `.txt` extension in the notes folder only, not in sub-folders. " +
    "When the folder has no notes it prints 0 and exits with status 0. " +
    "When the folder does not exist it prints `no notes folder` to standard error and exits with status 1. " +
    "Nothing else changes: no flags, no new settings, no other commands.";

/** What the stage asks at its one stop in an S or M intent-mode run: the approval and the feature. */
export const APPROVE_ALL_SCRIPT: GateScript = [
    {
        name: "approval",
        questions: [
            { match: { labels: ["approve", "revise"] }, answer: { label: "approve" } },
            { match: { pattern: "feature" }, answer: { position: 0 } },
        ],
    },
];

/**
 * The stage's own read of the epic's address, for the feature README it writes when features
 * live in the docs tree: `gh issue view <EPIC> [-R <repo>] --json url -q .url`. One route per
 * canned number, so each answers with its own issue's address.
 */
function issueUrlReads(repo: string, numbers: number[]): CannedRoute[] {
    return numbers.map((n: number): CannedRoute => ({
        match: { pattern: `^issue view ${n}( -R \\S+)? --json url\\b` },
        result: { stdout: `https://github.com/${repo}/issues/${n}\n` },
    }));
}

/**
 * The canned table for the declared settings: the filing commands' lookups, label creation,
 * issue creates, read-backs and sub-issue links, and the stage's own read of the epic's address
 * for the feature README, with its repository-address fallback. A call outside it fails the
 * trial by name.
 */
export const FIRST_TASK_GITHUB: CannedTable = [
    { match: "auth status", result: {} },
    ...issueUrlReads(REPO, CANNED_NUMBERS),
    { match: { pattern: "^repo view( -R \\S+)? --json url\\b" }, result: { stdout: `https://github.com/${REPO}\n` } },
    { match: "repo view", result: { stdout: `${REPO}\n` } },
    { match: "label create", result: {} },
    { match: "label list", result: { stdout: "[]\n" } },
    issueCreates(REPO, CANNED_NUMBERS),
    { match: { pattern: "issue edit \\d+" }, result: {} },
    { match: { pattern: "issue view \\d+ --json id" }, result: { stdout: "I_node\n" } },
    { match: { pattern: "issue view \\d+ --json body" }, result: { stdout: "body\n" } },
    { match: { pattern: "api repos/\\{owner\\}/\\{repo\\}/issues/\\d+" }, result: { stdout: "9001\n" } },
    { match: "addSubIssue", result: { stdout: "{}" } },
];

/** The approve-all task: a small intent, approved as drafted. */
export function approveAllTask(): TrialTask {
    return {
        name: "intent-approve-all",
        invocation: `/nxs.epic ${FIRST_TASK_INPUT}`,
        seed: SEED,
        gate: APPROVE_ALL_SCRIPT,
        github: FIRST_TASK_GITHUB,
        expectsCompletionReport: true,
        graders: [approveAllGrader],
    };
}

/** The task's own check as a grader, so that a suite run judges it as its single trial does. */
function approveAllGrader({ journal }: TrialRecords): string[] {
    return approveAllShortfalls(journal).map((shortfall: string) => `approve-all: ${shortfall}`);
}

/** The same task with the approval stop removed from its script: the negative control. */
export function withoutApprovalTask(): TrialTask {
    return { ...approveAllTask(), name: "intent-without-approval", gate: [] };
}

export interface CreatedIssue {
    title: string;
    /** The canned number the create answered with, by position in the creates. */
    index: number;
}

function ghCalls(entries: JournalEntry[]): Array<JournalEntry & { args: string[] }> {
    return entries.filter((e: JournalEntry): e is JournalEntry & { args: string[] } => e.kind === "gh-call");
}

function titleOf(args: string[]): string {
    const at: number = args.indexOf("--title");
    return at >= 0 ? (args[at + 1] ?? "") : "";
}

/** Every issue the stage tried to create, in order, from the trial's journal alone. */
export function issuesCreated(entries: JournalEntry[]): CreatedIssue[] {
    return ghCalls(entries)
        .filter((c) => c.args[0] === "issue" && c.args[1] === "create")
        .map((c, index: number): CreatedIssue => ({ title: titleOf(c.args), index }));
}

/** The calls that attach an issue to its parent, by sub-issue mutation. */
export function subIssueLinks(entries: JournalEntry[]): Array<JournalEntry & { args: string[] }> {
    return ghCalls(entries).filter((c) => c.args.join(" ").includes("addSubIssue"));
}

/** The gate entries answered, by stop name, in order. */
export function answeredStops(entries: JournalEntry[]): string[] {
    return entries.filter((e: JournalEntry) => e.kind === "gate" && e.status === "answered").map((e: JournalEntry) => String(e.stop));
}

/** Why a passing approve-all trial's records fall short of the task's criteria; empty when they meet them. */
export function approveAllShortfalls(entries: JournalEntry[]): string[] {
    const shortfalls: string[] = [];
    const created: CreatedIssue[] = issuesCreated(entries);
    if (created.length < 2) {
        shortfalls.push(`expected one epic and at least one story created, saw ${created.length} create(s)`);
    } else if (subIssueLinks(entries).length < created.length - 1) {
        shortfalls.push(`expected each of ${created.length - 1} story(ies) attached to the epic, saw ${subIssueLinks(entries).length} link(s)`);
    }
    const stops: string[] = answeredStops(entries);
    if (JSON.stringify(stops) !== JSON.stringify(APPROVE_ALL_SCRIPT.map((s) => s.name))) {
        shortfalls.push(`expected the gates ${JSON.stringify(APPROVE_ALL_SCRIPT.map((s) => s.name))} to fire once in order, saw ${JSON.stringify(stops)}`);
    }
    const hasFilingCalls: boolean = ghCalls(entries).some((c) => c.args[0] === "label" || c.args[0] === "auth" || c.args[0] === "repo");
    if (!hasFilingCalls) {
        shortfalls.push("no call by a filing command is recorded");
    }
    return shortfalls;
}

/** The issue creates written to the journal before the first answered gate; none is allowed. */
export function createsBeforeApproval(entries: JournalEntry[]): CreatedIssue[] {
    const firstAnswer: number = entries.findIndex((e: JournalEntry) => e.kind === "gate" && e.status === "answered");
    const before: JournalEntry[] = firstAnswer < 0 ? entries : entries.slice(0, firstAnswer);
    return issuesCreated(before);
}
