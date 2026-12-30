/**
 * How `/nxs.epic` sizes an epic (epic #1285, story #1323, decision record #1411): one outline of
 * story titles, sizes and blockers, rolled up once, and the right-size question asked at most once,
 * before the full draft.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (file: string): string => fs.readFileSync(path.join(REPO_ROOT, file), "utf8");
const flat = (text: string): string => text.replace(/\s+/g, " ");
const STAGE: string = read("components/commands/nxs.epic.md");

/** A text from one marker up to the next; a missing marker fails the test that asked. */
function between(text: string, from: string, to: string): string {
    const start: number = text.indexOf(from);
    const end: number = text.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return text.slice(start, end);
}

const part = (from: string, to: string): string => flat(between(STAGE, from, to));

const ENTRY = (): string => part("## Phase 0 — Resolve entry mode", "## Phase 1 — ");
const GATE = (): string => part("## Phase 2 — Right-size gate", "## Phase 2b — ");
const SHARPNESS = (): string => part("### Sharpness precondition", "### The outline");
const OUTLINE = (): string => part("### The outline", "### Sizing rubric");
const STUBS = (): string => part("## Phase 2b — ", "## Phase 3 — ");
const DRAFTING = (): string => part("## Phase 3 — Generate the epic", "### The story count warning");
const COMPARISON = (): string => part("### The draft against the outline", "**Open questions gate (MANDATORY STOP).**");
const APPLYING = (): string => part("### Applying the approved set", "## Phase 6 — ");

/** What the sizing table says to do with each size. */
function nextStep(size: string): string {
    const row: string | undefined = between(STAGE, "| Outline rollup | Next step |", "\n\n")
        .split("\n")
        .slice(2)
        .find((line: string) => new RegExp(`\\*\\*${size}\\*\\*`).test(line.split("|")[1]));
    expect(row, `a row for ${size}`).toBeDefined();
    return (row as string).split("|")[2];
}

/** An instruction that sends a sized run to the right-size question again, or sizes it a second time. */
function returnsToTheGate(text: string): boolean {
    return /(?:return|go back|back)\s+(?:here|to\s+(?:the\s+)?(?:Phase[ -]2|right-siz\w+))|run the Phase 2 gate after all|re-fires? the gate|coarse pre-assessment|finalizes `complexity`/i.test(flat(text));
}

describe("the outline comes before the draft", () => {
    it("holds each story's title, size and blockers, and exists before any part of the full draft, in all three planning modes (1285:G1)", () => {
        const outline: string = OUTLINE();
        expect(outline).toContain("${RUN_DIR}/outline.md");
        expect(outline).toMatch(/title[^.]*size[^.]*waits on/i);
        expect(outline).toMatch(/before any part of the full draft/i);
        expect(outline).toMatch(/no description, no acceptance criterion/i);
        expect(GATE()).toMatch(/typed intent, a promoted stub and a finished discovery/i);
        expect(STAGE).not.toMatch(/## Phase 2 —[^\n]*skip in promotion mode/);
        expect(ENTRY()).not.toMatch(/Skip the right-sizing gate/i);
        expect(STAGE.indexOf("### The outline")).toBeLessThan(STAGE.indexOf("## Phase 3 — Generate the epic"));
    });

    it("property: every planning mode that drafts is sized, and none is exempt (1285:G1)", () => {
        for (const mode of ["typed intent", "promoted stub", "finished discovery"]) expect(GATE().toLowerCase(), mode).toContain(mode);
        for (const exempt of [/skip(?: the)? (?:Phase 2|right-siz)/i, /sized ≤ M when it was decomposed/i]) expect(flat(STAGE)).not.toMatch(exempt);
    });

    it("is replaced by each run, and a folder holding only an outline is no unfiled draft (1285:G8)", () => {
        expect(OUTLINE()).toMatch(/replac\w+ any outline an earlier run left/i);
        expect(OUTLINE()).toMatch(/never size from an outline this run did not write/i);
        expect(ENTRY()).toMatch(/only an `outline\.md`[^.]*not (?:an unfiled draft|offered)/i);
    });
});

describe("one rollup", () => {
    it("works the size out from the outline once, by the size table, with no new limit (1285:G2)", () => {
        const gate: string = GATE();
        expect(gate).toMatch(/roll the outline up once/i);
        expect(gate).toMatch(/dominant story size[^.]*story count[^.]*cross-story integration/i);
        expect(gate).not.toMatch(/(?:no more than|at most|more than) \*{0,2}\w+\*{0,2} (?:stories|days)/i);
        expect(between(STAGE, "### Sizing rubric", "Weigh distinct components").match(/^\| \*\*\w+\*\* +\| [^|]+\|/gm)?.map(flat)).toEqual([
            "| **S** | 1–2 days |",
            "| **M** | 3–5 days |",
            "| **L** | 1–2 weeks |",
            "| **XL** | 2–4 weeks |",
            "| **XXL** | 1–3 months |",
        ]);
    });

    it("property: every size above M asks the question once and no size of S or M asks it (1285:G4)", () => {
        for (const size of ["S", "M"]) expect(nextStep(size), size).toMatch(/no question/i);
        for (const size of ["L", "XL", "XXL"]) expect(nextStep(size), size).toMatch(/ask once/i);
        expect(GATE()).toMatch(/at most once/i);
        expect(GATE()).toMatch(/no later step returns to it/i);
    });

    it("property: no instruction sends a run back to the question, in any of the old wordings (1285:G4, 1285:G24)", () => {
        for (const old of [
            "**If the rollup exceeds M**, stop and return to the Phase 2 gate",
            "return here and apply the L/XL/XXL gate",
            "go back to the right-size question",
            "If Phase 3's rollup shows the stub cannot become a single epic, run the Phase 2 gate after all",
            "Many stories roll up to L/XL and re-fire the gate below.",
            "This Phase-2 pass is therefore the **coarse pre-assessment**",
        ]) {
            expect(returnsToTheGate(old), old).toBe(true);
        }
        expect(returnsToTheGate(STAGE)).toBe(false);
    });

    it("writes the full draft from the outline without returning to the gate (1285:G4)", () => {
        expect(DRAFTING()).toMatch(/titles, sizes and order from the outline/i);
    });
});

describe("the right-size question", () => {
    it("holds the size and each story's title, size and blockers in its own text, with today's options (1285:G3)", () => {
        const gate: string = GATE();
        expect(gate).toMatch(/question text carries the complexity, the outline[^.]*count warning/i);
        expect(gate).toMatch(/one line per story[^.]*title[^.]*size[^.]*waits on/i);
        for (const option of ["proceed", "split-initiative", "split-flat", "stubs-initiative", "stubs-flat", "full"]) {
            expect(gate).toContain(`| **${option}** |`);
        }
    });

    it("counts the outline's stories for the count warning (1285:G10, 1285:G11)", () => {
        expect(GATE()).toMatch(/story count warning[^.]*counted on the outline/i);
        expect(part("### The story count warning", "## Phase 4 — ")).toMatch(/counted on the outline/i);
    });
});

describe("a draft that grows", () => {
    it("is compared with the outline each time the digest is shown, also on a resumed draft (1285:G5)", () => {
        const comparison: string = COMPARISON();
        expect(comparison).toMatch(/each time the digest is about to be shown, also on a resumed draft/i);
        expect(comparison).toContain("${DRAFT_DIR}/outline.md");
        expect(comparison).toMatch(/number, size or dependencies/i);
        expect(comparison).toMatch(/higher size and what raised it/i);
        expect(comparison).toMatch(/no outline[^.]*no notice/i);
        expect(part("# Proposal", "**The stories and the boundaries are not rendered here.**")).toMatch(/growth notice/i);
    });

    it.each([
        ["L", /utilization-risk banner/i],
        ["XL or XXL", /scope warning/i],
        ["M or smaller", /no banner/i],
    ])("property: a draft of size %s carries the banner of that size, only past the question (1285:G6)", (size: string, banner: RegExp) => {
        const comparison: string = COMPARISON();
        expect(comparison).toMatch(/only when the lead went on past the right-size question/i);
        const sentence: string | undefined = comparison.split(/(?<=\.) /).find((s: string) => s.startsWith(`At ${size},`));
        expect(sentence, size).toMatch(banner);
        expect(comparison).toMatch(/never says that the epic grew/i);
    });

    it("never writes the growth notice into the epic, and derives an approved set by the same rule (1285:G6)", () => {
        expect(COMPARISON()).toMatch(/never written into the epic/i);
        expect(APPLYING()).toMatch(/the draft against the outline/i);
    });
});

describe("the sharpness check", () => {
    it("runs for a typed intent only, before any outline, and says so itself (1285:G7)", () => {
        const sharpness: string = SHARPNESS();
        expect(sharpness).toMatch(/for a typed intent only, before the outline/i);
        expect(sharpness).toMatch(/promotion mode\*\* and \*\*discovery mode\*\* the gate does \*\*not\*\* fire/i);
        expect(sharpness).not.toMatch(/inherits/i);
        expect(STAGE.indexOf("### Sharpness precondition")).toBeLessThan(STAGE.indexOf("### The outline"));
    });
});

describe("existing behaviour", () => {
    it("closes a promoted stub as not planned, naming its successors, when the lead chooses stubs (1285:G34)", () => {
        const oversized: string = ENTRY().slice(ENTRY().indexOf("**When a promoted stub proves oversized.**"));
        expect(oversized).toMatch(/lead chooses stubs/i);
        expect(oversized).toContain("Re-decomposed into #<a>, #<b>, #<c>.");
        expect(oversized).toContain('gh issue close <n> $REPO_ARG --reason "not planned"');
    });

    it("keeps the outline out of an initiative's kept context (1285:G35)", () => {
        expect(STUBS()).toMatch(/`outline\.md` is never a context file/);
    });

    it("takes a resumed draft to the digest with no right-size question (1285:G37)", () => {
        expect(ENTRY()).toMatch(/`resume` →[^.]*skip to Phase 5/);
        expect(GATE()).toMatch(/resumed draft[^.]*never meets it/i);
    });
});

describe("the instructions and their records", () => {
    it("keeps the reason for sizing before the draft in the design document, under the gate's heading (1285:G22)", () => {
        const design: string = read("docs/design/epic-stage.md");
        const heading = "## Phase 2 — Right-size gate (MANDATORY STOP)";
        expect(STAGE).toContain(`${heading}\n`);
        expect(flat(between(design, `${heading}\n`, "## Phase 2b — "))).toContain("catches obviously-oversized intent before any generation");
    });

    it("still stops at the right-size question before anything is created (1285:G23)", () => {
        expect(GATE()).toContain("**Do NOT proceed without an explicit choice.**");
    });

    it("names the single sizing step in the minor release's entry (1285:G30)", () => {
        const entry: ReleaseEntry | undefined = parseChangelog(read("CHANGELOG.md")).find((e: ReleaseEntry) => e.version === "2.1.0");
        const text: string = flat(JSON.stringify(entry));
        expect(text).toMatch(/outline/i);
        expect(text).toMatch(/at most once/i);
    });
});
