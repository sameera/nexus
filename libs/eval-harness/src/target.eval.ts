import { describe, expect, it } from "vitest";
import { TARGET_SUITE } from "./suite";
import { CHECKOUT } from "./test-support";
import { runTrial, type TrialResult, type TrialTask } from "./trial-runner";

const env = process.env as Record<string, string | undefined>;
const model: string | undefined = env.NEXUS_EVAL_MODEL;

/** One trial of one target task each; `pnpm eval target -t <task name>` runs one by itself. */
describe("the /nxs.epic target suite", () => {
    const tasks: TrialTask[] = TARGET_SUITE.map((make: () => TrialTask) => make());
    if (tasks.length === 0) {
        it.todo("holds no task yet");
        return;
    }

    it.each(tasks.map((task: TrialTask): [string, TrialTask] => [task.name, task]))("%s", async (_name: string, task: TrialTask) => {
        const result: TrialResult = await runTrial({ task, checkout: CHECKOUT, env, ...(model !== undefined ? { model } : {}) });
        expect(result.reasons, result.folder.dir).toEqual([]);
        expect(result.verdict).toBe("pass");
    });
});
