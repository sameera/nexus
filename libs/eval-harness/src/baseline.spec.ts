import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { failure, type Failure } from "./failures";
import type { ModelGrade } from "./model-grade";
import { GRADER_MODEL, TRIAL_MODEL } from "./models";
import { main } from "./suite-cli";
import type { SuiteRecord, TrialEntry } from "./suite-run";
import { surroundings } from "./suite-test-support";
import { cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

const GRADED: ModelGrade = { status: "graded", model: GRADER_MODEL, rubric: "rubric-1", faults: [{ story: 102, title: "Count", rule: "no measure" }] };

function entry(task: string, trial: number, extra: Partial<TrialEntry> = {}): TrialEntry {
    return {
        task,
        trial,
        verdict: "pass",
        failures: [],
        counts: { tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 1000 * trial }, turns: 10 * trial, subagentTurns: 2 },
        filesRead: [{ name: "commands/nxs.epic.md", how: "stage", subagent: false }],
        modelGrade: GRADED,
        folder: "/somewhere/trial",
        model: TRIAL_MODEL,
        ...extra,
    };
}

type Edits = Record<string, Partial<TrialEntry>>;

/** A complete run of `tasks`; `edits` changes a trial, keyed `task/trial`. */
function run(suite: string, tasks: string[], edits: Edits = {}, extra: Partial<SuiteRecord> = {}): SuiteRecord {
    return {
        suite,
        tasks,
        commit: "c0ffee",
        uncommitted: null,
        model: TRIAL_MODEL,
        graderModel: GRADER_MODEL,
        stageFile: { lines: 1320, bytes: 132793 },
        entries: tasks.flatMap((task) => [1, 2, 3].map((trial) => entry(task, trial, edits[`${task}/${trial}`]))),
        ...extra,
    };
}

function saved(record: SuiteRecord): string {
    const dir: string = makeTmpDir("run-");
    fs.writeFileSync(path.join(dir, "run.json"), JSON.stringify(record));
    return dir;
}

interface Command {
    file: string;
    run: (...argv: string[]) => Promise<{ code: number; text: string }>;
}

function command(): Command {
    const file: string = path.join(makeTmpDir("baseline-"), "baseline.json");
    return {
        file,
        run: async (...argv: string[]) => {
            const lines: string[] = [];
            const code: number = await main(argv, { ...surroundings(), env: {}, baselineFile: file, out: (line: string) => lines.push(line) });
            return { code, text: lines.join("\n") };
        },
    };
}

const failed = (...failures: Failure[]): Partial<TrialEntry> => ({ verdict: "fail", failures });

describe("writing the baseline", () => {
    it("(1292:G32) holds every trial's verdict, grade, counts and files, each task's all-pass and each suite's rate", async () => {
        const regression: string[] = Array.from({ length: 10 }, (_, i) => `r${i}`);
        const target: string[] = Array.from({ length: 4 }, (_, i) => `g${i}`);
        const { file, run: nexus } = command();
        const { code } = await nexus("--write-baseline", saved(run("regression", regression)), saved(run("target", target, { "g0/2": failed(failure("small-epic", "3 stories")) })));
        expect(code).toBe(0);
        const { suites } = JSON.parse(fs.readFileSync(file, "utf8"));
        const tasks = [...suites.regression.tasks, ...suites.target.tasks];
        expect(tasks.map((t: { task: string }) => t.task)).toEqual([...regression, ...target]);
        const trials = tasks.flatMap((t: { trials: unknown[] }) => t.trials);
        expect(trials).toHaveLength(42);
        const { counts, filesRead } = entry("r0", 1);
        expect(trials[0]).toEqual({ trial: 1, verdict: "pass", failures: [], counts, filesRead, modelGrade: GRADED });
        expect(suites.target.tasks.map((t: { allPass: boolean }) => t.allPass)).toEqual([false, true, true, true]);
        expect([suites.regression.rate, suites.target.rate]).toEqual([1, 0.75]);
    });

    it("(1292:G33) states the commit, both models, the rubric fingerprint and the stage file's size", async () => {
        const { file, run: nexus } = command();
        await nexus("--write-baseline", saved(run("target", ["g"])), saved(run("regression", ["r"])));
        const facts = { commit: "c0ffee", model: TRIAL_MODEL, graderModel: GRADER_MODEL, rubric: "rubric-1", stageFile: { lines: 1320, bytes: 132793 } };
        expect(JSON.parse(fs.readFileSync(file, "utf8"))).toMatchObject(facts);
        const { code, text } = await nexus("--baseline");
        expect(code).toBe(0);
        for (const fact of ["c0ffee", TRIAL_MODEL, GRADER_MODEL, "rubric-1", "1320", "132793"]) {
            expect(text).toContain(fact);
        }
    });

    it("(1292:G34) names target tasks that passed all three trials, and each failed trial of a regression task with its check", async () => {
        const { file, run: nexus } = command();
        const refused = failed(failure("gate", "the stage asked again"), failure("stage", "ended with an error", true));
        await nexus(
            "--write-baseline",
            saved(run("regression", ["steady", "shaky"], { "shaky/1": refused, "shaky/3": failed(failure("issues", "one missing")) })),
            saved(run("target", ["easy", "hard"], { "hard/1": failed(failure("small-epic", "3 stories")) })),
        );
        const baseline = JSON.parse(fs.readFileSync(file, "utf8"));
        expect(baseline.notDiscriminating).toEqual(["easy"]);
        expect(baseline.regressionFailures).toEqual([
            {
                task: "shaky",
                trials: [
                    { trial: 1, checks: ["gate"] },
                    { trial: 3, checks: ["issues"] },
                ],
            },
        ]);
        const { text } = await nexus("--baseline");
        expect(text).toMatch(/not discriminating.*easy/);
        expect(text).toMatch(/shaky.*trial 1.*gate.*trial 3.*issues/);
    });

    it("(1292:G15) keeps a count that is not available as not available", async () => {
        const { file, run: nexus } = command();
        const lost: Partial<TrialEntry> = { counts: { tokens: null, turns: null, subagentTurns: null }, filesRead: null };
        await nexus("--write-baseline", saved(run("regression", ["r"], { "r/2": lost })), saved(run("target", ["g"])));
        expect(JSON.parse(fs.readFileSync(file, "utf8")).suites.regression.tasks[0].trials[1]).toMatchObject(lost);
        expect((await nexus("--baseline")).text).toContain("tokens: not available");
    });

    it("(1292:G32) carries each files-read entry whole, and prints the mark of an uncertain one", async () => {
        const { file, run: nexus } = command();
        const marked = { name: "docs/$NAME.md", how: "shell" as const, subagent: true, uncertain: "unresolved" as const };
        await nexus("--write-baseline", saved(run("regression", ["r"], { "r/1": { filesRead: [marked] } })), saved(run("target", ["g"])));
        expect(JSON.parse(fs.readFileSync(file, "utf8")).suites.regression.tasks[0].trials[0].filesRead).toEqual([marked]);
        expect((await nexus("--baseline")).text).toMatch(/docs\/\$NAME\.md \[.*unresolved.*\]/);
    });

    const missing: ModelGrade = { status: "missing", model: GRADER_MODEL, cause: "overloaded" };
    const cause = { cause: "lost", stopsRun: false };
    const refusals: Array<[string, SuiteRecord, SuiteRecord, RegExp]> = [
        ["an error trial", run("regression", ["r"], { "r/2": { verdict: "error", error: cause } }), run("target", ["g"]), /regression run is incomplete/],
        ["a trial not run", run("regression", ["r"]), run("target", ["g"], {}, { entries: [entry("g", 1)] }), /target run is incomplete/],
        ["a missing grade", run("regression", ["r"], { "r/3": { modelGrade: missing } }), run("target", ["g"]), /grade.*r trial 3/],
        ["no grade recorded", run("regression", ["r"]), run("target", ["g"], { "g/1": { modelGrade: undefined } }), /grade.*g trial 1/],
        ["uncommitted changes", run("regression", ["r"]), run("target", ["g"], {}, { uncommitted: "digest" }), /uncommitted/],
        ["two commits", run("regression", ["r"]), run("target", ["g"], {}, { commit: "beef" }), /commit/],
        ["two trial models", run("regression", ["r"]), run("target", ["g"], {}, { model: "other" }), /model/],
        ["two grader models", run("regression", ["r"]), run("target", ["g"], {}, { graderModel: "other" }), /model/],
        ["two rubric texts", run("regression", ["r"]), run("target", ["g"], { "g/1": { modelGrade: { ...GRADED, rubric: "rubric-2" } } }), /rubric/],
        ["one suite twice", run("regression", ["r"]), run("regression", ["r"]), /one regression run and one target run/],
    ];
    it.each(refusals)("(1292:G35) writes nothing from %s", async (_name, one, other, reason) => {
        const { file, run: nexus } = command();
        const { code, text } = await nexus("--write-baseline", saved(one), saved(other));
        expect(code).toBe(1);
        expect(text).toMatch(reason);
        expect(fs.readdirSync(path.dirname(file))).toEqual([]);
    });

    it("(1292:G35) leaves an existing baseline as it is", async () => {
        const { file, run: nexus } = command();
        const runs: string[] = [saved(run("regression", ["r"])), saved(run("target", ["g"]))];
        fs.writeFileSync(file, "kept");
        const { code, text } = await nexus("--write-baseline", ...runs);
        expect(code).toBe(1);
        expect(text).toContain("already exists");
        expect(fs.readFileSync(file, "utf8")).toBe("kept");
    });

    it("refuses to print or compare when there is no baseline, and a wrong number of run folders", async () => {
        const { run: nexus } = command();
        const dir: string = saved(run("target", ["g"]));
        for (const argv of [["--baseline"], ["--compare", dir]]) {
            const { code, text } = await nexus(...argv);
            expect(code).toBe(1);
            expect(text).toContain("no baseline");
        }
        for (const argv of [["--write-baseline", dir], ["--compare"], ["--baseline", dir]]) {
            const { code, text } = await nexus(...argv);
            expect(code).toBe(1);
            expect(text).toContain("usage");
        }
    });
});

const total = (tokens: number | null, turns: number | null): Partial<TrialEntry> => ({
    counts: { tokens: tokens === null ? null : { input: tokens, output: 0, cacheRead: 0, cacheWrite: 0, total: tokens }, turns, subagentTurns: 0 },
});
const reads = (...names: string[]): Partial<TrialEntry> => ({ filesRead: names.map((name) => ({ name, how: "read" as const, subagent: false })) });

/** Compare a made-up later target run with a made-up baseline. */
async function compare(before: SuiteRecord, later: SuiteRecord): Promise<{ code: number; text: string }> {
    const { run: nexus } = command();
    expect((await nexus("--write-baseline", saved(run("regression", ["r"])), saved(before))).code).toBe(0);
    return nexus("--compare", saved(later));
}

/** The printed lines about one task. */
function about(text: string, task: string): string {
    return text.split("\n\n").find((part) => part.startsWith(`${task}:`)) ?? "";
}

describe("comparing a later run with the baseline", () => {
    it("(1292:G36) gives each task's change in all-pass, in median tokens and turns with both ranges, and in files read", async () => {
        const { code, text } = await compare(
            run("target", ["g", "h"], {
                "g/1": { ...failed(failure("small-epic", "3 stories")), ...total(900, 30), ...reads("a.md", "gone.md") },
                "g/2": { ...total(5000, 40), ...reads("a.md") },
                "g/3": { ...total(1000, 90), ...reads("a.md") },
            }),
            run("target", ["g", "h"], {
                "g/1": { ...total(700, 35), ...reads("a.md") },
                "g/2": { ...total(750, 20), ...reads("a.md", "new.md") },
                "g/3": { ...total(4000, 25), ...reads("a.md") },
            }),
        );
        expect(code).toBe(0);
        const g: string = about(text, "g");
        expect(g).toContain("not all-pass -> all-pass");
        expect(g).toMatch(/median tokens: 1000 -> 750 \(-250, -25%\).*900 to 5000 -> 700 to 4000/);
        expect(g).toMatch(/median turns: 40 -> 25 \(-15, -37%\).*30 to 90 -> 20 to 35/);
        expect(g).toMatch(/files added: new\.md/);
        expect(g).toMatch(/files removed: gone\.md/);
        expect(g).not.toContain("a.md");
        const h: string = about(text, "h");
        expect(h).toContain("all-pass, no change");
        expect(h).toMatch(/files added: none/);
        expect(h).toMatch(/files removed: none/);
    });

    it("(1292:G36) property: the middle value ignores the order of the trials and one extreme value", async () => {
        const rng: () => number = makeRng(129236);
        for (let i = 0; i < 20; i++) {
            const middle: number = 100 + Math.floor(rng() * 1000);
            const values: number[] = [middle - 1 - Math.floor(rng() * 90), middle, middle + 1 + Math.floor(rng() * 1e7)];
            const shift: number = Math.floor(rng() * 3);
            const edits: Edits = Object.fromEntries([0, 1, 2].map((n) => [`g/${n + 1}`, total(values[(n + shift) % 3], 5)]));
            const { text } = await compare(run("target", ["g"], { "g/1": total(7, 5), "g/2": total(7, 5), "g/3": total(7, 5) }), run("target", ["g"], edits));
            expect(about(text, "g")).toContain(`tokens: 7 -> ${middle} (`);
        }
    });

    it("(1292:G36) lists a file added or removed only through uncertain reads apart from the firm ones", async () => {
        const read = (name: string, uncertain?: "unresolved" | "unconfirmed") => ({ name, how: "shell" as const, subagent: false, ...(uncertain !== undefined ? { uncertain } : {}) });
        const { text } = await compare(
            run("target", ["g"], { "g/1": { filesRead: [read("gone.md"), read("perhaps-gone.md", "unconfirmed"), read("both.md")] } }),
            run("target", ["g"], {
                "g/1": { filesRead: [read("new.md", "unconfirmed"), read("docs/*.md", "unresolved"), read("both.md", "unconfirmed")] },
                "g/2": { filesRead: [read("new.md"), read("commands/nxs.epic.md")] },
            }),
        );
        const lines: string[] = about(text, "g").split("\n").map((l) => l.trim());
        expect(lines).toContain("files added: new.md");
        expect(lines).toContain("files removed: gone.md");
        expect(lines).toContain("uncertain, perhaps added: docs/*.md");
        expect(lines).toContain("uncertain, perhaps removed: perhaps-gone.md");
        expect(about(text, "g")).not.toContain("both.md");
    });

    it("(1292:G37) marks a task with a trial cut short on either side, and no other", async () => {
        const refused = failed(failure("right-size", "asked twice"), failure("stage", "stream error: interrupted", true));
        const { text } = await compare(
            run("target", ["a", "b", "c", "d"], { "a/2": refused, "d/1": failed(failure("small-epic", "3 stories")) }),
            run("target", ["a", "b", "c", "d"], { "b/3": failed(failure("time-limit", "timed out after 1 ms")), "c/1": failed(failure("stage", "the stage ended with a error_max_turns result")) }),
        );
        expect(about(text, "a")).toMatch(/cut short.*baseline trial 2/);
        expect(about(text, "b")).toMatch(/cut short.*later trial 3/);
        expect(about(text, "c")).toMatch(/cut short.*later trial 1/);
        expect(about(text, "d")).not.toContain("cut short");
    });

    it("marks a trial that ended by itself without its completion report or before a scripted stop", async () => {
        const noReport = failed(failure("completion-report", "the stage's final message is not a completion report"));
        const noStop = failed(failure("gate", 'the gate "approval" never fired'));
        const { text } = await compare(run("target", ["a", "b", "c"], { "a/3": noStop }), run("target", ["a", "b", "c"], { "a/1": noReport, "b/2": noStop }));
        expect(about(text, "a")).toMatch(/cut short.*baseline trial 3, later trial 1$/m);
        expect(about(text, "b")).toMatch(/cut short.*: later trial 2$/m);
        expect(about(text, "c")).not.toContain("cut short");
    });

    it("marks a passed trial recorded without its completion report, and none whose record says nothing of one", async () => {
        const { text } = await compare(run("target", ["a", "b"]), run("target", ["a", "b"], { "a/2": { completionReport: "missing" }, "b/1": { completionReport: "present" } }));
        expect(about(text, "a")).toMatch(/cut short.*: later trial 2$/m);
        expect(about(text, "b")).not.toContain("cut short");
    });

    it("(1292:G37) states a changed model, lists new tasks as new and names baseline tasks the later run lacks", async () => {
        const { code, text } = await compare(run("target", ["g", "dropped"]), run("target", ["g", "eleventh"], {}, { model: "claude-other", commit: "beef" }));
        expect(code).toBe(0);
        expect(text).toMatch(new RegExp(`model.*${TRIAL_MODEL} -> claude-other`));
        expect(about(text, "eleventh")).toContain("new");
        expect(about(text, "g")).not.toContain("new,");
        expect(about(text, "dropped")).toContain("not in the later run");
    });

    it("(1292:G43) states both models, and no change when they are the same", async () => {
        const { text } = await compare(run("target", ["g"]), run("target", ["g"]));
        expect(text).toContain(TRIAL_MODEL);
        expect(text).toContain(GRADER_MODEL);
        expect(text).not.toContain("the model changed");
    });

    it("(1292:G15) says a count or a file list is not available, never zero", async () => {
        const { text } = await compare(run("target", ["g"]), run("target", ["g"], { "g/2": { ...total(null, null), filesRead: null } }));
        const g: string = about(text, "g");
        expect(g).toMatch(/tokens: 2000 -> not available.*1000 to 3000 -> 1000 to 3000 over 2 of 3 trials/);
        expect(g).toMatch(/turns: 20 -> not available/);
        expect(g).toMatch(/files added: not available/);
        expect(g).toMatch(/files removed: not available/);
        expect(g).not.toMatch(/\b0\b/);
    });

    it("(1292:G37) refuses an incomplete later result", async () => {
        const { code, text } = await compare(run("target", ["g"]), run("target", ["g"], {}, { entries: [entry("g", 1)] }));
        expect(code).toBe(1);
        expect(text).toContain("incomplete");
        expect(text).not.toContain("->");
    });
});
