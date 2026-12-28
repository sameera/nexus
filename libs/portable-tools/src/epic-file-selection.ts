/**
 * The reviewer's selection (decision record #1395, D5): the numbers name lines of the checklist as
 * `nexus razor-offer` printed it, so they are checked whole and turned into one edit of the draft.
 * Nothing here reaches GitHub or writes a file.
 */

import { normalize } from "@nexus/scope-razor/citations";
import { criteria, readClaim } from "@nexus/scope-razor/document";
import { stripLabels } from "@nexus/scope-razor/labels";
import { checklist, type ChecklistItem, type ChecklistKind } from "@nexus/scope-razor/offer";
import { NECESSITY_HEADING, ORDERING_HEADING, parseOrdering, storyHeadingTitle, storyTitles, unmetBlockers, type UnmetBlocker } from "@nexus/scope-razor/ordering";
import { codeLines, type Refusal } from "./epic-file-draft.js";
import { applySelection, readListedPages, withConcepts, type ReadingEntry, type ReadingList, type Selection } from "./reading-list.js";

/** The selection a run applied, as the filing record keeps it. */
export interface AppliedSelection {
    numbers: number[];
    /** The draft as the reviewer read it. */
    before: string;
    /** The draft with the selection applied, as the last call that read it found it. */
    after: string;
    /** The checklist lines the edited draft had. */
    lines: string;
    /** The filed story set differs from the drafted one. */
    changed: boolean;
    leftOut: string[];
    askedLeftOut: string[];
}

export type SelectionPlan = { refusals: Refusal[] } | { draft: string; applied: AppliedSelection };

/** The numbers, sorted and each once, or the words that are no number. */
export function parseSelection(text: string): number[] | string {
    const words: string[] = text.split(/[\s,]+/).filter((word: string) => word !== "");
    const wrong: string[] = words.filter((word: string) => !/^\d+$/.test(word));
    if (wrong.length > 0) return `'${wrong.join("', '")}' is no line number of the checklist`;
    return [...new Set(words.map(Number))].sort((a: number, b: number) => a - b);
}

export const sameSelection = (a: number[], b: number[]): boolean => a.length === b.length && a.every((n: number, i: number) => n === b[i]);

/** What the checklist's numbers name: a value that changes when any line of it does. */
export function checklistLines(draft: string): string {
    return JSON.stringify([
        checklist(draft).map((item: ChecklistItem) => [item.kind, item.text, item.size ?? "", item.blockedBy, item.parent ?? ""]),
        readListedPages(draft),
    ]);
}

export const storyItems = (draft: string): ChecklistItem[] => checklist(draft).filter((item: ChecklistItem) => item.kind === "story");

/** The text of each story's section without its heading, by normalized title. */
function storyTexts(draft: string): Map<string, string> {
    const lines: string[] = draft.split("\n");
    const texts: Map<string, string> = new Map();
    lines.forEach((line: string, start: number) => {
        const title: string | undefined = line.startsWith("### ") ? storyHeadingTitle(line.slice(4)) : undefined;
        if (title !== undefined) texts.set(normalize(title), lines.slice(start + 1, sectionEnd(lines, start, 3)).join("\n").trim());
    });
    return texts;
}

export interface RemovedStories {
    removed: ChecklistItem[];
    /** The new titles one of the removed stories may stand under, since its text changed too or was not the only one like it. */
    lookalikes: string[];
}

/** The stories of `previous` that `current` no longer holds. One whose text stands under a new title was renamed. */
export function removedStories(previous: string, current: string): RemovedStories {
    const before: Map<string, string> = storyTexts(previous);
    const now: Map<string, string> = storyTexts(current);
    const textIn = (texts: Map<string, string>, item: ChecklistItem): string | undefined => texts.get(normalize(item.text));
    const added: ChecklistItem[] = storyItems(current).filter((item: ChecklistItem) => textIn(before, item) === undefined);
    const free: ChecklistItem[] = [...added];
    const removed: ChecklistItem[] = storyItems(previous).filter((item: ChecklistItem) => {
        if (textIn(now, item) !== undefined) return false;
        const renamed: number = free.findIndex((one: ChecklistItem) => textIn(now, one) === textIn(before, item));
        // Each new title answers for one story only.
        if (renamed !== -1) free.splice(renamed, 1);
        return renamed === -1;
    });
    const alike = (one: ChecklistItem): boolean => removed.some((item: ChecklistItem) => textIn(before, item) === textIn(now, one));
    return { removed, lookalikes: added.filter((one: ChecklistItem) => free.includes(one) || alike(one)).map((one: ChecklistItem) => one.text) };
}

/** Where the section that opens at `start` ends: the next heading no deeper than `depth`. */
function sectionEnd(lines: string[], start: number, depth: number): number {
    const code: Set<number> = codeLines(lines);
    const next: number = lines.findIndex((line: string, index: number) => index > start && !code.has(index) && new RegExp(`^#{1,${depth}} `).test(line));
    return next === -1 ? lines.length : next;
}

/**
 * The indexes of a whole list item: the lines up to the next blank line, item or heading, and what is
 * indented after a blank line. A code block that starts in the item belongs to it as a whole.
 */
function itemLines(lines: string[], code: Set<number>, start: number): number[] {
    let last: number = start;
    for (let i = start + 1; i < lines.length; i++) {
        const inBlock: boolean = last === i - 1 && code.has(i) && code.has(i - 1);
        if (!inBlock) {
            if (lines[i].trim() === "") continue;
            const next: boolean = /^(#{1,6}|[-*+]|\d+[.)])[ \t]/.test(lines[i]);
            if (next || (last !== i - 1 && !/^[ \t]/.test(lines[i]))) break;
        }
        last = i;
    }
    return Array.from({ length: last - start + 1 }, (_: unknown, i: number) => start + i);
}

/** The draft holding only the filed stories, without the unticked criteria and boundaries. */
function edited(draft: string, items: ChecklistItem[], filed: ChecklistItem[]): string {
    const lines: string[] = draft.split("\n");
    const code: Set<number> = codeLines(lines);
    const dropped: Set<number> = new Set();
    const stories: ChecklistItem[] = filed.filter((item: ChecklistItem) => item.kind === "story");
    const isFiled = (title: string): boolean => stories.some((item: ChecklistItem) => normalize(item.text) === normalize(title));
    const unticked = (item: ChecklistItem): boolean => !filed.includes(item);
    /** Drop the n-th list line of a section that counts for every unticked n-th item. */
    const dropItems = (from: number, to: number, counts: (line: string) => boolean, group: ChecklistItem[]): void => {
        const at: number[] = lines.map((_: string, i: number) => i).filter((i: number) => i > from && i < to && counts(lines[i]));
        group.forEach((item: ChecklistItem, n: number) => {
            if (unticked(item)) for (const i of itemLines(lines, code, at[n])) dropped.add(i);
        });
    };

    lines.forEach((line: string, start: number) => {
        const title: string | undefined = line.startsWith("### ") ? storyHeadingTitle(line.slice(4)) : undefined;
        if (title !== undefined) {
            const end: number = sectionEnd(lines, start, 3);
            if (!isFiled(title)) for (let i = start; i < end; i++) dropped.add(i);
            const own: ChecklistItem[] = items.filter((item: ChecklistItem) => item.kind === "criterion" && normalize(item.parent ?? "") === normalize(title));
            // Only the model-added criteria are numbered, so only those are counted.
            dropItems(start, end, (text: string) => criteria([text]).length > 0 && readClaim(text).provenance === "inferred", own);
        }
        const boundary: ChecklistKind | null = /^## Assumptions\b/.test(line) ? "assumption" : /^## Out of Scope\b/.test(line) ? "out-of-scope" : null;
        if (boundary !== null) {
            dropItems(start, sectionEnd(lines, start, 2), (text: string) => /^- /.test(text), items.filter((item: ChecklistItem) => item.kind === boundary));
        }
        if (line.trim() === ORDERING_HEADING) {
            for (let i = start + 1; i < sectionEnd(lines, start, 2); i++) {
                const row = parseOrdering(`${ORDERING_HEADING}\n${lines[i]}`)[0];
                if (row !== undefined && !isFiled(row.title)) dropped.add(i);
            }
        }
    });

    const kept: string[] = lines.filter((_: string, i: number) => !dropped.has(i));
    return withSmallestVersion(kept, stories.map((item: ChecklistItem) => item.text)).join("\n");
}

/** The lines with the smallest usable version naming exactly `titles`; untouched when it already does. */
function withSmallestVersion(lines: string[], titles: string[]): string[] {
    const start: number = lines.findIndex((line: string) => line.trim() === NECESSITY_HEADING);
    const answer: string[] = [NECESSITY_HEADING, "", titles.join("; "), ""];
    if (start === -1) {
        const stories: number = lines.findIndex((line: string) => /^## User Stories\b/.test(line));
        const at: number = stories === -1 ? lines.length : stories;
        return [...lines.slice(0, at), ...answer, ...lines.slice(at)];
    }
    const end: number = sectionEnd(lines, start, 3);
    const named: string[] = lines
        .slice(start + 1, end)
        .flatMap((line: string) => stripLabels(line).split(";"))
        .map((name: string) => normalize(name.replace(/^[ \t]*[-*][ \t]+/, "").replace(/\*\*/g, "")))
        .filter((name: string) => name !== "");
    if (sameSet(named, titles.map(normalize))) return lines;
    return [...lines.slice(0, start), ...answer, ...lines.slice(end)];
}

const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && a.every((name: string) => b.includes(name));

/**
 * Check the whole selection against the draft as the reviewer read it, then work out the edit. Closure
 * is read from the ordering block as drafted, before any line is removed.
 */
export function planSelection(draft: string, offered: ReadingList | null, numbers: number[]): SelectionPlan {
    const items: ChecklistItem[] = checklist(draft);
    const pages: (ReadingEntry & { number: number; ticked: boolean })[] =
        offered === null
            ? []
            : [
                  ...offered.listed.map((entry: ReadingEntry) => ({ ...entry, ticked: true })),
                  ...offered.overflow.map((entry: ReadingEntry) => ({ ...entry, ticked: false })),
              ].map((entry, i: number) => ({ ...entry, number: items.length + 1 + i }));
    const refuse = (reason: string, named: number[]): SelectionPlan => ({ refusals: [{ reason, numbers: named }] });

    const unknown: number[] = numbers.filter((n: number) => n < 1 || n > items.length + pages.length);
    if (unknown.length > 0) return refuse(`the checklist has no line ${unknown.join(", ")}`, unknown);
    const titles: string[] = storyTitles(draft);
    if (new Set(titles.map(normalize)).size !== titles.length) return refuse("two stories of the draft share a title", numbers);

    const filed: ChecklistItem[] = items.filter((item: ChecklistItem) => item.filed !== numbers.includes(item.number));
    const stories: ChecklistItem[] = filed.filter((item: ChecklistItem) => item.kind === "story");
    const storyLines: ChecklistItem[] = items.filter((item: ChecklistItem) => item.kind === "story");
    const flippedStories: number[] = storyLines.filter((item: ChecklistItem) => numbers.includes(item.number)).map((item: ChecklistItem) => item.number);
    if (stories.length === 0) return refuse("the set holds no story; at least one is filed", flippedStories);

    const unmet: UnmetBlocker[] = unmetBlockers(parseOrdering(draft), stories.map((item: ChecklistItem) => item.text));
    if (unmet.length > 0) {
        const ends: string[] = unmet.flatMap((pair: UnmetBlocker) => [normalize(pair.story), normalize(pair.blocker)]);
        return refuse(
            unmet.map((pair: UnmetBlocker) => `"${pair.story}" waits on "${pair.blocker}", which the set leaves out`).join("; "),
            storyLines.filter((item: ChecklistItem) => numbers.includes(item.number) && ends.includes(normalize(item.text))).map((item: ChecklistItem) => item.number),
        );
    }

    let next: string = edited(draft, items, filed);
    // The version line is read back split at ';' and without '**', so it cannot name every title.
    const named: string[] = checklist(next).filter((item: ChecklistItem) => item.kind === "story" && item.filed).map((item: ChecklistItem) => normalize(item.text));
    const misread: ChecklistItem[] = stories.filter((item: ChecklistItem) => !named.includes(normalize(item.text)));
    if (misread.length > 0) {
        const titles: string = misread.map((item: ChecklistItem) => `"${item.text}"`).join(", ");
        return refuse(`the smallest usable version line cannot name ${titles}; take ';' and '**' out of the title`, misread.map((item: ChecklistItem) => item.number));
    }
    if (offered !== null) {
        const keep: string[] = pages.filter((page) => page.ticked !== numbers.includes(page.number)).map((page) => page.page);
        const chosen: Selection = applySelection(offered, keep);
        if (!chosen.ok) return refuse(chosen.error, pages.filter((page) => numbers.includes(page.number)).map((page) => page.number));
        const listed: string[] = readListedPages(next);
        if (listed.length !== chosen.pages.length || chosen.pages.some((page: string) => !listed.includes(page))) next = withConcepts(next, chosen.pages);
    }

    const out: ChecklistItem[] = storyLines.filter((item: ChecklistItem) => !filed.includes(item));
    return {
        draft: next,
        applied: {
            numbers,
            before: draft,
            after: next,
            lines: checklistLines(next),
            changed: out.length > 0,
            leftOut: out.map((item: ChecklistItem) => item.text),
            askedLeftOut: out.filter((item: ChecklistItem) => item.provenance === "asked").map((item: ChecklistItem) => item.text),
        },
    };
}
