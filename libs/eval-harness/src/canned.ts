import { issueCreates, type CannedRoute, type CannedTable } from "./fake-gh.js";

/** The repository's name and address, in the forms `gh repo view` prints them. */
export function repoReads(repo: string): CannedRoute[] {
    const url = `https://github.com/${repo}`;
    return [
        { match: { pattern: "^repo view( -R \\S+)? --json nameWithOwner$" }, result: { stdout: `${JSON.stringify({ nameWithOwner: repo })}\n` } },
        { match: { pattern: "^repo view( -R \\S+)? --json (nameWithOwner,url|url,nameWithOwner)$" }, result: { stdout: `${JSON.stringify({ nameWithOwner: repo, url })}\n` } },
        { match: { pattern: "^repo view( -R \\S+)? --json url\\b" }, result: { stdout: `${url}\n` } },
        { match: "repo view", result: { stdout: `${repo}\n` } },
    ];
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
