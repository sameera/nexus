/**
 * The ID rules an amendment's wording carries (epic #1095, story #1170, decision D3).
 *
 * A criterion's ID survives an amendment, a removal leaves a struck-out line that keeps its ID,
 * and an addition takes a number above every number the story issue carries. The record stage
 * never edits the issue; these tests pin the check that reports a breach.
 */

import { describe, expect, it } from "vitest";
import { criterionAmendmentFindings, highestCriterionId, type AmendmentWording } from "./criterion-amendments.js";
import { criterionIdFindings, numberCriteria } from "./criterion-ids.js";

const STORY: string = [
    "### Story #1170: x",
    "",
    "#### Acceptance Criteria",
    "",
    "- [ ] AC1: **Given** a, **when** b, **then** c",
    "- [ ] AC2: **Given** d, **when** e, **then** f",
    "- [ ] AC3: **Given** g, **when** h, **then** i",
    "",
].join("\n");

function lcg(seed: number): () => number {
    let s: number = seed;
    return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
    };
}

function kinds(wording: AmendmentWording[], body: string): string[] {
    return criterionAmendmentFindings(wording, body).map((f) => f.kind);
}

describe("a reworded criterion keeps its ID (1095:G8)", () => {
    it("accepts a new wording that starts with the old ID", () => {
        const w: AmendmentWording = { decision: "D1", old: "- [ ] AC2: **Given** d", new: "- [ ] AC2: **Given** d, reworded" };
        expect(kinds([w], STORY)).toEqual([]);
    });

    it("reports a new wording that drops the ID", () => {
        const w: AmendmentWording = { decision: "D1", old: "- [ ] AC2: **Given** d", new: "- [ ] **Given** d, reworded" };
        expect(kinds([w], STORY)).toEqual(["id-dropped"]);
    });

    it("reports a new wording that carries another criterion's ID", () => {
        const w: AmendmentWording = { decision: "D1", old: "- [ ] AC2: **Given** d", new: "- [ ] AC3: **Given** d" };
        expect(kinds([w], STORY)).toEqual(["id-dropped"]);
    });

    it("says nothing about a criterion that never had an ID", () => {
        const w: AmendmentWording = { decision: "D1", old: "- [ ] **Given** d", new: "- [ ] **Given** d, reworded" };
        expect(kinds([w], "- [ ] **Given** d\n")).toEqual([]);
    });

    it("accepts a reword for any ID and reports a dropped one, over generated IDs", () => {
        const next: () => number = lcg(8);
        for (let run = 0; run < 200; run++) {
            const k: number = 1 + Math.floor(next() * 40);
            const text: string = `t${Math.floor(next() * 1000)}`;
            const kept: AmendmentWording = { decision: "D1", old: `- [ ] AC${k}: ${text}`, new: `- [ ] AC${k}: ${text} more` };
            const dropped: AmendmentWording = { decision: "D1", old: `- [ ] AC${k}: ${text}`, new: `- [ ] ${text} more` };
            expect(kinds([kept], "")).toEqual([]);
            expect(kinds([dropped], "")).toEqual(["id-dropped"]);
        }
    });
});

describe("an added criterion takes a number above every number the issue carries (1095:G9)", () => {
    it("accepts AC4 on a story whose highest ID is AC3", () => {
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC4: **Given** j" }], STORY)).toEqual([]);
    });

    it("counts a removed line when finding the highest number", () => {
        const body: string = `${STORY}- ~~AC4: **Given** j~~ (removed)\n`;
        expect(highestCriterionId(body)).toBe(4);
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC4: **Given** k" }], body)).toEqual(["id-not-above-highest"]);
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC5: **Given** k" }], body)).toEqual([]);
    });

    it("reports a number at or below one the issue carries", () => {
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC2: **Given** j" }], STORY)).toEqual(["id-not-above-highest"]);
    });

    it("reports an addition without an ID on a story that carries IDs", () => {
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] **Given** j" }], STORY)).toEqual(["addition-without-id"]);
    });

    it("still accepts the addition once it is applied to the issue", () => {
        const added: AmendmentWording = { decision: "D1", old: "", new: "- [ ] AC4: **Given** j" };
        expect(kinds([added], `${STORY}${added.new}\n`)).toEqual([]);
    });

    it("reports two additions in one record that share a number", () => {
        const a: AmendmentWording = { decision: "D1", old: "", new: "- [ ] AC4: **Given** j" };
        const b: AmendmentWording = { decision: "D2", old: "", new: "- [ ] AC4: **Given** k" };
        expect(kinds([a, b], STORY)).toEqual(["id-duplicate"]);
    });

    it("accepts two applied additions numbered one above the other", () => {
        const a: AmendmentWording = { decision: "D1", old: "", new: "- [ ] AC4: **Given** j" };
        const b: AmendmentWording = { decision: "D2", old: "", new: "- [ ] AC5: **Given** k" };
        expect(kinds([a, b], `${STORY}${a.new}\n${b.new}\n`)).toEqual([]);
    });

    it("accepts the next free number for any story, over generated stories", () => {
        const next: () => number = lcg(9);
        for (let run = 0; run < 200; run++) {
            const count: number = 1 + Math.floor(next() * 8);
            const removedTop: boolean = next() < 0.5;
            const lines: string[] = Array.from({ length: count }, (_: unknown, i: number) => `- [ ] AC${i + 1}: c${i}`);
            if (removedTop) lines[count - 1] = `- ~~AC${count}: c~~ (removed)`;
            const body: string = `#### Acceptance Criteria\n\n${lines.join("\n")}\n`;
            const free: number = highestCriterionId(body) + 1;
            expect(free).toBe(count + 1);
            expect(kinds([{ decision: "D1", old: "", new: `- [ ] AC${free}: n` }], body)).toEqual([]);
            expect(kinds([{ decision: "D1", old: "", new: `- [ ] AC${free - 1}: n` }], body)).toEqual(["id-not-above-highest"]);
        }
    });
});

describe("a removed criterion stays as a struck-out line that keeps its ID (1095:G10)", () => {
    const old: string = "- [ ] AC2: **Given** d, **when** e, **then** f";

    it("accepts a struck-out line that keeps the ID and is not a checklist item", () => {
        expect(kinds([{ decision: "D1", old, new: "- ~~AC2: **Given** d, **when** e, **then** f~~ (removed)" }], STORY)).toEqual([]);
    });

    it("reports a removal whose new wording drops the ID", () => {
        expect(kinds([{ decision: "D1", old, new: "- ~~**Given** d~~ (removed)" }], STORY)).toEqual(["id-dropped"]);
    });

    it("reports a struck-out line that is still a checklist item", () => {
        expect(kinds([{ decision: "D1", old, new: "- [ ] ~~AC2: **Given** d~~ (removed)" }], STORY)).toEqual(["removal-still-checklist"]);
    });

    it("reports a removal whose old wording omits the ID and leaves the live line a checklist item", () => {
        const w: AmendmentWording = { decision: "D1", old: "**Given** d, **when** e, **then** f", new: "~~**Given** d, **when** e, **then** f~~ (removed)" };
        expect(kinds([w], STORY)).toEqual(["removal-still-checklist"]);
    });

    it("reports the same removal once it is applied to the issue", () => {
        const w: AmendmentWording = { decision: "D1", old: "**Given** d, **when** e, **then** f", new: "~~**Given** d, **when** e, **then** f~~ (removed)" };
        const applied: string = STORY.replace("**Given** d, **when** e, **then** f", w.new);
        expect(kinds([w], applied)).toEqual(["removal-still-checklist"]);
    });

    it("accepts a reword whose wordings omit the ID, before and after it is applied", () => {
        const w: AmendmentWording = { decision: "D1", old: "**when** e, **then** f", new: "**when** e2, **then** f2" };
        expect(kinds([w], STORY)).toEqual([]);
        expect(kinds([w], STORY.replace(w.old, w.new))).toEqual([]);
    });

    it("says nothing when an old wording without an ID matches more than one criterion", () => {
        const body: string = `${STORY}- [ ] AC4: **Given** d, **when** e, **then** f\n`;
        const w: AmendmentWording = { decision: "D1", old: "**Given** d, **when** e, **then** f", new: "~~**Given** d~~ (removed)" };
        expect(kinds([w], body)).toEqual([]);
    });

    it("says nothing about a prefix-less removal on a story that never had IDs", () => {
        const w: AmendmentWording = { decision: "D1", old: "**Given** d", new: "~~**Given** d~~ (removed)" };
        expect(kinds([w], "- [ ] **Given** d\n")).toEqual([]);
    });

    it("never reuses a removed number: the next addition goes above it", () => {
        const body: string = STORY.replace("- [ ] AC3: **Given** g, **when** h, **then** i", "- ~~AC3: **Given** g~~ (removed)");
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC3: **Given** z" }], body)).toEqual(["id-not-above-highest"]);
        expect(kinds([{ decision: "D1", old: "", new: "- [ ] AC4: **Given** z" }], body)).toEqual([]);
    });
});

describe("a struck-out line is never judged or counted as a criterion (1095:G13)", () => {
    const body: string = STORY.replace("- [ ] AC2: **Given** d, **when** e, **then** f", "- ~~AC2: **Given** d~~ (removed)");

    it("is not a criterion for the filing check", () => {
        expect(criterionIdFindings(body)).toEqual([]);
    });

    it("is not renumbered when the criteria are numbered", () => {
        const numbered: string = numberCriteria(body);
        expect(numbered).toContain("- ~~AC2: **Given** d~~ (removed)");
        expect(numbered.match(/^- \[ \] AC\d+:/gm)).toEqual(["- [ ] AC1:", "- [ ] AC2:"]);
    });

    it("never counts a removed line, over generated stories", () => {
        const next: () => number = lcg(13);
        for (let run = 0; run < 100; run++) {
            const live: number = 1 + Math.floor(next() * 6);
            const removed: number = Math.floor(next() * 4);
            const lines: string[] = [
                ...Array.from({ length: live }, (_: unknown, i: number) => `- [ ] AC${i + 1}: c`),
                ...Array.from({ length: removed }, (_: unknown, i: number) => `- ~~AC${live + i + 1}: c~~ (removed)`),
            ];
            const text: string = `#### Acceptance Criteria\n\n${lines.join("\n")}\n`;
            expect(criterionIdFindings(text)).toEqual([]);
            expect((numberCriteria(text).match(/^- \[[ x]\]/gm) ?? []).length).toBe(live);
        }
    });
});
