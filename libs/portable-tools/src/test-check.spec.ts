/**
 * The test check analyze runs first (epic #1087, story #1090, D7, D8).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAILING_NOTE, applyAnswers, assignItemIds } from "@nexus/epic-verdicts/verdict-items";
import { type TestCheck } from "@nexus/pr-acceptance/judgments-block";
import { type PrAnswer } from "@nexus/pr-acceptance/waiver";
import { parseJudgmentsBlock, renderJudgmentsBlock, type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { defaultRunner } from "@nexus/workspace/run";
import { describe, expect, it } from "vitest";
import { addFailingDepartures, withFailingDepartures, applyFit, mechanicalTestCheck, noResultCheck, parseMechanicalCheck, verdictTestCheck, recordGuaranteeIds, rejudgeSince, isTestFile, sourceTags, type SourceTag } from "./test-check.js";
import { failingSinceByGuarantee, renderTestRunResult, type TestRunResult } from "./test-run.js";

const HEAD = "c".repeat(40);
const RECORD = "## Guarantees\n\n### A\n\n- G1. One.\n- G2. Two.\n- G3. Three.\n\n### Existing behaviour to preserve\n\n- G4. Four.\n";

const result = (over: Partial<TestRunResult> = {}): TestRunResult => ({
    head: HEAD,
    command: "pnpm test",
    exitStatus: 0,
    report: true,
    reason: null,
    tests: [
        { name: "holds one (7:G1)", file: "src/a.spec.ts", outcome: "passed" },
        { name: "holds two later (7:G2)", file: "src/a.spec.ts", outcome: "skipped" },
        { name: "stale (7:G9)", file: "src/b.spec.ts", outcome: "passed" },
        { name: "another epic (8:G3)", file: "src/b.spec.ts", outcome: "passed" },
    ],
    release: "1.24.0",
    ...over,
});

const tag = (t: string, file: string): SourceTag => ({ tag: t, file });

function check(over: { result?: TestRunResult | null; headTags?: SourceTag[]; baseTags?: SourceTag[] } = {}) {
    return mechanicalTestCheck({
        epic: 7,
        head: HEAD,
        guarantees: recordGuaranteeIds(RECORD),
        result: over.result === undefined ? result() : over.result,
        headTags: over.headTags ?? [tag("7:G1", "src/a.spec.ts"), tag("7:G2", "src/a.spec.ts"), tag("7:G9", "src/b.spec.ts")],
        baseTags: over.baseTags ?? [],
        changedFiles: ["src/a.spec.ts", "vitest.config.ts"],
    });
}

describe("a tagged test file none of whose tests ran (1087:G17)", () => {
    it("is named as not run even when another file's test carrying the same tag ran (1087:G17)", () => {
        const c = check({
            result: result({ tests: [{ name: "holds three (7:G3)", file: "src/a.spec.ts", outcome: "passed" }] }),
            headTags: [tag("7:G3", "src/a.spec.ts"), tag("7:G3", "src/b.spec.ts")],
        });
        const g3 = c.check.guarantees.find((g) => g.id === "G3");
        expect(g3?.rejected.map((r) => r.name)).toEqual([expect.stringContaining("src/b.spec.ts")]);
        expect(g3?.rejected[0].reason).toMatch(/not run/);
        expect(g3?.passed).toEqual(["holds three (7:G3)"]);
    });

    it("does not name a tagged file as not run when the report's file is not a source path, as with a runner that puts a describe name there (1087:G17)", () => {
        const c = check({
            result: result({ tests: [{ name: "holds three (7:G3)", file: "Some Describe", outcome: "passed" }] }),
            headTags: [tag("7:G3", "src/a.spec.ts")],
        });
        expect(c.check.guarantees.find((g) => g.id === "G3")?.rejected).toEqual([]);
    });

    it("still reads a report file that is a source path per file (1087:G17)", () => {
        const c = check({
            result: result({ tests: [{ name: "holds three (7:G3)", file: "src/a.spec.ts", outcome: "passed" }] }),
            headTags: [tag("7:G3", "src/a.spec.ts"), tag("7:G3", "src/b.spec.ts")],
        });
        expect(c.check.guarantees.find((g) => g.id === "G3")?.rejected).toHaveLength(1);
    });

    it("does not name a file as not run when other tests from it ran and the tag is only text in its body (1087:G17)", () => {
        const c = check({
            result: result({
                tests: [
                    { name: "holds one (7:G1)", file: "src/a.spec.ts", outcome: "passed" },
                    { name: "checks fixture data", file: "src/c.spec.ts", outcome: "passed" },
                ],
            }),
            headTags: [tag("7:G1", "src/a.spec.ts"), tag("7:G1", "src/c.spec.ts")],
        });
        expect(c.check.guarantees.find((g) => g.id === "G1")?.rejected).toEqual([]);
    });

    it("still names a tag as not run when no test carrying it ran anywhere, though its file ran other tests (1087:G17)", () => {
        const c = check({
            result: result({ tests: [{ name: "checks fixture data", file: "src/c.spec.ts", outcome: "passed" }] }),
            headTags: [tag("7:G1", "src/c.spec.ts")],
        });
        expect(c.check.guarantees.find((g) => g.id === "G1")?.rejected[0]?.reason).toMatch(/not run/);
    });

    it("does not name a file as not run when the report gives its tests no file (1087:G17)", () => {
        const c = check({
            result: result({ tests: [{ name: "holds three (7:G3)", file: "", outcome: "passed" }] }),
            headTags: [tag("7:G3", "src/a.spec.ts"), tag("7:G3", "src/b.spec.ts")],
        });
        expect(c.check.guarantees.find((g) => g.id === "G3")?.rejected).toEqual([]);
    });
});

describe("the record's guarantees", () => {
    it("are every G<n> the record lists, including preserved behaviour", () => {
        expect(recordGuaranteeIds(RECORD)).toEqual(["G1", "G2", "G3", "G4"]);
    });
});

describe("the mechanical test check (1087:G17, 1087:G18, 1087:G20, 1087:G34)", () => {
    it("keeps a passed named test as a candidate and gives a skipped one no evidence, naming the reason (1087:G17)", () => {
        const c = check();
        const g1 = c.check.guarantees.find((g) => g.id === "G1");
        const g2 = c.check.guarantees.find((g) => g.id === "G2");
        expect(g1?.passed).toEqual(["holds one (7:G1)"]);
        expect(g2?.passed).toEqual([]);
        expect(g2?.rejected).toEqual([{ name: "holds two later (7:G2)", reason: expect.stringMatching(/skipped or disabled/) }]);
    });

    it("gives no evidence to a tagged test that is in the source but did not run (1087:G17)", () => {
        const c = check({ headTags: [tag("7:G1", "src/a.spec.ts"), tag("7:G3", "src/c.spec.ts")] });
        const g3 = c.check.guarantees.find((g) => g.id === "G3");
        expect(g3?.passed).toEqual([]);
        expect(g3?.rejected[0].reason).toMatch(/not run/);
    });

    it("records a failed named test as failing (1087:G17)", () => {
        const c = check({ result: result({ exitStatus: 1, tests: [{ name: "holds one (7:G1)", file: "src/a.spec.ts", outcome: "failed" }] }) });
        expect(c.check.guarantees.find((g) => g.id === "G1")?.failing).toEqual(["holds one (7:G1)"]);
    });

    it("reports a tag the record does not carry as a low finding that names the tag and counts for nothing (1087:G34)", () => {
        const c = check();
        const stale = c.findings.filter((f) => f.summary.includes("7:G9"));
        expect(stale).toHaveLength(1);
        expect(stale[0].severity).toBe("low");
        expect(c.check.guarantees.some((g) => g.passed.includes("stale (7:G9)"))).toBe(false);
    });

    it("never counts another epic's tag (1087:G2)", () => {
        expect(check().check.guarantees.find((g) => g.id === "G3")?.passed).toEqual([]);
    });

    it("reports a named test present at the base and missing at the head as a low finding citing its guarantee (1087:G18)", () => {
        const c = check({ baseTags: [tag("7:G4", "src/old.spec.ts")] });
        const gone = c.findings.find((f) => f.about.includes("G4"));
        expect(gone?.severity).toBe("low");
        expect(gone?.summary).toMatch(/7:G4/);
        expect(gone?.files).toEqual(["src/old.spec.ts"]);
    });

    it("skips the reviewer when the suite failed at the head (1087:G20)", () => {
        expect(check({ result: result({ exitStatus: 1 }) }).reviewer).toBe("skip");
        expect(check().reviewer).toBe("run");
    });

    it("skips the reviewer and names nexus test-run when no result exists for the head (1087:G26)", () => {
        const c = check({ result: null });
        expect(c.reviewer).toBe("skip");
        expect(c.check.result).toBe("none");
        expect(c.check.note).toMatch(/nexus test-run/);
        expect(c.check.note).toMatch(/full run, not --resolve/);
    });

    it("gives the reviewer the changed files, so every change to how the suite runs is in front of it (1087:G22)", () => {
        expect(check().changedFiles).toContain("vitest.config.ts");
    });

    it("reads test files only, so a tag in a changelog or a doc is never a test", () => {
        expect(isTestFile("src/a.spec.ts")).toBe(true);
        expect(isTestFile("tests/test_a.py")).toBe(true);
        expect(isTestFile("CHANGELOG.md")).toBe(false);
    });
});

describe("the check a verdict records carries no fit (epic #1272, D5, D10; 1272:G13, 1272:G27)", () => {
    it("sets every guarantee's fit explicitly to null, so an earlier release still reads the block (1272:G27)", () => {
        const c = check();
        const withFit = { ...c.check, guarantees: c.check.guarantees.map((g) => ({ ...g, fit: { fits: true, reason: "old" } })) };
        const recorded = applyFit(withFit);
        expect(recorded.guarantees.every((g) => g.fit === null)).toBe(true);
        expect(recorded.guarantees.every((g) => Object.prototype.hasOwnProperty.call(g, "fit"))).toBe(true);
    });

    it("records the reviewer state for the weakening review: ran, or reused when it is carried (1272:G27)", () => {
        expect(applyFit(check().check, "run").reviewer).toBe("ran");
        expect(applyFit(check().check, "carry").reviewer).toBe("reused");
        expect(["ran", "skipped", "reused"]).toContain(applyFit(check({ result: result({ exitStatus: 1 }) }).check).reviewer);
    });

    it("keeps each guarantee's named tests as recorded (1272:G13)", () => {
        const c = check();
        expect(applyFit(c.check).guarantees.map((g) => [g.id, g.passed, g.failing])).toEqual(c.check.guarantees.map((g) => [g.id, g.passed, g.failing]));
    });
});

describe("an answer-recording run on a moved head (1087:G35)", () => {
    it("re-judges only the guarantees whose named test files changed, and all of them when the suite configuration changed", () => {
        const now = check().check;
        const prev = applyFit(now);
        expect(rejudgeSince(prev, now, ["src/other.ts"])).toEqual([]);
        expect(rejudgeSince(prev, now, ["src/a.spec.ts"])).toEqual(["G1", "G2"]);
        expect(rejudgeSince(prev, now, ["package.json"])).toEqual(["G1", "G2", "G3", "G4"]);
    });

    it("re-judges a guarantee whose earlier named test file changed, though the new check no longer names it (1087:G35)", () => {
        const now = check({ headTags: [tag("7:G1", "src/c.spec.ts")], result: result({ tests: [{ name: "holds one too (7:G1)", file: "src/c.spec.ts", outcome: "passed" }] }) }).check;
        const prev = applyFit(check().check);
        expect(rejudgeSince(prev, now, ["src/a.spec.ts"])).toEqual(["G1", "G2"]);
    });

    it("re-judges a guarantee whose passing tests differ from the earlier check's, and one with a passing test the earlier check did not cover (1087:G35)", () => {
        const now = check().check;
        const prev = applyFit(now);
        expect(rejudgeSince(null, now, ["src/other.ts"])).toEqual(["G1"]);
        const renamed = { ...prev, guarantees: prev.guarantees.map((g) => (g.id === "G1" ? { ...g, passed: ["an older name (7:G1)"] } : g)) };
        expect(rejudgeSince(renamed, now, ["src/other.ts"])).toEqual(["G1"]);
        expect(rejudgeSince(prev, now, ["src/other.ts"])).toEqual([]);
    });
});

describe("the check a verdict records (1087:G21, 1087:G35)", () => {
    it("refuses a check made for another head than the analyzed one (1087:G21)", () => {
        const mech = parseMechanicalCheck(JSON.stringify(check()));
        expect(mech).not.toBeNull();
        if (mech === null) return;
        expect(verdictTestCheck(mech, HEAD).ok).toBe(true);
        const stale = verdictTestCheck(mech, "z".repeat(40));
        expect(stale.ok).toBe(false);
    });

    it("never refuses for a guarantee with a passing named test and no fit (1272:G13)", () => {
        const mech = parseMechanicalCheck(JSON.stringify(check()));
        expect(mech).not.toBeNull();
        if (mech === null) return;
        const r = verdictTestCheck(mech, HEAD);
        expect(r.ok).toBe(true);
        expect(r.ok && r.value.testCheck.guarantees.find((g) => g.id === "G1")?.passed.length).toBeGreaterThan(0);
        expect(r.ok && r.value.testCheck.guarantees.every((g) => g.fit === null)).toBe(true);
    });

    it("accepts a check made without a result, and keeps its note and findings (1087:G18, 1087:G34)", () => {
        const mech = parseMechanicalCheck(JSON.stringify(check({ result: null, baseTags: [tag("7:G1", "src/gone.spec.ts")], headTags: [] })));
        expect(mech).not.toBeNull();
        if (mech === null) return;
        const r = verdictTestCheck(mech, HEAD);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.testCheck.note).toMatch(/nexus test-run/);
        expect(r.value.testCheck.note).toMatch(/no named test result is shown/i);
        expect(r.value.testCheck.note).not.toMatch(/judged/);
        expect(r.value.findings).toHaveLength(1);
        expect(r.value.testCheck.guarantees.every((g) => g.fit === null && g.passed.length === 0)).toBe(true);
    });

    it("marks every guarantee without evidence and names nexus test-run when a moved head has no result (1087:G35)", () => {
        const c = noResultCheck(HEAD, ["G1", "G2"]);
        expect(c.result).toBe("none");
        expect(c.note).toMatch(/nexus test-run/);
        expect(c.guarantees.every((g) => g.passed.length === 0)).toBe(true);
    });
});

describe("a failing named test is one departure from its guarantee (1087:G25, 1272:G23)", () => {
    const failing = (): ReturnType<typeof check>["check"] => check({ result: result({ exitStatus: 1, tests: [{ name: "holds one (7:G1)", file: "src/a.spec.ts", outcome: "failed" }] }) }).check;

    it("adds one critical departure citing the failing test when the code reading found none", () => {
        const d = withFailingDepartures([], failing());
        expect(d).toHaveLength(1);
        expect(d[0]).toMatchObject({ departsFrom: "G1", breaksGuarantee: true });
        expect(d[0].summary).toContain("holds one (7:G1)");
    });

    it("cites the failing test on the departure the code reading already found, instead of adding a second", () => {
        const d = withFailingDepartures([{ departsFrom: "G1", summary: "the code skips the check", breaksGuarantee: true, files: ["a.ts"], stub: null, supersedes: null }], failing());
        expect(d).toHaveLength(1);
        expect(d[0].summary).toMatch(/the code skips the check .*holds one \(7:G1\)/);
    });

    it("treats a departure written as 'G1 — text' as the one departure from G1 (1087:G25)", () => {
        const d = withFailingDepartures([{ departsFrom: "G1 — skips the check", summary: "the code skips the check", breaksGuarantee: true, files: ["a.ts"], stub: null, supersedes: null }], failing());
        expect(d).toHaveLength(1);
        expect(d[0].summary).toContain("holds one (7:G1)");
    });

    it("does not read a departure from G10 as a departure from G1 (1087:G25)", () => {
        const d = withFailingDepartures([{ departsFrom: "G10", summary: "other", breaksGuarantee: true, files: [], stub: null, supersedes: null }], failing());
        expect(d.map((x) => x.departsFrom)).toEqual(["G10", "G1"]);
    });

    it("on an answer run, cites the failing test on the open departure from the guarantee, once (1087:G25)", () => {
        const j = {
            items: [{ id: "DV1", kind: "departure", found: true, severity: "high", departsFrom: "G1", summary: "the code skips the check", files: [], stub: null, supersedes: null, answer: { kind: "accepted" }, fix: "x" }],
            findings: [],
            deferred: [],
            testCheck: failing(),
        } as unknown as Parameters<typeof addFailingDepartures>[0];
        addFailingDepartures(j);
        addFailingDepartures(j);
        expect(j.items).toHaveLength(1);
        expect(j.items[0].severity).toBe("critical");
        expect(j.items[0].answer).not.toBeNull();
        expect(j.items[0].summary.split("holds one (7:G1)")).toHaveLength(2);
    });

    it("on an answer run, keeps one failing-test note, the current one, when the failing set changes (1087:G25)", () => {
        const row = (failing: string[]) => ({ id: "G1", passed: [], failing, rejected: [], fit: null, files: [] });
        const j = { items: [], findings: [], deferred: [], testCheck: { ...failing(), guarantees: [row(["first (7:G1)"])] } } as Parameters<typeof addFailingDepartures>[0];
        addFailingDepartures(j);
        j.testCheck = { ...failing(), guarantees: [row(["second (7:G1)", "third (7:G1)"])] };
        addFailingDepartures(j);
        addFailingDepartures(j);
        expect(j.items).toHaveLength(1);
        expect(j.items[0].summary).toContain("second (7:G1); third (7:G1)");
        expect(j.items[0].summary).not.toContain("first (7:G1)");
        expect(j.items[0].summary.match(/failed at c{12}/g)).toHaveLength(1);
    });

    describe("once the named test passes on a moved head", () => {
        const passing = (): ReturnType<typeof check>["check"] => check({ result: result({ tests: [{ name: "holds one (7:G1)", file: "src/a.spec.ts", outcome: "passed" }] }) }).check;
        const answered = { kind: "accepted" };

        it("marks the departure the check itself made not found, keeping its ID and answer (1087:G25)", () => {
            const j = { items: [], findings: [], deferred: [], testCheck: failing() } as Parameters<typeof addFailingDepartures>[0];
            addFailingDepartures(j);
            j.items[0].answer = answered as never;
            j.testCheck = passing();
            addFailingDepartures(j);
            addFailingDepartures(j);
            expect(j.items).toHaveLength(1);
            expect(j.items[0]).toMatchObject({ id: "DV1", found: false, answer: answered });
        });

        it("removes the failing note from a departure the code reading found, and keeps it open (1087:G25)", () => {
            const j = {
                items: [{ id: "DV1", kind: "departure", found: true, severity: "high", departsFrom: "G1", summary: "the code skips the check", files: [], stub: null, supersedes: null, answer: null, fix: "x" }],
                findings: [],
                deferred: [],
                testCheck: failing(),
            } as unknown as Parameters<typeof addFailingDepartures>[0];
            addFailingDepartures(j);
            expect(j.items[0].summary).toContain(`failed at ${HEAD.slice(0, 12)}`);
            j.testCheck = passing();
            addFailingDepartures(j);
            addFailingDepartures(j);
            expect(j.items[0]).toMatchObject({ found: true, summary: "the code skips the check" });
        });

        it("restores the severity the code reading gave when the failing note is removed, through a written and read block (1087:G25)", () => {
            const j = {
                items: [{ id: "DV1", kind: "departure", found: true, severity: "high", departsFrom: "G1", summary: "the code skips the check", files: [], stub: null, supersedes: null, answer: null, fix: "x" }],
                findings: [],
                deferred: [],
                testCheck: failing(),
            } as unknown as Parameters<typeof addFailingDepartures>[0];
            addFailingDepartures(j);
            expect(j.items[0].severity).toBe("critical");
            // The verdict is written, then read by the next run on a moved head.
            const read = parseJudgmentsBlock(renderJudgmentsBlock(j));
            const next = (read.ok ? read.judgments : null) as NonNullable<typeof j>;
            next.testCheck = passing();
            addFailingDepartures(next);
            expect(next.items[0]).toMatchObject({ found: true, severity: "high", summary: "the code skips the check" });
        });

        it("restores the severity of a departure the full run merged the note into (1087:G25)", () => {
            const drafts = withFailingDepartures([{ departsFrom: "G1", summary: "the code skips the check", breaksGuarantee: false, files: [], stub: null, supersedes: null }], failing());
            const items = assignItemIds(null, drafts).items;
            expect(items[0].severity).toBe("critical");
            const j = { items, findings: [], deferred: [], testCheck: passing() } as Parameters<typeof addFailingDepartures>[0];
            addFailingDepartures(j);
            expect(j.items[0]).toMatchObject({ severity: "high", summary: "the code skips the check" });
        });

        it("leaves departures as they are when the head has no test result (1087:G25)", () => {
            const j = { items: [], findings: [], deferred: [], testCheck: failing() } as Parameters<typeof addFailingDepartures>[0];
            addFailingDepartures(j);
            j.testCheck = noResultCheck(HEAD, ["G1"]);
            addFailingDepartures(j);
            expect(j.items[0].found).toBe(true);
        });
    });

    describe("an acceptance given before the failing test result (1087:G25)", () => {
        const RESULT_AT = "2026-11-02T00:00:00Z";
        const line = (url: string, at: string): PrAnswer => ({ id: "DV1", verb: "accepted", reason: "fine", author: "lead", url, at, trusted: true }) as PrAnswer;
        const before = line("https://x/c/1", "2026-11-01T00:00:00Z");
        const after = line("https://x/c/2", "2026-11-03T00:00:00Z");
        const failingAt = (): TestCheck => ({ ...failing(), failingSince: { G1: RESULT_AT } });
        const draft = { departsFrom: "G1", summary: "the code skips the check", breaksGuarantee: false, files: [], stub: null, supersedes: null };
        /** The common order: DV1 was open in the last verdict, the lead accepted it, then the failing result appeared. */
        const full = (check: TestCheck): Judgments => {
            const earlier = assignItemIds(null, [draft]);
            const j = assignItemIds(earlier, withFailingDepartures([draft], check));
            j.testCheck = check;
            return j;
        };

        it("blocks on a full run, and names the set-aside acceptance", () => {
            const r = applyAnswers(full(failingAt()), [before]);
            expect(r.judgments.items[0]).toMatchObject({ severity: "critical", answer: null });
            expect(r.judgments.items[0].supersededAnswer).toMatchObject({ link: "https://x/c/1" });
            expect(r.unapplied).toEqual([{ id: "DV1", verb: "accepted", author: "lead", url: "https://x/c/1", why: "set-aside" }]);
        });

        it("applies an acceptance posted after the result, and still names the earlier one", () => {
            const r = applyAnswers(full(failingAt()), [before, after]);
            expect(r.judgments.items[0].answer).toMatchObject({ link: "https://x/c/2" });
            expect(r.unapplied.map((u) => [u.url, u.why])).toEqual([["https://x/c/1", "set-aside"]]);
        });

        it("sets a carried acceptance aside on an answer run, through a written and read block, again and again", () => {
            const j = { items: [{ id: "DV1", kind: "departure", found: true, severity: "high", departsFrom: "G1", summary: "the code skips the check", files: [], stub: null, supersedes: null, answer: { verb: "accepted", author: "lead", link: "https://x/c/1", reason: "fine" }, fix: "x" }], findings: [], deferred: [], testCheck: failingAt() } as unknown as Judgments;
            addFailingDepartures(j);
            const once = applyAnswers(j, [before]).judgments;
            expect(once.items[0].answer).toBeNull();
            const read = parseJudgmentsBlock(renderJudgmentsBlock(once));
            const next = (read.ok ? read.judgments : null) as Judgments;
            addFailingDepartures(next);
            expect(next.testCheck?.failingSince).toEqual({ G1: RESULT_AT });
            expect(applyAnswers(next, [before]).judgments.items[0].answer).toBeNull();
            expect(applyAnswers(next, [before, after]).judgments.items[0].answer).toMatchObject({ link: "https://x/c/2" });
        });

        it("applies the earlier acceptance again once the test passes", () => {
            const j = applyAnswers(full(failingAt()), [before]).judgments;
            j.testCheck = check().check;
            addFailingDepartures(j);
            const r = applyAnswers(j, [before]);
            expect(r.judgments.items[0]).toMatchObject({ severity: "high", answer: { link: "https://x/c/1" } });
            expect(r.judgments.items[0].supersededAnswer).toBeUndefined();
            expect(r.unapplied).toEqual([]);
        });

        it("sets nothing aside when the check records no result time", () => {
            const r = applyAnswers(full(failing()), [before]);
            expect(r.judgments.items[0].answer).toMatchObject({ link: "https://x/c/1" });
            expect(r.unapplied).toEqual([]);
        });

        const comment = (tests: Array<[string, "failed" | "passed"]>, at: string) => ({
            body: renderTestRunResult({ ...result(), exitStatus: 1, tests: tests.map(([name, outcome]) => ({ name, file: "src/a.spec.ts", outcome })) }),
            createdAt: at,
            authorAssociation: "OWNER",
            url: `u${at}`,
        });

        it("takes each guarantee's earliest failing result at the head, so a re-run does not move it", () => {
            const since = failingSinceByGuarantee(
                [comment([["a (7:G1)", "failed"], ["b (7:G2)", "passed"]], "2026-11-02T00:00:00Z"), comment([["a (7:G1)", "failed"], ["b (7:G2)", "failed"]], "2026-11-05T00:00:00Z")],
                HEAD,
                7,
            );
            expect(since).toEqual({ G1: "2026-11-02T00:00:00Z", G2: "2026-11-05T00:00:00Z" });
        });

        it("applies an acceptance posted between two failing results at the same head, and sets one before the first aside", () => {
            const check: TestCheck = { ...failing(), failingSince: { G1: RESULT_AT } };
            const between = line("https://x/c/3", "2026-11-03T12:00:00Z");
            expect(applyAnswers(full(check), [between]).judgments.items[0].answer).toMatchObject({ link: "https://x/c/3" });
            expect(applyAnswers(full(check), [before]).judgments.items[0].answer).toBeNull();
        });

        it("uses a different guarantee's own earliest time", () => {
            const check: TestCheck = { ...failing(), failingSince: { G1: "2026-11-09T00:00:00Z", G2: "2026-11-01T00:00:00Z" } };
            expect(applyAnswers(full(check), [after]).unapplied.map((u) => u.why)).toEqual(["set-aside"]);
            const g2: TestCheck = { ...failing(), failingSince: { G2: "2026-11-09T00:00:00Z" } };
            expect(applyAnswers(full(g2), [before]).judgments.items[0].answer).not.toBeNull();
        });

        it("reads only the notes the toolkit writes, so a code reading's 'named test failed at startup: ' is no failing note", () => {
            expect(FAILING_NOTE.test("named test failed at startup: x")).toBe(false);
            expect(FAILING_NOTE.test("named test failed at the analyzed head: x")).toBe(true);
            expect(FAILING_NOTE.test(`named tests failed at ${"a1b2c3d4e5f6"}: x`)).toBe(true);
            const r = applyAnswers({ ...full({ ...failing(), failingSince: { G1: RESULT_AT } }), items: [{ ...full(failing()).items[0], summary: "named test failed at startup: x", answer: null }] }, [before]);
            expect(r.judgments.items[0].answer).not.toBeNull();
        });

        it("names the head the test failed at in the note", () => {
            expect(withFailingDepartures([], failing())[0].summary).toContain(`failed at ${HEAD.slice(0, 12)}`);
        });
    });

    it("on an answer run, adds the departure with the next unused ID, and never twice", () => {
        const j = { items: [], findings: [], deferred: [], testCheck: failing() } as Parameters<typeof addFailingDepartures>[0];
        addFailingDepartures(j);
        addFailingDepartures(j);
        expect(j.items.map((d) => [d.id, d.severity, d.departsFrom])).toEqual([["DV1", "critical", "G1"]]);
    });
});

describe("source tags need clean edges in the file text (1087:G2)", () => {
    function repo(text: string): { cwd: string; sha: string } {
        const cwd = mkdtempSync(join(tmpdir(), "tc-src-"));
        const git = (...a: string[]) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
        git("init", "-q");
        mkdirSync(join(cwd, "src"));
        writeFileSync(join(cwd, "src/a.spec.ts"), text);
        git("add", ".");
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
        return { cwd, sha: git("rev-parse", "HEAD") };
    }

    it("ignores a tag with a letter before it or a letter after it", () => {
        const { cwd, sha } = repo('it("a (a1087:G3)"); it("b (1087:G3x)");\n');
        expect(sourceTags(defaultRunner, cwd, sha)).toEqual([]);
    });

    it("counts a real tag, even when the line holds colons and several tags", () => {
        const { cwd, sha } = repo('it("a: b (1087:G3) and (a1087:G4) and (1087:G5)");\n');
        expect(sourceTags(defaultRunner, cwd, sha).map((t) => [t.file, t.tag])).toEqual([["src/a.spec.ts", "1087:G3"], ["src/a.spec.ts", "1087:G5"]]);
    });
});

describe("a guarantee with no named test raises no finding, marked as UI, I/O or timing or not (1272:G11)", () => {
    const MARKED = "## Guarantees\n\n### A\n\n- G1. One. No named test: UI. Serves: none. (D1)\n- G2. Two. Serves: none. (D1)\n";

    it("gives the same check for a marked and an unmarked guarantee with no tag anywhere (1272:G11)", () => {
        const run = (record: string) =>
            mechanicalTestCheck({ epic: 7, head: HEAD, guarantees: recordGuaranteeIds(record), result: result({ tests: [] }), headTags: [], baseTags: [], changedFiles: [] });
        const marked = run(MARKED);
        expect(marked.findings).toEqual([]);
        expect(run(MARKED.replace("No named test: UI. ", "")).findings).toEqual([]);
    });
});

describe("a tag found only in a comment is named on its guarantee's row (1272:G21, 1272:G22)", () => {
    function repo(files: Record<string, string>): { cwd: string; sha: string } {
        const cwd = mkdtempSync(join(tmpdir(), "tc-cmt-"));
        const git = (...a: string[]) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
        git("init", "-q");
        for (const [name, text] of Object.entries(files)) {
            mkdirSync(join(cwd, name.split("/").slice(0, -1).join("/") || "."), { recursive: true });
            writeFileSync(join(cwd, name), text);
        }
        git("add", ".");
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
        return { cwd, sha: git("rev-parse", "HEAD") };
    }
    const GO = ["package a", "", "// 7:G1 holds the first guarantee", "func TestFirst(t *testing.T) {", "\tt.Log(1)", "}", ""].join("\n");
    const run = (headTags: SourceTag[], res: TestRunResult | null) =>
        mechanicalTestCheck({ epic: 7, head: HEAD, guarantees: recordGuaranteeIds(RECORD), result: res, headTags, baseTags: [], changedFiles: [] });

    it("names the file, line and test function of a Go test whose tag sits only in a comment, with no test-run result at all (1272:G21)", () => {
        const { cwd, sha } = repo({ "a_test.go": GO });
        const row = run(sourceTags(defaultRunner, cwd, sha), null).check.guarantees.find((g) => g.id === "G1");
        expect(row?.rejected).toHaveLength(1);
        expect(row?.rejected[0].name).toMatch(/a_test\.go/);
        expect(row?.rejected[0].name).toMatch(/3/);
        expect(row?.rejected[0].name).toMatch(/TestFirst/);
        expect(row?.rejected[0].reason).toMatch(/comment/);
        expect(row?.rejected[0].reason).toMatch(/not counted/);
        expect(row?.passed).toEqual([]);
    });

    it("names it the same way when a report exists and lists no test carrying the tag (1272:G21)", () => {
        const { cwd, sha } = repo({ "a_test.go": GO });
        const res = result({ tests: [{ name: "TestFirst", file: "a_test.go", outcome: "passed" }] });
        const row = run(sourceTags(defaultRunner, cwd, sha), res).check.guarantees.find((g) => g.id === "G1");
        expect(row?.rejected).toHaveLength(1);
        expect(row?.rejected[0].reason).toMatch(/comment/);
    });

    it("raises no finding for it, and counts nothing for the guarantee (1272:G21)", () => {
        const { cwd, sha } = repo({ "a_test.go": GO });
        const mech = run(sourceTags(defaultRunner, cwd, sha), null);
        expect(mech.findings).toEqual([]);
    });

    it("does not call a tag comment-only when a line of the same file also carries it outside a comment (1272:G22)", () => {
        const { cwd, sha } = repo({ "src/a.spec.ts": '// 7:G1 note\nit("holds (7:G1)", () => {});\n' });
        const res = result({ tests: [{ name: "holds (7:G1)", file: "src/a.spec.ts", outcome: "passed" }] });
        const row = run(sourceTags(defaultRunner, cwd, sha), res).check.guarantees.find((g) => g.id === "G1");
        expect(row?.passed).toEqual(["holds (7:G1)"]);
        expect(row?.rejected).toEqual([]);
    });

    it("counts a Go subtest whose name carries the tag, from the report, as today (1272:G20)", () => {
        const { cwd, sha } = repo({ "a_test.go": 'package a\n\nfunc TestFirst(t *testing.T) {\n\tt.Run("holds (7:G1)", func(t *testing.T) {})\n}\n' });
        const res = result({ tests: [{ name: "TestFirst/holds_(7:G1)", file: "a_test.go", outcome: "passed" }] });
        const row = run(sourceTags(defaultRunner, cwd, sha), res).check.guarantees.find((g) => g.id === "G1");
        expect(row?.passed).toEqual(["TestFirst/holds_(7:G1)"]);
        expect(row?.rejected).toEqual([]);
    });

    it("keeps a test in another language counting exactly as before (1272:G22)", () => {
        const mech = check();
        const g1 = mech.check.guarantees.find((g) => g.id === "G1");
        expect(g1?.passed).toEqual(["holds one (7:G1)"]);
        expect(g1?.rejected).toEqual([]);
    });

    it("keeps tag matching strict: a tag touched by a letter or digit never counts (1272:G22)", () => {
        const { cwd, sha } = repo({ "src/a.spec.ts": "// x7:G1 and 7:G1x\n" });
        expect(sourceTags(defaultRunner, cwd, sha)).toEqual([]);
    });
});

describe("a test-run result with no report gets the check's own note (epic #1272, D5; 1272:G18)", () => {
    it("says no named test result is shown and names nexus test-run, never copying the test-run comment's reason (1272:G18)", () => {
        const stale = "The test command wrote no report, so every guarantee is marked judged.";
        const c = check({ result: result({ report: false, reason: stale, tests: [] }) });
        expect(c.check.note).not.toContain(stale);
        expect(c.check.note).not.toMatch(/judged/i);
        expect(c.check.note).toMatch(/no named test result is shown/i);
        expect(c.check.note).toContain("nexus test-run");
        expect(c.check.guarantees.every((g) => g.passed.length === 0 && g.failing.length === 0)).toBe(true);
    });

    it("property: whatever reason text and exit status the result carries, the note is the same fixed note naming nexus test-run (1272:G18)", () => {
        let s = 1272;
        const r = (): number => {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 2 ** 32;
        };
        const words = ["every", "guarantee", "is", "marked", "judged", "tested", "no", "report", "nexus", "x"];
        const notes = new Set<string | undefined>();
        for (let i = 0; i < 200; i++) {
            const reason = r() < 0.2 ? null : `reason-${i}: ${Array.from({ length: 1 + Math.floor(r() * 8) }, () => words[Math.floor(r() * words.length)]).join(" ")}`;
            const c = check({ result: result({ report: false, reason, tests: [], exitStatus: r() < 0.5 ? 0 : 1 }) });
            expect(c.check.note).toContain("nexus test-run");
            if (reason !== null) expect(c.check.note).not.toContain(reason);
            notes.add(c.check.note);
        }
        expect(notes.size).toBe(1);
    });
});
