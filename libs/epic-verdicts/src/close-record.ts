/**
 * The close record and the close comment, built from the pull requests' verdicts (epic #830, story
 * #865, decision record #872: D2, D4–D8, D12).
 *
 * Close used to mine the diff, the decision stubs, the engineers' notes and the story-issue
 * comments, and ask the lead why the code departs from the record. Every one of those judgments is
 * now made before the merge and carried in each pull request's verdict (#829). This module reads
 * only the verdicts, the record body and the evidence gate's stamps (G2), and renders the shapes
 * distill already reads, in code rather than from a seeded template (D4):
 *
 * - **Key Decisions** (D5): every decision of the record body whose digest close stamps, in record
 *   order, with its ID, decision, reason and refuted alternative — by title in an old-format
 *   record, and the text the verdict carries for a record in neither format — then each decision
 *   stub a verdict confirmed, once, in the merge order of the first pull request that confirmed it.
 * - **Deviation Rationale** (D6): one bullet per accepted departure per pull request, in merge
 *   order and then ID order, naming what it departs from, the pull request and the departure's ID,
 *   what the code does instead, the accepted reason and who accepted it.
 * - **`analyze:`** (D7): `ran <date> @ <head>` from the completing pull request's verdict, plus
 *   today's revised-record clause when a waiver accepted the revision.
 * - #849's `range`, `story_ranges`, `landed_check` and `waivers` stamps, with each waived critical
 *   or high finding listed with who waived it (D6).
 * - **The record amendment** (D12): one comment from the superseding marks, with a hidden key
 *   naming the epic so a re-run finds it before writing another.
 *
 * Text copied from an answer, a stub, a proposal or the record is made inert first (D8), and the
 * frontmatter and the machine block hold only values close computes. There is no Process Lesson
 * (D14). Given the same verdicts, record body and epic state, the output is the same (G13).
 */

import { parse as parseYaml } from "yaml";
import { CLOSE_STUB_KEY_PREFIX } from "@nexus/delivery-config/stub-key";
import { deferredScopeStatus, guaranteeIdOf, testResultOfMark, testResultText, type Departure, type Judgments, type TestResult } from "@nexus/pr-acceptance/judgments-block";
import { recordSections, type SectionDecision } from "@nexus/scope-razor/record";
import { MAINTAINER_ASSOCIATIONS } from "@nexus/pr-acceptance/receipt-blocks";
import { sameRepo } from "@nexus/workspace/issue-ref";
import { escapeRegExp } from "@nexus/workspace/regexp";
import { type AppliedWaiver, type CloseRanges, type PrLandedCheck } from "./close-ranges.js";
import { inertLines, inertText } from "./close-text.js";
import { issuesRepoPath, sameIssuesRepo } from "./verdict-repos.js";

/** The marker distill's range reader and its recovery anchor the close comment's machine block to. */
export const CLOSE_RECORD_MARKER = "<!-- nexus:close-record -->";

/**
 * The close-record marker alone on its line, as close and the older model-written close wrote it,
 * indented up to three spaces (inside `<details>`, say). A quoted copy (a line starting with `>`), one
 * indented four spaces or a tab (a Markdown code block), and one with prose after it are not it.
 */
const OWN_MARKER_RE = new RegExp(`^ {0,3}${escapeRegExp(CLOSE_RECORD_MARKER)}[ \\t]*$`);

/**
 * The lines that hold the comment's own marker: OWN_MARKER_RE's, outside any fenced code block
 * (``` or ~~~), where Markdown shows a marker as an example rather than the comment's own.
 */
export function ownMarkerLines(lines: readonly string[]): number[] {
    const out: number[] = [];
    let fence: { char: string; len: number } | null = null;
    lines.forEach((line, i) => {
        const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (fence !== null) {
            if (f !== null && f[1][0] === fence.char && f[1].length >= fence.len && f[2].trim() === "") fence = null;
            return;
        }
        // A backtick fence's info string cannot hold a backtick; such a line is inline code, not a fence.
        if (f !== null && !(f[1][0] === "`" && f[2].includes("`"))) fence = { char: f[1][0], len: f[1].length };
        else if (OWN_MARKER_RE.test(line)) out.push(i);
    });
    return out;
}

/**
 * Where the comment's machine block is: the first own marker line with a yaml fence right below it,
 * so a bare marker above it, or a copy in a quote or a code block, is passed over. The fence may be
 * indented as the marker may (up to three spaces, inside a list or `<details>`); `indent` is its
 * indent and `end` its closing fence's line, or -1 when the block is never closed. Close reads this
 * block and recovery re-stamps it.
 */
export function machineBlockAt(lines: readonly string[]): { marker: number; indent: string; end: number } | undefined {
    for (const marker of ownMarkerLines(lines)) {
        const open = /^( {0,3})```ya?ml[ \t]*$/.exec(lines[marker + 1] ?? "");
        if (open === null) continue;
        const end = lines.findIndex((l, j) => j > marker + 1 && /^ {0,3}```/.test(l));
        return { marker, indent: open[1], end };
    }
    return undefined;
}

/** What opens the hidden key a record amendment carries. */
export const AMENDMENT_KEY_PREFIX = "<!-- nexus:close-amendment ";

/** One merged pull request's verdict, as far as close writes from it. */
export interface CloseVerdict {
    repo: string;
    pr: number;
    /** The verdict block's `date` and analyzed `head`. */
    date: string;
    head: string;
    /** The record digest the verdict was judged against, or null in degraded mode. */
    recordHash: string | null;
    judgments: Judgments;
}

/** The decision record as close stamps it: the current body and the digest close writes as `record_hash`. */
export interface CloseRecordSource {
    number: number;
    body: string;
    digest: string;
}

export interface CloseContentInput {
    epic: number;
    title: string;
    /** The epic's feature name, for the `feature:` key. */
    feature: string;
    /** The epic's feature path, for a stub's body. */
    featurePath: string;
    /** The feature issue the epic names, as `#N`, when the repository opted in (decision record #1049, D8). */
    featureIssue?: string;
    date: string;
    /** The release that wrote the record, or null when unresolved (the key is then omitted). */
    nexusVersion: string | null;
    issuesRepo: string;
    /** The repository close runs in, where the close record is committed. */
    codeRepo: string;
    record: CloseRecordSource | null;
    /** Every merged claiming pull request's verdict, in merge order. */
    verdicts: CloseVerdict[];
    ranges: Pick<CloseRanges, "range" | "stories" | "landed" | "waivers">;
    /** Stories waived as shipping without a pull request of their own, with the waiver comment's date (D10). */
    waivedStories?: { story: number; date: string }[];
}

export type KeyDecision =
    | { kind: "record"; record: number; id: string | undefined; title: string; decision: string | undefined; why: string | undefined; refuted: string[] }
    | { kind: "record-whole"; record: number; text: string }
    | { kind: "stub"; choice: string; reason: string; refuted: string; confirmedBy: string };

export interface DeviationEntry {
    repo: string;
    pr: number;
    id: string;
    /** What it departs from, with the record issue (or the epic's description) named. */
    baseline: string;
    instead: string;
    reason: string;
    /** `@login (link)`, or "the record revision". */
    acceptedBy: string;
}

export interface WaivedFinding {
    repo: string;
    pr: number;
    id: string;
    severity: string;
    about: string;
    author: string;
    link: string;
    reason: string;
}

export interface SupersededDecision {
    repo: string;
    pr: number;
    id: string;
    /** The decision's text from the record body, or the name the mark gives when the body has no match. */
    decision: string;
    instead: string;
    why: string;
    acceptedBy: string;
}

export interface ApprovedProposal {
    repo: string;
    pr: number;
    id: string;
    summary: string;
    approver: string;
    link: string;
}

export interface CloseContent {
    epic: number;
    title: string;
    feature: string;
    featurePath: string;
    featureIssue?: string;
    date: string;
    nexusVersion: string | null;
    issuesRepo: string;
    codeRepo: string;
    record: { number: number; digest: string } | null;
    analyze: string;
    /** The `analyze:` value, when a waiver accepted a revised record: the comment's Conformance line. */
    conformance: string | null;
    ranges: CloseContentInput["ranges"];
    keyDecisions: KeyDecision[];
    deviations: DeviationEntry[];
    waivedFindings: WaivedFinding[];
    superseded: SupersededDecision[];
    approved: ApprovedProposal[];
    waivedStories: { story: number; date: string }[];
    /** Things the run reports but that change nothing it writes. */
    notes: string[];
    /**
     * One test result per record guarantee (epic #1272, D6), from the newest verdict that covered
     * it, and nothing shown when none did. Empty when the record lists no guarantees (an old-format
     * record, a body in neither format, or no record), so no section is written.
     */
    evidence: Array<{ id: string; result: TestResult }>;
}

/**
 * Each guarantee's test result from the newest verdict that covered it, else nothing shown (D6).
 * A verdict written before epic #1272 carries a grade instead: tested reads as passed, failing as
 * failed and judged as nothing shown. Close never refuses on a result (G17).
 */
export function guaranteeEvidence(ids: readonly string[], verdicts: readonly CloseVerdict[]): Array<{ id: string; result: TestResult }> {
    return [...new Set(ids)].map((id) => {
        for (const v of [...verdicts].reverse()) {
            const fact = (v.judgments.testResults ?? []).find((x) => x.guarantee === id);
            if (fact !== undefined) return { id, result: fact.result };
            const r = (v.judgments.results ?? []).find((x) => x.kind === "guarantee" && guaranteeIdOf(x.about) === id && x.mark !== undefined);
            if (r?.mark !== undefined) return { id, result: testResultOfMark(r.mark) };
        }
        return { id, result: "none" as const };
    });
}

function evidenceLines(c: CloseContent): string[] {
    return c.evidence.map((e) => `- ${e.id} — ${testResultText(e.result)}`);
}

const norm = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();
const idNumber = (id: string): number => Number(/\d+$/.exec(id)?.[0] ?? 0);
const prRef = (p: { repo: string; pr: number }): string => `${p.repo}#${p.pr}`;

function acceptedBy(answer: { author: string; link: string }): string {
    if (answer.author === "" && answer.link === "") return "the record revision";
    return answer.link === "" ? `@${answer.author}` : `@${answer.author || "unknown"} (${answer.link})`;
}

/** The text a record decision named by a mark or a verdict resolves to in the record body. */
function findDecision(decisions: SectionDecision[], format: string, name: string): SectionDecision | undefined {
    return format === "new" ? decisions.find((d) => d.id === name.trim()) : decisions.find((d) => norm(d.title) === norm(name));
}

/** Assemble everything close writes, in memory, from the verdicts, the record body and the gate's stamps. */
export function assembleCloseContent(input: CloseContentInput): CloseContent {
    const notes: string[] = [];
    const sections = input.record === null ? null : recordSections(input.record.body);
    const keyDecisions: KeyDecision[] = [];

    // Key Decisions, part one: the record's own decisions, from the body close stamps (D5).
    if (input.record !== null && sections !== null) {
        const n = input.record.number;
        if (sections.format === "neither") {
            const carried = [...input.verdicts].reverse().map((v) => v.judgments.keyDecisions?.record).find((r) => r?.format === "neither" && r.text !== undefined);
            keyDecisions.push({ kind: "record-whole", record: n, text: carried?.text ?? input.record.body });
        } else {
            for (const v of input.verdicts) {
                for (const ref of v.judgments.keyDecisions?.record?.decisions ?? []) {
                    const name = "id" in ref ? ref.id : ref.title;
                    if (findDecision(sections.decisions, sections.format, name) === undefined) {
                        const note = `The verdict on ${prRef(v)} names record decision "${inertText(name)}", which the current body of record #${n} does not carry; Key Decisions lists the body's decisions.`;
                        if (!notes.includes(note)) notes.push(note);
                    }
                }
            }
            for (const d of sections.decisions) {
                keyDecisions.push({ kind: "record", record: n, id: d.id, title: d.title, decision: d.decision, why: d.why, refuted: d.refutedAlternatives });
            }
        }
    }

    // Part two: each confirmed stub once, by its own identity, first confirmation first.
    const stubsSeen = new Set<string>();
    for (const v of input.verdicts) {
        for (const s of v.judgments.keyDecisions?.stubs ?? []) {
            const key = `${s.path}\u0000${norm(s.choice)}`;
            if (stubsSeen.has(key)) continue;
            stubsSeen.add(key);
            keyDecisions.push({ kind: "stub", choice: s.choice, reason: s.reason, refuted: s.refuted, confirmedBy: prRef(v) });
        }
    }

    const deviations: DeviationEntry[] = [];
    const superseded: SupersededDecision[] = [];
    const waivedFindings: WaivedFinding[] = [];
    const approved: ApprovedProposal[] = [];
    for (const v of input.verdicts) {
        const accepted = v.judgments.items
            .filter((d): d is Departure & { answer: NonNullable<Departure["answer"]> } => d.found && d.answer?.verb === "accepted")
            .sort((a, b) => idNumber(a.id) - idNumber(b.id));
        for (const d of accepted) {
            const baseline = input.record === null ? `the epic's description (#${input.epic}), ${d.departsFrom}` : `record #${input.record.number} ${d.departsFrom}`;
            const by = acceptedBy(d.answer);
            deviations.push({ repo: v.repo, pr: v.pr, id: d.id, baseline, instead: d.summary, reason: d.answer.reason, acceptedBy: by });
            if (d.supersedes !== null && sections !== null) {
                const found = findDecision(sections.decisions, sections.format, d.supersedes.decision);
                const text =
                    found === undefined
                        ? d.supersedes.decision
                        : `${found.id === undefined ? found.title : `${found.id} — ${found.title}`}${found.decision === undefined ? "" : `: ${found.decision}`}`;
                superseded.push({ repo: v.repo, pr: v.pr, id: d.id, decision: text, instead: d.supersedes.instead, why: d.answer.reason, acceptedBy: by });
            }
        }
        for (const f of [...v.judgments.findings].sort((a, b) => idNumber(a.id) - idNumber(b.id))) {
            if (!f.found || f.answer?.verb !== "waived" || (f.severity !== "critical" && f.severity !== "high")) continue;
            waivedFindings.push({ repo: v.repo, pr: v.pr, id: f.id, severity: f.severity, about: f.about, author: f.answer.author, link: f.answer.link, reason: f.answer.reason });
        }
        for (const s of deferredScopeStatus(v.judgments).sort((a, b) => idNumber(a.id) - idNumber(b.id))) {
            if (s.state !== "to-file" || s.approvedBy === null) continue;
            approved.push({ repo: v.repo, pr: v.pr, id: s.id, summary: s.summary, approver: s.approvedBy.author, link: s.approvedBy.link });
        }
    }

    // `analyze:` keeps today's grammar, from the completing pull request (D7).
    const completing = input.verdicts[input.verdicts.length - 1];
    let analyze = completing === undefined ? "not recorded" : `ran ${completing.date} @ ${completing.head}`;
    let conformance: string | null = null;
    if (completing !== undefined && input.record !== null) {
        const waiver = input.ranges.waivers.find(
            (w): w is Extract<AppliedWaiver, { cause: "record-revised" }> => w.cause === "record-revised" && w.pr === completing.pr && sameRepo(w.repo, completing.repo),
        );
        if (waiver !== undefined) {
            analyze +=
                `; stale — record #${input.record.number} revised since analysis (${completing.recordHash ?? "none"} → ${waiver.digest}); ` +
                `waived ${waiver.at.slice(0, 10)} by @${waiver.author || "unknown"}`;
            conformance = analyze;
        }
    }

    return {
        epic: input.epic,
        title: input.title,
        feature: input.feature,
        featurePath: input.featurePath,
        ...(input.featureIssue ? { featureIssue: input.featureIssue } : {}),
        date: input.date,
        nexusVersion: input.nexusVersion,
        issuesRepo: input.issuesRepo,
        codeRepo: input.codeRepo,
        record: input.record === null ? null : { number: input.record.number, digest: input.record.digest },
        analyze,
        conformance,
        ranges: input.ranges,
        keyDecisions,
        deviations,
        waivedFindings,
        superseded,
        approved,
        waivedStories: input.waivedStories ?? [],
        notes,
        evidence: guaranteeEvidence(sections === null ? [] : sections.guarantees.flatMap((g) => g.id ?? []), input.verdicts),
    };
}

/** The key a proposal's stub number is looked up under: its pull request and its ID. */
export function proposalKey(p: { repo: string; pr: number; id: string }): string {
    return `${p.repo.toLowerCase()}#${p.pr} ${p.id}`;
}

// ---------------------------------------------------------------------------------------------
// Rendering. Every copied string goes through inertText or inertLines; every YAML value is computed.
// ---------------------------------------------------------------------------------------------

/** A YAML scalar: plain when it is plainly safe, else double-quoted (JSON is valid YAML). */
export function scalar(s: string): string {
    return /^[A-Za-z0-9][A-Za-z0-9 ._/@+-]*$/.test(s) && !/ $/.test(s) ? s : JSON.stringify(s);
}

/** A story number as the stamps write it: bare when the issues live where the record is committed. */
function storyRef(c: CloseContent, story: number): string {
    return JSON.stringify(sameRepo(c.issuesRepo, c.codeRepo) ? `#${story}` : `${c.issuesRepo}#${story}`);
}

function flow(entries: Array<[string, string]>): string {
    return `{ ${entries.map(([k, v]) => `${k}: ${v}`).join(", ")} }`;
}

function landedEntry(p: PrLandedCheck): string {
    const head: Array<[string, string]> = [
        ["repo", scalar(p.repo)],
        ["pr", String(p.pr)],
        ["result", p.result],
    ];
    if (p.result === "changed") head.push(["files", `[${p.files.filter((f) => f.status === "changed").map((f) => scalar(f.path)).join(", ")}]`]);
    if (p.result === "not-checked") head.push(["reason", p.reason]);
    return flow(head);
}

function waiverEntries(c: CloseContent): string[] {
    const out: string[] = [];
    for (const w of c.ranges.waivers) {
        const e: Array<[string, string]> = [
            ["repo", scalar(w.repo)],
            ["pr", String(w.pr)],
            ["cause", w.cause],
        ];
        if (w.cause === "landed-change") e.push(["files", `[${w.files.map(scalar).join(", ")}]`]);
        else e.push(["record", JSON.stringify(`#${w.record}`)], ["digest", scalar(w.digest)]);
        e.push(["author", scalar(w.author || "unknown")], ["url", scalar(w.url)], ["stories", `[${w.stories.map((s) => storyRef(c, s)).join(", ")}]`]);
        out.push(flow(e));
    }
    for (const f of c.waivedFindings) {
        out.push(
            flow([
                ["repo", scalar(f.repo)],
                ["pr", String(f.pr)],
                ["cause", "finding"],
                ["id", f.id],
                ["severity", f.severity],
                ["author", scalar(f.author || "unknown")],
                ["url", scalar(f.link)],
            ]),
        );
    }
    return out;
}

/** The stamps the record's frontmatter and the comment's machine block share, entry for entry. */
function stampLines(c: CloseContent): string[] {
    const lines: string[] = [];
    if (c.ranges.range.length === 0) lines.push("range: []");
    else {
        lines.push("range:");
        for (const r of c.ranges.range) lines.push(`  - repo: ${scalar(r.repo)}`, `    pr: ${r.pr}`, `    base: ${r.base}`, `    head: ${r.head}`);
    }
    if (c.ranges.stories.length === 0) lines.push("story_ranges: []");
    else {
        lines.push("story_ranges:");
        for (const s of c.ranges.stories) {
            lines.push(`  - story: ${storyRef(c, s.story)}`);
            if (s.ranges.length === 0) {
                lines.push("    ranges: []");
                continue;
            }
            lines.push("    ranges:");
            for (const r of s.ranges) {
                lines.push(
                    `      - ${
                        r.source === "no-range"
                            ? flow([["repo", scalar(r.repo)], ["pr", String(r.pr)], ["range", "none"]])
                            : flow([["repo", scalar(r.repo)], ["pr", String(r.pr)], ["base", r.base], ["head", r.head]])
                    }`,
                );
            }
        }
    }
    if (c.ranges.landed.length === 0) lines.push("landed_check: []");
    else {
        lines.push("landed_check:");
        for (const s of c.ranges.landed) {
            lines.push(`  - story: ${storyRef(c, s.story)}`, `    result: ${s.result}`);
            lines.push(s.prs.length === 0 ? "    prs: []" : "    prs:");
            for (const p of s.prs) lines.push(`      - ${landedEntry(p)}`);
        }
    }
    const waivers = waiverEntries(c);
    if (waivers.length > 0) lines.push("waivers:", ...waivers.map((w) => `  - ${w}`));
    return lines;
}

function keyDecisionLines(d: KeyDecision): string[] {
    const t = inertText;
    if (d.kind === "record-whole") {
        return [`- **Decision record #${d.record}, read whole (its headings match neither format):**`, ...inertLines(d.text).map((l) => (l === "" ? "  >" : `  > ${l}`))];
    }
    if (d.kind === "stub") {
        return [`- **${t(d.choice)}** (a decision stub the verdict on ${d.confirmedBy} confirmed). **Why:** ${t(d.reason)} **Refuted alternative:** ${t(d.refuted)}`];
    }
    const name = d.id === undefined ? t(d.title) : `${d.id} — ${t(d.title)}`;
    const parts = [`- **${name} (#${d.record}).**`];
    if (d.decision !== undefined) parts.push(t(d.decision));
    if (d.why !== undefined) parts.push(`**Why:** ${t(d.why)}`);
    parts.push(`**Refuted alternative:** ${d.refuted.length === 0 ? "none" : d.refuted.map(t).join("; ")}`);
    return [parts.join(" ")];
}

function deviationLine(d: DeviationEntry): string {
    return `- **Departs from ${inertText(d.baseline)} — ${d.repo}#${d.pr} ${d.id}.** ${inertText(d.instead)} **Why:** ${inertText(d.reason)} **Accepted by:** ${d.acceptedBy}`;
}

/** The Key Decisions bullets, the same on the record and the comment (G9). */
export function renderKeyDecisions(c: CloseContent): string[] {
    return c.keyDecisions.length === 0 ? ["none"] : c.keyDecisions.flatMap(keyDecisionLines);
}

/** The Deviation Rationale bullets, the same on the record and the comment (G9); empty when none. */
export function renderDeviationRationale(c: CloseContent): string[] {
    return c.deviations.map(deviationLine);
}

function deferredLines(c: CloseContent, stubs: ReadonlyMap<string, number>, arrow: string): string[] {
    return c.approved.map((p) => {
        const n = stubs.get(proposalKey(p));
        return n === undefined
            ? `- ${arrow}not yet filed — ${inertText(p.summary)} (approved by @${p.approver || "unknown"} on ${p.repo}#${p.pr} ${p.id})`
            : `- ${arrow}#${n} — ${inertText(p.summary)}`;
    });
}

/**
 * The close record, `close-record.md`. `stubs` maps each approved proposal's {@link proposalKey}
 * to the stub issue filed for it; an approved proposal with no number yet is named as not filed.
 */
export function renderCloseRecord(c: CloseContent, stubs: ReadonlyMap<string, number> = new Map()): string {
    const fm: string[] = [
        "---",
        `title: ${JSON.stringify(`Close Record: ${inertText(c.title)}`)}`,
        `epic: ${JSON.stringify(`#${c.epic}`)}`,
        `feature: ${JSON.stringify(inertText(c.feature))}`,
        `date: ${c.date}`,
    ];
    if (c.nexusVersion !== null) fm.push(`nexus_version: ${scalar(c.nexusVersion)}`);
    if (!sameRepo(c.issuesRepo, c.codeRepo)) fm.push(`issues_repo: ${scalar(c.issuesRepo)}`);
    fm.push(`analyze: ${scalar(c.analyze)}`);
    if (c.record !== null) fm.push(`record: ${JSON.stringify(`#${c.record.number}`)}`, `record_hash: ${c.record.digest}`);
    fm.push(...stampLines(c), "---");

    const deviations = renderDeviationRationale(c);
    const deferred = deferredLines(c, stubs, "");
    const body: string[] = [
        "",
        `# Close Record: ${inertText(c.title)}`,
        "",
        "## Key Decisions",
        "",
        ...renderKeyDecisions(c),
        "",
        "## Deviation Rationale",
        "",
        ...(deviations.length === 0 ? ["none"] : deviations),
        "",
        ...(c.evidence.length === 0 ? [] : ["## Named-Test Results", "", ...evidenceLines(c), ""]),
        "## Waived Stories",
        "",
        ...(c.waivedStories.length === 0 ? ["none"] : c.waivedStories.map((w) => `- #${w.story} — waived ${w.date}`)),
        "",
        "## Deferred Scope",
        "",
        ...(deferred.length === 0 ? ["none"] : ["Deferred items filed as epic stub issues:", "", ...deferred]),
        "",
    ];
    return [...fm, ...body].join("\n");
}

function waiverStatement(c: CloseContent): string[] {
    const lines: string[] = [];
    for (const w of c.ranges.waivers) {
        const what = w.cause === "landed-change" ? `(${w.files.join(", ")})` : `(record #${w.record} at ${w.digest})`;
        lines.push(`- ${w.repo}#${w.pr} ${w.cause} ${what} by @${w.author || "unknown"}, ${w.url}${w.reason ? `: ${inertText(w.reason)}` : ""}`);
    }
    for (const f of c.waivedFindings) {
        lines.push(`- ${f.repo}#${f.pr} finding ${f.id} (${f.severity}: ${inertText(f.about)}) waived by @${f.author || "unknown"}, ${f.link}: ${inertText(f.reason)}`);
    }
    return lines;
}

/**
 * The close comment posted on the epic issue (G47): the prose inline, in full, then the
 * marker-anchored machine block distill's recovery reads. It links nothing under the queue.
 */
export function renderCloseComment(c: CloseContent, stubs: ReadonlyMap<string, number> = new Map()): string {
    const out: string[] = ["## Close Record", "", "Epic closed. Durable record below — the ephemeral `close-record.md` is hand-off only.", ""];
    if (c.record !== null) out.push(`Decision record: #${c.record.number} @ \`${c.record.digest}\``, "");
    if (c.conformance !== null) out.push(`Conformance: ${c.conformance}`, "");
    const waivers = waiverStatement(c);
    if (waivers.length > 0) out.push("Waivers applied:", "", ...waivers, "");
    out.push("### Key Decisions", "", ...renderKeyDecisions(c), "");
    const deviations = renderDeviationRationale(c);
    if (deviations.length > 0) out.push("### Deviation Rationale", "", ...deviations, "");
    if (c.evidence.length > 0) out.push("### Named-Test Results", "", ...evidenceLines(c), "");
    const deferred = deferredLines(c, stubs, "Deferred scope → ");
    if (deferred.length > 0) out.push("### Pointers (durable)", "", ...deferred, "");

    const block: string[] = [`epic: ${JSON.stringify(`#${c.epic}`)}`];
    if (c.nexusVersion !== null) block.push(`nexus_version: ${scalar(c.nexusVersion)}`);
    block.push(`issues_repo: ${scalar(c.issuesRepo)}`, `date: ${c.date}`);
    if (c.record !== null) block.push(`record: ${JSON.stringify(`#${c.record.number}`)}`, `record_hash: ${c.record.digest}`);
    block.push(`analyze: ${scalar(c.analyze)}`, ...stampLines(c));
    out.push(CLOSE_RECORD_MARKER, "```yaml", ...block, "```", "");
    return out.join("\n");
}

/** The hidden key a record amendment for this epic carries, which find-before-write looks for. */
export function amendmentKey(issuesRepo: string, epic: number): string {
    // owner/repo, whatever host the issues repository states, so the key reads the same across forms.
    return `${AMENDMENT_KEY_PREFIX}epic: ${issuesRepoPath(issuesRepo).toLowerCase()}#${epic} -->`;
}

/**
 * The amendment comment on the record issue (D12, G28): one bullet per superseded decision, with
 * what shipped instead and why. Null when no departure is marked superseding: nothing is posted.
 */
export function renderRecordAmendment(c: CloseContent): string | null {
    if (c.superseded.length === 0 || c.record === null) return null;
    const prs = [...new Set(c.superseded.map(prRef))];
    return [
        `## Amended at close — ${c.superseded.length} decision(s) superseded`,
        "",
        `\`nexus close\` read these from the analyze verdicts on ${prs.join(", ")}, which judged the shipped code against this record. ` +
            "The record body stands as approved; this comment is the correction, not a re-decision.",
        "",
        ...c.superseded.map(
            (s) => `- **${inertText(s.decision)}** → **shipped:** ${inertText(s.instead)}. ${inertText(s.why)} (${s.repo}#${s.pr} ${s.id}, accepted by ${s.acceptedBy})`,
        ),
        "",
        amendmentKey(c.issuesRepo, c.epic),
        "",
    ].join("\n");
}

/** The hidden key a deferred-scope stub carries: its epic, pull request and proposal. */
export function stubKey(c: Pick<CloseContent, "issuesRepo" | "epic">, p: Pick<ApprovedProposal, "repo" | "pr" | "id">): string {
    return `${CLOSE_STUB_KEY_PREFIX}epic: ${issuesRepoPath(c.issuesRepo).toLowerCase()}#${c.epic} pr: ${p.repo.toLowerCase()}#${p.pr} proposal: ${p.id} -->`;
}

/** Whether `body` carries the amendment key for `epic`, naming the issues repository in any written form. */
export function carriesAmendmentKey(body: string, issuesRepo: string, epic: number): boolean {
    const re = new RegExp(`${escapeRegExp(AMENDMENT_KEY_PREFIX)}epic: (\\S+)#${epic} -->`, "g");
    return [...body.matchAll(re)].some((m) => sameIssuesRepo(m[1], issuesRepo));
}

/** Whether `body` carries the stub key for a proposal, naming the issues repository in any written form. */
export function carriesStubKey(body: string, c: Pick<CloseContent, "issuesRepo" | "epic">, p: Pick<ApprovedProposal, "repo" | "pr" | "id">): boolean {
    const re = new RegExp(`${escapeRegExp(CLOSE_STUB_KEY_PREFIX)}epic: (\\S+)#${c.epic} pr: (\\S+)#${p.pr} proposal: ${escapeRegExp(p.id)} -->`, "g");
    // The issues repository by owner and name; the pull request's code repository by sameRepo, which
    // keeps two stated hosts apart (two members can share an owner/name on different forges).
    return [...body.matchAll(re)].some((m) => sameIssuesRepo(m[1], c.issuesRepo) && sameRepo(m[2], p.repo));
}

/**
 * The title and body of the stub an approved proposal is filed as (D9): its goal,
 * the feature path, its provenance and its key. No estimate and no ordering; planning sizes it.
 */
export function renderDeferredStub(c: CloseContent, p: ApprovedProposal): { title: string; body: string } {
    const goal = inertText(p.summary);
    return {
        title: goal,
        body: [
            goal,
            "",
            "## Meta",
            "",
            `- **feature:** ${inertText(c.featurePath)}`,
            ...(c.featureIssue ? [`- **feature issue:** ${inertText(c.featureIssue)}`] : []),
            `- **source:** deferred from epic ${inertText(c.title)} (#${c.epic}) (${c.date}): ${p.repo}#${p.pr} ${p.id}, approved by @${p.approver || "unknown"} (${p.link})`,
            "",
            stubKey(c, p),
            "",
        ].join("\n"),
    };
}

/** The machine block of a close comment, parsed: null when it carries none that reads. */
export function machineBlock(comment: string): Record<string, unknown> | null {
    // `\r\n` too: a comment edited in the platform's web editor is saved with it.
    const lines = comment.split(/\r?\n/);
    const at = machineBlockAt(lines);
    if (at === undefined || at.end < 0) return null;
    // An indented block's lines carry the fence's indent, which is not part of the YAML.
    const body = lines.slice(at.marker + 2, at.end).map((l) => (l.startsWith(at.indent) ? l.slice(at.indent.length) : l));
    try {
        const doc: unknown = parseYaml(body.join("\n"));
        return doc !== null && typeof doc === "object" && !Array.isArray(doc) ? (doc as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

export function recordNumber(v: unknown): number | null {
    const m = /^#?(\d+)$/.exec(String(v ?? "").trim());
    return m === null ? null : Number(m[1]);
}

/** Whether a comment's author can speak for the repository: the one trust rule close's readers apply. */
export function trustedComment(c: { authorAssociation: string }): boolean {
    return MAINTAINER_ASSOCIATIONS.includes(c.authorAssociation.toUpperCase());
}

/** What an epic's comments say about its own close: the close to resume from, or that one cannot be read. */
export type EpicCloseComment = { found: "own"; body: string; block: Record<string, unknown> } | { found: "unreadable"; why: string } | { found: "none" };

/**
 * The epic's own close comment, the one close resumes from and recovery re-stamps: the newest from
 * an author who can speak for the repository, with the marker opening a line (a quoted copy's does
 * not), whose machine block stamps this epic and, where it names one, this issues repository.
 * Another epic's close comment, or one whose block stamps no epic number, is passed over.
 * `unreadable` is the newest trusted, unquoted marker whose block does not parse, or that stamps
 * this epic in another issues repository (a renamed repository, or a copy), when it is newer than
 * any own one: neither a close to resume from nor proof that none happened, so the caller stops and
 * names why rather than act on an older one.
 */
export function findEpicCloseComment(comments: readonly { body: string; authorAssociation: string }[], epic: number, issuesRepo: string): EpicCloseComment {
    for (const c of [...comments].reverse()) {
        if (!trustedComment(c) || ownMarkerLines(c.body.split(/\r?\n/)).length === 0) continue;
        const block = machineBlock(c.body);
        if (block === null) return { found: "unreadable", why: "its machine block does not read" };
        // A block that stamps no epic number (a template left unfilled, or a hand edit that left
        // `#` unquoted, which YAML reads as a comment; every close template quoted it) can be
        // neither resumed from nor passed over safely; another epic's is passed over.
        const stamped = recordNumber(block["epic"]);
        if (stamped === null) return { found: "unreadable", why: 'its machine block names no epic (it needs epic: "#<N>")' };
        if (stamped !== epic) continue;
        const repo = block["issues_repo"];
        if (typeof repo === "string" && !sameIssuesRepo(repo, issuesRepo)) return { found: "unreadable", why: `it stamps epic #${epic} of ${repo}, not of ${issuesRepo}` };
        return { found: "own", body: c.body, block };
    }
    return { found: "none" };
}


/** The merged pull requests a close stamped, in merge order: the range, then any with no range of its own. */
export function stampedPrs(block: Record<string, unknown>): { prs: { repo: string; pr: number }[]; unnamed: number } {
    const out: { repo: string; pr: number }[] = [];
    const seen = new Set<string>();
    let unnamed = 0;
    const add = (e: unknown): void => {
        if (e === null || typeof e !== "object") return;
        const rec = e as Record<string, unknown>;
        const repo = typeof rec["repo"] === "string" ? rec["repo"] : "";
        const pr = typeof rec["pr"] === "number" ? rec["pr"] : null;
        if (pr === null || repo === "") {
            unnamed += 1;
            return;
        }
        const key = `${repo.toLowerCase()}#${pr}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ repo, pr });
    };
    for (const e of Array.isArray(block["range"]) ? block["range"] : []) add(e);
    for (const s of Array.isArray(block["story_ranges"]) ? block["story_ranges"] : []) {
        const ranges = s !== null && typeof s === "object" ? (s as Record<string, unknown>)["ranges"] : undefined;
        for (const e of Array.isArray(ranges) ? ranges : []) add(e);
    }
    return { prs: out, unnamed };
}
