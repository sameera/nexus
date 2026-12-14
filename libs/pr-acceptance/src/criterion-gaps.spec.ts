/**
 * Coverage gaps (epic #1096, story #1205; decisions D5 and D7). Test names carry the record's
 * guarantees as `1096:G<n>`.
 */
import { describe, expect, it } from "vitest";
import { criterionGaps, criterionMarks, evidenceMark, guaranteeMarks, markResults, parseJudgmentsBlock, renderJudgmentsBlock, type Citation, type Judgments } from "./judgments-block";

function rng(seed: number): () => number {
    let x: number = seed;
    return (): number => {
        x = (x * 1664525 + 1013904223) % 4294967296;
        return x / 4294967296;
    };
}

describe("a criterion no guarantee cites is a gap (1096:G12)", () => {
    it("lists by ID each live criterion in scope that no guarantee cites (1096:G12)", () => {
        const live = new Map([[1203, new Set([1, 2, 3])]]);
        const cites: Citation[] = [{ guarantee: "G1", serves: ["1203:AC2"] }, { guarantee: "G2", serves: [] }];
        expect(criterionGaps(cites, live)).toEqual(["1203:AC1", "1203:AC3"]);
    });

    it("gives every live criterion exactly a mark or a gap, never both and never neither (property) (1096:G10, 1096:G12)", () => {
        const next: () => number = rng(11);
        for (let i = 0; i < 200; i++) {
            const live = new Map<number, Set<number>>();
            for (const story of [1, 2, 3]) live.set(story, new Set(Array.from({ length: Math.floor(next() * 6) }, () => 1 + Math.floor(next() * 8))));
            const cites: Citation[] = Array.from({ length: Math.floor(next() * 6) }, (_, k) => ({
                guarantee: `G${k + 1}`,
                serves: Array.from({ length: Math.floor(next() * 4) }, () => `${1 + Math.floor(next() * 4)}:AC${1 + Math.floor(next() * 9)}`),
            }));
            const marked = new Set(criterionMarks(cites, new Map(), live).map((e) => e.criterion));
            const gaps = new Set(criterionGaps(cites, live));
            const all = [...live].flatMap(([s, ids]) => [...ids].map((id) => `${s}:AC${id}`));
            for (const c of all) expect(marked.has(c) !== gaps.has(c)).toBe(true);
            expect(marked.size + gaps.size).toBe(all.length);
        }
    });
});

describe("a criterion added after approval is a gap until a revised record cites it (1096:G13)", () => {
    it("lists the added criterion, and ignores a citation to a removed one (1096:G13)", () => {
        const cites: Citation[] = [{ guarantee: "G1", serves: ["1203:AC1", "1203:AC9"] }];
        expect(criterionGaps(cites, new Map([[1203, new Set([1])]]))).toEqual([]);
        expect(criterionGaps(cites, new Map([[1203, new Set([1, 4])]]))).toEqual(["1203:AC4"]);
    });
});

describe("a gap is information, not an item (1096:G15, 1096:G21)", () => {
    const base = (): Judgments => ({ items: [], findings: [], deferred: [] });

    it("leaves every guarantee mark and every open item as it was (1096:G21)", () => {
        const j: Judgments = { ...base(), gaps: ["1203:AC1"], testCheck: { head: "a", result: "passed", report: true, reviewer: "ran", guarantees: [{ id: "G1", passed: ["t"], failing: [], rejected: [], fit: { fits: true, reason: "ok" }, files: [] }] } };
        const plain: Judgments = { ...j };
        delete plain.gaps;
        expect(guaranteeMarks(j, ["G1"]).get("G1")).toBe(evidenceMark(j.testCheck?.guarantees[0]));
        expect(markResults(j)).toEqual({ ...markResults(plain), gaps: ["1203:AC1"] });
    });

    it("round-trips through the judgments block with the other fields unchanged (1096:G15, 1096:G17)", () => {
        const block: string = renderJudgmentsBlock({ ...base(), gaps: ["1203:AC1", "1205:AC2"] });
        const parsed = parseJudgmentsBlock(block);
        expect(parsed.ok && parsed.judgments?.gaps).toEqual(["1203:AC1", "1205:AC2"]);
        expect(parsed.ok && parsed.judgments?.items).toEqual([]);
    });

    it("refuses a gaps field that is not a list of text (1096:G17)", () => {
        const bad: string = renderJudgmentsBlock({ ...base(), gaps: [1 as unknown as string] });
        expect(parseJudgmentsBlock(bad).ok).toBe(false);
    });
});
