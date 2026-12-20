/**
 * The epic-qualified guarantee tag a named test carries (epic #1087, story #1088, D1, D2).
 */
import { describe, expect, it } from "vitest";
import { guaranteeTag, guaranteesNamed, tagsIn } from "./guarantee-tags.js";

/** A small seeded generator, so the property tests repeat exactly and add no dependency (1087:G4). */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}
const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const SEP = [" ", "(", ")", ", ", "[", "]", " — ", "/", ":", "-", "_", "."];

describe("the epic-qualified guarantee tag (1087:G1, 1087:G2)", () => {
    it("is the epic's issue number, a colon and the guarantee ID, with no spaces", () => {
        expect(guaranteeTag(1087, "G3")).toBe("1087:G3");
    });

    it("counts the tags of this epic in a test name, several to a name", () => {
        expect(guaranteesNamed("refuses a dirty tree (1087:G12, 1087:G5)", 1087)).toEqual(["G12", "G5"]);
    });

    it.each([
        ["a bare ID", "refuses a dirty tree (G3)"],
        ["another epic's tag", "refuses a dirty tree (1088:G3)"],
        ["a longer guarantee ID", "refuses a dirty tree (1087:G30)"],
        ["a longer issue number", "refuses a dirty tree (11087:G3)"],
        ["a letter touching the tag", "refuses x1087:G3"],
        ["a spaced form", "refuses a dirty tree (1087: G3)"],
    ])("never counts %s for this epic's G3", (_what, name) => {
        expect(guaranteesNamed(name, 1087)).not.toContain("G3");
    });

    it("finds a tag at the start and the end of a name", () => {
        expect(guaranteesNamed("1087:G3 holds", 1087)).toEqual(["G3"]);
        expect(guaranteesNamed("holds 1087:G3", 1087)).toEqual(["G3"]);
    });

    it("reports every epic-qualified tag with its epic, so an unknown tag can be named", () => {
        expect(tagsIn("a (1087:G2) b (991:G7)")).toEqual([
            { epic: 1087, id: "G2", tag: "1087:G2" },
            { epic: 991, id: "G7", tag: "991:G7" },
        ]);
    });

    it("property: a tag placed between separators is always found, and only for its own epic (1087:G2, 1087:G3)", () => {
        const r = rng(1087);
        for (let i = 0; i < 500; i++) {
            const epic = 1 + Math.floor(r() * 99999);
            const g = `G${1 + Math.floor(r() * 60)}`;
            const name = `${pick(r, ["", "it ", "case "])}${pick(r, SEP)}${guaranteeTag(epic, g)}${pick(r, SEP)}${pick(r, ["", " end", "x"].slice(0, 2))}`;
            expect(guaranteesNamed(name, epic)).toContain(g);
            expect(guaranteesNamed(name, epic + 1)).not.toContain(g);
        }
    });

    it("property: a digit or letter touching either side of a tag always stops it counting (1087:G2, 1087:G3)", () => {
        const r = rng(2);
        const touch = "abcXYZ0123456789".split("");
        for (let i = 0; i < 500; i++) {
            const epic = 1 + Math.floor(r() * 99999);
            const g = `G${1 + Math.floor(r() * 60)}`;
            const left = r() < 0.5;
            const name = left ? `x ${pick(r, touch)}${guaranteeTag(epic, g)} y` : `x ${guaranteeTag(epic, g)}${pick(r, touch)} y`;
            expect(guaranteesNamed(name, epic)).not.toContain(g);
        }
    });
});

describe("a Go subtest name carries the tag like any other test name (1272:G20, 1272:G22)", () => {
    it("property: a tag in a Go-style subtest path is found for its own epic, and a letter or digit touching it stops it counting (1272:G20, 1272:G22)", () => {
        const r = rng(1272);
        for (let i = 0; i < 200; i++) {
            const epic = 1 + Math.floor(r() * 5000);
            const id = `G${1 + Math.floor(r() * 40)}`;
            const lead = `TestThing${pick(r, ["", "/sub"])}${pick(r, ["/", "_", " ", "(", "/holds_("])}`;
            const tail = pick(r, ["", ")", " later", "/more"]);
            expect(guaranteesNamed(`${lead}${epic}:${id}${tail}`, epic)).toEqual([id]);
            expect(guaranteesNamed(`${lead}${epic}:${id}x${tail}`, epic)).toEqual([]);
            expect(guaranteesNamed(`${lead}x${epic}:${id}${tail}`, epic)).toEqual([]);
        }
    });
});
