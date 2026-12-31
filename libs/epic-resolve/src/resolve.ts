/**
 * The single producer of the materialized epic (decision record: "one resolver … is the only
 * producer of the materialized epic"). Orchestrates the read layer and the serializer over the
 * injected Runner and returns the `epic.md` markdown as a string — it does not write (so idempotency
 * is testable by comparing two returned strings).
 *
 * Fail-closed (Invariant 2): the epic, its sub-issue list, every referenced story, and every
 * story's `blocked_by` edges must all fetch cleanly. The first failure returns a diagnostic and
 * nothing is serialized — never a partial or silently truncated epic.
 *
 * The sub-issue set is not homogeneous (epic #139): one sub-issue may be the epic's **decision
 * record**. It is identified record-positively (see classify.ts), kept out of the story set, and
 * surfaced as its own recoverable field — so no downstream stage that iterates stories ever acts on
 * a phantom story, and an epic with no record sub-issue resolves byte-identically to before.
 *
 * A story sub-issue may also have been **withdrawn** — cancelled or misfiled when the epic was
 * re-scoped, signalled by an explicit label or by a closure reason of *not planned* or *duplicate*
 * (see classify.ts), either alone sufficing. It stays a sub-issue on GitHub (that is where its
 * supersession trail belongs) but is dropped from the materialized epic, along with any dependency
 * edge onto it: otherwise every stage that iterates stories checks acceptance criteria for work that
 * will never ship. The record is never dropped this way — its own withdrawal is the approval
 * question, decided by state.
 */

import {
    classifyIssueKind,
    featureNeedsIssueType,
    initiativeNeedsIssueType,
    isDeclaredFeature,
    isDeclaredInitiative,
    readKindMarkers,
    resolveKindClassification,
    resolveRecordClassification,
    type RecordClassification,
} from "@nexus/delivery-config/issue-kind";
import { classifySubIssue, isUnplannedEpic, isWithdrawnStory, resolveUnplannedLabel } from "./classify.js";
import { type EpicResolveDiagnostic } from "./diagnostic.js";
import {
    fetchBlockedBy,
    fetchIssue,
    fetchIssueFacts,
    fetchSubIssueNumbers,
    fetchSubIssueTypes,
    resolveRepoSlug,
} from "./gh.js";
import { extractMeta } from "./meta.js";
import { type Runner } from "./run.js";
import { type EpicRecord, type EpicStory, serializeEpic } from "./serialize.js";

/**
 * The epic as the resolver read it, before the serializer rendered it.
 *
 * The markdown is a *presentation* of this, and it is lossy for one thing in particular: a story
 * body is a whole GitHub issue body, and a real one carries its own `## Acceptance Criteria` and
 * `## Notes` headings under the `### Story #<n>` heading the serializer writes. Nothing can read
 * those back out of the rendered document, because at that point a story's own H2 is indistinguishable
 * from the epic's next H2 section. So a consumer that needs what a story *says* — rather than a
 * document to show a human — takes it from here and never parses `markdown` for it.
 */
export interface ResolvedEpic {
    /** The epic issue number. */
    number: number;
    title: string;
    /** The story sub-issues, records and withdrawals already removed, by ascending number. */
    stories: EpicStory[];
    /** story issue number → the issue numbers it is blocked_by, withdrawn blockers already dropped. */
    blockedBy: Map<number, number[]>;
    /**
     * The `owner/repo` this epic (and its stories) were actually read from — the same slug
     * `resolveRepoSlug` already fetches, never a separately re-resolved value. Null only when
     * that fetch itself failed, which is a fail-closed condition the caller already handles.
     */
    issuesRepo: string | null;
    /** Whether the epic's body holds the hidden planning block. */
    planningBlock?: boolean;
}

export type ResolveEpicResult =
    | { ok: true; markdown: string; record: EpicRecord | null; resolved: ResolvedEpic }
    | { ok: false; error: EpicResolveDiagnostic };

export interface ResolveEpicOptions {
    /**
     * Validate that the target is an epic before materializing (the `--from` security boundary,
     * Invariant 18): a non-existent number fails `epic-not-found`, and an issue that is itself a
     * sub-issue (a story) fails `not-an-epic`. Off for the internal stages, which resolve epics
     * they already know are epics.
     */
    requireEpic?: boolean;
    /**
     * Suppress `issuesRepo` (and the `issues_repo:` frontmatter field it drives) even though the
     * repository slug resolves. A single-repo checkout has no ambiguity for the field to resolve
     * — "the current repo" is already what every reference means — so naming it there is noise
     * with no decision behind it. The caller states this (the CLI derives it from the workspace
     * resolver, `resolveWorkspace(...).mode === "single-repo"`) rather than the resolver
     * inferring it, which would need a filesystem read this otherwise fs-free module does not make.
     */
    singleRepo?: boolean;
    /**
     * The repository the epic's issues live in, as `owner/repo`, when it is not the checkout's own
     * (a configured `epic-repo`). Every read then names it; left out, each read uses the checkout's
     * repository exactly as before.
     */
    repo?: string;
}

/** `owner/repo`, or a host-qualified `host/owner/repo`, as a slug; null for anything else. */
function parseRepo(repo: string): { owner: string; repo: string } | null {
    const parts = repo.trim().split("/").filter((p) => p !== "");
    return parts.length < 2 ? null : { owner: parts[parts.length - 2], repo: parts[parts.length - 1] };
}

/**
 * Resolve an epic issue number into materialized `epic.md` markdown.
 *
 * @param run  the process seam (`gh` calls run with `cwd` = `targetRoot`)
 * @param targetRoot  the repo root whose issues to query (single-repo root, or the workspace hub)
 * @param epicNumber  the epic issue number — the sole join key
 * @param opts  resolution options (see {@link ResolveEpicOptions})
 */
export function resolveEpic(
    run: Runner,
    targetRoot: string,
    epicNumber: number,
    opts: ResolveEpicOptions = {},
): ResolveEpicResult {
    const named = opts.repo === undefined ? null : parseRepo(opts.repo);
    if (opts.repo !== undefined && named === null) {
        return { ok: false, error: { problem: "gh-failed", message: `the issues repository "${opts.repo}" is not of the form owner/repo` } };
    }
    const slug = named === null ? resolveRepoSlug(run, targetRoot) : ({ ok: true, slug: named } as const);
    if (!slug.ok) return slug;
    const on = named ?? undefined;

    const epic = fetchIssue(run, targetRoot, epicNumber, "epic-not-found", on);
    if (!epic.ok) return epic;

    // An initiative is a planning container: no decision record is written against it and no
    // conformance check runs on it (decision record #786, D11). Left alone it resolves as an epic
    // whose stubs read as stories, and close and analyze can reach one by walking up from a branch
    // whose linked issue is an epic. So every path refuses it here, by name. The check reads only
    // the initiative marker, through the reading that cannot fail, so it adds no failure for any
    // other issue; where the label answers, it adds no read either.
    const kindMarkers = readKindMarkers(targetRoot);
    let epicType: string | null = null;
    if (initiativeNeedsIssueType(kindMarkers) || featureNeedsIssueType(kindMarkers)) {
        const typed = fetchIssueFacts(run, targetRoot, slug.slug, epicNumber);
        // Under `types` the issue type is the only marker, so an unreadable one is fatal. Under
        // `legacy-auto` the label is the primary marker and the type only adds to it.
        if (!typed.ok && kindMarkers.mode === "types") return typed;
        if (typed.ok) epicType = typed.facts.issueType;
    }
    if (isDeclaredInitiative(kindMarkers, { labels: epic.issue.labels, issueType: epicType })) {
        return {
            ok: false,
            error: {
                problem: "is-an-initiative",
                message:
                    `#${epicNumber} is filed as an initiative, not an epic. An initiative is a planning ` +
                    `container for the epics under it: it has no stories, no decision record and nothing ` +
                    `to check or close. Pass the issue number of one of its epics instead.`,
            },
        };
    }

    // A feature issue is a planning record, not work: it has no parent and no stories, so under
    // the unmarked-and-parentless rule it would resolve as an epic with nothing in it (decision
    // record #1010, D4). Refuse it by name, beside the initiative. The reading cannot fail and is
    // empty while features are kept in the docs tree, so it adds no failure and no read there.
    if (isDeclaredFeature(kindMarkers, { labels: epic.issue.labels, issueType: epicType })) {
        return {
            ok: false,
            error: {
                problem: "is-a-feature",
                message:
                    `#${epicNumber} is filed as a feature, not an epic. A feature is a planning record ` +
                    `that the epics under it are related to: it has no stories, no decision record and ` +
                    `nothing to check or close. Pass the issue number of one of its epics instead.`,
            },
        };
    }

    if (opts.requireEpic) {
        // What the target is filed as, read from the declared classification — not inferred from
        // the issue graph's shape. "Has a parent, therefore a story" was the shape rule here, and
        // it rejects every genuine epic in a repository that files epics under initiatives.
        const kinds = resolveKindClassification(targetRoot);
        if (!kinds.ok) return kinds;
        const facts = fetchIssueFacts(run, targetRoot, slug.slug, epicNumber);
        if (!facts.ok) return facts;
        const kind = classifyIssueKind(kinds.classification, {
            number: epicNumber,
            labels: facts.facts.labels,
            issueType: facts.facts.issueType,
        });
        if (!kind.ok) return kind;

        // An issue filed as something else is refused by name. An issue filed as nothing in
        // particular is refused only when it is a sub-issue of something — the pre-classification
        // rule, kept so a repository that labels no issue at all still resolves its epics.
        const filedAs: string | null =
            kind.kind === "story" ? "a story" : kind.kind === "record" ? "a decision record" : null;
        if (kind.kind !== "epic" && (filedAs !== null || facts.facts.parent !== null)) {
            const parentNote: string = facts.facts.parent !== null ? ` (sub-issue of #${facts.facts.parent})` : "";
            return {
                ok: false,
                error: {
                    problem: "not-an-epic",
                    message:
                        `#${epicNumber}${parentNote} is ${filedAs === null ? "not filed as an epic" : `filed as ${filedAs}`}` +
                        `, not an epic; pass the epic's own issue number to --from.`,
                },
            };
        }
    }

    // An unplanned epic — an epic stub — is a real epic issue with no planning meta block and no
    // story sub-issues yet (epic #185). Materializing one would emit an epic whose story set is
    // empty, which every downstream stage reads as "an epic that plans nothing" rather than "work
    // nobody has planned". Refuse it by name instead (Invariant 14).
    if (epic.issue.labels.length > 0) {
        const unplanned = resolveUnplannedLabel(targetRoot);
        if (!unplanned.ok) return unplanned;
        if (isUnplannedEpic(epic.issue.labels, unplanned.label)) {
            return {
                ok: false,
                error: {
                    problem: "epic-not-planned",
                    message:
                        `#${epicNumber} carries the '${unplanned.label}' label: it is an epic that has been ` +
                        `identified but not yet planned, so it has no stories to resolve. ` +
                        `Plan it first with \`/nxs.epic ${epicNumber}\`, then re-run.`,
                },
            };
        }
    }

    const subs = fetchSubIssueNumbers(run, targetRoot, slug.slug, epicNumber);
    if (!subs.ok) return subs;

    // Classification is resolved once per run, and only when there is something to classify — an
    // epic with no sub-issues never invokes the resolver, so it cannot fail on a checkout that
    // carries no publishing resolver at all.
    let classification: RecordClassification | null = null;
    let issueTypes = new Map<number, string>();
    if (subs.numbers.length > 0) {
        const resolved = resolveRecordClassification(targetRoot);
        if (!resolved.ok) return resolved;
        classification = resolved.classification;
        if (classification.mode !== "labels") {
            const types = fetchSubIssueTypes(run, targetRoot, slug.slug, epicNumber);
            // Under `types` the answer decides classification, so a failure is fatal. Under
            // `legacy-auto` the label is the primary marker and a repo without the issue-types
            // feature must keep resolving exactly as before.
            if (!types.ok && classification.mode === "types") return types;
            if (types.ok) issueTypes = types.types;
        }
    }

    const stories: EpicStory[] = [];
    const blockedBy = new Map<number, number[]>();
    const withdrawn = new Set<number>();
    let record: EpicRecord | null = null;
    for (const subNumber of subs.numbers) {
        const sub = fetchIssue(run, targetRoot, subNumber, "subissue-fetch-failed", on);
        if (!sub.ok) return sub;

        const kind =
            classification === null
                ? "story"
                : classifySubIssue(classification, {
                      labels: sub.issue.labels,
                      issueType: issueTypes.get(subNumber) ?? null,
                  });

        if (kind === "record") {
            if (record !== null) {
                return {
                    ok: false,
                    error: {
                        problem: "multiple-record-subissues",
                        message:
                            `epic #${epicNumber} has more than one decision-record sub-issue ` +
                            `(#${record.number} and #${subNumber}); an epic has at most one — ` +
                            `detach or reclassify the extra one and re-run.`,
                    },
                };
            }
            record = { number: subNumber, state: sub.issue.state.toLowerCase() === "closed" ? "closed" : "open" };
            continue;
        }

        // A withdrawn story is out of the epic's scope, so it is dropped before it can reach the
        // story set. Its closure state cannot decide this — a delivered story is closed too — and it
        // stays a sub-issue on GitHub, where its supersession trail belongs.
        if (isWithdrawnStory(sub.issue.labels, sub.issue.state, sub.issue.stateReason)) {
            withdrawn.add(subNumber);
            continue;
        }

        stories.push({ number: sub.issue.number, title: sub.issue.title, body: sub.issue.body });

        const deps = fetchBlockedBy(run, targetRoot, subNumber, on);
        if (!deps.ok) return deps;
        blockedBy.set(subNumber, deps.numbers);
    }

    // An edge onto a withdrawn story would render as a bare `#<n>` — a dangling pointer to work that
    // will never ship. The blocker is gone, so the edge is gone. Applied after the walk, because a
    // story may be blocked by one withdrawn later in the sub-issue order.
    if (withdrawn.size > 0) {
        for (const [storyNumber, deps] of blockedBy) {
            blockedBy.set(
                storyNumber,
                deps.filter((n) => !withdrawn.has(n)),
            );
        }
    }

    const { rawFrontmatter, body } = extractMeta(epic.issue.body);
    // Ascending issue number, matching the order the serializer renders in, so the structured
    // result and the markdown never disagree about which story comes first.
    stories.sort((a, b) => a.number - b.number);
    const issuesRepo = opts.singleRepo ? null : `${slug.slug.owner}/${slug.slug.repo}`;
    return {
        ok: true,
        record,
        resolved: { number: epic.issue.number, title: epic.issue.title, stories, blockedBy, issuesRepo, planningBlock: rawFrontmatter !== null },
        markdown: serializeEpic({
            epic: { number: epic.issue.number, title: epic.issue.title, body, rawFrontmatter, issuesRepo },
            stories,
            blockedBy,
            record,
        }),
    };
}
