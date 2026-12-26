import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkoutState, type CheckoutState } from "./checkout-state";
import { approveAllTask } from "./first-task";
import { GRADER_MODEL, TRIAL_MODEL } from "./models";
import { REGRESSION_SUITE, SUITES, type SuiteTasks } from "./suite";
import { main } from "./suite-cli";
import { continueSuite, readSuiteResult, runSuite, summarize, type SuiteOptions, type SuiteRecord, type SuiteResult, type TrialEntry } from "./suite-run";
import { plainTask, streams, SUCCESS, surroundings } from "./suite-test-support";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialResult } from "./trial-runner";

afterEach(cleanTmpDirs);

const task = (name: string) => () => plainTask(name);
const TWO: SuiteTasks = { regression: [task("r1"), task("r2")], target: [task("other-suite-task")] };
const CLEAN: CheckoutState = { commit: "abc", uncommitted: null };

const LOST_CREDENTIAL: unknown[] = [{ type: "assistant", parent_tool_use_id: null, error: "authentication_failed", message: { id: "x", content: [] } }];

/** A stage whose nth call streams what `script` gives for it. */
function numbered(script: (call: number) => unknown[]): { query: QueryFn; calls: () => number } {
    let calls = 0;
    const query: QueryFn = async function* () {
        yield* script(++calls);
    };
    return { query, calls: () => calls };
}

function options(query: QueryFn = streams(SUCCESS), extra: Partial<SuiteOptions> = {}): SuiteOptions {
    return { ...surroundings(query), suites: TWO, readState: () => CLEAN, ...extra };
}

const trialsOf = (result: SuiteResult) => result.tasks.flatMap((t) => t.trials);

describe("a suite run", () => {
    it("(1292:G1) runs three trials of every task of the named suite and none of the other", async () => {
        const { result } = await runSuite("regression", options());
        expect(result.tasks.map((t) => t.task)).toEqual(["r1", "r2"]);
        expect(trialsOf(result).map((t) => t.status)).toEqual(Array(6).fill("pass"));
    });

    it("(1292:G1) property: for any pair of suites, exactly three trials per task of the named one start", async () => {
        const rng: () => number = makeRng(12921);
        for (let i = 0; i < 2; i++) {
            const some = (prefix: string): Array<() => ReturnType<typeof plainTask>> => Array.from({ length: 1 + Math.floor(rng() * 2) }, (_, n) => task(`${prefix}${n}`));
            const suites: SuiteTasks = { regression: some("r"), target: some("g") };
            const name: string = rng() < 0.5 ? "regression" : "target";
            const stage = numbered(() => [SUCCESS]);
            const { result } = await runSuite(name, options(stage.query, { suites }));
            expect(stage.calls()).toBe(3 * suites[name].length);
            expect(result.tasks.map((t) => t.task)).toEqual(suites[name].map((make) => make().name));
        }
    });

    it("(1292:G1) holds the ten regression tasks under the name the command takes", () => {
        expect(SUITES.regression).toBe(REGRESSION_SUITE);
        expect(Object.keys(SUITES).sort()).toEqual(["regression", "target"]);
    });

    it("(1292:G3) judges the reference task in a suite run by the check its single trial uses", async () => {
        const reference = SUITES.regression.find((make) => make().name === approveAllTask().name);
        const { result } = await runSuite("regression", options(streams(SUCCESS), { suites: { regression: [reference as SuiteTasks[string][number]] } }));
        expect(trialsOf(result)[0].failures?.map((f) => f.check)).toContain("approve-all");
    });

    it("(1292:G4) refuses an unknown suite, an empty suite or a missing credential before any trial", async () => {
        const stage = numbered(() => [SUCCESS]);
        const base: SuiteOptions = options(stage.query);
        await expect(runSuite("nope", base)).rejects.toThrow(/nope/);
        await expect(runSuite("regression", { ...base, suites: { regression: [] } })).rejects.toThrow(/no task/);
        await expect(runSuite("regression", { ...base, env: {} })).rejects.toThrow(/ANTHROPIC_API_KEY/);
        expect(stage.calls()).toBe(0);
        expect(fs.readdirSync(base.trialsRoot as string)).toEqual([]);
    });

    it("(1292:G4) property: any name that is not a suite is refused", async () => {
        const rng: () => number = makeRng(12924);
        const base: SuiteOptions = options();
        for (let i = 0; i < 30; i++) {
            const name = `x${Math.floor(rng() * 1e9)}`;
            await expect(runSuite(rng() < 0.2 ? "toString" : name, base)).rejects.toThrow(/suite/);
        }
        expect(fs.readdirSync(base.trialsRoot as string)).toEqual([]);
    });

    it("(1292:G39) gives every trial of a run its own folder, and keeps them all through a continuation", async () => {
        const stage = numbered((n) => (n === 2 ? LOST_CREDENTIAL : [SUCCESS]));
        const opts: SuiteOptions = options(stage.query);
        const first = await runSuite("regression", opts);
        const before: string[] = trialsOf(first.result).flatMap((t) => (t.folder === undefined ? [] : [t.folder]));
        const after: string[] = trialsOf((await continueSuite(first.runDir, opts)).result).map((t) => t.folder as string);
        const all: string[] = [...new Set([...before, ...after])];
        expect(all).toHaveLength(7);
        expect(all.every((f) => fs.existsSync(f))).toBe(true);
    });

    it("(1292:G43) runs trials on Sonnet 5.6 and states both models in every result", async () => {
        let asked: string | undefined;
        const spy: QueryFn = async function* ({ options: o }) {
            asked = o.model;
            yield SUCCESS;
        };
        const { result, runDir } = await runSuite("target", options(spy));
        expect(TRIAL_MODEL).toBe("claude-sonnet-5-6");
        expect(GRADER_MODEL).toBe("claude-opus-5-6");
        expect(asked).toBe(TRIAL_MODEL);
        expect(result).toMatchObject({ model: TRIAL_MODEL, graderModel: GRADER_MODEL });
        expect(readSuiteResult(runDir)).toMatchObject({ model: TRIAL_MODEL, graderModel: GRADER_MODEL });
        const single: TrialResult = await runTrial({ ...surroundings(), task: plainTask("g1") });
        expect(JSON.parse(fs.readFileSync(single.folder.result, "utf8"))).toMatchObject({ model: TRIAL_MODEL, graderModel: GRADER_MODEL });
    });

    it("states the commit and the stage file's size, and gives each trial's counts and files", async () => {
        const { result } = await runSuite("target", options());
        const stage: Buffer = fs.readFileSync(path.join(CHECKOUT, "components/commands/nxs.epic.md"));
        expect(result.commit).toBe("abc");
        expect(result.stageFile).toEqual({ lines: stage.toString("utf8").split("\n").length - 1, bytes: stage.length });
        expect(trialsOf(result)[0].counts?.tokens?.total).toBe(3);
        expect(trialsOf(result)[0]).toHaveProperty("filesRead");
    });
});

describe("continuing a run", () => {
    it("(1292:G10) reruns only the trials without a pass or a fail", async () => {
        const failed = { type: "result", subtype: "error_max_turns", is_error: true };
        const stage = numbered((n) => (n === 1 ? [failed] : n === 3 ? LOST_CREDENTIAL : [SUCCESS]));
        const opts: SuiteOptions = options(stage.query);
        const first = await runSuite("regression", opts);
        expect(trialsOf(first.result).map((t) => t.status)).toEqual(["fail", "pass", "error", "not run", "not run", "not run"]);
        const then = await continueSuite(first.runDir, opts);
        expect(stage.calls()).toBe(7);
        expect(trialsOf(then.result).map((t) => t.status)).toEqual(["fail", "pass", "pass", "pass", "pass", "pass"]);
        expect(trialsOf(then.result).slice(0, 2)).toEqual(trialsOf(first.result).slice(0, 2));
    });

    it("(1292:G10) property: refuses another commit, other uncommitted changes or another model, and starts no trial", async () => {
        const stage = numbered((n) => (n === 1 ? LOST_CREDENTIAL : [SUCCESS]));
        const opts: SuiteOptions = options(stage.query);
        const { runDir } = await runSuite("regression", opts);
        const rng: () => number = makeRng(129210);
        const hex = (): string => Math.floor(rng() * 1e9).toString(16);
        for (let i = 0; i < 20; i++) {
            const changed: Partial<SuiteOptions>[] = [
                { readState: () => ({ commit: hex(), uncommitted: null }) },
                { readState: () => ({ commit: "abc", uncommitted: hex() }) },
                { model: `claude-${hex()}` },
            ];
            await expect(continueSuite(runDir, { ...opts, ...changed[i % 3] })).rejects.toThrow(/commit|uncommitted|model/);
        }
        expect(stage.calls()).toBe(1);
    });

    it("(1292:G10) stops before the next trial when the checkout changes under the run, and keeps what ended", async () => {
        for (const changed of [{ commit: "def", uncommitted: null }, { commit: "abc", uncommitted: "1f" }]) {
            let state: CheckoutState = CLEAN;
            let dir = "";
            const stage = numbered(() => [SUCCESS]);
            const opts: SuiteOptions = options(stage.query, {
                readState: () => state,
                onTrial: (entry: TrialEntry, runDir: string) => {
                    dir = runDir;
                    state = entry.trial === 2 ? changed : state;
                },
            });
            await expect(runSuite("regression", opts)).rejects.toThrow(/commit|uncommitted/);
            expect(stage.calls()).toBe(2);
            state = CLEAN;
            const then = await continueSuite(dir, { ...opts, onTrial: undefined });
            expect(then.result.complete).toBe(true);
            expect(stage.calls()).toBe(6);
        }
    });

    it("(1292:G10) tells two states of uncommitted changes apart", () => {
        const repo: string = makeTmpDir("state-");
        const git = (...args: string[]) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: repo });
        git("init", "-q");
        fs.writeFileSync(path.join(repo, "a"), "1");
        git("add", "-A");
        git("commit", "-qm", "one");
        const clean: CheckoutState = checkoutState(repo);
        expect(clean.uncommitted).toBeNull();
        fs.writeFileSync(path.join(repo, "a"), "2");
        const edited: CheckoutState = checkoutState(repo);
        fs.writeFileSync(path.join(repo, "new"), "x");
        const added: CheckoutState = checkoutState(repo);
        fs.writeFileSync(path.join(repo, "new"), "y");
        const states = [edited, added, checkoutState(repo)].map((s) => s.uncommitted);
        expect(new Set(states).size).toBe(3);
        expect(states).not.toContain(null);
        expect(edited.commit).toBe(clean.commit);
    });

    it("(1292:G11) keeps the result of every ended trial when the run is cut off part-way", async () => {
        const opts: SuiteOptions = options(streams(SUCCESS));
        let ended = 0;
        let dir = "";
        await expect(
            runSuite("regression", {
                ...opts,
                onTrial: (_entry: TrialEntry, runDir: string) => {
                    dir = runDir;
                    if (++ended === 2) {
                        throw new Error("crash");
                    }
                },
            }),
        ).rejects.toThrow("crash");
        expect(trialsOf(readSuiteResult(dir)).map((t) => t.status)).toEqual(["pass", "pass", "not run", "not run", "not run", "not run"]);
        const then = await continueSuite(dir, opts);
        expect(trialsOf(then.result).map((t) => t.status)).toEqual(Array(6).fill("pass"));
    });

    it("(1292:G11) property: a run cut off after any number of trials keeps exactly those", async () => {
        const rng: () => number = makeRng(129211);
        for (let i = 0; i < 2; i++) {
            const cut: number = 1 + Math.floor(rng() * 3);
            let ended = 0;
            let dir = "";
            await expect(
                runSuite("regression", {
                    ...options(),
                    onTrial: (_entry, runDir) => {
                        dir = runDir;
                        if (++ended === cut) throw new Error("crash");
                    },
                }),
            ).rejects.toThrow("crash");
            expect(trialsOf(readSuiteResult(dir)).filter((t) => t.status === "pass")).toHaveLength(cut);
        }
    });
});

type Status = "pass" | "fail" | "error" | "not run";

function record(statuses: Status[][]): SuiteRecord {
    return {
        suite: "regression",
        tasks: statuses.map((_, i) => `t${i}`),
        commit: "abc",
        uncommitted: null,
        model: TRIAL_MODEL,
        graderModel: GRADER_MODEL,
        stageFile: { lines: 1, bytes: 1 },
        entries: statuses.flatMap((trials, i) =>
            trials.flatMap((status, n): TrialEntry[] => (status === "not run" ? [] : [{ task: `t${i}`, trial: n + 1, verdict: status, failures: [], model: TRIAL_MODEL }])),
        ),
    };
}

function randomStatuses(rng: () => number): Status[][] {
    const pool: Status[] = ["pass", "pass", "pass", "fail", "error", "not run"];
    return Array.from({ length: 1 + Math.floor(rng() * 6) }, () => Array.from({ length: 3 }, () => pool[Math.floor(rng() * (rng() < 0.6 ? 3 : pool.length))]));
}

describe("a suite's result", () => {
    it("(1292:G8) property: a task is all-pass only when all three trials passed, and the rate is all-pass tasks over all tasks", () => {
        const rng: () => number = makeRng(12928);
        for (let i = 0; i < 300; i++) {
            const statuses: Status[][] = randomStatuses(rng);
            const result: SuiteResult = summarize(record(statuses));
            const all: boolean[] = statuses.map((t) => t.every((s) => s === "pass"));
            expect(result.tasks.map((t) => t.outcome === "all-pass")).toEqual(all);
            if (result.complete) {
                expect(result.rate).toBe(all.filter(Boolean).length / statuses.length);
            }
        }
    });

    it("(1292:G9) property: an error or a trial not run makes the run incomplete, with no rate and the three task counts", () => {
        const rng: () => number = makeRng(12929);
        for (let i = 0; i < 300; i++) {
            const statuses: Status[][] = randomStatuses(rng);
            const result: SuiteResult = summarize(record(statuses));
            const incomplete: boolean = statuses.flat().some((s) => s === "error" || s === "not run");
            expect(result.complete).toBe(!incomplete);
            expect(result.rate === null).toBe(incomplete);
            const failed: number = statuses.filter((t) => t.includes("fail")).length;
            const passed: number = statuses.filter((t) => t.every((s) => s === "pass")).length;
            expect([result.allPass, result.notAllPass, result.undecided]).toEqual([passed, failed, statuses.length - passed - failed]);
        }
    });
});

describe("the suite command", () => {
    async function run(argv: string[], opts: SuiteOptions): Promise<{ code: number; text: string }> {
        const lines: string[] = [];
        const code: number = await main(argv, { ...opts, out: (line: string) => lines.push(line) });
        return { code, text: lines.join("\n") };
    }

    it("(1292:G1, 1292:G8) runs a suite by name and prints each trial, each task and the rate", async () => {
        const spoke = { type: "assistant", parent_tool_use_id: null, message: { id: "a", content: [] } };
        const { code, text } = await run(["regression"], options(streams(spoke, SUCCESS)));
        expect(code).toBe(0);
        for (const expected of ["r1", "r2", "all-pass", "100%", "tokens", "turns", "commands/nxs.epic.md", "fixed set of commands"]) {
            expect(text.toLowerCase()).toContain(expected.toLowerCase());
        }
        expect(text).not.toContain("other-suite-task");
    });

    it("(1292:G9) says an incomplete run is incomplete, gives no rate and says how to continue it", async () => {
        const opts: SuiteOptions = options(numbered((n) => (n === 1 ? LOST_CREDENTIAL : [SUCCESS])).query);
        const { code, text } = await run(["regression"], opts);
        expect(code).not.toBe(0);
        expect(text).toContain("incomplete");
        expect(text).not.toMatch(/\d%/);
        const dir: string = /--continue (\S+)/.exec(text)?.[1] ?? "";
        const then = await run(["--continue", dir], opts);
        expect(then.code).toBe(0);
        expect((await run(["--report", dir], opts)).text).toContain("100%");
    });

    it("(1292:G4) refuses with the reason, and a non-zero exit", async () => {
        for (const argv of [["nope"], [], ["--continue"]]) {
            const { code, text } = await run(argv, options());
            expect(code).not.toBe(0);
            expect(text).not.toBe("");
        }
    });

    it("(1292:G38) the ordinary test run starts no suite run, even with a credential set", () => {
        const listed = spawnSync("pnpm", ["exec", "vitest", "list", "--filesOnly"], { cwd: CHECKOUT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "sk-test" } });
        expect(listed.status).toBe(0);
        expect(listed.stdout).not.toMatch(/suite-cli\.ts|\.eval\.ts/);
        const state: string = makeTmpDir("state-home-");
        const imported = spawnSync(path.join(CHECKOUT, "node_modules/.bin/tsx"), ["-e", `import(${JSON.stringify(path.join(CHECKOUT, "libs/eval-harness/src/suite-cli.ts"))})`], {
            cwd: CHECKOUT,
            env: { ...process.env, ANTHROPIC_API_KEY: "sk-test", XDG_STATE_HOME: state },
        });
        expect(imported.status).toBe(0);
        expect(fs.readdirSync(state)).toEqual([]);
    });
});

describe("a single trial", () => {
    it("(1292:G30) runs one task by itself, with no suite run", async () => {
        const around = surroundings();
        const result: TrialResult = await runTrial({ ...around, task: plainTask("g1") });
        expect(result.verdict).toBe("pass");
        expect(fs.readdirSync(around.trialsRoot as string)).toEqual([path.basename(result.folder.dir)]);
    });

    it("(1292:G30) the eval target collects the target suite's single trials", () => {
        const listed = spawnSync("pnpm", ["exec", "vitest", "list", "--filesOnly", "--config", "libs/eval-harness/vitest.eval.config.mts"], { cwd: CHECKOUT, encoding: "utf8" });
        expect(listed.stdout).toContain("target.eval.ts");
    });
});
