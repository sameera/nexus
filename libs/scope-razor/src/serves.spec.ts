/**
 * The serves statement and its check (epic #1096, story #1203). Test names carry the record's
 * guarantees as `1096:G<n>`.
 */

import { describe, expect, it } from "vitest";
import { recordSections } from "./record";
import { applyPendingChanges, isCitingRecord, readServes, servesFindings } from "./serves";

const STORY: string = ["## Story", "", "#### Acceptance Criteria", "", "- [ ] AC1: first", "- [ ] AC2: second", "- ~~AC3: gone~~ (removed)", ""].join("\n");
const STORIES: Map<number, string> = new Map([[1203, STORY]]);

function record(...guarantees: string[]): string {
    return [
        "# Decision Record: X",
        "",
        "## Guarantees",
        "",
        "### Group",
        "",
        ...guarantees.map((g: string, i: number) => `- G${i + 1}. ${g}`),
        "",
        "## Design rationale and mechanism",
        "",
        "### Decisions and reasons",
        "",
        "#### D1 — A decision",
        "",
        "- **Decision:** a thing.",
        "- **Guarantees:** G1",
        "",
    ].join("\n");
}

/** A small seeded generator, so the property tests are reproducible. */
function rng(seed: number): () => number {
    let s: number = seed;
    return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
    };
}

describe("a guarantee states what it serves before its decision citation (1096:G1)", () => {
    it("reads a statement placed before the closing citation (1096:G1)", () => {
        expect(readServes("A refused payment is never retried. Serves: 1203:AC1, 1203:AC2. (D2)")).toEqual({
            kind: "refs",
            refs: [
                { story: 1203, id: 1, text: "1203:AC1" },
                { story: 1203, id: 2, text: "1203:AC2" },
            ],
        });
        expect(readServes("Keeps what works. Serves: none. (D1)")).toEqual({ kind: "none" });
        expect(readServes("A guarantee with no citation. Serves: none.")).toEqual({ kind: "none" });
    });

    it("finds nothing wrong with a record whose every guarantee states it (1096:G1)", () => {
        const draft: string = record("A holds. Serves: 1203:AC1. (D1)", "B holds. Serves: none. (D1)");
        expect(servesFindings(draft, STORIES)).toEqual([]);
    });

    it("reads any well-formed statement of any number of criteria (property) (1096:G1)", () => {
        const next: () => number = rng(7);
        for (let i = 0; i < 200; i++) {
            const n: number = 1 + Math.floor(next() * 5);
            const refs: string[] = Array.from({ length: n }, () => `${1 + Math.floor(next() * 9000)}:AC${1 + Math.floor(next() * 20)}`);
            const cited: string = next() < 0.5 ? " (D1, D2)" : "";
            const read = readServes(`Text. Serves: ${refs.join(", ")}.${cited}`);
            expect(read.kind).toBe("refs");
            if (read.kind === "refs") expect(read.refs.map((r) => r.text)).toEqual(refs);
        }
    });
});

describe("filing stops on a wrong statement and names the guarantee (1096:G2)", () => {
    it("names a guarantee with no statement (1096:G2)", () => {
        const found = servesFindings(record("A holds. (D1)"), STORIES);
        expect(found).toHaveLength(1);
        expect(found[0].message).toMatch(/G1/);
    });

    it("names a malformed statement: no story number, both none and criteria, two statements, trailing text (1096:G2)", () => {
        const draft: string = record(
            "A. Serves: AC1. (D1)",
            "B. Serves: none, 1203:AC1. (D1)",
            "C. Serves: 1203:AC1. Serves: none. (D1)",
            "D. Serves: 1203:AC1. and more words. (D1)",
            "E. Serves: 1203:AC1 (D1)",
        );
        const found = servesFindings(draft, STORIES);
        expect(found.map((f) => f.id)).toEqual(["G1", "G2", "G3", "G4", "G5"]);
    });

    it.each([
        ["directly before it", "A holds (D2). Serves: 1203:AC1."],
        ["directly before it, with several decisions", "A holds. (D1, D2) Serves: none."],
        ["a dash between them", "A holds (D2) — Serves: 1203:AC1."],
        ["a sentence between them", "A holds (D2). It never retries. Serves: none."],
        ["decisions joined by a word", "A holds (D2 and D3). Serves: 1203:AC1."],
        ["an emphasised citation", "A holds *(D2)*. Serves: 1203:AC1."],
        ["a citation that says more than the ID", "A holds (see D2). Serves: none."],
        ["a citation in square brackets", "A holds [D2]. Serves: none."],
        ["a citation of a range", "A holds (D2–D4), always. Serves: none."],
    ])("names a guarantee that cites its decisions only before the statement, where none is read: %s (#1233, 1096:G2, 1096:G16)", (_form: string, guarantee: string) => {
        const draft: string = record("Fine. Serves: none. (D1)", guarantee);
        expect(recordSections(draft).guarantees[1].decisions).toEqual([]);
        expect(servesFindings(draft, STORIES).map((f) => f.id)).toEqual(["G2"]);
    });

    it.each([
        ["the citation last", "A holds. Serves: 1203:AC1. (D2)"],
        ["no decision cited at all", "A holds (on a retry too). Serves: none."],
        ["a citation in mid-sentence and the closing one", "A holds, as the retry rule (D2) says. Serves: 1203:AC1. (D1)"],
        ["a decision named in plain prose, which is no citation", "A holds, as D2 says. Serves: none."],
        ["a product named like a decision", "A row stays in the D1 database (and its replica). Serves: none."],
    ])("accepts a guarantee with %s (#1233, 1096:G2)", (_form: string, guarantee: string) => {
        expect(servesFindings(record(guarantee), STORIES)).toEqual([]);
    });

    it("reports a misplaced statement and a citation in it that is not live in the same run (#1233)", () => {
        const found = servesFindings(record("A holds (D2). Serves: 1203:AC9."), STORIES);
        expect(found.map((f) => f.id)).toEqual(["G1", "G1"]);
        expect(found.map((f) => f.message).join("\n")).toMatch(/1203:AC9/);
    });

    it("passes a statement only when the guarantee's decisions are read from it (property) (#1233, 1096:G16)", () => {
        const next: () => number = rng(23);
        for (let i = 0; i < 200; i++) {
            const ds: string = Array.from({ length: 1 + Math.floor(next() * 3) }, () => `D${1 + Math.floor(next() * 9)}`).join(", ");
            const statement = `Serves: ${next() < 0.5 ? "none" : "1203:AC1, 1203:AC2"}.`;
            const between: string = ["", "It never retries. ", "— "][Math.floor(next() * 3)];
            const after: boolean = next() < 0.5;
            const draft: string = record(after ? `Holds (${ds}). ${between}${statement}` : `Holds. ${statement} (${ds})`);
            const read: boolean = recordSections(draft).guarantees[0].decisions.length > 0;
            expect(servesFindings(draft, STORIES).length === 0).toBe(read);
        }
    });

    it("names a citation that is not a live criterion: unknown, removed, or of another story (1096:G2)", () => {
        const draft: string = record("A. Serves: 1203:AC9. (D1)", "B. Serves: 1203:AC3. (D1)", "C. Serves: 9999:AC1. (D1)");
        const found = servesFindings(draft, STORIES);
        expect(found.map((f) => f.id)).toEqual(["G1", "G2", "G3"]);
    });

    it("reports every guarantee at fault in one run, whatever the record (property) (1096:G2)", () => {
        const next: () => number = rng(11);
        for (let i = 0; i < 100; i++) {
            const kinds: number[] = Array.from({ length: 1 + Math.floor(next() * 6) }, () => Math.floor(next() * 3));
            const lines: string[] = kinds.map((k: number) => (k === 0 ? "ok. Serves: 1203:AC1. (D1)" : k === 1 ? "bare. (D1)" : "bad. Serves: 1203:AC77. (D1)"));
            const found = servesFindings(record(...lines), STORIES);
            expect(found.map((f) => f.id)).toEqual(kinds.flatMap((k: number, idx: number) => (k === 0 ? [] : [`G${idx + 1}`])));
        }
    });
});

describe("the check counts the record's pending changes as applied (1096:G3)", () => {
    it("lets a criterion the record adds be cited, and refuses one it removes (1096:G3)", () => {
        const added: string = "AC4: brand new";
        const body: string = applyPendingChanges(STORY, [{ story: 1203, old: "", new: added }]);
        expect(servesFindings(record("A. Serves: 1203:AC4. (D1)"), new Map([[1203, body]]))).toEqual([]);
        expect(servesFindings(record("A. Serves: 1203:AC4. (D1)"), STORIES)).toHaveLength(1);

        const removed: string = applyPendingChanges(STORY, [{ story: 1203, old: "AC2: second", new: "~~AC2: second~~ (removed)" }].map((c) => ({ ...c })));
        const after = new Map([[1203, removed.replace("- [ ] ~~AC2", "- ~~AC2")]]);
        expect(servesFindings(record("A. Serves: 1203:AC2. (D1)"), after)).toHaveLength(1);
    });

    it("leaves a change already on the issue as it is (property) (1096:G3)", () => {
        const next: () => number = rng(3);
        for (let i = 0; i < 50; i++) {
            const wording: string = `AC${10 + Math.floor(next() * 80)}: added ${Math.floor(next() * 1000)}`;
            const once: string = applyPendingChanges(STORY, [{ story: 1203, old: "", new: wording }]);
            expect(applyPendingChanges(once, [{ story: 1203, old: "", new: wording }])).toBe(once);
        }
    });
});

describe("a record whose guarantees all serve none can be filed, and reads as citing (1096:G4)", () => {
    it("passes the check and reads as a citing record (1096:G4)", () => {
        const draft: string = record("A. Serves: none. (D1)", "B. Serves: none. (D1)");
        expect(servesFindings(draft, STORIES)).toEqual([]);
        expect(isCitingRecord(draft)).toBe(true);
    });

    it("reads a record with no guarantee left as citing, and one with a single statement (1096:G4)", () => {
        expect(isCitingRecord(record())).toBe(true);
        expect(isCitingRecord(record("A. (D1)", "B. Serves: none. (D1)"))).toBe(true);
    });

    it("passes and reads as citing for any number of guarantees that all serve none (property) (1096:G4)", () => {
        const next: () => number = rng(43);
        for (let i = 0; i < 100; i++) {
            const lines: string[] = Array.from({ length: 1 + Math.floor(next() * 8) }, (_: unknown, k: number) => `Condition ${k}. Serves: none. (D${1 + Math.floor(next() * 4)})`);
            const draft: string = record(...lines);
            expect(servesFindings(draft, STORIES)).toEqual([]);
            expect(isCitingRecord(draft)).toBe(true);
        }
    });
});

describe("an epic without criterion IDs needs no statement (1096:G5)", () => {
    const plain: Map<number, string> = new Map([[1203, "#### Acceptance Criteria\n\n- [ ] first\n- [ ] second\n"]]);

    it("raises nothing for guarantees with no statement (1096:G5)", () => {
        expect(servesFindings(record("A. (D1)", "B. (D2)"), plain)).toEqual([]);
    });

    it("raises nothing for any guarantee text, statement or not (property) (1096:G5)", () => {
        const next: () => number = rng(5);
        for (let i = 0; i < 100; i++) {
            const lines: string[] = Array.from({ length: 1 + Math.floor(next() * 5) }, () => (next() < 0.5 ? "x. (D1)" : `x. Serves: ${Math.floor(next() * 99)}:AC1. (D1)`));
            expect(servesFindings(record(...lines), plain)).toEqual([]);
        }
    });
});

describe("a record approved with a statement after the decision citation still reads as it did (#1233)", () => {
    it("stays a citing record and keeps the criteria it cites", () => {
        expect(isCitingRecord(record("A holds (D2). Serves: 1203:AC1."))).toBe(true);
        expect(readServes("A holds (D2). Serves: 1203:AC1.")).toEqual({ kind: "refs", refs: [{ story: 1203, id: 1, text: "1203:AC1" }] });
    });
});

describe("a revision keeps the format of the record it revises (1096:G6)", () => {
    it("reads a record approved without statements, or in the old format, as not citing (1096:G6)", () => {
        expect(isCitingRecord(record("A. (D1)", "B. (D2)"))).toBe(false);
        expect(isCitingRecord("# Record\n\n## Constraints & Invariants\n\n1. Something holds.\n\n## Key Decisions\n")).toBe(false);
        expect(isCitingRecord("no sections at all")).toBe(false);
    });

    it("reads any old-format record as not citing, whatever its invariants say (property) (1096:G6)", () => {
        const next: () => number = rng(53);
        for (let i = 0; i < 100; i++) {
            const invariants: string[] = Array.from({ length: 1 + Math.floor(next() * 5) }, (_: unknown, k: number) => `${k + 1}. Holds ${Math.floor(next() * 100)}.${next() < 0.5 ? " Serves: none." : ""}`);
            expect(isCitingRecord(["# Record", "", "## Constraints & Invariants", "", ...invariants, "", "## Key Decisions", ""].join("\n"))).toBe(false);
        }
    });
});

describe("an older record reads as it did before (1096:G14)", () => {
    it("never reads a record with guarantees and no statement as citing (property) (1096:G14)", () => {
        const next: () => number = rng(13);
        for (let i = 0; i < 100; i++) {
            const lines: string[] = Array.from({ length: 1 + Math.floor(next() * 6) }, (_: unknown, k: number) => `Condition ${k} ${Math.floor(next() * 100)}. (D${1 + Math.floor(next() * 4)})`);
            expect(isCitingRecord(record(...lines))).toBe(false);
        }
    });
});

describe("an earlier release reads the same decisions with or without the statement (1096:G16)", () => {
    it("reads the closing citation of a guarantee the same either way (property) (1096:G16)", () => {
        const next: () => number = rng(17);
        for (let i = 0; i < 100; i++) {
            const ds: string = Array.from({ length: 1 + Math.floor(next() * 3) }, () => `D${1 + Math.floor(next() * 9)}`).join(", ");
            const withStatement: string = `Condition. Serves: ${next() < 0.5 ? "none" : "1203:AC1, 1203:AC2"}. (${ds})`;
            const without: string = `Condition. (${ds})`;
            expect(recordSections(record(withStatement)).guarantees[0].decisions).toEqual(recordSections(record(without)).guarantees[0].decisions);
        }
    });
});
