/**
 * What `nexus epic-file` reads out of an approved draft before it writes anything: the filed set, the
 * order the stories are created in, the body of each issue, and every reason a body cannot be filed.
 * Nothing here reaches GitHub.
 */

import { deriveFiledBody } from "@nexus/delivery-config/epic-filer/document";
import { rewriteStoryRefs } from "@nexus/delivery-config/story-filer/rewrite";
import { normalize } from "@nexus/scope-razor/citations";
import { criterionIdFindings } from "@nexus/scope-razor/criterion-ids";
import { deriveFilingBody, survivingTokens } from "@nexus/scope-razor/labels";
import { checklist, type ChecklistItem } from "@nexus/scope-razor/offer";
import { parseOrdering, storyHeadingTitle, storyTitles, type OrderingEntry } from "@nexus/scope-razor/ordering";

export interface Refusal {
    reason: string;
    /** The body the fault is in: `epic`, or a story's title. */
    body?: string;
    line?: number;
    /** The checklist numbers a refused selection names. */
    numbers?: number[];
}

export interface PreparedStory {
    title: string;
    /** The temporary name the story has until it has an issue number. */
    ref: string;
    /** The work item's file name, which sorts in creation order. */
    fileName: string;
    body: string;
    blockedBy: PreparedStory[];
}

export interface PreparedDraft {
    /** The derived filing draft the epic filer is handed. */
    filing: string;
    /** The filed stories, in creation order. */
    stories: PreparedStory[];
    leftOut: string[];
    askedLeftOut: string[];
    refusals: Refusal[];
    /** The batch references the filer will replace, each with a stand-in number. */
    refs: Map<string, string>;
}

const storyIn = (line: string): string | undefined => {
    const heading: string | undefined = /^###[ \t]+(.+)$/.exec(line)?.[1];
    return heading === undefined ? undefined : storyHeadingTitle(heading);
};

/**
 * The indexes of the lines of every closed code block, fences included. A block never runs past a
 * story heading, so a fence somebody forgot to close cannot swallow the next story.
 */
export function codeLines(lines: string[]): Set<number> {
    const found: Set<number> = new Set();
    for (let i = 0; i < lines.length; i++) {
        const fence: string | undefined = /^[ \t]*(`{3,}(?!.*`)|~{3,})/.exec(lines[i])?.[1];
        if (fence === undefined) continue;
        const closing: RegExp = new RegExp(`^[ \\t]*${fence[0]}{${fence.length},}[ \\t]*\\r?$`);
        let end: number = i + 1;
        while (end < lines.length && !closing.test(lines[end]) && storyIn(lines[end]) === undefined) end++;
        if (end === lines.length || !closing.test(lines[end])) continue;
        for (; i < end; i++) found.add(i);
        found.add(end);
    }
    return found;
}

/** Each story's section of the clean body, copied exactly, without its heading. */
function storySections(filing: string): Map<string, string> {
    const sections: Map<string, string> = new Map();
    let title: string | undefined;
    let lines: string[] = [];
    const close = (): void => {
        if (title !== undefined) sections.set(normalize(title), lines.join("\n").trim());
        title = undefined;
        lines = [];
    };
    const all: string[] = filing.split("\n");
    const code: Set<number> = codeLines(all);
    all.forEach((line: string, index: number) => {
        const story: string | undefined = code.has(index) ? undefined : storyIn(line);
        // Any other heading stays in the story, where the body check refuses it.
        if (story !== undefined || (!code.has(index) && /^##[ \t]/.test(line))) {
            close();
            title = story;
        } else if (title !== undefined) lines.push(line);
    });
    close();
    return sections;
}

const CRITERIA_HEADING: RegExp = /^#{2,5}[ \t]+Acceptance Criteria[ \t]*$/i;

/** A list line under the acceptance criteria that was given no ID. */
function unnumberedCriteria(body: string): { line: number; text: string }[] {
    const found: { line: number; text: string }[] = [];
    let inCriteria = false;
    const lines: string[] = body.split("\n");
    const code: Set<number> = codeLines(lines);
    lines.forEach((text: string, index: number) => {
        if (code.has(index)) return;
        if (/^#{1,6}[ \t]/.test(text)) inCriteria = CRITERIA_HEADING.test(text);
        else if (inCriteria && /^([-*+]|\d+\.)[ \t]+/.test(text) && !/^- \[[ x]\][ \t]+AC\d+:/.test(text)) found.push({ line: index + 1, text });
    });
    return found;
}

/** What keeps a story's criteria from having IDs: a checkbox line without one anywhere, or no criterion at all. */
function criteriaRefusals(name: string, body: string): Refusal[] {
    const lines: string[] = body.split("\n");
    const code: Set<number> = codeLines(lines);
    const unnumbered: Set<number> = new Set(unnumberedCriteria(body).map((found) => found.line));
    let inCriteria = false;
    let criteria = 0;
    const found: Refusal[] = [];
    lines.forEach((text: string, index: number) => {
        if (code.has(index)) return;
        if (/^#{1,6}[ \t]/.test(text)) inCriteria = CRITERIA_HEADING.test(text);
        else if (inCriteria && /^- \[[ x]\][ \t]+AC\d+:/.test(text)) criteria++;
        else if (!unnumbered.has(index + 1) && /^[ \t]*([-*+]|\d+[.)])[ \t]+\[[ xX]\](?![ \t]+AC\d+:)/.test(text)) {
            found.push({ body: name, line: index + 1, reason: `criterion without an ID: ${text}` });
        }
    });
    if (criteria > 0 || found.length > 0 || unnumbered.size > 0) return found;
    const heading: number = lines.findIndex((text: string) => /acceptance criteria/i.test(text));
    return [{ body: name, line: Math.max(heading, 0) + 1, reason: "the story holds no criterion under a heading that reads exactly 'Acceptance Criteria'" }];
}

/** The lines of a story at which its text would be cut, or run on into the epic's body. */
function cuttingLines(name: string, body: string): Refusal[] {
    const lines: string[] = body.split("\n");
    const code: Set<number> = codeLines(lines);
    return lines.flatMap((line: string, index: number) => {
        if (!code.has(index) && /^(#|###)[ \t]/.test(line)) return [{ body: name, line: index + 1, reason: `a story holds no heading above level 4: ${line}` }];
        if (code.has(index) && /^##\s/.test(line)) return [{ body: name, line: index + 1, reason: `the epic filer ends the stories at a line that starts with '## ', in a code block too: ${line}` }];
        return [];
    });
}

/** Every reason one body cannot be filed. `refs` holds the batch's own references. */
function bodyRefusals(name: string, body: string, refs: Map<string, string>): Refusal[] {
    const lines: string[] = body.split("\n");
    const lineOf = (ref: string): number => lines.findIndex((line: string) => rewriteStoryRefs(line, refs)[1].includes(ref)) + 1;
    const ids = criterionIdFindings(body);
    const unnumbered = unnumberedCriteria(body).filter((found) => !ids.some((id) => id.line === found.line));
    return [
        ...survivingTokens(body).map((found) => ({ body: name, line: found.line, reason: `drafting mark '${found.token}'` })),
        ...ids.map((found) => ({ body: name, line: found.line, reason: `criterion ID ${found.kind}: ${found.text}` })),
        ...unnumbered.map((found) => ({ body: name, line: found.line, reason: `criterion without an ID: ${found.text}` })),
        ...rewriteStoryRefs(body, refs)[1].map((ref: string) => ({ body: name, line: lineOf(ref), reason: `reference '${ref}' names no story of this batch` })),
    ];
}

/**
 * The stories in the order they are created: walking the ordering block from the top, always the first
 * one not yet placed whose blockers are placed. Returns null when no such order exists.
 */
function walk(rows: OrderingEntry[]): OrderingEntry[] | null {
    const placed: OrderingEntry[] = [];
    const isPlaced = (title: string): boolean => placed.some((row: OrderingEntry) => normalize(row.title) === normalize(title));
    while (placed.length < rows.length) {
        const next: OrderingEntry | undefined = rows.find((row: OrderingEntry) => !isPlaced(row.title) && row.blockedBy.every(isPlaced));
        if (next === undefined) return null;
        placed.push(next);
    }
    return placed;
}

/** `knownRefs` are references that already have an issue, so a body may still hold them. */
export function prepareDraft(content: string, knownRefs: string[] = []): PreparedDraft {
    const filing: string = deriveFilingBody(content);
    const items: ChecklistItem[] = checklist(content).filter((item: ChecklistItem) => item.kind === "story");
    const filed: ChecklistItem[] = items.filter((item: ChecklistItem) => item.filed);
    const out: ChecklistItem[] = items.filter((item: ChecklistItem) => !item.filed);
    const prepared: PreparedDraft = {
        filing,
        stories: [],
        leftOut: out.map((item: ChecklistItem) => item.text),
        askedLeftOut: out.filter((item: ChecklistItem) => item.provenance === "asked").map((item: ChecklistItem) => item.text),
        refusals: [],
        refs: new Map(),
    };
    const refuse = (reason: string): PreparedDraft => ({ ...prepared, refusals: [{ reason }] });

    const drafted: string[] = storyTitles(content);
    if (new Set(drafted.map(normalize)).size !== drafted.length) return refuse("two stories of the draft share a title");
    if (drafted.some((title: string) => title.includes("---"))) return refuse("a story title holds '---', which a work item cannot carry");
    if (filed.length === 0) return refuse("the ticked set holds no story; the smallest usable version must name at least one");

    const rows: OrderingEntry[] = parseOrdering(content).filter((row: OrderingEntry) => filed.some((item: ChecklistItem) => normalize(item.text) === normalize(row.title)));
    const unordered: ChecklistItem[] = filed.filter((item: ChecklistItem) => !rows.some((row: OrderingEntry) => normalize(row.title) === normalize(item.text)));
    if (unordered.length > 0) return refuse(`the ordering block has no row for: ${unordered.map((item: ChecklistItem) => item.text).join("; ")}`);
    const order: OrderingEntry[] | null = walk(rows);
    if (order === null) return refuse("the ordering block leaves a filed story waiting on one that is not filed before it");

    const sections: Map<string, string> = storySections(filing);
    const width: number = Math.max(2, String(order.length).length);
    const byTitle: Map<string, PreparedStory> = new Map();
    for (const [index, row] of order.entries()) {
        const place: string = String(index + 1).padStart(width, "0");
        const title: string = (filed.find((item: ChecklistItem) => normalize(item.text) === normalize(row.title)) as ChecklistItem).text;
        const story: PreparedStory = {
            title,
            ref: `STORY-${place}`,
            fileName: `STORY-${place}.md`,
            body: sections.get(normalize(title)) ?? "",
            blockedBy: row.blockedBy.map((blocker: string) => byTitle.get(normalize(blocker)) as PreparedStory),
        };
        byTitle.set(normalize(title), story);
        prepared.stories.push(story);
    }

    prepared.refs = new Map([...knownRefs, ...prepared.stories.map((story: PreparedStory) => story.ref.slice("STORY-".length))].map((ref: string) => [ref, "0"]));
    prepared.refusals = [
        ...bodyRefusals("epic", deriveFiledBody(filing), prepared.refs),
        ...prepared.stories.flatMap((story: PreparedStory) => [
            ...cuttingLines(story.title, story.body),
            ...bodyRefusals(story.title, story.body, prepared.refs),
            ...criteriaRefusals(story.title, story.body),
        ]),
    ];
    return prepared;
}

/** The stories cut into groups: a new one starts only when the next story waits on one in the current group. */
export function storyGroups(stories: PreparedStory[]): PreparedStory[][] {
    const groups: PreparedStory[][] = [];
    for (const story of stories) {
        const current: PreparedStory[] | undefined = groups[groups.length - 1];
        if (current === undefined || story.blockedBy.some((blocker: PreparedStory) => current.includes(blocker))) groups.push([story]);
        else current.push(story);
    }
    return groups;
}
