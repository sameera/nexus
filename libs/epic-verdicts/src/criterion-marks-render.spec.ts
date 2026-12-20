/**
 * How the verdict shows a criterion's mark (epic #1096, story #1204; decision D4).
 */
import { describe, expect, it } from "vitest";
import { type Judgments, openItems } from "@nexus/pr-acceptance/judgments-block";
import { renderVerdict } from "./verdict-render.js";
import { facts, judgments } from "./verdict-render.spec.js";

function withCitations(citedBy: Judgments["citedBy"]): Judgments {
    const j: Judgments = judgments();
    j.results = [{ kind: "criterion", about: "#924 AC1", verdict: "met", files: ["src/a.ts"], evidence: "src/a.ts:1" }];
    if (citedBy !== undefined) j.citedBy = citedBy;
    return j;
}

describe("the verdict's evidence section with each criterion's citing guarantees (epic #1272, story #1275, D5)", () => {
    it("lists every guarantee that cites the criterion on its row, beside its own verdict (1272:G16)", () => {
        const body: string = renderVerdict({ judgments: withCitations([{ criterion: "924:AC1", guarantees: ["G2", "G5"] }]), facts: facts(), unapplied: [] }).body;
        const row: string = body.split("\n").find((l) => l.startsWith("| #924 AC1")) ?? "";
        expect(row).toContain("met");
        expect(row).toContain("cited by G2, G5");
    });

    it("shows no mark from a test result on a criterion row, whatever its citing guarantees' results are (1272:G16)", () => {
        const j: Judgments = withCitations([{ criterion: "924:AC1", guarantees: ["G1", "G2"] }]);
        j.testResults = [{ guarantee: "G1", result: "passed" }, { guarantee: "G2", result: "failed" }];
        const body: string = renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body;
        const row: string = body.split("\n").find((l) => l.startsWith("| #924 AC1")) ?? "";
        expect(row).not.toMatch(/passed|failed|tested|judged|failing|named test/);
        expect(row).toContain("cited by G1, G2");
    });

    it("puts the citing guarantees on the judged row when analyze names the criterion as <story>:AC<k> (1272:G16)", () => {
        const j: Judgments = withCitations([{ criterion: "924:AC1", guarantees: ["G2"] }]);
        j.results = [{ kind: "criterion", about: "924:AC1", verdict: "met", files: ["src/a.ts"], evidence: "src/a.ts:1" }];
        const body: string = renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body;
        const rows: string[] = body.split("\n").filter((l) => /^\| (#924 AC1|924:AC1)\b/.test(l));
        expect(rows).toHaveLength(1);
        expect(rows[0]).toContain("met");
        expect(rows[0]).toContain("cited by G2");
        expect(body).not.toContain("not judged");
    });

    it("gives a cited criterion the run did not judge a row of its own naming its guarantees (1272:G16)", () => {
        const body: string = renderVerdict({ judgments: withCitations([{ criterion: "924:AC4", guarantees: ["G1"] }]), facts: facts(), unapplied: [] }).body;
        expect(body.split("\n").find((l) => l.startsWith("| #924 AC4")) ?? "").toContain("cited by G1");
    });

    it("reads the names from the coverage list of a verdict written before this change and shows no mark (1272:G27)", () => {
        const j: Judgments = withCitations(undefined);
        j.coverage = [{ criterion: "924:AC1", mark: "failing", guarantees: ["G1"] }];
        const row: string = renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body.split("\n").find((l) => l.startsWith("| #924 AC1")) ?? "";
        expect(row).toContain("cited by G1");
        expect(row).not.toMatch(/failing|tested|judged/);
    });

    it("changes no count, headline or blocking decision (1272:G16)", () => {
        const plain = renderVerdict({ judgments: withCitations(undefined), facts: facts(), unapplied: [] });
        const cited = renderVerdict({ judgments: withCitations([{ criterion: "924:AC1", guarantees: ["G1"] }]), facts: facts(), unapplied: [] });
        expect(cited.blocked).toBe(plain.blocked);
        expect(openItems(withCitations([{ criterion: "924:AC1", guarantees: ["G1"] }]))).toEqual(openItems(withCitations(undefined)));
        const headline = (b: string): string => b.split("\n").find((l) => /critical|high|low|medium/i.test(l)) ?? "";
        expect(headline(cited.body)).toBe(headline(plain.body));
    });

    it("writes the same text from the same judgments on every run (1272:G16)", () => {
        const j: Judgments = withCitations([{ criterion: "924:AC1", guarantees: ["G1"] }]);
        expect(renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body).toBe(renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body);
    });

    it("shows no citing guarantees on a verdict that carries none (1272:G16)", () => {
        const body: string = renderVerdict({ judgments: withCitations(undefined), facts: facts(), unapplied: [] }).body;
        expect(body).not.toMatch(/\| #924 AC1[^\n]*cited by/);
    });
});

describe("the verdict's coverage-gap line (1096:G12, 1096:G15)", () => {
    const gapped = (gaps: string[] | undefined): Judgments => {
        const j: Judgments = withCitations(undefined);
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

function rng(seed: number): () => number {
    let x: number = seed;
    return (): number => {
        x = (x * 1664525 + 1013904223) % 4294967296;
        return x / 4294967296;
    };
}

describe("citing guarantees and gaps over any judgments (property)", () => {
    it("puts each cited criterion's citing guarantees on exactly one row, whichever form analyze names it in (property) (1272:G16)", () => {
        const next: () => number = rng(7);
        for (let i = 0; i < 200; i++) {
            const story: number = 900 + Math.floor(next() * 100);
            const k: number = 1 + Math.floor(next() * 30);
            const guarantees: string[] = Array.from({ length: 1 + Math.floor(next() * 3) }, (_, n) => `G${n + 1}`);
            const about: string = next() < 0.5 ? `${story}:AC${k}` : `#${story} AC${k}`;
            const j: Judgments = judgments();
            j.results = [{ kind: "criterion", about, verdict: "met", files: ["src/a.ts"], evidence: "src/a.ts:1" }];
            j.citedBy = [{ criterion: `${story}:AC${k}`, guarantees }];
            const body: string = renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body;
            const rows: string[] = body.split("\n").filter((l) => l.includes(`cited by ${guarantees.join(", ")}`));
            expect(rows).toHaveLength(1);
            expect(rows[0]).toContain("| met |");
            expect(body).not.toContain("not judged");
        }
    });

    it("changes no count, headline, blocking decision or open item, and writes the same text twice, for any citations and gaps (property) (1272:G16)", () => {
        const next: () => number = rng(23);
        const headline = (b: string): string => b.split("\n").find((l) => /critical|high|low|medium/i.test(l)) ?? "";
        const plainJ: Judgments = withCitations(undefined);
        const plain = renderVerdict({ judgments: plainJ, facts: facts(), unapplied: [] });
        for (let i = 0; i < 100; i++) {
            const j: Judgments = withCitations(Array.from({ length: Math.floor(next() * 4) }, (_, n) => ({ criterion: `924:AC${n + 1}`, guarantees: [`G${1 + Math.floor(next() * 5)}`] })));
            j.gaps = Array.from({ length: Math.floor(next() * 3) }, (_, n) => `924:AC${10 + n}`);
            const out = renderVerdict({ judgments: j, facts: facts(), unapplied: [] });
            expect(out.blocked).toBe(plain.blocked);
            expect(openItems(j)).toEqual(openItems(plainJ));
            expect(headline(out.body)).toBe(headline(plain.body));
            expect(renderVerdict({ judgments: j, facts: facts(), unapplied: [] }).body).toBe(out.body);
        }
    });
});
