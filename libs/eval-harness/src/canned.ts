import { issueCreates, type CannedRoute, type CannedTable } from "./fake-gh.js";
import { statedBy, viewOf, type StatedRepository } from "./repository-read.js";
import { TRIAL_BRANCH } from "./trial-folder.js";

/** A private repository, stated once under the call that asks for it; `repositoryRead` answers every form of the question from it. */
function statedAs(call: string, repo: string): CannedRoute {
    const stated: StatedRepository = { nameWithOwner: repo, url: `https://github.com/${repo}`, isPrivate: true, defaultBranchRef: { name: TRIAL_BRANCH } };
    return { match: { pattern: `^${call}$` }, result: { stdout: `${JSON.stringify(stated)}\n` } };
}

/**
 * The issues repository, which is also the checkout's own. It is private because that is neutral:
 * `/nxs.epic` warns of a public asset store under a private repository, and notes a private store
 * under a public one. The assets task's store is private.
 */
export function repoReads(repo: string): CannedRoute[] {
    return [
        statedAs(statedBy(), repo),
        statedAs(statedBy(repo), repo),
        // Any other view of this repository prints its name; a view that names another has no answer.
        { match: { pattern: `${viewOf(repo)}|^repo view(?! (?:-R |--repo[ =])?[^-\\s])` }, result: { stdout: `${repo}\n` } },
    ];
}

/** A repository a stage reads only by its name, such as the asset store. */
export function namedRepoReads(repo: string): CannedRoute[] {
    return [statedAs(statedBy(repo), repo), { match: { pattern: viewOf(repo) }, result: { stdout: `${repo}\n` } }];
}

/** The issues the repository's listing holds before the run: none. The run's own are added to it. */
export const NO_ISSUES_BEFORE: CannedRoute = { match: { pattern: "^issue list\\b" }, result: { stdout: "[]\n" } };

/** The view of an issue the run may still create but has not, refused as real `gh` refuses it. Once created, the issue memory answers. */
export function notCreatedYet(numbers: number[]): CannedRoute {
    const stderr = "GraphQL: Could not resolve to an issue or pull request with that number. (repository.issue)\n";
    return { match: { pattern: `^issue view (${numbers.join("|")}) (.* )?--json\\b` }, result: { status: 1, stderr } };
}

/** The write that marks one issue blocked by another. */
export const BLOCKER_LINK: CannedRoute = { match: { pattern: "^api (?=.*\\bissue_id=\\d+).*repos/\\S+/issues/\\d+/dependencies/blocked_by\\b" }, result: { stdout: "{}\n" } };

/**
 * The canned answers every filing task shares, for a repository that classifies by labels: the
 * filing commands' lookups, issue creates numbered in order, and the other writes. The issue
 * memory answers every read of what those writes made. A task puts its own routes ahead of these.
 */
export function filingGithub(repo: string, numbers: number[]): CannedTable {
    return [
        { match: "auth status", result: {} },
        ...repoReads(repo),
        { match: "label create", result: {} },
        { match: "label list", result: { stdout: "[]\n" } },
        issueCreates(repo, numbers),
        NO_ISSUES_BEFORE,
        notCreatedYet(numbers),
        { match: { pattern: "^issue (edit|comment) (https://\\S+/issues/)?\\d+" }, result: {} },
        BLOCKER_LINK,
        { match: "addSubIssue", result: { stdout: "{}" } },
    ];
}
