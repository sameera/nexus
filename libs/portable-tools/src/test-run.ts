/**
 * `nexus test-run --pr <N> [--command <cmd>]` — Nexus runs the declared test command itself at one
 * pull request's head (epic #1087, decision record #1092, D5, D6, D10). It runs no model.
 *
 * It refuses unless the checkout is clean and at the pull request's head (G12). It reads the test
 * command from the base branch's settings unless the invocation names one, never from the head
 * (G15). It makes a fresh folder outside the checkout, sets `NEXUS_TEST_REPORT` to a file path
 * inside it and the command's temporary folder to the folder itself, and runs the command string
 * unchanged (G11). The folder is removed afterwards. A disk with no room to run the command, or
 * filled by a failed run, posts nothing. The command writes a JUnit-style
 * report there; the outcome of each named test comes from it. Without a report the exit status
 * still gates the run, no test counts, and the result says no named test result is shown.
 *
 * The result is a marked comment on the pull request (D6). It states the head, the command, the
 * exit status, whether a report was produced, each named test's outcome and the release that wrote
 * it (G10). It judges nothing. Readers take it only from an author a verdict is read from and only for the exact
 * head (G13).
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { releaseVersion } from "@nexus/release-identity/release";
import { builtinWorktreeBase, isInsideWorkingTree, mainWorktree, resolveWorktreeBase } from "@nexus/pr-worktree/worktree";
import { git, type Runner } from "@nexus/workspace/run";
import { maintainerAuthored } from "@nexus/pr-acceptance/receipt-blocks";
import { tagsIn } from "./guarantee-tags.js";

/** The first line of every test-run result comment. */
export const TEST_RUN_MARKER = "<!-- nexus:test-run -->";

/** The environment variable the test command finds its report path in (D5). */
export const REPORT_ENV = "NEXUS_TEST_REPORT";

/** The file name of the report inside the fresh report location. */
export const REPORT_FILE = "nexus-test-report.xml";

/**
 * The free space a run of the test command needs on the disk of its temporary folder: room for a
 * suite's fixtures, caches and report, and far below what a healthy disk holds.
 */
export const MIN_SUITE_FREE_BYTES = 256 * 1024 * 1024;

/** The folder under a declared worktree base that holds the temporary folders. No worktree folder Nexus makes has a `_` in its name. */
const SUITE_TEMP_FOLDER = "_nexus-tmp";

/** The age at which a temporary folder under the worktree base counts as left behind by an interrupted run. */
const STALE_SUITE_TEMP_MS = 24 * 60 * 60 * 1000;

const ENCODED_OPEN = "<!-- nexus:test-run-deflate ";

export type TestOutcome = "passed" | "failed" | "skipped";

export interface TestCaseOutcome {
    /** The test's full name as the report gives it. */
    name: string;
    /** The file or class the report files it under; "" when it names none. */
    file: string;
    outcome: TestOutcome;
}

export interface TestRunResult {
    head: string;
    command: string;
    /** The command's exit status; null when it was ended by a signal or could not start. */
    exitStatus: number | null;
    /** Whether the command wrote a readable report to the path in `NEXUS_TEST_REPORT`. */
    report: boolean;
    /** Why no test counts, when no report was read; null otherwise. */
    reason: string | null;
    /** Each test whose name carries an epic-qualified guarantee ID, with its outcome. */
    tests: TestCaseOutcome[];
    /** The Nexus release that wrote the result. */
    release: string;
}

/** Whether a result is a pass: the command exited 0. */
export function passed(result: TestRunResult): boolean {
    return result.exitStatus === 0;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text: string): string {
    return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, e: string) => {
        if (e.startsWith("#x") || e.startsWith("#X")) return String.fromCodePoint(parseInt(e.slice(2), 16));
        if (e.startsWith("#")) return String.fromCodePoint(Number(e.slice(1)));
        return ENTITIES[e.toLowerCase()] ?? "";
    });
}

function attr(tag: string, name: string): string | null {
    const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(tag);
    return m === null ? null : decode(m[2] ?? m[3] ?? "");
}

/**
 * Every test case in a JUnit-style report, with its outcome; null when the text holds no
 * `testsuite` or `testsuites` element, so it is not a report.
 */
export function parseJunitReport(xml: string): TestCaseOutcome[] | null {
    if (!/<testsuites?[\s>]/.test(xml)) return null;
    const out: TestCaseOutcome[] = [];
    const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
    for (const m of xml.matchAll(re)) {
        const open = `<testcase${m[1]}>`;
        const inner = m[3] ?? "";
        const outcome: TestOutcome = /<(failure|error)\b/.test(inner) ? "failed" : /<skipped\b/.test(inner) ? "skipped" : "passed";
        out.push({ name: attr(open, "name") ?? "", file: attr(open, "file") ?? attr(open, "classname") ?? "", outcome });
    }
    return out;
}

/** Text safe inside one line of a markdown list item: no markup, no line break, no way to start the marker. */
function listText(text: string): string {
    return text.replace(/[\r\n]+/g, " ").replace(/[`<>&|\\*_\[\]#!~@]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Every named test with its outcome in a collapsed block, failed first, then skipped, then passed (G10). The encoded payload stays the authority. */
function testList(result: TestRunResult, budget: number): string[] {
    if (result.tests.length === 0) return [];
    const rank: Record<TestOutcome, number> = { failed: 0, skipped: 1, passed: 2 };
    const sorted = [...result.tests].sort((a, b) => rank[a.outcome] - rank[b.outcome]);
    const entry = (t: TestCaseOutcome): string => `- ${t.outcome}: ${listText(t.name)}${t.file === "" ? "" : ` (${listText(t.file)})`}`;
    // The list is a convenience: it stops when the comment would near the platform's size limit, and even failed tests stop at a cap. The encoded payload stays complete.
    const shown: string[] = [];
    let used = 0;
    let failedShown = 0;
    for (const t of sorted) {
        const line = entry(t);
        if (used + line.length + 1 > budget || (t.outcome === "failed" && failedShown >= MAX_FAILED_LISTED)) break;
        shown.push(line);
        used += line.length + 1;
        if (t.outcome === "failed") failedShown++;
    }
    const more = sorted.length - shown.length;
    return ["<details>", `<summary>Each named test's outcome (${result.tests.length})</summary>`, "", ...shown, ...(more > 0 ? [`- ...and ${more} more, all in the encoded result below`] : []), "", "</details>", ""];
}

/** The most failed tests the readable list names. */
const MAX_FAILED_LISTED = 200;

/** The comment size the readable text stays under, below the platform's 65,536-character limit. */
const COMMENT_BUDGET = 60000;

/** The result comment: the marker, a readable summary, and the result encoded for readers. */
export function renderTestRunResult(result: TestRunResult): string {
    const outcome = result.exitStatus === 0 ? "passed" : result.exitStatus === null ? "did not finish" : `failed (exit ${result.exitStatus})`;
    const counts = (o: TestOutcome): number => result.tests.filter((t) => t.outcome === o).length;
    const encoded = `${ENCODED_OPEN}${deflateRawSync(JSON.stringify({ schema: 1, ...result })).toString("base64")} -->`;
    const lines = [
        TEST_RUN_MARKER,
        `**Test run (\`nexus test-run\`):** the test command ${outcome} at \`${result.head}\`.`,
        "",
        `- Command: \`${result.command.replace(/`/g, "'")}\``,
        `- Exit status: ${result.exitStatus === null ? "none" : result.exitStatus}`,
        `- Report: ${result.report ? "read from NEXUS_TEST_REPORT" : "none"}`,
        result.report ? `- Named tests: ${result.tests.length} (${counts("passed")} passed, ${counts("failed")} failed, ${counts("skipped")} skipped)` : `- Named tests: none counted. ${result.reason ?? ""}`.trimEnd(),
        `- Written by Nexus ${result.release}. This result states what the test command did at one head; it judges nothing.`,
        "",
        ...testList(result, COMMENT_BUDGET - encoded.length - 2000 - result.command.length),
        encoded,
        "",
    ];
    return lines.join("\n");
}

/** Whether a comment body opens with the result marker: its first line, trimmed, is the marker. The one test the parser and every reader share (1087:G13). */
export function isTestRunResultBody(body: string): boolean {
    return body.split(/\r?\n/)[0]?.trim() === TEST_RUN_MARKER;
}

/** The result a comment body carries, or null when it is not a well-formed result comment. */
export function parseTestRunResult(body: string): TestRunResult | null {
    if (!isTestRunResultBody(body)) return null;
    const at = body.indexOf(ENCODED_OPEN);
    if (at === -1) return null;
    const end = body.indexOf(" -->", at);
    if (end === -1) return null;
    try {
        const doc = JSON.parse(inflateRawSync(Buffer.from(body.slice(at + ENCODED_OPEN.length, end), "base64")).toString("utf8")) as Record<string, unknown>;
        if (typeof doc["head"] !== "string" || typeof doc["command"] !== "string" || typeof doc["report"] !== "boolean" || !Array.isArray(doc["tests"])) return null;
        const exit = doc["exitStatus"];
        return {
            head: doc["head"],
            command: doc["command"],
            exitStatus: typeof exit === "number" ? exit : null,
            report: doc["report"],
            reason: typeof doc["reason"] === "string" ? doc["reason"] : null,
            tests: (doc["tests"] as Array<Record<string, unknown>>).map((t) => ({
                name: String(t["name"] ?? ""),
                file: String(t["file"] ?? ""),
                // Only passed and skipped are read as such; any other value counts as failed, so it can never hide a failure.
                outcome: t["outcome"] === "passed" || t["outcome"] === "skipped" ? t["outcome"] : "failed",
            })),
            release: typeof doc["release"] === "string" ? doc["release"] : "",
        };
    } catch {
        return null;
    }
}

/** A pull request comment, as the platform gives it. */
export interface ResultComment {
    body: string;
    createdAt: string;
    authorAssociation: string | null;
    url: string;
}

/** Whether a comment is a test-run result from an author the verdict rule accepts (D6): the rule itself, so an unstated association is accepted. */
export function isTrustedResult(c: ResultComment): boolean {
    return maintainerAuthored({ authorAssociation: c.authorAssociation ?? null }) && parseTestRunResult(c.body) !== null;
}

/** The newest trusted test-run result for exactly `head`, or null when there is none (G13). */
export function newestTrustedResult(comments: readonly ResultComment[], head: string): TestRunResult | null {
    let best: { at: string; result: TestRunResult } | null = null;
    for (const c of comments) {
        if (!maintainerAuthored({ authorAssociation: c.authorAssociation ?? null })) continue;
        const r = parseTestRunResult(c.body);
        if (r === null || r.head !== head) continue;
        if (best === null || c.createdAt > best.at) best = { at: c.createdAt, result: r };
    }
    return best?.result ?? null;
}

/**
 * Per guarantee of epic `epic`, when the earliest trusted result for exactly `head` showed a
 * failing named test (G25). A later result that fails the same test does not move it.
 */
export function failingSinceByGuarantee(comments: readonly ResultComment[], head: string, epic: number): Record<string, string> {
    const out: Record<string, string> = {};
    for (const c of comments) {
        if (!maintainerAuthored({ authorAssociation: c.authorAssociation ?? null })) continue;
        const r = parseTestRunResult(c.body);
        if (r === null || r.head !== head) continue;
        for (const t of r.tests) {
            if (t.outcome !== "failed") continue;
            for (const tg of tagsIn(t.name).filter((x) => x.epic === epic)) {
                if (out[tg.id] === undefined || Date.parse(c.createdAt) < Date.parse(out[tg.id])) out[tg.id] = c.createdAt;
            }
        }
    }
    return out;
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

/** What one run of the test command needs from the platform. */
export interface SuiteDeps {
    /** A fresh, empty folder outside the checkout at `cwd`, made for one run (D5): its temporary folder, holding its report. */
    reportLocation(cwd: string): string;
    /** Remove that folder and all it holds; throws when it cannot. */
    removeLocation(dir: string): void;
    /** The free bytes on the disk holding `dir`, or null when they cannot be read. */
    freeBytes(dir: string): number | null;
    /** Run `command` unchanged through the shell with `env` added; its exit status, or null. */
    runCommand(cwd: string, command: string, env: Record<string, string>): number | null;
    /** The report's text, or null when no file was written. */
    readReport(file: string): string | null;
}

/** One run of the test command, or the environment problem that says nothing about the code; `ran` is whether the command ran. */
export type SuiteRun = { ok: true; exitStatus: number | null; report: string | null } | { ok: false; message: string; ran: boolean };

const mebibytes = (bytes: number): string => `${Math.floor(bytes / (1024 * 1024))} MiB`;

/**
 * Run the test command once with a private temporary folder, removed afterwards however the run
 * ends. The command does not run on a disk without {@link MIN_SUITE_FREE_BYTES} free, and a failed
 * run that left less than that says nothing about the code. An exit status of 0 is a pass regardless.
 */
export function runSuiteOnce(deps: SuiteDeps, cwd: string, command: string, say: (line: string) => void): SuiteRun {
    const problem = (message: string, ran: boolean): SuiteRun => ({ ok: false, message: `Environment problem: ${message}`, ran });
    let dir: string;
    try {
        dir = deps.reportLocation(cwd);
    } catch (e) {
        return problem(`no temporary folder could be made for the test command: ${e instanceof Error ? e.message : String(e)}`, false);
    }
    try {
        const short = (): string | null => {
            const free = deps.freeBytes(dir);
            return free === null || free >= MIN_SUITE_FREE_BYTES ? null : `the disk holding ${path.dirname(dir)} has ${mebibytes(free)} free and a run of the test command needs ${mebibytes(MIN_SUITE_FREE_BYTES)}`;
        };
        const before = short();
        if (before !== null) return problem(`${before}, so the command was not run. Free space on it, then run again.`, false);
        const file = path.join(dir, REPORT_FILE);
        const exitStatus = deps.runCommand(cwd, command, { [REPORT_ENV]: file, TMPDIR: dir, TMP: dir, TEMP: dir });
        const after = exitStatus === 0 ? null : short();
        if (after !== null) return problem(`after the test command failed, ${after}, so the failure says nothing about the code. Free space on it, then run again.`, true);
        return { ok: true, exitStatus, report: deps.readReport(file) };
    } finally {
        try {
            deps.removeLocation(dir);
        } catch (e) {
            say(`the temporary folder ${dir} could not be removed: ${e instanceof Error ? e.message.replace(/\s+/g, " ") : String(e)}`);
        }
    }
}

export interface TestRunDeps extends SuiteDeps {
    /** The pull request's head commit and base branch. */
    prState(cwd: string, pr: number): Outcome<{ head: string; base: string }>;
    clean(cwd: string): boolean;
    headSha(cwd: string): string | null;
    /** The test command the base branch's settings declare, or "" when none does (G15); not-ok when they cannot be read. */
    baseSetting(cwd: string, base: string): Outcome<string>;
    postComment(cwd: string, pr: number, body: string): boolean;
    release: string;
}

export interface TestRunIo {
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

export interface TestRunInput {
    cwd: string;
    pr: number;
    /** A command named on the invocation, or null to read the base branch's setting. */
    command: string | null;
    /** Whether to post the result; true when absent. `nexus implement` runs attempts without posting and posts the last one itself. */
    post?: boolean;
}

export const NO_REPORT_REASON = `The test command wrote no report to the path in ${REPORT_ENV}, so no named test counts and no named test result is shown.`;

/** Run the test command at the pull request's head and post the result; the run and its exit code. */
export function runTestRun(
    deps: TestRunDeps,
    input: TestRunInput,
    io: TestRunIo,
): { code: number; result: TestRunResult | null; posted: boolean; cases?: TestCaseOutcome[] | null; body?: string; environment?: { message: string; ran: boolean } } {
    const refuse = (message: string): { code: number; result: null; posted: false } => {
        io.stderr(`test-run: ${message}`);
        return { code: 1, result: null, posted: false };
    };
    const state = deps.prState(input.cwd, input.pr);
    if (!state.ok) return refuse(`pull request #${input.pr} could not be read: ${state.message}`);
    if (!deps.clean(input.cwd)) return refuse("the checkout is not clean. Commit or stash its changes first.");
    const head = deps.headSha(input.cwd);
    if (head === null || head !== state.value.head) return refuse(`the checkout is at ${head ?? "an unreadable commit"}, not the head of pull request #${input.pr} (${state.value.head}). Check out that head first.`);
    let declared = input.command;
    if (declared === null) {
        const base = deps.baseSetting(input.cwd, state.value.base);
        if (!base.ok) return refuse(`the test command of base branch ${state.value.base} could not be read: ${base.message}`);
        declared = base.value;
    }
    const command = declared.trim();
    if (command === "") return refuse(`no test command is named with --command or declared as test-command in the settings of base branch ${state.value.base}.`);
    io.stderr(`test-run: running \`${command}\` at ${head} for pull request #${input.pr}`);
    const run = runSuiteOnce(deps, input.cwd, command, (l) => io.stderr(`test-run: ${l}`));
    if (!run.ok) return { ...refuse(run.message), environment: { message: run.message, ran: run.ran } };
    const { exitStatus, report: text } = run;
    const cases = text === null ? null : parseJunitReport(text);
    const result: TestRunResult = {
        head,
        command,
        exitStatus,
        report: cases !== null,
        reason: cases === null ? NO_REPORT_REASON : null,
        // The result records every tagged test, whatever epic its tag names; readers filter by epic.
        tests: (cases ?? []).filter((t) => tagsIn(t.name).length > 0),
        release: deps.release,
    };
    if (input.post === false) return { code: passed(result) ? 0 : 1, result, posted: false, cases, body: renderTestRunResult(result) };
    if (!deps.postComment(input.cwd, input.pr, renderTestRunResult(result))) return { ...refuse(`the result could not be posted on pull request #${input.pr}.`), result };
    io.stdout(JSON.stringify({ command: "test-run", pr: input.pr, head, testCommand: command, exitStatus, passed: passed(result), report: result.report, namedTests: result.tests.length }));
    return { code: passed(result) ? 0 : 1, result, posted: true };
}

/** A pull request comment, with when it was last edited when the platform says. */
export interface PrComment extends ResultComment {
    updatedAt?: string;
}

/** Every comment on pull request `pr` of the checkout's repository, across all pages. */
export function prComments(run: Runner, cwd: string, pr: number): Outcome<PrComment[]> {
    const jq = ".[] | {body, createdAt: .created_at, updatedAt: .updated_at, authorAssociation: .author_association, url: .html_url} | @json";
    const r = run("gh", ["api", "--paginate", `repos/{owner}/{repo}/issues/${pr}/comments?per_page=100`, "--jq", jq], { cwd });
    if (r.status !== 0) return { ok: false, message: r.stderr.trim() || `gh api exited ${r.status}` };
    try {
        return {
            ok: true,
            value: r.stdout
                .split(/\r?\n/)
                .filter((l) => l.trim() !== "")
                .map((l) => JSON.parse(l) as PrComment),
        };
    } catch (e) {
        return { ok: false, message: `the comments were not readable JSON: ${e instanceof Error ? e.message : String(e)}` };
    }
}

/**
 * The test command the base branch's own settings declare (G15): read from the remote base's
 * committed settings files, never from the checkout, which is the pull request's head. Both files
 * are written into a scratch folder under their own names and resolved through the one publishing
 * resolver, which decides their order. The hub layer is empty there, and the key is
 * repository-specific, so it never comes from a hub (G29). Not-ok when the base cannot be fetched
 * or its settings are invalid.
 */
export function baseTestCommand(run: Runner, cwd: string, base: string): Outcome<string> {
    const fetched = run("git", ["fetch", "origin", `+refs/heads/${base}:refs/remotes/origin/${base}`], { cwd });
    if (fetched.status !== 0) return { ok: false, message: `base branch ${base} could not be fetched: ${fetched.stderr.trim() || `git fetch exited ${fetched.status}`}` };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-base-settings-"));
    try {
        // Always present, so the resolver's config-root search stops here.
        const configDir = path.join(dir, ".nexus", "config");
        fs.mkdirSync(configDir, { recursive: true });
        for (const name of ["settings.yml", "config.yml"]) {
            const shown = run("git", ["show", `refs/remotes/origin/${base}:.nexus/config/${name}`], { cwd });
            if (shown.status === 0) fs.writeFileSync(path.join(configDir, name), shown.stdout);
        }
        return { ok: true, value: resolvePublishingKey(dir, "test-command").trim() };
    } catch (e) {
        return { ok: false, message: `the settings of base branch ${base} could not be read: ${e instanceof Error ? e.message : String(e)}` };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * The folder the temporary folders of runs from `cwd` are made in: under the declared worktree base
 * of the main checkout, or null for the system temporary folder, when none is declared or the
 * declared one is inside a checkout the command runs in.
 */
function declaredTempParent(run: Runner, cwd: string, main: string): string | null {
    const { base } = resolveWorktreeBase(main);
    if (base === builtinWorktreeBase()) return null;
    const real = (p: string): string => {
        try {
            return fs.realpathSync(p);
        } catch {
            return path.resolve(p);
        }
    };
    const roots = [main, git(run, cwd, "rev-parse", "--show-toplevel") ?? cwd];
    return roots.some((root) => isInsideWorkingTree(real(base), real(root))) ? null : path.join(base, SUITE_TEMP_FOLDER);
}

/**
 * Remove the temporary folders interrupted runs left in `parent`; nothing ages them there. Only old
 * `s-` folders go, and one that cannot be listed or removed is left: it never stops a run.
 */
function removeStaleTemp(parent: string): void {
    const cutoff = Date.now() - STALE_SUITE_TEMP_MS;
    let names: string[];
    try {
        names = fs.readdirSync(parent);
    } catch {
        return;
    }
    for (const name of names.filter((n) => n.startsWith("s-"))) {
        const dir = path.join(parent, name);
        try {
            const stat = fs.lstatSync(dir);
            if (stat.isDirectory() && stat.mtimeMs < cutoff) fs.rmSync(dir, { recursive: true, force: true });
        } catch {
            // Left for a later run.
        }
    }
}

/** The platform-backed deps, against the real git, gh and shell. */
export function testRunDeps(run: Runner): TestRunDeps {
    // Read once per checkout: implement's first run is at the base commit, so no commit it builds or checks later moves the folder.
    const parents = new Map<string, string | null>();
    return {
        prState: (cwd, pr) => {
            const r = run("gh", ["pr", "view", String(pr), "--json", "headRefOid,baseRefName"], { cwd });
            if (r.status !== 0) return { ok: false, message: r.stderr.trim() || `gh pr view exited ${r.status}` };
            try {
                const j = JSON.parse(r.stdout) as { headRefOid?: string; baseRefName?: string };
                return j.headRefOid && j.baseRefName ? { ok: true, value: { head: j.headRefOid, base: j.baseRefName } } : { ok: false, message: "gh pr view gave no head or base" };
            } catch (e) {
                return { ok: false, message: e instanceof Error ? e.message : String(e) };
            }
        },
        clean: (cwd) => {
            const r = run("git", ["status", "--porcelain"], { cwd });
            return r.status === 0 && r.stdout.trim() === "";
        },
        headSha: (cwd) => git(run, cwd, "rev-parse", "HEAD"),
        baseSetting: (cwd, base) => baseTestCommand(run, cwd, base),
        reportLocation: (cwd) => {
            const main = mainWorktree(run, cwd);
            let parent = parents.get(main);
            if (parent === undefined) {
                parent = declaredTempParent(run, cwd, main);
                parents.set(main, parent);
            }
            // Names stay short: a test that opens a unix socket here has about 108 characters for its path.
            if (parent === null) return fs.mkdtempSync(path.join(os.tmpdir(), "nexus-suite-"));
            fs.mkdirSync(parent, { recursive: true });
            removeStaleTemp(parent);
            return fs.mkdtempSync(path.join(parent, "s-"));
        },
        removeLocation: (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }),
        freeBytes: (dir) => {
            try {
                const s = fs.statfsSync(dir);
                return s.bavail * s.bsize;
            } catch {
                return null;
            }
        },
        runCommand: (cwd, command, env) => {
            // The command's own output goes to stderr, so stdout carries only the result line.
            const r = spawnSync(command, { cwd, shell: true, stdio: ["ignore", 2, 2], env: { ...process.env, ...env } });
            return r.status;
        },
        readReport: (file) => {
            try {
                return fs.readFileSync(file, "utf8");
            } catch {
                return null;
            }
        },
        postComment: (cwd, pr, body) => run("gh", ["pr", "comment", String(pr), "--body-file", "-"], { cwd, input: body }).status === 0,
        release: releaseVersion() ?? "unknown",
    };
}
