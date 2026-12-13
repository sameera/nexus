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
