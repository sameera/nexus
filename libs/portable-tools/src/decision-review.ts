/**
 * `nexus decision-review prepare` — the deterministic start of `/nxs.decision-review`.
 *
 * The skill reviews a decision record with the lead. Everything before its first judgement is
 * mechanical, and this command does it in code so the model spends no turns on it:
 *
 * - **The argument.** A bare issue number, with or without `#`. Anything else is refused before a
 *   single read, with the question the skill would otherwise ask.
 * - **The epic and the record.** The number may be the epic's or its record's. The epic is
 *   materialized by the shared resolver; a number that resolves to nothing with stories or a
 *   record is tried as a record, through its parent. No record, a story's number, or a record
 *   closed as not planned (withdrawn) is refused by name.
 * - **The outcome.** Whose record it is (its author against the signed-in login) decides whether
 *   the review ends in a comment for the author or a `--revise` run for the lead.
 * - **The sources.** The record's body and comments, the epic's and its stories' comments, the
 *   parent initiative with its comments and its other children, and every issue or pull request
 *   the record cites, each written whole to a file under the gitignored run folder. Nothing is
 *   summarised or judged: the model reads these files.
 *
 * It writes nothing to GitHub.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fetchParentNumber, fetchSubIssueNumbers, resolveRepoSlug, type RepoSlug } from "@nexus/epic-resolve/gh";
import { renderDiagnostic } from "@nexus/epic-resolve/render";
import { resolveEpic, type ResolveEpicResult } from "@nexus/epic-resolve/resolve";
import { writeMaterializedEpic } from "@nexus/epic-resolve/write";
import { defaultRunner, type Runner } from "@nexus/workspace/run";
import { resolveWorkspace, type ResolveResult } from "@nexus/workspace/resolve";
import { renderWorkspaceStatus } from "@nexus/workspace/status";

interface DecisionReviewIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

export const DECISION_REVIEW_SUBVERBS: readonly string[] = ["prepare"];

export const DECISION_REVIEW_USAGE: string = [
    "  nexus decision-review prepare <N> [--root <startDir>]",
    "      The start of /nxs.decision-review. <N> is the epic's issue number or its decision",
    "      record's (674 or '#674'); anything else exits 2 before any read. Resolves the epic",
    "      (materializing epic.md) and its record, and writes the sources the review reads, whole,",
    "      under .nexus/tmp/decision-review/record-<R>/: the record's body and comments, the epic's",
    "      and its stories' comments, the parent initiative with its comments and other children",
    "      (a closed child's comments in their own file),",
    "      and every issue or pull request the record cites. Prints { epic, record, targetRoot,",
    "      issuesRepo, epicPath, dir, recordState, recordApproved, recordAuthor, lead,",
    "      leadsOwnRecord, outcome: review-comment|revise-run, files, initiative, siblings, cited,",
    "      unreadable, checkouts }. Exits 1, writing nothing, when the epic has no record, the",
    "      number is a story's, the record was closed as not planned (withdrawn), or a read fails;",
    "      a cited issue it cannot read is listed in unreadable instead. Writes nothing to GitHub.",
].join("\n");

const ASK: string =
    "decision-review needs the epic's or its decision record's issue number, as 674 or #674. " +
    "A pull request, a story, a path or owner/repo#N is not reviewed.";

/** One issue or pull request as read for the review, comments included. */
interface ReadIssue {
    repo: string;
    number: number;
    title: string;
    body: string;
    state: "open" | "closed";
    stateReason: string | null;
    author: string;
    /** Null for an issue; whether it merged, for a pull request. */
    merged: boolean | null;
    comments: Array<{ login: string; createdAt: string; body: string }>;
}

type Read<T> = { ok: true; value: T } | { ok: false; message: string };

class Refusal extends Error {}

const slugText = (s: RepoSlug): string => `${s.owner}/${s.repo}`;

function parseTarget(argv: string[]): { target: number; root: string | undefined } | null {
    const positional: string[] = [];
    let root: string | undefined;
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--root") root = argv[++i];
        else positional.push(argv[i]);
    }
    if (positional.length !== 1) return null;
    const m = /^#?(\d+)$/.exec(positional[0].trim());
    if (m === null || Number(m[1]) <= 0) return null;
    return { target: Number(m[1]), root };
}

function readIssue(run: Runner, cwd: string, repo: string, n: number): Read<ReadIssue> {
    const r = run("gh", ["api", `repos/${repo}/issues/${n}`], { cwd });
    if (r.status !== 0) return { ok: false, message: `reading ${repo}#${n} failed: ${r.stderr.trim() || "unknown gh error"}` };
    let doc: Record<string, unknown>;
    try {
        doc = JSON.parse(r.stdout) as Record<string, unknown>;
    } catch (e) {
        return { ok: false, message: `${repo}#${n} returned unparseable JSON: ${(e as Error).message}` };
    }
    const jq = ".[] | {login: .user.login, createdAt: .created_at, body: .body}";
    const c = run("gh", ["api", "--paginate", `repos/${repo}/issues/${n}/comments?per_page=100`, "--jq", jq], { cwd });
    if (c.status !== 0) return { ok: false, message: `reading the comments of ${repo}#${n} failed: ${c.stderr.trim() || "unknown gh error"}` };
    const comments: ReadIssue["comments"] = [];
    for (const line of c.stdout.split("\n")) {
        if (line.trim() === "") continue;
        try {
            const x = JSON.parse(line) as { login?: string; createdAt?: string; body?: string };
            comments.push({ login: x.login ?? "unknown", createdAt: x.createdAt ?? "", body: x.body ?? "" });
        } catch (e) {
            return { ok: false, message: `a comment on ${repo}#${n} is unparseable JSON: ${(e as Error).message}` };
        }
    }
    const pr = doc["pull_request"] as { merged_at?: string | null } | undefined;
    const user = doc["user"] as { login?: string } | undefined;
    return {
        ok: true,
        value: {
            repo,
            number: n,
            title: typeof doc["title"] === "string" ? doc["title"] : "",
            body: typeof doc["body"] === "string" ? doc["body"] : "",
            state: String(doc["state"] ?? "").toLowerCase() === "closed" ? "closed" : "open",
            stateReason: typeof doc["state_reason"] === "string" ? doc["state_reason"] : null,
            author: user?.login ?? "unknown",
            merged: pr === undefined ? null : typeof pr.merged_at === "string",
            comments,
        },
    };
}

function must<T>(r: Read<T>): T {
    if (!r.ok) throw new Refusal(`decision-review gh-failed: ${r.message}`);
    return r.value;
}

function renderComments(issue: ReadIssue): string {
    if (issue.comments.length === 0) return "_No comments._\n";
    return issue.comments.map((c) => `### Comment by ${c.login}, ${c.createdAt}\n\n${c.body}\n`).join("\n");
}

function stateLine(issue: ReadIssue): string {
    if (issue.merged !== null) return issue.merged ? "merged" : issue.state === "closed" ? "closed unmerged" : "open";
    return issue.state === "closed" ? `closed (${issue.stateReason ?? "no reason"})` : "open";
}

/** One issue, whole; `commentsElsewhere` names the file its comments went to instead. */
function renderIssue(issue: ReadIssue, level = "#", commentsElsewhere?: string): string {
    const kind: string = issue.merged === null ? "Issue" : "Pull request";
    const comments: string =
        commentsElsewhere === undefined || issue.comments.length === 0
            ? renderComments(issue)
            : `${issue.comments.length} comment(s), in ${commentsElsewhere}.\n`;
    return [
        `${level} ${kind} ${issue.repo}#${issue.number}: ${issue.title}`,
        "",
        `State: ${stateLine(issue)}. Author: ${issue.author}.`,
        "",
        issue.body,
        "",
        `${level}# Comments on ${issue.repo}#${issue.number}`,
        "",
        comments,
    ].join("\n");
}

/** Every issue reference in the text, qualified with its repository, in the order first seen. */
export function citedReferences(text: string, issuesRepo: string): Array<{ repo: string; number: number }> {
    const found: Array<{ at: number; repo: string; number: number }> = [];
    let rest: string = text;
    const take = (re: RegExp, toRef: (m: RegExpExecArray) => { repo: string; number: number }): void => {
        rest = rest.replace(re, (...args: unknown[]) => {
            const match = args.slice(0, -2) as unknown as RegExpExecArray;
            const at = args[args.length - 2] as number;
            found.push({ at, ...toRef(match) });
            return " ".repeat(match[0].length);
        });
    };
    take(/https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:issues|pull)\/(\d+)/g, (m) => ({ repo: `${m[1]}/${m[2]}`, number: Number(m[3]) }));
    take(/(?<![\w/.-])([\w.-]+)\/([\w.-]+)#(\d+)\b/g, (m) => ({ repo: `${m[1]}/${m[2]}`, number: Number(m[3]) }));
    take(/(?<![\w/#&-])#(\d+)\b/g, (m) => ({ repo: issuesRepo, number: Number(m[1]) }));
    found.sort((a, b) => a.at - b.at);
    const seen = new Set<string>();
    const refs: Array<{ repo: string; number: number }> = [];
    for (const f of found) {
        const key = `${f.repo.toLowerCase()}#${f.number}`;
        if (seen.has(key)) continue;
        seen.add(key);
        refs.push({ repo: f.repo, number: f.number });
    }
    return refs;
}

interface Resolved {
    epic: number;
    result: Extract<ResolveEpicResult, { ok: true }>;
}

/** The epic and its record, from either number. */
function resolveTarget(run: Runner, root: string, target: number, singleRepo: boolean): Resolved {
    const first: ResolveEpicResult = resolveEpic(run, root, target, { singleRepo });
    if (!first.ok) throw new Refusal(renderDiagnostic(first.error));
    if (first.record !== null) return { epic: target, result: first };

    const noRecord = new Refusal(`epic #${target} has no decision record; run \`/nxs.decision-record ${target}\` first. There is nothing to review.`);
    // An issue with stories is an epic: its missing record is the refusal.
    if (first.resolved.stories.length > 0) throw noRecord;

    // Nothing under it: the number may be the record. Its parent is the epic when the epic names it.
    const slug = resolveRepoSlug(run, root);
    if (!slug.ok) throw new Refusal(renderDiagnostic(slug.error));
    const parent = fetchParentNumber(run, root, slug.slug, target);
    if (!parent.ok) throw new Refusal(renderDiagnostic(parent.error));
    if (parent.parent === null) throw noRecord;
    const up: ResolveEpicResult = resolveEpic(run, root, parent.parent, { singleRepo });
    if (up.ok && up.record?.number === target) return { epic: parent.parent, result: up };
    throw new Refusal(
        `#${target} is a sub-issue of #${parent.parent} but not its decision record; ` +
            `pass the epic's issue number or its decision record's.`,
    );
}

function prepare(run: Runner, startDir: string, target: number, io: DecisionReviewIo): number {
    const ws: ResolveResult = resolveWorkspace(startDir);
    if (!ws.ok) {
        io.stderr(renderWorkspaceStatus(ws));
        return 1;
    }
    const workspace = ws.workspace;
    const root: string = workspace.mode === "workspace" ? workspace.hubRoot : workspace.root;
    const checkouts =
        workspace.mode === "workspace"
            ? [
                  { name: null, path: workspace.hubRoot, present: true },
                  ...workspace.members.map((m) => ({ name: m.name, path: m.expectedPath, present: m.checkout === "present" })),
              ]
            : [{ name: null, path: root, present: true }];

    const { epic, result } = resolveTarget(run, root, target, workspace.mode === "single-repo");
    const record: number = (result.record as { number: number }).number;

    let repo: string;
    if (result.resolved.issuesRepo !== null) repo = result.resolved.issuesRepo;
    else {
        const slug = resolveRepoSlug(run, root);
        if (!slug.ok) throw new Refusal(renderDiagnostic(slug.error));
        repo = slugText(slug.slug);
    }

    const recordIssue: ReadIssue = must(readIssue(run, root, repo, record));
    if (recordIssue.state === "closed" && recordIssue.stateReason === "not_planned") {
        throw new Refusal(`decision record #${record} of epic #${epic} was closed as not planned: it is withdrawn, and there is nothing to review.`);
    }
    const who = run("gh", ["api", "user", "--jq", ".login"], { cwd: root });
    if (who.status !== 0) throw new Refusal(`decision-review gh-failed: reading the signed-in login failed: ${who.stderr.trim() || "unknown gh error"}`);
    const lead: string = who.stdout.trim();

    const epicIssue: ReadIssue = must(readIssue(run, root, repo, epic));
    const stories: ReadIssue[] = result.resolved.stories.map((s) => must(readIssue(run, root, repo, s.number)));

    const slug: RepoSlug = { owner: repo.split("/")[0], repo: repo.split("/")[1] };
    const parent = fetchParentNumber(run, root, slug, epic);
    if (!parent.ok) throw new Refusal(renderDiagnostic(parent.error));
    let initiative: ReadIssue | null = null;
    let siblings: ReadIssue[] = [];
    if (parent.parent !== null) {
        initiative = must(readIssue(run, root, repo, parent.parent));
        const children = fetchSubIssueNumbers(run, root, slug, parent.parent);
        if (!children.ok) throw new Refusal(renderDiagnostic(children.error));
        siblings = children.numbers.filter((n) => n !== epic).map((n) => must(readIssue(run, root, repo, n)));
    }

    // Everything is read; only now is the run folder replaced and written.
    const dir: string = path.join(root, ".nexus", "tmp", "decision-review", `record-${record}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, "cited"), { recursive: true });
    const epicPath: string = writeMaterializedEpic(root, epic, result.markdown);

    const files: Record<string, string | null> = {
        epic: epicPath,
        recordBody: path.join(dir, "record-body.md"),
        recordComments: path.join(dir, "record-comments.md"),
        epicComments: path.join(dir, "epic-comments.md"),
        initiative: initiative === null ? null : path.join(dir, "initiative.md"),
        closedSiblingComments: null,
    };
    fs.writeFileSync(files.recordBody as string, recordIssue.body);
    fs.writeFileSync(files.recordComments as string, `# Comments on decision record ${repo}#${record}\n\n${renderComments(recordIssue)}`);
    fs.writeFileSync(
        files.epicComments as string,
        [
            `# Comments on epic ${repo}#${epic} and its stories`,
            "",
            `## Epic #${epic}: ${epicIssue.title}`,
            "",
            renderComments(epicIssue),
            ...stories.flatMap((s) => [`## Story #${s.number}: ${s.title}`, "", renderComments(s)]),
        ].join("\n"),
    );
    if (initiative !== null) {
        // A closed sibling's comments are mostly its close record: long, and rarely what this
        // review turns on. They go to their own file, read when a finding concerns that sibling.
        const closed: ReadIssue[] = siblings.filter((s) => s.state === "closed" && s.comments.length > 0);
        const elsewhere: string = path.join(dir, "closed-sibling-comments.md");
        if (closed.length > 0) {
            files.closedSiblingComments = elsewhere;
            fs.writeFileSync(elsewhere, closed.map((s) => `# Comments on closed sibling ${repo}#${s.number}: ${s.title}\n\n${renderComments(s)}`).join("\n"));
        }
        fs.writeFileSync(
            files.initiative as string,
            [
                renderIssue(initiative),
                `# The epic's siblings under #${initiative.number}`,
                "",
                ...siblings.map((s) => renderIssue(s, "##", s.state === "closed" ? elsewhere : undefined)),
            ].join("\n"),
        );
    }

    const covered = new Set<string>(
        [epic, record, ...stories.map((s) => s.number), ...(initiative === null ? [] : [initiative.number]), ...siblings.map((s) => s.number)].map(
            (n) => `${repo.toLowerCase()}#${n}`,
        ),
    );
    const cited: Array<{ ref: string; title: string; state: string; kind: string; merged: boolean | null; file: string }> = [];
    const unreadable: Array<{ ref: string; reason: string }> = [];
    const sources: string = [recordIssue.body, ...recordIssue.comments.map((c) => c.body)].join("\n");
    for (const ref of citedReferences(sources, repo)) {
        const key = `${ref.repo}#${ref.number}`;
        if (covered.has(key.toLowerCase())) continue;
        const read = readIssue(run, root, ref.repo, ref.number);
        if (!read.ok) {
            unreadable.push({ ref: key, reason: read.message });
            continue;
        }
        const file: string = path.join(dir, "cited", `${ref.repo.replace("/", "-")}-${ref.number}.md`);
        fs.writeFileSync(file, renderIssue(read.value));
        cited.push({
            ref: key,
            title: read.value.title,
            state: stateLine(read.value),
            kind: read.value.merged === null ? "issue" : "pull-request",
            merged: read.value.merged,
            file,
        });
    }

    const leadsOwnRecord: boolean = recordIssue.author.toLowerCase() === lead.toLowerCase();
    io.stdout(
        JSON.stringify({
            epic,
            record,
            targetRoot: root,
            issuesRepo: result.resolved.issuesRepo,
            epicPath,
            dir,
            recordState: recordIssue.state,
            recordApproved: recordIssue.state === "closed",
            recordAuthor: recordIssue.author,
            lead,
            leadsOwnRecord,
            outcome: leadsOwnRecord ? "revise-run" : "review-comment",
            files,
            initiative: initiative === null ? null : { number: initiative.number, title: initiative.title },
            siblings: siblings.map((s) => ({ number: s.number, title: s.title, state: stateLine(s) })),
            cited,
            unreadable,
            checkouts,
        }),
    );
    return 0;
}

export async function runDecisionReview(argv: string[], io: DecisionReviewIo, run: Runner = defaultRunner): Promise<number> {
    if (argv[0] !== "prepare") {
        io.stderr(`usage:\n${DECISION_REVIEW_USAGE}`);
        return 2;
    }
    const parsed = parseTarget(argv.slice(1));
    if (parsed === null) {
        io.stderr(ASK);
        return 2;
    }
    try {
        return prepare(run, parsed.root ?? io.cwd, parsed.target, io);
    } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        io.stderr(e.message);
        return 1;
    }
}
