/**
 * Stable criterion IDs (epic #1095, story #1169; decisions D1 and D2).
 *
 * A criterion's ID is `AC<k>`, written at the start of its text after the checkbox as `AC<k>:`.
 * The derive step numbers the criteria of every story after the lead's cuts, so the approval
 * digest and the labelled draft carry none. Numbering is a function of the approved draft alone:
 * deriving again gives the same IDs.
 */

/** A criterion line: the checkbox, an optional ID, then the text. */
const CRITERION: RegExp = /^(- \[[ x]\][ \t]+)(?:AC(\d+):[ \t]*)?(.*)$/;
const ACCEPTANCE_HEADING: RegExp = /^#{2,5}[ \t]+Acceptance Criteria[ \t]*$/i;

/** One criterion line found under an acceptance-criteria heading, with the story it belongs to. */
interface Found {
    index: number;
    story: number;
    marker: string;
    id: number | undefined;
    text: string;
}

function isStoryHeading(line: string): boolean {
    return /^###[ \t]+Story[ \t]+#?\d+[ \t]*:/.test(line);
}

/**
 * Every criterion under an `Acceptance Criteria` heading. A story is a story heading and what lies
 * under it; a body with no story heading (a single filed story issue) is one story.
 */
function findCriteria(lines: readonly string[]): Found[] {
    const found: Found[] = [];
    let story: number = 0;
    let inCriteria: boolean = false;
    lines.forEach((line: string, index: number) => {
        if (/^#{1,6}[ \t]/.test(line)) {
            if (isStoryHeading(line) || /^#{1,2}[ \t]/.test(line)) story += 1;
            inCriteria = ACCEPTANCE_HEADING.test(line);
            return;
        }
        if (!inCriteria) return;
        const match: RegExpMatchArray | null = line.match(CRITERION);
        if (match === null) return;
        found.push({ index, story, marker: match[1], id: match[2] === undefined ? undefined : Number(match[2]), text: match[3] });
    });
    return found;
}

/** The text of a criterion with a leading `AC<k>:` removed; text without one is returned as it is. */
export function stripCriterionId(text: string): string {
    return text.replace(/^AC\d+:[ \t]*/, "");
}

/** Number every story's criteria AC1 to ACn in list order, replacing any ID already written. */
export function numberCriteria(body: string): string {
    const lines: string[] = body.split("\n");
    const seen: Map<number, number> = new Map();
    for (const criterion of findCriteria(lines)) {
        const next: number = (seen.get(criterion.story) ?? 0) + 1;
        seen.set(criterion.story, next);
        lines[criterion.index] = `${criterion.marker}AC${next}: ${criterion.text}`;
    }
    return lines.join("\n");
}

/** A criterion in a body to be filed that has no usable ID, or shares one with another. */
export interface CriterionIdFinding {
    line: number;
    kind: "missing" | "duplicate";
    text: string;
}

/** Filing refuses on any finding: every criterion needs an `AC<k>` ID unique within its story. */
export function criterionIdFindings(body: string): CriterionIdFinding[] {
    const findings: CriterionIdFinding[] = [];
    const used: Set<string> = new Set();
    for (const criterion of findCriteria(body.split("\n"))) {
        const text: string = criterion.text.trim();
        if (criterion.id === undefined) {
            findings.push({ line: criterion.index + 1, kind: "missing", text });
            continue;
        }
        const key: string = `${criterion.story}:${criterion.id}`;
        if (used.has(key)) findings.push({ line: criterion.index + 1, kind: "duplicate", text });
        used.add(key);
    }
    return findings;
}

/** One live criterion of a story as analyze reads it: its place among the live criteria and its usable ID. */
export interface LiveCriterion {
    /** One-based place among the story's live criteria; removed lines are not counted. */
    position: number;
    /** The criterion's usable ID: well formed as `AC<k>` and carried by no other live criterion. */
    id: number | undefined;
}

export interface StoryCriteria {
    live: LiveCriterion[];
    /** The numbers of removed lines: struck-out, no longer checklist items, never judged. */
    removed: number[];
}

/** The text of each live criterion in order, without its ID, with a wrapped criterion's lines joined. */
export function liveCriterionTexts(body: string): string[] {
    const texts: string[] = [];
    let inCriteria = false;
    let open = false;
    for (const line of body.split("\n")) {
        if (/^#{1,6}[ \t]/.test(line)) {
            inCriteria = ACCEPTANCE_HEADING.test(line);
            open = false;
            continue;
        }
        if (!inCriteria) continue;
        const match: RegExpMatchArray | null = line.match(CRITERION);
        if (match !== null) texts.push(match[3].trim());
        else if (open && /^[ \t]+\S/.test(line)) texts[texts.length - 1] += ` ${line.trim()}`;
        open = match !== null || (open && /^[ \t]+\S/.test(line));
    }
    return texts;
}

const REMOVED_LINE: RegExp = /^[-*][ \t]+~~[ \t]*AC(\d+):/;

/**
 * The criteria of one story issue body, read for analyze (epic #1095, story #1171; D4). Removed
 * lines are reported apart and take no position. An ID two live criteria share is not usable, so
 * each of them reads as a criterion without one.
 */
export function readStoryCriteria(body: string): StoryCriteria {
    const live: LiveCriterion[] = [];
    const removed: number[] = [];
    let inCriteria: boolean = false;
    for (const line of body.split("\n")) {
        if (/^#{1,6}[ \t]/.test(line)) {
            inCriteria = ACCEPTANCE_HEADING.test(line);
            continue;
        }
        if (!inCriteria) continue;
        const gone: RegExpMatchArray | null = line.match(REMOVED_LINE);
        if (gone !== null) {
            removed.push(Number(gone[1]));
            continue;
        }
        const match: RegExpMatchArray | null = line.match(CRITERION);
        if (match === null) continue;
        live.push({ position: live.length + 1, id: match[2] === undefined ? undefined : Number(match[2]) });
    }
    const counts: Map<number, number> = new Map();
    for (const c of live) if (c.id !== undefined) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
    return { live: live.map((c: LiveCriterion) => (c.id !== undefined && (counts.get(c.id) ?? 0) > 1 ? { position: c.position, id: undefined } : c)), removed };
}
