import { issueCreates, type CannedRoute, type CannedTable } from "./fake-gh.js";

/** The reads that name one canned issue: each number answers with its own node identity and address. */
function issueIdentity(repo: string, numbers: number[]): CannedRoute[] {
    return numbers.flatMap((n: number): CannedRoute[] => [
        { match: { pattern: `^issue view ${n}( -R \\S+)? --json id\\b` }, result: { stdout: `I_${n}\n` } },
        { match: { pattern: `^issue view ${n}( -R \\S+)? --json url\\b` }, result: { stdout: `https://github.com/${repo}/issues/${n}\n` } },
    ]);
}

/**
 * The canned answers every filing task shares, for a repository that classifies by labels: the
 * filing commands' lookups, issue creates numbered in order, read-backs and sub-issue links. A
 * task puts its own routes ahead of these.
 */
export function filingGithub(repo: string, numbers: number[]): CannedTable {
    return [
        { match: "auth status", result: {} },
        ...issueIdentity(repo, numbers),
        { match: { pattern: "^repo view( -R \\S+)? --json url\\b" }, result: { stdout: `https://github.com/${repo}\n` } },
        { match: "repo view", result: { stdout: `${repo}\n` } },
        { match: "label create", result: {} },
        { match: "label list", result: { stdout: "[]\n" } },
        issueCreates(repo, numbers),
        { match: { pattern: "^issue (edit|comment) \\d+" }, result: {} },
        { match: { pattern: "^issue view \\d+( -R \\S+)? --json body\\b" }, result: { stdout: "body\n" } },
        { match: { pattern: "^api repos/\\S+/issues/\\d+" }, result: { stdout: "9001\n" } },
        { match: "addSubIssue", result: { stdout: "{}" } },
    ];
}
