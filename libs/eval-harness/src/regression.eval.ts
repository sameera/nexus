import { describe, expect, it } from "vitest";
import { approveAllTask } from "./first-task";
import { REGRESSION_SUITE } from "./suite";
import { CHECKOUT } from "./test-support";
import { runTrial, type TrialResult, type TrialTask } from "./trial-runner";

const env = process.env as Record<string, string | undefined>;
const model: string | undefined = env.NEXUS_EVAL_MODEL;

/** The reference task is left to `first-task.eval.ts`, which runs it with its own checks. */
const tasks: TrialTask[] = REGRESSION_SUITE.map((make: () => TrialTask) => make()).filter((t: TrialTask) => t.name !== approveAllTask().name);

describe("the /nxs.epic regression suite", () => {
    it.each(tasks.map((task: TrialTask): [string, TrialTask] => [task.name, task]))("%s", async (_name: string, task: TrialTask) => {
        const result: TrialResult = await runTrial({ task, checkout: CHECKOUT, env, ...(model !== undefined ? { model } : {}) });
        expect(result.reasons, result.folder.dir).toEqual([]);
        expect(result.verdict).toBe("pass");
    });
});
