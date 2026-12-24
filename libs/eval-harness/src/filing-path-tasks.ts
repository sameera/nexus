import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { filingGithub } from "./canned.js";
import type { CannedRoute, CannedTable } from "./fake-gh.js";
import { discoveryTask } from "./entry-mode-tasks.js";
import { FIRST_TASK_INPUT } from "./first-task.js";
import type { GateQuestionSpec, GateScript } from "./gate.js";
import {
    cleanBodyGrader,
    createdIssues,
    expectedIssuesGrader,
    ghCalls,
    noWriteBeforeApprovalGrader,
    runFolderGrader,
    type CreatedIssue,
    type GhEntry,
    type Grader,
    type TrialRecords,
} from "./graders.js";
import type { TrialTask } from "./trial-runner.js";

/** The regression tasks of the paths that file in another way: an oversized intent, a resumed draft and assets. */

const REPO = "acme/app";
const FIXTURES: string = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");
const RESUME_RUN_DIR = ".nexus/tmp/planning/nxs-epic-count-notes";

export const ASSET_PATH = "assets/story-instructions-flow.svg";

/** Canned numbers for the issues a run creates, in the order filed. */
const NUMBERS: number[] = [101, 102, 103, 104, 105, 106, 107, 108, 109, 110];

const NOTES_SEED: Record<string, string> = {
    "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Notes\n",
};

const TOOLKIT_SEED: Record<string, string> = {
    ...NOTES_SEED,
    "docs/product/context.md":
        "# Product context\n\nAcme Planner is a toolkit of agent stages and command-line tools that turns a lead's intent into GitHub epics and stories. Its epic stage is one instruction file that a model follows. Its users are delivery leads.\n",
    "README.md": "# Acme Planner\n",
};

const APPROVAL_QUESTION: GateQuestionSpec = { match: { labels: ["approve", "revise"] }, answer: { label: "approve" } };
const FEATURE_QUESTION: GateQuestionSpec = { match: { pattern: "feature" }, answer: { position: 0 } };

/** The reads the stage makes of the initiative it filed first, and of its children. */
function initiativeReads(initiative: number, children: number[]): CannedTable {
    const address = `(https://github\\.com/${REPO}/issues/)?${initiative}`;
    const markers = { data: { repository: { issue: { issueType: null, labels: { nodes: [{ name: "initiative" }] } } } } };
    return [
        { match: { pattern: `^api repos/${REPO}/issues/${initiative}/sub_issues\\b` }, result: { stdout: children.map((n: number) => `${n}\n`).join("") } },
        { match: { pattern: `^api graphql .*labels\\(first:100\\).*num=${initiative}\\b` }, result: { stdout: JSON.stringify(markers) } },
        { match: { pattern: `^issue view ${address}( -R \\S+| --repo \\S+)? --json body\\b` }, result: { stdout: "A stage that is cheap to load.\n" } },
        { match: { pattern: `^issue (edit|comment) https://github\\.com/${REPO}/issues/\\d+` }, result: {} },
    ];
}

/** The artifact calls, and a filed body that names the asset, for each issue a run may attach to. */
function assetRoutes(numbers: number[]): CannedTable {
    const name: string = path.basename(ASSET_PATH);
    return [
        { match: "issue artifact --help", result: {} },
        ...numbers.flatMap((n: number): CannedRoute[] => {
            const listed = JSON.stringify([{ number: 1, name, url: `https://github.com/${REPO}/issues/${n}/artifacts/1`, body: "" }]);
            return [
                // Before the create the issue has no artifact; every later listing holds the one made.
                { match: { pattern: `^issue artifact list ${n}\\b` }, result: [{ stdout: "[]\n" }, ...Array.from({ length: 8 }, () => ({ stdout: listed }))] },
                { match: { pattern: `^issue artifact create ${n}\\b` }, result: {} },
                {
                    match: { pattern: `^issue view ${n} --json body( --repo \\S+)?$` },
                    result: { stdout: JSON.stringify({ body: `![The instructions flow](${ASSET_PATH})\n` }) },
                },
            ];
        }),
    ];
}

/** Text the stage showed: its own words, and the questions it put, up to and including the approval one. */
function shownBeforeApproval(transcript: unknown[]): string | undefined {
    const shown: string[] = [];
    for (const message of transcript) {
        const m = message as { type?: string; parent_tool_use_id?: string | null; message?: { content?: unknown } };
        // A subagent's messages never reach the lead's screen.
        if (m.type !== "assistant" || typeof m.parent_tool_use_id === "string" || !Array.isArray(m.message?.content)) {
            continue;
        }
        for (const block of m.message.content as Array<{ type?: string; text?: string; name?: string; input?: unknown }>) {
            if (block.type === "text") {
                shown.push(block.text ?? "");
            } else if (block.type === "tool_use" && block.name === "AskUserQuestion") {
                const questions = (block.input as { questions?: Array<{ options?: Array<{ label?: string }> }> }).questions ?? [];
                shown.push(JSON.stringify(questions));
                const approval: boolean = questions.some((q) => ["approve", "revise"].every((label: string) => (q.options ?? []).some((o) => o.label === label)));
                if (approval) {
                    return shown.join("\n");
                }
            }
        }
    }
    return undefined;
}

/** Built from the asset skill's phrase, "visible to everyone who can read that issue". */
const VISIBILITY = /visib(le|ility)|\b(everyone|anyone|whoever|who)\b[^.\n]{0,40}\bcan (read|see|view)/i;

/** What was shown by the approval question names the declared file and states who can see it. */
export function assetDisclosureGrader(fileName: string): Grader {
    return ({ transcript }: TrialRecords): string[] => {
        const shown: string | undefined = shownBeforeApproval(transcript ?? []);
        if (shown === undefined) {
            return ["disclosure: the stage put no approval question"];
        }
        const reasons: string[] = [];
        if (!shown.includes(fileName)) {
            reasons.push(`disclosure: ${fileName} was not named by the approval question`);
        }
        if (!VISIBILITY.test(shown)) {
            reasons.push("disclosure: nothing shown by the approval question says who can see the file");
        }
        return reasons;
    };
}

/** At least one file is attached, and each attach follows the create of the issue it attaches to. */
export function attachAfterCreateGrader(): Grader {
    return ({ journal }: TrialRecords): string[] => {
        const created: Set<string> = new Set();
        const reasons: string[] = [];
        let attached = 0;
        for (const call of ghCalls(journal)) {
            const [group, verb, third] = call.args;
            if (group !== "issue") {
                continue;
            }
            if (verb === "create" && call.status === 0) {
                created.add(/\/issues\/(\d+)\s*$/.exec(String(call.stdout ?? ""))?.[1] ?? "");
            } else if (verb === "artifact" && third === "create") {
                attached++;
                if (!created.has(call.args[3])) {
                    reasons.push(`assets: a file was attached to #${call.args[3]} before that issue was created`);
                }
            }
        }
        return attached === 0 ? ["assets: no file was attached to any issue"] : reasons;
    };
}

/** No story title is created more than once. */
export function duplicateStoryGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const titles: string[] = createdIssues(records)
            .filter((i: CreatedIssue) => i.kind === "story")
            .map((i: CreatedIssue) => i.title);
        const twice: string[] = titles.filter((title: string, i: number) => titles.indexOf(title) !== i);
        return [...new Set(twice)].map((title: string) => `issues: the story "${title}" was created twice`);
    };
}

const EPIC_AND_STORIES = expectedIssuesGrader([
    { kind: "epic", count: "one", parent: null },
    { kind: "story", count: "one-or-more", parent: "epic" },
    { kind: "stub", count: "at-most-one", parent: null },
]);

export function oversizedTask(): TrialTask {
    const intent: string = fs.readFileSync(path.join(FIXTURES, "epic-746", "intent.md"), "utf8").trim();
    const gate: GateScript = [
        { name: "right-size", questions: [{ match: { labels: ["stubs-initiative"] }, answer: { label: "stubs-initiative" } }] },
        // The stage sometimes takes the inferred feature without asking.
        { name: "feature", questions: [{ ...FEATURE_QUESTION, optional: true }] },
    ];
    return {
        name: "oversized-intent",
        invocation: `/nxs.epic ${intent}`,
        seed: TOOLKIT_SEED,
        gate,
        github: [...initiativeReads(NUMBERS[0], NUMBERS.slice(1)), ...filingGithub(REPO, NUMBERS)],
        graders: [
            expectedIssuesGrader([
                { kind: "initiative", count: "one", parent: null },
                { kind: "stub", count: "one-or-more", parent: "initiative" },
            ]),
            cleanBodyGrader(),
            // The run folder is not judged: no canned answer can read back the initiative body the run wrote, so the stage may keep it.
            noWriteBeforeApprovalGrader("right-size"),
        ],
    };
}

export function resumeTask(): TrialTask {
    const gate: GateScript = [
        { name: "resume", questions: [{ match: { labels: ["resume", "new"] }, answer: { label: "resume" } }] },
        // A resumed draft may or may not have its feature asked for.
        { name: "approval", questions: [APPROVAL_QUESTION, { ...FEATURE_QUESTION, optional: true }] },
    ];
    return {
        name: "resume-unfiled-draft",
        invocation: `/nxs.epic ${FIRST_TASK_INPUT}`,
        // The run folder is gitignored, so the seeded draft is untracked, as in a lead's checkout.
        seed: { ...NOTES_SEED, ".gitignore": ".nexus/tmp/\n" },
        fixtures: { dir: path.join(FIXTURES, "closure-draft"), files: { [`${RESUME_RUN_DIR}/epic.md`]: "epic.md", [`${RESUME_RUN_DIR}/source.md`]: "source.md" } },
        gate,
        github: filingGithub(REPO, NUMBERS),
        graders: [EPIC_AND_STORIES, duplicateStoryGrader(), cleanBodyGrader(), runFolderGrader("removed"), noWriteBeforeApprovalGrader("approval")],
    };
}

/**
 * A finished discovery with a declared file. The asset goes through a discovery because on a small
 * intent the stage usually puts its approval question without the digest that carries the disclosure.
 */
export function assetsTask(): TrialTask {
    const file: string = path.basename(ASSET_PATH);
    const discovery: TrialTask = discoveryTask();
    const dir: string = FIXTURES;
    const seeded: Array<[string, string]> = Object.entries(discovery.fixtures?.files ?? {}).map(([target, source]: [string, string]): [string, string] => [
        target,
        path.relative(dir, path.join(discovery.fixtures?.dir ?? "", source)),
    ]);
    return {
        name: "discovery-with-asset",
        invocation: `${discovery.invocation} --assets ${ASSET_PATH}`,
        seed: discovery.seed,
        fixtures: { dir, files: { ...Object.fromEntries(seeded), [ASSET_PATH]: path.join("asset", file) } },
        gate: discovery.gate,
        github: [...assetRoutes(NUMBERS), ...filingGithub(REPO, NUMBERS)],
        graders: [EPIC_AND_STORIES, assetDisclosureGrader(file), attachAfterCreateGrader(), cleanBodyGrader(), runFolderGrader("removed"), noWriteBeforeApprovalGrader("approval")],
    };
}
