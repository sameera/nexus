/**
 * What a departure quotes in the published verdict: the rule it departs from, and the criterion
 * that asked for it.
 *
 * The model names both and quotes neither. The text is copied here from where it is kept — the
 * invariant from the list `nexus concept-invariants` wrote, a guarantee or a decision from the
 * record body, a criterion from its story issue — so a reader decides on the rule as written and
 * never on a paraphrase. A name that matches nothing is refused, not shown without its text.
 */

import { type AskedBy, type Departure, type DepartureRule, type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { type RecordSections } from "@nexus/scope-razor/record";
import { criterionText } from "./criterion-citations.js";
import { type DepartureDraft } from "./verdict-items.js";

/** One invariant as `nexus concept-invariants` lists it. */
export interface QuotableInvariant {
    page: string;
    number: number;
    text: string;
    /** The page at the base commit; absent when the checkout names no hosted repository. */
    url?: string;
}

export type ParsedInvariants = { ok: true; invariants: QuotableInvariant[] } | { ok: false; message: string };

/** Read the file `nexus concept-invariants --out` wrote. */
export function parseInvariantList(text: string): ParsedInvariants {
    let doc: unknown;
    try {
        doc = JSON.parse(text);
    } catch (e) {
        return { ok: false, message: `it is not valid JSON (${e instanceof Error ? e.message : String(e)})` };
    }
    const list = (doc as { invariants?: unknown } | null)?.invariants;
    if (!Array.isArray(list)) return { ok: false, message: "it carries no invariants list" };
    const invariants: QuotableInvariant[] = [];
    for (const [i, raw] of list.entries()) {
        const x = raw as Partial<QuotableInvariant> | null;
        if (typeof x?.page !== "string" || typeof x.number !== "number" || typeof x.text !== "string") return { ok: false, message: `invariant ${i} lacks its page, number or text` };
        invariants.push({ page: x.page, number: x.number, text: x.text, ...(typeof x.url === "string" ? { url: x.url } : {}) });
    }
    return { ok: true, invariants };
}

/** The concept page and invariant number a departure names (`distiller page, invariant 3`), or null. */
export function conceptInvariantOf(departsFrom: string): { page: string; number: number } | null {
    const m = /^`?([\w-]+)`? page, invariant (\d+)\b/i.exec(departsFrom.trim());
    return m === null ? null : { page: m[1], number: Number(m[2]) };
}

/** Whether a departure breaks a guarantee or an invariant, rather than departing from a decision or a section. */
export function breaksRule(d: Departure): boolean {
    return d.severity === "critical" || conceptInvariantOf(d.departsFrom) !== null;
}

/** The record guarantee or decision a departure names first, with the citations that close a guarantee cut off. */
function recordRule(departsFrom: string, record: RecordSections): DepartureRule | null {
    const id = /^([GD]\d+)(?![A-Za-z0-9])/.exec(departsFrom.trim())?.[1];
    if (id === undefined) return null;
    if (id.startsWith("G")) {
        const text = record.guarantees.find((g) => g.id === id)?.text.replace(/\s*\((?:D\d+)(?:\s*,\s*D\d+)*\)\.?$/, "").replace(/\s*\bServes:[^.]*\.$/i, "").trim();
        return text ? { kind: "guarantee", text } : null;
    }
    const title = record.decisions.find((d) => d.id === id)?.title.trim();
    return title ? { kind: "decision", text: title } : null;
}

/**
 * Put the quoted rule on every departure still found that has none, in place. Returns why an item
 * judged in this run cannot be quoted, or null. An item carried from an earlier verdict is never
 * refused: it is shown with what it has.
 */
export function quoteRules(
    judgments: Judgments,
    judged: ReadonlySet<string>,
    sources: { invariants?: readonly QuotableInvariant[]; record?: RecordSections },
): string | null {
    for (const item of judgments.items) {
        if (!item.found || item.rule !== undefined) continue;
        const named = conceptInvariantOf(item.departsFrom);
        if (named === null) {
            const rule = sources.record === undefined ? null : recordRule(item.departsFrom, sources.record);
            if (rule !== null) item.rule = rule;
            continue;
        }
        const found = sources.invariants?.find((i) => i.page === named.page && i.number === named.number);
        if (found !== undefined) item.rule = { kind: "invariant", text: found.text, ...(found.url === undefined ? {} : { url: found.url }) };
        else if (judged.has(item.id)) {
            return sources.invariants === undefined
                ? `${item.id} names ${item.departsFrom}, and no invariant list was given to quote it from. Pass --invariants with the file nexus concept-invariants --out wrote`
                : `${item.id} names ${item.departsFrom}, which the invariant list does not hold. Name the page and number as nexus concept-invariants lists them`;
        }
    }
    return null;
}

/**
 * Fill in the text of each criterion the draft says asked for a departure, in place. Only a story
 * this pull request covers can have asked for what it does. Returns why one cannot be quoted, or null.
 */
export function quoteAskedBy(departures: readonly DepartureDraft[], covered: readonly number[] | undefined, readStory: (story: number) => string | undefined): string | null {
    for (const d of departures) {
        if (d.askedBy === undefined) continue;
        const asked: AskedBy = d.askedBy;
        const read = criterionText(asked.criterion, covered, readStory);
        if (!read.ok) return `the departure from ${d.departsFrom} says ${asked.criterion} asked for it, but ${read.reason}`;
        asked.text = read.text;
    }
    return null;
}
