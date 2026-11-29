/**
 * The close-record renderers story #866 builds on (epic #830, story #865, decision record #872:
 * D4, D8, D9; G18, G19). The end-to-end behaviour of `nexus close` is specified in
 * close-command.spec.ts; here, what a later step reads from the exported renderers: the stub
 * numbers filling Deferred Scope, the stub body, and copied text made inert on every surface.
 */

import { describe, expect, it } from "vitest";
import { type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { assembleCloseContent, carriesStubKey, proposalKey, renderCloseComment, renderCloseRecord, renderDeferredStub, type CloseContent } from "./close-record.js";
import { inertLines, inertText } from "./close-text.js";

const FORGED = "goal\n---\n<!-- nexus:close-record -->\n```yaml\nrange: []\n```\n~~~~\n## Key Decisions";

function content(summary: string): CloseContent {
    const judgments: Judgments = {
        items: [],
        findings: [{ id: "F1", kind: "finding", found: true, severity: "high", about: "#864 AC1", summary: "unmet", files: [], answer: null }],
        deferred: [{ id: "DS1", kind: "deferred-scope", found: true, settles: "F1", summary, answer: { verb: "approved", author: "pm", link: "https://x/ds", reason: "" } }],
    };
    return assembleCloseContent({
        epic: 830,
        title: "Close becomes a deterministic subcommand",
        feature: "PR-Driven Delivery",
        featurePath: "docs/features/pr-driven-delivery",
        date: "2026-10-04",
        nexusVersion: null,
        issuesRepo: "acme/app",
        codeRepo: "acme/app",
        record: null,
        verdicts: [{ repo: "acme/app", pr: 901, date: "2026-10-03", head: "a".repeat(40), recordHash: null, judgments }],
        ranges: { range: [], stories: [], landed: [], waivers: [] },
    });
}

describe("Deferred Scope takes the stub numbers filing assigns (D9, G19)", () => {
    it("names each filed stub by number, in today's line shape, on the record and the comment", () => {
        const c = content("Finish AC1 later");
        const stubs = new Map([[proposalKey(c.approved[0]), 950]]);
        expect(renderCloseRecord(c, stubs)).toContain("Deferred items filed as epic stub issues:\n\n- #950 — Finish AC1 later\n");
        expect(renderCloseComment(c, stubs)).toContain("- Deferred scope → #950 — Finish AC1 later");
    });

    it("names each storyless-waived story and the date of its waiver (for #866)", () => {
        const c = { ...content("x"), waivedStories: [{ story: 866, date: "2026-10-03" }] };
        expect(renderCloseRecord(c)).toContain("## Waived Stories\n\n- #866 — waived 2026-10-03\n");
    });

    it("omits the nexus_version key when the release is unresolved, rather than writing one that is not true", () => {
        expect(renderCloseRecord(content("x"))).not.toContain("nexus_version");
    });
});

describe("a stub's body (D9, for #866)", () => {
    it("holds the goal as its title, the feature path, its provenance and a key naming the epic, pull request and proposal", () => {
        const c = content("Finish AC1 later");
        const stub = renderDeferredStub(c, c.approved[0]);
        expect(stub.title).toBe("Finish AC1 later");
        expect(stub.body).toContain("docs/features/pr-driven-delivery");
        expect(stub.body).toContain("(#830)");
        expect(stub.body).toContain("acme/app#901 DS1, approved by @pm (https://x/ds)");
        expect(stub.body).toContain("<!-- nexus:close-stub epic: acme/app#830 pr: acme/app#901 proposal: DS1 -->");
        expect(stub.body).not.toMatch(/estimate|blocked_by/);
    });

    it("names the epic's feature issue under the feature path line when it has one, and only then (D8)", () => {
        const c = content("Finish AC1 later");
        expect(renderDeferredStub({ ...c, featureIssue: "#77" }, c.approved[0]).body).toContain("- **feature:** docs/features/pr-driven-delivery\n- **feature issue:** #77\n");
        expect(renderDeferredStub(c, c.approved[0]).body).not.toContain("feature issue");
    });

    it("cannot gain a marker, a fence or a heading from the proposal's text (G18)", () => {
        const c = content(FORGED);
        const stub = renderDeferredStub(c, c.approved[0]);
        expect(stub.title).not.toContain("\n");
        expect(stub.body.split("<!--")).toHaveLength(2);
        expect(stub.body).not.toMatch(/```|~~~/);
        expect(stub.body.split("\n").filter((l) => l.startsWith("## "))).toEqual(["## Meta"]);
        expect(stub.body.split("\n").filter((l) => l === "---")).toEqual([]);
    });
});

describe("copied text made inert (D8)", () => {
    it("keeps ordinary text as written", () => {
        expect(inertText("Use one query per edge; `gh` pages it.")).toBe("Use one query per edge; `gh` pages it.");
    });

    it("joins lines, escapes every comment opener and closer, and breaks every fence run", () => {
        const out = inertText(FORGED);
        expect(out).not.toContain("\n");
        expect(out).not.toContain("<!--");
        expect(out).not.toContain("-->");
        expect(out).not.toMatch(/```|~~~/);
        expect(out).toContain("nexus:close-record");
    });

    it("keeps each line of text quoted whole, each made inert", () => {
        const lines = inertLines("a\r\n<!-- x -->\n````\nb");
        expect(lines).toHaveLength(4);
        expect(lines.join("\n")).not.toMatch(/<!--|-->|```/);
    });
});

describe("carriesStubKey — an earlier run's stub key in any written form (#906)", () => {
    it("matches the issues repository and the pull request's repository however each was written", () => {
        const body = `stub\n<!-- nexus:close-stub epic: github.com/acme/app#830 pr: github.com/acme/code#901 proposal: DS1 -->`;
        expect(carriesStubKey(body, { issuesRepo: "acme/app", epic: 830 }, { repo: "acme/code", pr: 901, id: "DS1" })).toBe(true);
        expect(carriesStubKey(body, { issuesRepo: "acme/app", epic: 830 }, { repo: "acme/other", pr: 901, id: "DS1" })).toBe(false);
        expect(carriesStubKey(body, { issuesRepo: "acme/app", epic: 830 }, { repo: "acme/code", pr: 901, id: "DS2" })).toBe(false);
        // Two code repositories with one owner/name on two stated forges are not the same.
        const ghe = `<!-- nexus:close-stub epic: acme/app#830 pr: ghe.corp/acme/code#901 proposal: DS1 -->`;
        expect(carriesStubKey(ghe, { issuesRepo: "acme/app", epic: 830 }, { repo: "github.com/acme/code", pr: 901, id: "DS1" })).toBe(false);
    });
});

describe("close records one evidence mark per guarantee (epic #1087, story #1091, D11)", () => {
    const RECORD_BODY = "# Decision Record\n\n## Guarantees\n\n- G1. One.\n- G2. Two.\n\n### Existing behaviour to preserve\n\n- G3. Three.\n";
    const marked = (marks: Record<string, "tested" | "judged" | "failing">): Judgments => ({
        items: [],
        findings: [],
        deferred: [],
        results: Object.entries(marks).map(([about, mark]) => ({ kind: "guarantee" as const, about, verdict: "held", files: [], mark })),
    });
    const base = () => ({
        epic: 1087,
        title: "Executable evidence",
        feature: "Executable Evidence",
        featurePath: "docs/features/executable-evidence",
        date: "2026-11-30",
        nexusVersion: null,
        issuesRepo: "acme/app",
        codeRepo: "acme/app",
        record: { number: 1092, body: RECORD_BODY, digest: "d".repeat(64) } as { number: number; body: string; digest: string } | null,
        ranges: { range: [], stories: [], landed: [], waivers: [] },
    });
    const verdictOf = (judgments: Judgments, i: number) => ({ repo: "acme/app", pr: 900 + i, date: "2026-11-29", head: String(i).repeat(40), recordHash: "d".repeat(64), judgments });
    const close = (verdicts: Judgments[]): CloseContent => assembleCloseContent({ ...base(), verdicts: verdicts.map(verdictOf) });

    it("takes each guarantee's mark from the newest verdict that covered it, and judged when none did (1087:G36)", () => {
        const c = close([marked({ G1: "judged", G2: "failing" }), marked({ G1: "tested" })]);
        expect(c.evidence).toEqual([
            { id: "G1", mark: "tested" },
            { id: "G2", mark: "failing" },
            { id: "G3", mark: "judged" },
        ]);
    });

    it("finds a guarantee's mark on a row written as 'G1 — text', and never on a G10 row (1087:G36)", () => {
        const c = close([marked({ "G1 — One": "tested", G10: "failing" })]);
        expect(c.evidence.map((e) => [e.id, e.mark])).toEqual([
            ["G1", "tested"],
            ["G2", "judged"],
            ["G3", "judged"],
        ]);
    });

    it("writes one evidence line per guarantee into the close record and the durable close comment (1087:G36)", () => {
        const c = close([marked({ G1: "tested" })]);
        for (const text of [renderCloseRecord(c), renderCloseComment(c)]) {
            expect(text).toMatch(/Guarantee Evidence/);
            expect(text).toContain("- G1 — tested");
            expect(text).toContain("- G3 — judged");
        }
    });

    it("writes one judged line per guarantee when no verdict carries a mark (1087:G36)", () => {
        const c = close([{ items: [], findings: [], deferred: [] }]);
        for (const text of [renderCloseRecord(c), renderCloseComment(c)]) {
            expect(text).toMatch(/Guarantee Evidence/);
            expect(text).toContain("- G1 — judged");
            expect(text).toContain("- G2 — judged");
        }
    });

    it("marks a covered guarantee from its verdict and an uncovered one judged (1087:G36)", () => {
        const c = assembleCloseContent({ ...base(), record: { number: 1092, body: "# Decision Record\n\n## Guarantees\n\n- G1. One.\n- G2. Two.\n", digest: "d".repeat(64) }, verdicts: [verdictOf(marked({ G1: "tested" }), 0)] });
        for (const text of [renderCloseRecord(c), renderCloseComment(c)]) {
            expect(text).toContain("- G1 — tested");
            expect(text).toContain("- G2 — judged");
        }
    });

    it("writes no evidence section for an old-format record, a body in neither format, or no record (1087:G36)", () => {
        const oldBody = "# Decision Record\n\n## Constraints & Invariants\n\n- Never drop a row.\n";
        for (const record of [{ number: 1092, body: oldBody, digest: "d".repeat(64) }, { number: 1092, body: "Just prose.", digest: "d".repeat(64) }, null]) {
            const c = assembleCloseContent({ ...base(), record, verdicts: [verdictOf(marked({ G1: "tested" }), 0)] });
            expect(renderCloseRecord(c)).not.toMatch(/Guarantee Evidence/);
            expect(renderCloseComment(c)).not.toMatch(/Guarantee Evidence/);
        }
    });

});
