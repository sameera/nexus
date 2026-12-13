import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { itemText } from "./document.js";
import { criterionIdFindings, numberCriteria, readStoryCriteria, stripCriterionId } from "./criterion-ids.js";
import { deriveFilingBody } from "./labels.js";

const DRAFT: string = [
    "# Epic: Something",
    "",
    "## User Stories",
    "",
    "### Story 1: First `[inferred]`",
    "",
    "#### Acceptance Criteria",
    "",
    "- [ ] **Given** a, **when** b, **then** c `[inferred]`",
    "- [ ] **Given** d, **when** e, **then** f `[asked: \"f\"]`",
    "",
    "### Story 2: Second `[inferred]`",
    "",
    "#### Acceptance Criteria",
    "",
    "- [ ] **Given** g, **when** h, **then** i `[inferred]`",
    "",
    "## Out of Scope",
    "",
    "- [ ] not a criterion",
].join("\n");

function idsOf(body: string): string[] {
    return body
        .split("\n")
        .map((line: string) => line.match(/^- \[[ x]\] (AC\d+):/)?.[1])
        .filter((id: string | undefined): id is string => id !== undefined);
}

/** A small deterministic generator so the property runs over many shapes without a new dependency. */
function lcg(seed: number): () => number {
    let state: number = seed;
    return () => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
    };
}

function randomDraft(next: () => number): { draft: string; counts: number[] } {
    const stories: number = 1 + Math.floor(next() * 4);
    const counts: number[] = [];
    const lines: string[] = ["# Epic: Generated", "", "## User Stories", ""];
    for (let s = 1; s <= stories; s++) {
        const n: number = Math.floor(next() * 7);
        counts.push(n);
        lines.push(`### Story ${s}: Title ${s} \`[inferred]\``, "", "#### Acceptance Criteria", "");
        for (let c = 0; c < n; c++) lines.push(`- [ ] **Given** x${s}${c}, **then** y \`[inferred]\``);
        lines.push("");
    }
    return { draft: lines.join("\n"), counts };
}

describe("numbering criteria when the filing body is derived", () => {
    it("numbers each story's criteria from one in list order, per story (1095:G1)", () => {
        const filing: string = deriveFilingBody(DRAFT);
        expect(idsOf(filing)).toEqual(["AC1", "AC2", "AC1"]);
        expect(filing).toContain("- [ ] AC1: **Given** a, **when** b, **then** c");
        expect(filing).toContain("- [ ] AC1: **Given** g");
    });

    it("leaves a checkbox outside an acceptance-criteria list alone (1095:G1)", () => {
        expect(deriveFilingBody(DRAFT)).toContain("- [ ] not a criterion");
    });

    it("gives every criterion of every story a unique usable ID, over generated drafts (1095:G1)", () => {
        const next: () => number = lcg(1095);
        for (let run = 0; run < 200; run++) {
            const { draft, counts } = randomDraft(next);
            const filing: string = deriveFilingBody(draft);
            expect(criterionIdFindings(filing)).toEqual([]);
            expect(idsOf(filing)).toHaveLength(counts.reduce((a: number, b: number) => a + b, 0));
            const expected: string[] = counts.flatMap((n: number) => Array.from({ length: n }, (_: unknown, i: number) => `AC${i + 1}`));
            expect(idsOf(filing)).toEqual(expected);
        }
    });

    it("shows no ID in the labelled draft the digest reads, and leaves it unchanged by derivation (1095:G2)", () => {
        expect(idsOf(DRAFT)).toEqual([]);
        const before: string = DRAFT;
        deriveFilingBody(DRAFT);
        expect(DRAFT).toBe(before);
    });

    it("gives the same IDs when derived again from the same approved draft (1095:G3)", () => {
        expect(deriveFilingBody(DRAFT)).toBe(deriveFilingBody(DRAFT));
        const next: () => number = lcg(3);
        for (let run = 0; run < 100; run++) {
            const { draft } = randomDraft(next);
            const once: string = deriveFilingBody(draft);
            expect(deriveFilingBody(draft)).toBe(once);
            expect(numberCriteria(once)).toBe(once);
        }
    });

    it("numbers a body with no story heading as one story (1095:G1)", () => {
        const body: string = "**As a** lead\n\n## Acceptance Criteria\n\n- [ ] one\n- [ ] two\n";
        expect(idsOf(numberCriteria(body))).toEqual(["AC1", "AC2"]);
    });
});

describe("refusing a body to be filed without usable criterion IDs", () => {
    it("accepts a derived body (1095:G20)", () => {
        expect(criterionIdFindings(deriveFilingBody(DRAFT))).toEqual([]);
    });

    it("reports a criterion without an ID by line (1095:G20)", () => {
        const found = criterionIdFindings("## Acceptance Criteria\n\n- [ ] AC1: one\n- [ ] two\n");
        expect(found).toEqual([{ line: 4, kind: "missing", text: "two" }]);
    });

    it("reports two criteria of one story sharing an ID (1095:G20)", () => {
        const found = criterionIdFindings("## Acceptance Criteria\n\n- [ ] AC1: one\n- [ ] AC1: two\n");
        expect(found.map((f) => f.kind)).toEqual(["duplicate"]);
    });

    it("lets two stories each start their numbering at one (1095:G20)", () => {
        const body: string = "### Story #1: a\n\n#### Acceptance Criteria\n\n- [ ] AC1: x\n\n### Story #2: b\n\n#### Acceptance Criteria\n\n- [ ] AC1: y\n";
        expect(criterionIdFindings(body)).toEqual([]);
    });

    it("refuses every derived body whose criteria were stripped of an ID, over generated drafts (1095:G20)", () => {
        const next: () => number = lcg(20);
        for (let run = 0; run < 100; run++) {
            const { draft, counts } = randomDraft(next);
            if (counts.every((n: number) => n === 0)) continue;
            const stripped: string = deriveFilingBody(draft).replace(/^(- \[[ x]\] )AC\d+: /m, "$1");
            expect(criterionIdFindings(stripped).map((f) => f.kind)).toContain("missing");
        }
    });
});

describe("reading a criterion that starts with an ID", () => {
    it("takes the text without the ID, and reads one without an ID the same way (1095:G22)", () => {
        expect(stripCriterionId("AC2: **Given** a, **then** b")).toBe("**Given** a, **then** b");
        expect(stripCriterionId("**Given** a, **then** b")).toBe("**Given** a, **then** b");
        expect(itemText("- [ ] AC2: **Given** a, **then** b")).toBe(itemText("- [ ] **Given** a, **then** b"));
    });

    it("strips only a leading ID, over generated text (1095:G22)", () => {
        const next: () => number = lcg(22);
        for (let run = 0; run < 200; run++) {
            const k: number = 1 + Math.floor(next() * 40);
            const text: string = `word${Math.floor(next() * 1000)} AC${k}: kept`;
            expect(stripCriterionId(`AC${k}: ${text}`)).toBe(text);
            expect(stripCriterionId(text)).toBe(text);
        }
    });
});

describe("a filed story's text", () => {
    it("is not rewritten to add an ID after filing: derivation is the only numbering step (1095:G21)", () => {
        const filing: string = deriveFilingBody(DRAFT);
        expect(criterionIdFindings(filing)).toEqual([]);
        // The story body filed is the derived body: a verbatim copy needs no later change.
        expect(numberCriteria(filing)).toBe(filing);
    });
});

describe("a criterion's ID names it within its story", () => {
    it("makes every qualified reference unique across a story and its siblings, over generated drafts (1095:G11)", () => {
        const next: () => number = lcg(11);
        for (let run = 0; run < 100; run++) {
            const { draft } = randomDraft(next);
            const filing: string = deriveFilingBody(draft);
            const refs: string[] = [];
            let story: number = 100;
            for (const line of filing.split("\n")) {
                if (/^### Story/.test(line)) story += 1;
                const id: string | undefined = line.match(/^- \[[ x]\] (AC\d+):/)?.[1];
                if (id !== undefined) refs.push(`${story}:${id}`);
            }
            expect(new Set(refs).size).toBe(refs.length);
        }
    });
});

describe("tests carry only guarantee tags", () => {
    it("names no test of this story after a criterion ID (1095:G18)", () => {
        const files: string[] = [
            "libs/scope-razor/src/criterion-ids.spec.ts",
            "libs/epic-resolve/src/resolve.spec.ts",
            "libs/portable-tools/src/record-amendments.spec.ts",
            "libs/portable-tools/src/nexus-cli.spec.ts",
        ].map((f: string) => path.resolve(__dirname, "../../..", f));
        const names: string[] = files.flatMap((f: string) =>
            fs
                .readFileSync(f, "utf8")
                .split("\n")
                .filter((line: string) => /\b(?:it|test)\(\s*["`]/.test(line) && line.includes("1095:G"))
                .map((line: string) => line.trim()),
        );
        expect(names.length).toBeGreaterThan(10);
        for (const name of names) expect(name.replace(/1095:G\d+/g, "")).not.toMatch(/\bAC\d+\b/);
    });
});

describe("reading a story's live criteria (1095:G13)", () => {
    it("skips struck-out removed lines and numbers positions among the live criteria (1095:G13)", () => {
        const body: string = ["## Acceptance Criteria", "", "- [ ] AC1: a", "- ~~AC2: b~~ (removed)", "- [x] AC3: c", "- [ ] d"].join("\n");
        const read = readStoryCriteria(body);
        expect(read.live).toEqual([
            { position: 1, id: 1 },
            { position: 2, id: 3 },
            { position: 3, id: undefined },
        ]);
        expect(read.removed).toEqual([2]);
    });

    it("treats an ID two live criteria share as no ID at all (1095:G13)", () => {
        const body: string = ["## Acceptance Criteria", "", "- [ ] AC1: a", "- [ ] AC1: b", "- [ ] AC2: c"].join("\n");
        expect(readStoryCriteria(body).live.map((c) => c.id)).toEqual([undefined, undefined, 2]);
    });
});
