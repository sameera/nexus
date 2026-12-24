import { deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * The judgments block: a verdict's second machine block, after the verdict block, under its own
 * marker (epic #829, decision record #871, D2; D5 sets its marker and its place).
 *
 * The verdict block stays a flat key-and-value block, because every deployed reader parses it that
 * way and a repeated key overwrites an earlier one. What a person can answer — a departure from the
 * decision record (ID prefix DV), a finding (F), and a deferred-scope proposal (DS) — goes here
 * instead, as JSON in a fence longer than any run of backticks in its content, so text it carries
 * cannot end it early. Story #858 writes departures, story #860 findings and story #862 deferred
 * scope; an item of an unknown kind is refused, since its ID is numbered under no known prefix.
 *
 * The block is also the ID registry: the next run on the same pull request reads it back from the
 * newest trusted verdict and reuses each ID (D2). That is why a block that cannot serve as one —
 * unparseable, or one ID naming two items — is refused rather than read in part.
 *
 * Story #861 adds what an answer-recording run needs to judge only what a change affects (D8):
 * every criterion, guarantee and success-metric result with the files it was judged on, the
 * epic-level state the run judged under, and whether the file lists were dropped to fit the
 * platform's size limit. A block written before that records no results, which reads as "cannot
 * say what a change affects", never as "no results".
 *
 * Story #862 finishes D5 on this block, so it carries what close writes into its record (D6, D7):
 * the key decisions — each record decision by its ID (by title in an old-format record) tied to
 * the record digest the verdict stamps, a record in neither format in full, and every confirmed
 * decision stub with its choice, reason and refuted alternative — and the deferred-scope
 * proposals (DS), each belonging to the finding or departure it would settle. {@link
 * parseJudgmentsBlock} is the one parser: the publish check runs it on the exact bytes to be
 * published, and close reads the block through it (#830).
 *
 * Published, the block is the marker followed by one HTML comment that holds the JSON compressed
 * (raw deflate) and base64-encoded (#877), so the rendered pull request shows none of it and the
 * judgments of a large epic fit well under the platform's limit. Base64 holds no `<`, `-` or
 * backtick, so text an answer carries cannot change how either block parses (G28). The parser
 * still reads the earlier form, JSON in a fence longer than any run of backticks in its content.
 */

/** The marker the judgments block is published under. It never contains the verdict block's marker. */
export const JUDGMENTS_MARKER = "<!-- nexus:analyze-judgments -->";

/** What opens the comment that holds the encoded judgments. */
const ENCODED_OPEN = "<!-- nexus:judgments-deflate ";

const SCHEMA = 1;

/** The ID prefix each kind of item is numbered under, per pull request. */
const PREFIX: Readonly<Record<string, string>> = { departure: "DV", finding: "F", "deferred-scope": "DS" };

/**
 * An answer recorded against an item: who gave it, where, and why. Applied from the answer reader's
 * lines (#860); `reason` is "" only for an approval, which needs none.
 */
export interface ItemAnswer {
    verb: string;
    author: string;
    link: string;
    reason: string;
}

/** A place where the code differs from the approved decision record, or from the epic when it has none. */
export interface Departure {
    /** `DV<n>`, numbered per pull request and never reused. */
    id: string;
    kind: "departure";
    /** False when a later run did not find it again; it is then listed as no longer found, never dropped. */
    found: boolean;
    /** Unanswered, a departure that breaks a guarantee or an invariant is critical, and any other is high. */
    severity: "critical" | "high";
    /** What it departs from: a decision or guarantee ID, an old-format decision's title, or a named section. */
    departsFrom: string;
    /** The rule it departs from, as its source words it; absent when the rule has no text to copy or the item was judged before it was carried. */
    rule?: DepartureRule;
    /** The acceptance criterion that asks for what the code does; absent when none does. */
    askedBy?: AskedBy;
    /** What the code does that the baseline does not say. */
    summary: string;
    /** The files it was judged on. */
    files: string[];
    /** A decision stub whose reason explains it. A stub explains; it never answers. */
    stub: { path: string; reason: string } | null;
    /** Set only when the code does the opposite of what a record decision chose. */
    supersedes: { decision: string; instead: string } | null;
    answer: ItemAnswer | null;
    /** What to change in the code to resolve it (epic #923, D3); absent on an item judged before it was carried. */
    fix?: string;
    /** Where it shows, at the analyzed head (epic #923, D3, D10); absent when it has no file or was judged before. */
    location?: ItemLocation;
    /** The severity before a failing named test raised it to critical, restored when the test passes again (epic #1087, G25); absent otherwise. */
    beforeFailing?: { severity: "critical" | "high" };
    /** For display only, set on every run: the acceptance a failing named test set aside because it was given before the test result (epic #1087, G25, D9). */
    supersededAnswer?: ItemAnswer;
}

/** The rule a departure departs from, copied by the toolkit from where it is kept. */
export interface DepartureRule {
    kind: "invariant" | "guarantee" | "decision";
    text: string;
    /** The concept page at the commit the rule was read from. */
    url?: string;
}

/** The acceptance criterion that asked for a departure, with its text copied from the story. */
export interface AskedBy {
    criterion: string;
    text: string;
}

/** One file and line, at the analyzed head, where an item shows. */
export interface ItemLocation {
    file: string;
    line: number;
}

/** Something analyze found wrong that is not a departure: an unmet criterion, a metric not moved. */
export interface Finding {
    /** `F<n>`, numbered per pull request and never reused. */
    id: string;
    kind: "finding";
    /** False when a later run did not find it again; it is then listed as no longer found, never dropped. */
    found: boolean;
    severity: "critical" | "high" | "medium" | "low";
    /** What it judges: an acceptance criterion, a success metric, or a named check. */
    about: string;
    /** What is wrong. */
    summary: string;
    /** The files it was judged on. */
    files: string[];
    /** Only a critical or high finding can carry a waiver (G13). */
    answer: ItemAnswer | null;
    /** What to change in the code to resolve it (epic #923, D3). */
    fix?: string;
    /** Where it shows, at the analyzed head (epic #923, D3, D10). */
    location?: ItemLocation;
}

/**
 * Scope the pull request leaves out, proposed for deferral (D7). It belongs to the item it would
 * settle: an unmet or partial criterion's finding, or a departure for record scope the delivered
 * stories leave out. A trusted approval marks it for filing by close (#830), names the approver,
 * and stops that item blocking.
 */
export interface DeferredScope {
    /** `DS<n>`, numbered per pull request and never reused. */
    id: string;
    kind: "deferred-scope";
    /** False when a later run did not propose it again; it is then listed as no longer found, never dropped. */
    found: boolean;
    /** The `F<n>` or `DV<n>` ID of the item it would settle. */
    settles: string;
    /** The scope left out, as close would file it. */
    summary: string;
    /** Only an approval answers a proposal; its reason may be "". */
    answer: ItemAnswer | null;
}

/** A record decision named the way close resolves its text: by ID, or by title in an old-format record. */
export type RecordDecisionRef = { id: string } | { title: string };

/**
 * The record's decisions, tied to the digest the verdict block stamps as `record_hash` (D5). Close
 * resolves their text from the record body that digest pins. A record in neither format has no
 * decisions to name, so its body is carried in full instead.
 */
export interface RecordKeyDecisions {
    digest: string;
    format: "new" | "old" | "neither";
    decisions: RecordDecisionRef[];
    /** The whole record body; set only for a record in neither format. */
    text?: string;
}

/** A decision stub whose choice the diff implements (D6). A stub the code contradicts is not one. */
export interface ConfirmedStub {
    path: string;
    choice: string;
    reason: string;
    /** The viable option not taken, or "none". */
    refuted: string;
}

/** What close writes into its record as the key decisions (D6): the record's, plus confirmed stubs. */
export interface KeyDecisions {
    /** Null when the epic has no record (degraded mode). */
    record: RecordKeyDecisions | null;
    stubs: ConfirmedStub[];
}

/** What a result judges: an acceptance criterion, a guarantee or invariant, or a success metric. */
export type ResultKind = "criterion" | "guarantee" | "metric";

/**
 * The verdicts each kind of result takes. A broken guarantee is also a departure (D1).
 *
 * `unconfirmed` (epic #889, record #905, D6, D9) is a criterion or guarantee analyze could not
 * confirm from the code it read. It is never a finding, so no count the receipt, the merge
 * pre-check or close reads includes it. A criterion's `unverifiable` is what a verdict written
 * before it said, and is still read; a metric keeps `unverifiable`, which means a measurement after
 * release.
 */
const RESULT_VERDICTS: Readonly<Record<ResultKind, readonly string[]>> = {
    criterion: ["met", "partial", "unmet", "contradicted", "unconfirmed", "unverifiable"],
    guarantee: ["held", "broken", "unconfirmed"],
    metric: ["met", "not-moved", "unverifiable"],
};

/**
 * One criterion, guarantee or metric result, with the files it was judged on (D8). An empty file
 * list counts as affected by any change (R5).
 */
export interface Result {
    kind: ResultKind;
    /** What it judges: `#<story> AC<k>`, `G<n>` (an invariant by its text), or the metric. */
    about: string;
    verdict: string;
    files: string[];
    /** Unconfirmed only: where analyze looked, by file or by surface (G17). Kept when the file lists are dropped. */
    looked?: string;
    /** Unconfirmed only: what would confirm it. */
    confirmBy?: string;
    /** Where the judgment rests, as locations (epic #923, D3); absent on a result judged before it was carried. */
    evidence?: string;
    /**
     * A guarantee's evidence mark (epic #1087, D9): computed by the toolkit from the test check,
     * never written by the model, and a field separate from the code verdict. Absent before it existed.
     */
    mark?: EvidenceMark;
}

/** What a guarantee's evidence rests on: an accepted passing named test, model judgment, or a failing named test. Only a verdict written before epic #1272 carries one. */
export type EvidenceMark = "tested" | "judged" | "failing";

const MARKS: readonly string[] = ["tested", "judged", "failing"];

/** A fact about a guarantee's named tests at the analyzed head (epic #1272, D5): none is shown as `none`. */
export type TestResult = "passed" | "failed" | "none";

/** One guarantee's test result, as the verdict's machine block carries it in its own optional field (D10). */
export interface GuaranteeTestResult {
    guarantee: string;
    result: TestResult;
}

/**
 * The one rule for a test result (D5, G13, G14): `failed` when any named test failed at the
 * analyzed head, `passed` when one passed there, `none` otherwise, including when no check covered
 * the guarantee. It is a fact about the tests and never changes a guarantee's verdict.
 */
export function testResultOf(g: TestCheckGuarantee | undefined): TestResult {
    if (g === undefined) return "none";
    if (g.failing.length > 0) return "failed";
    return g.passed.length > 0 ? "passed" : "none";
}

/** An old grade read as a test result (D6): tested is passed, failing is failed, judged shows nothing. */
export function testResultOfMark(mark: EvidenceMark): TestResult {
    return mark === "tested" ? "passed" : mark === "failing" ? "failed" : "none";
}

/** How a result is shown to the lead, in the one form the verdict and the close record share. */
export function testResultText(result: TestResult): string {
    return result === "passed" ? "named test passed at the head" : result === "failed" ? "named test failed at the head" : "no named test result shown";
}

/**
 * The guarantee ID a result row is about, read as the row's leading token (so "G3 — text" is G3 and
 * "G30" is never G3), or null for a row that names none, such as a concept invariant (G23, G36).
 */
export function guaranteeIdOf(about: string): string | null {
    return /^(G[1-9]\d*)(?![0-9A-Za-z])/.exec(about.trim())?.[1] ?? null;
}

/**
 * `judgments` with no grade on any guarantee result and each guarantee's test result in its own
 * field (D5, D10). A grade the draft or an earlier verdict carried is dropped, so a new verdict
 * grades no guarantee; the test results are recomputed from the test check.
 */
export function applyTestResults(judgments: Judgments): Judgments {
    const { testResults: _old, ...rest } = judgments;
    const out: Judgments = { ...rest };
    if (judgments.results !== undefined) {
        out.results = judgments.results.map((r) => {
            if (r.mark === undefined) return r;
            const { mark: _none, ...bare } = r;
            return bare;
        });
    }
    if (judgments.testCheck !== undefined) out.testResults = judgments.testCheck.guarantees.map((g) => ({ guarantee: g.id, result: testResultOf(g) }));
    return out;
}

/** One cited criterion and every guarantee that cites it (D5, G16): no mark, only the citing guarantees. */
export interface CitedCriterion {
    /** `<story>:AC<k>`. */
    criterion: string;
    guarantees: string[];
}

/**
 * One criterion's old mark (epic #1096, D4), read from a verdict written before epic #1272. Only the
 * reader keeps it; a new verdict writes {@link CitedCriterion} instead and leaves this list out.
 */
export interface CoverageEntry {
    /** `<story>:AC<k>`. */
    criterion: string;
    mark: EvidenceMark;
    guarantees: string[];
}

/** One guarantee and the qualified criteria its serves statement cites. */
export interface Citation {
    guarantee: string;
    serves: readonly string[];
}

/**
 * The criterion a citation names, or null when it names none. Read as numbers, so a zero-padded
 * `1203:AC02` is AC2 to the citations and to the gaps alike (G10).
 */
function citedCriterion(ref: string): { story: number; id: number } | null {
    const m = /^(\d+):AC(\d+)$/.exec(ref);
    return m === null ? null : { story: Number(m[1]), id: Number(m[2]) };
}

/**
 * The live criteria of the covered stories that some guarantee cites, each with every guarantee
 * that cites it (epic #1272, D5, G16). `live` holds, per covered story, the IDs of its live
 * criteria; a citation to any other criterion has no effect. Ordered by story, then criterion ID.
 */
export function criterionCitations(citations: readonly Citation[], live: ReadonlyMap<number, ReadonlySet<number>>): CitedCriterion[] {
    const byCriterion = new Map<string, { story: number; id: number; guarantees: string[] }>();
    for (const c of citations) {
        for (const ref of c.serves) {
            const named = citedCriterion(ref);
            if (named === null) continue;
            const { story, id } = named;
            if (live.get(story)?.has(id) !== true) continue;
            const key = `${story}:AC${id}`;
            const entry = byCriterion.get(key) ?? { story, id, guarantees: [] };
            if (!entry.guarantees.includes(c.guarantee)) entry.guarantees.push(c.guarantee);
            byCriterion.set(key, entry);
        }
    }
    return [...byCriterion.entries()]
        .sort(([, a], [, b]) => a.story - b.story || a.id - b.id)
        .map(([criterion, e]) => ({ criterion, guarantees: [...e.guarantees].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))) }));
}

/**
 * The coverage gaps (epic #1096, D5, D7): every live criterion with an ID in a covered story that no
 * guarantee cites, as `<story>:AC<k>`, ordered by story then criterion ID. A citation to a criterion
 * that is no longer live has no effect, so a criterion added after approval is a gap.
 */
export function criterionGaps(citations: readonly Citation[], live: ReadonlyMap<number, ReadonlySet<number>>): string[] {
    const cited = new Set<string>();
    for (const c of citations) {
        for (const ref of c.serves) {
            const named = citedCriterion(ref);
            if (named !== null) cited.add(`${named.story}:AC${named.id}`);
        }
    }
    const gaps: Array<{ story: number; id: number }> = [];
    for (const [story, ids] of live) for (const id of ids) if (!cited.has(`${story}:AC${id}`)) gaps.push({ story, id });
    return gaps.sort((a, b) => a.story - b.story || a.id - b.id).map((g) => `${g.story}:AC${g.id}`);
}

/** Phase 0.7's answer for the pull request: judge the epic level, report it not run, or skip it. */
export type EpicLevel = "judge" | "not-run" | "skip";

/**
 * One guarantee's named-test evidence at the analyzed head (epic #1087, D7): the passing, failing
 * and rejected named tests, read from the test-run result, git and the record, and the test-fit
 * reviewer's judgment. `fit` is null when the reviewer did not judge it.
 */
export interface TestCheckGuarantee {
    id: string;
    passed: string[];
    failing: string[];
    rejected: Array<{ name: string; reason: string }>;
    fit: { fits: boolean; reason: string } | null;
    /** The test files its named tests live in. */
    files: string[];
}

/** The test check analyze runs first, bound to the head of the test-run result it used (G21). */
export interface TestCheck {
    head: string;
    /** No result for the head, or the suite's outcome there. */
    result: "none" | "passed" | "failed";
    report: boolean;
    reviewer: "ran" | "skipped" | "reused";
    note?: string;
    /** Per guarantee, when the earliest trusted test-run result for this head showed a failing named test; an acceptance given before it does not cover that failure (epic #1087, G25). Absent in a check from before it was carried. */
    failingSince?: Record<string, string>;
    guarantees: TestCheckGuarantee[];
}

/** A test the weakening review reported as weakened or deleted against the base (epic #1272, D1). */
export interface WeakenedTest {
    file: string;
    /** The test's full name. */
    name: string;
    /** The assertion or check lost against the base. */
    lost: string;
    reason: string;
}

/** A change the weakening review reported as weakening how the whole suite runs (epic #1272, D1). */
export interface SuiteWeakening {
    file: string;
    reason: string;
}

/** The weakening review's two lists; always written with a check, even when both are empty (epic #1272, D2). */
export interface Weakening {
    tests: WeakenedTest[];
    suite: SuiteWeakening[];
}

export interface Judgments {
    /** The departures. */
    items: Departure[];
    findings: Finding[];
    /** The deferred-scope proposals (D7). */
    deferred: DeferredScope[];
    /** Every result the verdict judged; absent in a block written before results were recorded. */
    results?: Result[];
    /** The epic-level state the results were judged under; absent when not recorded. */
    epicLevel?: EpicLevel;
    /** True when the file lists were dropped to fit the platform's size limit (D5). */
    filesDropped?: boolean;
    /** The key decisions (D5, D6); absent in a block written before they were carried. */
    keyDecisions?: KeyDecisions;
    /** Material behaviour no story called for (epic #923, D3); absent in a block written before it was carried. */
    scopeDrift?: string[];
    /** The run's notes, such as stories still open (epic #923, D3); absent in a block written before they were carried. */
    notes?: string[];
    /** The test check (epic #1087, D7); absent in a block written before it was carried. */
    testCheck?: TestCheck;
    /** The weakening review's lists (epic #1272, D2); absent in a block written before the review existed. */
    weakening?: Weakening;
    /** The old criterion marks (epic #1096, D4); read from a verdict written before epic #1272, never written by a new one. */
    coverage?: CoverageEntry[];
    /** Each guarantee's test result at the analyzed head (epic #1272, D5, D10); absent in a verdict written before it. */
    testResults?: GuaranteeTestResult[];
    /** Each cited criterion and every guarantee that cites it (epic #1272, D5, D10); absent on a record filed before citations and in a verdict written before it. */
    citedBy?: CitedCriterion[];
    /** The coverage gaps (epic #1096, D5): `<story>:AC<k>` of each live criterion no guarantee cites; absent on a record filed before citations. */
    gaps?: string[];
}

export type ParsedJudgments = { ok: true; judgments: Judgments | null } | { ok: false; message: string };

/** The ID's prefix and number, or null when it is not `<prefix><n>` with n from 1. */
export function splitItemId(id: string): { prefix: string; n: number } | null {
    const m = /^(DV|DS|F)([1-9]\d*)$/.exec(id);
    return m === null ? null : { prefix: m[1], n: Number(m[2]) };
}

/** The published form of `judgments`: the marker, then the JSON compressed and encoded in an HTML comment. */
export function renderJudgmentsBlock(judgments: {
    items: readonly Departure[];
    findings?: readonly Finding[];
    deferred?: readonly DeferredScope[];
    results?: readonly Result[];
    epicLevel?: EpicLevel;
    filesDropped?: boolean;
    keyDecisions?: KeyDecisions;
    scopeDrift?: readonly string[];
    notes?: readonly string[];
    testCheck?: TestCheck;
    weakening?: Weakening;
    coverage?: readonly CoverageEntry[];
    testResults?: readonly GuaranteeTestResult[];
    citedBy?: readonly CitedCriterion[];
    gaps?: readonly string[];
}): string {
    const doc: Record<string, unknown> = { schema: SCHEMA, items: [...judgments.items, ...(judgments.findings ?? []), ...(judgments.deferred ?? [])] };
    if (judgments.keyDecisions !== undefined) doc["keyDecisions"] = judgments.keyDecisions;
    if (judgments.results !== undefined) doc["results"] = judgments.results;
    if (judgments.epicLevel !== undefined) doc["epicLevel"] = judgments.epicLevel;
    if (judgments.filesDropped === true) doc["filesDropped"] = true;
    if (judgments.scopeDrift !== undefined) doc["scopeDrift"] = judgments.scopeDrift;
    if (judgments.notes !== undefined) doc["notes"] = judgments.notes;
    if (judgments.testCheck !== undefined) doc["testCheck"] = judgments.testCheck;
    if (judgments.weakening !== undefined) doc["weakening"] = judgments.weakening;
    if (judgments.coverage !== undefined) doc["coverage"] = judgments.coverage;
    if (judgments.testResults !== undefined) doc["testResults"] = judgments.testResults;
    if (judgments.citedBy !== undefined) doc["citedBy"] = judgments.citedBy;
    if (judgments.gaps !== undefined) doc["gaps"] = judgments.gaps;
    return `${JUDGMENTS_MARKER}\n${ENCODED_OPEN}${deflateRawSync(JSON.stringify(doc)).toString("base64")} -->\n`;
}

/**
 * The judgments `body` carries. A body with no judgments marker — every verdict published before
 * this block existed — has none, which is not an error.
 */
export function parseJudgmentsBlock(body: string): ParsedJudgments {
    const located = locateJudgmentsBlock(body);
    if (located === null) return { ok: true, judgments: null };
    if (typeof located === "string") return fail(located);

    let doc: unknown;
    try {
        doc = JSON.parse(located.json);
    } catch (e) {
        return fail(`the judgments block is not valid JSON (${e instanceof Error ? e.message : String(e)})`);
    }
    if (!isRecord(doc) || !Array.isArray(doc["items"])) return fail("the judgments block carries no items list");

    const items: Departure[] = [];
    const findings: Finding[] = [];
    const deferred: DeferredScope[] = [];
    const seen = new Set<string>();
    for (const [i, raw] of doc["items"].entries()) {
        if (!isRecord(raw) || typeof raw["id"] !== "string" || typeof raw["kind"] !== "string") {
            return fail(`item ${i} has no id or kind`);
        }
        const id = raw["id"];
        const split = splitItemId(id);
        if (split === null || PREFIX[raw["kind"]] !== split.prefix) {
            return fail(`item ${i} has ID ${id}, which is not numbered under its kind's prefix (${raw["kind"]})`);
        }
        if (seen.has(id)) return fail(`ID ${id} names more than one item`);
        seen.add(id);
        if (raw["kind"] === "finding") {
            const f = readFinding(raw);
            if (typeof f === "string") return fail(`finding ${id} ${f}`);
            findings.push(f);
            continue;
        }
        if (raw["kind"] === "deferred-scope") {
            const ds = readDeferred(raw);
            if (typeof ds === "string") return fail(`deferred-scope proposal ${id} ${ds}`);
            deferred.push(ds);
            continue;
        }
        const d = readDeparture(raw);
        if (typeof d === "string") return fail(`departure ${id} ${d}`);
        items.push(d);
    }
    const settled = new Set<string>();
    for (const ds of deferred) {
        const parent = seen.has(ds.settles) ? (splitItemId(ds.settles)?.prefix ?? "") : "";
        if (parent !== "DV" && parent !== "F") return fail(`deferred-scope proposal ${ds.id} settles ${ds.settles}, which is no departure or finding in this block`);
        if (ds.found && settled.has(ds.settles)) return fail(`two deferred-scope proposals settle ${ds.settles}`);
        if (ds.found) settled.add(ds.settles);
    }
    const judgments: Judgments = { items, findings, deferred };
    if (doc["keyDecisions"] !== undefined) {
        const key = readKeyDecisions(doc["keyDecisions"]);
        if (typeof key === "string") return fail(`the judgments block's key decisions ${key}`);
        judgments.keyDecisions = key;
    }
    if (doc["results"] !== undefined) {
        const results = readResults(doc["results"]);
        if (typeof results === "string") return fail(results);
        judgments.results = results;
    }
    if (doc["epicLevel"] !== undefined) {
        const level = doc["epicLevel"];
        if (level !== "judge" && level !== "not-run" && level !== "skip") return fail("the judgments block's epicLevel is not judge, not-run or skip");
        judgments.epicLevel = level;
    }
    if (doc["filesDropped"] !== undefined) {
        if (typeof doc["filesDropped"] !== "boolean") return fail("the judgments block's filesDropped is not true or false");
        judgments.filesDropped = doc["filesDropped"];
    }
    // Optional fields a later release added (epic #923, D3): a reader from an earlier release ignores them.
    for (const key of ["scopeDrift", "notes"] as const) {
        if (doc[key] === undefined) continue;
        const list = doc[key];
        if (!Array.isArray(list) || !list.every((x) => typeof x === "string")) return fail(`the judgments block's ${key} is not a list of text`);
        judgments[key] = list as string[];
    }
    if (doc["coverage"] !== undefined) {
        const list = doc["coverage"];
        const ok =
            Array.isArray(list) &&
            list.every((e) => isRecord(e) && typeof e["criterion"] === "string" && MARKS.includes(e["mark"] as string) && Array.isArray(e["guarantees"]) && e["guarantees"].every((g: unknown) => typeof g === "string"));
        if (!ok) return fail("the judgments block's coverage is not a list of criterion marks");
        judgments.coverage = list as CoverageEntry[];
    }
    if (doc["testResults"] !== undefined) {
        const list = doc["testResults"];
        const ok = Array.isArray(list) && list.every((e) => isRecord(e) && typeof e["guarantee"] === "string" && ["passed", "failed", "none"].includes(e["result"] as string));
        if (!ok) return fail("the judgments block's testResults is not a list of guarantee test results");
        judgments.testResults = list as GuaranteeTestResult[];
    }
    if (doc["citedBy"] !== undefined) {
        const list = doc["citedBy"];
        const ok = Array.isArray(list) && list.every((e) => isRecord(e) && typeof e["criterion"] === "string" && strings(e["guarantees"]));
        if (!ok) return fail("the judgments block's citedBy is not a list of cited criteria");
        judgments.citedBy = list as CitedCriterion[];
    }
    if (doc["gaps"] !== undefined) {
        const list = doc["gaps"];
        if (!Array.isArray(list) || !list.every((x) => typeof x === "string")) return fail("the judgments block's gaps is not a list of text");
        judgments.gaps = list as string[];
    }
    if (doc["testCheck"] !== undefined) {
        const tc = readTestCheck(doc["testCheck"]);
        if (tc === null) return fail("the judgments block's testCheck is unreadable");
        judgments.testCheck = tc;
    }
    if (doc["weakening"] !== undefined) {
        const w = readWeakening(doc["weakening"]);
        if (w === null) return fail("the judgments block's weakening is unreadable");
        judgments.weakening = w;
    }
    return { ok: true, judgments };
}

/**
 * Where the judgments block sits in `body`: from its marker to the end of its closing fence, and
 * the JSON between the fences. Null when the body has no marker; a string names what is wrong.
 */
function locateJudgmentsBlock(body: string): { start: number; end: number; json: string } | null | string {
    const at = body.indexOf(JUDGMENTS_MARKER);
    if (at < 0) return null;
    const restAt = at + JUDGMENTS_MARKER.length;
    const rest = body.slice(restAt);
    if (rest.startsWith(`\n${ENCODED_OPEN}`)) return locateEncodedBlock(at, restAt, rest);
    const open = /^\s*?\n(`{3,})json[ \t]*\n/.exec(rest);
    if (open === null) return "no encoded or fenced json block follows the judgments marker";
    const fence = open[1];
    const content = rest.slice(open[0].length);
    const close = new RegExp(`(?:^|\\n)${fence}[ \\t]*(?:\\n|$)`).exec(content);
    if (close === null) return "the judgments block's fence is never closed";
    return { start: at, end: restAt + open[0].length + close.index + close[0].length, json: content.slice(0, close.index) };
}

function locateEncodedBlock(start: number, restAt: number, rest: string): { start: number; end: number; json: string } | string {
    const m = /^\n<!-- nexus:judgments-deflate ([A-Za-z0-9+/=]*) -->[ \t]*(?:\n|$)/.exec(rest);
    if (m === null) return "the encoded judgments comment is never closed";
    let json: string;
    try {
        json = inflateRawSync(Buffer.from(m[1], "base64")).toString("utf8");
    } catch (e) {
        return `the encoded judgments cannot be decoded (${e instanceof Error ? e.message : String(e)})`;
    }
    return { start, end: restAt + m[0].length, json };
}

/**
 * `body` with its judgments block replaced by `judgments`, rendered. Null when the body carries
 * no readable block to replace.
 */
export function replaceJudgmentsBlock(body: string, judgments: Judgments): string | null {
    const located = locateJudgmentsBlock(body);
    if (located === null || typeof located === "string") return null;
    return `${body.slice(0, located.start)}${renderJudgmentsBlock(judgments)}${body.slice(located.end)}`;
}

/**
 * `judgments` with only the results' file lists emptied and `filesDropped` set (D5): what a verdict
 * too large for the platform drops, and the only thing it drops. The departures and findings keep their lists, because
 * the next full run matches an item found again by a shared file (D2); without them every item
 * would come back under a new ID and its answer would have to be given again. The next
 * answer-recording run on a moved head reads the flag and judges the whole pull request again (#861).
 */
export function withoutResultFileLists(judgments: Judgments): Judgments {
    const dropped: Judgments = { ...judgments, filesDropped: true };
    if (judgments.results !== undefined) dropped.results = judgments.results.map((r) => ({ ...r, files: [] }));
    return dropped;
}

/** The found proposal settling `id` that a trusted person approved, if any (D7). */
function approvedDeferral(judgments: Pick<Judgments, "deferred">, id: string): DeferredScope | undefined {
    return judgments.deferred.find((ds) => ds.found && ds.settles === id && ds.answer?.verb === "approved");
}

/**
 * Whether a departure or finding still blocks: found, unanswered, and with no approved deferral
 * settling it (D4, D7). The verdict block's severity counts count exactly these items, so the
 * merge pre-check and close stop blocking on an item once it is answered or its scope deferred.
 */
export function isOpen(judgments: Pick<Judgments, "deferred">, item: Departure | Finding): boolean {
    return item.found && item.answer === null && approvedDeferral(judgments, item.id) === undefined;
}

/** Every departure and finding still open, in ID order within each kind. */
export function openItems(judgments: Judgments): Array<Departure | Finding> {
    return [...judgments.items, ...judgments.findings].filter((x) => isOpen(judgments, x));
}

/**
 * What becomes of each deferred-scope proposal (D7; G26), as the verdict reports it and close
 * (#830) files it:
 *
 * - `to-file` — a trusted person approved it; close files it and names the approver.
 * - `not-filed` — its item was accepted or waived without approving it, so nothing is filed.
 * - `proposed` — no answer yet; its item still blocks.
 * - `no-longer-found` — a later run did not propose it again; listed with its answer, never dropped.
 */
export type DeferredScopeState = "to-file" | "not-filed" | "proposed" | "no-longer-found";

export interface DeferredScopeStatus {
    id: string;
    settles: string;
    state: DeferredScopeState;
    summary: string;
    /** The approver and the link to the approving comment, when approved. */
    approvedBy: { author: string; link: string } | null;
    /** The answer its item carries when that item was answered without approving the proposal. */
    settledBy: { verb: string; author: string; link: string } | null;
}

export function deferredScopeStatus(judgments: Judgments): DeferredScopeStatus[] {
    const parents = new Map<string, Departure | Finding>([...judgments.items, ...judgments.findings].map((x) => [x.id, x]));
    return judgments.deferred.map((ds) => {
        const parentAnswer = parents.get(ds.settles)?.answer ?? null;
        const approved = ds.answer?.verb === "approved" ? ds.answer : null;
        const state: DeferredScopeState = !ds.found ? "no-longer-found" : approved !== null ? "to-file" : parentAnswer !== null ? "not-filed" : "proposed";
        return {
            id: ds.id,
            settles: ds.settles,
            state,
            summary: ds.summary,
            approvedBy: approved === null ? null : { author: approved.author, link: approved.link },
            settledBy: state === "not-filed" && parentAnswer !== null ? { verb: parentAnswer.verb, author: parentAnswer.author, link: parentAnswer.link } : null,
        };
    });
}

/** The key two results are the same under: their kind and what they judge. */
export function resultKey(r: { kind: string; about: string }): string {
    return `${r.kind}:${r.about.trim().replace(/\s+/g, " ").toLowerCase()}`;
}

/** Read one result as a draft or a block writes it; a string names what is wrong with it. */
export function readResult(raw: unknown): Result | string {
    if (!isRecord(raw)) return "is not an object";
    const { kind, about, verdict, files } = raw;
    if (kind !== "criterion" && kind !== "guarantee" && kind !== "metric") return "has no kind of criterion, guarantee or metric (kind)";
    if (!nonEmpty(about)) return "names nothing it judges (about)";
    if (typeof verdict !== "string" || !RESULT_VERDICTS[kind].includes(verdict)) {
        return `has no ${kind} verdict of ${RESULT_VERDICTS[kind].join(", ")} (verdict)`;
    }
    if (!Array.isArray(files) || !files.every((f) => typeof f === "string")) return "has no file list (files)";
    const evidence = raw["evidence"] ?? null;
    if (evidence !== null && !nonEmpty(evidence)) return "carries evidence that is not text (evidence)";
    const mark = raw["mark"] ?? null;
    if (mark !== null && (kind !== "guarantee" || !MARKS.includes(mark as string))) return "carries a mark that is not tested, judged or failing on a guarantee (mark)";
    const extra: { evidence?: string; mark?: EvidenceMark } = { ...(evidence === null ? {} : { evidence: evidence as string }), ...(mark === null ? {} : { mark: mark as EvidenceMark }) };
    if (verdict !== "unconfirmed") return { kind, about, verdict, files: files as string[], ...extra };
    const { looked, confirmBy } = raw;
    if (!nonEmpty(looked)) return "is unconfirmed but does not say where analyze looked, by file or by surface (looked)";
    if (!nonEmpty(confirmBy)) return "is unconfirmed but does not say what would confirm it (confirmBy)";
    return { kind, about, verdict, files: files as string[], looked, confirmBy, ...extra };
}

/** Read a results list, refusing an unreadable entry or two results judging the same thing. */
export function readResults(raw: unknown): Result[] | string {
    if (!Array.isArray(raw)) return "the results are not a list";
    const results: Result[] = [];
    const seen = new Set<string>();
    for (const [i, entry] of raw.entries()) {
        const r = readResult(entry);
        if (typeof r === "string") return `result ${i} ${r}`;
        if (seen.has(resultKey(r))) return `result ${i} judges ${r.kind} ${r.about}, which an earlier result already judges`;
        seen.add(resultKey(r));
        results.push(r);
    }
    return results;
}

const SEVERITIES: readonly string[] = ["critical", "high", "medium", "low"];

function readFinding(raw: Record<string, unknown>): Finding | string {
    const { found, severity, about, summary, files } = raw;
    const answer = raw["answer"] ?? null;
    if (typeof found !== "boolean") return "has no found flag";
    if (typeof severity !== "string" || !SEVERITIES.includes(severity)) return "has no severity of critical, high, medium or low";
    if (!nonEmpty(about)) return "names nothing it judges";
    if (!nonEmpty(summary)) return "says nothing about what is wrong";
    if (!Array.isArray(files) || !files.every((f) => typeof f === "string")) return "has no file list";
    if (answer !== null && !isAnswer(answer)) return "carries an unreadable answer";
    if (answer !== null && severity !== "critical" && severity !== "high") return "is waived, but only a critical or high finding can be";
    const extra = readFixAndLocation(raw);
    if (typeof extra === "string") return extra;
    return {
        id: raw["id"] as string,
        kind: "finding",
        found,
        severity: severity as Finding["severity"],
        about,
        summary,
        files: files as string[],
        answer: answer === null ? null : (answer as unknown as ItemAnswer),
        ...extra,
    };
}

function readDeferred(raw: Record<string, unknown>): DeferredScope | string {
    const { found, settles, summary } = raw;
    const answer = raw["answer"] ?? null;
    if (typeof found !== "boolean") return "has no found flag";
    if (typeof settles !== "string" || splitItemId(settles) === null) return "names no finding or departure it would settle (settles)";
    if (!nonEmpty(summary)) return "says nothing about the scope it defers";
    if (answer !== null && !(isAnswer(answer) && (answer as Record<string, string>)["verb"] === "approved")) return "carries an answer other than an approval";
    return { id: raw["id"] as string, kind: "deferred-scope", found, settles, summary, answer: answer === null ? null : (answer as unknown as ItemAnswer) };
}

function readKeyDecisions(raw: unknown): KeyDecisions | string {
    if (!isRecord(raw)) return "are not an object";
    const { record, stubs } = raw;
    if (!Array.isArray(stubs)) return "carry no list of confirmed stubs";
    const read: ConfirmedStub[] = [];
    for (const [i, s] of stubs.entries()) {
        if (!isRecord(s) || !["path", "choice", "reason", "refuted"].every((k) => nonEmpty(s[k]))) {
            return `name stub ${i} without its path, choice, reason and refuted alternative`;
        }
        read.push({ path: s["path"] as string, choice: s["choice"] as string, reason: s["reason"] as string, refuted: s["refuted"] as string });
    }
    if (record === null || record === undefined) return { record: null, stubs: read };
    if (!isRecord(record) || !nonEmpty(record["digest"])) return "name no record digest";
    const format = record["format"];
    if (format !== "new" && format !== "old" && format !== "neither") return "name no record format of new, old or neither";
    if (!Array.isArray(record["decisions"])) return "carry no list of record decisions";
    const decisions: RecordDecisionRef[] = [];
    for (const [i, d] of record["decisions"].entries()) {
        if (isRecord(d) && nonEmpty(d["id"])) decisions.push({ id: d["id"] });
        else if (isRecord(d) && nonEmpty(d["title"])) decisions.push({ title: d["title"] });
        else return `name record decision ${i} by neither ID nor title`;
    }
    const out: RecordKeyDecisions = { digest: record["digest"], format, decisions };
    if (format === "neither") {
        if (!nonEmpty(record["text"])) return "carry a record in neither format without its text";
        out.text = record["text"];
    }
    return { record: out, stubs: read };
}

function isAnswer(v: unknown): boolean {
    return isRecord(v) && ["verb", "author", "link", "reason"].every((k) => typeof v[k] === "string");
}

const RULE_KINDS: readonly string[] = ["invariant", "guarantee", "decision"];

function readDeparture(raw: Record<string, unknown>): Departure | string {
    const { found, severity, departsFrom, summary, files } = raw;
    // An absent optional part reads as none, the same as an explicit null.
    const stub = raw["stub"] ?? null;
    const supersedes = raw["supersedes"] ?? null;
    const answer = raw["answer"] ?? null;
    if (typeof found !== "boolean") return "has no found flag";
    if (severity !== "critical" && severity !== "high") return "has a severity other than critical or high";
    if (!nonEmpty(departsFrom)) return "names nothing it departs from";
    if (!nonEmpty(summary)) return "says nothing about what the code does";
    if (!Array.isArray(files) || !files.every((f) => typeof f === "string")) return "has no file list";
    if (stub !== null && !(isRecord(stub) && typeof stub["path"] === "string" && nonEmpty(stub["reason"]))) {
        return "carries a stub with no reason";
    }
    if (supersedes !== null && !(isRecord(supersedes) && nonEmpty(supersedes["decision"]) && nonEmpty(supersedes["instead"]))) {
        return "is marked superseding without naming the decision and what the code does instead";
    }
    if (answer !== null && !isAnswer(answer)) return "carries an unreadable answer";
    const extra = readFixAndLocation(raw);
    if (typeof extra === "string") return extra;
    const before = raw["beforeFailing"] ?? null;
    if (before !== null && !(isRecord(before) && (before["severity"] === "critical" || before["severity"] === "high"))) return "carries a beforeFailing without a severity of critical or high";
    const aside = raw["supersededAnswer"] ?? null;
    if (aside !== null && !isAnswer(aside)) return "carries an unreadable superseded answer";
    const rule = raw["rule"] ?? null;
    if (rule !== null && !(isRecord(rule) && RULE_KINDS.includes(rule["kind"] as string) && nonEmpty(rule["text"]) && (rule["url"] === undefined || nonEmpty(rule["url"])))) return "carries a rule without its kind and text (rule)";
    const askedBy = raw["askedBy"] ?? null;
    if (askedBy !== null && !(isRecord(askedBy) && nonEmpty(askedBy["criterion"]) && nonEmpty(askedBy["text"]))) return "carries a criterion that asked for it without its name and text (askedBy)";
    return {
        id: raw["id"] as string,
        kind: "departure",
        found,
        severity,
        departsFrom,
        summary,
        files: files as string[],
        stub: stub === null ? null : { path: (stub as Record<string, string>)["path"], reason: (stub as Record<string, string>)["reason"] },
        supersedes:
            supersedes === null
                ? null
                : { decision: (supersedes as Record<string, string>)["decision"], instead: (supersedes as Record<string, string>)["instead"] },
        answer: answer === null ? null : (answer as unknown as ItemAnswer),
        ...extra,
        ...(rule === null ? {} : { rule: { kind: rule["kind"] as DepartureRule["kind"], text: rule["text"] as string, ...(rule["url"] === undefined ? {} : { url: rule["url"] as string }) } }),
        ...(askedBy === null ? {} : { askedBy: { criterion: askedBy["criterion"] as string, text: askedBy["text"] as string } }),
        ...(before === null ? {} : { beforeFailing: { severity: (before as { severity: "critical" | "high" }).severity } }),
        ...(aside === null ? {} : { supersededAnswer: aside as unknown as ItemAnswer }),
    };
}

/**
 * An item's optional fix and location (epic #923, D3). Absent reads as none, so a block written
 * before they were carried reads the same; a present one must be well formed.
 */
export function readFixAndLocation(raw: Record<string, unknown>): { fix?: string; location?: ItemLocation } | string {
    const out: { fix?: string; location?: ItemLocation } = {};
    const fix = raw["fix"] ?? null;
    if (fix !== null) {
        if (!nonEmpty(fix)) return "carries a fix that is not text (fix)";
        out.fix = fix;
    }
    const location = raw["location"] ?? null;
    if (location !== null) {
        if (!isRecord(location) || !nonEmpty(location["file"]) || typeof location["line"] !== "number" || !Number.isInteger(location["line"]) || location["line"] < 1) {
            return "carries a location without its file and a line from 1 (location)";
        }
        out.location = { file: location["file"], line: location["line"] };
    }
    return out;
}

function isRecord(v: unknown): v is Record<string, unknown> {
    return v !== null && typeof v === "object" && !Array.isArray(v);
}

function nonEmpty(v: unknown): v is string {
    return typeof v === "string" && v.trim().length > 0;
}

function fail(message: string): ParsedJudgments {
    return { ok: false, message };
}

const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === "string");

/** Read a test check, or null when any part of it is unreadable. */
function readTestCheck(raw: unknown): TestCheck | null {
    if (typeof raw !== "object" || raw === null) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r["head"] !== "string" || !["none", "passed", "failed"].includes(r["result"] as string) || typeof r["report"] !== "boolean") return null;
    if (!["ran", "skipped", "reused"].includes(r["reviewer"] as string) || !Array.isArray(r["guarantees"])) return null;
    const guarantees: TestCheckGuarantee[] = [];
    for (const g of r["guarantees"] as unknown[]) {
        if (typeof g !== "object" || g === null) return null;
        const x = g as Record<string, unknown>;
        if (typeof x["id"] !== "string" || !strings(x["passed"]) || !strings(x["failing"]) || !strings(x["files"]) || !Array.isArray(x["rejected"])) return null;
        const rejected = (x["rejected"] as unknown[]).map((e) => e as Record<string, unknown>);
        if (!rejected.every((e) => typeof e?.["name"] === "string" && typeof e?.["reason"] === "string")) return null;
        const fit = x["fit"];
        if (fit !== null && (typeof fit !== "object" || typeof (fit as Record<string, unknown>)["fits"] !== "boolean" || typeof (fit as Record<string, unknown>)["reason"] !== "string")) return null;
        guarantees.push({
            id: x["id"],
            passed: x["passed"],
            failing: x["failing"],
            rejected: rejected.map((e) => ({ name: e["name"] as string, reason: e["reason"] as string })),
            fit: fit === null ? null : { fits: (fit as { fits: boolean }).fits, reason: (fit as { reason: string }).reason },
            files: x["files"],
        });
    }
    const out: TestCheck = { head: r["head"], result: r["result"] as TestCheck["result"], report: r["report"], reviewer: r["reviewer"] as TestCheck["reviewer"], guarantees };
    if (typeof r["note"] === "string") out.note = r["note"];
    // A block from before failingSince, or a lone resultAt, sets nothing aside.
    const since = r["failingSince"];
    if (typeof since === "object" && since !== null && !Array.isArray(since) && Object.values(since).every((v) => typeof v === "string")) out.failingSince = { ...(since as Record<string, string>) };
    return out;
}

/** Read the weakening review's lists, or null when they are not the two lists of entries. */
export function readWeakening(raw: unknown): Weakening | null {
    if (typeof raw !== "object" || raw === null) return null;
    const r = raw as Record<string, unknown>;
    const text = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
    const rec = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
    if (!Array.isArray(r["tests"]) || !Array.isArray(r["suite"])) return null;
    const tests: WeakenedTest[] = [];
    for (const t of r["tests"]) {
        if (!rec(t) || !text(t["file"]) || !text(t["name"]) || !text(t["lost"]) || !text(t["reason"])) return null;
        tests.push({ file: t["file"], name: t["name"], lost: t["lost"], reason: t["reason"] });
    }
    const suite: SuiteWeakening[] = [];
    for (const t of r["suite"]) {
        if (!rec(t) || !text(t["file"]) || !text(t["reason"])) return null;
        suite.push({ file: t["file"], reason: t["reason"] });
    }
    return { tests, suite };
}
