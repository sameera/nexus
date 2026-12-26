import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { appendJournal } from "./journal";
import { gradeTrial, type GraderQueryFn, type GraderQueryOptions, type ModelGrade } from "./model-grade";
import { GRADER_MODEL } from "./models";
import { renderResult } from "./suite-render";
import { continueSuite, runSuite, type SuiteOptions, type SuiteResult } from "./suite-run";
import { plainTask, SUCCESS, surroundings } from "./suite-test-support";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { createTrialFolder, type TrialFolder } from "./trial-folder";
import { runTrial, type QueryFn, type TrialResult } from "./trial-runner";

afterEach(cleanTmpDirs);

interface Filed {
    number: number;
    title: string;
    body: string;
    label?: string;
    status?: number;
}

/** Write the journal entry the fake gh records for one issue create. */
function create(journal: string, filed: Filed): void {
    appendJournal(journal, {
        kind: "gh-call",
        args: ["issue", "create", "--title", filed.title, "--label", filed.label ?? "story", "--body-file", "/tmp/body.md"],
        bodies: { "/tmp/body.md": filed.body },
        outcome: "answered",
        status: filed.status ?? 0,
        stdout: filed.status === undefined ? `https://github.com/acme/app/issues/${filed.number}\n` : "",
    });
}

/** A stage stand-in that files the given issues and finishes with the given result. */
function files(filed: Filed[], result: unknown = SUCCESS): QueryFn {
    return async function* ({ options }) {
        const journal: string = path.join(options.cwd, "..", "records", "journal.jsonl");
        filed.forEach((f: Filed) => create(journal, f));
        yield result;
    };
}

interface Call {
    prompt: string;
    options: GraderQueryOptions;
    /** Everything the call hands the model. */
    input: string;
}

/** A grading-model stand-in: the nth call answers with what `answer` gives for it. */
function grader(answer: (call: number) => string | Error = () => '{"faults":[]}'): { query: GraderQueryFn; calls: Call[] } {
    const calls: Call[] = [];
    const query: GraderQueryFn = async function* ({ prompt, options }) {
        calls.push({ prompt, options, input: `${options.systemPrompt}\n${prompt}` });
        const reply: string | Error = answer(calls.length);
        if (reply instanceof Error) {
            throw reply;
        }
        yield { type: "result", subtype: "success", is_error: false, result: reply };
    };
    return { query, calls };
}

const STORY: Filed = { number: 4711, title: "Zebra counting", body: "**As a** lead **I want** a cache **so that** it is fast\n\n- [ ] implement caching" };
const FAULT = '{"faults":[{"story":"S1","rule":"system: no measurable criterion"}]}';

const RUBRIC_AGENT: string = fs.readFileSync(path.join(CHECKOUT, "components/agents/nxs-epic-gate.md"), "utf8");

function trialFolder(filed: Filed[]): TrialFolder {
    const folder: TrialFolder = createTrialFolder({ root: makeTmpDir("grade-"), taskName: "g" });
    filed.forEach((f: Filed) => create(folder.journal, f));
    return folder;
}

function grade(folder: TrialFolder, query: GraderQueryFn, checkout: string = CHECKOUT): Promise<ModelGrade> {
    return gradeTrial({ folder, checkout, credential: { name: "ANTHROPIC_API_KEY", value: "sk-test" }, query });
}

/** A checkout like this one, except for the text of the epic gate agent. */
function checkoutWithAgent(agent: string): string {
    const checkout: string = makeTmpDir("checkout-");
    for (const name of ["node_modules", "libs"]) {
        fs.symlinkSync(path.join(CHECKOUT, name), path.join(checkout, name));
    }
    fs.mkdirSync(path.join(checkout, "components", "agents"), { recursive: true });
    fs.writeFileSync(path.join(checkout, "components", "agents", "nxs-epic-gate.md"), agent);
    return checkout;
}

const trial = (query: QueryFn, graderQuery: GraderQueryFn): Promise<TrialResult> => runTrial({ ...surroundings(query), graderQuery, task: plainTask("g") });

describe("what the grader is given", () => {
    it("(1292:G18) gives the rubric and the filed story bodies, in one call with no tools and no settings", async () => {
        const stub: Filed = { number: 4713, title: "Later work", body: "STUB BODY", label: "epic" };
        const second: Filed = { number: 4712, title: "Otter sorting", body: "second body" };
        const model = grader();
        await grade(trialFolder([{ ...stub, label: "epic" }, STORY, second]), model.query);
        expect(model.calls).toHaveLength(1);
        const { input, options } = model.calls[0];
        expect(input).toContain(STORY.body);
        expect(input).toContain(second.body);
        expect(input).toContain("Acceptance-criteria quality");
        expect(input).toContain("Story well-formedness");
        expect(input).not.toContain(stub.body);
        expect(input).not.toContain("Open clarifications");
        for (const hidden of [STORY.title, second.title, "4711", "4712", "github.com"]) {
            expect(input).not.toContain(hidden);
        }
        expect(options.tools).toEqual([]);
        expect(options.settingSources).toEqual([]);
    });

    it("(1292:G18) property: no title, number or label of any filed story reaches the grader", async () => {
        const rng: () => number = makeRng(129218);
        const folder: TrialFolder = trialFolder([]);
        const word = (): string => `q${Math.floor(rng() * 1e9)}z`;
        for (let i = 0; i < 25; i++) {
            fs.writeFileSync(folder.journal, "");
            const filed: Filed[] = Array.from({ length: 1 + Math.floor(rng() * 4) }, () => ({ number: 100000 + Math.floor(rng() * 1e6), title: word(), body: word(), label: `story,${word()}` }));
            filed.forEach((f) => create(folder.journal, f));
            const model = grader();
            await grade(folder, model.query);
            for (const f of filed) {
                expect(model.calls[0].input).toContain(f.body);
                for (const hidden of [f.title, String(f.number), f.label?.split(",")[1] as string]) {
                    expect(model.calls[0].input).not.toContain(hidden);
                }
            }
        }
    });
});

describe("the rubric", () => {
    it("(1292:G19) is read from the epic gate agent when grading runs", async () => {
        const model = grader();
        const changed: string = RUBRIC_AGENT.replace("### 2. Story well-formedness", "A RULE ADDED TODAY\n\n### 2. Story well-formedness");
        const before: ModelGrade = await grade(trialFolder([STORY]), model.query);
        const after: ModelGrade = await grade(trialFolder([STORY]), model.query, checkoutWithAgent(changed));
        expect(model.calls[1].input).toContain("A RULE ADDED TODAY");
        expect(before).toMatchObject({ status: "graded" });
        expect(after).toMatchObject({ status: "graded" });
        expect((after as { rubric: string }).rubric).not.toBe((before as { rubric: string }).rubric);
    });

    it("(1292:G19) stops the grading and names a section that is missing", async () => {
        for (const section of ["Acceptance-criteria quality", "Story well-formedness"]) {
            const model = grader();
            const result: ModelGrade = await grade(trialFolder([STORY]), model.query, checkoutWithAgent(RUBRIC_AGENT.replace(section, "Renamed")));
            expect(result).toMatchObject({ status: "missing", cause: expect.stringContaining(section) });
            expect(model.calls).toHaveLength(0);
        }
    });

    it("(1292:G19) has no second copy in the harness", () => {
        const sentences: string[] = ["at least one AC must state a **measurable criterion**", "Each story is independently meaningful (INVEST)"];
        for (const sentence of sentences) {
            expect(RUBRIC_AGENT).toContain(sentence);
        }
        const src: string = path.join(CHECKOUT, "libs/eval-harness/src");
        for (const file of fs.readdirSync(src).filter((f) => !f.endsWith(".spec.ts"))) {
            const text: string = fs.readFileSync(path.join(src, file), "utf8");
            expect(sentences.filter((s) => text.includes(s))).toEqual([]);
        }
    });

    it("(1292:G19) property: whatever the two sections say reaches the grader, and nothing from other sections", async () => {
        const rng: () => number = makeRng(129219);
        const folder: TrialFolder = trialFolder([STORY]);
        const checkout: string = checkoutWithAgent("");
        for (let i = 0; i < 25; i++) {
            const [a, b, other] = [0, 1, 2].map(() => `r${Math.floor(rng() * 1e9)}r`);
            const model = grader();
            fs.writeFileSync(
                path.join(checkout, "components", "agents", "nxs-epic-gate.md"),
                `# Gate\n\n### 1. Acceptance-criteria quality\n\n${a}\n\n### 2. Story well-formedness\n\n${b}\n\n### 3. Consistency\n\n${other}\n`,
            );
            await grade(folder, model.query, checkout);
            expect(model.calls[0].input).toContain(a);
            expect(model.calls[0].input).toContain(b);
            expect(model.calls[0].input).not.toContain(other);
        }
    });
});

describe("the grade beside the verdict", () => {
    it("(1292:G20) names each faulted story and the rule it fails, and leaves a pass a pass", async () => {
        const result: TrialResult = await trial(files([STORY]), grader(() => FAULT).query);
        expect(result.verdict).toBe("pass");
        expect(result.reasons).toEqual([]);
        expect(result.modelGrade).toMatchObject({ status: "graded", model: GRADER_MODEL, faults: [{ story: 4711, title: STORY.title, rule: "system: no measurable criterion" }] });
        expect(JSON.parse(fs.readFileSync(result.folder.result, "utf8"))).toMatchObject({ verdict: "pass", modelGrade: result.modelGrade });
    });

    it("(1292:G20) property: no grade or grading failure changes a pass, a fail or an error", async () => {
        const rng: () => number = makeRng(129220);
        const endings: Array<[unknown, TrialResult["verdict"]]> = [
            [SUCCESS, "pass"],
            [{ type: "result", subtype: "error_max_turns", is_error: true }, "fail"],
            [{ type: "result", subtype: "error_during_execution", is_error: true, api_error_status: 529 }, "error"],
        ];
        for (const [ending, verdict] of endings) {
            const answer: string | Error = [FAULT, '{"faults":[]}', "no json", new Error("down")][Math.floor(rng() * 4)];
            const result: TrialResult = await trial(files([STORY], ending), grader(() => answer).query);
            expect(result.verdict).toBe(verdict);
        }
    });

    it("(1292:G20) tries a failed grading call once more", async () => {
        for (const first of [new Error("overloaded"), "not a grade", '{"faults":[{"story":"S9","rule":"x"}]}']) {
            const model = grader((n) => (n === 1 ? first : FAULT));
            expect(await grade(trialFolder([STORY]), model.query)).toMatchObject({ status: "graded" });
            expect(model.calls).toHaveLength(2);
        }
    });

    it("(1292:G20) records a missing grade with its cause after two failed calls", async () => {
        const model = grader(() => new Error("overloaded"));
        const result: TrialResult = await trial(files([STORY]), model.query);
        expect(model.calls).toHaveLength(2);
        expect(result.verdict).toBe("pass");
        expect(result.modelGrade).toMatchObject({ status: "missing", model: GRADER_MODEL, cause: expect.stringContaining("overloaded") });
    });

    it("never calls a real model to grade what a stand-in stage filed", async () => {
        const result: TrialResult = await runTrial({ ...surroundings(files([STORY])), task: plainTask("g") });
        expect(result.modelGrade).toMatchObject({ status: "missing" });
    });
});

describe("a trial that filed no story", () => {
    it("(1292:G21) records that no grade applies and makes no grading call", async () => {
        const model = grader();
        const result: TrialResult = await trial(files([{ ...STORY, label: "epic" }, { ...STORY, status: 1 }]), model.query);
        expect(result.modelGrade).toMatchObject({ status: "not-applicable" });
        expect(model.calls).toHaveLength(0);
    });

    it("(1292:G21) property: any set of creates without a filed story makes no call", async () => {
        const rng: () => number = makeRng(129221);
        const folder: TrialFolder = trialFolder([]);
        const model = grader();
        const kinds: Array<Partial<Filed>> = [{ label: "epic" }, { label: "epic,unplanned" }, { label: "initiative" }, { label: "story", status: 1 }];
        for (let i = 0; i < 25; i++) {
            fs.writeFileSync(folder.journal, "");
            Array.from({ length: Math.floor(rng() * 4) }, () => kinds[Math.floor(rng() * kinds.length)]).forEach((k) => create(folder.journal, { ...STORY, ...k }));
            expect(await grade(folder, model.query)).toMatchObject({ status: "not-applicable" });
        }
        expect(model.calls).toHaveLength(0);
    });
});

describe("grading in a suite run", () => {
    const suite = (graderQuery: GraderQueryFn, stage: QueryFn): SuiteOptions => ({
        ...surroundings(stage),
        graderQuery,
        suites: { regression: [() => plainTask("r1")] },
        readState: () => ({ commit: "abc", uncommitted: null }),
    });
    const grades = (result: SuiteResult) => result.tasks[0].trials.map((t) => t.modelGrade?.status);

    it("(1292:G43) grades on Opus 5.6 and states it with every grade", async () => {
        const model = grader();
        const { result } = await runSuite("regression", suite(model.query, files([STORY])));
        expect(model.calls.map((c) => c.options.model)).toEqual(Array(3).fill("claude-opus-5-6"));
        expect(result.graderModel).toBe("claude-opus-5-6");
        expect(result.tasks[0].trials[0].modelGrade).toMatchObject({ model: "claude-opus-5-6" });
    });

    it("(1292:G20) fills a missing grade when the run is continued, without running the stage again", async () => {
        let stages = 0;
        const stage: QueryFn = async function* (params) {
            stages++;
            yield* files([STORY])(params);
        };
        const down = grader((n) => (n <= 2 ? new Error("down") : FAULT));
        const opts: SuiteOptions = suite(down.query, stage);
        const first = await runSuite("regression", opts);
        expect(first.result.complete).toBe(true);
        expect(grades(first.result)).toEqual(["missing", "graded", "graded"]);
        expect(renderResult(first.result, first.runDir)).toContain("--continue");

        const then = await continueSuite(first.runDir, opts);
        expect(stages).toBe(3);
        expect(grades(then.result)).toEqual(["graded", "graded", "graded"]);
        expect(then.result.tasks[0].trials.map((t) => t.status)).toEqual(["pass", "pass", "pass"]);
        const folder: string = then.result.tasks[0].trials[0].folder as string;
        expect(JSON.parse(fs.readFileSync(path.join(folder, "records", "result.json"), "utf8")).modelGrade.status).toBe("graded");
        expect(renderResult(then.result, first.runDir)).toContain("system: no measurable criterion");
    });

    it("(1292:G11, 1292:G20) keeps an ended trial when the run is cut off while it is graded", async () => {
        let stages = 0;
        const stage: QueryFn = async function* (params) {
            stages++;
            yield* files([STORY])(params);
        };
        const cut: string = path.join(makeTmpDir("cut-"), "run");
        const cutOff: GraderQueryFn = async function* () {
            // What a crash at this moment would leave on disk.
            if (!fs.existsSync(cut)) {
                const runs: string = path.join(opts.trialsRoot as string, "suite-runs");
                fs.cpSync(path.join(runs, fs.readdirSync(runs)[0]), cut, { recursive: true });
            }
            yield { type: "result", subtype: "success", is_error: false, result: FAULT };
        };
        const opts: SuiteOptions = suite(cutOff, stage);
        const whole = await runSuite("regression", opts);
        expect(whole.result.tasks[0].trials).toHaveLength(3);
        expect(grades(whole.result)).toEqual(["graded", "graded", "graded"]);
        expect(stages).toBe(3);

        const then = await continueSuite(cut, opts);
        expect(stages).toBe(5);
        expect(then.result.tasks[0].trials.map((t) => t.status)).toEqual(["pass", "pass", "pass"]);
        expect(grades(then.result)).toEqual(["graded", "graded", "graded"]);
    });

    it("(1292:G20) keeps a grade missing when the trial's records are gone", async () => {
        const down = grader(() => new Error("down"));
        const opts: SuiteOptions = suite(down.query, files([STORY]));
        const first = await runSuite("regression", opts);
        fs.rmSync(first.result.tasks[0].trials[0].folder as string, { recursive: true });
        const then = await continueSuite(first.runDir, opts);
        expect(grades(then.result)[0]).toBe("missing");
    });
});
