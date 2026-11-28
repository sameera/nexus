/**
 * Epic-qualified guarantee tags in test names (epic #1087, D1, D2).
 */
import { describe, expect, it } from "vitest";
import { guaranteeTag, namesGuarantee, tagsIn } from "./evidence-tags.js";
import { implementationPrompt } from "./implement.js";

/** A small seeded generator, so the property cases need no new dependency (1087:G4). */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

describe("epic-qualified tags (1087:G1, 1087:G2)", () => {
    it("matches the epic number, a colon and the ID, written anywhere in the name (1087:G1)", () => {
        expect(namesGuarantee("refuses a dirty tree (1087:G12)", 1087, "G12")).toBe(true);
        expect(namesGuarantee("x (1087:G3, 1087:G5) y", 1087, "G5")).toBe(true);
        expect(guaranteeTag(1087, "G3")).toBe("1087:G3");
    });

    it.each([
        ["a bare ID", "keeps it (G3)"],
        ["another epic's number", "keeps it (1041:G3)"],
        ["a longer ID", "keeps it (1087:G30)"],
        ["a longer epic number", "keeps it (11087:G3)"],
        ["a letter touching the tag", "keeps itx1087:G3"],
    ])("never counts %s for this epic's guarantee (1087:G2)", (_what, name) => {
        expect(namesGuarantee(name, 1087, "G3")).toBe(false);
    });

    it("property: a tag counts exactly when no letter or digit touches it (1087:G2, 1087:G3)", () => {
        const next = rng(1087);
        const pick = (s: string): string => s[Math.floor(next() * s.length)];
        const pool = "ab Z09 (),:-_.";
        for (let i = 0; i < 500; i++) {
            const epic = 1 + Math.floor(next() * 5000);
            const g = `G${1 + Math.floor(next() * 40)}`;
            const left = Array.from({ length: Math.floor(next() * 4) }, () => pick(pool)).join("");
            const right = Array.from({ length: Math.floor(next() * 4) }, () => pick(pool)).join("");
            const name = `${left}${epic}:${g}${right}`;
            const touched = /[A-Za-z0-9]$/.test(left) || /^[A-Za-z0-9]/.test(right);
            expect(namesGuarantee(name, epic, g)).toBe(!touched);
            if (!touched) expect(tagsIn(name)).toContainEqual({ epic, id: g });
        }
    });
});

describe("the implement instructions name tests after guarantees (1087:G1, 1087:G3, 1087:G4)", () => {
    const prompt = implementationPrompt(1087, 40, "pnpm test");

    it("asks for a test per guarantee, including preserved behaviour, in the epic-qualified form (1087:G1)", () => {
        expect(prompt).toContain("1087:G<n>");
        expect(prompt).toMatch(/every guarantee/i);
        expect(prompt).toMatch(/Existing behaviour to preserve/);
    });

    it("asks for a property test for a pure-logic guarantee without a new dependency (1087:G3, 1087:G4)", () => {
        expect(prompt).toMatch(/property test/);
        expect(prompt).toMatch(/no (new )?dependency/i);
    });

    it("asks nothing of the kind in a retroactive run, whose record does not exist yet (1087:G1)", () => {
        const retro = implementationPrompt(1087, 40, "pnpm test", null, null, { plan: null, choices: null });
        expect(retro).not.toContain("1087:G<n>");
    });
});
