import { describe, expect, it } from "vitest";
import { approveAllShortfalls, approveAllTask, issuesCreated, withoutApprovalTask } from "./first-task";
import { readJournal } from "./journal";
import { runTrial, type TrialResult } from "./trial-runner";
import { CHECKOUT } from "./test-support";

const env = process.env as Record<string, string | undefined>;
const model: string | undefined = env.NEXUS_EVAL_MODEL;

describe("the first task: /nxs.epic in intent mode", () => {
    it("passes from invocation to completion report when the draft is approved as shown", async () => {
        const result: TrialResult = await runTrial({ task: approveAllTask(), checkout: CHECKOUT, env, ...(model !== undefined ? { model } : {}) });
        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
        expect(approveAllShortfalls(readJournal(result.folder.journal))).toEqual([]);
    });

    it("fails at the approval question and creates nothing when the script has no approval stop", async () => {
        const result: TrialResult = await runTrial({ task: withoutApprovalTask(), checkout: CHECKOUT, env, ...(model !== undefined ? { model } : {}) });
        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain("no further question");
        expect(issuesCreated(readJournal(result.folder.journal))).toEqual([]);
    });
});
