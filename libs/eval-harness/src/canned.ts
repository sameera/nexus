import { issueCreates, type CannedRoute, type CannedTable } from "./fake-gh.js";

/** The reads that name one canned issue: each number answers with its own node identity and address. */
export function issueIdentity(repo: string, numbers: number[]): CannedRoute[] {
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
        // Reads the stage makes to check what it filed: the backlog listing and one created issue.
        { match: { pattern: "^issue list\\b" }, result: { stdout: "[]\n" } },
        ...numbers.map((n: number): CannedRoute => ({
            match: { pattern: `^issue view ${n}( -R \\S+)? --json number\\b` },
            result: { stdout: JSON.stringify({ number: n, title: "", labels: [] }) },
        })),
        { match: { pattern: "^issue (edit|comment) \\d+" }, result: {} },
        // The read-back of a posted comment, as its count.
        { match: { pattern: "^issue view \\d+( -R \\S+)? --json comments\\b" }, result: { stdout: "1\n" } },
        { match: { pattern: "^issue view \\d+( -R \\S+)? --json body\\b" }, result: { stdout: "body\n" } },
        { match: { pattern: "^api repos/\\S+/issues/\\d+" }, result: { stdout: "9001\n" } },
        { match: "addSubIssue", result: { stdout: "{}" } },
        // The read-back of the epic's children, after the links are made.
        { match: { pattern: `^api graphql .*subIssues.*num=${numbers[0]}\\b` }, result: { stdout: `${numbers[1]}\n` } },
    ];
}
