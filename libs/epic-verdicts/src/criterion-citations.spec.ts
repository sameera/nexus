import { describe, expect, it } from "vitest";
import { type Finding, type Judgments, type Result } from "@nexus/pr-acceptance/judgments-block";
import { checkCriterionCitations, criterionCitationProblems } from "./criterion-citations.js";
import { type Runner } from "./run.js";

const WITH_IDS: string = [
    "## Acceptance Criteria",
    "",
    "- [ ] AC1: first",
    "- ~~AC2: second~~ (removed)",
    "- [ ] AC3: third",
    "- [ ] added by hand, no ID",
].join("\n");

const NO_IDS: string = ["## Acceptance Criteria", "", "- [ ] first", "- [ ] second"].join("\n");

const stories = (): Map<number, string> => new Map([[1171, WITH_IDS], [900, NO_IDS]]);

function result(about: string, kind: Result["kind"] = "criterion"): Result {
    return { kind, about, verdict: kind === "criterion" ? "unconfirmed" : "held", files: [], looked: "src", confirmBy: "a test" };
}

function finding(about: string): Finding {
    return { id: "F1", kind: "finding", found: true, severity: "low", about, summary: "s", files: [], answer: null } as Finding;
}

function judgments(results: Result[], findings: Finding[] = []): Judgments {
    return { items: [], findings, deferred: [], results } as Judgments;
}

const problems = (j: Judgments, s: Map<number, string> = stories()): string[] => criterionCitationProblems(j, s).map((p) => p.about);

describe("a verdict names a criterion by its ID (1095:G11)", () => {
    it("accepts a result, a finding and an unconfirmed item that cite an ID the story carries (1095:G11)", () => {
        expect(problems(judgments([result("1171:AC1"), result("1171:AC3")], [finding("1171:AC1")]))).toEqual([]);
    });

    it("refuses a position name for a criterion that has an ID, in either spelling (1095:G11)", () => {
        expect(problems(judgments([result("#1171 position 1")]))).toEqual(["#1171 position 1"]);
        expect(problems(judgments([result("#1171 AC1")]))).toEqual([]); // read as the ID AC1, which exists
    });

    it("reads AC<k> in a story with IDs as an ID, never as a position (1095:G11)", () => {
        // Position 2 of the live list is AC3; the legacy form `#1171 AC2` is the ID AC2, a removed line.
        expect(problems(judgments([result("#1171 AC2")]))).toEqual(["#1171 AC2"]);
    });

    it("accepts position <k> for the criterion that has no ID (1095:G11, 1095:G15)", () => {
        expect(problems(judgments([result("#1171 position 3")]))).toEqual([]);
    });

    it("keeps a story without IDs named by position (1095:G11)", () => {
        expect(problems(judgments([result("#900 AC1"), result("#900 AC2")]))).toEqual([]);
    });

    it("holds for any mix of IDs and positions: an ID cited anywhere is judged against the live criteria (1095:G11)", () => {
        let seed = 7;
        const next = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        for (let round = 0; round < 200; round++) {
            const count: number = 1 + next(6);
            const lines: string[] = [];
            const live: number[] = [];
            for (let k = 1; k <= count; k++) {
                if (next(3) === 0) lines.push(`- ~~AC${k}: gone~~ (removed)`);
                else {
                    lines.push(`- [ ] AC${k}: text`);
                    live.push(k);
                }
            }
            const body: string = `## Acceptance Criteria\n\n${lines.join("\n")}`;
            const cited: number = 1 + next(count + 2);
            const found: string[] = problems(judgments([result(`500:AC${cited}`)]), new Map([[500, body]]));
            expect(found.length === 0).toBe(live.includes(cited));
        }
    });
});

describe("an unknown criterion ID is reported and nothing is applied (1095:G12)", () => {
    it("reports an ID that names no criterion of the story (1095:G12)", () => {
        expect(problems(judgments([result("1171:AC9")], [finding("1171:AC7")]))).toEqual(["1171:AC9", "1171:AC7"]);
    });

    it("reports an ID that now names a removed line (1095:G12, 1095:G13)", () => {
        expect(problems(judgments([result("1171:AC2")]))).toEqual(["1171:AC2"]);
    });

    it("reports a qualified ID cited for a story whose criteria carry none (1095:G12)", () => {
        expect(problems(judgments([result("900:AC1")]))).toEqual(["900:AC1"]);
    });

    it("refuses publishing for such a verdict and names the ID, writing nothing (1095:G12)", () => {
        const calls: string[][] = [];
        const run: Runner = (cmd, args) => {
            calls.push([cmd, ...args]);
            return { status: 0, stdout: JSON.stringify({ body: WITH_IDS }), stderr: "" };
        };
        const r = checkCriterionCitations(run, ".", judgments([result("1171:AC9")]), "o/r");
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.message).toContain("1171:AC9");
        expect(calls.every((c) => c[0] === "gh" && c[1] === "api" && c.length === 3)).toBe(true);
    });

    it("refuses when a cited story cannot be read, never reading that as no criteria (1095:G12)", () => {
        const run: Runner = () => ({ status: 1, stdout: "", stderr: "boom" });
        const r = checkCriterionCitations(run, ".", judgments([result("1171:AC1")]), "o/r");
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.message).toContain("1171");
        expect(r.error.message).toContain("o/r");
        expect(r.error.message).toContain("boom");
    });

    it("approves a verdict whose citations all name live criteria (1095:G12)", () => {
        const run: Runner = () => ({ status: 0, stdout: JSON.stringify({ body: WITH_IDS }), stderr: "" });
        expect(checkCriterionCitations(run, ".", judgments([result("1171:AC1")]), "o/r").ok).toBe(true);
    });
});

describe("a removed line is not a criterion (1095:G13)", () => {
    it("is never named by position: the live criteria are numbered without it (1095:G13)", () => {
        // Live criteria: AC1, AC3, and the one without an ID. The one without an ID is position 3, not 4.
        expect(problems(judgments([result("#1171 position 3")]))).toEqual([]);
        expect(problems(judgments([result("#1171 position 4")]))).toEqual(["#1171 position 4"]);
    });

    it("holds for any number of removed lines before the criterion cited (1095:G13)", () => {
        for (let removed = 0; removed < 12; removed++) {
            const lines: string[] = Array.from({ length: removed }, (_, i) => `- ~~AC${i + 1}: gone~~ (removed)`);
            const body: string = `## Acceptance Criteria\n\n${lines.join("\n")}\n- [ ] AC${removed + 1}: live\n- [ ] no id`;
            expect(problems(judgments([result("#7 position 2")]), new Map([[7, body]]))).toEqual([]);
            expect(problems(judgments([result("#7 position 3")]), new Map([[7, body]]))).toEqual(["#7 position 3"]);
        }
    });
});
