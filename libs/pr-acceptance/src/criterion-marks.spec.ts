/**
 * A criterion's row lists the guarantees that cite it and carries no mark from a test result
 * (epic #1272, story #1275; decision D5).
 */
import { describe, expect, it } from "vitest";
import { criterionCitations, parseJudgmentsBlock, renderJudgmentsBlock, type CitedCriterion, type CoverageEntry, type EvidenceMark, type Judgments } from "./judgments-block.js";

const LIVE: Map<number, Set<number>> = new Map([[1203, new Set([1, 2, 3])]]);

describe("a criterion's citing guarantees", () => {
    it("lists every guarantee that cites the criterion, whatever any test result shows (1272:G16)", () => {
        const out: CitedCriterion[] = criterionCitations([{ guarantee: "G1", serves: ["1203:AC1"] }, { guarantee: "G2", serves: ["1203:AC1"] }, { guarantee: "G3", serves: ["1203:AC1"] }], LIVE);
        expect(out).toEqual([{ criterion: "1203:AC1", guarantees: ["G1", "G2", "G3"] }]);
    });

    it("carries no mark on any entry (1272:G16)", () => {
        const out = criterionCitations([{ guarantee: "G1", serves: ["1203:AC1"] }], LIVE);
        expect(Object.keys(out[0]).sort()).toEqual(["criterion", "guarantees"]);
    });

    it("property: lists each citing guarantee once, in guarantee order, whatever order the citations come in (1272:G16)", () => {
        let x = 7;
        const next = (): number => {
            x = (x * 1664525 + 1013904223) % 4294967296;
            return x / 4294967296;
        };
        for (let i = 0; i < 200; i++) {
            const ns = [...new Set(Array.from({ length: 1 + Math.floor(next() * 6) }, () => 1 + Math.floor(next() * 12)))];
            const citations = ns.map((n) => ({ guarantee: `G${n}`, serves: ["1203:AC2"] }));
            const out = criterionCitations(citations, LIVE);
            expect(out).toEqual([{ criterion: "1203:AC2", guarantees: [...ns].sort((a, b) => a - b).map((n) => `G${n}`) }]);
            expect(criterionCitations([...citations].reverse(), LIVE)).toEqual(out);
        }
    });
});

describe("which criteria are listed (1272:G16)", () => {
    it("lists a cited live criterion of a covered story once, even when several guarantees cite it (1272:G16)", () => {
        const out = criterionCitations([{ guarantee: "G1", serves: ["1203:AC1", "1203:AC2"] }, { guarantee: "G2", serves: ["1203:AC1"] }], LIVE);
        expect(out.map((e) => e.criterion)).toEqual(["1203:AC1", "1203:AC2"]);
    });

    it("leaves out a criterion of a story the pull request does not cover or that is not live (1272:G16)", () => {
        const out = criterionCitations([{ guarantee: "G1", serves: ["1205:AC1", "1203:AC9", "1203:AC3"] }], LIVE);
        expect(out.map((e) => e.criterion)).toEqual(["1203:AC3"]);
    });

    it("leaves out a criterion no guarantee cites (1272:G16)", () => {
        expect(criterionCitations([{ guarantee: "G1", serves: [] }], LIVE)).toEqual([]);
    });
});

describe("the stored citations and the old coverage list (1272:G16, 1272:G27)", () => {
    const base: Judgments = { items: [], findings: [], deferred: [] };

    it("round-trips citedBy with the verdict's other judgments (1272:G27)", () => {
        const citedBy: CitedCriterion[] = [{ criterion: "1203:AC1", guarantees: ["G2"] }];
        const parsed = parseJudgmentsBlock(renderJudgmentsBlock({ ...base, citedBy }));
        expect(parsed.ok && parsed.judgments?.citedBy).toEqual(citedBy);
        expect(parsed.ok && parsed.judgments).toMatchObject({ items: [], findings: [], deferred: [] });
    });

    it("is absent from a block that never carried one, as an earlier record's verdict reads (1272:G27)", () => {
        const parsed = parseJudgmentsBlock(renderJudgmentsBlock(base));
        expect(parsed.ok && parsed.judgments).not.toHaveProperty("citedBy");
        expect(parsed.ok && parsed.judgments).not.toHaveProperty("coverage");
    });

    it("still reads the coverage list a verdict written before this change carries (1272:G27)", () => {
        const coverage: CoverageEntry[] = [{ criterion: "1203:AC1", mark: "judged", guarantees: ["G2"] }];
        const parsed = parseJudgmentsBlock(renderJudgmentsBlock({ ...base, coverage }));
        expect(parsed.ok && parsed.judgments?.coverage).toEqual(coverage);
    });

    it("refuses a coverage entry with a mark outside tested, judged and failing, as an earlier release does (1272:G27)", () => {
        const bad = renderJudgmentsBlock({ ...base, coverage: [{ criterion: "1203:AC1", mark: "great" as EvidenceMark, guarantees: [] }] });
        expect(parseJudgmentsBlock(bad).ok).toBe(false);
    });
});
