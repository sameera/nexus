/**
 * `nexus record-apply` — applies the epic and story changes a drafted decision record promises
 * (epic #1188, story #1189; decisions D2 to D7 of record #1191).
 *
 * The amendment check (`nexus record-amendments`) only reads. This is the one command that edits an
 * epic or story issue. It has two modes:
 *
 *   preview   `--draft <path> --epic <N>`            writes nothing; prints what could be applied,
 *                                                    why each other pending change could not, and an
 *                                                    approval code that stands for the exact issues
 *                                                    and wordings the lead is shown.
 *   apply     `… --apply <approval-code>`            repeats every preview test on freshly read
 *                                                    issues and writes only when the code still
 *                                                    matches what it computes.
 *
 * A change is applied only when (D3) its old wording is on the freshly read issue exactly once,
 * character for character and again with case and spacing ignored, and its new wording is not
 * already there. All changes to one issue go in one edit, tested in decision order on one copy of
 * the text. The epic owner is the account that opened the epic and must be the authenticated
 * account (D4), in the preview and again right before writing. Only the epic and the stories GitHub
 * lists under it are editable, matched by repository and number, and never its decision record (D5).
 * A promised addition has no old wording and stays with the lead (D6).
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { commitmentsIn, normaliseWording, type Commitment, type UnreadableCommitment } from "@nexus/scope-razor/amendments";
import { survivingTokens } from "@nexus/scope-razor/labels";
import { defaultRunner, type Runner } from "@nexus/workspace/run";

export interface ApplyIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

export interface ApplyDeps {
    run: Runner;
    today: () => Date;
}

const USAGE = "usage: nexus record-apply --draft <path> --epic <number> [--apply <approval-code>] [--root <dir>]";

interface Wanted {
    decision: string;
    repo: string;
    issue: number;
    old: string;
    new: string;
}

interface Declined {
    decision: string;
    repo: string;
    issue: number;
    reason: string;
}

interface Plan {
    owner: string | null;
    runner: string | null;
    /** Why no offer can be made at all, or null. */
    barred: string | null;
    applicable: Wanted[];
    notApplicable: Declined[];
    /** The text each applicable issue would carry after the edit, keyed `repo#issue`. */
    after: Map<string, string>;
    approval: string | null;
}

type Failure = { stop: string };

const keyOf = (repo: string, issue: number): string => `${repo}#${issue}`;

/** How many times `needle` occurs in `haystack`, without overlap. */
function occurrences(haystack: string, needle: string): number {
    if (needle === "") return 0;
    let count = 0;
    for (let at: number = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) count++;
    return count;
}

/** The text with the one exact occurrence of `old` replaced by `neu`; no replacement pattern is read. */
function replaceOnce(text: string, old: string, neu: string): string {
    const at: number = text.indexOf(old);
    return text.slice(0, at) + neu + text.slice(at + old.length);
}

function readIssueBody(run: Runner, cwd: string, repo: string, issue: number): { body: string; author: string | null } | Failure {
    const r = run("gh", ["api", `repos/${repo}/issues/${issue}`], { cwd });
    if (r.status !== 0) return { stop: `reading issue ${keyOf(repo, issue)} failed: ${r.stderr.trim() || "unknown gh error"}` };
    try {
        const doc: unknown = JSON.parse(r.stdout);
        if (doc === null || typeof doc !== "object" || Array.isArray(doc)) throw new Error("expected an object");
        const rec = doc as Record<string, unknown>;
        const user: unknown = rec["user"];
        const login: unknown = user !== null && typeof user === "object" ? (user as Record<string, unknown>)["login"] : undefined;
        return { body: typeof rec["body"] === "string" ? rec["body"] : "", author: typeof login === "string" && login !== "" ? login : null };
    } catch (e) {
        return { stop: `issue ${keyOf(repo, issue)} returned unparseable JSON: ${e instanceof Error ? e.message : String(e)}` };
    }
}

function runnerLogin(run: Runner, cwd: string): string | null {
    const r = run("gh", ["api", "user", "--jq", ".login"], { cwd });
    const login: string = r.stdout.trim();
    return r.status === 0 && login !== "" ? login : null;
}

const SUB_ISSUES_QUERY =
    "query($owner:String!,$repo:String!,$num:Int!){repository(owner:$owner,name:$repo){issue(number:$num){subIssues(first:100){nodes{number repository{nameWithOwner} labels(first:20){nodes{name}} issueType{name}}}}}}";

interface RecordMarker {
    mode: string;
    label: string;
    type: string;
}

/**
 * How this repository marks its decision record, read through the shared publishing resolver the way
 * the kind rule reads it: the declared mode picks the label or the issue type, and `legacy-auto`
 * accepts either.
 */
function recordMarker(root: string): RecordMarker {
    return {
        mode: resolvePublishingKey(root, "classification").trim().toLowerCase(),
        label: resolvePublishingKey(root, "record-label").trim().toLowerCase(),
        type: resolvePublishingKey(root, "record-type").trim().toLowerCase(),
    };
}

function isRecord(m: RecordMarker, labels: string[], issueType: string | null): boolean {
    const byLabel: boolean = m.label !== "" && labels.some((l) => l.toLowerCase() === m.label);
    const byType: boolean = m.type !== "" && issueType !== null && issueType.toLowerCase() === m.type;
    if (m.mode === "labels") return byLabel;
    if (m.mode === "types") return byType;
    return byLabel || byType;
}

/** The stories GitHub lists under the epic now, as `repo#number`. The decision record is left out. */
function listStories(run: Runner, cwd: string, root: string, epicRepo: string, epic: number): Set<string> | Failure {
    const [owner, repo] = epicRepo.split("/");
    const r = run("gh", ["api", "graphql", "-f", `query=${SUB_ISSUES_QUERY}`, "-F", `owner=${owner}`, "-F", `repo=${repo}`, "-F", `num=${epic}`], { cwd });
    if (r.status !== 0) return { stop: `listing the sub-issues of ${keyOf(epicRepo, epic)} failed: ${r.stderr.trim() || "unknown gh error"}` };
    try {
        const nodes: unknown = (JSON.parse(r.stdout) as { data: { repository: { issue: { subIssues: { nodes: unknown } } } } }).data.repository.issue.subIssues.nodes;
        if (!Array.isArray(nodes)) throw new Error("no sub-issue list");
        const found = new Set<string>();
        const marker: RecordMarker = recordMarker(root);
        for (const n of nodes as Array<{ number: number; repository?: { nameWithOwner?: string }; labels?: { nodes?: Array<{ name: string }> }; issueType?: { name?: string } | null }>) {
            if (isRecord(marker, (n.labels?.nodes ?? []).map((l) => l.name), n.issueType?.name ?? null)) continue;
            found.add(keyOf(n.repository?.nameWithOwner ?? epicRepo, n.number));
        }
        return found;
    } catch (e) {
        return { stop: `the sub-issue list of ${keyOf(epicRepo, epic)} was unreadable: ${e instanceof Error ? e.message : String(e)}` };
    }
}

function approvalCode(applicable: Wanted[]): string {
    return createHash("sha256").update(JSON.stringify(applicable.map((a) => [a.decision, a.repo, a.issue, a.old, a.new]))).digest("hex");
}

/**
 * Read the live world and decide, change by change, what can be applied. Reads only. The caller
 * has already refused an unreadable commitment line.
 */
function plan(run: Runner, cwd: string, root: string, commitments: Commitment[], epic: number): Plan | Failure {
    const epicRepo: string = resolvePublishingKey(root, "epic-repo") || "";
    let slug: string = epicRepo;
    if (slug === "") {
        const r = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"], { cwd });
        slug = r.stdout.trim();
        if (r.status !== 0 || !slug.includes("/")) return { stop: `could not resolve the epic's repository: ${r.stderr.trim() || "empty answer"}` };
    }
    const result: Plan = { owner: null, runner: null, barred: null, applicable: [], notApplicable: [], after: new Map(), approval: null };

    const pending: Array<{ c: Commitment; repo: string }> = commitments
        .filter((c) => !/^unresolved\b/i.test(c.recorded) && c.old !== undefined && c.new !== undefined)
        .map((c) => ({ c, repo: c.repo ?? slug }));
    if (pending.length === 0) return { ...result, barred: "no promised change to apply" };

    const epicIssue = readIssueBody(run, cwd, slug, epic);
    if ("stop" in epicIssue) return epicIssue;
    result.owner = epicIssue.author;
    result.runner = runnerLogin(run, cwd);
    if (result.owner === null || result.runner === null) result.barred = "the epic's owner or the authenticated account cannot be determined";
    else if (result.owner.toLowerCase() !== result.runner.toLowerCase()) result.barred = `the epic was opened by ${result.owner}, not by the authenticated account ${result.runner}`;

    const stories: Set<string> | Failure = listStories(run, cwd, root, slug, epic);
    if ("stop" in stories) return stories;
    const editable: Set<string> = new Set([keyOf(slug, epic), ...stories]);

    const texts = new Map<string, string>();
    const originals = new Map<string, string>();
    const byIssue = new Map<string, Wanted[]>();
    for (const { c, repo } of pending) {
        const key: string = keyOf(repo, c.issue);
        const base = { decision: c.decision, repo, issue: c.issue };
        const old: string = c.old as string;
        const neu: string = c.new as string;
        const decline = (reason: string): void => void result.notApplicable.push({ ...base, reason });
        if (!editable.has(key)) {
            decline("the issue is not this epic or one of its stories, so the stage does not edit it");
            continue;
        }
        let text: string | undefined = texts.get(key);
        if (text === undefined) {
            const read = key === keyOf(slug, epic) ? epicIssue : readIssueBody(run, cwd, repo, c.issue);
            if ("stop" in read) return read;
            text = read.body;
            originals.set(key, text);
        }
        if (old === "") {
            texts.set(key, text);
            decline("this change is an addition: it only adds wording, so nothing exact says where it goes; revise the record to quote neighbouring text as the old wording");
            continue;
        }
        if (normaliseWording(text).includes(normaliseWording(neu))) {
            texts.set(key, text);
            continue; // already carried: nothing to apply, and the amendment check reports it amended
        }
        const exact: number = occurrences(text, old);
        const loose: number = occurrences(normaliseWording(text), normaliseWording(old));
        if (exact !== 1 || loose !== 1) {
            texts.set(key, text);
            decline(
                exact === 0
                    ? "the old wording is not on the issue exactly once, character for character"
                    : `the old wording is not on the issue exactly once: ${exact} exact and ${loose} ignoring case and spacing`,
            );
            continue;
        }
        texts.set(key, replaceOnce(text, old, neu));
        byIssue.set(key, [...(byIssue.get(key) ?? []), { ...base, old, new: neu }]);
    }

    for (const [key, wanted] of byIssue) {
        const marks = survivingTokens(texts.get(key) as string);
        if (marks.length > 0) {
            for (const w of wanted) result.notApplicable.push({ decision: w.decision, repo: w.repo, issue: w.issue, reason: `the edited text would carry a drafting-time mark (${marks[0].token}); the wording must be clean before it reaches the issue` });
            continue;
        }
        result.after.set(key, texts.get(key) as string);
        result.applicable.push(...wanted);
    }
    result.applicable.sort((a, b) => pending.findIndex((p) => p.c.decision === a.decision) - pending.findIndex((p) => p.c.decision === b.decision));
    result.notApplicable.sort((a, b) => pending.findIndex((p) => p.c.decision === a.decision) - pending.findIndex((p) => p.c.decision === b.decision));
    if (result.barred !== null) {
        for (const w of result.applicable) result.notApplicable.push({ decision: w.decision, repo: w.repo, issue: w.issue, reason: result.barred });
        result.applicable = [];
        result.after.clear();
    }
    if (result.applicable.length > 0) result.approval = approvalCode(result.applicable);
    return result;
}

export async function runRecordApply(argv: string[], io: ApplyIo, deps: ApplyDeps = { run: defaultRunner, today: () => new Date() }): Promise<number> {
    let draftPath: string | undefined;
    let rootArg: string | undefined;
    let epicArg: string | undefined;
    let approval: string | undefined;
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--draft") draftPath = argv[++i];
        else if (argv[i] === "--root") rootArg = argv[++i];
        else if (argv[i] === "--epic") epicArg = argv[++i];
        else if (argv[i] === "--apply") approval = argv[++i] ?? "";
        else {
            io.stderr(`unknown argument for record-apply: ${argv[i]}\n${USAGE}`);
            return 2;
        }
    }
    if (draftPath === undefined || draftPath === "" || rootArg === "" || epicArg === undefined || !/^\d+$/.test(epicArg)) {
        io.stderr(USAGE);
        return 2;
    }
    const epic: number = Number(epicArg);
    const root: string = path.resolve(io.cwd, rootArg ?? ".");

    let draft: string;
    try {
        draft = fs.readFileSync(path.resolve(io.cwd, draftPath), "utf8");
    } catch {
        io.stderr(`record-apply: cannot read ${draftPath}`);
        return 1;
    }
    const found: Array<Commitment | UnreadableCommitment> = commitmentsIn(draft);
    const unreadable: UnreadableCommitment[] = found.filter((c): c is UnreadableCommitment => c.problem !== undefined);
    if (unreadable.length > 0) {
        for (const u of unreadable) io.stderr(`record-apply commitment-unreadable: ${u.decision} (${draftPath}:${u.line}): ${u.problem}`);
        return 1;
    }
    const commitments: Commitment[] = found as Commitment[];

    const first: Plan | Failure = plan(deps.run, io.cwd, root, commitments, epic);
    if ("stop" in first) {
        io.stderr(`record-apply: ${first.stop}`);
        return 1;
    }
    const shown = (p: Plan) => ({ owner: p.owner, runner: p.runner, offerable: p.applicable.length > 0, approval: p.approval, applicable: p.applicable, notApplicable: p.notApplicable, ...(p.barred === null ? {} : { barred: p.barred }) });

    if (approval === undefined) {
        io.stdout(JSON.stringify({ command: "record-apply", mode: "preview", checked: isoDate(deps.today()), ...shown(first) }, null, 2));
        return 0;
    }

    // Apply: every preview test ran again on freshly read issues just above.
    if (first.barred !== null || first.approval === null || first.approval !== approval) {
        io.stderr(
            `record-apply: nothing written. ${first.barred ?? "The approval code does not match the changes the draft and the live issues offer now; run the preview again."}`,
        );
        return 1;
    }
    // Ownership once more, immediately before the first write.
    const nowRunner: string | null = runnerLogin(deps.run, io.cwd);
    if (nowRunner === null || first.owner === null || nowRunner.toLowerCase() !== first.owner.toLowerCase()) {
        io.stderr("record-apply: nothing written. The authenticated account could not be confirmed as the epic's owner.");
        return 1;
    }

    const results: Array<{ decision: string; repo: string; issue: number; status: "applied" | "not-applied"; reason?: string }> = [];
    for (const [key, text] of first.after) {
        const wanted: Wanted[] = first.applicable.filter((w) => keyOf(w.repo, w.issue) === key);
        const { repo, issue } = wanted[0];
        let reason: string | undefined;
        const w = deps.run("gh", ["api", "-X", "PATCH", `repos/${repo}/issues/${issue}`, "-f", `body=${text}`], { cwd: io.cwd });
        if (w.status !== 0) reason = `the edit failed: ${w.stderr.trim() || "unknown gh error"}`;
        else {
            // The issue, not the edit's own report, says whether it landed.
            const back = readIssueBody(deps.run, io.cwd, repo, issue);
            if ("stop" in back) reason = `the edit could not be confirmed: ${back.stop}`;
            else if (back.body !== text) reason = "the edit reported success but the issue does not carry the new text";
        }
        if (reason !== undefined) io.stderr(`record-apply: ${keyOf(repo, issue)} was not edited. ${reason}`);
        for (const x of wanted) results.push({ decision: x.decision, repo, issue, status: reason === undefined ? "applied" : "not-applied", ...(reason === undefined ? {} : { reason }) });
    }
    results.sort((a, b) => a.decision.localeCompare(b.decision, undefined, { numeric: true }));
    io.stdout(JSON.stringify({ command: "record-apply", mode: "apply", checked: isoDate(deps.today()), results }, null, 2));
    return 0;
}

function isoDate(d: Date): string {
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
