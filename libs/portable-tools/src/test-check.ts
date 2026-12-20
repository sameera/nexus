/**
 * The test check: analyze's first conformance step (epic #1087, decision record #1092, D7, D8).
 *
 * The toolkit decides the mechanical cases from the test-run result, from git and from the record:
 * a named test that was skipped, disabled, not run or failed; an epic-qualified tag present at the
 * base and missing at the head; and a tag naming a guarantee the record does not carry. It reports
 * each guarantee's named tests as a fact about the tests, never as a grade (epic #1272, D5). The
 * check covers only this epic's tags. Which file counts as suite configuration differs per
 * repository, so the weakening review is given every changed file and judges it (R1).
 */

import { type Judgments, type TestCheck, type TestCheckGuarantee, type Weakening } from "@nexus/pr-acceptance/judgments-block";
import { FAILING_NOTE, departsFromGuarantee, type DepartureDraft, type FindingDraft } from "@nexus/epic-verdicts/verdict-items";
import { compareOwnChange } from "@nexus/pr-worktree/landed-change";
import { git, type Runner } from "@nexus/workspace/run";
import { tagsIn } from "./guarantee-tags.js";
import { failingSinceByGuarantee, newestTrustedResult, prComments, type Outcome, type TestRunResult } from "./test-run.js";

/** An epic-qualified tag found in a test file at one commit. */
export interface SourceTag {
    tag: string;
    file: string;
    /** The line the tag sits on, when the scan kept it (epic #1272, D8). */
    line?: number;
    /** Whether that line is a comment line (epic #1272, D8). */
    comment?: boolean;
    /** For a Go file, the test function a comment-only tag belongs to; a guess from the file layout (epic #1272, D8). */
    func?: string;
}

/** A low finding the check reports; it never blocks (D8). */
export interface CheckFinding {
    about: string;
    severity: "low";
    summary: string;
    files: string[];
    /** For a missing-tag finding: the tag that is gone, so a weakened-test finding for the same test can replace it (epic #1272, G5). */
    tag?: string;
}

export interface MechanicalCheck {
    check: TestCheck;
    findings: CheckFinding[];
    /** Whether the test-fit reviewer runs: only on a result for the head whose suite passed (G20). */
    reviewer: "run" | "skip";
    /** Every file the pull request changes, so the reviewer sees every change to how the suite runs (G22). */
    changedFiles: string[];
    /** With `--since`: the guarantees an answer run on a moved head judges again (G35). Absent without it. */
    rejudgeGuarantees?: string[];
    /**
     * Whether the weakening review runs (epic #1272, D2, G6): on every full run, and on a moved head
     * when the pull request's own changed files differ or the earlier verdict predates the review;
     * otherwise the earlier lists carry forward.
     */
    weakeningReview: "run" | "carry";
    /** With `--since`: the files whose own change differs since the earlier head; the reviewer gets exactly these. */
    weakeningFiles?: string[];
}

/** The fix text of every finding the weakening review produces; it also tells them from model-written findings. */
export const WEAKENING_FIX = "Restore what the change took out of the test or the suite run, or answer on the pull request why it no longer applies.";

/** What a suite-weakening finding judges. */
export const SUITE_WEAKENING_ABOUT = "suite weakening";

/**
 * One high finding per reported weakening (epic #1272, D1, G1, G2). Nexus sets the severity and the
 * anchor itself: the kind, the file and, for a weakened test, the test's full name, so a rerun of the
 * review finds the same item and its answer again (G28).
 */
export function weakeningFindings(w: Weakening): FindingDraft[] {
    return [
        ...w.tests.map((t): FindingDraft => ({
            about: `weakened test: ${t.name}`,
            severity: "high",
            summary: `${t.name} in ${t.file} was weakened or deleted against the base: it lost ${t.lost}. ${t.reason}`,
            files: [t.file],
            fix: WEAKENING_FIX,
        })),
        ...w.suite.map((s): FindingDraft => ({
            about: SUITE_WEAKENING_ABOUT,
            severity: "high",
            summary: `${s.file} weakens how the suite runs. ${s.reason}`,
            files: [s.file],
            fix: WEAKENING_FIX,
        })),
    ];
}

/** The check's findings without a missing-tag finding that a weakened test carrying that tag in the same file already reports (G5). */
export function withoutShadowedMissingTag(findings: readonly CheckFinding[], w: Weakening | undefined): CheckFinding[] {
    return findings.filter((f) => {
        if (f.tag === undefined || w === undefined) return true;
        return !w.tests.some((t) => f.files.includes(t.file) && tagsIn(t.name).some((x) => x.tag === f.tag));
    });
}

/** Every guarantee ID the record lists, in order, including those under "Existing behaviour to preserve". */
export function recordGuaranteeIds(body: string): string[] {
    const ids = [...body.matchAll(/^\s*[-*]\s+\*{0,2}(G[1-9]\d*)\b/gm)].map((m) => m[1]);
    return [...new Set(ids)];
}

/** Whether a path is a test file, by the names test runners look for. */
export function isTestFile(file: string): boolean {
    return /(^|\/)(tests?|__tests__|spec)\//.test(file) || /[._-](spec|test)\.[^/]+$/.test(file) || /(^|\/)test_[^/]+$/.test(file);
}

/** Files whose change can alter how the whole suite runs, so every guarantee is judged again (G35). */
export function isSuiteConfig(file: string): boolean {
    const base = file.split("/").pop() ?? file;
    return (
        /^(package\.json|pnpm-workspace\.yaml|nx\.json|project\.json|pytest\.ini|tox\.ini|setup\.cfg|pyproject\.toml|Makefile|Cargo\.toml|go\.mod)$/.test(base) ||
        /(vitest|vite|jest|karma|mocha|playwright|cypress)[^/]*\.(c|m)?(js|ts|json)$/.test(base) ||
        /^\.github\/workflows\//.test(file)
    );
}

export interface CheckInput {
    epic: number;
    head: string;
    guarantees: readonly string[];
    /** The newest trusted test-run result for exactly the head, or null when none exists. */
    result: TestRunResult | null;
    /** Per guarantee, when the earliest trusted result for the head showed it failing (G25); absent without one. */
    failingSince?: Record<string, string>;
    headTags: readonly SourceTag[];
    baseTags: readonly SourceTag[];
    changedFiles: readonly string[];
}

/** The mechanical half of the check (D7, D8). */
export function mechanicalTestCheck(input: CheckInput): MechanicalCheck {
    const { epic, result } = input;
    const known = new Set(input.guarantees);
    const findings: CheckFinding[] = [];
    const reportedUnknown = new Set<string>();
    const unknown = (t: string, files: string[]): void => {
        if (reportedUnknown.has(t)) return;
        reportedUnknown.add(t);
        findings.push({
            about: "test check",
            severity: "low",
            summary: `a test is tagged ${t}, a guarantee decision record does not carry; it counts for no guarantee.`,
            files,
        });
    };
    const rows = new Map<string, TestCheckGuarantee>(input.guarantees.map((id) => [id, { id, passed: [], failing: [], rejected: [], fit: null, files: [] }]));
    const addFile = (g: TestCheckGuarantee, file: string): void => {
        if (file !== "" && !g.files.includes(file)) g.files.push(file);
    };
    // A test ran in (tag, file); a report test with no file stands for the tag in every file, so no false "not run" (G17).
    const ran = new Set<string>();
    const ranAnywhere = new Set<string>();
    const ranInSource = new Set<string>();
    const filesInReport = new Set<string>();
    // Only a report file that is a head source-tag file is read per file: a runner may put a describe name there (G17).
    const sourceFiles = new Set(input.headTags.map((s) => s.file));
    if (result !== null && result.report) {
        for (const t of result.tests) {
            if (t.file !== "") filesInReport.add(t.file);
            for (const tg of tagsIn(t.name).filter((x) => x.epic === epic)) {
                if (t.file === "" || !sourceFiles.has(t.file)) ranAnywhere.add(tg.tag);
                else {
                    ran.add(`${tg.tag}\u0000${t.file}`);
                    ranInSource.add(tg.tag);
                }
                const g = rows.get(tg.id);
                if (g === undefined) {
                    unknown(tg.tag, t.file === "" ? [] : [t.file]);
                    continue;
                }
                addFile(g, t.file);
                if (t.outcome === "failed") g.failing.push(t.name);
                else if (t.outcome === "skipped") g.rejected.push({ name: t.name, reason: "skipped or disabled at the head, so it ran no assertion" });
                else g.passed.push(t.name);
            }
        }
    }
    const ours = (tags: readonly SourceTag[]): Array<SourceTag & { id: string }> =>
        tags.flatMap((s) => tagsIn(s.tag).filter((x) => x.epic === epic).map((x) => ({ ...s, tag: x.tag, id: x.id })));
    const atHead = ours(input.headTags);
    // A tag whose every occurrence in a test file sits on a comment line (epic #1272, D8).
    const commentOnly = new Set<string>();
    for (const s of atHead) {
        const key = `${s.tag}\u0000${s.file}`;
        if (s.comment === true && !atHead.some((x) => x.tag === s.tag && x.file === s.file && x.comment !== true)) commentOnly.add(key);
    }
    for (const s of atHead) {
        const g = rows.get(s.id);
        if (g === undefined) {
            unknown(s.tag, [s.file]);
            continue;
        }
        addFile(g, s.file);
        if (commentOnly.has(`${s.tag}\u0000${s.file}`)) {
            // A comment-only tag counts for nothing; it is named from the source alone, with or without a report (epic #1272, D8, G21).
            if (!ran.has(`${s.tag}\u0000${s.file}`) && !g.rejected.some((r) => r.name.startsWith(`${s.tag} in ${s.file}`))) {
                const first = atHead.find((x) => x.tag === s.tag && x.file === s.file && x.line !== undefined) ?? s;
                const where = first.line === undefined ? s.file : `${s.file}:${first.line}`;
                g.rejected.push({
                    name: `${s.tag} in ${where}${first.func === undefined ? "" : ` (${first.func})`}`,
                    reason: "the tag is in a comment, not in a test name, so it is not counted",
                });
            }
            continue;
        }
        // A tag in a file that ran other tests is fixture text, not a dropped file; only a tag that ran nowhere, or a file absent from the report, is not run (G17).
        const dropped = !ranInSource.has(s.tag) || !filesInReport.has(s.file);
        if (result !== null && result.report && dropped && !ranAnywhere.has(s.tag) && !ran.has(`${s.tag}\u0000${s.file}`) && !g.rejected.some((r) => r.name.endsWith(`in ${s.file}`) && r.name.startsWith(s.tag))) {
            g.rejected.push({ name: `${s.tag} in ${s.file}`, reason: "not run: the tag is in this test file at the head, but no test carrying it is in the test-run report" });
        }
    }
    const headSet = new Set(atHead.map((s) => s.tag));
    const gone = new Map<string, string[]>();
    for (const s of ours(input.baseTags)) {
        if (headSet.has(s.tag)) continue;
        gone.set(s.tag, [...new Set([...(gone.get(s.tag) ?? []), s.file])]);
    }
    for (const [t, files] of gone) {
        const id = t.split(":")[1];
        findings.push({
            about: known.has(id) ? id : "test check",
            severity: "low",
            summary: `a named test tagged ${t} at the base is missing at the head, so it no longer counts as evidence${known.has(id) ? ` for ${id}` : ""}.`,
            files,
            tag: t,
        });
    }
    const outcome: TestCheck["result"] = result === null ? "none" : result.exitStatus === 0 ? "passed" : "failed";
    const check: TestCheck = {
        head: input.head,
        result: outcome,
        report: result?.report ?? false,
        reviewer: "skipped",
        guarantees: [...rows.values()],
        ...(result !== null && input.failingSince !== undefined && Object.keys(input.failingSince).length > 0 ? { failingSince: input.failingSince } : {}),
    };
    if (result === null) check.note = `No named test result is shown: no test-run result exists for ${input.head}. Run \`nexus test-run --pr <N>\` at this head, then run /nxs.analyze --pr <N> (a full run, not --resolve).`;
    // The check's own words, never the test-run comment's reason, which an earlier release worded as a grade (epic #1272, D5, G18).
    else if (!result.report) check.note = "No named test result is shown: the test command wrote no report at this head, so no named test can be read from it. Declare a test command that writes a report, run `nexus test-run --pr <N>` at this head, then run /nxs.analyze --pr <N> (a full run, not --resolve).";
    else if (outcome === "failed") check.note = "The suite failed at the head.";
    return { check, findings, reviewer: outcome === "passed" && result?.report === true ? "run" : "skip", changedFiles: [...input.changedFiles], weakeningReview: "run" };
}

/**
 * The check a verdict records (epic #1272, D5, D10): no guarantee carries a fit, since the test-fit
 * judgment is gone, and every fit field is set to null so an earlier release still reads the block.
 * The reviewer state stays ran, skipped or reused, now for the weakening review.
 */
export function applyFit(check: TestCheck, review: MechanicalCheck["weakeningReview"] = "run"): TestCheck {
    return { ...check, reviewer: review === "carry" ? "reused" : "ran", guarantees: check.guarantees.map((g) => ({ ...g, fit: null })) };
}

/**
 * Whether an earlier verdict's weakening review may carry forward without running again (epic #1272, D2,
 * G6, G29): it carries the lists and a check that does not record the review as skipped. A verdict that
 * predates the review, or whose review an unchanged-head answer run recorded as skipped, is reviewed on
 * the next moved head, even when only a trunk merge moved it.
 */
export function earlierWeakeningReviewed(judgments: { weakening?: unknown; testCheck?: { reviewer: string } } | null | undefined): boolean {
    return judgments?.weakening !== undefined && judgments.testCheck !== undefined && judgments.testCheck.reviewer !== "skipped";
}

/**
 * The guarantees an answer-recording run on a moved head judges again (G35). Every one when a file
 * that can change how the suite runs changed. Otherwise a guarantee is judged again when a changed
 * file is one of the test files the earlier check or the new check names for it, when its passing
 * named tests differ from the earlier check's, or when it has a passing named test now and the
 * earlier check did not cover it.
 */
export function rejudgeSince(earlier: TestCheck | null, current: TestCheck, changedSince: readonly string[]): string[] {
    if (changedSince.some(isSuiteConfig)) return current.guarantees.map((g) => g.id);
    const changed = new Set(changedSince);
    const before = new Map((earlier?.guarantees ?? []).map((g) => [g.id, g]));
    return current.guarantees
        .filter((g) => {
            const prior = before.get(g.id);
            if ([...g.files, ...(prior?.files ?? [])].some((f) => changed.has(f))) return true;
            if (g.passed.length === 0) return false;
            if (prior === undefined) return true;
            return g.passed.length !== prior.passed.length || g.passed.some((n) => !prior.passed.includes(n));
        })
        .map((g) => g.id);
}

/** Whether a source line is a comment line in the common languages (epic #1272, D8). */
function isCommentLine(text: string): boolean {
    return /^\s*(\/\/|\/\*|\*|#|--|<!--|;)/.test(text);
}

/** The Go test function a comment on `line` (1-based) belongs to: the one that holds it, or the next one. A guess from the layout. */
function goTestFunction(source: string, line: number): string | undefined {
    const lines = source.split(/\r?\n/);
    const decl = /^func\s+((?:Test|Benchmark|Fuzz|Example)\w*)\s*\(/;
    for (let i = line - 1; i >= 0; i--) {
        if (i < line - 1 && /^}/.test(lines[i])) break;
        const m = decl.exec(lines[i]);
        if (m !== null) return m[1];
    }
    for (let i = line; i < lines.length; i++) {
        const m = decl.exec(lines[i]);
        if (m !== null) return m[1];
    }
    return undefined;
}

/**
 * The epic-qualified tags in the test files at `sha`, each with its line and whether that line is a
 * comment (epic #1272, D8). A Go tag on a comment line also names the test function it belongs to.
 */
export function sourceTags(run: Runner, cwd: string, sha: string): SourceTag[] {
    // Whole lines, not the bare match, so the shared matcher sees the characters around each tag.
    const r = run("git", ["grep", "-I", "-n", "-E", "[0-9]+:G[0-9]+", sha, "--"], { cwd });
    const out: SourceTag[] = [];
    const sources = new Map<string, string | null>();
    for (const line of r.stdout.split(/\r?\n/)) {
        const m = /^[^:]+:([^:]+):(\d+):(.*)$/.exec(line);
        if (m === null || !isTestFile(m[1])) continue;
        const comment = isCommentLine(m[3]);
        for (const t of tagsIn(m[3])) {
            const entry: SourceTag = { file: m[1], tag: t.tag, line: Number(m[2]), comment };
            if (comment && m[1].endsWith(".go")) {
                if (!sources.has(m[1])) sources.set(m[1], run("git", ["show", `${sha}:${m[1]}`], { cwd }).stdout || null);
                const source = sources.get(m[1]);
                const func = source === null || source === undefined ? undefined : goTestFunction(source, entry.line as number);
                if (func !== undefined) entry.func = func;
            }
            out.push(entry);
        }
    }
    return out;
}

export interface CheckRunInput {
    cwd: string;
    pr: number;
    epic: number;
    recordBody: string;
    base: string;
    head: string | null;
    /** The earlier verdict's head: the check then names the guarantees to judge again (G35). */
    since?: string;
    /** With `since`: the check the earlier verdict recorded, or null when it recorded none (G35). */
    earlier?: TestCheck | null;
    /** With `since`: whether the earlier verdict's weakening review may carry: it has lists and its check does not record the review as skipped (epic #1272, G6, G29). */
    earlierWeakening?: boolean;
}

/** Read what the check needs from git and the pull request, and run its mechanical half. */
export function runMechanicalCheck(run: Runner, input: CheckRunInput): Outcome<MechanicalCheck> {
    const head = input.head ?? git(run, input.cwd, "rev-parse", "HEAD");
    if (head === null) return { ok: false, message: "the head could not be read" };
    const comments = prComments(run, input.cwd, input.pr);
    if (!comments.ok) return comments;
    const diff = run("git", ["diff", "--name-only", input.base, head], { cwd: input.cwd });
    if (diff.status !== 0) return { ok: false, message: `git diff ${input.base} ${head} failed: ${diff.stderr.trim()}` };
    const mech = mechanicalTestCheck({
        epic: input.epic,
        head,
        guarantees: recordGuaranteeIds(input.recordBody),
        result: newestTrustedResult(comments.value, head),
        failingSince: failingSinceByGuarantee(comments.value, head, input.epic),
        headTags: sourceTags(run, input.cwd, head),
        baseTags: sourceTags(run, input.cwd, input.base),
        changedFiles: diff.stdout.split(/\r?\n/).filter((l) => l.trim() !== ""),
    });
    if (input.since !== undefined) {
        // The plain diff between the two heads, so a trunk merge counts (G35); a diff that fails judges everything again.
        const since = run("git", ["diff", "--name-only", input.since, head], { cwd: input.cwd });
        // The pull request's own change, as the answer run computes it: a trunk merge or a rebase alone changes nothing (G6).
        const own = compareOwnChange(run, input.cwd, { base: input.base, earlierHead: input.since, head });
        const ownFiles = own.ok ? own.files.filter((f) => f.status === "changed").map((f) => f.path) : null;
        mech.weakeningReview = ownFiles === null || ownFiles.length > 0 || input.earlierWeakening !== true ? "run" : "carry";
        mech.weakeningFiles = ownFiles ?? mech.changedFiles;
        mech.rejudgeGuarantees = since.status === 0 ? rejudgeSince(input.earlier ?? null, mech.check, since.stdout.split(/\r?\n/).filter((l) => l.trim() !== "")) : mech.check.guarantees.map((g) => g.id);
    }
    return { ok: true, value: mech };
}


/** Read the file `nexus test-check --out` wrote, or null when it is not one. */
export function parseMechanicalCheck(text: string): MechanicalCheck | null {
    try {
        const doc = JSON.parse(text) as Record<string, unknown>;
        const check = doc["check"] as TestCheck | undefined;
        if (typeof check !== "object" || check === null || typeof check.head !== "string" || !Array.isArray(check.guarantees)) return null;
        if (!Array.isArray(doc["findings"]) || (doc["reviewer"] !== "run" && doc["reviewer"] !== "skip")) return null;
        return { check, findings: doc["findings"] as CheckFinding[], reviewer: doc["reviewer"], changedFiles: Array.isArray(doc["changedFiles"]) ? (doc["changedFiles"] as string[]) : [], weakeningReview: doc["weakeningReview"] === "carry" ? "carry" : "run", ...(Array.isArray(doc["weakeningFiles"]) ? { weakeningFiles: doc["weakeningFiles"] as string[] } : {}), ...(Array.isArray(doc["rejudgeGuarantees"]) ? { rejudgeGuarantees: doc["rejudgeGuarantees"] as string[] } : {}) };
    } catch {
        return null;
    }
}

export type VerdictCheckOutcome =
    | { ok: true; value: { testCheck: TestCheck; findings: CheckFinding[] } }
    | { ok: false; code: "test-check-stale"; message: string };

/**
 * The check a verdict records (G21): the mechanical check, refused when it was made for another
 * head than the one the verdict analyzes. No fit is asked for (epic #1272, D5).
 */
export function verdictTestCheck(mech: MechanicalCheck, head: string | null): VerdictCheckOutcome {
    if (head !== null && mech.check.head !== head) return { ok: false, code: "test-check-stale", message: `the test check was made for ${mech.check.head}, not the analyzed head ${head}. Run nexus test-check again at this head.` };
    return { ok: true, value: { testCheck: applyFit(mech.check, mech.weakeningReview), findings: mech.findings } };
}

/** The check when no test check was run for a moved head (G35): no named test result shown, naming nexus test-run. */
export function noResultCheck(head: string, guarantees: readonly string[]): TestCheck {
    return {
        head,
        result: "none",
        report: false,
        reviewer: "skipped",
        note: `No named test result is shown: no test-run result exists for ${head}. Run \`nexus test-run --pr <N>\` at this head, then run /nxs.analyze --pr <N> (a full run, not --resolve).`,
        guarantees: guarantees.map((id) => ({ id, passed: [], failing: [], rejected: [], fit: null, files: [] })),
    };
}

/** The note names the head the test failed at, so a departure carried to a moved head with no new result stays true (G25). */
const failingCite = (g: TestCheckGuarantee, head: string): string => `named test${g.failing.length === 1 ? "" : "s"} failed at ${head.slice(0, 12)}: ${g.failing.join("; ")}`;

/**
 * `summary` with the failing-test note for `g` in place of any earlier one: a note in parentheses
 * after the code reading's text, or the whole text of a departure this check made.
 */
function withFailingNote(summary: string, g: TestCheckGuarantee, head: string): string {
    const m = FAILING_NOTE.exec(summary);
    if (m === null) return `${summary} (${failingCite(g, head)})`;
    const lead = summary.slice(0, m.index);
    return lead.endsWith("(") ? `${lead.slice(0, -1).trimEnd()} (${failingCite(g, head)})` : `${lead}${failingCite(g, head)}.`;
}

/**
 * The draft's departures with each failing guarantee reported broken once (G25): a departure from
 * that guarantee cites the failing test, and one is added when the code reading found none.
 */
export function withFailingDepartures(departures: readonly DepartureDraft[], check: TestCheck | undefined): DepartureDraft[] {
    const out = [...departures];
    for (const g of check?.guarantees ?? []) {
        if (g.failing.length === 0) continue;
        const at = out.findIndex((d) => departsFromGuarantee(d.departsFrom, g.id));
        if (at === -1) out.push({ departsFrom: g.id, summary: `${g.id} is broken: ${failingCite(g, check?.head ?? "")}.`, breaksGuarantee: true, files: [], stub: null, supersedes: null, fix: "Make the failing named test pass, or answer this departure." });
        else {
            const before = out[at].beforeFailing ?? (FAILING_NOTE.test(out[at].summary) ? undefined : { breaksGuarantee: out[at].breaksGuarantee });
            out[at] = { ...out[at], breaksGuarantee: true, summary: withFailingNote(out[at].summary, g, check?.head ?? ""), ...(before === undefined ? {} : { beforeFailing: before }) };
        }
    }
    return out;
}

/** `summary` without a failing-test note, as it read before the note was merged in; the note is always last. */
function withoutFailingNote(summary: string): string {
    const m = FAILING_NOTE.exec(summary);
    if (m === null) return summary;
    const lead = summary.slice(0, m.index);
    return (lead.endsWith("(") ? lead.slice(0, -1) : lead).trimEnd();
}

/**
 * A guarantee whose named tests no longer fail, on a check that ran with a result for its head
 * (G25): a departure this check made is no longer found, and the failing note is taken off any other
 * departure from it, and the severity the note raised returns to what it was when the departure
 * recorded it (a departure with no record of it, from an older verdict, keeps its severity).
 */
function clearStaleFailing(judgments: Judgments, g: TestCheckGuarantee): void {
    const made = new RegExp(`^${g.id} is broken: ${FAILING_NOTE.source}.*\\.$`, "s");
    for (const d of judgments.items) {
        if (!d.found || !departsFromGuarantee(d.departsFrom, g.id) || !FAILING_NOTE.test(d.summary)) continue;
        if (made.test(d.summary)) d.found = false;
        else {
            d.summary = withoutFailingNote(d.summary);
            if (d.beforeFailing !== undefined) {
                d.severity = d.beforeFailing.severity;
                delete d.beforeFailing;
            }
        }
    }
}

/**
 * An answer run's failing named tests, each as one critical departure from its guarantee when no
 * departure from it is open yet (G25). It takes the next DV number never issued.
 */
export function addFailingDepartures(judgments: Judgments): void {
    let next = 1 + Math.max(0, ...judgments.items.map((d) => Number(/\d+$/.exec(d.id)?.[0] ?? 0)));
    for (const g of judgments.testCheck?.guarantees ?? []) {
        if (g.failing.length === 0) {
            if (judgments.testCheck?.report === true) clearStaleFailing(judgments, g);
            continue;
        }
        const open = judgments.items.find((d) => d.found && departsFromGuarantee(d.departsFrom, g.id));
        if (open !== undefined) {
            const head = judgments.testCheck?.head ?? "";
            const noted = withFailingNote(open.summary, g, head);
            if (noted !== open.summary) {
                if (open.beforeFailing === undefined && !FAILING_NOTE.test(open.summary)) open.beforeFailing = { severity: open.severity };
                open.summary = noted;
                open.severity = "critical";
            }
            continue;
        }
        judgments.items.push({
            id: `DV${next++}`,
            kind: "departure",
            found: true,
            severity: "critical",
            departsFrom: g.id,
            summary: `${g.id} is broken: ${failingCite(g, judgments.testCheck?.head ?? "")}.`,
            files: [],
            stub: null,
            supersedes: null,
            answer: null,
            fix: "Make the failing named test pass, or answer this departure.",
        });
    }
}
