/**
 * The one-input approval at the `/nxs.epic` digest (epic #1285, story #1325, decision record #1411):
 * the gate offers approve and revise, what follows the word approve goes to `nexus epic-file`
 * unchanged, and the command decides what is a line number.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type DraftStory, type Platform, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";
import { parseSelection } from "./epic-file-selection";
import { parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (relative: string): string => fs.readFileSync(path.join(REPO_ROOT, relative), "utf8");
const flat = (text: string): string => text.replace(/\s+/g, " ");
const STAGE: string = read("components/commands/nxs.epic.md");

/** A text from one marker up to the next; a missing marker fails the test that asked. */
function between(from: string, to: string): string {
    const start: number = STAGE.indexOf(from);
    const end: number = STAGE.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return STAGE.slice(start, end);
}

const DIGEST = (): string => between("## Phase 5 — Approval digest", "### Applying the approved set");
const APPLYING = (): string => between("### Applying the approved set", "## Phase 6 — File the epic");
const PHASE_6 = (): string => between("## Phase 6 — File the epic", "## Phase 7 — Report completion");

/** The result column of the answer table, by a pattern its answer column matches. */
function resultFor(answer: RegExp): string {
    const rows: string[][] = between("**Reading the approval answer.**", "**Scope the reviewer does not take**")
        .split("\n")
        .filter((line: string) => line.startsWith("|"))
        .map((line: string) => line.split("|").slice(1, -1).map((cell: string) => cell.trim()));
    const found: string[][] = rows.filter((row: string[]) => answer.test(row[0]));
    expect(found, String(answer)).toHaveLength(1);
    return found[0][1];
}

/** `Later` arrives unticked, and `Second` waits on `First`: line 1 First, 2 Second, 3 Later. */
const STORIES: DraftStory[] = [{ title: "First" }, { title: "Second", blockedBy: ["First"] }, { title: "Later", unticked: true }];
const STUB: Record<string, string> = { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Second is unbuilt.", estimate: "S" } }) };
const fresh = (): Run => checkout(draftText(STORIES), { run: STUB });
const checking = (run: Run, gh: Platform, typed?: string): ReturnType<typeof file> =>
    file(run, gh, ["--draft", run.draft, ...(typed !== undefined ? ["--select", typed] : []), "--stop-before-filing"]);

describe("the two choices at the digest", () => {
    it("are approve and revise, one mandatory stop, with the typed form shown (1285:G23)", () => {
        expect(STAGE).toContain("## Phase 5 — Approval digest (MANDATORY STOP)");
        const offered: string = between("Two options, each shown as its", "**The feature question");
        expect([...offered.matchAll(/^- "\*\*(\w+)\*\*/gm)].map((m: RegExpMatchArray) => m[1])).toEqual(["approve", "revise"]);
        expect(offered).toContain("`approve 2,4`");
        expect(between("### The filed set", "**The reading list is the last group")).toContain("`approve 2,4`");
    });

    it("shows the same form to Codex, whose preamble every generated skill shares (1285:G18)", () => {
        const preamble: string = flat(read("libs/portable-tools/src/codex-components.ts"));
        expect(preamble).toContain("approve 2,4");
        expect(preamble).toMatch(/approval digest of the epic stage/);
        expect(preamble).not.toContain("approve with changes");
    });
});

describe("approve with numbers", () => {
    it("passes what follows approve to the filing command unchanged, with no question before filing (1285:G18)", () => {
        const result: string = resultFor(/^Types `approve 2,4`/);
        expect(result).toMatch(/what follows `approve`[^.]*`--select`[^.]*unchanged/i);
        expect(resultFor(/^Types `approve 2,4`/)).toMatch(/no further question/i);
        expect(flat(PHASE_6())).toMatch(/`--select`[^.]*what the lead typed after `approve`, unchanged/);
    });

    it("files the ticked set with the named lines flipped (1285:G18)", () => {
        const run: Run = fresh();
        const gh: Platform = platform();
        const { result } = checking(run, gh, "2,3");
        expect(result.refusals).toEqual([]);
        expect(result.filedSet).toEqual(["First", "Later"]);
        expect(gh.writes()).toEqual([]);
    });
});

describe("approve alone", () => {
    it("files as ticked, also when the choice was marked as recommended (1285:G19)", () => {
        const result: string = resultFor(/^Chooses or types `approve`/);
        expect(result).toMatch(/as ticked/i);
        expect(result).toMatch(/passes no text on[^.]*recommended/i);
        expect(checking(fresh(), platform()).result.filedSet).toEqual(["First", "Second"]);
    });

    it("takes other words that only mean approve as a plain approval (1285:G19)", () => {
        expect(resultFor(/^Other words that clearly mean approve and add nothing/)).toMatch(/as ticked/i);
    });
});

describe("an answer the command cannot read", () => {
    it("files nothing, names the unread part and asks again (1285:G20)", () => {
        const result: string = resultFor(/^Types `approve` and anything that is no line number/);
        expect(result).toMatch(/command refuses/i);
        expect(result).toMatch(/names? the part it could not read/i);
        expect(result).toMatch(/asks again/i);
        const gh: Platform = platform();
        const { result: refused } = checking(fresh(), gh, "with changes 2, 3");
        expect(refused.selection).toBeNull();
        expect(refused.refusals[0]?.reason).toMatch(/'with', 'changes'/);
        expect(gh.writes()).toEqual([]);
    });

    it("property: any word that is no number is refused and named (1285:G20)", () => {
        let seed = 11;
        const random = (below: number): number => (seed = (seed * 48271) % 2147483647) % below;
        const words: string[] = ["and", "with", "changes", "#2", "2-4", "all", "2.", "flip", "-1", "two", "5:"];
        for (let round = 0; round < 300; round++) {
            const typed: string[] = Array.from({ length: random(4) }, () => String(1 + random(30)));
            const stray: string = words[random(words.length)];
            typed.splice(random(typed.length + 1), 0, stray);
            const read: number[] | string = parseSelection(typed.join([" ", ",", ", "][random(3)]));
            expect(typeof read, typed.join(" ")).toBe("string");
            expect(read).toContain(`'${stray}'`);
        }
    });

    it("property: a list of numbers is read as each number once, whatever separates them (1285:G18, 1285:G20)", () => {
        let seed = 5;
        const random = (below: number): number => (seed = (seed * 48271) % 2147483647) % below;
        for (let round = 0; round < 300; round++) {
            const numbers: number[] = Array.from({ length: 1 + random(6) }, () => 1 + random(30));
            expect(parseSelection(numbers.join([" ", ",", ", "][random(3)]))).toEqual([...new Set(numbers)].sort((a: number, b: number) => a - b));
        }
    });
});

describe("the typed text on the command line", () => {
    /** The argument a shell hands on when the typed text is placed and escaped as the stage says. */
    function received(typed: string): string {
        const example: RegExpMatchArray | null = PHASE_6().match(/--select (['"])<[^>]+>\1/);
        const escaped: RegExpMatchArray | null = PHASE_6().match(/each `'` in it written as `([^`]+)`/);
        const quote: string = example?.[1] ?? "";
        const argument: string = quote + typed.replaceAll("'", () => escaped?.[1] ?? "") + quote;
        return spawnSync("sh", ["-c", `printf %s ${argument}`], { encoding: "utf8" }).stdout;
    }

    it("property: reaches the command as typed, whatever characters it holds (1285:G18, 1285:G20)", () => {
        const parts: string[] = ["2", ",", " ", "'", '"', "$HOME", "`echo x`", "$(echo x)", "\\", ";", "&", "*", "!"];
        let seed = 13;
        const random = (below: number): number => (seed = (seed * 48271) % 2147483647) % below;
        for (const part of parts) expect(received(part), part).toBe(part);
        for (let round = 0; round < 60; round++) {
            const typed: string = Array.from({ length: 1 + random(6) }, () => parts[random(parts.length)]).join("");
            expect(received(typed), typed).toBe(typed);
        }
    });
});

describe("numbers without approve", () => {
    it("are no approval: the stage says which answers it takes and asks again (1285:G21)", () => {
        const result: string = resultFor(/^Numbers alone/);
        expect(result).toMatch(/not an approval/i);
        expect(result).toMatch(/which answers it takes now/i);
        expect(result).toMatch(/asks again/i);
    });
});

describe("revise", () => {
    const OPTION = (): string => flat(between('- "**revise** —', "\n"));
    const BULLET = (): string => flat(between("- `revise` →", "**Scope the reviewer does not take**"));

    it("files nothing and ends with the completion report, wherever the stage says what revise does", () => {
        for (const result of [OPTION(), resultFor(/^`revise`/), BULLET()]) {
            expect(result).toMatch(/file nothing|create no issue/i);
            expect(result).toMatch(/\breport\b/);
            expect(result).not.toMatch(/Phase 6|\bstop\b/i);
        }
        for (const result of [resultFor(/^`revise`/), BULLET()]) expect(result).toMatch(/Phase 7/);
        expect(STAGE).toMatch(/\*\*Finish line:\*\*[^\n]*on a `revise` only that report is printed/);
    });

    it("ends with that report on a resumed draft too", () => {
        expect(BULLET()).toMatch(/resumed draft too[^.]*`revise` always ends with the completion report/);
    });

    it("reports the draft to edit, how to resume, that nothing was filed and what the draft holds", () => {
        const report: string = flat(between("**On a `revise`, report only this.**", "\n\n"));
        expect(report).toMatch(/Blocked on me:[^.]*draft's path[^:]*`\/nxs\.epic --resume`.*Changed:[^.]*draft was kept[^.]*no issues were created.*`--plan`[^.]*kept nowhere.*Found:[^.]*title, complexity and story count/);
    });
});

describe("after a selection was applied", () => {
    it("offers plain approve or revise and passes no numbers on, also on a resumed draft (1285:G36)", () => {
        const result: string = resultFor(/after a selection was applied/);
        expect(result).toMatch(/pass nothing on and \*\*file nothing\*\*/i);
        expect(result).toMatch(/names what it did not take/i);
        expect(result).toMatch(/selection was already applied/i);
        expect(result).toMatch(/plain `approve` or `revise`/);
        expect(flat(APPLYING())).toMatch(/on a resumed draft[\s\S]*?`selection`, offer only `approve` and `revise`, with no typed form/i);
        expect(flat(DIGEST())).toMatch(/once a selection was applied[^.]*leave[^.]*out/i);
    });
});

describe("the gate run again after the approval", () => {
    it("files nothing and returns to the approval choice on a change to an approved line (1285:G40)", () => {
        expect(flat(PHASE_6())).toMatch(/needs a change to a line the lead approved[^.]*\*\*file nothing\*\* and return to the approval choice/);
    });
});

describe("existing behaviour at this stop", () => {
    it("creates no issue without an explicit approval (1285:G31)", () => {
        expect(flat(DIGEST())).toContain("**Do NOT create any issue without an explicit approval**");
        const gh: Platform = platform();
        checking(fresh(), gh, "2 and 3");
        expect(gh.writes()).toEqual([]);
    });

    it("files nothing for a story added without the one it waits on, and names both (1285:G33)", () => {
        const gh: Platform = platform();
        const { result } = checking(fresh(), gh, "1");
        expect(result.selection).toBeNull();
        expect(result.refusals[0]?.reason).toMatch(/"Second".*"First"/);
        expect(gh.writes()).toEqual([]);
        expect(flat(APPLYING())).toMatch(/both stories of a set that is not closed/);
    });
});

describe("a selection that is not closed", () => {
    it("property: every selection keeping Second without First is refused and writes nothing (1285:G33)", { timeout: 60000 }, () => {
        for (let mask = 0; mask < 8; mask++) {
            const flipped: number[] = [1, 2, 3].filter((line: number) => (mask & (1 << (line - 1))) !== 0);
            const first: boolean = !flipped.includes(1);
            const second: boolean = !flipped.includes(2);
            const gh: Platform = platform();
            const { result } = checking(fresh(), gh, flipped.join(","));
            const later: boolean = flipped.includes(3);
            // A set with no story at all is refused for its own reason, which is not this guarantee's.
            if (first || second || later) expect(result.selection === null, `approve ${flipped.join(",")}`).toBe(second && !first);
            expect(gh.writes()).toEqual([]);
        }
    });
});

describe("the separate collection of the numbers", () => {
    const collects = (text: string): boolean =>
        /approve[ -]with[ -]changes|type the numbers you want to flip|keep the numbers exactly as typed|numbers the reviewer names|three options/i.test(flat(text).replace(/\*/g, ""));

    it("is gone from the stage (1285:G24)", () => {
        expect(collects(STAGE)).toBe(false);
    });

    it("property: no dressing of the old wording slips past the check (1285:G24)", () => {
        for (const old of ["approve with changes", "Type the numbers you want to flip", "keep the numbers exactly as typed", "Three options"]) {
            for (const dress of [(o: string) => `"**${o}**"`, (o: string) => o.replace(/ /g, "\n"), (o: string) => o.toUpperCase()]) {
                expect(collects(dress(old)), dress(old)).toBe(true);
            }
        }
    });
});

describe("the release", () => {
    it("names the epic stage and the typed form in the minor release's entry (1285:G30)", () => {
        const entry: ReleaseEntry | undefined = parseChangelog(read("CHANGELOG.md")).find((e: ReleaseEntry) => e.version === "2.1.0");
        expect(flat(JSON.stringify(entry))).toMatch(/`epic`[^"]*`approve 2,4`/);
    });
});
