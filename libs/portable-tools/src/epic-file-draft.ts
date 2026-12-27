/**
 * What `nexus epic-file` reads out of an approved draft before it writes anything: the filed set, the
 * order the stories are created in, the body of each issue, and every reason a body cannot be filed.
 * Nothing here reaches GitHub.
 */

import { deriveFiledBody } from "@nexus/delivery-config/epic-filer/document";
import { rewriteStoryRefs } from "@nexus/delivery-config/story-filer/rewrite";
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
}

const key = (title: string): string => title.toLowerCase().replace(/\s+/g, " ").trim();

/** Each story's section of the clean body, copied exactly, without its heading. */
function storySections(filing: string): Map<string, string> {
    const sections: Map<string, string> = new Map();
    let title: string | undefined;
    let lines: string[] = [];
    const close = (): void => {
        if (title !== undefined) sections.set(key(title), lines.join("\n").trim());
        title = undefined;
        lines = [];
    };
    for (const line of filing.split("\n")) {
        if (/^#{1,3} /.test(line)) {
            close();
            title = line.startsWith("### ") ? storyHeadingTitle(line.slice(4)) : undefined;
        } else if (title !== undefined) lines.push(line);
    }
    close();
    return sections;
}

/** A list line under the acceptance criteria that is no checkbox line, so it was given no ID. */
function unnumberedCriteria(body: string): { line: number; text: string }[] {
    const found: { line: number; text: string }[] = [];
    let inCriteria = false;
    body.split("\n").forEach((text: string, index: number) => {
        if (/^#{1,6}[ \t]/.test(text)) inCriteria = /^#{2,5}[ \t]+Acceptance Criteria[ \t]*$/i.test(text);
        else if (inCriteria && /^([-*+]|\d+\.)[ \t]+/.test(text) && !/^- \[[ x]\]/.test(text)) found.push({ line: index + 1, text });
    });
    return found;
}

/** Every reason one body cannot be filed. `refs` holds the batch's own references. */
function bodyRefusals(name: string, body: string, refs: Map<string, string>): Refusal[] {
    const lines: string[] = body.split("\n");
    const lineOf = (token: string): number => lines.findIndex((line: string) => line.includes(token)) + 1;
    return [
        ...survivingTokens(body).map((found) => ({ body: name, line: found.line, reason: `drafting mark '${found.token}'` })),
        ...criterionIdFindings(body).map((found) => ({ body: name, line: found.line, reason: `criterion ID ${found.kind}: ${found.text}` })),
        ...unnumberedCriteria(body).map((found) => ({ body: name, line: found.line, reason: `criterion without an ID: ${found.text}` })),
        ...rewriteStoryRefs(body, refs)[1].map((ref: string) => ({ body: name, line: lineOf(ref.slice("STORY-".length)), reason: `reference '${ref}' names no story of this batch` })),
    ];
}

/**
 * The stories in the order they are created: walking the ordering block from the top, always the first
 * one not yet placed whose blockers are placed. Returns null when no such order exists.
 */
function walk(rows: OrderingEntry[]): OrderingEntry[] | null {
    const placed: OrderingEntry[] = [];
    const isPlaced = (title: string): boolean => placed.some((row: OrderingEntry) => key(row.title) === key(title));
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
    };
    const refuse = (reason: string): PreparedDraft => ({ ...prepared, refusals: [{ reason }] });

    const drafted: string[] = storyTitles(content);
    if (new Set(drafted.map(key)).size !== drafted.length) return refuse("two stories of the draft share a title");
    if (drafted.some((title: string) => title.includes("---"))) return refuse("a story title holds '---', which a work item cannot carry");
    if (filed.length === 0) return refuse("the ticked set holds no story; the smallest usable version must name at least one");

    const rows: OrderingEntry[] = parseOrdering(content).filter((row: OrderingEntry) => filed.some((item: ChecklistItem) => key(item.text) === key(row.title)));
    const unordered: ChecklistItem[] = filed.filter((item: ChecklistItem) => !rows.some((row: OrderingEntry) => key(row.title) === key(item.text)));
    if (unordered.length > 0) return refuse(`the ordering block has no row for: ${unordered.map((item: ChecklistItem) => item.text).join("; ")}`);
    const order: OrderingEntry[] | null = walk(rows);
    if (order === null) return refuse("the ordering block leaves a filed story waiting on one that is not filed before it");

    const sections: Map<string, string> = storySections(filing);
    const width: number = Math.max(2, String(order.length).length);
    const byTitle: Map<string, PreparedStory> = new Map();
    for (const [index, row] of order.entries()) {
        const place: string = String(index + 1).padStart(width, "0");
        const title: string = (filed.find((item: ChecklistItem) => key(item.text) === key(row.title)) as ChecklistItem).text;
        const story: PreparedStory = {
            title,
            ref: `STORY-${place}`,
            fileName: `STORY-${place}.md`,
            body: sections.get(key(title)) ?? "",
            blockedBy: row.blockedBy.map((blocker: string) => byTitle.get(key(blocker)) as PreparedStory),
        };
        byTitle.set(key(title), story);
        prepared.stories.push(story);
    }

    const refs: Map<string, string> = new Map([...knownRefs, ...prepared.stories.map((story: PreparedStory) => story.ref.slice("STORY-".length))].map((ref: string) => [ref, "0"]));
    prepared.refusals = [
        ...bodyRefusals("epic", deriveFiledBody(filing), refs),
        ...prepared.stories.flatMap((story: PreparedStory) => bodyRefusals(story.title, story.body, refs)),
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
