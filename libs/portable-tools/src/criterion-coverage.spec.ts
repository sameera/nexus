/**
 * The criterion marks the verdict step works out (epic #1096, story #1204; decision D4).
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

describe("coverage from the record, the live stories and the guarantee marks", () => {
    it("derives each cited criterion's mark from the guarantee marks of the same verdict (1096:G7, 1096:G8)", () => {
        const j = judged([tg("G1", { passed: ["t"], fit: fits }), tg("G2", { failing: ["t"] })]);
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(r).toEqual({
            ok: true,
            coverage: [
                { criterion: "1203:AC1", mark: "failing", guarantees: ["G2"] },
                { criterion: "1203:AC2", mark: "failing", guarantees: ["G2"] },
            ],
        });
    });

    it("marks a guarantee with no test check as judged, so its criterion is judged (1096:G7)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: { items: [], findings: [], deferred: [] }, readStory: reader });
        expect(r.ok && r.coverage?.map((e) => e.mark)).toEqual(["judged", "judged"]);
    });

    it("marks a criterion tested only when every citing guarantee is tested (1096:G7)", () => {
        const j = judged([tg("G1", { passed: ["t"], fit: fits }), tg("G2", { passed: ["t"], fit: fits })]);
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(r.ok && r.coverage?.map((e) => e.mark)).toEqual(["tested", "tested"]);
    });

    it("marks only criteria of stories the pull request covers (1096:G11)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: reader });
        expect(r.ok && r.coverage?.map((e) => e.criterion)).toEqual(["1203:AC1", "1203:AC2"]);
    });

    it("gives a cited criterion a mark whether or not the model judged it, reading live criteria from the story (1096:G10)", () => {
        const removed = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- ~~AC2: second~~\n";
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: judged([]), readStory: () => removed });
        expect(r.ok && r.coverage?.map((e) => e.criterion)).toEqual(["1203:AC1"]);
    });

    it("never takes a mark from anything the model wrote (1096:G8)", () => {
        const j = judged([tg("G1", { passed: ["t"], fit: fits })]);
        j.results = [{ kind: "guarantee", about: "G1", verdict: "held", files: [], mark: "failing" }];
        const r = coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(r.ok && r.coverage?.find((e) => e.criterion === "1203:AC1")?.mark).toBe("judged");
    });

    it("stops the run when a covered story cannot be read (1096:G8)", () => {
        const r = coverageFor({ recordBody: CITING, covered: [1203, 1204], judgments: judged([]), readStory: reader });
        expect(r.ok).toBe(false);
        expect(!r.ok && r.message).toContain("1204");
    });

    it("gives an epic with no record, or a record filed before citations, no mark and reads no story (1096:G14)", () => {
        const never = (): string | undefined => {
            throw new Error("read a story");
        };
        expect(coverageFor({ recordBody: undefined, covered: [1203], judgments: judged([]), readStory: never })).toEqual({ ok: true, coverage: undefined });
        expect(coverageFor({ recordBody: OLD, covered: [1203], judgments: judged([]), readStory: never })).toEqual({ ok: true, coverage: undefined });
    });

    it("leaves every judgment as it was (1096:G9)", () => {
        const j = judged([tg("G1", { failing: ["t"] })]);
        const before = JSON.stringify(j);
        coverageFor({ recordBody: CITING, covered: [1203], judgments: j, readStory: reader });
        expect(JSON.stringify(j)).toBe(before);
    });
});
