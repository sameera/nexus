/**
 * How many stories `/nxs.epic` writes (epic #1285, story #1322, decision record #1411): the smallest
 * set of independently deliverable stories, with no smallest count and a warning above eight.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type DraftStory, draftText } from "./epic-file-fixtures.js";
import { runNexusCli } from "./nexus-cli";
import { parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const flat = (text: string): string => text.replace(/\s+/g, " ");
const STAGE: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.epic.md"), "utf8");

/** The stage's text from one marker up to the next; a missing marker fails the test that asked. */
function stagePart(from: string, to: string): string {
    const start: number = STAGE.indexOf(from);
    const end: number = STAGE.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return flat(STAGE.slice(start, end));
}

const COUNT_RULE = (): string => stagePart("### The story count warning", "## Phase 4 — ");

/** The stage asking for a smallest number of stories: a range, or a floor. */
function statesFloor(text: string): boolean {
    const count = "(?:\\d+|one|two|three|four|five|six|seven|eight)";
    const range = `${count}\\s*(?:[-–—]|to)\\s*${count}\\*{0,2}\\s+(?:user\\s+)?stories`;
    const floor = `(?:at least|no fewer than|a minimum of|minimum of)\\s+\\*{0,2}${count}\\*{0,2}\\s+(?:user\\s+)?stories`;
    return new RegExp(`${range}|${floor}`, "i").test(flat(text));
}

/** The story lines of the checklist the lead reads, for a draft of `total` stories of which `ticked` are ticked. */
async function offered(total: number, ticked: number = total): Promise<string[]> {
    const stories: DraftStory[] = Array.from({ length: total }, (_: unknown, place: number) => ({ title: `Story number ${place}`, unticked: place >= ticked }));
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-story-count-"));
    try {
        fs.writeFileSync(path.join(dir, "epic.md"), draftText(stories));
        const out: string[] = [];
        expect(await runNexusCli(["razor-offer", "--draft", "epic.md"], { cwd: dir, stdout: (line: string) => out.push(line), stderr: () => undefined })).toBe(0);
        return out
            .join("\n")
            .split("\n")
            .filter((line: string) => /^ {2}\[[x ]\] +\d+\. .* · waits on: /.test(line));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

describe("no smallest number of stories", () => {
    it("asks for the smallest independently deliverable set and states no smallest count (1285:G9)", () => {
        const phase: string = stagePart("## Phase 3 — Generate the epic", "## Phase 4 — ");
        expect(phase).toMatch(/smallest set of \*{0,2}independently deliverable/i);
        expect(phase).toMatch(/no smallest number of stories/i);
        expect(statesFloor(STAGE)).toBe(false);
    });

    it.each([1, 2])("property: an intent that needs %i stories is offered exactly that many, fewer than three (1285:G9)", async (total: number) => {
        expect(await offered(total)).toHaveLength(total);
    });
});

describe("the warning above eight stories", () => {
    it("names the count at the right-size question and at the approval question, in the question text too (1285:G10)", () => {
        const rule: string = COUNT_RULE();
        expect(rule).toMatch(/more than eight/i);
        expect(rule).toContain("<N>");
        expect(rule).toMatch(/right-size question/);
        expect(rule).toMatch(/approval question/);
        expect(rule).toMatch(/question text/);
        expect(rule).toMatch(/ticked or not/);
        const gate: string = stagePart("## Phase 2 — Right-size gate", "## Phase 2b — ");
        expect(gate).toMatch(/story count warning/i);
        const digest: string = stagePart("## Phase 5 — Approval digest", "### Applying the approved set");
        expect(digest).toMatch(/story count warning[^.]*digest|<the story count warning/i);
        expect(digest).toMatch(/story count warning[^.]*question text|question text[^.]*story count warning/i);
    });

    it("property: the list the warning counts holds every drafted story, ticked or not (1285:G10)", async () => {
        for (let total = 9; total <= 14; total++) {
            for (const ticked of [1, 8, total]) {
                expect(await offered(total, ticked), `${ticked} of ${total}`).toHaveLength(total);
            }
        }
    });

    it("causes no question and removes or merges no story to reach eight (1285:G11)", () => {
        const rule: string = COUNT_RULE();
        expect(rule).toMatch(/count alone (?:asks|causes) no question/i);
        expect(rule).toMatch(/never merge or remove a story to reach eight/i);
    });

    it("property: a set of any size is offered whole (1285:G11)", async () => {
        for (let total = 1; total <= 16; total++) {
            const lines: string[] = await offered(total);
            expect(lines.map((line: string) => /Story number \d+/.exec(line)?.[0]), `${total} stories`).toEqual(
                Array.from({ length: total }, (_: unknown, place: number) => `Story number ${place}`),
            );
        }
    });

    it("is not shown for eight stories or fewer (1285:G12)", () => {
        expect(COUNT_RULE()).toMatch(/eight stories or fewer[^.]*no warning/i);
    });
});

describe("the instructions and their tests", () => {
    it("still stops at the right-size question and at the approval question (1285:G23)", () => {
        expect(stagePart("## Phase 2 — Right-size gate", "## Phase 2b — ")).toContain("**Do NOT proceed without an explicit choice.**");
        expect(stagePart("## Phase 5 — Approval digest", "### Applying the approved set")).toContain("**Do NOT create any issue without an explicit approval**");
    });

    it("property: the count of three to eight stories cannot come back in any of its forms (1285:G24)", () => {
        for (const range of ["3–8", "3-8", "3 to 8", "three to eight", "**3–8"]) {
            for (const noun of ["user stories", "stories", "**user stories"]) {
                const text = `Decompose into ${range} ${noun.startsWith("**") ? noun.slice(2) : noun}, each independently deliverable.`;
                expect(statesFloor(text), text).toBe(true);
            }
        }
        for (const floor of ["at least three", "no fewer than 2", "a minimum of 3"]) {
            expect(statesFloor(`Write ${floor} stories.`), floor).toBe(true);
        }
        expect(statesFloor(STAGE)).toBe(false);
    });
});

describe("the release", () => {
    it("is a minor version whose entry names the epic stage and the story count (1285:G30)", () => {
        const entry: ReleaseEntry | undefined = parseChangelog(fs.readFileSync(path.join(REPO_ROOT, "CHANGELOG.md"), "utf8")).find((e: ReleaseEntry) => e.version === "2.1.0");
        const text: string = flat(JSON.stringify(entry));
        expect(text).toMatch(/`epic`/);
        expect(text).toMatch(/no smallest number of stories/i);
        expect(text).toMatch(/more than eight/i);
    });
});
