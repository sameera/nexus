/**
 * The weakening review (epic #1272, story #1273): Nexus ranks every reported weakening high, so the
 * implement command's fix round acts on it.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assignItemIds, applyAnswers, parseItemDraft } from "@nexus/epic-verdicts/verdict-items";
import { type Judgments, type Weakening, openItems, parseJudgmentsBlock, renderJudgmentsBlock } from "@nexus/pr-acceptance/judgments-block";
import { type PrAnswer } from "@nexus/pr-acceptance/waiver";
import { defaultRunner, type Runner } from "@nexus/workspace/run";
import { describe, expect, it } from "vitest";
import { workList } from "./implement.js";
import { earlierWeakeningReviewed, mechanicalTestCheck, recordGuaranteeIds, runMechanicalCheck, weakeningFindings, withoutShadowedMissingTag, type CheckFinding } from "./test-check.js";

const RECORD = "## Guarantees\n\n- G1. One.\n- G2. Two.\n";

/** A deterministic spread of weakening lists, standing in for generated inputs. */
function lists(): Weakening[] {
    const out: Weakening[] = [];
    for (let n = 0; n < 12; n++) {
        out.push({
            tests: Array.from({ length: n % 4 }, (_, i) => ({ file: `src/f${n}-${i}.spec.ts`, name: `suite ${n} case ${i} (7:G${(i % 3) + 1})`, lost: `assertion ${i}`, reason: `reason ${n}` })),
            suite: Array.from({ length: n % 3 }, (_, i) => ({ file: `cfg${n}-${i}.config.ts`, reason: `pins the clock ${n}` })),
        });
    }
    return out;
}

const answer = (id: string, verb: PrAnswer["verb"]): PrAnswer => ({ id, verb, reason: "the epic changes this on purpose", author: "lead", url: "https://example.test/c/1", at: "2026-12-20T00:00:00Z", trusted: true });

describe("a weakened test is a high finding (1272:G1, 1272:G2)", () => {
    it("ranks every weakened test high, naming the test and its file, whatever the model wrote (1272:G1)", () => {
        for (const w of lists()) {
            const found = weakeningFindings(w).filter((f) => f.about.startsWith("weakened test"));
            expect(found).toHaveLength(w.tests.length);
            w.tests.forEach((t, i) => {
                expect(found[i].severity).toBe("high");
                expect(found[i].summary).toContain(t.name);
                expect(found[i].summary).toContain(t.file);
                expect(found[i].files).toEqual([t.file]);
            });
        }
    });

    it("ranks every change that weakens how the suite runs high, naming the changed file (1272:G2)", () => {
        for (const w of lists()) {
            const found = weakeningFindings(w).filter((f) => !f.about.startsWith("weakened test"));
            expect(found).toHaveLength(w.suite.length);
            w.suite.forEach((s, i) => {
                expect(found[i].severity).toBe("high");
                expect(found[i].summary).toContain(s.file);
                expect(found[i].files).toEqual([s.file]);
            });
        }
    });

    it("reads the lists a draft carries and rejects a malformed one", () => {
        const ok = parseItemDraft(JSON.stringify({ departures: [], weakening: { tests: [{ file: "a.spec.ts", name: "x", lost: "an assertion", reason: "r" }], suite: [] } }));
        expect(ok.ok && ok.weakening?.tests).toHaveLength(1);
        expect(parseItemDraft(JSON.stringify({ departures: [], weakening: { tests: [{ file: "a.spec.ts" }], suite: [] } })).ok).toBe(false);
    });

    it("survives the verdict block, even with both lists empty (1272:G6)", () => {
        for (const w of [{ tests: [], suite: [] }, ...lists()]) {
            const parsed = parseJudgmentsBlock(renderJudgmentsBlock({ items: [], findings: [], deferred: [], weakening: w }));
            expect(parsed.ok && parsed.judgments?.weakening).toEqual(w);
        }
    });
});

describe("a weakening blocks the run until it is fixed or answered (1272:G3, 1272:G4)", () => {
    const judged = (): Judgments => assignItemIds(null, [], weakeningFindings({ tests: [{ file: "a.spec.ts", name: "keeps it (7:G1)", lost: "an assertion", reason: "r" }], suite: [{ file: "vitest.config.ts", reason: "pins the clock" }] }));

    it("puts each open weakening finding on the fix round's work list (1272:G3)", () => {
        const list = workList(judged());
        expect(list.map((i) => i.id).sort()).toEqual(["F1", "F2"]);
    });

    it("stops blocking once an engineer answers it with a reason (1272:G4)", () => {
        const answered = applyAnswers(judged(), [answer("F1", "waived"), answer("F2", "waived")]);
        expect(workList(answered.judgments)).toEqual([]);
        expect(openItems(answered.judgments)).toEqual([]);
    });
});

describe("a missing tag stays low (1272:G5)", () => {
    const gone: CheckFinding = { about: "G1", severity: "low", summary: "a named test tagged 7:G1 at the base is missing at the head.", files: ["src/a.spec.ts"], tag: "7:G1" };

    it("keeps the low missing-tag finding when no weakened test names that tag in the same file", () => {
        const w: Weakening = { tests: [{ file: "src/b.spec.ts", name: "other (7:G1)", lost: "x", reason: "r" }, { file: "src/a.spec.ts", name: "other (7:G2)", lost: "x", reason: "r" }], suite: [] };
        expect(withoutShadowedMissingTag([gone], w)).toEqual([gone]);
        expect(withoutShadowedMissingTag([gone], undefined)).toEqual([gone]);
    });

    it("drops it when a weakened test carrying that tag in the same file is reported, leaving one high finding", () => {
        const w: Weakening = { tests: [{ file: "src/a.spec.ts", name: "holds one (7:G1)", lost: "x", reason: "r" }], suite: [] };
        expect(withoutShadowedMissingTag([gone], w)).toEqual([]);
        expect(weakeningFindings(w)).toHaveLength(1);
    });

    it("leaves a tag the record does not carry low", () => {
        const c = mechanicalTestCheck({
            epic: 7,
            head: "h".repeat(40),
            guarantees: recordGuaranteeIds(RECORD),
            result: null,
            headTags: [{ tag: "7:G9", file: "src/a.spec.ts" }],
            baseTags: [],
            changedFiles: ["src/a.spec.ts"],
        });
        expect(c.findings).toHaveLength(1);
        expect(c.findings[0].severity).toBe("low");
    });
});

describe("the weakening review runs when the pull request's own changes differ (1272:G6)", () => {
    function git(cwd: string, ...args: string[]): string {
        return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
    }
    const run: Runner = (cmd, args, opts) => (cmd === "gh" ? { status: 0, stdout: "", stderr: "" } : defaultRunner(cmd, args, opts));

    function repo(): { cwd: string; first: string; merged: string; changed: string } {
        const cwd = mkdtempSync(join(tmpdir(), "weakening-"));
        git(cwd, "init", "-q", "-b", "main");
        writeFileSync(join(cwd, "a.spec.ts"), "it('x', () => { expect(1).toBe(1); });\n");
        writeFileSync(join(cwd, "trunk.txt"), "1\n");
        git(cwd, "add", ".");
        git(cwd, "commit", "-q", "-m", "base");
        git(cwd, "checkout", "-q", "-b", "pr");
        writeFileSync(join(cwd, "feature.ts"), "export const a = 1;\n");
        git(cwd, "add", ".");
        git(cwd, "commit", "-q", "-m", "feature");
        const first = git(cwd, "rev-parse", "HEAD");
        git(cwd, "checkout", "-q", "main");
        writeFileSync(join(cwd, "trunk.txt"), "2\n");
        git(cwd, "commit", "-q", "-am", "trunk moves");
        git(cwd, "checkout", "-q", "pr");
        git(cwd, "merge", "-q", "--no-edit", "main");
        const merged = git(cwd, "rev-parse", "HEAD");
        writeFileSync(join(cwd, "a.spec.ts"), "it('x', () => {});\n");
        git(cwd, "commit", "-q", "-am", "weaken");
        return { cwd, first, merged, changed: git(cwd, "rev-parse", "HEAD") };
    }

    const check = (cwd: string, head: string, since?: string, earlierWeakening?: boolean) =>
        runMechanicalCheck(run, { cwd, pr: 7, epic: 7, recordBody: RECORD, base: "main", head, ...(since === undefined ? {} : { since, earlier: null, earlierWeakening }) });

    it("runs on every full analyze, with no test-run result for the head", () => {
        const r = repo();
        const out = check(r.cwd, r.changed);
        expect(out.ok && out.value.check.result).toBe("none");
        expect(out.ok && out.value.weakeningReview).toBe("run");
    });

    it("does not run again for a trunk merge alone, and carries the earlier lists", () => {
        const r = repo();
        const out = check(r.cwd, r.merged, r.first, true);
        expect(out.ok && out.value.weakeningReview).toBe("carry");
    });

    it("runs again when the pull request's own changed files differ, giving the reviewer exactly those files", () => {
        const r = repo();
        const out = check(r.cwd, r.changed, r.first, true);
        expect(out.ok && out.value.weakeningReview).toBe("run");
        expect(out.ok && out.value.weakeningFiles).toContain("a.spec.ts");
        expect(out.ok && out.value.weakeningFiles).not.toContain("trunk.txt");
    });

    it("runs again when the earlier verdict predates the review, even for a trunk merge alone", () => {
        const r = repo();
        const out = check(r.cwd, r.merged, r.first, false);
        expect(out.ok && out.value.weakeningReview).toBe("run");
    });
});

describe("the reviewer's instructions (1272:G6, 1272:G7)", () => {
    const text = (): string => execFileSync("cat", [join(__dirname, "../../../components/commands/nxs.analyze.md")], { encoding: "utf8" });

    it("tells analyze to run the weakening review over every changed test, whether or not tagged, with the record's guarantees and decisions (1272:G6)", () => {
        const t = text();
        expect(t).toMatch(/weakening review/i);
        expect(t).toMatch(/whether or not the test carries a guarantee tag/i);
    });

    it("tells the reviewer not to report a test change a decision in the record calls for (1272:G7)", () => {
        expect(text()).toMatch(/calls? for/i);
    });
});

describe("a weakening finding keeps its ID across reruns (1272:G28)", () => {
    const w: Weakening = { tests: [{ file: "src/a.spec.ts", name: "holds one (7:G1)", lost: "an assertion", reason: "r" }], suite: [{ file: "vitest.config.ts", reason: "pins the clock" }] };

    it("matches by kind, file and the test's full name, whatever words the model used", () => {
        for (let round = 0; round < 5; round++) {
            const first = assignItemIds(null, [], weakeningFindings(w));
            const answered: Judgments = { ...first, findings: first.findings.map((f) => ({ ...f, answer: { verb: "waived", author: "lead", url: "u", at: "t", reason: "on purpose" } as never })) };
            const reworded: Weakening = { tests: w.tests.map((t) => ({ ...t, lost: `lost ${round}`, reason: `reworded ${round}` })), suite: w.suite.map((s) => ({ ...s, reason: `reworded ${round}` })) };
            const again = assignItemIds(answered, [], weakeningFindings(reworded));
            expect(again.findings.map((f) => f.id)).toEqual(first.findings.map((f) => f.id));
            expect(again.findings.every((f) => f.answer !== null && f.found)).toBe(true);
        }
    });

    it("gives two weakened tests in one file two items", () => {
        const two: Weakening = { tests: [w.tests[0], { ...w.tests[0], name: "holds two (7:G2)" }], suite: [] };
        const ids = assignItemIds(null, [], weakeningFindings(two)).findings.map((f) => f.id);
        expect(new Set(ids).size).toBe(2);
    });
});

/** A small seeded generator, so the property test repeats exactly and adds no dependency. */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

describe("an earlier review carries only when it ran (property) (1272:G29, 1272:G6)", () => {
    it("carries exactly when the earlier verdict has lists and a check that does not record the review as skipped, over generated verdicts (property) (1272:G29, 1272:G6)", () => {
        const r = rng(1272);
        const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        const reviewers = ["ran", "reused", "skipped"] as const;
        for (let i = 0; i < 500; i++) {
            const hasLists = r() < 0.5;
            const hasCheck = r() < 0.7;
            const reviewer = pick(reviewers);
            const tests = Array.from({ length: Math.floor(r() * 3) }, (_, k) => ({ file: `src/t${k}.spec.ts`, name: `t${k}`, lost: "an assertion", reason: "r" }));
            const suite = Array.from({ length: Math.floor(r() * 3) }, (_, k) => ({ file: `cfg${k}.ts`, reason: "r" }));
            const judgments = { ...(hasLists ? { weakening: { tests, suite } } : {}), ...(hasCheck ? { testCheck: { reviewer } } : {}) };
            expect(earlierWeakeningReviewed(judgments)).toBe(hasLists && hasCheck && reviewer !== "skipped");
        }
        expect(earlierWeakeningReviewed(null)).toBe(false);
    });
});
