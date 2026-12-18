/**
 * The checkpoint's offer to apply the pending changes (epic #1188, story #1190).
 *
 * The offer is stage text a model follows, so what a lead meets is asserted where it is written:
 * the order of the questions, what the offer shows, and when it is absent. The command behind it
 * is tested in record-apply.spec.ts.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const stage: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.decision-record.md"), "utf8");
const flat: string = stage.replace(/\s+/g, " ");

/** The text from a heading to the next heading of the same or a higher level. */
function part(heading: string): string {
    const start: number = stage.indexOf(heading);
    expect(start, heading).toBeGreaterThanOrEqual(0);
    const level: number = heading.match(/^#+/)![0].length;
    const rest: string = stage.slice(start + heading.length);
    const next: RegExpMatchArray | null = rest.match(new RegExp(`\\n#{1,${level}} `));
    return (next === null ? rest : rest.slice(0, next.index)).replace(/\s+/g, " ");
}

const offer: string = part("### The offer question");
const apply: string = part("### Apply the pending changes");
const questions: string = stage.slice(stage.indexOf("Then ask the **four-exit question**."));

describe("the first question offers applying the changes, marked recommended (1188:G1)", () => {
    it("asks a question of its own with apply as the recommended option, below the checklist", () => {
        expect(offer).toMatch(/after the whole checklist/i);
        expect(offer).toMatch(/\*\*apply the changes \(Recommended\)\*\*/);
        expect(offer).toMatch(/\*\*continue without applying\*\*/);
        expect(offer).toMatch(/its own question/);
    });

    it("asks it before the four-exit question, and only when the epic's owner runs the stage and a change can be applied", () => {
        expect(offer).toMatch(/before the four-exit question/);
        expect(offer).toMatch(/at least one applicable change/);
    });
});

describe("the offer is absent unless the owner runs the stage and a change can be applied (1188:G2)", () => {
    it("asks nothing new when the preview lists no applicable change, whatever the reason", () => {
        expect(offer).toMatch(/lists no applicable change/);
        expect(offer).toMatch(/runs without the offer question/);
        expect(offer).toMatch(/opened the epic and the authenticated account differ/);
        expect(offer).toMatch(/cannot be determined/);
    });

    it("leaves the existing four-exit question as the only one then", () => {
        expect(offer).toMatch(/asks only the four-exit question/);
    });
});

describe("the offer names each issue, the wording, and each change it cannot apply (1188:G3)", () => {
    it("shows every issue that would be edited with its exact old and new wording", () => {
        expect(offer).toMatch(/each issue that would be edited/);
        expect(offer).toMatch(/exact old wording/);
        expect(offer).toMatch(/exact new wording/);
    });

    it("lists each pending change it cannot apply, with the reason", () => {
        expect(offer).toMatch(/each pending change the preview cannot apply, with its reason/);
    });
});

describe("only a selected apply edits an issue (1188:G4, 1188:G15)", () => {
    it("runs the apply only when the lead selects apply; a dismissed question, no answer or any other answer edits nothing", () => {
        expect(offer).toMatch(/only when the lead selects \*\*apply the changes\*\*/);
        expect(offer).toMatch(/dismissed|no answer/);
        expect(offer).toMatch(/edits no epic or story issue/);
    });

    it("passes the preview's approval code, so the apply writes only what the lead was shown", () => {
        expect(offer).toMatch(/approval code/);
    });

    it("leaves ownership to the command, so a Codex run of the shared text keeps it, and adds no Codex-specific step", () => {
        expect(offer).toMatch(/Codex/);
        expect(offer).toMatch(/command enforces ownership and approval whichever tool runs the stage/);
        expect(offer).not.toMatch(/if running (under )?Codex/i);
    });

    it("keeps apply out of every other path of the stage", () => {
        const runs: number = (stage.match(/--apply "<approval code>"/g) ?? []).length;
        expect(runs).toBe(1);
        expect(apply).toMatch(/Only when the lead chooses to apply/);
    });
});

describe("the checkpoint keeps its four exits (1188:G5)", () => {
    it("still offers approve as drafted, approve with cuts, revise and no record", () => {
        for (const exit of ["approve as drafted", "approve with cuts", "revise", "no record"]) {
            expect(questions).toContain(`- **${exit}**`);
        }
    });

    it("keeps the offer out of the four-exit question, and returns to it when the lead continues", () => {
        expect(offer).toMatch(/continues to the four-exit question/);
        expect(questions.slice(0, questions.indexOf("`approve with cuts` takes"))).not.toMatch(/apply the changes/);
    });
});

describe("every blocker the stage added is its own line on the checklist (1188:G25)", () => {
    it("keeps a model-added blocker on the cut list as one numbered line", () => {
        expect(flat).toMatch(/A new BLOCKER risk is model-added, so it appears on the cut list below like any other/);
        expect(flat).toMatch(/Every line is numbered and a number flips exactly one line/);
    });
});
