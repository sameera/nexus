/**
 * Criterion marks (epic #1096, story #1204; decision D4).
 */
import { describe, expect, it } from "vitest";
import { criterionMarks, parseJudgmentsBlock, renderJudgmentsBlock, type CoverageEntry, type EvidenceMark, type Judgments } from "./judgments-block.js";

const ORDER: EvidenceMark[] = ["tested", "judged", "failing"];
const LIVE: Map<number, Set<number>> = new Map([[1203, new Set([1, 2, 3])]]);

function marks(entries: Array<[string, EvidenceMark]>): Map<string, EvidenceMark> {
    return new Map(entries);
}

describe("a criterion's mark from the guarantees that cite it", () => {
    it("is tested when every citing guarantee is tested, and names them (1096:G7)", () => {
        const out: CoverageEntry[] = criterionMarks([{ guarantee: "G1", serves: ["1203:AC1"] }, { guarantee: "G2", serves: ["1203:AC1"] }], marks([["G1", "tested"], ["G2", "tested"]]), LIVE);
        expect(out).toEqual([{ criterion: "1203:AC1", mark: "tested", guarantees: ["G1", "G2"] }]);
    });

    it("is judged when a citing guarantee is judged and none fails, naming only the judged ones (1096:G7)", () => {
        const out: CoverageEntry[] = criterionMarks([{ guarantee: "G1", serves: ["1203:AC1"] }, { guarantee: "G2", serves: ["1203:AC1"] }], marks([["G1", "tested"], ["G2", "judged"]]), LIVE);
        expect(out).toEqual([{ criterion: "1203:AC1", mark: "judged", guarantees: ["G2"] }]);
    });

    it("is failing when a citing guarantee fails, naming only the failing ones (1096:G7)", () => {
        const out: CoverageEntry[] = criterionMarks(
            [{ guarantee: "G1", serves: ["1203:AC1"] }, { guarantee: "G2", serves: ["1203:AC1"] }, { guarantee: "G3", serves: ["1203:AC1"] }],
            marks([["G1", "judged"], ["G2", "failing"], ["G3", "tested"]]),
            LIVE,
        );
        expect(out).toEqual([{ criterion: "1203:AC1", mark: "failing", guarantees: ["G2"] }]);
    });

    it("follows failing over judged over tested for every combination of up to three guarantees (1096:G7)", () => {
        const rank = (m: EvidenceMark): number => ORDER.indexOf(m);
        for (const a of ORDER) {
            for (const b of [undefined, ...ORDER]) {
                for (const c of [undefined, ...ORDER]) {
                    const held: EvidenceMark[] = [a, ...(b === undefined ? [] : [b]), ...(c === undefined ? [] : [c])];
                    const citations = held.map((_m, i) => ({ guarantee: `G${i + 1}`, serves: ["1203:AC2"] }));
                    const out = criterionMarks(citations, marks(held.map((m, i) => [`G${i + 1}`, m])), LIVE);
                    const expected: EvidenceMark = held.reduce((w, m) => (rank(m) > rank(w) ? m : w), "tested" as EvidenceMark);
                    expect(out).toHaveLength(1);
                    expect(out[0].mark).toBe(expected);
                    expect(out[0].guarantees.every((g) => held[Number(g.slice(1)) - 1] === expected)).toBe(true);
                    // Reordering the citations never changes the result.
                    expect(criterionMarks([...citations].reverse(), marks(held.map((m, i) => [`G${i + 1}`, m])), LIVE)).toEqual(out);
                }
            }
        }
    });

    it("reads a guarantee with no mark of its own as judged (1096:G7)", () => {
        expect(criterionMarks([{ guarantee: "G9", serves: ["1203:AC1"] }], marks([]), LIVE)[0].mark).toBe("judged");
    });
});

describe("which criteria get a mark (1096:G10, 1096:G11)", () => {
    it("marks a cited live criterion of a covered story once, even when several guarantees cite it (1096:G10)", () => {
        const out = criterionMarks([{ guarantee: "G1", serves: ["1203:AC1", "1203:AC2"] }, { guarantee: "G2", serves: ["1203:AC1"] }], marks([["G1", "tested"], ["G2", "tested"]]), LIVE);
        expect(out.map((e) => e.criterion)).toEqual(["1203:AC1", "1203:AC2"]);
    });

    it("gives no mark to a criterion of a story the pull request does not cover or that is not live (1096:G11)", () => {
        const out = criterionMarks([{ guarantee: "G1", serves: ["1205:AC1", "1203:AC9", "1203:AC3"] }], marks([["G1", "tested"]]), LIVE);
        expect(out.map((e) => e.criterion)).toEqual(["1203:AC3"]);
    });

    it("gives no mark to a criterion no guarantee cites (1096:G11)", () => {
        expect(criterionMarks([{ guarantee: "G1", serves: [] }], marks([["G1", "tested"]]), LIVE)).toEqual([]);
    });
});

describe("the stored coverage list (1096:G9, 1096:G14)", () => {
    const base: Judgments = { items: [], findings: [], deferred: [] };

    it("round-trips with the verdict's other judgments and leaves them unchanged (1096:G9)", () => {
        const coverage: CoverageEntry[] = [{ criterion: "1203:AC1", mark: "judged", guarantees: ["G2"] }];
        const withMarks: Judgments = { ...base, coverage };
        const parsed = parseJudgmentsBlock(renderJudgmentsBlock(withMarks));
        expect(parsed.ok && parsed.judgments?.coverage).toEqual(coverage);
        const without = parseJudgmentsBlock(renderJudgmentsBlock(base));
        expect(parsed.ok && parsed.judgments).toMatchObject({ items: [], findings: [], deferred: [] });
        expect(without.ok && without.judgments?.coverage).toBeUndefined();
    });

    it("is absent from a block that never carried one, as an earlier record's verdict reads (1096:G14)", () => {
        const parsed = parseJudgmentsBlock(renderJudgmentsBlock(base));
        expect(parsed.ok && parsed.judgments).not.toHaveProperty("coverage");
    });

    it("refuses a coverage entry with a mark outside tested, judged and failing (1096:G8)", () => {
        const bad = renderJudgmentsBlock({ ...base, coverage: [{ criterion: "1203:AC1", mark: "great" as EvidenceMark, guarantees: [] }] });
        expect(parseJudgmentsBlock(bad).ok).toBe(false);
    });
});
