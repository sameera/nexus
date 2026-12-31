/**
 * The comparison kept after both suites run once on the changed stage (epic #1310, story #1321,
 * decision record #1399, D11). The trials themselves call a model and are not run here. These pin
 * what the suite run and the printed comparison say, and the size of the stage file.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type Baseline, baselineFileIn, readBaseline } from "./baseline";
import { renderComparison } from "./baseline-render";
import { compareWithBaseline } from "./compare";
import { GRADER_MODEL, TRIAL_MODEL } from "./models";
import { REGRESSION_SUITE, TARGET_SUITE } from "./suite";
import { continueSuite, runSuite, summarize, type SuiteOptions, type SuiteRecord, type SuiteResult, type TrialEntry } from "./suite-run";
import { plainTask, surroundings } from "./suite-test-support";
import { CHECKOUT, cleanTmpDirs } from "./test-support";
import type { QueryFn } from "./trial-runner";

afterEach(cleanTmpDirs);

const BASELINE: Baseline = readBaseline(baselineFileIn(CHECKOUT));
const names = (suite: Array<() => { name: string }>): string[] => suite.map((make: () => { name: string }) => make().name);
const NEW_TASK: string = names(REGRESSION_SUITE).filter((name: string) => !BASELINE.suites.regression.tasks.some((task) => task.task === name))[0];

/** A complete run of `tasks` on one commit, where the trials named `task/trial` failed. */
function run(suite: string, tasks: string[], failed: Set<string> = new Set()): SuiteResult {
    const record: SuiteRecord = {
        suite,
        tasks,
        commit: "c0ffee",
        uncommitted: null,
        model: TRIAL_MODEL,
        graderModel: GRADER_MODEL,
        stageFile: { lines: 1000, bytes: 100000 },
        entries: tasks.flatMap((task: string) =>
            [1, 2, 3].map(
                (trial: number): TrialEntry => ({
                    task,
                    trial,
                    verdict: failed.has(`${task}/${trial}`) ? "fail" : "pass",
                    failures: [],
                    counts: { tokens: { input: 1, output: 1, cacheRead: 1, cacheWrite: 1, total: 4 }, turns: 1, subagentTurns: 0 },
                    filesRead: [],
                    model: TRIAL_MODEL,
                }),
            ),
        ),
    };
    return summarize(record);
}

/** The printed lines about one task. */
const about = (text: string, task: string): string => text.split("\n\n").find((part: string) => part.startsWith(`${task}:`)) ?? "";

describe("the regression run", () => {
    it("property: has an all-pass rate of 1 only when every task, the new one included, passed all three trials (1310:G33)", () => {
        const tasks: string[] = names(REGRESSION_SUITE);
        expect(tasks).toContain(NEW_TASK);
        expect(run("regression", tasks)).toMatchObject({ complete: true, rate: 1, commit: "c0ffee" });
        for (const task of tasks) {
            for (const trial of [1, 2, 3]) {
                const result: SuiteResult = run("regression", tasks, new Set([`${task}/${trial}`]));
                expect(result.rate, `${task}/${trial}`).toBeLessThan(1);
                expect(result.notAllPass, `${task}/${trial}`).toBe(1);
            }
        }
    });
});

describe("the printed comparison", () => {
    it("names the new task as new and gives the baseline no value for it (1310:G34)", () => {
        const text: string = renderComparison(compareWithBaseline(BASELINE, run("regression", names(REGRESSION_SUITE))));
        expect(about(text, NEW_TASK)).toMatch(/new, the baseline does not hold it/);
        expect(about(text, NEW_TASK)).not.toContain("->");
        for (const task of names(REGRESSION_SUITE).filter((name: string) => name !== NEW_TASK)) {
            expect(about(text, task), task).not.toContain("the baseline does not hold it");
        }
    });

    it("property: names every target task whose all-pass value differs from the baseline, and no other as changed (1310:G35)", () => {
        const tasks: string[] = names(TARGET_SUITE);
        const before = new Map(BASELINE.suites.target.tasks.map((task) => [task.task, task.allPass]));
        for (let mask = 0; mask < 1 << tasks.length; mask++) {
            const failing: string[] = tasks.filter((_: string, place: number) => (mask & (1 << place)) !== 0);
            const text: string = renderComparison(compareWithBaseline(BASELINE, run("target", tasks, new Set(failing.map((task: string) => `${task}/1`)))));
            for (const task of tasks) {
                const differs: boolean = before.get(task) === failing.includes(task);
                expect(/: (not )?all-pass -> /.test(about(text, task)), `mask ${mask} ${task}`).toBe(differs);
            }
        }
    });
});

describe("the stage file", () => {
    const content: Buffer = fs.readFileSync(path.join(CHECKOUT, "components", "commands", "nxs.epic.md"));
    const size = { lines: content.toString("utf8").split("\n").length - 1, bytes: content.length };

    it("is smaller in lines and bytes than after #1283, which was smaller than the baseline (1310:G36)", () => {
        expect(size.lines).toBeLessThan(1293);
        expect(size.bytes).toBeLessThan(119235);
        expect(BASELINE.stageFile).toEqual({ lines: 1320, bytes: 132793 });
    });

    it("has its counts printed beside the baseline's, and kept in the release entry beside those after #1283 (1310:G36)", () => {
        const later: SuiteResult = { ...run("regression", names(REGRESSION_SUITE)), stageFile: size };
        const text: string = renderComparison(compareWithBaseline(BASELINE, later));
        expect(text).toContain(`1320 lines, 132793 bytes -> ${size.lines} lines, ${size.bytes} bytes`);
        const changelog: string = fs.readFileSync(path.join(CHECKOUT, "CHANGELOG.md"), "utf8").replace(/\s+/g, " ");
        expect(changelog).toMatch(/from 1,293 to [\d,]+ lines and from 119,235 to [\d,]+ bytes/);
    });
});

/** The comparison of epic #1285 (story #1326, decision record #1411, D8). */
describe("the full run of both suites for epic #1285", () => {
    const suites: Array<[string, string[]]> = [
        ["regression", names(REGRESSION_SUITE)],
        ["target", names(TARGET_SUITE)],
    ];

    it("property: passes only when all eleven regression and all four target tasks passed all three trials on one commit (1285:G26)", () => {
        expect(suites.map(([, tasks]) => tasks.length)).toEqual([11, 4]);
        for (const [suite, tasks] of suites) {
            expect(run(suite, tasks)).toMatchObject({ complete: true, rate: 1, notAllPass: 0, commit: "c0ffee" });
            for (const task of tasks) {
                for (const trial of [1, 2, 3]) {
                    expect(run(suite, tasks, new Set([`${task}/${trial}`])).rate, `${task}/${trial}`).toBeLessThan(1);
                }
            }
        }
    });

    it("property: gives each target task's all-pass value in the baseline and in the run, whatever the run's result (1285:G27)", () => {
        const tasks: string[] = names(TARGET_SUITE);
        const before = new Map(BASELINE.suites.target.tasks.map((task) => [task.task, task.allPass]));
        const word = (allPass: boolean): string => (allPass ? "all-pass" : "not all-pass");
        for (let mask = 0; mask < 1 << tasks.length; mask++) {
            const failing: string[] = tasks.filter((_: string, place: number) => (mask & (1 << place)) !== 0);
            const text: string = renderComparison(compareWithBaseline(BASELINE, run("target", tasks, new Set(failing.map((task: string) => `${task}/1`)))));
            for (const task of tasks) {
                const was: boolean = before.get(task) as boolean;
                const is: boolean = !failing.includes(task);
                const value: string = was === is ? `${word(is)}, no change` : `${word(was)} -> ${word(is)}`;
                expect(about(text, task).split("\n")[0], `mask ${mask}`).toContain(`${task}: ${value}`);
            }
        }
    });

    it("has a baseline that names the three target tasks which already passed before the epic (1285:G27)", () => {
        expect([...BASELINE.notDiscriminating].sort()).toEqual(["approval-with-changes-one-input", "one-right-size-question", "small-epic-under-three-stories"]);
    });

    it("prints the stage file's counts beside the baseline's, and keeps them in the release entry beside those of #1310 and before the epic (1285:G28)", () => {
        const content: Buffer = fs.readFileSync(path.join(CHECKOUT, "components", "commands", "nxs.epic.md"));
        const size = { lines: content.toString("utf8").split("\n").length - 1, bytes: content.length };
        const text: string = renderComparison(compareWithBaseline(BASELINE, { ...run("target", names(TARGET_SUITE)), stageFile: size }));
        expect(text).toContain(`1320 lines, 132793 bytes -> ${size.lines} lines, ${size.bytes} bytes`);
        const changelog: string = fs.readFileSync(path.join(CHECKOUT, "CHANGELOG.md"), "utf8").replace(/\s+/g, " ");
        expect(changelog).toMatch(/from 1,191 to [\d,]+ lines and from 106,363 to [\d,]+ bytes/);
        expect(changelog).toMatch(/1,320 lines and 132,793 bytes at the baseline, and 1,182 lines and 105,123 bytes after #1310/);
    });

    it("names the commit a run was made on, and says when it held uncommitted changes, so a later change shows (1285:G29)", () => {
        const clean: SuiteResult = run("target", names(TARGET_SUITE));
        expect(renderComparison(compareWithBaseline(BASELINE, clean))).toMatch(/commit: \S+ -> c0ffee$/m);
        const edited: string = renderComparison(compareWithBaseline(BASELINE, { ...clean, uncommitted: "1f" }));
        expect(edited).toMatch(/commit: \S+ -> c0ffee with uncommitted changes$/m);
    });

    it("leaves the razor's text as it was before the epic (1285:G38)", () => {
        const razor: Buffer = fs.readFileSync(path.join(CHECKOUT, "components", "skills", "nxs-razor", "SKILL.md"));
        expect(crypto.createHash("sha256").update(razor).digest("hex")).toBe("dbaf232777b9020b78f1c23670e25d00edeac61629b6c7cd4ee3750f1cbb6912");
    });

    it("never runs a failed trial again when a run is continued, so a repeat is a new run that is named on its own (1285:G39)", async () => {
        let calls = 0;
        const query: QueryFn = async function* () {
            calls += 1;
            yield { type: "result", subtype: "error_max_turns", is_error: true };
        };
        const options: SuiteOptions = { ...surroundings(query), suites: { target: [() => plainTask("g1")] }, readState: () => ({ commit: "c0ffee", uncommitted: null }) };
        const first = await runSuite("target", options);
        const then = await continueSuite(first.runDir, options);
        expect(calls).toBe(3);
        expect(then.result).toEqual(first.result);
    });
});
