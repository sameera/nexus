/**
 * `nexus review-origin` — where the lines behind `/nxs.code-review`'s findings came from. A pull
 * request in a stack shows its parent's lines in its own diff when both have the same base, so a
 * finding on such a line belongs to the parent's review. This command reads GitHub, posts nothing
 * and uses no model judgment.
 *
 * A **contained** pull request is open, has the same base branch, and has a head that is one of
 * this pull request's own commits. A pull request with the same head is not contained, and neither
 * is one whose head is already in the base. The **parent** is the contained pull request with the
 * fewest commits between its head and this one's, and the lower number when two are equally near.
 *
 * A finding is **inherited** — its line is already in the parent — only when this pull request's own
 * diff adds the line, and the line is not in the changed lines since the parent. An unchanged line
 * beside a parent's edit came from the base, so it is this pull request's own. Only the nearest
 * contained pull request is compared: when two are not stacked on each other, the other one's lines
 * count as this pull request's own. Where GitHub left the evidence out, the finding counts as
 * this pull request's own: that is the stricter result, because an inherited finding cannot make
 * the recommended verdict request changes.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { defaultRunner, type Runner } from "@nexus/workspace/run";
import { diffLinesByFile, isPositiveInteger, isText, jsonLines, pullDiffLines, reviewRepo, type DiffFile, type DiffLines, type GhRead, type ReviewRepo } from "./review-github.js";

interface ReviewOriginIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

export const REVIEW_ORIGIN_USAGE: string = [
    "  nexus review-origin --pr <N> --repo <owner/repo or host/owner/repo> --findings <path>",
    "                      [--head <sha>]",
    "      Say which findings of a review are on lines that another open pull request already has.",
    "      The file holds { findings: [{ path, line }] }, with lines at the head. A contained pull",
    "      request is open, has the same base branch, and has a head that is one of this pull",
    "      request's own commits; the parent is the nearest one. A finding is inherited when this",
    "      pull request's diff adds its line and the line did not change since the parent. It counts",
    "      as own when there is no parent, when the line is only context in the diff, or when GitHub",
    "      left out the diff that would tell. Only the parent is compared: when two contained pull",
    "      requests are not stacked on each other, the other one's lines count as own. Reads GitHub",
    "      and posts nothing. Prints { command, pr, head, parent: { pr, head } | null, contained,",
    "      findings: [{ finding, inherited }] }, in the file's order. Exits 2 on bad arguments, and",
    "      1, printing no result, when the file cannot be used (findings-malformed), a read fails",
    "      (read-failed), or the pull request's head is not --head (head-moved).",
].join("\n");

/** GitHub's compare endpoint lists at most this many files, and gives no sign that it left some out. */
const COMPARE_FILE_LIMIT = 300;

interface Finding {
    path: string;
    line: number;
}

/** A pull request, as GitHub's pull-request and pull-request-list endpoints return it. */
interface Pull {
    number: number;
    head: { sha: string };
    base: { ref: string };
}

/** GitHub's compare answer. `files` is absent when GitHub sends no file list. */
interface Comparison {
    status: string;
    ahead_by: number;
    files?: DiffFile[] | null;
}

/** A reason to stop with no result. The message starts with the stop's code. */
class Stop extends Error {}

/** A read's output, or a stop that names what could not be read. */
function need(what: string, read: GhRead): string {
    if (!read.ok) throw new Stop(`read-failed: could not read ${what}: ${read.message}`);
    return read.stdout;
}

/** Read the findings, or say what is wrong with them. */
function readFindings(file: string): Finding[] | string {
    let raw: unknown;
    try {
        raw = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
        return `cannot read ${file} as JSON: ${(e as Error).message}`;
    }
    const list: unknown = (raw as { findings?: unknown } | null)?.findings;
    if (!Array.isArray(list) || list.length === 0) return "findings must be a non-empty list";
    const bad: number = list.findIndex((f: Partial<Finding> | null) => !isText(f?.path) || !isPositiveInteger(f?.line));
    return bad === -1 ? (list as Finding[]) : `finding ${bad + 1} needs path and line`;
}

export function runReviewOrigin(argv: string[], io: ReviewOriginIo, run: Runner = defaultRunner): number {
    const flags: Record<string, string | undefined> = {};
    for (let i = 0; i < argv.length; i += 2) {
        if (!["--pr", "--repo", "--findings", "--head"].includes(argv[i])) {
            io.stderr(`unknown argument for review-origin: ${argv[i]}\nusage:\n${REVIEW_ORIGIN_USAGE}`);
            return 2;
        }
        flags[argv[i]] = argv[i + 1];
    }
    const pr = Number(flags["--pr"]);
    const repoFlag: string | undefined = flags["--repo"];
    const findingsFlag: string | undefined = flags["--findings"];
    if (!isPositiveInteger(pr) || !isText(repoFlag) || !isText(findingsFlag) || ("--head" in flags && !isText(flags["--head"]))) {
        io.stderr(`review-origin needs --pr, --repo and --findings, and a commit when --head is given.\nusage:\n${REVIEW_ORIGIN_USAGE}`);
        return 2;
    }
    const findings: Finding[] | string = readFindings(path.resolve(io.cwd, findingsFlag));
    if (typeof findings === "string") {
        io.stderr(`review-origin findings-malformed: ${findings}.`);
        return 1;
    }
    try {
        io.stdout(JSON.stringify(originOf(pr, flags["--head"], findings, reviewRepo(repoFlag, io.cwd, run))));
        return 0;
    } catch (e) {
        if (!(e instanceof Stop)) throw e;
        io.stderr(`review-origin ${e.message}. The contained pull requests were not checked.`);
        return 1;
    }
}

function originOf(pr: number, expectedHead: string | undefined, findings: Finding[], repo: ReviewRepo): object {
    const pull = `repos/${repo.slug}/pulls/${pr}`;
    /** What `to` has that `from` does not. One commit per page, because only the count is read; the files come with the first page. */
    const compare = (from: string, to: string): Comparison => {
        const range = `${encodeURIComponent(from)}...${encodeURIComponent(to)}`;
        return JSON.parse(need(`the comparison ${from}...${to}`, repo.gh(`repos/${repo.slug}/compare/${range}?per_page=1`))) as Comparison;
    };

    const own = JSON.parse(need(`pull request ${repo.slug}#${pr}`, repo.gh(pull))) as Pull & { commits: number };
    const head: string = own.head.sha;
    if (expectedHead !== undefined && head !== expectedHead) {
        throw new Stop(`head-moved: the head of ${repo.slug}#${pr} is ${head}, not ${expectedHead}`);
    }
    const open = jsonLines<Pull>(need("the open pull requests", repo.gh("--paginate", `repos/${repo.slug}/pulls?state=open&per_page=100`, "--jq", ".[]")));
    const commits = jsonLines<{ sha: string }>(need("the pull request's commits", repo.gh("--paginate", `${pull}/commits?per_page=100`, "--jq", ".[]")));
    const listed = new Set<string>(commits.map((c) => c.sha));
    // GitHub lists at most 250 commits of a pull request. Past that, only a comparison tells.
    const complete: boolean = listed.size >= own.commits;

    const contained = open
        .filter((p) => p.base.ref === own.base.ref && p.head.sha !== head && (!complete || listed.has(p.head.sha)))
        .map((p) => ({ pr: p.number, head: p.head.sha, since: compare(p.head.sha, head) }))
        .filter((p) => p.since.status === "ahead" && compare(own.base.ref, p.head).ahead_by > 0)
        .sort((a, b) => a.pr - b.pr);
    // Array.prototype.sort is stable, so of two equally near the lower number comes first.
    const parent = [...contained].sort((a, b) => a.since.ahead_by - b.since.ahead_by)[0];

    let inherited: (f: Finding) => boolean = () => false;
    if (parent !== undefined) {
        const files: DiffFile[] | null | undefined = parent.since.files;
        if (files === null || files === undefined) throw new Stop(`read-failed: the comparison ${parent.head}...${head} came back without its file list`);
        const diff = pullDiffLines(repo, pr);
        if (typeof diff === "string") throw new Stop(`read-failed: could not read the pull request's changed files: ${diff}`);
        const since = diffLinesByFile(files);
        const allFiles: boolean = files.length < COMPARE_FILE_LIMIT;
        inherited = (f) => {
            if (diff.get(f.path)?.added.has(f.line) !== true) return false;
            const lines: DiffLines | null | undefined = since.get(f.path);
            if (lines === undefined) return allFiles;
            return lines !== null && !lines.changed.has(f.line);
        };
    }

    return {
        command: "review-origin",
        pr,
        head,
        parent: parent === undefined ? null : { pr: parent.pr, head: parent.head },
        contained: contained.map((p) => p.pr),
        findings: findings.map((f, i) => ({ finding: i + 1, inherited: inherited(f) })),
    };
}
