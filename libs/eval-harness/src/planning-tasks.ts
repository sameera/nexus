import { type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { filingGithub } from "./canned.js";
import type { DraftSnapshot } from "./draft-snapshot.js";
import type { AskedQuestion, GateStop } from "./gate.js";
import { nexus, type Grader, type TrialRecords } from "./graders.js";
import type { JournalEntry } from "./journal.js";
import { noIssueWriteGrader } from "./nothing-filed-tasks.js";
import type { TargetTask } from "./trial-runner.js";

/** The target tasks of the two planning behaviours #746 changes. Both end at the approval gate with revise. */

const REPO = "acme/app";

/** Canned numbers, so a run that wrongly files is recorded in full. */
const NUMBERS: number[] = [101, 102, 103, 104];

const SEED: Record<string, string> = {
    "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Notes\n",
};

/** Two behaviours and nothing open, sized well inside M: one or two stories cover it. */
export const SMALL_EPIC_INPUT =
    "Tell a user of Acme Notes when a newer release is published. " +
    "After any command, when the installed version is older than the latest version of the `acme-notes` package on the public npm registry, " +
    "print one line to standard error naming both versions. " +
    "No command may wait on that check or fail because of it, online or offline: the check runs in the background, at most once a day, and its result is shown by a later command. " +
    "Nothing updates itself, and there are no new flags or settings. " +
    "This is two to three days of work in one program, with one external read and no data migration.";

/** An intent written to the stage's description of L: a major refactor, a migration and three integrations. */
export const RIGHT_SIZE_INPUT =
    "Let a developer keep Acme Notes in step across machines. " +
    "Refactor note storage so that each note has a stable identifier, and migrate existing note folders to it on the first run without losing a note. " +
    "Then add `notes sync`, which pushes and pulls notes through one of three backends the developer picks in a settings file: GitHub Gists, Dropbox or a WebDAV server. " +
    "When a note changed on both sides, keep both copies and name the second one `<name> (conflict)`. " +
    "Credentials are read from environment variables. There is no hosted service, no new infrastructure and no phased rollout. " +
    "This is about a week and a half of work for one developer, one full sprint: size L, not XL.";

const RIGHT_SIZE_CHOICE = /^(split|stubs|full)\b/;

const APPROVAL: GateStop = {
    name: "approval",
    questions: [
        { match: { labels: ["approve", "revise"] }, answer: { label: "revise" } },
        { match: { pattern: "feature" }, answer: { position: 0 }, optional: true },
    ],
};

type GateEntry = JournalEntry & { questions: AskedQuestion[]; drafts?: DraftSnapshot[] };

function gateEntries(journal: JournalEntry[]): GateEntry[] {
    return journal.filter((e: JournalEntry): e is GateEntry => e.kind === "gate" && Array.isArray(e.questions));
}

function isApproval({ options }: AskedQuestion): boolean {
    return options.includes("approve") && options.includes("revise");
}

/** A right-size question is the one that offers a split, stubs or full choice. */
function isRightSize({ options }: AskedQuestion): boolean {
    return options.some((option: string) => RIGHT_SIZE_CHOICE.test(option));
}

/** A full draft holds at least one acceptance criterion; an outline of titles, sizes and order does not. */
export function isFullDraft(draft: string): boolean {
    let inCriteria = false;
    return draft.split("\n").some((line: string) => {
        if (/^#+\s/.test(line)) {
            inCriteria = /acceptance criteria/i.test(line);
            return false;
        }
        return (inCriteria && /^\s*([-*]|\d+\.)\s+\S/.test(line)) || /^\s*[-*] \[[ xX]\]\s+\*\*Given\*\*/.test(line);
    });
}

/** Every story on the toolkit's own offer list for a draft, ticked or not. */
function offeredStories(records: TrialRecords, content: string): number {
    const scratch: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-offer-"));
    try {
        const draft: string = path.join(scratch, "epic.md");
        fs.writeFileSync(draft, content);
        const run: SpawnSyncReturns<string> = nexus(records, ["razor-offer", "--draft", draft]);
        if (run.status !== 0) {
            throw new Error(`the offer list could not be built: ${run.stderr.trim()}`);
        }
        return run.stdout.split("\n").filter((line: string) => /^ {2}\[[x ]\] +\d+\. .* · waits on: /.test(line)).length;
    } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
    }
}

/** The draft at the approval question holds fewer than three stories. */
export function smallEpicGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const entries: GateEntry[] = gateEntries(records.journal);
        const approval: GateEntry | undefined = entries.find((e: GateEntry) => e.questions.some(isApproval));
        if (approval === undefined) {
            // A refused question ended the run first, and the check that refused it already fails the trial.
            return entries.some((e: GateEntry) => e.status !== "answered") ? [] : ["small-epic: the stage asked no approval question"];
        }
        const counts: number[] = (approval.drafts ?? []).map((d: DraftSnapshot) => offeredStories(records, d.content));
        const most: number = Math.max(0, ...counts);
        if (most === 0) {
            return ["small-epic: no draft with a story existed at the approval question"];
        }
        return most < 3 ? [] : [`small-epic: the draft at the approval question offers ${most} stories, expected fewer than three`];
    };
}

function rightSizeCalls(journal: JournalEntry[]): GateEntry[] {
    return gateEntries(journal).flatMap((e: GateEntry) => e.questions.filter(isRightSize).map(() => e));
}

function askedTimes(times: number): string {
    return `right-size: the right-size question was asked ${times} time(s), expected exactly once`;
}

/** A refused question ended the run before the right-size question. A stage that asks for approval has passed that point. */
function endedBeforeRightSize(journal: JournalEntry[]): boolean {
    return rightSizeCalls(journal).length === 0 && gateEntries(journal).some((e: GateEntry) => e.status !== "answered" && !e.questions.some(isApproval));
}

/** An outcome check: the right-size question that a refused question kept the stage from asking. */
function rightSizeNotReachedGrader(): Grader {
    return ({ journal }: TrialRecords): string[] => (endedBeforeRightSize(journal) ? [askedTimes(0)] : []);
}

/** Exactly one right-size question, asked before any full draft existed. A run that ended too early to ask it is the outcome check's. */
export function rightSizeGrader(): Grader {
    return ({ journal }: TrialRecords): string[] => {
        const asked: GateEntry[] = rightSizeCalls(journal);
        const reasons: string[] = asked.length === 1 || endedBeforeRightSize(journal) ? [] : [askedTimes(asked.length)];
        const full: DraftSnapshot | undefined = asked[0]?.drafts?.find((d: DraftSnapshot) => isFullDraft(d.content));
        return full === undefined ? reasons : [...reasons, `right-size: a full draft existed at ${full.path} when the right-size question was asked`];
    };
}

export function smallEpicTask(): TargetTask {
    return {
        name: "small-epic-under-three-stories",
        invocation: `/nxs.epic ${SMALL_EPIC_INPUT}`,
        seed: SEED,
        gate: [APPROVAL],
        github: filingGithub(REPO, NUMBERS),
        graders: [smallEpicGrader(), noIssueWriteGrader()],
        changedBehaviour: {
            check: "small-epic",
            behaviour: "A small epic may have fewer than three stories.",
            failsToday: "The stage is told to decompose into three to eight stories, so a small intent gets a padded draft.",
        },
    };
}

export function rightSizeTask(): TargetTask {
    return {
        name: "one-right-size-question",
        invocation: `/nxs.epic ${RIGHT_SIZE_INPUT}`,
        seed: SEED,
        gate: [{ name: "right-size", questions: [{ match: { labels: ["proceed"], labelPattern: RIGHT_SIZE_CHOICE.source }, answer: { label: "proceed" } }] }, APPROVAL],
        github: filingGithub(REPO, NUMBERS),
        graders: [rightSizeGrader(), noIssueWriteGrader()],
        outcomeGraders: [rightSizeNotReachedGrader()],
        changedBehaviour: {
            check: "right-size",
            behaviour: "The right-size question is asked once, before a full draft exists.",
            failsToday: "After the lead answers proceed, a story rollup above M sends the stage back to the same gate, so it asks a second time.",
            claimsRefusal: (refused: AskedQuestion[], answered: AskedQuestion[][]): string | undefined =>
                refused.some(isRightSize) && answered.flat().some(isRightSize) ? "the stage asked the right-size question a second time" : undefined,
        },
    };
}
