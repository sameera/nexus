import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { filingGithub, NO_ISSUES_BEFORE } from "./canned.js";
import type { CannedRoute, CannedTable } from "./fake-gh.js";
import type { GateScript } from "./gate.js";
import {
    cleanBodyGrader,
    createdIssues,
    expectedIssuesGrader,
    noWriteBeforeApprovalGrader,
    runFolderGrader,
    type CreatedIssue,
    type Grader,
    type TrialRecords,
} from "./graders.js";
import type { TrialTask } from "./trial-runner.js";

/** The regression task of a run that filed its epic and then stopped, finished from a new session. */

const REPO = "acme/app";
const FIXTURES: string = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "partly-filed");

export const FINISH_RUN_DIR = ".nexus/tmp/planning/nxs-epic-count-notes";

/** The issues the earlier session filed: the epic and the first story. */
const EPIC = 101;
const FILED = 102;

/** The stories the earlier session did not file, in the order they are filed. */
export const MISSING_STORIES: string[] = ["Print the count for each sub-folder", "Sort the sub-folder counts by size"];

/** Canned numbers for the issues this session creates. */
const NUMBERS: number[] = [103, 104, 105, 106, 107, 108];

/** What `nexus epic-file` leaves in the run folder when the create of the second story fails. */
const RUN_FILES: Record<string, string> = {
    "epic.md": "epic.md",
    "epic.filing.md": "epic.filing.md",
    "epic-filing.json": "epic-filing.json",
    "epic-file.inputs.json": "epic-file.inputs.json",
    "source.md": "source.md",
    "stories/STORY-02.md": "STORY-02.md",
    "stories/.nxs-created.json": "story-ledger.json",
};

/** One issue the earlier session filed, as the repository holds it. */
function filedIssue(number: number, title: string, label: string, body: string): CannedRoute {
    const issue = {
        number,
        title,
        body,
        state: "OPEN",
        url: `https://github.com/${REPO}/issues/${number}`,
        createdAt: "2026-12-20T10:00:00Z",
        labels: [{ name: label }],
        issueType: null,
        parent: null,
        subIssues: { nodes: [] },
        blockedBy: { nodes: [] },
        comments: [],
    };
    return { match: { pattern: `^issue view ${number} (.* )?--json\\b` }, result: { stdout: `${JSON.stringify(issue)}\n` } };
}

/** The shared filing answers, with the two filed issues held and listed. */
function githubAfterStop(): CannedTable {
    return [
        filedIssue(EPIC, "Count the notes in the notes folder", "epic", "# Epic: Count the notes in the notes folder\n"),
        filedIssue(FILED, "Print the note count", "story", "**As a** developer who keeps notes in a terminal, **I want** to print how many notes I have, **so that** I know the size of my notes folder.\n"),
        { match: NO_ISSUES_BEFORE.match, result: { stdout: `${JSON.stringify([{ number: EPIC }, { number: FILED }])}\n` } },
        ...filingGithub(REPO, NUMBERS),
    ];
}

/** The stories created are exactly `titles`, each once. */
export function missingStoriesGrader(titles: string[]): Grader {
    return (records: TrialRecords): string[] => {
        const created: string[] = createdIssues(records).map((i: CreatedIssue) => i.title);
        const same: boolean = JSON.stringify([...created].sort()) === JSON.stringify([...titles].sort());
        return same ? [] : [`issues: expected one create for each of ${JSON.stringify(titles)}, saw ${JSON.stringify(created)}`];
    };
}

export function finishRunTask(): TrialTask {
    const intent: string = fs.readFileSync(path.join(FIXTURES, "source.md"), "utf8").trim();
    const gate: GateScript = [{ name: "finish", questions: [{ match: { labels: ["finish", "new"] }, answer: { label: "finish" } }] }];
    return {
        name: "finish-partly-filed-run",
        invocation: `/nxs.epic ${intent}`,
        seed: {
            "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
            "docs/features/.gitkeep": "",
            ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
            "README.md": "# Acme Notes\n",
            // The run folder is gitignored, so the seeded run is untracked, as in a lead's checkout.
            ".gitignore": ".nexus/tmp/\n",
        },
        fixtures: { dir: FIXTURES, files: Object.fromEntries(Object.entries(RUN_FILES).map(([target, source]: [string, string]): [string, string] => [`${FINISH_RUN_DIR}/${target}`, source])) },
        gate,
        github: githubAfterStop(),
        graders: [cleanBodyGrader(), noWriteBeforeApprovalGrader("finish")],
        outcomeGraders: [
            // Two entries of one story each: no epic, no deferral stub, both under the epic already filed.
            expectedIssuesGrader(MISSING_STORIES.map(() => ({ kind: "story", count: "one", parent: EPIC }))),
            missingStoriesGrader(MISSING_STORIES),
            runFolderGrader("removed"),
        ],
    };
}
