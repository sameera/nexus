/**
 * The cited criteria the verdict step works out (epic #1096, story #1204; epic #1272, D5).
 */
import { describe, expect, it } from "vitest";
import { type Judgments, type TestCheckGuarantee } from "@nexus/pr-acceptance/judgments-block";
import { coverageFor } from "./criterion-coverage.js";

const CITING = [
    "## Guarantees",
    "",
    "### Group",
    "",
    "- G1. One holds. Serves: 1203:AC1. (D1)",
    "- G2. Two holds. Serves: 1203:AC1, 1203:AC2. (D1)",
    "- G3. Three holds. Serves: 1205:AC1. (D1)",
    "- G4. Four holds. Serves: none. (D1)",
    "",
].join("\n");
const OLD = "## Guarantees\n\n### Group\n\n- G1. One holds. (D1)\n";
const STORY = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- [ ] AC2: second\n- [ ] AC3: third\n";

const tg = (id: string, over: Partial<TestCheckGuarantee>): TestCheckGuarantee => ({ id, passed: [], failing: [], rejected: [], fit: null, files: [], ...over });
const fits = { fits: true, reason: "ok" };

function judged(guarantees: TestCheckGuarantee[]): Judgments {
    return { items: [], findings: [], deferred: [], testCheck: { head: "a", result: "passed", report: true, reviewer: "ran", guarantees } };
}
const reader = (n: number): string | undefined => (n === 1203 ? STORY : undefined);

describe("citing guarantees from the record and the live stories (epic #1272, D5)", () => {
    it("lists every guarantee that cites each criterion, whatever the test results are (1272:G16)", () => {
        const j = judged([tg("G1", { passed: ["t"], fit: fits }), tg("G2", { failing: ["t"] })]);
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(r).toEqual({
            ok: true,
            citedBy: [
                { criterion: "1203:AC1", guarantees: ["G1", "G2"] },
                { criterion: "1203:AC2", guarantees: ["G2"] },
            ],
            gaps: ["1203:AC3"],
        });
    });

    it("lists the same citing guarantees with no test check at all (1272:G16)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: { items: [], findings: [], deferred: [] }, readStory: reader });
        expect(r.ok && r.citedBy?.map((e) => e.guarantees)).toEqual([["G1", "G2"], ["G2"]]);
    });

    it("writes no mark on any entry (1272:G16)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([tg("G1", { passed: ["t"] })]), readStory: reader });
        expect(r.ok && r.citedBy?.every((e) => Object.keys(e).sort().join() === "criterion,guarantees")).toBe(true);
    });

    it("lists only criteria of stories the pull request covers (1272:G16)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: reader });
        expect(r.ok && r.citedBy?.map((e) => e.criterion)).toEqual(["1203:AC1", "1203:AC2"]);
    });

    it("lists a cited criterion whether or not the model judged it, reading live criteria from the story (1272:G16)", () => {
        const removed = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- ~~AC2: second~~\n";
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: () => removed });
        expect(r.ok && r.citedBy?.map((e) => e.criterion)).toEqual(["1203:AC1"]);
    });

    it("stops the run when a covered story cannot be read (1096:G8)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203, 1204], judgments: judged([]), readStory: reader });
        expect(r.ok).toBe(false);
        expect(!r.ok && r.message).toContain("1204");
    });

    it("gives an epic with no record, or a record filed before citations, no citing list and reads no story (1272:G16)", () => {
        const never = (): string | undefined => {
            throw new Error("read a story");
        };
        expect(coverageFor({ recordBody: undefined, covered: [1203], judgments: judged([]), readStory: never })).toEqual({ ok: true, citedBy: undefined, gaps: undefined });
        expect(coverageFor({ recordBody: OLD, covered: [1203], judgments: judged([]), readStory: never })).toEqual({ ok: true, citedBy: undefined, gaps: undefined });
    });

    it("leaves every judgment as it was (1096:G9)", () => {
        const j = judged([tg("G1", { failing: ["t"] })]);
        const before = JSON.stringify(j);
        coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(JSON.stringify(j)).toBe(before);
    });
});

describe("coverage gaps from the record and the live stories (1096:G12, 1096:G13)", () => {
    it("lists a live criterion with an ID that no guarantee cites, and never a criterion that is cited (1096:G10, 1096:G12)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: reader });
        expect(r.ok && r.gaps).toEqual(["1203:AC3"]);
    });

    it("lists a criterion added after the record was approved (1096:G13)", () => {
        const added = `${STORY}- [ ] AC4: fourth\n`;
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: () => added });
        expect(r.ok && r.gaps).toEqual(["1203:AC3", "1203:AC4"]);
    });

    it("never lists a criterion without an ID, a removed one, or a story the pull request does not cover (1096:G11)", () => {
        const body = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- [ ] no id here\n- ~~AC2: gone~~\n";
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: () => body });
        expect(r.ok && r.gaps).toEqual([]);
        const none = coverageFor({ recordBody: CITING, covered: [], judgments: judged([]), readStory: () => body });
        expect(none.ok && none.gaps).toEqual([]);
    });

    it("lists every criterion of a covered story when the record cites nothing, even a record with no guarantee left (1096:G12)", () => {
        const empty = "## Guarantees\n\n### Group\n\n- G1. Holds. Serves: none. (D1)\n";
        const r = coverageFor({ recordBody: empty, covered: [1203], judgments: judged([]), readStory: reader });
        expect(r.ok && r.gaps).toEqual(["1203:AC1", "1203:AC2", "1203:AC3"]);
    });

    it("lists no gap for an epic with no record, or a record filed before citations (1096:G14)", () => {
        const never = (): string | undefined => {
            throw new Error("read a story");
        };
        const a = coverageFor({ recordBody: undefined, covered: [1203], judgments: judged([]), readStory: never });
        const b = coverageFor({ recordBody: OLD, covered: [1203], judgments: judged([]), readStory: never });
        expect(a.ok && a.gaps).toBeUndefined();
        expect(b.ok && b.gaps).toBeUndefined();
    });

    it("reads a record that stays plain prose with no hidden marker (1096:G18)", () => {
        expect(CITING).not.toContain("<!--");
        expect(coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: reader }).ok).toBe(true);
    });
});

function rng(seed: number): () => number {
    let x: number = seed;
    return (): number => {
        x = (x * 1664525 + 1013904223) % 4294967296;
        return x / 4294967296;
    };
}

describe("citations and gaps come only from the record and the live stories (property)", () => {
    it("gives the same citations whatever results, marks, coverage or gaps the verdict carries (property) (1272:G16)", () => {
        const next: () => number = rng(71);
        const MARKS = ["tested", "judged", "failing"] as const;
        const pick = (): (typeof MARKS)[number] => MARKS[Math.floor(next() * 3)];
        for (let i = 0; i < 100; i++) {
            const guarantees: TestCheckGuarantee[] = ["G1", "G2", "G4"].map((id) => tg(id, { passed: next() < 0.5 ? ["t"] : [], failing: next() < 0.2 ? ["f"] : [], fit: next() < 0.5 ? fits : null }));
            const clean = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: reader });
            const written: Judgments = judged(guarantees);
            written.results = ["G1", "G2", "G4"].map((about) => ({ kind: "guarantee" as const, about, verdict: "held", files: [], mark: pick() }));
            written.coverage = [{ criterion: `1203:AC${1 + Math.floor(next() * 3)}`, mark: pick(), guarantees: ["G9"] }];
            written.gaps = next() < 0.5 ? ["1203:AC1"] : [];
            expect(coverageFor({ recordBody: CITING, covered: [1203], judgments: written, readStory: reader })).toEqual(clean);
        }
    });
});
