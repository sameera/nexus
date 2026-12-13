/**
 * The ID rules an amendment's wording carries (epic #1095, story #1170, decision D3).
 *
 * The decision-record stage never edits a story issue. A record that changes a criterion states
 * the old and new wording, and the lead applies it. The amendment check reads each wording against
 * the live story issue and reports a breach of the ID rules: a reword keeps its ID, an addition
 * takes a number above every number the issue carries, and a removal leaves a struck-out line that
 * keeps its ID and is no longer a checklist item. Fetching the issue is the caller's.
 */

/** One promised change to a criterion's wording. An empty `old` is an addition. */
export interface AmendmentWording {
    decision: string;
    old: string;
    new: string;
}

export interface CriterionAmendmentFinding {
    decision: string;
    kind: "id-dropped" | "id-not-above-highest" | "id-duplicate" | "addition-without-id" | "removal-still-checklist";
    message: string;
}

interface Line {
    id: number | undefined;
    checklist: boolean;
    struck: boolean;
}

const LINE: RegExp = /^\s*(?:[-*]\s+)?(\[[ xX]\]\s+)?(~~\s*)?AC(\d+):/i;
const ANY_ID: RegExp = /^[ \t]*(?:[-*][ \t]+)?(?:\[[ xX]\][ \t]+)?(?:~~[ \t]*)?AC(\d+):/gim;

function readLine(wording: string): Line {
    const m: RegExpMatchArray | null = wording.match(LINE);
    if (m === null) return { id: undefined, checklist: /^\s*(?:[-*]\s+)?\[[ xX]\]/.test(wording), struck: wording.includes("~~") };
    return { id: Number(m[3]), checklist: m[1] !== undefined, struck: m[2] !== undefined || wording.includes("~~") };
}

/** The highest criterion number a story body carries, struck-out lines included; 0 when it carries none. */
export function highestCriterionId(body: string): number {
    let highest: number = 0;
    for (const m of body.matchAll(ANY_ID)) highest = Math.max(highest, Number(m[1]));
    return highest;
}

function escape(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The body without the given wordings, matched as the amendment check matches: whitespace and case folded. */
function withoutWordings(body: string, wordings: readonly string[]): string {
    let rest: string = body;
    for (const w of wordings) {
        const pattern: string = w.trim().split(/\s+/).map(escape).join("\\s+");
        rest = rest.replace(new RegExp(pattern, "i"), "");
    }
    return rest;
}

/**
 * Report every breach of the ID rules in the wordings promised for one story issue, read against
 * that issue's live body. A wording applied to the issue is read the same as one not yet applied.
 */
export function criterionAmendmentFindings(wordings: readonly AmendmentWording[], body: string): CriterionAmendmentFinding[] {
    const findings: CriterionAmendmentFinding[] = [];
    const additions: Array<{ decision: string; id: number | undefined; wording: string }> = [];
    for (const w of wordings) {
        const now: Line = readLine(w.new);
        if (w.old.trim() === "") {
            additions.push({ decision: w.decision, id: now.id, wording: w.new });
            continue;
        }
        const before: Line = readLine(w.old);
        if (before.id === undefined) continue;
        if (now.id !== before.id) {
            findings.push({ decision: w.decision, kind: "id-dropped", message: `the new wording does not start with the criterion's ID AC${before.id}:` });
        } else if (now.struck && now.checklist) {
            findings.push({ decision: w.decision, kind: "removal-still-checklist", message: `the removed line for AC${before.id} is still a checklist item; write it as a struck-out line with no checkbox` });
        }
    }
    const seen: Set<number> = new Set();
    const carried: number = highestCriterionId(withoutWordings(body, additions.map((a) => a.wording)));
    for (const a of additions) {
        if (a.id === undefined) {
            if (carried > 0) findings.push({ decision: a.decision, kind: "addition-without-id", message: `the added criterion needs the ID AC${carried + 1}:` });
            continue;
        }
        if (seen.has(a.id)) findings.push({ decision: a.decision, kind: "id-duplicate", message: `another addition in this record also takes AC${a.id}` });
        seen.add(a.id);
        if (a.id <= carried) findings.push({ decision: a.decision, kind: "id-not-above-highest", message: `AC${a.id} is not above AC${carried}, the highest number the story carries; use AC${carried + 1}` });
    }
    return findings;
}
