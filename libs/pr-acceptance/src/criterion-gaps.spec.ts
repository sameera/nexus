/**
 * Coverage gaps (epic #1096, story #1205; decisions D5 and D7). Test names carry the record's
 * guarantees as `1096:G<n>`.
 */
import { describe, expect, it } from "vitest";
import { criterionGaps, criterionCitations, applyTestResults, testResultOf, parseJudgmentsBlock, renderJudgmentsBlock, type Citation, type Judgments } from "./judgments-block";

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

    it("takes a zero-padded citation as the criterion it names: cited, and not a gap (#1233, 1096:G10)", () => {
        const live = new Map([[1203, new Set([1, 2])]]);
        const cites: Citation[] = [{ guarantee: "G1", serves: ["1203:AC02"] }, { guarantee: "G2", serves: ["01203:AC2"] }];
        expect(criterionCitations(cites, live)).toEqual([{ criterion: "1203:AC2", guarantees: ["G1", "G2"] }]);
        expect(criterionGaps(cites, live)).toEqual(["1203:AC1"]);
    });

    it("gives every live criterion exactly a citation or a gap, never both and never neither (property) (1096:G10, 1096:G12)", () => {
        const pad = (n: number, width: number): string => String(n).padStart(width, "0");
        const next: () => number = rng(11);
        for (let i = 0; i < 200; i++) {
            const live = new Map<number, Set<number>>();
            for (const story of [1, 2, 3]) live.set(story, new Set(Array.from({ length: Math.floor(next() * 6) }, () => 1 + Math.floor(next() * 8))));
            const cites: Citation[] = Array.from({ length: Math.floor(next() * 6) }, (_, k) => ({
                guarantee: `G${k + 1}`,
                serves: Array.from({ length: Math.floor(next() * 4) }, () => `${pad(1 + Math.floor(next() * 4), 1 + Math.floor(next() * 2))}:AC${pad(1 + Math.floor(next() * 9), 1 + Math.floor(next() * 3))}`),
            }));
            const cited = new Set(criterionCitations(cites, live).map((e) => e.criterion));
            const gaps = new Set(criterionGaps(cites, live));
            const all = [...live].flatMap(([s, ids]) => [...ids].map((id) => `${s}:AC${id}`));
            for (const c of all) expect(cited.has(c) !== gaps.has(c)).toBe(true);
            expect(cited.size + gaps.size).toBe(all.length);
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

    it("leaves every guarantee test result and every open item as it was (1096:G21)", () => {
        const j: Judgments = { ...base(), gaps: ["1203:AC1"], testCheck: { head: "a", result: "passed", report: true, reviewer: "ran", guarantees: [{ id: "G1", passed: ["t"], failing: [], rejected: [], fit: { fits: true, reason: "ok" }, files: [] }] } };
        const plain: Judgments = { ...j };
        delete plain.gaps;
        expect(applyTestResults(j).testResults).toEqual([{ guarantee: "G1", result: testResultOf(j.testCheck?.guarantees[0]) }]);
        expect(applyTestResults(j)).toEqual({ ...applyTestResults(plain), gaps: ["1203:AC1"] });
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

describe("citations and gaps over any record and stories (property)", () => {
    const randomCase = (next: () => number): { live: Map<number, Set<number>>; cites: Citation[] } => {
        const live = new Map<number, Set<number>>();
        for (const story of [1, 2]) live.set(story, new Set(Array.from({ length: Math.floor(next() * 6) }, () => 1 + Math.floor(next() * 8))));
        const cites: Citation[] = Array.from({ length: Math.floor(next() * 6) }, (_, k) => ({
            guarantee: `G${k + 1}`,
            serves: Array.from({ length: Math.floor(next() * 4) }, () => `${1 + Math.floor(next() * 4)}:AC${1 + Math.floor(next() * 9)}`),
        }));
        return { live, cites };
    };
    const inScope = (live: Map<number, Set<number>>, ref: string): boolean => {
        const [story, id] = ref.split(":AC").map(Number);
        return live.get(story)?.has(id) === true;
    };

    it("lists only live criteria of covered stories, never one outside them (property) (1096:G11)", () => {
        const next: () => number = rng(31);
        for (let i = 0; i < 200; i++) {
            const { live, cites } = randomCase(next);
            for (const e of criterionCitations(cites, live)) expect(inScope(live, e.criterion)).toBe(true);
            for (const g of criterionGaps(cites, live)) expect(inScope(live, g)).toBe(true);
        }
    });

    it("lists a criterion added to a story as a gap until a citation names it (property) (1096:G13)", () => {
        const next: () => number = rng(47);
        for (let i = 0; i < 200; i++) {
            const { live, cites } = randomCase(next);
            const added: number = 20 + Math.floor(next() * 5);
            live.get(1)?.add(added);
            expect(criterionGaps(cites, live)).toContain(`1:AC${added}`);
            const revised: Citation[] = [...cites, { guarantee: "G99", serves: [`1:AC${added}`] }];
            expect(criterionGaps(revised, live)).not.toContain(`1:AC${added}`);
        }
    });

    it("leaves every guarantee test result as it was, whatever gaps the verdict carries (property) (1096:G21)", () => {
        const next: () => number = rng(59);
        for (let i = 0; i < 100; i++) {
            const results = (["passed", "failing"] as const).map((r, n) => ({ id: `G${n + 1}`, passed: next() < 0.5 ? ["t"] : [], failing: r === "failing" && next() < 0.5 ? ["f"] : [], rejected: [], fit: next() < 0.5 ? { fits: true, reason: "ok" } : null, files: [] }));
            const plain: Judgments = { items: [], findings: [], deferred: [], testCheck: { head: "a", result: "passed", report: true, reviewer: "ran", guarantees: results } };
            const gapped: Judgments = { ...plain, gaps: Array.from({ length: 1 + Math.floor(next() * 3) }, (_, n) => `1:AC${n + 1}`) };
            expect(applyTestResults(gapped).testResults).toEqual(applyTestResults(plain).testResults);
        }
    });
});
