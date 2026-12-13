/**
 * How the verdict shows a criterion's mark (epic #1096, story #1204; decision D4).
 */
import { describe, expect, it } from "vitest";
import { type Judgments, openItems } from "@nexus/pr-acceptance/judgments-block";
import { renderVerdict } from "./verdict-render.js";
import { facts, judgments } from "./verdict-render.spec.js";

function withCoverage(coverage: Judgments["coverage"]): Judgments {
    const j: Judgments = judgments();
    j.results = [{ kind: "criterion", about: "#924 AC1", verdict: "met", files: ["src/a.ts"], evidence: "src/a.ts:1" }];
    if (coverage !== undefined) j.coverage = coverage;
    return j;
}

describe("the verdict's evidence section with criterion marks", () => {
    it("shows the mark and the guarantees behind it on the criterion's row, beside its own verdict (1096:G7, 1096:G9)", () => {
        const body: string = renderVerdict({ judgments: withCoverage([{ criterion: "924:AC1", mark: "judged", guarantees: ["G2"] }]), facts: facts(), unapplied: [] }).body;
        const row: string = body.split("\n").find((l) => l.startsWith("| #924 AC1")) ?? "";
        expect(row).toContain("met");
        expect(row).toContain("judged (G2)");
    });

    it("gives a cited criterion the run did not judge a row of its own with its mark (1096:G8)", () => {
        const body: string = renderVerdict({ judgments: withCoverage([{ criterion: "924:AC4", mark: "tested", guarantees: ["G1"] }]), facts: facts(), unapplied: [] }).body;
        expect(body.split("\n").find((l) => l.startsWith("| #924 AC4")) ?? "").toContain("tested (G1)");
    });

    it("changes no count, headline or blocking decision (1096:G9)", () => {
        const plain = renderVerdict({ judgments: withCoverage(undefined), facts: facts(), unapplied: [] });
        const marked = renderVerdict({ judgments: withCoverage([{ criterion: "924:AC1", mark: "failing", guarantees: ["G1"] }]), facts: facts(), unapplied: [] });
        expect(marked.blocked).toBe(plain.blocked);
        expect(openItems(withCoverage([{ criterion: "924:AC1", mark: "failing", guarantees: ["G1"] }]))).toEqual(openItems(withCoverage(undefined)));
        const headline = (b: string): string => b.split("\n").find((l) => /critical|high|low|medium/i.test(l)) ?? "";
        expect(headline(marked.body)).toBe(headline(plain.body));
    });

    it("writes the same text from the same judgments on every run (1096:G20)", () => {
        const j: Judgments = withCoverage([{ criterion: "924:AC1", mark: "tested", guarantees: ["G1"] }]);
        expect(renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body).toBe(renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body);
    });

    it("shows no criterion mark on a verdict that carries no coverage list (1096:G14)", () => {
        const body: string = renderVerdict({ judgments: withCoverage(undefined), facts: facts(), unapplied: [] }).body;
        expect(body).not.toMatch(/\| #924 AC1[^\n]*(tested|judged|failing)/);
    });
});
