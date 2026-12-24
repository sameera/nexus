/**
 * The check on every criterion a drafted verdict names (epic #1095, story #1171; decision D5, G11
 * to G13).
 *
 * The name a result carries is the key an answer-recording run carries that result forward by, so
 * a wrong name from the model would split a criterion's history or attach it to another criterion.
 * The check reads each cited story as it is on GitHub now. In a story that carries IDs, `AC<k>` is
 * an ID and never a position, a criterion with an ID is never named by position, and an ID that
 * names no live criterion (a removed line included) is reported. Nothing is applied for it.
 */

import { type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { type StoryCriteria, liveCriterionTexts, readStoryCriteria } from "@nexus/scope-razor/criterion-ids";
import { type EpicVerdictsDiagnostic } from "./diagnostic.js";
import { type Runner } from "./run.js";
import { readStoryBody } from "./story-body.js";

/** A criterion citation: the qualified `1169:AC2`, the older `#1169 AC2`, or `#1169 position 4`. */
const CITATION: RegExp = /#?(\d+):AC(\d+)\b|#(\d+)[ \t]+AC(\d+)\b|#(\d+)[ \t]+position[ \t]+(\d+)\b/g;

interface Citation {
    text: string;
    story: number;
    kind: "id" | "position";
    n: number;
    qualified: boolean;
}

export interface CitationProblem {
    about: string;
    reason: string;
}

function citationsIn(about: string): Citation[] {
    return [...about.matchAll(CITATION)].map((m: RegExpMatchArray): Citation => {
        if (m[1] !== undefined) return { text: m[0], story: Number(m[1]), kind: "id", n: Number(m[2]), qualified: true };
        if (m[3] !== undefined) return { text: m[0], story: Number(m[3]), kind: "id", n: Number(m[4]), qualified: false };
        return { text: m[0], story: Number(m[5]), kind: "position", n: Number(m[6]), qualified: false };
    });
}

/** Every `about` of the verdict that can name a criterion: criterion results, and findings. */
function citedAbouts(judgments: Judgments): string[] {
    return [
        ...(judgments.results ?? []).filter((r) => r.kind === "criterion").map((r) => r.about),
        ...judgments.findings.map((f) => f.about),
    ];
}

/** The stories a verdict cites a criterion of. */
export function citedStories(judgments: Judgments): number[] {
    return [...new Set(citedAbouts(judgments).flatMap((a: string) => citationsIn(a).map((c: Citation) => c.story)))];
}

function problemFor(c: Citation, story: StoryCriteria): string | null {
    const carriesIds: boolean = story.live.some((l) => l.id !== undefined);
    if (c.kind === "id") {
        if (!carriesIds) {
            return c.qualified ? `${c.text} names an ID, but story ${c.story} carries no criterion IDs` : null;
        }
        const live = story.live.some((l) => l.id === c.n);
        if (live) return null;
        return story.removed.includes(c.n)
            ? `AC${c.n} of story ${c.story} is a removed line, not a criterion`
            : `AC${c.n} names no criterion of story ${c.story}`;
    }
    const at = story.live.find((l) => l.position === c.n);
    if (at === undefined) return `position ${c.n} names no live criterion of story ${c.story}`;
    if (!carriesIds) return `story ${c.story} carries no criterion IDs, so its criteria are named AC<k> by position`;
    if (at.id !== undefined) return `position ${c.n} of story ${c.story} has the ID AC${at.id}; name it ${c.story}:AC${at.id}`;
    return null;
}

/**
 * The text of the one criterion `name` names, read from its story as it is now. Markdown emphasis is
 * dropped, since the verdict shows it as a quotation. `covered` limits the stories it may belong to.
 */
export function criterionText(
    name: string,
    covered: readonly number[] | undefined,
    readStory: (story: number) => string | undefined,
): { ok: true; text: string } | { ok: false; reason: string } {
    const cited: Citation[] = citationsIn(name);
    if (cited.length !== 1 || cited[0].text !== name.trim()) return { ok: false, reason: "that is not one criterion's name, such as 1169:AC2" };
    const c: Citation = cited[0];
    if (covered !== undefined && !covered.includes(c.story)) return { ok: false, reason: `the pull request does not cover story ${c.story}` };
    const body: string | undefined = readStory(c.story);
    if (body === undefined) return { ok: false, reason: `story ${c.story} cannot be read` };
    const story: StoryCriteria = readStoryCriteria(body);
    const problem: string | null = problemFor(c, story);
    if (problem !== null) return { ok: false, reason: problem };
    // In a story with no IDs, `AC<k>` is the criterion's place among the live ones.
    const byId: boolean = c.kind === "id" && story.live.some((l) => l.id !== undefined);
    const at = story.live.find((l) => (byId ? l.id : l.position) === c.n);
    const text: string = at === undefined ? "" : liveCriterionTexts(body)[at.position - 1].replace(/\*\*|__/g, "").trim();
    return text === "" ? { ok: false, reason: `story ${c.story} gives it no text` } : { ok: true, text };
}

/** Every citation in the verdict that is unknown, removed, or names an ID'd criterion by position. */
export function criterionCitationProblems(judgments: Judgments, stories: ReadonlyMap<number, string>): CitationProblem[] {
    const problems: CitationProblem[] = [];
    for (const about of citedAbouts(judgments)) {
        for (const c of citationsIn(about)) {
            const body: string | undefined = stories.get(c.story);
            const reason: string | null = body === undefined ? `story ${c.story} was not read` : problemFor(c, readStoryCriteria(body));
            if (reason !== null) problems.push({ about: c.text, reason });
        }
    }
    return problems;
}

/**
 * Read each cited story from `storyRepo` and judge the citations. A story that cannot be read
 * refuses, because unread is not "no criteria". Reads only; writes nothing.
 */
export function checkCriterionCitations(
    run: Runner,
    cwd: string,
    judgments: Judgments,
    storyRepo: string,
): { ok: true } | { ok: false; error: EpicVerdictsDiagnostic } {
    const bodies: Map<number, string> = new Map();
    for (const story of citedStories(judgments)) {
        const r = readStoryBody(run, cwd, storyRepo, story);
        if (!r.ok) {
            return {
                ok: false,
                error: { problem: "criterion-citation", message: `story ${story} cannot be read from ${storyRepo}, so the criteria the drafted verdict names in it cannot be checked (${r.reason}). Nothing is published.` },
            };
        }
        bodies.set(story, r.body);
    }
    const problems: CitationProblem[] = criterionCitationProblems(judgments, bodies);
    if (problems.length === 0) return { ok: true };
    const listed: string = problems.map((p: CitationProblem) => `${p.about} (${p.reason})`).join("; ");
    return {
        ok: false,
        error: {
            problem: "criterion-citation",
            message: `the drafted verdict names a criterion wrongly: ${listed}. Nothing is applied or carried forward for an unknown ID. Name each criterion by its ID as \`<story>:AC<k>\`, or \`#<story> position <k>\` when it has none, then run \`nexus verdict-items\` again and check the body it writes.`,
        },
    };
}
