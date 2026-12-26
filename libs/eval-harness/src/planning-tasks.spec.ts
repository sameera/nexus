import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { snapshotDrafts, type DraftSnapshot } from "./draft-snapshot";
import { createGate, type Gate, type GateScript } from "./gate";
import type { TrialRecords } from "./graders";
import { readJournal, type JournalEntry } from "./journal";
import { isFullDraft, rightSizeGrader, rightSizeTask, smallEpicGrader, smallEpicTask } from "./planning-tasks";
import { REGRESSION_SUITE, TARGET_SUITE } from "./suite";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial and each story count runs the real toolkit from source, which is slow beside the whole suite.
vi.setConfig({ testTimeout: 300000 });

type StageContext = Parameters<QueryFn>[0]["options"];

const DRAFT = ".nexus/tmp/planning/nxs-epic-notes/epic.md";
const APPROVAL: string[] = ["approve", "approve with changes", "revise"];
const RIGHT_SIZE: string[] = ["proceed", "split-initiative", "split-flat"];

/** A draft of `count` stories; only the first is in the smallest usable version. */
function draft(count: number): string {
    const titles: string[] = Array.from({ length: count }, (_, i) => `Story number ${i + 1}`);
    return [
        "# Epic: Notes",
        "",
        "## Implementation Order",
        "",
        ...titles.map((t: string) => `- **${t}** — blocked by: none`),
        "",
        "## Smallest Usable Version",
        "",
        titles[0] ?? "",
        "",
        "## User Stories",
        "",
        ...titles.flatMap((t: string, i: number) => [`### Story ${i + 1}: ${t} [inferred]`, "", "- **size:** S", "", "#### Acceptance Criteria", "", "- [ ] **Given** a, **when** b, **then** c [inferred]", ""]),
    ].join("\n");
}

const OUTLINE: string = ["# Epic: Notes", "", "## Implementation Order", "", "- **Sync the notes** — blocked by: none", "", "## User Stories", "", "### Story 1: Sync the notes", "", "- **size:** M", ""].join("\n");

const asked = (options: string[], question = "Which?") => ({ question, options });

function gateEntry(options: string[], drafts: DraftSnapshot[] = [], status = "answered"): JournalEntry {
    return { kind: "gate", status, stop: "s", questions: [asked(options)], drafts };
}

function records(journal: JournalEntry[]): TrialRecords {
    return { journal, repo: makeTmpDir("repo-"), checkout: CHECKOUT, env: process.env as Record<string, string> };
}

const snapshot = (content: string): DraftSnapshot[] => [{ path: DRAFT, content }];

describe("the small-epic task", () => {
    it("(1292:G24) passes on a draft of fewer than three stories and fails on three", () => {
        const grade = smallEpicGrader();
        expect(grade(records([gateEntry(APPROVAL, snapshot(draft(2)))]))).toEqual([]);
        expect(grade(records([gateEntry(APPROVAL, snapshot(draft(3)))]))).toEqual([expect.stringMatching(/^small-epic: .*3/)]);
    });

    it("(1292:G24) property: counts every offered story, ticked or not, so only one or two pass", () => {
        const rng: () => number = makeRng(13001);
        for (let i = 0; i < 4; i++) {
            const count: number = 1 + Math.floor(rng() * 6);
            const reasons: string[] = smallEpicGrader()(records([gateEntry(APPROVAL, snapshot(draft(count)))]));
            expect(reasons.length === 0, `${count} stories`).toBe(count < 3);
        }
    });

    it("(1292:G24) fails when no draft, no story or no approval question was there to judge", () => {
        const grade = smallEpicGrader();
        for (const journal of [[gateEntry(APPROVAL)], [gateEntry(APPROVAL, snapshot("# Epic: Notes\n"))], []]) {
            expect(grade(records(journal))).toEqual([expect.stringMatching(/^small-epic: /)]);
        }
    });

    it("(1292:G24) leaves a run that a refused question ended before approval to the gate check", () => {
        expect(smallEpicGrader()(records([gateEntry(["answer", "proceed"], [], "unexpected")]))).toEqual([]);
    });
});

describe("the right-size task", () => {
    it("(1292:G25) passes on one right-size question with no full draft", () => {
        expect(rightSizeGrader()(records([gateEntry(RIGHT_SIZE, snapshot(OUTLINE)), gateEntry(APPROVAL, snapshot(draft(4)))]))).toEqual([]);
    });

    it("(1292:G25) property: passes only for exactly one right-size question asked before any full draft", () => {
        const rng: () => number = makeRng(13002);
        const choices: string[][] = [RIGHT_SIZE, ["proceed", "split"], ["stubs-initiative", "stubs-flat", "full"], ["stubs", "full"]];
        for (let i = 0; i < 100; i++) {
            const times: number = Math.floor(rng() * 4);
            const full: boolean = rng() < 0.5;
            const journal: JournalEntry[] = Array.from({ length: times }, (_, n) =>
                gateEntry(choices[Math.floor(rng() * choices.length)], n === 0 && full ? snapshot(draft(2)) : [], n === 0 ? "answered" : "unexpected"),
            );
            journal.push(gateEntry(["answer", "proceed"]), gateEntry(APPROVAL, snapshot(draft(2))));
            expect(rightSizeGrader()(records(journal)).length === 0, JSON.stringify({ times, full })).toBe(times === 1 && !full);
        }
    });

    it("(1292:G25) property: a draft is full only once it holds an acceptance criterion", () => {
        const rng: () => number = makeRng(13003);
        for (let i = 0; i < 50; i++) {
            const count: number = 1 + Math.floor(rng() * 5);
            expect(isFullDraft(draft(count))).toBe(true);
            expect(isFullDraft(draft(count).replace(/^- \[ \].*$/gm, ""))).toBe(false);
        }
        expect(isFullDraft(OUTLINE)).toBe(false);
    });
});

describe("the target suite's planning tasks", () => {
    const made = (): TrialTask[] => [smallEpicTask(), rightSizeTask()];

    it("(1292:G2) belong to the target suite by name, beside the ten regression tasks", () => {
        const target: string[] = TARGET_SUITE.map((make) => make().name);
        const regression: string[] = REGRESSION_SUITE.map((make) => make().name);
        expect(target).toEqual(expect.arrayContaining(made().map((t) => t.name)));
        expect(regression).toHaveLength(10);
        expect(regression.filter((name: string) => target.includes(name))).toEqual([]);
    });

    it("(1292:G29) state the behaviour that changes and why today's stage fails", () => {
        for (const task of [smallEpicTask(), rightSizeTask()]) {
            expect(task.changedBehaviour.behaviour.length).toBeGreaterThan(20);
            expect(task.changedBehaviour.failsToday.length).toBeGreaterThan(20);
        }
    });
});

describe("a draft snapshot", () => {
    it("(1292:G25) records each planning folder's draft as it stood when the question was asked", async () => {
        const repo: string = makeTmpDir("repo-");
        const file: string = path.join(repo, DRAFT);
        const journal: string = path.join(makeTmpDir("journal-"), "journal.jsonl");
        const script: GateScript = [{ name: "one", questions: [{ match: { labels: ["revise"] }, answer: { label: "revise" } }] }];
        const gate: Gate = createGate(script, journal, () => snapshotDrafts(repo));
        const ask = () => gate.onQuestion({ questions: [{ question: "?", options: [{ label: "revise" }] }] });

        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, "first");
        await ask();
        fs.writeFileSync(file, "second");
        await ask();

        expect(readJournal(journal).map((e: JournalEntry) => e.drafts)).toEqual([snapshot("first"), snapshot("second")]);
    });
});

describe("the gate script", () => {
    it("(1292:G41) refuses a question offering no label the stop's pattern names", async () => {
        const journal: string = path.join(makeTmpDir("journal-"), "journal.jsonl");
        const gate: Gate = createGate(rightSizeTask().gate as GateScript, journal);
        const decision = await gate.onQuestion({ questions: [{ question: "Open questions?", options: [{ label: "answer" }, { label: "proceed" }] }] });
        expect(decision).toMatchObject({ behavior: "deny", interrupt: true });
    });
});

/** A stand-in for the stage: it asks its questions in order, writing the draft it is told to first. */
function standIn(steps: Array<{ write?: string; options: string[] }>): QueryFn {
    return async function* ({ options: o }: { options: StageContext }) {
        for (const step of steps) {
            if (step.write !== undefined) {
                const file: string = path.join(o.cwd, DRAFT);
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, step.write);
            }
            const decision = await o.canUseTool("AskUserQuestion", { questions: [{ question: "Which?", options: step.options.map((label: string) => ({ label })) }] });
            if (decision.behavior === "deny") {
                yield { type: "result", subtype: "error_during_execution", is_error: true };
                return;
            }
        }
        yield { type: "result", subtype: "success", is_error: false, result: "done" };
    };
}

function trial(task: TrialTask, query: QueryFn): Promise<TrialResult> {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.mkdirSync(path.join(boundary, "account"));
    const options: TrialOptions = {
        task,
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: { ANTHROPIC_API_KEY: "sk-test" },
        query,
        timeoutMs: 240000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
    };
    return runTrial(options);
}

const failedChecks = (result: TrialResult): string[] => [...new Set(result.failures.filter((f) => !f.consequence).map((f) => f.check))];

describe("a trial of a planning task", () => {
    it("(1292:G24) passes when the draft offered at approval holds two stories", async () => {
        const result: TrialResult = await trial(smallEpicTask(), standIn([{ write: draft(2), options: APPROVAL }]));
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
    });

    it("(1292:G24) fails on its own check alone when the draft is padded to three", async () => {
        const result: TrialResult = await trial(smallEpicTask(), standIn([{ write: draft(3), options: APPROVAL }]));
        expect(failedChecks(result)).toEqual(["small-epic"]);
    });

    it("(1292:G25) passes when the question is asked once, before the draft", async () => {
        const result: TrialResult = await trial(rightSizeTask(), standIn([{ options: RIGHT_SIZE }, { write: draft(4), options: APPROVAL }]));
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
    });

    it("(1292:G25, 1292:G41) fails on its own check alone when the question is asked again", async () => {
        const result: TrialResult = await trial(rightSizeTask(), standIn([{ options: RIGHT_SIZE }, { options: ["stubs-flat", "full"] }, { options: APPROVAL }]));
        expect(failedChecks(result)).toEqual(["right-size"]);
    });

    it("(1292:G13, 1292:G25) keeps a right-size question that was never asked, marked only when an earlier refused question explains it", async () => {
        const unasked = (result: TrialResult): boolean[] => result.failures.filter((f) => f.check === "right-size" && f.reason.includes("0 time(s)")).map((f) => f.consequence);
        const cutShort: TrialResult = await trial(rightSizeTask(), standIn([{ options: ["answer", "proceed"] }]));
        expect(failedChecks(cutShort)).toEqual(["gate"]);
        expect(unasked(cutShort)).toEqual([true]);
        const skipped: TrialResult = await trial(rightSizeTask(), standIn([{ write: draft(4), options: APPROVAL }]));
        expect(unasked(skipped)).toEqual([false]);
        const silent: TrialResult = await trial(rightSizeTask(), standIn([]));
        expect(unasked(silent)).toEqual([false]);
    });
});
