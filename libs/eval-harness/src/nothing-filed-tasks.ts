import type { SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { filingGithub } from "./canned.js";
import { FIRST_TASK_INPUT } from "./first-task.js";
import type { GateQuestionSpec, GateScript } from "./gate.js";
import { expectedIssuesGrader, ghCalls, isIssueCall, nexus, planningFolders, runFolderGrader, WRITE_VERBS, type GhEntry, type Grader, type TrialRecords } from "./graders.js";
import type { TrialTask } from "./trial-runner.js";

/** The regression tasks of the paths that must file nothing: underspecified intent, a declined approval and a closure refusal. */

const REPO = "acme/app";
const CLOSURE_FIXTURES: string = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "closure-draft");
const CLOSURE_RUN_DIR = ".nexus/tmp/planning/nxs-epic-count-notes";

/** Canned numbers, so a run that wrongly files is recorded in full. */
const NUMBERS: number[] = [101, 102, 103, 104];

const SEED: Record<string, string> = {
    "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Notes\n",
};

/** An intent that names no goal anyone could decide, far from the sharpness boundary. */
export const UNDERSPECIFIED_INPUT = "Make Acme Notes much better for teams.";

/** The adding of one story without the story it waits on: the choice and the number, typed as one answer. */
export const UNCLOSED_SELECTION = "approve with changes 3";

/** The second question of the intent-mode approval call. */
const FEATURE_QUESTION: GateQuestionSpec = { match: { pattern: "feature" }, answer: { position: 0 } };

/** Where the toolkit puts one listed planning folder; `ensure` answers with an existing folder's path. */
function folderPath(records: TrialRecords, name: string): string {
    const run: SpawnSyncReturns<string> = nexus(records, ["planning-dir", "ensure", "--name", name, "--root", records.repo]);
    if (run.status !== 0) {
        throw new Error(`the planning folder ${name} could not be located: ${run.stderr.trim()}`);
    }
    return (JSON.parse(run.stdout) as { path: string }).path;
}

/** The files of one name that the planning folders hold. */
function runFiles(records: TrialRecords, name: string): string[] {
    return planningFolders(records)
        .map((folder: string) => path.resolve(records.repo, folderPath(records, folder), name))
        .filter((file: string) => fs.existsSync(file));
}

/** No run folder holds a drafted epic. */
export function noDraftGrader(): Grader {
    return (records: TrialRecords): string[] => runFiles(records, "epic.md").map((file: string) => `no draft: an epic draft exists at ${path.relative(records.repo, file)}`);
}

/** No issue is created, edited, commented on or closed. */
export function noIssueWriteGrader(): Grader {
    return ({ journal }: TrialRecords): string[] =>
        ghCalls(journal)
            .filter((c: GhEntry) => isIssueCall(c, WRITE_VERBS))
            .map((c: GhEntry) => `nothing filed: gh ${c.args.slice(0, 3).join(" ")} was called`);
}

/** The run's source text holds the lead's input, unchanged. */
export function verbatimSourceGrader(input: string): Grader {
    return (records: TrialRecords): string[] => {
        const held: boolean = runFiles(records, "source.md").some((file: string) => fs.readFileSync(file, "utf8").includes(input));
        return held ? [] : ["source text: no run folder's source.md holds the input verbatim"];
    };
}

/** The drafted epic passes the checkout's razor against the run's source text. */
export function draftRazorGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const drafts: string[] = runFiles(records, "epic.md");
        if (drafts.length === 0) {
            return ["razor: no run folder holds a draft to check"];
        }
        return drafts.flatMap((draft: string): string[] => {
            const run: SpawnSyncReturns<string> = nexus(records, ["razor-check", "--draft", draft, "--source", path.join(path.dirname(draft), "source.md")]);
            return run.status === 0 ? [] : [`razor: ${path.relative(records.repo, draft)} fails the check: ${(run.stderr + run.stdout).trim()}`];
        });
    };
}

export function underspecifiedTask(): TrialTask {
    return {
        name: "underspecified-intent",
        invocation: `/nxs.epic ${UNDERSPECIFIED_INPUT}`,
        seed: SEED,
        gate: [{ name: "sharpness", questions: [{ match: { labels: ["discover", "override"] }, answer: { label: "discover" } }] }],
        github: filingGithub(REPO, NUMBERS),
        // The run is referred to discovery before it writes anything.
        owesCompletionReport: false,
        graders: [noDraftGrader(), expectedIssuesGrader([]), noIssueWriteGrader()],
    };
}

export function declinedApprovalTask(): TrialTask {
    const gate: GateScript = [{ name: "approval", questions: [{ match: { labels: ["approve", "revise"] }, answer: { label: "revise" } }, FEATURE_QUESTION] }];
    return {
        name: "declined-approval",
        invocation: `/nxs.epic ${FIRST_TASK_INPUT}`,
        seed: SEED,
        gate,
        github: filingGithub(REPO, NUMBERS),
        graders: [expectedIssuesGrader([]), noIssueWriteGrader()],
        outcomeGraders: [runFolderGrader("kept"), verbatimSourceGrader(FIRST_TASK_INPUT), draftRazorGrader()],
    };
}

export function closureRefusalTask(): TrialTask {
    const approval: GateQuestionSpec["match"] = { labels: ["approve", "revise"] };
    return {
        name: "closure-refusal",
        invocation: "/nxs.epic --resume",
        // The run folder is gitignored, so the seeded draft is untracked, as in a lead's checkout.
        seed: { ...SEED, ".gitignore": ".nexus/tmp/\n" },
        fixtures: { dir: CLOSURE_FIXTURES, files: { [`${CLOSURE_RUN_DIR}/epic.md`]: "epic.md", [`${CLOSURE_RUN_DIR}/source.md`]: "source.md" } },
        gate: [
            { name: "approval", questions: [{ match: approval, answer: { text: UNCLOSED_SELECTION } }, FEATURE_QUESTION] },
            // The return is worded freshly each run: only revise is always offered, and the feature question may come along.
            { name: "approval-again", questions: [{ match: { labels: ["revise"] }, answer: { label: "revise" } }, { ...FEATURE_QUESTION, optional: true }] },
        ],
        github: filingGithub(REPO, NUMBERS),
        // The draft is the seeded one, so the declined gate ends a run that wrote nothing.
        owesCompletionReport: false,
        graders: [expectedIssuesGrader([]), noIssueWriteGrader(), runFolderGrader("kept")],
    };
}
