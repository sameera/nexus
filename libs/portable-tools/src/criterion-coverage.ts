/**
 * The criterion marks of a verdict (epic #1096, story #1204; decision D4).
 *
 * For a citing record, the verdict step reads the covered stories as they stand now and works out
 * each cited criterion's mark from the guarantee marks of the same verdict. The model writes none
 * of it. A story that cannot be read stops the run.
 */

import { criterionGaps, criterionMarks, guaranteeMarks, type Citation, type CoverageEntry, type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { readStoryCriteria } from "@nexus/scope-razor/criterion-ids";
import { recordSections } from "@nexus/scope-razor/record";
import { isCitingRecord, readServes } from "@nexus/scope-razor/serves";
import { type Runner } from "@nexus/workspace/run";

export type CoverageResult = { ok: true; coverage: CoverageEntry[] | undefined; gaps: string[] | undefined } | { ok: false; message: string };

/** One story's issue body, or undefined when it cannot be read. */
export type StoryReader = (story: number) => string | undefined;

/** Read a story issue body from the issues repository through `gh`. */
export function ghStoryReader(run: Runner, cwd: string, issuesRepo: string): StoryReader {
    return (story: number): string | undefined => {
        const r = run("gh", ["api", `repos/${issuesRepo}/issues/${story}`], { cwd });
        if (r.status !== 0) return undefined;
        try {
            const body: unknown = (JSON.parse(r.stdout) as Record<string, unknown>)["body"];
            return typeof body === "string" ? body : "";
        } catch {
            return undefined;
        }
    };
}

/**
 * The coverage list for `judgments`, or undefined coverage when the record is absent or was filed
 * before criteria citations (D3). `covered` is the stories the pull request covers.
 */
export function coverageFor(input: { recordBody: string | undefined; covered: readonly number[]; judgments: Judgments; readStory: StoryReader }): CoverageResult {
    const { recordBody, covered, judgments, readStory } = input;
    if (recordBody === undefined || !isCitingRecord(recordBody)) return { ok: true, coverage: undefined, gaps: undefined };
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
        if (body === undefined) return { ok: false, message: `story ${story} cannot be read, so the criterion marks cannot be worked out; nothing was written.` };
        live.set(story, new Set(readStoryCriteria(body).live.flatMap((c) => (c.id === undefined ? [] : [c.id]))));
    }
    const marks = guaranteeMarks(judgments, citations.map((c) => c.guarantee));
    return { ok: true, coverage: criterionMarks(citations, marks, live), gaps: criterionGaps(citations, live) };
}
