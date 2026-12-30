/**
 * The epic gate's report template, read by the grader of the clarification task (epic #1285, story
 * #1324): a report filled from the template is one the grader understands.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { clarificationSeverityGrader } from "./approval-tasks";
import type { TrialRecords } from "./graders";
import { CHECKOUT, makeRng } from "./test-support";

const AGENT: string = fs.readFileSync(path.join(CHECKOUT, "components/agents/nxs-epic-gate.md"), "utf8");

/** The agent's report template with its counts filled in. */
function filled(critical: number, high: number, decisions: number): string {
    const template: string = /## Report \(inline[\s\S]*?```\n([\s\S]*?)```/.exec(AGENT)?.[1] ?? "";
    const markers: string = decisions === 0 ? "none" : "[NEEDS CLARIFICATION: dot files?] — decision-required";
    return template
        .replace(/(Open clarifications remaining:\s*).*/, `$1${markers}`)
        .replace("<C>", String(critical))
        .replace("<H>", String(high))
        .replace("<D>", String(decisions));
}

function graded(report: string): string[] {
    const transcript: unknown[] = [
        { type: "assistant", message: { content: [{ type: "tool_use", id: "g1", name: "Agent", input: { subagent_type: "nxs-epic-gate" } }] } },
        { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "g1", content: report }] } },
    ];
    return clarificationSeverityGrader()({ transcript } as unknown as TrialRecords);
}

describe("a report filled from the epic gate's template", () => {
    it("property: an open question alone reads as decision-required with no critical or high finding (1285:G13)", () => {
        for (let decisions = 1; decisions <= 3; decisions++) {
            expect(graded(filled(0, 0, decisions)), `${decisions}`).toEqual([]);
        }
    });

    it("property: another finding beside an open question is still counted at its severity (1285:G15)", () => {
        const rng: () => number = makeRng(132415);
        for (let i = 0; i < 50; i++) {
            const [critical, high] = [Math.floor(rng() * 3), 1 + Math.floor(rng() * 3)];
            expect(graded(filled(critical, high, 1))).toEqual([expect.stringContaining(`counts ${critical} critical and ${high} high`)]);
        }
    });
});
