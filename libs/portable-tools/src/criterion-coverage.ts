/**
 * The cited criteria of a verdict (epic #1096, story #1204; epic #1272, D5).
 *
 * For a citing record, the verdict step reads the covered stories as they stand now and works out
 * each cited criterion with every guarantee that cites it, and gives it no mark from a test result.
 * The model writes none of it. A story that cannot be read stops the run.
 */

import { readStoryBody } from "@nexus/epic-verdicts/story-body";
import { criterionCitations, criterionGaps, type Citation, type CitedCriterion, type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { readStoryCriteria } from "@nexus/scope-razor/criterion-ids";
import { recordSections } from "@nexus/scope-razor/record";
import { isCitingRecord, readServes } from "@nexus/scope-razor/serves";
import { type Runner } from "@nexus/workspace/run";

export type CoverageResult = { ok: true; citedBy: CitedCriterion[] | undefined; gaps: string[] | undefined } | { ok: false; message: string };

/** One story's issue body, or undefined when it cannot be read. */
export type StoryReader = (story: number) => string | undefined;

/** Read a story issue body from the repository stories are filed into through `gh`. */
export function ghStoryReader(run: Runner, cwd: string, storyRepo: string): StoryReader {
    return (story: number): string | undefined => {
        const read = readStoryBody(run, cwd, storyRepo, story);
        return read.ok ? read.body : undefined;
    };
}

/**
 * The cited criteria for `judgments`, or undefined when the record is absent or was filed
 * before criteria citations (D3). `covered` is the stories the pull request covers.
 */
export function coverageFor(input: { recordBody: string | undefined; covered: readonly number[]; judgments?: Judgments; readStory: StoryReader }): CoverageResult {
    const { recordBody, covered, readStory } = input;
    if (recordBody === undefined || !isCitingRecord(recordBody)) return { ok: true, citedBy: undefined, gaps: undefined };
    const guarantees = recordSections(recordBody).guarantees;
    const citations: Citation[] = [];
    for (const g of guarantees) {
        if (g.id === undefined) continue;
        const reading = readServes(g.text);
        citations.push({ guarantee: g.id, serves: reading.kind === "refs" ? reading.refs.map((r) => r.text) : [] });
    }
    const live = new Map<number, Set<number>>();
    for (const story of covered) {
        const body: string | undefined = readStory(story);
        if (body === undefined) return { ok: false, message: `story ${story} cannot be read, so the cited criteria cannot be worked out; nothing was written.` };
        live.set(story, new Set(readStoryCriteria(body).live.flatMap((c) => (c.id === undefined ? [] : [c.id]))));
    }
    return { ok: true, citedBy: criterionCitations(citations, live), gaps: criterionGaps(citations, live) };
}
