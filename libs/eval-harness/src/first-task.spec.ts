import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { approveAllShortfalls, approveAllTask, CANNED_NUMBERS, createsBeforeApproval, issuesCreated, subIssueLinks, withoutApprovalTask } from "./first-task";
import { githubReasons } from "./fake-gh";
import type { GateQuestionSpec, GateStop } from "./gate";
import { readJournal, type JournalEntry } from "./journal";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

const APPROVAL_STOP = {
    questions: [
        { question: "Approve the epic as shown?", options: [{ label: "approve" }, { label: "approve with changes" }, { label: "revise" }] },
        { question: "Which feature does this belong to?", options: [{ label: "notes-cli" }, { label: "other" }] },
    ],
};

const COMPLETION_REPORT = "Filed epic #101.\n\n### Blocked on me\n\nNothing. Next: /nxs.decision-record #101.\n\n### Changed\n\n- Epic #101 and story #102.\n\n### Found\n\n- One story.";

/** A stand-in for the stage: asks the approval stop, files through the trial's own `gh`, then ends with `finalText`. */
function standIn(finalText: string): QueryFn {
    return async function* ({ options }) {
        await fileThroughFakeGh({ options });
        yield { type: "result", subtype: "success", is_error: false, result: finalText };
    };
}

/** What the stage does at its approval stop: asks it, then files through the trial's own `gh`. */
async function fileThroughFakeGh({ options }: Pick<Parameters<QueryFn>[0], "options">): Promise<void> {
    const decision = await options.canUseTool("AskUserQuestion", APPROVAL_STOP);
    if (decision.behavior === "deny") {
        return;
    }
    const gh = (args: string[]): string => spawnSync("gh", args, { cwd: options.cwd, env: options.env, encoding: "utf8" }).stdout;
    gh(["auth", "status"]);
    gh(["label", "create", "epic"]);
    const epic: string = gh(["issue", "create", "--title", "Epic: notes count", "--body-file", "-"]).trim().split("/").pop() ?? "";
    gh(["issue", "create", "--title", "Story: count command", "--body-file", "-"]);
    gh(["api", "graphql", "-f", "query=mutation { addSubIssue }"]);
    const epicUrl: string = gh(["issue", "view", epic, "--json", "url", "-q", ".url"]).trim();
    fs.writeFileSync(path.join(options.cwd, "docs", "features", "README.md"), `- [#${epic}](${epicUrl})\n`);
}

const stageStandIn: QueryFn = standIn(COMPLETION_REPORT);

function options(task: TrialTask): TrialOptions {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.mkdirSync(path.join(boundary, "account"));
    return {
        task,
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: { ANTHROPIC_API_KEY: "sk-test" },
        query: stageStandIn,
        timeoutMs: 120000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
    };
}

function gh(args: string[]): JournalEntry {
    return { kind: "gh-call", args, outcome: "answered" };
}

describe("the first task's records", () => {
    it("(1281:G30, 1281:G14) a trial that approves files after the approval and meets the task's criteria", async () => {
        const result: TrialResult = await runTrial(options(approveAllTask()));
        const journal: JournalEntry[] = readJournal(result.folder.journal);
        expect(result.reasons).toEqual([]);
        expect(approveAllShortfalls(journal)).toEqual([]);
        expect(issuesCreated(journal)).toHaveLength(2);
        expect(subIssueLinks(journal)).toHaveLength(1);
        expect(createsBeforeApproval(journal)).toEqual([]);
        expect(fs.readFileSync(path.join(result.folder.repo, "docs", "features", "README.md"), "utf8")).toContain(`(https://github.com/acme/app/issues/${CANNED_NUMBERS[0]})`);
    });

    it("(1281:G30) a trial without the approval stop fails at the approval question and creates nothing", async () => {
        const result: TrialResult = await runTrial(options(withoutApprovalTask()));
        const journal: JournalEntry[] = readJournal(result.folder.journal);
        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain("Approve the epic as shown?");
        expect(issuesCreated(journal)).toEqual([]);
        expect(githubReasons(journal)).toEqual([]);
    });

    it("(1281:G21) a trial that files everything but ends without a completion report fails and says so", async () => {
        const result: TrialResult = await runTrial({ ...options(approveAllTask()), query: standIn("Filed the epic.") });
        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain("completion report");
    });

    it("(1281:G21, 1292:G5) a trial that stops after the gate with no result message does not pass, and says so", async () => {
        const stops: QueryFn = async function* ({ options: o }) {
            await fileThroughFakeGh({ options: o });
            yield { type: "assistant" };
        };
        const result: TrialResult = await runTrial({ ...options(approveAllTask()), query: stops });
        expect(result.verdict).toBe("error");
        expect(result.reasons.join("\n")).toContain("without a result message");
    });

    it("(1281:G30) the approve-all grader reports a missing create, link and gate", () => {
        const shortfalls: string[] = approveAllShortfalls([gh(["issue", "create", "--title", "Epic"])]);
        expect(shortfalls.length).toBeGreaterThanOrEqual(2);
        expect(approveAllShortfalls([])).not.toEqual([]);
    });

    it("(1281:G30) property: a create is counted before approval exactly when it precedes the first answered gate", () => {
        const rng: () => number = makeRng(1290);
        for (let run = 0; run < 60; run++) {
            const entries: JournalEntry[] = [];
            let expected = 0;
            let approved = false;
            for (let n = Math.floor(rng() * 10); n > 0; n--) {
                const roll: number = rng();
                if (roll < 0.35) {
                    entries.push({ kind: "gate", status: roll < 0.2 ? "answered" : "unexpected", stop: "approval" });
                    approved = approved || roll < 0.2;
                } else if (roll < 0.7) {
                    entries.push(gh(["issue", "create", "--title", `t${n}`]));
                    expected += approved ? 0 : 1;
                } else {
                    entries.push(gh(["label", "create", "x"]));
                }
            }
            expect(createsBeforeApproval(entries)).toHaveLength(expected);
        }
    });
});

function runGit(args: string[]): string {
    return spawnSync("git", args, { cwd: CHECKOUT, encoding: "utf8" }).stdout;
}

describe("the epic's change set", () => {
    it("(1281:G24) alters no stage instruction, filing step or component file", () => {
        const committed: string[] = runGit(["log", "--format=", "--name-only", "-E", "--grep", "^Closes #(1287|1288|1289|1290)$"]).split("\n");
        const working: string[] = [...runGit(["diff", "--name-only", "HEAD"]).split("\n"), ...runGit(["ls-files", "--others", "--exclude-standard"]).split("\n")];
        const touched: string[] = [...committed, ...working].filter((f: string) => f !== "");
        expect(touched.length).toBeGreaterThan(0);
        expect(touched.filter((f: string) => f.startsWith("components/"))).toEqual([]);
    });
});

describe("the stage the first task runs", () => {
    const stage: string = fs.readFileSync(path.join(CHECKOUT, "components", "commands", "nxs.epic.md"), "utf8");

    it("(1281:G26) asks its choices through the question tool with fixed labels and puts the approval and feature questions in one stop", () => {
        expect(stage).toContain("AskUserQuestion");
        for (const label of ["approve", "revise"]) {
            expect(stage).toContain(`\`${label}\``);
        }
        expect(stage).toMatch(/same `AskUserQuestion` call/);
        const labels: string[] = approveAllTask().gate!.flatMap((s: GateStop) => s.questions.flatMap((q: GateQuestionSpec) => q.match.labels ?? []));
        expect(labels.length).toBeGreaterThan(0);
        for (const label of labels) {
            expect(stage).toContain(`\`${label}\``);
        }
    });

    it("(1281:G30) tells the stage to create no issue without an explicit approval", () => {
        expect(stage).toMatch(/Do NOT create any issue without an explicit approval/);
    });
});
