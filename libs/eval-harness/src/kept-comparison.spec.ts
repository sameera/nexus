/**
 * The comparison kept after both suites run once on the changed stage (epic #1310, story #1321,
 * decision record #1399, D11). The trials themselves call a model and are not run here. These pin
 * what the suite run and the printed comparison say, and the size of the stage file.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type Baseline, baselineFileIn, readBaseline } from "./baseline";
import { renderComparison } from "./baseline-render";
import { compareWithBaseline } from "./compare";
import { GRADER_MODEL, TRIAL_MODEL } from "./models";
import { REGRESSION_SUITE, TARGET_SUITE } from "./suite";
import { summarize, type SuiteRecord, type SuiteResult, type TrialEntry } from "./suite-run";
import { CHECKOUT, cleanTmpDirs } from "./test-support";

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
