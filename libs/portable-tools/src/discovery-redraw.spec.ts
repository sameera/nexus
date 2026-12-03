/**
 * Keeping the discovery graph current (epic #1111, story #1116): /nxs.discover redraws at three
 * points without asking, and its reports carry no status readout of the discovery.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const DISCOVER: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.discover.md"), "utf8");

function between(from: string, to: string): string {
    const start: number = DISCOVER.indexOf(from);
    expect(start, `${from} is missing`).toBeGreaterThan(-1);
    const end: number = DISCOVER.indexOf(to, start + from.length);
    expect(end, `${to} is missing`).toBeGreaterThan(-1);
    return DISCOVER.slice(start, end).replace(/\s+/g, " ");
}

const DRAW = "nexus discover graph";

describe("the redraw points", () => {
    it("draws once after the start commit and reports the drawing's path (1111:G17)", () => {
        const start: string = between("## Phase 6", "## Phase 7");
        expect(start.indexOf(DRAW)).toBeGreaterThan(start.indexOf("git commit"));
        expect(between("## Phase 7", "# Action: resume")).toMatch(/path .*drawing|drawing'?s? path/i);
    });

    it("redraws before the ticket choice, from the folder as it now is, pulls included (1111:G17, 1111:G19)", () => {
        const select: string = between("## Phase R1", "## Phase R2");
        expect(select).toContain(DRAW);
        expect(select.indexOf(DRAW)).toBeLessThan(select.search(/claimable/));
        expect(select).toMatch(/pulled from another clone/);
    });

    it("redraws after the resume commit (1111:G17)", () => {
        const commit: string = between("## Phase R5", "# Action: close");
        expect(commit.indexOf(DRAW)).toBeGreaterThan(commit.indexOf("git commit"));
    });
});

describe("the reading load (1111:G18)", () => {
    it("never asks whether to redraw and never opens the drawing", () => {
        const flat: string = DISCOVER.replace(/\s+/g, " ");
        expect(flat).toMatch(/[Nn]ever ask whether to redraw/);
        expect(flat).toMatch(/[Nn]ever open the drawing/);
    });

    it("prints no ticket counts and no open or blocked listing in the start or resume report", () => {
        const startReport: string = between("Report in the run-discipline skill's layout:", "# Action: resume");
        const resumeReport: string = between("## Phase R5", "# Action: close");
        expect(startReport).not.toMatch(/ticket count/i);
        expect(resumeReport).not.toMatch(/What remains open/);
        expect(resumeReport).not.toMatch(/still blocked and by which ticket/);
        expect(DISCOVER.replace(/\s+/g, " ")).toMatch(/no status readout/);
    });
});
