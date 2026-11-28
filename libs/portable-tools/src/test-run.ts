/**
 * The test-run command (epic #1087, D5, D6, D10). It runs no model: it confirms the checkout is clean
 * and at the pull request's head, runs the declared test command with a fresh report location, and
 * posts what happened as a marked comment on the pull request. It judges nothing.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { resolveKeyFromLayers } from "@nexus/delivery-config/resolve";
import { readDeliveryConfig } from "@nexus/delivery-config/settings";
import { MAINTAINER_ASSOCIATIONS } from "@nexus/pr-acceptance/receipt-blocks";
import { git, type Runner } from "@nexus/workspace/run";
import { tagsIn } from "./evidence-tags.js";

export const TEST_RUN_MARKER = "<!-- nexus:test-run -->";
const DATA_OPEN = "<!-- nexus:test-run-data ";
const DATA_CLOSE = " -->";
/** The variable naming the fresh folder the test command writes its JUnit-style report into (D5). */
export const REPORT_DIR_ENV = "NEXUS_TEST_REPORT_DIR";
export const TEST_RUN_COMMAND = "nexus test-run --pr <N>";

export type TestOutcome = "passed" | "failed" | "skipped";

export interface TestRunResult {
    head: string;
    command: string;
    exitStatus: number;
    /** Whether the test command wrote a report to this run's location. */
    report: boolean;
    /** Each test whose name carries an epic-qualified guarantee tag. */
    tests: Array<{ name: string; outcome: TestOutcome }>;
    /** The release that wrote the result. */
    release: string;
}

const unescape = (s: string): string =>
    s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function attr(tag: string, name: string): string {
    const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
    return m === null ? "" : unescape(m[1]);
}

/** Every test case of a JUnit-style report, named `<classname> <name>`, with its outcome. */
export function parseJunit(xml: string): Array<{ name: string; outcome: TestOutcome }> {
    const out: Array<{ name: string; outcome: TestOutcome }> = [];
    const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
    for (const m of xml.matchAll(re)) {
        const open = `<testcase ${m[1]}`;
        const inner = m[3] ?? "";
        const cls = attr(open, "classname");
        const name = [cls, attr(open, "name")].filter((s) => s !== "").join(" ");
        const outcome: TestOutcome = /<(failure|error)\b/.test(inner) ? "failed" : /<skipped\b/.test(inner) ? "skipped" : "passed";
        out.push({ name, outcome });
    }
    return out;
}

/** The marked comment that carries a result. */
export function renderResult(r: TestRunResult): string {
    const passed = r.exitStatus === 0;
    const counts = (o: TestOutcome): number => r.tests.filter((t) => t.outcome === o).length;
    return [
        TEST_RUN_MARKER,
        `## Test run: ${passed ? "passed" : "failed"} at \`${r.head}\``,
        "",
        `- Command: \`${r.command}\``,
        `- Exit status: ${r.exitStatus}`,
        r.report
            ? `- Report: produced; named tests ${counts("passed")} passed, ${counts("failed")} failed, ${counts("skipped")} skipped`
            : `- Report: none was written to the report location, so no named test counts and every guarantee is marked judged.`,
        ...r.tests.map((t) => `  - ${t.outcome}: ${t.name}`),
        `- Written by Nexus ${r.release}. This result states what the test command did at one head and judges nothing.`,
        "",
        `${DATA_OPEN}${JSON.stringify(r).replace(/--/g, "\\u002d\\u002d")}${DATA_CLOSE}`,
    ].join("\n");
}

/** The result a marked comment carries, or null when it carries none. */
export function parseResult(body: string): TestRunResult | null {
    if (!body.startsWith(TEST_RUN_MARKER)) return null;
    const at = body.lastIndexOf(DATA_OPEN);
    if (at === -1) return null;
    const end = body.indexOf(DATA_CLOSE, at + DATA_OPEN.length);
    if (end === -1) return null;
    try {
        const r = JSON.parse(body.slice(at + DATA_OPEN.length, end)) as TestRunResult;
        return typeof r.head === "string" && typeof r.exitStatus === "number" && Array.isArray(r.tests) ? r : null;
    } catch {
        return null;
    }
}

export interface ResultComment {
    body: string;
    authorAssociation: string | null;
    createdAt: string;
}

/** The newest result a trusted author posted for exactly `head`, or null (D6, G13). */
export function newestTrustedResult(comments: readonly ResultComment[], head: string): TestRunResult | null {
    let best: { at: string; r: TestRunResult } | null = null;
    for (const c of comments) {
        if (!MAINTAINER_ASSOCIATIONS.includes(c.authorAssociation ?? "")) continue;
        const r = parseResult(c.body);
        if (r === null || r.head !== head) continue;
        if (best === null || c.createdAt >= best.at) best = { at: c.createdAt, r };
    }
    return best?.r ?? null;
}

/** The test command a branch's committed settings declare, or "" (D10: never the pull request's head). */
export function testCommandFromSettings(settingsText: string | null): string {
    if (settingsText === null) return "";
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-base-settings-"));
    try {
        fs.mkdirSync(path.join(dir, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(dir, ".nexus", "config", "settings.yml"), settingsText);
        // G29: only the repository layer is read; the hub layer never carries the test command.
        return resolveKeyFromLayers({ root: dir, repo: readDeliveryConfig(dir), hub: {} }, "test-command") ?? "";
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

export interface TestRunDeps {
    clean(cwd: string): boolean;
    headSha(cwd: string): string | null;
    prHead(cwd: string, pr: number): string | null;
    /** The test command the pull request's base branch declares, or "". */
    baseTestCommand(cwd: string, pr: number): string;
    /** Run `command` in a shell at `cwd` with `env` added; its exit status. */
    run(command: string, cwd: string, env: Record<string, string>): number;
    postComment(pr: number, body: string): boolean;
    release(): string;
}

export interface TestRunInput {
    cwd: string;
    pr: number;
    /** A test command named on the invocation, or null to read the base branch's settings. */
    command: string | null;
}

export interface TestRunIo {
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

/** Run the suite at the pull request's head and post the result; 0 only when the command exited 0. */
export function runTestRun(deps: TestRunDeps, input: TestRunInput, io: TestRunIo): { code: number; result: TestRunResult | null } {
    const refuse = (why: string): { code: number; result: null } => {
        io.stderr(`test-run refused: ${why}`);
        return { code: 1, result: null };
    };
    if (!deps.clean(input.cwd)) return refuse("the working tree is not clean. Commit or stash the changes first.");
    const head = deps.headSha(input.cwd);
    const prHead = deps.prHead(input.cwd, input.pr);
    if (head === null || prHead === null || head !== prHead) return refuse(`the checkout's head ${head ?? "(unknown)"} is not PR #${input.pr}'s head ${prHead ?? "(unknown)"}.`);
    const command = (input.command ?? deps.baseTestCommand(input.cwd, input.pr)).trim();
    if (command === "") return refuse("no test command is named with --test-command or declared as github.test-command in the base branch's settings.");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-report-"));
    try {
        io.stdout(`test-run: running \`${command}\` at ${head}; report location ${dir}`);
        const exitStatus = deps.run(command, input.cwd, { [REPORT_DIR_ENV]: dir });
        const files = fs.readdirSync(dir).filter((f) => f.endsWith(".xml"));
        const all = files.flatMap((f) => parseJunit(fs.readFileSync(path.join(dir, f), "utf8")));
        const result: TestRunResult = {
            head,
            command,
            exitStatus,
            report: files.length > 0,
            tests: all.filter((t) => tagsIn(t.name).length > 0),
            release: deps.release(),
        };
        if (!deps.postComment(input.pr, renderResult(result))) {
            io.stderr(`test-run: the result could not be posted on PR #${input.pr}.`);
            return { code: 1, result };
        }
        io.stdout(`test-run: ${exitStatus === 0 ? "passed" : `failed (exit ${exitStatus})`} at ${head}; result posted on PR #${input.pr}.`);
        return { code: exitStatus === 0 ? 0 : 1, result };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/** The real dependencies, through git and gh. */
export function testRunDeps(run: Runner, release: string): TestRunDeps {
    const gh = (cwd: string, args: string[]): string | null => {
        const r = run("gh", args, { cwd });
        return r.status === 0 ? r.stdout.trim() : null;
    };
    let cwdSeen = ".";
    return {
        clean: (cwd) => {
            cwdSeen = cwd;
            return git(run, cwd, "status", "--porcelain") === "";
        },
        headSha: (cwd) => {
            return git(run, cwd, "rev-parse", "HEAD");
        },
        prHead: (cwd, pr) => gh(cwd, ["pr", "view", String(pr), "--json", "headRefOid", "--jq", ".headRefOid"]),
        baseTestCommand: (cwd, pr) => {
            const base = gh(cwd, ["pr", "view", String(pr), "--json", "baseRefName", "--jq", ".baseRefName"]);
            if (base === null) return "";
            git(run, cwd, "fetch", "origin", base);
            return testCommandFromSettings(git(run, cwd, "show", `origin/${base}:.nexus/config/settings.yml`));
        },
        run: (command, cwd, env) => {
            const r = spawnSync("sh", ["-c", command], { cwd, env: { ...process.env, ...env }, stdio: "inherit" });
            return r.status ?? 1;
        },
        postComment: (pr, body) => gh(cwdSeen, ["pr", "comment", String(pr), "--body", body]) !== null,
        release: () => release,
    };
}

/** Every comment on a pull request with its author association, across all pages. */
export function prResultComments(run: Runner, cwd: string, pr: number, repo: string): ResultComment[] | null {
    const jq = ".[] | {body, createdAt: .created_at, authorAssociation: .author_association} | @json";
    const r = run("gh", ["api", "--paginate", `repos/${repo}/issues/${pr}/comments?per_page=100`, "--jq", jq], { cwd });
    if (r.status !== 0) return null;
    return r.stdout
        .split("\n")
        .filter((l) => l.trim() !== "")
        .map((l) => JSON.parse(l) as ResultComment);
}
