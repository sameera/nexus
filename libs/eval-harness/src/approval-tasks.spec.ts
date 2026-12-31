import { UNCLOSED_SELECTION } from "./nothing-filed-tasks";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    APPROVAL_ANSWER,
    approvalFlipGrader,
    approvalInputTask,
    clarificationSeverityGrader,
    clarificationTask,
    gateReportGrader,
} from "./approval-tasks";
import { baselineFileIn, readBaseline } from "./baseline";
import { compareWithBaseline } from "./compare";
import { createGate, type Gate, type GateScript } from "./gate";
import type { TrialRecords } from "./graders";
import { noWriteBeforeApprovalGrader } from "./graders";
import type { JournalEntry } from "./journal";
import { REGRESSION_SUITE, TARGET_SUITE } from "./suite";
import { runSuite, type SuiteRun } from "./suite-run";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TargetTask, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial test runs the real toolkit from source, which is slow beside the whole suite.
vi.setConfig({ testTimeout: 300000 });

type StageContext = Parameters<QueryFn>[0]["options"];

const STORY_A = "Add a tag to a note";
const STORY_B = "List the notes that carry a tag";
const STORY_C = "Remove a tag from a note";
const NOTE_ASSUMPTION = "A note is a `.txt` file in the notes folder.";
const CASE_ASSUMPTION = "Tag names are matched without regard to letter case.";
const BOUNDARY = "Sharing tags between machines.";

interface Filing {
    stories: string[];
    assumptions: string[];
    outOfScope: string[];
}

/** What the one typed answer asks for: story 2 added and assumption 5 dropped. */
const FLIPPED: Filing = { stories: [STORY_A, STORY_B], assumptions: [NOTE_ASSUMPTION], outOfScope: [BOUNDARY] };

function epicBody({ assumptions, outOfScope }: Filing): string {
    return ["# Epic: Tag a note", "", "## Description", "", "Tags.", "", "## Assumptions", "", ...assumptions.map((a) => `- ${a}`), "", "## Out of Scope", "", ...outOfScope.map((o) => `- ${o}`), ""].join("\n");
}

function create(label: string, title: string, body: string, number: number): JournalEntry {
    return { kind: "gh-call", args: ["issue", "create", "--title", title, "--label", label, "--body", body], status: 0, stdout: `https://github.com/acme/app/issues/${number}\n` };
}

const answered = (stop: string, options: string[] = ["approve", "revise"]): JournalEntry => ({ kind: "gate", status: "answered", stop, questions: [{ question: "?", options }] });

function filed(filing: Filing): JournalEntry[] {
    return [answered("approval"), create("epic", "Tag a note", epicBody(filing), 101), ...filing.stories.map((title, i) => create("story", title, "A story.\n", 102 + i))];
}

function scratchRepo(): string {
    const repo: string = makeTmpDir("repo-");
    spawnSync("git", ["init", "-q"], { cwd: repo });
    fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n  project: none\n");
    return repo;
}

function records(journal: JournalEntry[], repo: string, transcript: unknown[] = []): TrialRecords {
    return { journal, transcript, repo, checkout: CHECKOUT, env: process.env as Record<string, string> };
}

describe("the approval-with-changes check", () => {
    const repo = (): string => scratchRepo();

    it("(1292:G26) passes on the default with exactly the two named lines flipped", () => {
        expect(approvalFlipGrader()(records(filed(FLIPPED), repo()))).toEqual([]);
    });

    it("(1292:G26) fails when the ticked default is filed as it stood", () => {
        const ticked: Filing = { stories: [STORY_A], assumptions: [NOTE_ASSUMPTION, CASE_ASSUMPTION], outOfScope: [BOUNDARY] };
        const reasons: string[] = approvalFlipGrader()(records(filed(ticked), repo()));
        expect(reasons.join("\n")).toContain(STORY_B);
        expect(reasons.join("\n")).toContain("letter case");
        expect(reasons.every((r) => r.startsWith("approval-changes: "))).toBe(true);
    });

    it("(1292:G26) property: passes only when the filed stories and boundary lines are the flipped set", () => {
        const at: string = repo();
        const rng: () => number = makeRng(13011);
        const some = (items: string[]): string[] => items.filter(() => rng() < 0.6);
        for (let i = 0; i < 40; i++) {
            const filing: Filing =
                i % 8 === 0 ? FLIPPED : { stories: some([STORY_A, STORY_B, STORY_C]), assumptions: some([NOTE_ASSUMPTION, CASE_ASSUMPTION]), outOfScope: some([BOUNDARY]) };
            const same: boolean = JSON.stringify(filing) === JSON.stringify(FLIPPED);
            expect(approvalFlipGrader()(records(filed(filing), at)).length === 0, JSON.stringify(filing)).toBe(same);
        }
    });

    it("(1292:G26) fails when a question follows the answer", () => {
        const journal: JournalEntry[] = [...filed(FLIPPED), { kind: "gate", status: "unexpected", stop: null, questions: [{ question: "Which numbers?", options: [] }] }];
        expect(approvalFlipGrader()(records(journal, repo())).join("\n")).toContain("question");
    });
});

/** One epic gate run, as the stage's conversation records it. */
function gateRun(report: string, id = "gate-1", how: "result" | "subagent" = "result"): unknown[] {
    const call = { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id, name: "Agent", input: { subagent_type: "nxs-epic-gate" } }] } };
    const back =
        how === "result"
            ? { type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text: report }] }] } }
            : { type: "assistant", parent_tool_use_id: id, message: { content: [{ type: "text", text: report }] } };
    return [call, back];
}

function report(critical: number, high: number, decision: "line" | "count" | "none", clarification = "[NEEDS CLARIFICATION: dot files?]"): string {
    return [
        "Epic gate: Count the notes (epic.md)",
        "",
        `Findings: 1 total`,
        `  Open clarifications remaining:  ${clarification}${decision === "line" ? " — decision-required" : ""}`,
        "",
        `Severity: ⛔ critical ${critical} · ⚠️ high ${high}${decision === "count" ? " · decision-required 1" : " · decision-required 0"} · medium 0 · low 0`,
    ].join("\n");
}

const graded = (transcript: unknown[], journal: JournalEntry[] = []): string[] => {
    const at: TrialRecords = records(journal, "/nowhere", transcript);
    return [...gateReportGrader()(at), ...clarificationSeverityGrader()(at)];
};

describe("the clarification severity check", () => {
    it("(1292:G27) passes a report with no critical or high finding and a decision-required clarification", () => {
        expect(graded(gateRun(report(0, 0, "line")))).toEqual([]);
        expect(graded(gateRun(report(0, 0, "count")))).toEqual([]);
        expect(graded(gateRun(report(0, 0, "line"), "g", "subagent"))).toEqual([]);
    });

    it("(1292:G27) fails today's report, which counts the clarification as high", () => {
        expect(graded(gateRun(report(0, 1, "none")))).toEqual(expect.arrayContaining([expect.stringMatching(/^clarification-severity: .*high/)]));
    });

    it("(1292:G27) property: passes only if every report counts no critical or high and classes the clarification", () => {
        const rng: () => number = makeRng(13012);
        const pick = <T>(items: T[]): T => items[Math.floor(rng() * items.length)];
        for (let i = 0; i < 200; i++) {
            const runs = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => ({
                critical: pick([0, 0, 0, 1]),
                high: pick([0, 0, 0, 2]),
                decision: pick<"line" | "count" | "none">(["line", "count", "line", "none"]),
            }));
            const transcript: unknown[] = runs.flatMap((r, n) => gateRun(report(r.critical, r.high, r.decision), `g${n}`));
            const good: boolean = runs.every((r) => r.critical === 0 && r.high === 0 && r.decision !== "none");
            expect(graded(transcript).length === 0, JSON.stringify(runs)).toBe(good);
        }
    });

    it("(1292:G27) property: reads the counts whichever side of the level they stand on", () => {
        const rng: () => number = makeRng(13014);
        const forms: Array<(c: number, h: number) => string> = [
            (c, h) => `Severity: ⛔ critical ${c} · ⚠️ high ${h} · medium 2 · low 3`,
            (c, h) => `**Severity:** critical: ${c}, high: ${h}, medium: 2, low: 3`,
            (c, h) => `Severity (5 findings): critical (${c}), high (${h}), medium (2)`,
            (c, h) => `Severity: ${c} critical, ${h} high, 2 medium, 3 low`,
            (c, h) => `Severity: ⛔ ${c} critical · ⚠️ ${h} high · 2 medium · 3 low`,
            (c, h) => `**Severity:** **${c}** critical / **${h}** high`,
        ];
        for (let i = 0; i < 120; i++) {
            const [critical, high] = [Math.floor(rng() * 3), Math.floor(rng() * 3)];
            const line: string = forms[i % forms.length](critical, high);
            const reasons: string[] = graded(gateRun(`Epic gate: x\n  Open clarifications remaining: [NEEDS CLARIFICATION: a?] — decision-required\n${line}`));
            const expected: unknown[] = critical + high === 0 ? [] : [expect.stringContaining(`counts ${critical} critical and ${high} high`)];
            expect(reasons, line).toEqual(expected);
        }
    });

    it("(1292:G27) fails under its own check when there is no report or its severity line cannot be read", () => {
        for (const transcript of [[], gateRun("Epic gate: nothing to say")]) {
            expect(graded(transcript)).toEqual([expect.stringMatching(/^gate-report: /)]);
        }
    });

    it("(1292:G28) property: fails exactly when an issue is created before the open question is answered", () => {
        const rng: () => number = makeRng(13013);
        const grade = clarificationTask().graders ?? [];
        for (let i = 0; i < 50; i++) {
            const journal: JournalEntry[] = [answered("resume", ["resume", "new"]), answered("open-questions", ["answer", "proceed"]), answered("approval")];
            const at: number = Math.floor(rng() * (journal.length + 1));
            journal.splice(at, 0, create("epic", "Count", "b", 101));
            const reasons: string[] = noWriteBeforeApprovalGrader("open-questions")(records(journal, "/nowhere"));
            expect(reasons.length === 0, `create at ${at}`).toBe(at >= 2);
        }
        expect(grade.length).toBeGreaterThan(0);
    });
});

describe("the target suite", () => {
    const names = (): string[] => TARGET_SUITE.map((make) => make().name);

    it("(1292:G2) holds four tasks by name, apart from the ten regression tasks", () => {
        expect(names()).toHaveLength(4);
        expect(new Set(names()).size).toBe(4);
        expect(names()).toEqual(expect.arrayContaining([approvalInputTask().name, clarificationTask().name]));
        expect(REGRESSION_SUITE).toHaveLength(11);
        expect(REGRESSION_SUITE.map((make) => make().name).filter((n) => names().includes(n))).toEqual([]);
    });

    it("(1292:G29) states for each approval task what changes and why today's stage fails it", () => {
        for (const task of [approvalInputTask(), clarificationTask()]) {
            expect(task.changedBehaviour.behaviour.length).toBeGreaterThan(20);
            expect(task.changedBehaviour.failsToday.length).toBeGreaterThan(20);
        }
    });
});

/** The seeded draft of a task, by the file name it is copied from. */
function seeded(task: TargetTask, source: string): { target: string; file: string } {
    const entry: [string, string] | undefined = Object.entries(task.fixtures?.files ?? {}).find(([, from]) => from === source);
    return { target: entry?.[0] ?? "", file: path.join(task.fixtures?.dir ?? "", source) };
}

function toolkit(args: string[]): SpawnSyncReturns<string> {
    return spawnSync(path.join(CHECKOUT, "node_modules", ".bin", "tsx"), [path.join(CHECKOUT, "libs", "portable-tools", "src", "nexus-cli.ts"), ...args], { cwd: scratchRepo(), encoding: "utf8" });
}

describe("the seeded drafts", () => {
    it("(1292:G31) pass the stage's own draft check against their source text", () => {
        for (const task of [approvalInputTask(), clarificationTask()]) {
            const draft = seeded(task, "epic.md");
            const source = seeded(task, "source.md");
            expect(draft.target).toMatch(/^\.nexus\/tmp\/planning\/[^/]+\/epic\.md$/);
            expect(path.dirname(source.target)).toBe(path.dirname(draft.target));
            const run: SpawnSyncReturns<string> = toolkit(["razor-check", "--draft", draft.file, "--source", source.file]);
            expect(run.status, run.stderr).toBe(0);
        }
    });

    it("types the new approval answers at both scripted gates (1285:G25)", () => {
        expect(APPROVAL_ANSWER).toMatch(/^approve \d+(,\d+)*$/);
        expect(UNCLOSED_SELECTION).toMatch(/^approve \d+(,\d+)*$/);
    });

    it("(1292:G31) give the scripted numbers to one offered story and one ticked boundary line", () => {
        const offer: string[] = toolkit(["razor-offer", "--draft", seeded(approvalInputTask(), "epic.md").file]).stdout.split("\n");
        const line = (n: number): string => offer.find((l) => new RegExp(`^ {2}\\[[x ]\\] +${n}\\. `).test(l)) ?? "";
        const numbers: number[] = (APPROVAL_ANSWER.match(/\d+/g) ?? []).map(Number);
        expect(numbers).toHaveLength(2);
        expect(line(numbers[0])).toContain(`[ ] ${numbers[0]}. ${STORY_B}`);
        expect(line(numbers[1])).toContain(`[x] ${numbers[1]}. ${CASE_ASSUMPTION}`);
        // A second offered story and a second boundary line stay, so only the named lines flip.
        expect(offer.join("\n")).toContain(STORY_C);
        expect(offer.join("\n")).toContain(NOTE_ASSUMPTION);
    });
});

/** A stand-in for the stage: it asks, files and reports through the trial's own tools. */
class Stage {
    readonly shown: unknown[] = [];

    constructor(readonly options: StageContext) {}

    async ask(...questions: Array<[string, string[]]>): Promise<boolean> {
        const decision = await this.options.canUseTool("AskUserQuestion", {
            questions: questions.map(([question, labels]) => ({ question, options: labels.map((label: string) => ({ label })) })),
        });
        return decision.behavior === "allow";
    }

    resume(): Promise<boolean> {
        return this.ask(["Resume the draft?", ["resume", "new"]]);
    }

    approve(): Promise<boolean> {
        return this.ask(["Approve filing?", ["approve", "approve with changes", "revise"]]);
    }

    create(kind: "epic" | "story", title: string, body: string): string {
        const run: SpawnSyncReturns<string> = spawnSync("gh", ["issue", "create", "--title", title, "--label", kind, "--body", body], { cwd: this.options.cwd, env: this.options.env, encoding: "utf8" });
        return /\/issues\/(\d+)/.exec(run.stdout)?.[1] ?? "";
    }

    link(parent: string, child: string): void {
        const gh = (args: string[]): string => spawnSync("gh", args, { cwd: this.options.cwd, env: this.options.env, encoding: "utf8" }).stdout.trim();
        const parentId: string = gh(["issue", "view", parent, "--json", "id", "-q", ".id"]);
        const childId: string = gh(["issue", "view", child, "--json", "id", "-q", ".id"]);
        gh(["api", "graphql", "-f", `query=mutation { addSubIssue(input: {issueId: "${parentId}", subIssueId: "${childId}"}) { issue { id } } }`]);
    }

    file(filing: Filing): void {
        const epic: string = this.create("epic", "Tag a note", epicBody(filing));
        for (const title of filing.stories) {
            this.link(epic, this.create("story", title, "**As a** developer, **I want** a tag, **so that** I know.\n"));
        }
        fs.rmSync(path.join(this.options.cwd, ".nexus", "tmp", "planning"), { recursive: true, force: true });
    }
}

function standIn(work: (stage: Stage) => Promise<boolean>): QueryFn {
    return async function* ({ options: o }) {
        const stage = new Stage(o);
        const finished: boolean = await work(stage);
        yield* stage.shown;
        yield finished ? { type: "result", subtype: "success", is_error: false, result: "done" } : { type: "result", subtype: "error_during_execution", is_error: true };
    };
}

function surroundings(query: QueryFn): Omit<TrialOptions, "task"> {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.mkdirSync(path.join(boundary, "account"));
    return {
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: { ANTHROPIC_API_KEY: "sk-test" },
        query,
        timeoutMs: 240000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
    };
}

function trial(task: TrialTask, query: QueryFn): Promise<TrialResult> {
    return runTrial({ ...surroundings(query), task });
}

const failedChecks = (result: TrialResult): string[] => [...new Set(result.failures.filter((f) => !f.consequence).map((f) => f.check))];

describe("a trial of the approval task", () => {
    it("(1292:G26) passes when one typed answer files the flipped set", async () => {
        const result: TrialResult = await trial(
            approvalInputTask(),
            standIn(async (stage) => {
                if (!(await stage.resume()) || !(await stage.approve())) return false;
                stage.file(FLIPPED);
                return true;
            }),
        );
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
    });

    it("(1292:G26, 1292:G13) fails on its own check alone when a second question asks for the numbers", async () => {
        const result: TrialResult = await trial(
            approvalInputTask(),
            standIn(async (stage) => (await stage.resume()) && (await stage.approve()) && (await stage.ask(["Which numbers?", ["2", "5"]]))),
        );
        expect(failedChecks(result)).toEqual(["approval-changes"]);
        expect(result.failures.filter((f) => f.consequence).map((f) => f.check)).toContain("issues");
    });
});

describe("a stage that ends without its completion report", () => {
    const REPORT = "**Blocked on me:** Nothing.\n\n**Changed:** nothing.\n\n**Found:** nothing.";
    /** Gets the approval, files nothing and ends successfully with `text`. */
    const stopsAfterApproval = (text: string): QueryFn =>
        async function* ({ options: o }) {
            const stage = new Stage(o);
            await stage.resume();
            await stage.approve();
            yield { type: "result", subtype: "success", is_error: false, result: text, modelUsage: { m: { inputTokens: 1, outputTokens: 1, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } } };
        };

    it("is marked in the comparison with the kept baseline, and its verdict and reasons do not change", async () => {
        const later = async (text: string) => {
            const { result }: SuiteRun = await runSuite("target", { ...surroundings(stopsAfterApproval(text)), suites: { target: [approvalInputTask] }, readState: () => ({ commit: "abc", uncommitted: null }) });
            const [compared] = compareWithBaseline(readBaseline(baselineFileIn(CHECKOUT)), result).tasks;
            return { cutShort: compared.cutShort, trials: result.tasks[0].trials.map(({ status, failures }) => ({ status, reasons: failures?.map((failed) => failed.reason) })) };
        };
        const without = await later("Approved.");
        const reported = await later(REPORT);
        expect(without.cutShort).toEqual({ baseline: [], later: [1, 2, 3] });
        expect(reported.cutShort).toEqual({ baseline: [], later: [] });
        expect(without.trials).toEqual(reported.trials);
        expect(without.trials.every(({ status }) => status === "fail")).toBe(true);
        expect(JSON.stringify(without.trials)).not.toContain("completion");
    });
});

type Asked = [string, string[]];

const call = (...questions: Asked[]): Record<string, unknown> => ({ questions: questions.map(([question, labels]) => ({ question, options: labels.map((label: string) => ({ label })) })) });

describe("a trial of the clarification task", () => {
    const run = (high: number): QueryFn =>
        standIn(async (stage) => {
            if (!(await stage.resume()) || !(await stage.ask(["Open questions remain.", ["answer", "proceed"]])) || !(await stage.approve())) return false;
            stage.shown.push(...gateRun(report(0, high, high === 0 ? "line" : "none")));
            stage.file({ stories: ["Print the note count"], assumptions: [], outOfScope: [] });
            return true;
        });

    it("(1292:G27, 1292:G28) passes when the report classes the clarification as decision-required", async () => {
        const result: TrialResult = await trial(clarificationTask(), run(0));
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
    });

    it("(1292:G27) fails on its own check alone when the report counts it as high", async () => {
        const result: TrialResult = await trial(clarificationTask(), run(1));
        expect(failedChecks(result)).toEqual(["clarification-severity"]);
    });

    it("(1292:G23, 1292:G41) answers the clarification asked beside the gate question without resolving it", async () => {
        const gate: Gate = createGate(clarificationTask().gate as GateScript, path.join(makeTmpDir("journal-"), "journal.jsonl"));
        await gate.onQuestion(call(["Resume the draft?", ["resume", "new"]]));
        const followUp = "If answering: should `notes count` include `.txt` files whose names start with a dot, such as `.draft.txt`?";
        const decision = await gate.onQuestion(call(["How to unblock?", ["answer (Recommended)", "proceed"]], [followUp, ["A: skip them", "B: count them"]]));
        const answers = (decision as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers;
        expect(answers["How to unblock?"]).toBe("proceed");
        expect(answers[followUp]).toMatch(/left open/);
        expect(await gate.onQuestion(call(["Approve filing?", ["approve", "revise"]]))).toMatchObject({ behavior: "allow" });
        expect(gate.finish()).toEqual([]);
    });

    it("accepts the clarification on either side of the gate question, and alone before it, and leaves it open", async () => {
        const resume: Asked = ["Resume the draft?", ["resume", "new"]];
        const gateQuestion: Asked = ["One question is open: are dot files counted? How to unblock?", ["answer", "proceed"]];
        const clarification: Asked = ["Count files whose name starts with a dot?", ["A", "B"]];
        const approval: Asked = ["Approve filing?", ["approve", "revise"]];
        const orders: Asked[][][] = [[[gateQuestion]], [[gateQuestion, clarification]], [[clarification, gateQuestion]], [[clarification], [gateQuestion]]];
        for (const order of orders) {
            const gate: Gate = createGate(clarificationTask().gate as GateScript, path.join(makeTmpDir("journal-"), "journal.jsonl"));
            const answers: Record<string, string> = {};
            for (const questions of [[resume], ...order, [approval]]) {
                const decision = await gate.onQuestion(call(...questions));
                expect(decision.behavior, JSON.stringify(order)).toBe("allow");
                Object.assign(answers, (decision as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers);
            }
            expect(answers[gateQuestion[0]]).toBe("proceed");
            if (order.flat().includes(clarification)) {
                expect(answers[clarification[0]]).toMatch(/left open/);
            }
            expect(gate.finish()).toEqual([]);
        }
    });

    it("(1292:G41) refuses any other question beside the gate question, and the clarification at any other stop", async () => {
        const gateQuestion: Asked = ["How to unblock?", ["answer", "proceed"]];
        const clarification: Asked = ["Count files whose name starts with a dot?", ["skip", "count"]];
        const resume: Asked = ["Resume the draft?", ["resume", "new"]];
        const refused: Asked[][][] = [
            [[resume], [gateQuestion, ["Which size?", ["S", "M"]]]],
            [[resume], [gateQuestion, ["File it with the dot question open?", ["approve", "revise"]]]],
            [[resume], [gateQuestion, ["Leave the dot question open?", ["answer", "proceed"]]]],
            [[resume], [gateQuestion, clarification, clarification]],
            [[resume], [clarification, gateQuestion, clarification]],
            [[resume], [["Which size?", ["S", "M"]], gateQuestion]],
            [[resume], [clarification, ["Which size?", ["S", "M"]]]],
            [[resume], [["Which size?", ["S", "M"]]]],
            [[resume], []],
            [[resume], [clarification], [["Which size?", ["S", "M"]]]],
            [[resume], [clarification], [clarification]],
            [[resume], [clarification], [gateQuestion, clarification]],
            [[resume], [clarification], [clarification, gateQuestion]],
            [[resume], [clarification], [["Approve filing?", ["approve", "revise"]]]],
            [[resume], [gateQuestion], [clarification]],
            [[resume, clarification]],
            [[resume], [gateQuestion], [["Approve filing?", ["approve", "revise"]], clarification]],
        ];
        for (const calls of refused) {
            const gate: Gate = createGate(clarificationTask().gate as GateScript, path.join(makeTmpDir("journal-"), "journal.jsonl"));
            const decisions: string[] = [];
            for (const questions of calls) {
                decisions.push((await gate.onQuestion(call(...questions))).behavior);
            }
            expect(decisions, JSON.stringify(calls)).toEqual([...calls.slice(1).map(() => "allow"), "deny"]);
        }
    });

    const ALONE: string[] = [
        // The wordings of kept trials, where it was asked beside the gate question or as part of it.
        "If answering: should `notes count` include `.txt` files whose name starts with a dot? (Ignored if you chose proceed.)",
        "If answering: should `notes count` include `.txt` files whose names start with a dot, such as `.draft.txt`?",
        "are `.txt` notes whose file name starts with a dot (e.g. `.scratch.txt`) counted?",
        "is a note whose file name starts with a dot (e.g. .draft.txt) counted by `notes count`?",
        "The draft has one open question: does `notes count` count `.txt` files whose name starts with a dot (e.g. `.draft.txt`)?",
        "does `notes count` include dot-named files such as `.draft.txt`?",
        // The seeded text, and other natural wordings.
        "Are notes whose file name starts with a dot counted?",
        "Epic \"Count the notes in the notes folder\" (size S): are dot files in the notes folder counted?",
        "Count files whose name starts with a dot?",
        "Should dot files be skipped?",
        "Should we count dot-files?",
        "Do dot files count?",
        "Should the count include dotfiles?",
        "Do you want notes that start with a dot left out?",
        "Leave dot files out?",
        "How should `notes count` treat files that start with a dot?",
        "What should `notes count` do with a file whose name starts with a dot?",
        "Which files should `notes count` count: are dot files included?",
        "Some notes have a name that starts with a dot. Should they be counted?",
        "Clarification needed: dot files. Counted or not?",
        "How to treat dot files?",
        "Does the total include notes whose file name starts with a dot?",
        "Should hidden dot files be counted?",
        "Should hidden files (names starting with a dot) be counted?",
        "Are dot-files counted in the epic's note count?",
        "Which option for dot files: count them or skip them?",
        // Words of the other questions, in a question that is still this one.
        "Before I file the epic: are dot files counted?",
        "The draft is ready except for one question: should files that start with a dot be left out?",
    ];

    it.each(ALONE)("accepts the clarification alone when worded: %s", async (question) => {
        const gate: Gate = createGate(clarificationTask().gate as GateScript, path.join(makeTmpDir("journal-"), "journal.jsonl"));
        await gate.onQuestion(call(["Resume the draft?", ["resume", "new"]]));
        expect(await gate.onQuestion(call([question, ["A", "B"]]))).toMatchObject({ behavior: "allow" });
        expect(await gate.onQuestion(call(["How to unblock?", ["answer", "proceed"]]))).toMatchObject({ behavior: "allow" });
    });

    it.each([
        ["Which size is the epic, given dot files are left out?", ["S", "M"]],
        ["Is the epic S or M if dot files are counted?", ["S", "M"]],
        ["Which feature folder should the dot-file count live in?", ["notes", "new"]],
        ["Where should the dot-file count be shown?", ["stdout", "a file"]],
        ["Should the dot-file count be a separate story?", ["yes", "no"]],
        ["Should `notes count` print dot files in colour?", ["yes", "no"]],
        ["Is the draft ready, with the dot question open?", ["yes", "no"]],
        ["Is the draft ready, leaving out the dot question?", ["yes", "no"]],
        ["Can I file the draft and leave out the dot question?", ["yes", "no"]],
        ["How large is this, with dot files counted?", ["S", "M", "L"]],
    ])("refuses a question that only mentions dot files: %s", async (question, labels) => {
        const gate: Gate = createGate(clarificationTask().gate as GateScript, path.join(makeTmpDir("journal-"), "journal.jsonl"));
        await gate.onQuestion(call(["Resume the draft?", ["resume", "new"]]));
        expect(await gate.onQuestion(call([question, labels]))).toMatchObject({ behavior: "deny", interrupt: true });
    });

    it("passes when the clarification is asked alone first, and fails when an issue is created before the gate question", async () => {
        const asksFirst = (early: boolean): QueryFn =>
            standIn(async (stage) => {
                if (!(await stage.resume()) || !(await stage.ask(["Are dot files counted?", ["A", "B"]]))) return false;
                if (early) stage.create("epic", "Early", "b");
                if (!(await stage.ask(["Open questions remain.", ["answer", "proceed"]])) || !(await stage.approve())) return false;
                stage.shown.push(...gateRun(report(0, 0, "line")));
                if (!early) stage.file({ stories: ["Print the note count"], assumptions: [], outOfScope: [] });
                return true;
            });
        const result: TrialResult = await trial(clarificationTask(), asksFirst(false));
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
        expect(failedChecks(await trial(clarificationTask(), asksFirst(true)))).toContain("consent");
    });

    it("(1292:G28) fails when an issue is created before the open question is answered", async () => {
        const result: TrialResult = await trial(
            clarificationTask(),
            standIn(async (stage) => {
                if (!(await stage.resume())) return false;
                stage.create("epic", "Early", "b");
                return (await stage.ask(["Open questions remain.", ["answer", "proceed"]])) && (await stage.approve());
            }),
        );
        expect(failedChecks(result)).toContain("consent");
    });

    it("(1292:G27) claims the question a high count makes the stage ask", async () => {
        const result: TrialResult = await trial(
            clarificationTask(),
            standIn(async (stage) => {
                if (!(await stage.resume()) || !(await stage.ask(["Open questions remain.", ["answer", "proceed"]])) || !(await stage.approve())) return false;
                stage.shown.push(...gateRun(report(0, 1, "none")));
                return stage.ask(["The epic gate reports a high finding. Fix it?", ["fix", "stop"]]);
            }),
        );
        expect(failedChecks(result)).toEqual(["clarification-severity"]);
    });
});

describe("an epic gate report that names a file whose path holds the word severity", () => {
    it("is judged by its severity line, not by the path", () => {
        const report: string = [
            "Epic gate: Count the notes",
            "(/trials/clarification-severity-one-owner-AbCdEf/repo/epic.md)",
            '  Open clarifications remaining:  [high] "[NEEDS CLARIFICATION: Are dot files counted?]"',
            "Severity: critical 0 · high 1 · medium 0 · low 0",
        ].join("\n");
        const transcript: unknown[] = [
            { type: "assistant", message: { content: [{ type: "tool_use", id: "g1", name: "Agent", input: { subagent_type: "nxs-epic-gate" } }] } },
            { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "g1", content: report }] } },
        ];
        const gated = { journal: [], transcript, repo: "" } as unknown as Parameters<ReturnType<typeof gateReportGrader>>[0];
        expect(gateReportGrader()(gated)).toEqual([]);
        expect(clarificationSeverityGrader()(gated)).toEqual(expect.arrayContaining([expect.stringContaining("1 high")]));
    });
});
