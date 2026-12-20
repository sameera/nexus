/**
 * The no-test statement (epic #1272, story #1274; decisions D3 and D4).
 *
 * A guarantee a unit test cannot check well says so inside its own sentence: `No named test: UI.`,
 * `No named test: I/O.` or `No named test: timing.` It sits directly before the serves statement, or
 * before the closing decision citation when there is none. One reader serves the decision-record
 * stage's check and the implement command's prompts, so they cannot disagree about which guarantees
 * are marked.
 */

import { stripLabels } from "./labels.js";
import { recordSections, type SectionGuarantee } from "./record.js";

/** The behaviours a guarantee may be marked as. */
export type NoTestKind = "UI" | "I/O" | "timing";

/** What a guarantee's text says about needing a named test. */
export type NoTestReading =
    | { kind: "absent" }
    | { kind: "marked"; behaviour: NoTestKind }
    | { kind: "malformed"; reason: string };

const STATEMENT: RegExp = /\bNo named test:/gi;
const WELL_FORMED: RegExp = /^No named test:[ \t]*(UI|I\/O|timing)\.(?<rest>.*)$/;
const AFTER: RegExp = /^[ \t]*(?:Serves:.*|(?:\((?:D\d+)(?:[ \t]*,[ \t]*D\d+)*\)\.?)?[ \t]*)$/;

/** Read the no-test statement out of a guarantee's text (marker, ID and labels already removed or not). */
export function readNoTest(guaranteeText: string): NoTestReading {
    const text: string = stripLabels(guaranteeText);
    const count: number = [...text.matchAll(STATEMENT)].length;
    if (count === 0) return { kind: "absent" };
    if (count > 1) return { kind: "malformed", reason: "it carries more than one no-test statement" };
    const at: number = text.search(STATEMENT);
    const match: RegExpMatchArray | null = text.slice(at).match(WELL_FORMED);
    if (match === null) return { kind: "malformed", reason: "the statement must read exactly \"No named test: UI.\", \"No named test: I/O.\" or \"No named test: timing.\"" };
    if (/\bServes:/i.test(text.slice(0, at)) || !AFTER.test(match.groups?.["rest"] ?? "")) {
        return { kind: "malformed", reason: "the statement must sit directly before the serves statement, or before the closing decision citation" };
    }
    return { kind: "marked", behaviour: match[1] as NoTestKind };
}

/** One guarantee at fault. */
export interface NoTestFinding {
    id: string | undefined;
    line: number;
    message: string;
}

/** Every guarantee of a draft whose no-test statement names another value or sits elsewhere. */
export function noTestFindings(draft: string): NoTestFinding[] {
    const findings: NoTestFinding[] = [];
    for (const g of recordSections(draft).guarantees) {
        const reading: NoTestReading = readNoTest(g.text);
        if (reading.kind !== "malformed") continue;
        const name: string = g.id ?? `the guarantee on line ${g.line}`;
        findings.push({ id: g.id, line: g.line, message: `${name} has a malformed no-test statement: ${reading.reason}` });
    }
    return findings;
}

/** The IDs of the guarantees a record body marks as needing no named test, in record order. */
export function noTestGuarantees(body: string): string[] {
    return recordSections(body).guarantees.flatMap((g: SectionGuarantee) => (g.id !== undefined && readNoTest(g.text).kind === "marked" ? [g.id] : []));
}
