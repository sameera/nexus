/**
 * The serves statement and its check (epic #1096, story #1203; decisions D1, D2 and D3).
 *
 * When an epic's criteria carry IDs, every guarantee of a drafted record ends with one sentence:
 * `Serves: 1203:AC1, 1203:AC2.` or `Serves: none.` It sits before the closing decision citation,
 * so a release that reads a guarantee's decisions from that closing parenthetical reads the same
 * decisions with or without it. The check here reads every statement against the live criteria of
 * the epic's stories and reports each guarantee at fault. Fetching the stories is the caller's.
 */

import { stripLabels } from "./labels.js";
import { readStoryCriteria } from "./criterion-ids.js";
import { readRecord, recordSections, type SectionGuarantee } from "./record.js";

/** What a guarantee's text says about the criteria it serves. */
export type ServesReading =
    | { kind: "absent" }
    | { kind: "none" }
    | { kind: "refs"; refs: QualifiedRef[] }
    | { kind: "malformed"; reason: string };

/** A criterion cited as `<story>:AC<k>`. */
export interface QualifiedRef {
    story: number;
    id: number;
    text: string;
}

const STATEMENT: RegExp = /\bServes:/gi;
const WELL_FORMED: RegExp = /\bServes:[ \t]*([^.]*)\.(?<rest>.*)$/i;
const REF: RegExp = /^(\d+):AC(\d+)$/;
const CLOSING_CITATION: RegExp = /^[ \t]*(?:\((?:D\d+)(?:[ \t]*,[ \t]*D\d+)*\)\.?)?[ \t]*$/;
/** A decision ID inside brackets, however the citation is worded: `(D2)`, `(D2 and D3)`, `(see D2)`. */
const BRACKETED_DECISION = /[([][^()[\]]*\bD\d+\b/;

/** Read the serves statement out of a guarantee's text (marker, ID and labels already removed or not). */
export function readServes(guaranteeText: string): ServesReading {
    const text: string = stripLabels(guaranteeText);
    const count: number = [...text.matchAll(STATEMENT)].length;
    if (count === 0) return { kind: "absent" };
    if (count > 1) return { kind: "malformed", reason: "it carries more than one serves statement" };
    const start: number = text.search(STATEMENT);
    const match: RegExpMatchArray | null = text.slice(start).match(WELL_FORMED);
    if (match === null) return { kind: "malformed", reason: "the statement does not end with a full stop" };
    const rest: string = match.groups?.["rest"] ?? "";
    if (!CLOSING_CITATION.test(rest)) return { kind: "malformed", reason: "text follows the statement other than the closing decision citation" };
    const tokens: string[] = match[1].split(",").map((t: string) => t.trim());
    if (tokens.length === 1 && /^none$/i.test(tokens[0])) return { kind: "none" };
    if (tokens.some((t: string) => /^none$/i.test(t))) return { kind: "malformed", reason: "it gives both none and criteria" };
    const refs: QualifiedRef[] = [];
    for (const token of tokens) {
        const ref: RegExpMatchArray | null = token.match(REF);
        if (ref === null) {
            return { kind: "malformed", reason: token === "" ? "a criterion reference is empty" : `"${token}" is not a reference of the form <story>:AC<k>, with the story's issue number in front` };
        }
        refs.push({ story: Number(ref[1]), id: Number(ref[2]), text: token });
    }
    return { kind: "refs", refs };
}

/**
 * Whether a record was filed after this change (D3). Only an approval-first record can be: it
 * carries at least one well-formed serves statement, or no guarantee at all. The decision rests on
 * the visible text, never on a marker.
 */
export function isCitingRecord(body: string): boolean {
    const read = readRecord(body);
    if (read.format !== "new") return false;
    const guarantees: SectionGuarantee[] = recordSections(body).guarantees;
    if (guarantees.length === 0) return true;
    return guarantees.some((g: SectionGuarantee) => {
        const kind: ServesReading["kind"] = readServes(g.text).kind;
        return kind === "none" || kind === "refs";
    });
}

/** One promised change to a criterion's wording, as the amendment check reads it. An empty `old` is an addition. */
export interface PendingChange {
    story: number;
    old: string;
    new: string;
}

function escape(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function folded(wording: string): RegExp {
    return new RegExp(wording.trim().split(/\s+/).map(escape).join("\\s+"), "i");
}

/** Add a criterion line after the last line of the story's Acceptance Criteria list. */
function addCriterion(body: string, wording: string): string {
    const lines: string[] = body.split("\n");
    let inCriteria: boolean = false;
    let last: number = -1;
    lines.forEach((line: string, index: number) => {
        if (/^#{1,6}[ \t]/.test(line)) {
            inCriteria = /^#{2,5}[ \t]+Acceptance Criteria[ \t]*$/i.test(line);
            if (inCriteria) last = index;
            return;
        }
        if (inCriteria && /^[-*][ \t]/.test(line)) last = index;
    });
    if (last === -1) return `${body}\n\n#### Acceptance Criteria\n\n- [ ] ${wording.trim()}\n`;
    lines.splice(last + 1, 0, /^[-*][ \t]/.test(wording.trim()) ? wording.trim() : `- [ ] ${wording.trim()}`);
    return lines.join("\n");
}

/**
 * A story body as it reads once the record's own pending changes are applied: an addition appears,
 * a reword or removal replaces its old wording. A change already on the issue is left as it is.
 */
export function applyPendingChanges(body: string, changes: readonly PendingChange[]): string {
    let result: string = body;
    for (const c of changes) {
        if (c.old.trim() === "") {
            if (!folded(c.new).test(result)) result = addCriterion(result, c.new);
        } else if (!folded(c.new).test(result)) {
            result = result.replace(folded(c.old), () => c.new.trim());
        }
    }
    return result;
}

/**
 * Whether a guarantee cites its decisions only before its serves statement, where no later reader
 * finds them. Whether they are found is the record reader's own answer (`g.decisions`), so this check
 * cannot drift from it: a citation before the statement is fine when the closing one is read. A
 * decision named in plain prose, with no brackets, is not a citation. This is a fault of a draft and
 * not of the statement: `readServes` still reads it, so a record approved in that form stays a citing
 * record and keeps its criterion marks.
 */
function decisionsLostBeforeStatement(g: SectionGuarantee): boolean {
    if (g.decisions.length > 0) return false;
    const text: string = stripLabels(g.text);
    return BRACKETED_DECISION.test(text.slice(0, text.search(STATEMENT)));
}

/** One guarantee at fault. */
export interface ServesFinding {
    id: string | undefined;
    line: number;
    message: string;
}

/**
 * The live criteria that can be cited, by story: those carrying a usable ID. Whether the rule
 * applies is whether any live criterion of the epic carries one.
 */
function citable(stories: ReadonlyMap<number, string>): Map<number, Set<number>> {
    const ids: Map<number, Set<number>> = new Map();
    for (const [story, body] of stories) {
        const live = readStoryCriteria(body).live;
        ids.set(story, new Set(live.flatMap((l) => (l.id === undefined ? [] : [l.id]))));
    }
    return ids;
}

/** Whether the epic's criteria carry IDs at all, so that its guarantees need serves statements. */
export function epicCarriesIds(stories: ReadonlyMap<number, string>): boolean {
    return [...citable(stories).values()].some((s: Set<number>) => s.size > 0);
}

/**
 * Every guarantee of a new-format draft whose serves statement is missing or malformed, that cites
 * its decisions only before the statement, or that cites a criterion that is not live. Empty when the
 * epic carries no criterion IDs: the rule then does not apply, and a statement a lead wrote anyway is
 * not judged.
 */
export function servesFindings(draft: string, stories: ReadonlyMap<number, string>): ServesFinding[] {
    if (!epicCarriesIds(stories)) return [];
    const live: Map<number, Set<number>> = citable(stories);
    const findings: ServesFinding[] = [];
    for (const g of recordSections(draft).guarantees) {
        const name: string = g.id ?? `the guarantee on line ${g.line}`;
        const reading: ServesReading = readServes(g.text);
        if (reading.kind === "absent") {
            findings.push({ id: g.id, line: g.line, message: `${name} has no serves statement; end it with "Serves: <story>:AC<k>." or "Serves: none." before its decision citation` });
            continue;
        }
        if (reading.kind === "malformed") {
            findings.push({ id: g.id, line: g.line, message: `${name} has a malformed serves statement: ${reading.reason}` });
            continue;
        }
        if (decisionsLostBeforeStatement(g)) {
            findings.push({ id: g.id, line: g.line, message: `${name} cites its decisions only before its serves statement, where they are not read; end it with the decision citation, after the statement` });
        }
        if (reading.kind === "refs") {
            for (const ref of reading.refs) {
                const ids: Set<number> | undefined = live.get(ref.story);
                if (ids === undefined) findings.push({ id: g.id, line: g.line, message: `${name} cites ${ref.text}, but story ${ref.story} is not a story of this epic` });
                else if (!ids.has(ref.id)) findings.push({ id: g.id, line: g.line, message: `${name} cites ${ref.text}, which names no live criterion of story ${ref.story}` });
            }
        }
    }
    return findings;
}
