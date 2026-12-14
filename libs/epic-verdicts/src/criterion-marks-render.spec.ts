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

    it("puts the mark on the judged row when analyze names the criterion as <story>:AC<k> (1096:G7, 1096:G10)", () => {
        const j: Judgments = withCoverage([{ criterion: "924:AC1", mark: "judged", guarantees: ["G2"] }]);
        j.results = [{ kind: "criterion", about: "924:AC1", verdict: "met", files: ["src/a.ts"], evidence: "src/a.ts:1" }];
        const body: string = renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body;
        const rows: string[] = body.split("\n").filter((l) => /^\| (#924 AC1|924:AC1)\b/.test(l));
        expect(rows).toHaveLength(1);
        expect(rows[0]).toContain("met");
        expect(rows[0]).toContain("judged (G2)");
        expect(body).not.toContain("not judged");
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

describe("the verdict's coverage-gap line (1096:G12, 1096:G15)", () => {
    const gapped = (gaps: string[] | undefined): Judgments => {
        const j: Judgments = withCoverage(undefined);
        if (gaps !== undefined) j.gaps = gaps;
        return j;
    };
    const render = (j: Judgments) => renderVerdict({ judgments: j, facts: facts(), unapplied: [] });

    it("lists each gap by ID on one line under Worth a look (1096:G12)", () => {
        const body: string = render(gapped(["924:AC3", "925:AC1"])).body;
        const lines: string[] = body.split("\n").filter((l) => l.includes("924:AC3"));
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain("925:AC1");
        expect(body.indexOf("### Worth a look")).toBeGreaterThan(-1);
        expect(body.indexOf("924:AC3")).toBeGreaterThan(body.indexOf("### Worth a look"));
    });

    it("changes no count, headline, blocking decision or open item, and asks for no answer (1096:G15)", () => {
        const plain = render(gapped(undefined));
        const withGaps = render(gapped(["924:AC3"]));
        expect(withGaps.blocked).toBe(plain.blocked);
        expect(openItems(gapped(["924:AC3"]))).toEqual(openItems(gapped(undefined)));
        const headline = (b: string): string => b.split("\n").find((l) => /critical|high|low|medium/i.test(l)) ?? "";
        expect(headline(withGaps.body)).toBe(headline(plain.body));
        expect(withGaps.body.split("\n").filter((l) => l.includes("924:AC3") && /answer|accepted|waived/i.test(l))).toEqual([]);
    });

    it("shows no gap line on a verdict that carries none (1096:G14, 1096:G20)", () => {
        expect(render(gapped(undefined)).body).not.toMatch(/Coverage gaps/);
        expect(render(gapped(["924:AC3"])).body).toBe(render(gapped(["924:AC3"])).body);
    });
});
