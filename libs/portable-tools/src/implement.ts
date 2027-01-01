/**
 * `nexus implement` — implement an approved epic unattended (epic #928, decision record #966).
 *
 * The command replaces the two implement-epic scripts. It checks the epic before any model runs,
 * creates the epic's branch itself, then builds each story not yet committed in its own fresh
 * session, in blocked-by order (epic #1099, D3). After each session it checks that story's commit
 * and pushes it before the next story starts, and the first push opens a draft pull request that
 * claims every live story. It then runs analyze
 * against the pull request and fix rounds until the newest trusted verdict has no open Critical or
 * High item; Medium items stay on the verdict for the lead (epic #1151, D2). It marks the pull
 * request ready only on such a verdict for its current head.
 * Once a trusted verdict is on the pull request, every analyze round runs in the scoped mode
 * (`--resolve`), which judges only what changed (epic #1151, D1). Before any agent runs, the
 * preflight runs the test command at the base commit (epic #1151, D5), and every test run that
 * follows a push waits until GitHub reports the pushed commit as the head (epic #1151, D6).
 *
 * Every decision the command makes reads git, the issue graph, the published verdict, or the
 * fixed-prefix lines of a stage's final message (D12). Each stage's prompt is written once and the
 * launcher turns it into the selected harness's form. Every stop goes through one path (D11): it
 * names the stage and the reason, rewrites the run status section of the pull request body when a
 * pull request exists, and exits non-zero.
 *
 * Only the command posts answers (D9). It posts one only when the answer follows from something a
 * person wrote before the run started, and an answer line that appears or changes during an agent
 * stage stops the run.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { type Departure, type Finding, type Judgments, openItems } from "@nexus/pr-acceptance/judgments-block";
import { type PrAnswer } from "@nexus/pr-acceptance/waiver";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { harnessModels, type HarnessModels, type ModelSetting } from "@nexus/delivery-config/harness-models";
import { resolveEpic } from "@nexus/epic-resolve/resolve";
import { renderDiagnostic as renderEpicResolveDiagnostic } from "@nexus/epic-resolve/render";
import { MATERIALIZED_DIR, writeMaterializedEpic } from "@nexus/epic-resolve/write";
import { readPrVerdict } from "@nexus/epic-verdicts/pr-verdict";
import { readItemRegistry } from "@nexus/epic-verdicts/verdict-items";
import { readPrWaivers } from "@nexus/pr-acceptance/waiver";
import { resolveWorkspace } from "@nexus/workspace/resolve";
import { renderWorkspaceStatus } from "@nexus/workspace/status";
import { git, type Runner } from "@nexus/workspace/run";
import { sameRepo as sameRepoIdentity } from "@nexus/workspace/issue-ref";
import { fetchRecordIn, issuesRepoPath, onIssuesHost } from "@nexus/epic-verdicts/verdict-repos";
import { parsePinnedUrl, type PinnedAddress } from "@nexus/delivery-config/asset-publish";
import { type ArtifactAddress, parseArtifactUrl } from "@nexus/delivery-config/issue-artifacts";
import { commentDigest, commentVerdict, designLink, isCleanVerdict, newestHldComment, pageCopyPath, type RecordComment } from "./implement-hld.js";
import { guaranteeTag } from "./guarantee-tags.js";
import { noTestGuarantees } from "@nexus/scope-razor/no-test";
import { isTestRunResultBody, isTrustedResult, parseJunitReport, runSuiteOnce, runTestRun, testRunDeps, prComments, type TestCaseOutcome, type TestRunDeps } from "./test-run.js";
import { claudeOffersAuto, onPath, spawnSession, type SessionEnd, type SessionSpec } from "./distill-command.js";

export type Harness = "claude" | "codex";

/** The final-message prefix of the implementation stage's blocked outcome (D3). */
export const BLOCKED_PREFIX = "Implementation blocked:";

/** The final-message prefix of each escalation a fix round names instead of fixing (D7). */
export const ESCALATION_PREFIX = "Escalation:";

/** The markers around the run status section of the pull request body (D11). */
export const STATUS_OPEN = "<!-- nexus:implement-epic-status -->";
export const STATUS_CLOSE = "<!-- /nexus:implement-epic-status -->";

/** The permission mode each harness runs under unless the lead names another (D15). */
export const DEFAULT_PERMISSION_MODE: Record<Harness, string> = {
    claude: "auto",
    codex: "workspace-write",
};

export const DEFAULT_TURNS = 40;
export const DEFAULT_FIX_TURNS = 30;
export const DEFAULT_ROUNDS = 5;

/** How long the command waits for GitHub to report a pushed commit as the pull request head (epic #1151, D6). */
export const HEAD_WAIT_MS = 180_000;

/** How long the command waits between two reads of the pull request head. */
export const HEAD_POLL_MS = 5_000;

/** The settings key the test command is read from, through the shared resolver (D14, G21). */
export const TEST_COMMAND_KEY = "test-command";

export interface ImplementInput {
    cwd: string;
    epic: number;
    harness: Harness;
    /** A permission mode named on the invocation, or null for the harness default. */
    permissionMode: string | null;
    /** A test command named on the invocation, or null to read the setting. */
    testCommand: string | null;
    /** A base branch named on the invocation, or null for the repository's default branch. */
    base: string | null;
    turns: number;
    fixTurns: number;
    rounds: number;
    /** Extra arguments for the harness, passed after `--`. They never reach a prompt. */
    harnessArgs: string[];
    /** Skip the HLD lookup and build from the decision record alone (epic #971, D5). */
    recordOnly: boolean;
    /** Build an epic that has no decision record at all (epic #1041, D1). */
    retroactive: boolean;
    /** A planning model named on the invocation, or null to resolve it from the settings (D10). */
    planningModel: string | null;
    /** An implementing model named on the invocation, or null to resolve it from the settings (D13). */
    implementingModel: string | null;
}

/** What the one epic resolver gives the command (G2). */
export interface EpicFacts {
    title: string;
    /** The live stories, records and withdrawn stories already removed, by ascending number. */
    stories: number[];
    blockedBy: Map<number, number[]>;
    record: { number: number; state: "open" | "closed" } | null;
    /** The `owner/repo` the epic's issues live in. */
    issuesRepo: string;
    /** Whether the epic carries the repository's needs-design label. */
    needsDesign: boolean;
    /** The root the settings resolver reads from. */
    root: string;
    /** The materialized epic.md the resolver wrote in the preflight (epic #1099, D1). */
    epicPath: string;
}

/** What the command resolved in its preflight, stated to every session as facts (epic #1099, D1). */
export interface ResolvedRef {
    epicPath: string;
    /** The decision record's issue number, or null when the epic has none. */
    record: number | null;
    issuesRepo: string;
}

/**
 * The paragraph every session prompt carries (epic #1099, D1, G2, G3): where the resolved epic is
 * and which issue is its decision record, or that it has none. No prompt asks the agent to resolve
 * the epic, so no session loads the resolver's skill.
 */
export function resolvedEpicParagraph(epic: number, ref: ResolvedRef): string {
    return `${resolvedEpicFacts(epic, ref)} Do not resolve the epic again.`;
}

/**
 * The facts alone, for the analyze session (G2): it is told where the resolved epic is and which
 * issue is its record, and keeps its own stage's steps, which read the live issue graph through the
 * `nexus epic-resolve` command, so the conformance gate never judges a stale copy.
 */
export function resolvedEpicFacts(epic: number, ref: ResolvedRef): string {
    return (
        `The calling command resolved epic #${epic} from its issue graph before this session started: the epic and its stories are in \`${ref.epicPath}\`. ` +
        (ref.record === null
            ? "The epic has no decision record."
            : `Its decision record is issue #${ref.record} in ${ref.issuesRepo}; read it with \`gh issue view ${ref.record} --repo ${ref.issuesRepo}\`.`)
    );
}

export interface Commit {
    sha: string;
    /** The full commit message. */
    message: string;
    /** Whether the commit has more than one parent. */
    merge?: boolean;
}

export type VerdictRead =
    | { ok: true; found: false; prHead: string }
    | { ok: true; found: true; head: string; prHead: string; judgments: Judgments | null }
    | { ok: false; message: string };

export type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

/** A suite run's outcome. `environment` marks a failure that says nothing about the code, such as a full disk; `ran` is whether the command ran. */
export type SuiteOutcome<T> = { ok: true; value: T } | { ok: false; message: string; environment?: { ran: boolean } };

export interface ImplementDeps {
    /**
     * The epic's facts from the one resolver. With `write`, the resolved epic is also written to the
     * run's own copy every session is told about ({@link runEpicPath}); a re-read without `write`
     * leaves it as it was. The preflight writes it, and so does the re-read after an as-built record,
     * so the copy names the record the later prompts name (epic #1099, D1).
     */
    resolveEpic(cwd: string, epic: number, write?: boolean): Outcome<EpicFacts>;
    /** The test command the settings declare, or "" when none does. */
    testCommandSetting(root: string): string;
    defaultBranch(cwd: string): string | null;
    clean(cwd: string): boolean;
    /** Fetch the remote base and, when the remote has it, the run branch; the remote run branch's tip, or null when it has none. */
    fetch(cwd: string, branch: string, base: string): Outcome<string | null>;
    /** The local run branch's tip, or null when no local branch exists. */
    localTip(cwd: string, branch: string): string | null;
    /** Whether commit `a` is `b` or an ancestor of it. */
    isAncestor(cwd: string, a: string, b: string): boolean;
    /** Point the local `branch` at `sha`: create it, or fast-forward it. */
    setLocalBranch(cwd: string, branch: string, sha: string): Outcome<null>;
    /** The newest commit the local `branch` shares with the remote `base`, or null when none. */
    forkPoint(cwd: string, branch: string, base: string): string | null;
    /** The base branch of pull request `pr`, or null when it cannot be read. */
    prBase(cwd: string, pr: number): string | null;
    /** Check out the existing local `branch`. */
    switchBranch(cwd: string, branch: string): Outcome<null>;
    /**
     * Check out commit `sha` with a detached HEAD, so the suite can run at a commit of the run branch
     * without moving the branch (epic #1099, D4). The run branch is checked out again afterwards.
     */
    detach(cwd: string, sha: string): Outcome<null>;
    /** Create `branch` off `base` and check it out; the base commit it was cut from. */
    createBranch(cwd: string, branch: string, base: string): Outcome<string>;
    currentBranch(cwd: string): string | null;
    headSha(cwd: string): string | null;
    /** The commits after `baseSha` up to `tip` (HEAD when omitted), oldest first. */
    commits(cwd: string, baseSha: string, tip?: string): Commit[] | null;
    /** Push `sha` (the local `branch` when omitted) to the remote `branch`. */
    push(cwd: string, branch: string, sha?: string): Outcome<null>;
    /** The paths the working tree holds uncommitted changes to, or null when they cannot be read. */
    changes(cwd: string): string[] | null;
    /**
     * Run the declared test command in the checkout, as it stands, and post nothing (epic #1099, D4):
     * its exit status, or null when it did not finish, and every test case of the report it wrote to
     * the path in `NEXUS_TEST_REPORT`, or null when it wrote none (epic #1151, D5).
     */
    runTests(cwd: string, command: string): SuiteOutcome<{ exitStatus: number | null; report: TestCaseOutcome[] | null }>;
    /** The files that differ between commits `from` and `to`, or null when they cannot be read. */
    changedFiles(cwd: string, from: string, to: string): string[] | null;
    /**
     * Set the work a rejected story left aside (epic #1099, D7): commit any uncommitted changes onto the
     * local `branch`, point `ref` at its tip, and move the local `branch` back to `to`. Whether anything
     * was kept. Remote history is never touched.
     */
    rejectWork(cwd: string, branch: string, to: string, ref: string, message: string): Outcome<{ kept: boolean }>;
    /** The `owner/repo` the pull request lives in. */
    prRepo(cwd: string): string | null;
    openPr(cwd: string, branch: string): Outcome<number | null>;
    createPr(cwd: string, pr: { base: string; branch: string; title: string; body: string }): Outcome<number>;
    prBody(cwd: string, pr: number): string | null;
    editPrBody(cwd: string, pr: number, body: string): boolean;
    markReady(cwd: string, pr: number): boolean;
    /**
     * Run `nexus test-run` for pull request `pr` with the command fixed at the preflight (epic #1087,
     * D3, D10): the head it ran at, whether the command exited 0, and its exit status. The result is
     * posted on the pull request whether it passed or failed.
     */
    testRun(cwd: string, pr: number, command: string): SuiteOutcome<{ head: string; passed: boolean; exitStatus: number | null; cases: TestCaseOutcome[] | null; body: string }>;
    /**
     * Post the rendered result of the last attempt `testRun` made on pull request `pr`. `testRun` posts
     * nothing itself, so a retried suite leaves one result and not one per attempt (epic #1257, D3).
     */
    postResult(cwd: string, pr: number, body: string): boolean;
    /**
     * Put the checkout back to commit `sha` before a retry (epic #1257, D6): discard every uncommitted
     * change, new files included but files git ignores excepted, and confirm the checkout is at `sha`.
     */
    restore(cwd: string, sha: string): Outcome<null>;
    /** The head commit GitHub reports for pull request `pr` (epic #1151, D6). */
    prHead(cwd: string, pr: number): Outcome<string>;
    /** The current time in milliseconds. */
    now(): number;
    /** Wait `ms` milliseconds. */
    sleep(ms: number): Promise<void>;
    /** Every test-run result comment on the pull request, one row each, so a new one is caught (G13). */
    testRunResults(cwd: string, pr: number): Outcome<string[]>;
    /** The newest trusted verdict, read the way close and the merge pre-check read it (G9, G24). */
    readVerdict(cwd: string, pr: number, repo: string, issuesRepo: string): VerdictRead;
    /** Every answer line on the pull request, through the one answer reader (G26). */
    answers(cwd: string, pr: number, repo: string): Outcome<PrAnswer[]>;
    postComment(cwd: string, pr: number, body: string): boolean;
    /** Every comment on decision record `record` in `issuesRepo`, across all pages (G15). */
    recordComments(cwd: string, record: number, issuesRepo: string): Outcome<RecordComment[]>;
    /** The record's current digest, from the one record-digest program (G16). */
    recordDigest(cwd: string, record: number, issuesRepo: string): Outcome<string>;
    /** The raw text of a page, from the asset store at a pinned commit or from an issue artifact, under the lead's own GitHub login (D4). */
    readPage(cwd: string, page: PinnedAddress | ArtifactAddress): Outcome<string>;
    /** Whether git ignores `file`, relative to `cwd`. */
    ignored(cwd: string, file: string): boolean;
    /** Write `text` to `file`, relative to `cwd`, creating its folders. */
    writeFile(cwd: string, file: string, text: string): Outcome<null>;
    /** A file's content at a commit, or null when it is absent there. */
    fileAt(cwd: string, sha: string, file: string): string | null;
    autoModeAvailable(): boolean;
    /** The planning and implementing models `harness` resolves to at `root`, through the one catalogue (D10). */
    modelSettings(root: string, harness: Harness): HarnessModels;
    /** A record sub-issue's state, state reason and body, read from the issue graph (D8). */
    recordState(cwd: string, record: number, issuesRepo: string): Outcome<{ state: string; stateReason: string | null; body: string }>;
    /** The checkout's file changes, HEAD and branch, so a stage that changed any of them is caught (D3). */
    checkoutState(cwd: string): string | null;
    onPath(command: string): boolean;
    /** Run one harness session; aborting `signal` ends the session's whole process group. */
    session(spec: SessionSpec, line: (text: string) => void, signal?: AbortSignal): Promise<SessionEnd>;
}

export interface ImplementIo {
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

/**
 * The run's own copy of the resolved epic (epic #1099, D1): in the run's scratch folder, apart from
 * the epic.md that `nexus epic-resolve` and analyze write, so analyze's live read never changes what
 * the story and fix sessions read.
 */
export function runEpicPath(root: string, epic: number): string {
    return path.join(root, MATERIALIZED_DIR, `epic-${epic}`, "implement-epic.md");
}

/** The local reference a story's rejected work is kept under (epic #1099, D7); never pushed. */
export function rejectedRef(epic: number, story: number): string {
    return `refs/nexus/rejected/epic-${epic}/story-${story}`;
}

/** The branch a run creates and the only branch it may push (D2). */
export function branchFor(epic: number): string {
    return `nxs/epic-${epic}`;
}

/** Appended to every stage prompt: nobody can answer a question. */
export const UNATTENDED_CLAUSE =
    "\n\nYou are running unattended inside a headless command. Nobody can answer a question, so never end by " +
    "asking which option to take, and never wait for a decision. If the stage cannot proceed, state in " +
    "your final message what blocked it and stop. Otherwise carry the stage through to its documented output.";

/** A current HLD page the command read: the copy it wrote for the agent, and the link it came from. */
export interface HldPage {
    copy: string;
    url: string;
}

/**
 * The one paragraph a current HLD page adds to the implementation prompt (epic #971, D7). It says
 * which parts of the page bind and which do not, and never asks the agent to judge the page.
 */
export function hldParagraph(page: HldPage): string {
    return (
        `A high-level design page was rendered from the current decision record. Its raw text is at \`${page.copy}\`, ` +
        `read from ${page.url}. Read it before you build, and follow its architecture, mechanisms, data and ` +
        "delivery plan. The decision record is binding: wherever the page and the record disagree, follow the record. " +
        "The choices the page lists as left open by the record, and the answers it assumes for its own open questions, " +
        "guide the build but bind nothing. The page's delivery plan never overrides one commit per story in blocked_by " +
        "order. Do not judge whether the page is correct; build from it."
    );
}

/**
 * How a session that writes code runs tests between edits. A suite can take minutes, so only the
 * last run before a commit covers all of it. The command's own suite runs are not affected.
 */
export const FOCUSED_TESTS_RULE =
    "While you work, run only the tests your changes affect, by file or by name. " +
    "Run the full test suite once those pass, before you commit, and again only if you change code after that run. " +
    "A focused run never replaces the full run.";

/**
 * How a story session builds its story: test-first, not TDD. The tests for the story come before its
 * code, without a red-green-refactor cycle, and the full suite gates the story's commit.
 */
export const TEST_FIRST_RULE =
    "Build the story test-first: first write the tests that pin its acceptance criteria " +
    "before the code that satisfies them, then write that code. This is test-first, not test-driven development: " +
    "write the story's tests up front, then its code, with no red-green-refactor cycle per small step. " +
    "Make sure the full test suite passes before the story's commit. Never make a failure disappear: " +
    "do not weaken, skip or delete a test.";

/**
 * How the build names its tests after the record's guarantees (epic #1087, D1, D2). It applies to a
 * run built from an approved record; a retroactive run has no guarantee IDs until after the build.
 * The tag form is the one {@link guaranteeTag} writes and the test-name readers match.
 */
export function namedTestRule(epic: number, noTest: readonly string[] = []): string {
    const marked = noTest.length > 0;
    return (
        `Name tests after the record's guarantees. For every guarantee of the record${marked ? ` except ${noTest.join(", ")}` : ""}, including those under 'Existing behaviour to preserve', ` +
        `write at least one test whose full name carries the epic-qualified ID \`${guaranteeTag(epic, "G<n>")}\`: the epic's issue number, a colon and the guarantee's ID, ` +
        `with no spaces and no letter or digit touching it on either side, such as \`(${guaranteeTag(epic, "G3")})\` or \`(${guaranteeTag(epic, "G3")}, ${guaranteeTag(epic, "G5")})\`. ` +
        "A test whose name carries only a bare ID such as `(G3)` counts for nothing. " +
        "In a language whose test function names cannot hold a colon, with Go as the example, put the tag in a subtest or display name (in Go, a `t.Run` name), never only in a comment: a tag only in a comment counts for nothing. " +
        "For a guarantee about pure logic, at least one of its named tests is a property test, written with the test runner or property-testing library the repository already has. " +
        "Add no dependency to write these tests." +
        (marked
            ? ` The record marks ${noTest.join(", ")} as "No named test" (UI, I/O or timing behaviour): write no test named after ${noTest.length === 1 ? "it" : "them"}, ` +
              "and add no slow, end-to-end or timing-dependent test only to cover it; analyze reads the code for it."
            : "")
    );
}

/** One story session's place in the epic (epic #1099, D3). */
export interface StoryScope {
    /** The one story this session builds. */
    story: number;
    /** The stories it waits on, all already committed on the branch, by ascending number. */
    waitsOn: number[];
    /** Whether no story after it remains to build in this run. */
    last: boolean;
}

/** The opening of every story session's goal, by which a reader can tell the session and its story apart. */
export function storyMark(epic: number, story: number): string {
    return `/goal Either (a) story #${story} of epic #${epic} is built`;
}

/** The story a story session's prompt names, or null when the prompt is not a story session's. */
export function storyOfPrompt(prompt: string): number | null {
    const m = /^(?:\/goal )?Either \(a\) story #(\d+) of epic #\d+ is built/.exec(prompt);
    return m === null ? null : Number(m[1]);
}

/**
 * A story session's goal (epic #1099, D3, G5): build exactly one story in one commit, or stop
 * blocked. It names that story and the committed stories it waits on, and no other. A current HLD
 * page adds one paragraph to it (epic #971).
 */
export function storyPrompt(epic: number, scope: StoryScope, turns: number, testCommand: string, ref: ResolvedRef, page: HldPage | null = null, retro: RetroGuidance | null = null, noTest: readonly string[] = []): string {
    const s = scope.story;
    const refs = (ns: readonly number[]): string => ns.map((n) => `#${n}`).join(", ");
    const waits =
        scope.waitsOn.length === 0
            ? `Story #${s} waits on no other story. `
            : `Story #${s} waits on ${refs(scope.waitsOn)}, already committed on this branch; read their commits to see what they built, and leave them as they are. `;
    const tests = scope.last
        ? "In this session, write named tests for the guarantees the decisions this story delivers carry. This is the last story this run builds, so also write one for every guarantee that still has no named test on this branch" + (noTest.length > 0 ? `, except ${noTest.join(", ")}` : "") + ". "
        : "In this session, write named tests for the guarantees the decisions this story delivers carry; leave a guarantee another story delivers to that story's session. ";
    return (
        `${storyMark(epic, s)} on this branch in exactly one new commit whose message ends with a line reading exactly 'Closes #${s}', ` +
        "and the full test suite passes, or (b) the session has stopped on something it cannot do from this checkout, has made no commit, " +
        `and its final message ends with one line beginning exactly '${BLOCKED_PREFIX}' that names what blocked it and what would unblock it. ` +
        "Outcome (b) is the only way to stop short; once you have written that line, the goal holds and you stop — do not wait for a reply. " +
        `Prove (a): git log shows the one new commit with its Closes line, and the test command exits 0. Stop after ${turns} turns.\n\n` +
        `${resolvedEpicParagraph(epic, ref)} ` +
        `Build only story #${s}. The calling command starts a separate session for every other story of the epic, so build, start and commit no other story's work here. ${waits}` +
        (retro !== null
            ? `${retroactiveParagraph(retro)} `
            : "The record is binding: every guarantee (G<n>) under Guarantees must hold, including those under 'Existing behaviour to preserve'. " +
              `Build in this commit each decision (D<n>) under 'Design rationale and mechanism' → 'Decisions and reasons' whose 'Delivered by' line names #${s}, the way Mechanism describes; ` +
              "a decision delivered by another story or by an issue outside this epic is not yours to build. " +
              "If the Approval brief lists 'Before implementation' items, make sure each is done before you build; if one is not done and cannot be done from this checkout, end with outcome (b). " +
              "Leave 'Delivered by another epic' and 'Committed follow-up' items and Concept-store changes alone — other issues and /nxs.distill deliver them. " +
              `${namedTestRule(epic, noTest)} ${tests}`) +
        `Before you start, read the story's section of the epic and the decisions it delivers. ${TEST_FIRST_RULE} ${FOCUSED_TESTS_RULE} ` +
        "Stay on the current branch. Never amend, rebase or reset a commit that was on the branch when this session started, and never use a force operation. " +
        `A fix you find to an earlier story goes in this story's one commit, which carries no other 'Closes', 'Fixes' or 'Resolves' line than 'Closes #${s}': the calling command accepts exactly one new commit, claiming only #${s}. ` +
        "Do not push and do not open a PR: when you stop, the calling command checks your commit and publishes it. " +
        `The full test suite is \`${testCommand}\`.` +
        (page === null ? "" : `\n\n${hldParagraph(page)}`)
    );
}

/** What a retroactive implementation stage is told in place of the decision record (epic #1041). */
export interface RetroGuidance {
    /** The plan file the planning session's plan was written to, or null when no plan was produced. */
    plan: string | null;
    /** The choices log the agent adds each non-obvious choice to. */
    choices: string | null;
}

/**
 * The text that replaces the record's binding paragraph in a retroactive run (D3, G38): there is no
 * decision record, the epic's acceptance criteria bind, and a plan is guidance only.
 */
export function retroactiveParagraph(retro: RetroGuidance): string {
    return (
        "This epic has no decision record: the lead chose to build it without one (`--retroactive`). " +
        "Build to the epic's acceptance criteria, which bind." +
        (retro.plan === null ? "" : ` A plan of the approach is at \`${retro.plan}\`. Read it before you build and use it as guidance only: wherever the plan and an acceptance criterion disagree, follow the acceptance criterion.`) +
        (retro.choices === null ? "" : ` As you build, add each non-obvious choice you make, with its reason, to \`${retro.choices}\`; that file is ignored by git, so never commit it.`)
    );
}

/** The fixed opening of the planning session's prompt, by which a reader can tell the session apart. */
export const PLANNING_MARK = "Plan the implementation of epic";

/** The plan file in the run scratch folder (D3): gitignored, never committed, never required. */
export function planFilePath(epic: number): string {
    return `.nexus/tmp/epic-${epic}/implement-plan.md`;
}

/** The choices log in the run scratch folder (D3). */
export function choicesFilePath(epic: number): string {
    return `.nexus/tmp/epic-${epic}/implement-choices.md`;
}

/** The planning session's prompt (D3): read only, and the plan is the final message. */
export function planningPrompt(epic: number, ref: ResolvedRef): string {
    return (
        `${PLANNING_MARK} #${epic} before anyone builds it. ${resolvedEpicParagraph(epic, ref)} Read the epic and its stories there, ` +
        "then read the parts of this checkout the stories touch. With no decision record, the epic's acceptance criteria are the only binding text. " +
        "Do not change, create or delete any file, do not commit, and do not switch branches: this session only reads. " +
        "End with the plan as your final message, and nothing else in it: the approach for each story in blocked_by order, " +
        "the modules and interfaces it touches, the tests that pin its acceptance criteria, and each non-obvious choice with its reason."
    );
}

/**
 * The fixed opening of every as-built record (D6, G14). The distiller recognises an as-built record
 * by it (D9), so its wording cannot change without a matching distiller change.
 */
export const AS_BUILT_OPENING = "This decision record was written after the build by the retroactive `nexus implement` run";

/** The as-built statement for the run of pull request `prRef` (D6). */
export function asBuiltStatement(prRef: string): string {
    return `${AS_BUILT_OPENING} of pull request ${prRef}. That run made the decisions below and approved this record; the lead neither decided them nor reviewed this record before approval.`;
}

/** Whether a record body opens with the as-built statement, after its title (D8). */
export function opensWithAsBuilt(body: string): boolean {
    const first = body.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "" && !l.startsWith("#"));
    return first !== undefined && first.startsWith(AS_BUILT_OPENING);
}

/** The as-built design document the as-built stage writes (D5). */
export function asBuiltDocPath(epic: number): string {
    return `.nexus/tmp/epic-${epic}/as-built-design.md`;
}

/** The final-message line after which the as-built stage lists its checkpoint list and observations (D8). */
export const AS_BUILT_NOTES_PREFIX = "As-built notes:";

/** The as-built stage's goal (D5, D6, D7). */
export function asBuiltPrompt(epic: number, pr: number, hasPlan: boolean, ref: ResolvedRef): string {
    return [
        `/goal Epic #${epic} has an approved as-built decision record filed by /nxs.decision-record, or the stage has stopped without filing one and said why. Either way its final message has a line reading exactly '${AS_BUILT_NOTES_PREFIX}' followed by its notes.`,
        "",
        `The stories are built and committed on this branch, and pull request #${pr} is open; this epic has no decision record yet.`,
        "",
        `First write an as-built design document to \`${asBuiltDocPath(epic)}\` (it is ignored by git; never commit it). Describe the design exactly as it was built, from the epic at \`${ref.epicPath}\`, ` +
            (hasPlan ? `the plan at \`${planFilePath(epic)}\`, ` : "") +
            `the choices log at \`${choicesFilePath(epic)}\` if it exists, and the commits on this branch. Give each non-obvious choice the reason the run recorded; where the run left no reason, write that the reason was not recorded.`,
        "",
        resolvedEpicParagraph(epic, ref),
        "",
        `Then run /nxs.decision-record ${epic} --from ${asBuiltDocPath(epic)} --as-built ${pr}. Change no code and make no commit.`,
        "",
        `End your final message with one line reading exactly '${AS_BUILT_NOTES_PREFIX}', followed by the stage's checkpoint list of what the model added and the draft checker's observations, or the reason nothing was filed. Post nothing on the pull request.`,
    ].join("\n");
}

/** `body` with `section` placed just before its status section (D8). */
export function beforeStatus(body: string, section: string): string {
    const at = body.indexOf(STATUS_OPEN);
    return at === -1 ? `${body.trimEnd()}\n\n${section}\n` : `${body.slice(0, at)}${section}\n\n${body.slice(at)}`;
}

/** A model the lead passed after `--`, or null (G45). */
export function passThroughModel(harness: Harness, args: readonly string[]): string | null {
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--model" || (harness === "codex" && a === "-m")) return args[i + 1] ?? "";
        if (a.startsWith("--model=")) return a.slice("--model=".length);
    }
    return null;
}

/** The pass-through arguments without any model, for the sessions it must never reach (G32). */
export function withoutModel(harness: Harness, args: readonly string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--model" || (harness === "codex" && a === "-m")) {
            i++;
            continue;
        }
        if (a.startsWith("--model=")) continue;
        out.push(a);
    }
    return out;
}

/** Why a model value cannot be handed to the coding agent as one argument, or null when it can (D14). */
export function unsafeModel(value: string): string | null {
    if (value.trim() === "") return "is declared empty";
    if (value.startsWith("-")) return "starts with a dash, so the coding agent could read it as an option";
    if (/\s/.test(value)) return "contains whitespace";
    return null;
}

/** The longest text the body quotes from one agent-written source before cutting it (D2). */
export const QUOTE_LIMIT = 50000;

/**
 * Agent-written text made inert for the pull request body (D2, G9; R2). Whether GitHub reads
 * closing references inside a fenced block is not relied on: a zero-width space goes inside every
 * form of issue reference GitHub documents for closing keywords (`#N`, `owner/repo#N`, `GH-N`, an
 * issues or pull URL), so none survives anywhere in the body. The text then goes inside a fenced
 * block longer than any backtick run in it, so it displays verbatim. Every line also starts with
 * `| `, so no Nexus line reader meets a claim, answer, waiver or marker at the start of a line, and
 * any HTML comment opener is broken, so no marker the command looks for can appear in it.
 */
export function quoteForBody(text: string, limit: number = QUOTE_LIMIT): string {
    const cut = text.length > limit;
    const kept = (cut ? text.slice(0, limit) : text)
        .replace(/<!--/g, "<!- -")
        .replace(/#(?=\d)/g, "#\u200b")
        .replace(/\b(GH)-(?=\d)/gi, "$1-\u200b")
        .replace(/\/(issues|pull)\/(?=\d)/gi, "/$1/\u200b");
    const longest = Math.max(0, ...(kept.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(Math.max(4, longest + 1));
    const lines = kept.split(/\r?\n/).map((l) => `| ${l}`);
    return [fence, ...lines, fence, ...(cut ? [`(cut at ${limit} characters; the full text is in the run's scratch folder)`] : [])].join("\n");
}

/**
 * A `/goal` prompt cut into its condition, which is its first paragraph, and the instructions after
 * it; null when the prompt sets no goal. Claude Code takes everything after `/goal` as the condition
 * and refuses one over 4,000 characters, so only the condition may go there. The condition must name
 * every way the session may stop, and nothing in it may grow with the epic or the settings.
 */
export function splitGoal(prompt: string): { condition: string; instructions: string } | null {
    const at = prompt.indexOf("\n\n");
    if (!prompt.startsWith("/goal ") || at === -1) return null;
    return { condition: prompt.slice(0, at), instructions: prompt.slice(at + 2) };
}

/** One harness call for `prompt` (D12): the prompt is written once and turned into the harness's form. */
export function stageSpec(harness: Harness, prompt: string, mode: string, harnessArgs: string[], cwd: string, model: string | null = null): SessionSpec {
    const modelArgs = model === null ? [] : ["--model", model];
    if (harness === "codex") {
        // Codex has skills, not Claude slash commands or its /goal extension.
        const text = prompt
            .replace(/^\/goal /, "")
            .replace(/\/nxs\.analyze/g, "$nxs-analyze")
            .replace(/\/nxs\.distill/g, "$nxs-distill")
            .replace(/\/nxs\.decision-record/g, "$nxs-decision-record");
        return { command: "codex", args: ["exec", "--sandbox", mode, "--json", ...modelArgs, ...harnessArgs, "--", text], cwd };
    }
    return { command: "claude", args: ["-p", prompt, "--permission-mode", mode, "--output-format", "stream-json", "--verbose", ...modelArgs, ...harnessArgs], cwd };
}

/** The last line of `message` that begins with `prefix`, with the prefix removed; null when none. */
export function prefixedLine(message: string | null, prefix: string): string | null {
    const lines = (message ?? "").split(/\r?\n/).map((l) => l.trim());
    for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].startsWith(prefix)) return lines[i].slice(prefix.length).trim();
    }
    return null;
}

/** Every line of `message` that begins with `prefix`, with the prefix removed. */
export function prefixedLines(message: string | null, prefix: string): string[] {
    return (message ?? "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith(prefix))
        .map((l) => l.slice(prefix.length).trim());
}

const sameRepo = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The story numbers a commit message claims with a closing keyword, in `issuesRepo`. */
export function claimedStories(message: string, issuesRepo: string): number[] {
    const out: number[] = [];
    for (const line of message.split(/\r?\n/)) {
        const m = /^\s*(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+(?:([\w.-]+\/[\w.-]+))?#(\d+)\s*$/i.exec(line);
        if (m === null) continue;
        if (m[1] !== undefined && !sameRepo(m[1], issuesRepo)) continue;
        out.push(Number(m[2]));
    }
    return out;
}

/**
 * The story commit check (D3, G6): one commit per live story, each claiming its story, in an order
 * the dependency graph allows. A commit that claims no story is a follow-up and passes. The reason
 * the branch fails, or null when it passes.
 */
export function checkStoryCommits(commits: readonly Commit[], stories: readonly number[], blockedBy: Map<number, number[]>, issuesRepo: string, mode: "full" | "prefix" = "full"): string | null {
    const live = new Set(stories);
    const at = new Map<number, number>();
    for (let i = 0; i < commits.length; i++) {
        const claimed = [...new Set(claimedStories(commits[i].message, issuesRepo).filter((n) => live.has(n)))];
        if (claimed.length > 1) return `commit ${commits[i].sha.slice(0, 12)} claims more than one story (${claimed.map((n) => `#${n}`).join(", ")}); each story needs its own commit.`;
        if (claimed.length === 0) continue;
        const story = claimed[0];
        if (at.has(story)) return `story #${story} is claimed by more than one commit (${commits[at.get(story) ?? i].sha.slice(0, 12)}, ${commits[i].sha.slice(0, 12)}); each story needs exactly one.`;
        at.set(story, i);
    }
    const missing = stories.filter((s) => !at.has(s));
    if (mode === "full" && missing.length > 0) return `no commit claims ${missing.map((n) => `#${n}`).join(", ")} with a 'Closes #<n>' line.`;
    for (const story of stories) {
        if (!at.has(story)) continue;
        for (const blocker of blockedBy.get(story) ?? []) {
            if (!live.has(blocker)) continue;
            if (!at.has(blocker) || (at.get(blocker) ?? -1) > (at.get(story) ?? -1)) return `story #${story} is committed before #${blocker}, which blocks it, in commit ${commits[at.get(story) ?? 0].sha.slice(0, 12)}.`;
        }
    }
    return null;
}

/**
 * Every closing reference in `message` other than the one `Closes #<story>` line, wherever it sits
 * and whatever repository it names, as GitHub reads closing keywords anywhere in a commit message.
 */
export function otherClosingReferences(message: string, story: number, issuesRepo: string): string[] {
    const out: string[] = [];
    for (const m of message.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+((?:[\w.-]+\/[\w.-]+)?#\d+|GH-\d+|https?:\/\/\S+\/issues\/\d+)/gi)) {
        const ref = m[1];
        const own = /^(?:([\w.-]+\/[\w.-]+))?#(\d+)$/.exec(ref);
        if (own !== null && Number(own[2]) === story && (own[1] === undefined || sameRepo(own[1], issuesRepo))) continue;
        out.push(ref);
    }
    return [...new Set(out)];
}

/** The live stories a commit claims, each once. */
export function committedStories(commits: readonly Commit[], stories: readonly number[], issuesRepo: string): Set<number> {
    const live = new Set(stories);
    return new Set(commits.flatMap((c) => claimedStories(c.message, issuesRepo)).filter((n) => live.has(n)));
}

/** `remaining` in blocked-by order: a story after every remaining story it waits on, ties by ascending number. */
export function blockedByOrder(remaining: readonly number[], blockedBy: Map<number, number[]>): number[] {
    const left = new Set(remaining);
    const out: number[] = [];
    while (left.size > 0) {
        const ready = [...left].filter((s) => (blockedBy.get(s) ?? []).every((b) => !left.has(b))).sort((a, b) => a - b);
        const next = ready.length > 0 ? ready[0] : Math.min(...left);
        out.push(next);
        left.delete(next);
    }
    return out;
}

/** A story reference in the pull request's repository (G7): bare when the issues live there. */
export function issueRef(n: number, issuesRepo: string, prRepo: string): string {
    return sameRepo(issuesRepo, prRepo) ? `#${n}` : `${issuesRepo}#${n}`;
}

/** The start of the one line of the status section that names the flaky tests a retry excused (epic #1257, D7). */
export const FLAKY_PREFIX = "**Flaky tests a retry excused:** ";

/** The flaky entries a body's status section already shows, so a re-run adds to them and a rewrite keeps them. */
export function flakyEntries(body: string): string[] {
    const start = body.indexOf(STATUS_OPEN);
    const end = body.indexOf(STATUS_CLOSE);
    if (start === -1 || end <= start) return [];
    const line = body
        .slice(start, end)
        .split("\n")
        .find((l) => l.startsWith(FLAKY_PREFIX));
    if (line === undefined) return [];
    return line
        .slice(FLAKY_PREFIX.length)
        .replace(/\.$/, "")
        .split("; ")
        .map((e) => e.trim())
        .filter((e) => e !== "");
}

/** `existing` entries followed by the `added` ones not already there. */
export function mergeFlaky(existing: readonly string[], added: readonly string[]): string[] {
    return [...new Set([...existing, ...added])];
}

/** The status section, between its markers; one line more names the flaky tests a retry excused, when there are any. */
export function statusSection(text: string, flaky: readonly string[] = []): string {
    const line = flaky.length === 0 ? "" : `${FLAKY_PREFIX}${flaky.join("; ")}.\n`;
    return `${STATUS_OPEN}\n**Run status (\`nexus implement\`):** ${text}\n${line}${STATUS_CLOSE}`;
}

/**
 * `body` with its status section rewritten, or the section appended when it has none (D11). The flaky
 * line the section already holds is kept, with `flaky` added to it, so no rewrite drops it (epic #1257, D7).
 */
export function withStatus(body: string, text: string, flaky: readonly string[] = []): string {
    const section = statusSection(text, mergeFlaky(flakyEntries(body), flaky));
    const start = body.indexOf(STATUS_OPEN);
    const end = body.indexOf(STATUS_CLOSE);
    if (start !== -1 && end > start) return body.slice(0, start) + section + body.slice(end + STATUS_CLOSE.length);
    return `${body.trimEnd()}\n\n${section}\n`;
}

/** `body` with `flaky` added to its status section's flaky line and nothing else changed; `body` itself when it has no section. */
export function withFlaky(body: string, flaky: readonly string[]): string {
    const start = body.indexOf(STATUS_OPEN);
    const end = body.indexOf(STATUS_CLOSE);
    if (start === -1 || end <= start) return body;
    const text = /\*\*Run status \(`nexus implement`\):\*\* (.*)/.exec(body.slice(start, end))?.[1] ?? "";
    return withStatus(body, text, flaky);
}

/**
 * The retroactive notice (epic #1041, D1, G10): written when the pull request is created and kept
 * outside the status section, so no later rewrite of that section removes it.
 */
export const RETROACTIVE_NOTICE = "This epic was built without a decision record (`nexus implement --retroactive`).";

/**
 * The draft pull request's body: the claims, then any extra sections the run adds outside the
 * status section, then the status section (D4).
 */
export function prBody(epic: number, stories: readonly number[], issuesRepo: string, prRepo: string, status: string, extra: readonly string[] = [], flaky: readonly string[] = []): string {
    return [
        `Implements the story sub-issues of ${issueRef(epic, issuesRepo, prRepo)}, one commit per story in blocked-by order.`,
        "",
        ...stories.map((s) => `Closes ${issueRef(s, issuesRepo, prRepo)}`),
        "",
        "The epic itself closes through `nexus close`, not by merge.",
        "",
        ...extra.flatMap((section) => [section, ""]),
        statusSection(status, flaky),
        "",
    ].join("\n");
}

type Item = Departure | Finding;

/** The severities that make analyze's headline say blocked (epic #1151, D2). */
const BLOCKING: ReadonlySet<string> = new Set(["critical", "high"]);

/** The open Critical and High items of a verdict: the blocking items. */
export function openBlocking(judgments: Judgments | null): Item[] {
    return judgments === null ? [] : openItems(judgments).filter((i) => BLOCKING.has(i.severity));
}

/** The open Medium items, which stay on the verdict for the lead and never start a fix round (epic #1151, D2). */
export function openMedium(judgments: Judgments | null): Item[] {
    return judgments === null ? [] : openItems(judgments).filter((i) => i.severity === "medium");
}

/** The work list (D6; epic #1151, D2): the open Critical and High items. A Medium or Low item is never on it. */
export function workList(judgments: Judgments | null): Item[] {
    return openBlocking(judgments);
}

/** The departures the verdict already marks as superseding a record decision: escalations with no stage spent (D7). */
export function supersedingDepartures(items: readonly Item[]): Departure[] {
    return items.filter((i): i is Departure => i.kind === "departure" && i.supersedes !== null);
}

function describeItem(i: Item): string {
    const about = i.kind === "departure" ? `departs from ${i.departsFrom}` : `about ${i.about}`;
    const where = i.location === undefined ? (i.files.length > 0 ? i.files.join(", ") : "no file named") : `${i.location.file}:${i.location.line}`;
    const rule = i.kind === "departure" && i.rule !== undefined ? [`  Rule: "${i.rule.text}"`] : [];
    // Without this the round could "fix" the departure by breaking the criterion that asked for it.
    const asked = i.kind === "departure" && i.askedBy !== undefined ? [`  Asked for by ${i.askedBy.criterion}: "${i.askedBy.text}"`] : [];
    return [`- ${i.id} (${i.severity}, ${about}): ${i.summary}`, ...rule, ...asked, `  Where: ${where}`, ...(i.fix === undefined ? [] : [`  Fix: ${i.fix}`])].join("\n");
}

/**
 * A fix round's goal: the listed items only. The fixer reads every record decision and guarantee
 * that governs the code it changes, not only what an item cites, and an item whose fix needs a
 * choice between designs is an escalation (epic #1151, D3).
 */
export function fixPrompt(epic: number, round: number, rounds: number, items: readonly Item[], testCommand: string, fixTurns: number, ref: ResolvedRef, noTest: readonly string[] = []): string {
    return [
        "/goal Either (a) every item on this round's work list is fixed in the code on this branch, named as an escalation, or left alone with the reason in the final message, " +
            `the fixes are committed, the full test suite passes, and the final message ends with one line per escalation, each beginning exactly '${ESCALATION_PREFIX}', ` +
            `or (b) every item is an escalation, the session has changed nothing, and its final message ends with one line per escalation, each beginning exactly '${ESCALATION_PREFIX}'. ` +
            `This is round ${round} of ${rounds} on epic #${epic}. Stop after ${fixTurns} turns.`,
        "",
        `The full test suite is \`${testCommand}\`.`,
        "",
        "The list is the whole work list, taken from the newest analyze verdict on the pull request:",
        "",
        ...items.map(describeItem),
        "",
        resolvedEpicParagraph(epic, ref),
        "",
        "Read what each item cites: its acceptance criterion, the record guarantee (G<n>) or decision (D<n>), and the files it points at. " +
            "Then read every decision (D<n>) and guarantee (G<n>) of the decision record that governs the code your fixes will change, not only the ones an item cites, " +
            "including those under 'Existing behaviour to preserve'. Do not run /nxs.analyze — the calling command runs it the moment you stop.",
        "",
        "Sort every item before you edit anything. An item is an escalation when its fix would contradict a decision or guarantee the record states, or would meet a guarantee only by changing its wording. It is also an escalation when the fix is architectural: it adds a dependency, changes an interface or data format that another component or stage reads, or moves a responsibility between components the record names. " +
            "It is also an escalation when its fix would make you choose between two viable designs that the record does not settle, a choice you would otherwise write down in a decision stub: write no stub, because the lead makes that choice. " +
            "Change no code for an escalation. Every other item is fixable.",
        "",
        "Fix and commit every fixable item even when another item is an escalation: an escalation never holds back a fixable item. " +
            `End your final message with one line per escalation, beginning exactly '${ESCALATION_PREFIX}', then the item's ID and the reason. ` +
            "When every item is an escalation, change nothing and commit nothing. The calling command pushes your fixes, then stops the run so the lead can decide each escalation.",
        "",
        "Fix each fixable item with the smallest change that satisfies what it cites. Test first: write or amend the test that pins the behaviour before the code that satisfies it. " + FOCUSED_TESTS_RULE + " " + namedTestRule(epic, noTest) + " Never make an item disappear instead of fixing it: do not weaken, skip or delete a test, and do not edit the epic or the decision record.",
        "",
        "Never answer a departure, a finding or a deferred-scope proposal. Post no comment on the pull request, and above all no answer line (`<ID> — accepted: <reason>`, `<ID> — waived: <reason>`, `<ID> — approved`). The calling command stops the run if an answer line appears or changes during this round.",
        "",
        `Commit on this branch in follow-up commits — never an amend and never a rebase — and leave the per-story commits and their \`Closes #<n>\` lines alone. Do not push and do not touch the pull request. Finish with one line per item: fixed, or left alone with the reason.`,
    ].join("\n");
}

const normalPath = (f: string): string => f.trim().replace(/\\/g, "/").replace(/^\.\//, "");

/** Whether a test report's file and a changed path name the same file, one possibly relative to a subfolder. */
function sameFile(reported: string, changed: string): boolean {
    const a = normalPath(reported);
    const b = normalPath(changed);
    return a === b || a.endsWith(`/${b}`) || b.endsWith(`/${a}`);
}

/** The extensions of the source files a test report names; a name ending in any other is no file. */
const SOURCE_EXTENSIONS = new Set(["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "py", "rb", "go", "java", "kt", "kts", "scala", "groovy", "cs", "fs", "vb", "rs", "php", "swift", "dart", "ex", "exs", "erl", "clj", "lua", "c", "cc", "cpp", "cxx", "h", "hpp", "sh", "vue", "svelte"]);

/**
 * Whether a test report's file is a file path: no whitespace, and a last segment with a name and a
 * source-file extension. A dotted module name (pytest's `tests.test_foo.TestFoo`), a describe title
 * (jest-junit's default) and a package path are not, so their failures count as filed under no file.
 */
function isFilePath(reported: string): boolean {
    const f = normalPath(reported);
    if (f === "" || /\s/.test(f)) return false;
    const m = /[^/.][^/]*\.([A-Za-z0-9]+)$/.exec(f.slice(f.lastIndexOf("/") + 1));
    return m !== null && SOURCE_EXTENSIONS.has(m[1].toLowerCase());
}

/**
 * The failing tests of an untouched-file failure (epic #1151, D5, G15, G16): every failing test in
 * the report is filed under a file the story's commit does not change. Null when the failure is not
 * one: there is no report, the report names no failing test, a failing test is filed under no file
 * (or under a name that is not a file path), or one is filed under a file the commit changes.
 */
export function untouchedFailure(report: readonly TestCaseOutcome[] | null, changed: readonly string[]): TestCaseOutcome[] | null {
    if (report === null) return null;
    const failing = report.filter((t) => t.outcome === "failed");
    if (failing.length === 0) return null;
    if (failing.some((t) => !isFilePath(t.file) || changed.some((c) => sameFile(t.file, c)))) return null;
    return failing;
}

/** The most failing tests a stop message names. */
const FAILING_NAMED = 10;

/** The failing tests a stop message names, each with its file. */
export function failingTestList(tests: readonly TestCaseOutcome[]): string {
    const shown = tests.slice(0, FAILING_NAMED).map((t) => (t.file === "" ? t.name : `${t.name} (${t.file})`));
    return shown.join("; ") + (tests.length > FAILING_NAMED ? `; and ${tests.length - FAILING_NAMED} more` : "");
}

/** How many attempts a suite point gets: the first run and at most two retries (epic #1257, D1). */
export const SUITE_ATTEMPTS = 3;

/** One failed attempt of the suite: whether it finished, and the failing tests its report names. */
export interface FailedAttempt {
    exitStatus: number | null;
    failing: TestCaseOutcome[];
    /** Whether the suite finished and its report names at least one failing test (epic #1257, D2). */
    named: boolean;
}

const sameTest = (a: TestCaseOutcome, b: TestCaseOutcome): boolean => a.name === b.name && a.file === b.file;

/** A failed attempt from what the suite run said. An unfinished suite names no test, even with a partial report. */
export function failedAttempt(exitStatus: number | null, report: readonly TestCaseOutcome[] | null): FailedAttempt {
    const failing = report === null || exitStatus === null ? [] : report.filter((t) => t.outcome === "failed");
    return { exitStatus, failing, named: failing.length > 0 };
}

/** How three failed attempts end (epic #1257, D2). */
export type FailureEnding =
    | { kind: "real"; tests: TestCaseOutcome[] }
    | { kind: "unstable"; perAttempt: TestCaseOutcome[][] }
    | { kind: "unnamed"; unnamed: number[]; perAttempt: TestCaseOutcome[][] };

/**
 * Sort failed attempts by the tests each names. A test is the same test when its name and its file both
 * match. Any attempt that names no test is a real failure; so is a test that failed in every attempt;
 * otherwise the environment is unstable.
 */
export function classifyFailures(attempts: readonly FailedAttempt[]): FailureEnding {
    const perAttempt = attempts.map((a) => a.failing);
    const unnamed = attempts.flatMap((a, i) => (a.named ? [] : [i + 1]));
    if (unnamed.length > 0 || attempts.length === 0) return { kind: "unnamed", unnamed, perAttempt };
    const everyTime = attempts[0].failing.filter((t) => attempts.every((a) => a.failing.some((u) => sameTest(t, u))));
    return everyTime.length > 0 ? { kind: "real", tests: everyTime } : { kind: "unstable", perAttempt };
}

/** The tests of `attempts`, each once. */
export function distinctTests(lists: readonly (readonly TestCaseOutcome[])[]): TestCaseOutcome[] {
    const out: TestCaseOutcome[] = [];
    for (const t of lists.flat()) if (!out.some((u) => sameTest(t, u))) out.push(t);
    return out;
}

/** What a stop says about how three failed attempts ended. */
export function endingText(ending: FailureEnding): string {
    if (ending.kind === "real") return `Real failure: ${failingTestList(ending.tests)} failed in all ${SUITE_ATTEMPTS} attempts.`;
    const each = ending.perAttempt.map((t, i) => `attempt ${i + 1}: ${t.length === 0 ? "none named" : failingTestList(t)}`).join("; ");
    if (ending.kind === "unstable") return `The environment is unstable: no test failed in all ${SUITE_ATTEMPTS} attempts, so none is a real failure. Failing tests by attempt: ${each}.`;
    const which = ending.unnamed.map((n) => `attempt ${n}`).join(", ");
    return `Real failure: ${which} named no failing test (it did not finish, wrote no readable report, or its report names none). Failing tests by attempt: ${each}.`;
}

/** How the suite ended at a suite point. */
export type SuiteEnd<T> =
    | { kind: "error"; message: string }
    | { kind: "environment"; message: string }
    | { kind: "restore"; message: string }
    | { kind: "pass"; value: T; earlier: FailedAttempt[] }
    | { kind: "fail"; value: T; attempts: FailedAttempt[]; ending: FailureEnding };

/**
 * Run the suite at one suite point (epic #1257, D1, D6): after a failure, put the checkout back to the tested
 * commit and run again, until one attempt passes or three have failed. A suite that cannot be run is not retried,
 * nor is one stopped by an environment problem.
 */
export function attemptSuite<T extends { exitStatus: number | null; report: TestCaseOutcome[] | null }>(
    runOnce: () => SuiteOutcome<T>,
    restore: () => { ok: true } | { ok: false; message: string },
    say: (line: string) => void,
    where: string,
): SuiteEnd<T> {
    const failed: FailedAttempt[] = [];
    for (let n = 1; ; n++) {
        const r = runOnce();
        if (!r.ok) {
            if (r.environment === undefined) return { kind: "error", message: r.message };
            // What the stopped run wrote in the checkout is discarded, so a re-run is not refused for it.
            const back = r.environment.ran ? restore() : null;
            return { kind: "environment", message: back === null || back.ok ? r.message : `${r.message} The checkout could not be put back to the tested commit: ${back.message}` };
        }
        if (r.value.exitStatus === 0) return { kind: "pass", value: r.value, earlier: failed };
        const a = failedAttempt(r.value.exitStatus, r.value.report);
        failed.push(a);
        say(`implement: attempt ${n} of ${SUITE_ATTEMPTS} failed at ${where}${a.failing.length === 0 ? "; it named no failing test" : `; failing: ${failingTestList(a.failing)}`}.`);
        if (n === SUITE_ATTEMPTS) return { kind: "fail", value: r.value, attempts: failed, ending: classifyFailures(failed) };
        const back = restore();
        if (!back.ok) return { kind: "restore", message: `the checkout could not be put back to the tested commit before attempt ${n + 1}: ${back.message}` };
        say(`implement: running the test command again at ${where} (attempt ${n + 1} of ${SUITE_ATTEMPTS}).`);
    }
}

/** The tests a retry excused, each once, with the file as the report gave it. */
export function excusedTests(earlier: readonly FailedAttempt[]): TestCaseOutcome[] {
    return distinctTests(earlier.map((a) => a.failing));
}

/**
 * The story check's verdict on a suite that passed only on a retry (epic #1257, D4): null when every earlier
 * failure is a named test traced to a file the commit did not change; otherwise why the check fails. A
 * flaky test in a file the commit changed may be a defect the story added, and one that is filed under no
 * file, or an attempt that named no test, cannot be shown to be outside the story.
 */
export function flakyStoryFailure(earlier: readonly FailedAttempt[], changed: readonly string[] | null): string | null {
    const silent = earlier.flatMap((a, i) => (a.named ? [] : [i + 1]));
    if (silent.length > 0) return `the suite passed only on a retry, and attempt ${silent.join(", ")} named no failing test, so the earlier failure cannot be shown to be outside the story.`;
    const tests = excusedTests(earlier);
    const untraced = tests.filter((t) => !isFilePath(t.file));
    if (untraced.length > 0) return `the suite passed only on a retry, and ${failingTestList(untraced)} failed earlier and cannot be traced to a file, so it cannot be shown to be outside the story.`;
    if (changed === null) return "the suite passed only on a retry, and the files the commit changed could not be read, so the flaky tests cannot be checked against them.";
    const own = tests.filter((t) => changed.some((c) => sameFile(t.file, c)));
    if (own.length > 0) return `${failingTestList(own)} is flaky: it failed earlier and passed on a retry, in a file this commit changed.`;
    return null;
}

/** The flaky-line entry for one excused test, one entry per test and suite point. */
export function flakyEntry(t: TestCaseOutcome, point: string, sha: string): string {
    const clean = (x: string): string => x.replace(/\s+/g, " ").replace(/;/g, ",").trim();
    return `${clean(t.name)}${t.file === "" ? "" : ` (${clean(t.file)})`} at ${clean(point)}, ${sha.slice(0, 12)}`;
}

/** One answer line per comment, as `<url>\t<id>\t<verb>\t<reason>`, so an edit changes a row (G14). */
function answerRows(answers: readonly PrAnswer[]): Set<string> {
    return new Set(answers.map((a) => [a.url, a.id, a.verb, a.reason].join("\t")));
}

/**
 * The inferred answers available on a verdict (D9, G15, G16): an open departure whose decision stub
 * was committed before the run's first commit, and which supersedes no record decision, is accepted
 * citing that stub. Nothing is waived and no deferral is approved.
 */
export function inferredAnswers(judgments: Judgments | null, preRunStub: (path: string) => string | null, alreadyPosted: ReadonlySet<string>): Array<{ id: string; line: string }> {
    if (judgments === null) return [];
    const out: Array<{ id: string; line: string }> = [];
    for (const item of openItems(judgments)) {
        if (item.kind !== "departure" || item.stub === null || item.supersedes !== null || alreadyPosted.has(item.id)) continue;
        const content = preRunStub(item.stub.path);
        const reason = item.stub.reason.trim();
        if (content === null || reason === "" || !content.includes(reason)) continue;
        out.push({
            id: item.id,
            line: `${item.id} — accepted: ${reason.replace(/\s+/g, " ")} (source: decision stub ${item.stub.path}, committed before this run; posted by the unattended nexus implement command)`,
        });
    }
    return out;
}

class RunStop extends Error {
    constructor(
        readonly stage: string,
        readonly reason: string,
    ) {
        super(reason);
    }
}

/** Run the whole command; its exit code. */
export async function runImplementEpic(deps: ImplementDeps, input: ImplementInput, io: ImplementIo): Promise<number> {
    const { cwd, epic, harness } = input;
    let pr: number | null = null;
    let prRepo = "";
    let testCommand: string = input.testCommand ?? "";
    const say = (line: string): void => io.stderr(line);
    const fail = (stage: string, reason: string): never => {
        throw new RunStop(stage, reason);
    };

    // Epic #1257, D7: every flaky test a retry excused in this run, for the one line of the status section that names them.
    const flaky: string[] = [];
    const setStatus = (text: string): boolean => {
        if (pr === null) return true;
        const body = deps.prBody(cwd, pr);
        return body !== null && deps.editPrBody(cwd, pr, withStatus(body, text, flaky));
    };
    // What the run says about a suite point that passed only on a retry, and the flaky line that records it.
    const excuse = (point: string, sha: string, earlier: readonly FailedAttempt[]): void => {
        if (earlier.length === 0) return;
        const tests = excusedTests(earlier);
        const silent = earlier.flatMap((a, i) => (a.named ? [] : [i + 1]));
        if (tests.length > 0) say(`implement: flaky: ${failingTestList(tests)} failed at ${point} and passed on a retry.`);
        if (silent.length > 0) say(`implement: attempt ${silent.join(", ")} failed at ${point} and named no failing test, then a retry passed.`);
        for (const t of tests) flaky.push(flakyEntry(t, point, sha));
        if (pr !== null && tests.length > 0) {
            const body = deps.prBody(cwd, pr);
            if (body === null || !deps.editPrBody(cwd, pr, withFlaky(body, flaky))) fail("pull-request", `the flaky tests a retry excused could not be written to the status section of PR #${pr}.`);
        }
    };

    // D6: the built and pending stories, while any is pending; null before the run knows them.
    let progress: string | null = null;
    const stop = (s: RunStop): number => {
        io.stderr(`implement stopped at ${s.stage}: ${s.reason}`);
        if (pr !== null && !setStatus(`stopped at ${s.stage}. ${s.reason}${progress === null ? "" : ` ${progress}`}`)) {
            io.stderr(`implement could not update the status section of PR #${pr}.`);
        }
        return 1;
    };

    // G34: usage errors, before anything is read. The planning-model option needs no --retroactive:
    // it now reaches fix rounds in every run (epic #1099, D5).
    const pass = passThroughModel(harness, input.harnessArgs);
    if (input.implementingModel !== null && pass !== null) {
        io.stderr("implement: --implementing-model and a model in the arguments after -- name the implementing model twice; pass one.");
        return 2;
    }

    try {
        // 1. Preflight (D2, D14, D15): nothing below runs a model.
        const resolved = deps.resolveEpic(cwd, epic, true);
        if (!resolved.ok) return fail("preflight", `epic #${epic} could not be resolved: ${resolved.message}`);
        const facts = resolved.value;
        // D1: the facts every session is told; the record number changes only when an as-built record is filed.
        let recordNumber: number | null = facts.record?.number ?? null;
        // Epic #1272, D4: the guarantees the record marks as needing no named test, read fresh for every prompt that carries the rule.
        const markedGuarantees = (): string[] => {
            if (recordNumber === null) return [];
            const st = deps.recordState(cwd, recordNumber, facts.issuesRepo);
            return st.ok ? noTestGuarantees(st.value.body) : [];
        };
        const resolvedRef = (): ResolvedRef => ({ epicPath: facts.epicPath, record: recordNumber, issuesRepo: facts.issuesRepo });
        // D1: the flag removes this one refusal, and only when the epic has no record at all.
        const retroactive = input.retroactive && facts.record === null;
        if (facts.record === null && facts.needsDesign && !retroactive) fail("preflight", `epic #${epic} needs design and has no decision record. Run /nxs.decision-record ${epic} first.`);
        if (facts.record !== null && facts.record.state !== "closed") fail("preflight", `the decision record #${facts.record.number} of epic #${epic} is not approved. Approve it by closing it first.`);
        if (facts.stories.length === 0) fail("preflight", `epic #${epic} has no live story to implement.`);
        if (input.retroactive && facts.record !== null) {
            say(`implement: --retroactive was not used: epic #${epic} has an approved decision record #${facts.record.number}, so the run builds from it as binding.`);
        }
        if (!deps.onPath(harness)) fail("preflight", `the ${harness} command is not on the PATH.`);
        const mode = input.permissionMode ?? DEFAULT_PERMISSION_MODE[harness];
        if (harness === "claude" && mode === "auto" && !deps.autoModeAvailable()) {
            fail("preflight", "auto permission mode is not available to this account. Pass --permission-mode <mode> to choose another mode.");
        }
        // 1a. The run branch (epic #991, D1, D2): every branch decision is made silently, so the resume line comes first.
        const base = input.base ?? deps.defaultBranch(cwd);
        if (base === null) return fail("preflight", "the repository's default branch could not be read. Pass --base <branch>.");
        const branch = branchFor(epic);
        const fetched = deps.fetch(cwd, branch, base);
        if (!fetched.ok) return fail("preflight", `branch ${branch} and base ${base} could not be fetched from the remote: ${fetched.message}`);
        const remoteTip = fetched.value;
        const localTip = deps.localTip(cwd, branch);
        let forkPoint: string | null = null;
        let committed = new Set<number>();
        let startTip: string | null = null;
        if (localTip !== null || remoteTip !== null) {
            const bringTo = (sha: string): void => {
                const set = deps.setLocalBranch(cwd, branch, sha);
                if (!set.ok) fail("preflight", `branch ${branch} could not be brought to the remote tip ${sha}: ${set.message}`);
            };
            if (localTip === null && remoteTip !== null) bringTo(remoteTip);
            else if (localTip !== null && remoteTip !== null && localTip !== remoteTip) {
                if (deps.isAncestor(cwd, localTip, remoteTip)) bringTo(remoteTip);
                else if (!deps.isAncestor(cwd, remoteTip, localTip)) {
                    fail("preflight", `branch ${branch} has diverged: the local copy is at ${localTip} and the remote copy at ${remoteTip}. Settling that would rewrite one side, so reconcile them by hand.`);
                }
            }
            forkPoint = deps.forkPoint(cwd, branch, base);
            if (forkPoint === null) return fail("preflight", `branch ${branch} has no commit in common with ${base} on the remote, so it was not made on top of the base branch.`);
            const existing = deps.commits(cwd, forkPoint, branch);
            if (existing === null) return fail("preflight", `the commits on ${branch} could not be read.`);
            const merge = existing.find((c) => c.merge === true);
            if (merge !== undefined) fail("preflight", `branch ${branch} holds merge commit ${merge.sha.slice(0, 12)} after it left ${base}; a run branch holds only commits made on top of the base branch.`);
            const prefix = checkStoryCommits(existing, facts.stories, facts.blockedBy, facts.issuesRepo, "prefix");
            if (prefix !== null) fail("preflight", `the commits already on ${branch} break the story commit check: ${prefix}`);
            committed = committedStories(existing, facts.stories, facts.issuesRepo);
            startTip = deps.localTip(cwd, branch);
            const open = deps.openPr(cwd, branch);
            if (!open.ok) return fail("preflight", `the open pull request for ${branch} could not be read: ${open.message}`);
            if (open.value !== null) {
                const prBaseName = deps.prBase(cwd, open.value);
                if (prBaseName !== base) fail("preflight", `branch ${branch} has open PR #${open.value} targeting ${prBaseName ?? "an unreadable base"}, not ${base}.`);
                // G26: every later stop rewrites the status section of the pull request the re-run continues.
                pr = open.value;
            }
            say(`implement: resuming epic #${epic} on existing branch ${branch}.`);
        }
        // 1b. The HLD page (epic #971): every stop here comes before the branch exists, so a re-run is never refused for it (G13).
        let page: { url: string; text: string } | null = null;
        if (input.recordOnly) {
            say("implement: --record-only: the HLD page was skipped at the lead's request; building from the decision record alone.");
        } else if (facts.record !== null) {
            const record = facts.record.number;
            const comments = deps.recordComments(cwd, record, facts.issuesRepo);
            if (!comments.ok) return fail("preflight", `the comments on decision record #${record} could not be read: ${comments.message}`);
            const newest = newestHldComment(comments.value);
            if (newest !== null) {
                const digest = deps.recordDigest(cwd, record, facts.issuesRepo);
                if (!digest.ok) return fail("preflight", `the current digest of decision record #${record} could not be read: ${digest.message}`);
                // D3: the stale check, then the verdict check, both from the comment alone and before any fetch (G9).
                const rendered = commentDigest(newest.body);
                const verdict = commentVerdict(newest.body);
                if (rendered !== digest.value) {
                    say(
                        `implement: the HLD page on decision record #${record} was ignored because it was rendered from an older record ` +
                            `(${rendered === null ? "its comment states no digest" : `digest ${rendered}`}; current digest ${digest.value}). Building from the decision record alone.`,
                    );
                } else if (!isCleanVerdict(verdict)) {
                    say(`implement: the HLD page on decision record #${record} was ignored because of its verdict: "${verdict ?? "(no verdict line)"}". Building from the decision record alone.`);
                } else {
                    const unreadable = (why: string): never =>
                        fail("preflight", `the HLD page on decision record #${record} could not be read: ${why} Build from the decision record alone instead? Run again with --record-only to do so.`);
                    const link = designLink(newest.body);
                    const address = link === null ? null : (parsePinnedUrl(link) ?? parseArtifactUrl(link));
                    if (link === null || address === null) return unreadable(`its HLD comment (${newest.url}) has no pinned page link${link === null ? "" : `: ${link}`}.`);
                    const text = deps.readPage(cwd, address);
                    if (!text.ok) return unreadable(`${link}: ${text.message}.`);
                    if (!deps.ignored(cwd, pageCopyPath(epic))) {
                        fail("preflight", `git does not ignore ${pageCopyPath(epic)}, so the HLD page copy would show as a change. Add .nexus/tmp/ to .gitignore, then re-run nexus implement.`);
                    }
                    page = { url: link, text: text.value };
                    say(`implement: building from the HLD page ${link}, rendered at the record's current digest ${digest.value}.`);
                }
            }
        }
        // D10, D14: the models of the run's harness, each with the layer it came from.
        const settings = deps.modelSettings(facts.root, harness);
        const planningModel: ModelSetting | null = input.planningModel !== null ? { value: input.planningModel, layer: "--planning-model" } : settings.planning;
        const implementingModel: ModelSetting | null = input.implementingModel !== null ? { value: input.implementingModel, layer: "--implementing-model" } : settings.implementing;
        for (const [what, m] of [["planning", planningModel], ["implementing", implementingModel]] as const) {
            const why = m === null ? null : unsafeModel(m.value);
            if (m !== null && why !== null) fail("preflight", `the ${what} model '${m.value}' from ${m.layer} ${why}. Set it to one model name.`);
        }
        if (settings.unknownKeys.length > 0) say(`implement: warning: the ${harness} section of the settings declares keys this command does not know: ${settings.unknownKeys.join(", ")}.`);
        if (retroactive && !deps.ignored(cwd, planFilePath(epic))) {
            fail("preflight", `git does not ignore ${planFilePath(epic)}, so the plan would show as a change. Add .nexus/tmp/ to .gitignore, then re-run nexus implement.`);
        }
        // Epic #1099, D5: fix rounds use the planning model. Preserve Claude's existing fallback;
        // Codex has no planning built-in, so an unset planning model passes no model to fix rounds.
        // A pass-through model still wins where it reaches (G45).
        const fixOn: ModelSetting | null = harness === "codex" ? planningModel : planningModel ?? implementingModel;
        const codeModel: string | null = pass !== null ? null : (implementingModel?.value ?? null);
        const fixModel: string | null = pass !== null ? null : (fixOn?.value ?? null);
        // G16: one line per stage naming the model it runs on and where that value came from.
        const named = (m: ModelSetting | null, passReaches: boolean): string =>
            passReaches && pass !== null ? `${pass} (from the arguments after --)` : m === null ? "the harness default (no model is set)" : `${m.value} (from ${m.layer})`;
        if (retroactive) say(`implement: model for the planning session: ${named(planningModel ?? implementingModel, false)}`);
        say(`implement: model for story sessions: ${named(implementingModel, true)}`);
        if (retroactive) say(`implement: model for the as-built session: ${named(planningModel ?? implementingModel, false)}`);
        say(`implement: model for fix rounds: ${named(fixOn, true)}`);
        say(`implement: model for analyze: ${pass !== null ? `${pass} (from the arguments after --, which reach analyze too)` : "none passed by the command; analyze runs on the harness default"}`);
        // D4, G8, G9: the command is fixed here, before any agent runs, and the agent never picks one.
        if (testCommand.trim() === "") testCommand = deps.testCommandSetting(facts.root).trim();
        if (testCommand === "") fail("preflight", `no test command is named with --test-command or declared as ${TEST_COMMAND_KEY} in the settings. Declare one; the implementation agent no longer chooses the suite.`);
        if (!deps.clean(cwd)) {
            // D1: the resolved epic is written in the preflight, so name it when git would show it as a change.
            const epicInCheckout = path.relative(cwd, path.resolve(cwd, facts.epicPath));
            const shown = !epicInCheckout.startsWith("..") && !path.isAbsolute(epicInCheckout) && !deps.ignored(cwd, epicInCheckout);
            fail("preflight", `the working tree has uncommitted changes. Commit or stash them first.${shown ? ` One of them is the resolved epic ${epicInCheckout}, which git does not ignore: add .nexus/tmp/ to .gitignore.` : ""}`);
        }
        // The copy is gitignored, so writing it before the branch exists leaves the checkout clean and a failed write refuses nothing on re-run (G13).
        if (page !== null) {
            const wrote = deps.writeFile(cwd, pageCopyPath(epic), page.text);
            if (!wrote.ok) fail("preflight", `the HLD page copy could not be written to ${pageCopyPath(epic)}: ${wrote.message}`);
        }
        let baseSha: string;
        if (forkPoint === null) {
            const created = deps.createBranch(cwd, branch, base);
            if (!created.ok) return fail("preflight", `branch ${branch} could not be created off ${base}: ${created.message}`);
            baseSha = created.value;
        } else {
            const switched = deps.switchBranch(cwd, branch);
            if (!switched.ok) return fail("preflight", `the checkout could not be switched to ${branch}: ${switched.message}`);
            baseSha = forkPoint;
        }
        say(`implement: epic #${epic} on ${branch} off ${base} | harness ${harness} | permission mode ${mode} | test command ${testCommand}`);

        // Base test (epic #1151, D5, G13, G14): the fixed test command at the commit the run branch starts
        // from, before any agent session, so a suite that already fails on untouched code costs no story.
        {
            let baseFailure: string | null = null;
            const at = deps.detach(cwd, baseSha);
            if (!at.ok) baseFailure = `the checkout could not be moved to the base commit ${baseSha} to run the test command: ${at.message}`;
            else {
                const where = `the base commit ${baseSha}`;
                const t = attemptSuite(() => deps.runTests(cwd, testCommand), () => deps.restore(cwd, baseSha), say, where);
                if (t.kind === "error") baseFailure = `the test command \`${testCommand}\` could not be run at the base commit ${baseSha}: ${t.message}`;
                else if (t.kind === "environment") baseFailure = `the test command \`${testCommand}\` could not be judged at the base commit ${baseSha}. ${t.message} No agent session ran.`;
                else if (t.kind === "restore") baseFailure = `${t.message} (at the base commit ${baseSha}).`;
                else if (t.kind === "fail") {
                    const exit = t.value.exitStatus;
                    baseFailure =
                        `the test command \`${testCommand}\` ${exit === null ? "did not finish" : `exited ${exit}`} at the base commit ${baseSha}, before any story's change, in all ${SUITE_ATTEMPTS} attempts. ` +
                        `${endingText(t.ending)} Make the base pass the test command. No agent session ran.`;
                } else {
                    excuse(where, baseSha, t.earlier);
                    const left = deps.changes(cwd);
                    if (left === null) baseFailure = `the working tree could not be read after the test command ran at the base commit ${baseSha}.`;
                    else if (left.length > 0) baseFailure = `the test command \`${testCommand}\` left changes in the checkout at the base commit ${baseSha} (${left.join(", ")}).`;
                }
            }
            const back = deps.switchBranch(cwd, branch);
            if (!back.ok) fail("preflight", `${baseFailure ?? "The base commit passed the test command."} The checkout could not be switched back to ${branch}: ${back.message}`);
            if (baseFailure !== null) fail("preflight", baseFailure);
            say(`implement: the test command passed at the base commit ${baseSha}.`);
        }

        // 1c. Resume check (epic #1099, D4, D7): a commit only the local copy holds was never published after
        // a passing story check, as a run stopped during its suite leaves one. It counts as built only once it
        // passes the story check here, before any agent runs; a failure sets the work aside as D7 does.
        // A local branch made at the base tip and never pushed differs from the absent remote copy but holds
        // nothing to publish, so only an unpublished commit makes the run publish before its first story.
        let unpublishedAtStart = false;
        if (startTip !== null && startTip !== remoteTip) {
            const published = remoteTip ?? baseSha;
            const unpublished = deps.commits(cwd, published, startTip);
            if (unpublished === null) return fail("preflight", `the commits on ${branch} that the remote does not hold could not be read.`);
            unpublishedAtStart = unpublished.length > 0;
            if (unpublished.length > 0) say(`implement: checking ${unpublished.length} commit${unpublished.length === 1 ? "" : "s"} on ${branch} that the remote does not hold before building on them.`);
            const backToBranch = (why: string): void => {
                const back = deps.switchBranch(cwd, branch);
                if (!back.ok) fail("preflight", `${why} The checkout could not be switched back to ${branch}: ${back.message} Nothing was pushed.`);
            };
            let good = published;
            let walked = false;
            for (const c of unpublished) {
                const sha = c.sha.slice(0, 12);
                // A commit that claims no story is a follow-up (checkStoryCommits); it gets the suite run, and no story to rebuild.
                const story = claimedStories(c.message, facts.issuesRepo).find((n) => facts.stories.includes(n)) ?? null;
                let condition: string | null = null;
                let environment = false;
                const others = story === null ? [] : otherClosingReferences(c.message, story, facts.issuesRepo);
                if (others.length > 0) condition = `commit ${sha} also closes ${others.join(", ")}; a story's commit closes only its story.`;
                if (condition === null) {
                    walked = true;
                    const at = deps.detach(cwd, c.sha);
                    if (!at.ok) condition = `the checkout could not be moved to commit ${sha} to run the test command: ${at.message}`;
                    else {
                        const where = `commit ${sha}`;
                        const t = attemptSuite(() => deps.runTests(cwd, testCommand), () => deps.restore(cwd, c.sha), say, where);
                        if (t.kind === "error") condition = `the test command \`${testCommand}\` could not be run at commit ${sha}: ${t.message}`;
                        else if (t.kind === "environment") {
                            environment = true;
                            condition = `the test command \`${testCommand}\` could not be judged at commit ${sha}. ${t.message}`;
                        } else if (t.kind === "restore") condition = `${t.message} (at commit ${sha}).`;
                        else if (t.kind === "fail") {
                            const exit = t.value.exitStatus;
                            condition = `the test command \`${testCommand}\` ${exit === null ? "did not finish" : `exited ${exit}`} at commit ${sha}. It failed in all ${SUITE_ATTEMPTS} attempts. ${endingText(t.ending)}`;
                        } else {
                            const own = story === null || t.earlier.length === 0 ? null : flakyStoryFailure(t.earlier, deps.changedFiles(cwd, good, c.sha));
                            if (own !== null) condition = `the test command \`${testCommand}\` failed at commit ${sha} and passed on a retry; ${own}`;
                            else excuse(where, c.sha, t.earlier);
                            // The next story session must start on a clean tree, as the story check requires.
                            const left = deps.changes(cwd);
                            if (left === null) condition = `the working tree could not be read after the test command ran at commit ${sha}.`;
                            else if (left.length > 0) condition = `the test command \`${testCommand}\` left changes in the checkout at commit ${sha} (${left.join(", ")}).`;
                        }
                    }
                }
                if (condition !== null) {
                    if (walked) backToBranch(condition);
                    if (environment) return fail("preflight", `${condition} Nothing was pushed, and ${branch} was left as it was: a re-run checks the commit again.`);
                    if (story === null) {
                        return fail(
                            "preflight",
                            `follow-up commit ${sha}, which claims no story and which the remote does not hold, fails the story check: ${condition} Nothing was pushed, and ${branch} was left as it was. Fix or remove that commit by hand before a re-run.`,
                        );
                    }
                    const ref = rejectedRef(epic, story);
                    const r = deps.rejectWork(cwd, branch, good, ref, `nexus implement: unpublished work from story #${story} on, rejected by the resume check`);
                    const where = !r.ok
                        ? ` ${branch} could not be moved back to the last published commit ${good}: ${r.message} Move it back by hand before a re-run.`
                        : ` ${branch} was moved back to the last published commit ${good}, and the work from story #${story} on is kept at ${ref}. A re-run builds story #${story} again.`;
                    return fail("preflight", `story #${story}'s commit, which the remote does not hold, fails the story check: ${condition} Nothing was pushed.${where}`);
                }
                good = c.sha;
            }
            if (walked) backToBranch("The unpublished commits passed the story check.");
        }

        const runStage = async (stage: string, prompt: string, model: string | null = null, args: string[] = input.harnessArgs, setting: ModelSetting | null = null): Promise<SessionEnd> => {
            say(`>>> ${stage}`);
            const goal = harness === "claude" ? splitGoal(prompt) : null;
            if (goal !== null) {
                // Beside the resolved epic, whose folder the preflight has already shown git ignores.
                const name = `implement-${stage.replace(/[^a-z0-9]+/gi, "-").replace(/-$/, "")}.md`;
                const file = path.relative(cwd, path.join(path.dirname(path.resolve(cwd, facts.epicPath)), name));
                const wrote = deps.writeFile(cwd, file, `${goal.instructions}\n`);
                if (!wrote.ok) fail(stage, `the session's instructions could not be written to ${file}: ${wrote.message}`);
                prompt = `${goal.condition}\n\nRead \`${file}\` before anything else. It holds this session's instructions; follow all of them.`;
            }
            const end = await deps.session(stageSpec(harness, prompt + UNATTENDED_CLAUSE, mode, args, cwd, model), (l) => io.stdout(l));
            if (!end.started) fail(stage, `the ${harness} harness could not start: ${end.error ?? "unknown error"}${model === null ? "" : modelNote(model, setting)}`);
            return end;
        };
        // The model and the layer of the setting the session ran on, never a guess from a matching value.
        const modelNote = (model: string, setting: ModelSetting | null): string => (setting === null || setting.value !== model ? ` (model ${model})` : ` (model ${model}, from ${setting.layer})`);

        // 1b. Planning session (D3, D11): retroactive runs only, never enforced.
        const planSections: string[] = [];
        let planRan: string | null = null;
        if (retroactive) {
            const planOn = planningModel ?? implementingModel;
            const planNote =
                planningModel !== null
                    ? `The plan was written on the planning model ${planningModel.value} (from ${planningModel.layer}).`
                    : `No planning model is set for ${harness}, so planning ran on ${implementingModel !== null ? `the implementing model ${implementingModel.value} (from ${implementingModel.layer})` : "the harness default model"}.`;
            if (planningModel === null) say(`implement: ${planNote}`);
            say(">>> planning");
            const before = deps.checkoutState(cwd);
            const end = await deps.session(stageSpec(harness, planningPrompt(epic, resolvedRef()) + UNATTENDED_CLAUSE, mode, withoutModel(harness, input.harnessArgs), cwd, planOn?.value ?? null), (l) => io.stdout(l));
            if (end.started) planRan = planOn?.value ?? "the harness default model";
            if (deps.checkoutState(cwd) !== before) fail("planning", "the planning session changed the checkout (a file, a commit or the branch); planning must only read.");
            const plan = (end.finalMessage ?? "").trim();
            let noPlan: string | null = null;
            if (!end.started) noPlan = `the planning session could not start: ${end.error ?? "unknown error"}.`;
            else if (end.exitCode !== 0 || end.error !== null) noPlan = `the planning session failed: ${end.error ?? `exit ${end.exitCode}`}.`;
            else if (plan === "") noPlan = "the planning session ended with no plan.";
            if (noPlan === null) {
                const wrote = deps.writeFile(cwd, planFilePath(epic), `${plan}\n`);
                if (!wrote.ok) noPlan = `the plan could not be written to ${planFilePath(epic)}: ${wrote.message}`;
            }
            if (noPlan === null) {
                planSections.push(`**Plan** (agent-written, quoted; guidance only). ${planNote}`, quoteForBody(plan));
            } else {
                say(`implement: no plan; building anyway: ${noPlan}`);
                planSections.push(`**No plan was produced:** ${noPlan} ${planNote}`);
            }
        }
        const hasPlan = planSections.length > 0 && !planSections[0].startsWith("**No plan");
        const extra: string[] = retroactive ? [RETROACTIVE_NOTICE, ...planSections] : [];
        // G23: answer lines and test-run results on the pull request, one row each, so a new or edited one is caught.
        const readAnswerRows = (prNum: number, stage: string): Set<string> => {
            const r = deps.answers(cwd, prNum, prRepo);
            if (!r.ok) return fail(stage, `the answer lines on PR #${prNum} could not be read: ${r.message}`);
            return answerRows(r.value);
        };
        const readResultRows = (prNum: number, stage: string): Set<string> => {
            const r = deps.testRunResults(cwd, prNum);
            if (!r.ok) return fail(stage, `the test-run results on PR #${prNum} could not be read: ${r.message}`);
            return new Set(r.value);
        };
        const changedDuring = (prNum: number, stage: string, answersBefore: Set<string>, resultsBefore: Set<string>): string | null => {
            const posted = [...readAnswerRows(prNum, stage)].filter((row) => !answersBefore.has(row)).map((row) => row.split("\t")[0]);
            if (posted.length > 0) return `an answer line was posted or edited during the stage, which only a person may do: ${[...new Set(posted)].join(", ")}`;
            // 1087:G13: during an implement run only the command posts a test-run result.
            const appeared = [...readResultRows(prNum, stage)].filter((row) => !resultsBefore.has(row));
            if (appeared.length > 0) return `a test-run result was posted or edited during the stage, which only the command may do: ${appeared.join(", ")}`;
            return null;
        };
        const duringStage = (prNum: number, stage: string, answersBefore: Set<string>, resultsBefore: Set<string>): void => {
            const why = changedDuring(prNum, stage, answersBefore, resultsBefore);
            if (why !== null) fail(stage, why);
        };
        /**
         * The story check (epic #1099, D4, G10): the story is done only with exactly one new commit since
         * the last checked one, claiming this story alone, passing the story commit check, with nothing
         * left uncommitted, and with the declared test command exiting 0 at that commit. The suite runs
         * locally and posts nothing, so the ready rule and the run before analyze are unchanged.
         */
        // `keep` marks a failure that says nothing against the story's commit, so it stays on the local branch.
        const checkStory = (story: number, since: string): { ok: true; tip: string; all: Commit[] } | { ok: false; condition: string; keep?: boolean } => {
            const no = (condition: string): { ok: false; condition: string } => ({ ok: false, condition });
            const on = deps.currentBranch(cwd);
            if (on !== branch) return no(`the session left the checkout on ${on ?? "an unreadable branch"}, not ${branch}; the command pushes only that branch.`);
            const tip = deps.localTip(cwd, branch);
            if (tip === null || !deps.isAncestor(cwd, since, tip)) return no(`${branch} moved to ${tip ?? "nothing"}, which does not descend from the last checked commit ${since}; a checked commit was rewritten.`);
            const fresh = deps.commits(cwd, since, tip);
            const all = deps.commits(cwd, baseSha, tip);
            if (fresh === null || all === null) return no(`the commits on ${branch} could not be read.`);
            if (fresh.length === 0) return no(`no new commit claims #${story}: the session made no commit.`);
            if (fresh.length > 1) return no(`the session made ${fresh.length} new commits (${fresh.map((c) => c.sha.slice(0, 12)).join(", ")}); a story needs exactly one.`);
            const sha = fresh[0].sha.slice(0, 12);
            if (fresh[0].merge === true) return no(`commit ${sha} is a merge commit; a run branch holds only commits made on top of the base branch.`);
            const bad = checkStoryCommits(all, facts.stories, facts.blockedBy, facts.issuesRepo, "prefix");
            if (bad !== null) return no(bad);
            const claims = [...new Set(claimedStories(fresh[0].message, facts.issuesRepo))];
            if (claims.length !== 1 || claims[0] !== story) {
                return no(claims.length === 0 ? `commit ${sha} has no 'Closes #${story}' line.` : `commit ${sha} claims ${claims.map((n) => `#${n}`).join(", ")}, not #${story}.`);
            }
            const others = otherClosingReferences(fresh[0].message, story, facts.issuesRepo);
            if (others.length > 0) return no(`commit ${sha} also closes ${others.join(", ")}; a story's commit closes only its story.`);
            const left = deps.changes(cwd);
            if (left === null) return no("the working tree could not be read for uncommitted changes.");
            if (left.length > 0) return no(`the session left uncommitted changes (${left.join(", ")}); the story's one commit must hold all of its work.`);
            const where = `commit ${sha}`;
            const t = attemptSuite(() => deps.runTests(cwd, testCommand), () => deps.restore(cwd, tip), say, where);
            if (t.kind === "error") return no(`the test command \`${testCommand}\` could not be run at commit ${sha}: ${t.message}`);
            if (t.kind === "environment") return { ok: false, condition: `the test command \`${testCommand}\` could not be judged at commit ${sha}. ${t.message}`, keep: true };
            if (t.kind === "restore") return no(`${t.message} (at commit ${sha}).`);
            if (t.kind === "fail") {
                const exit = t.value.exitStatus;
                const condition = `the test command \`${testCommand}\` ${exit === null ? "did not finish" : `exited ${exit}`} at commit ${sha}. It failed in all ${SUITE_ATTEMPTS} attempts. ${endingText(t.ending)}`;
                // Epic #1151, D5; epic #1257, D5: the commit is kept only when every attempt names its failing tests and
                // every failing test of every attempt is filed under a file the commit did not change.
                const everyNamed = t.attempts.every((a) => a.named);
                const changed = !everyNamed ? null : deps.changedFiles(cwd, since, tip);
                const failing = distinctTests(t.attempts.map((a) => a.failing));
                const untouched = changed === null ? null : untouchedFailure(failing, changed);
                if (untouched === null) return no(condition);
                return { ok: false, condition: `${condition} Every failing test belongs to a file story #${story}'s commit does not change: ${failingTestList(untouched)}.`, keep: true };
            }
            if (t.earlier.length > 0) {
                const own = flakyStoryFailure(t.earlier, deps.changedFiles(cwd, since, tip));
                if (own !== null) return no(`the test command \`${testCommand}\` failed at commit ${sha} and passed on a retry; ${own}`);
            }
            excuse(where, tip, t.earlier);
            return { ok: true, tip, all };
        };
        const onBranch = (stage: string): void => {
            if (deps.currentBranch(cwd) !== branch) fail(stage, `the stage left the checkout off ${branch}; the command pushes only that branch.`);
        };

        // 2. Story loop (epic #1099, D3): one fresh session per story with no commit, in blocked-by order.
        const retro: RetroGuidance | null = retroactive ? { plan: hasPlan ? planFilePath(epic) : null, choices: choicesFilePath(epic) } : null;
        const remaining = blockedByOrder(
            facts.stories.filter((s) => !committed.has(s)),
            facts.blockedBy,
        );
        if (remaining.length > 0) {
            const repoNow = deps.prRepo(cwd);
            if (repoNow === null) return fail("pull-request", "the pull request's repository could not be read.");
            prRepo = repoNow;
            // D7 (#991): without the open pull request read at the start, every answer already on it would later look newly posted.
            const openAtStart = deps.openPr(cwd, branch);
            if (!openAtStart.ok) return fail("pull-request", `the open pull request for ${branch} could not be read: ${openAtStart.message}`);
            if (openAtStart.value !== null) pr = openAtStart.value;
            const live = new Set(facts.stories);
            let lastChecked = startTip ?? baseSha;
            // G13: the remote tip the command last saw or pushed, so a session that pushed by itself is caught.
            let remoteKnown: string | null = remoteTip;
            let builtSoFar = new Set(committed);
            const progressText = (): string => {
                const builtList = facts.stories.filter((s) => builtSoFar.has(s));
                const pendingList = facts.stories.filter((s) => !builtSoFar.has(s));
                const refs = (ns: number[]): string => (ns.length === 0 ? "none" : ns.map((n) => issueRef(n, facts.issuesRepo, prRepo)).join(", "));
                return `Stories built: ${refs(builtList)}; pending: ${refs(pendingList)}.`;
            };
            // G12: a checked commit reaches the pull request, opened as a draft at the first one, before the next story starts.
            const publish = (sha: string): void => {
                const p = deps.push(cwd, branch, sha);
                if (!p.ok) fail("push", p.message);
                remoteKnown = sha;
                progress = progressText();
                if (pr === null) {
                    const found = deps.openPr(cwd, branch);
                    if (!found.ok) return fail("pull-request", found.message);
                    if (found.value === null) {
                        const opened = deps.createPr(cwd, { base, branch, title: `epic #${epic}: ${facts.title}`, body: prBody(epic, facts.stories, facts.issuesRepo, prRepo, progress, extra, flaky) });
                        if (!opened.ok) return fail("pull-request", opened.message);
                        pr = opened.value;
                        say(`implement: draft PR #${pr}`);
                        return;
                    }
                    pr = found.value;
                }
                if (!setStatus(progress)) fail("pull-request", `the status section of PR #${pr} could not be rewritten.`);
            };
            // D4 (epic #1099): the commits the resume check just passed are published before any story session starts.
            if (unpublishedAtStart && startTip !== null) publish(startTip);
            // G16, G22 (#991): the stories an earlier run built are named from the start, and the open PR's status is rewritten with them.
            else if (builtSoFar.size > 0) {
                progress = progressText();
                if (pr !== null && !setStatus(progress)) fail("pull-request", `the status section of PR #${pr} could not be rewritten.`);
            }
            for (let i = 0; i < remaining.length; i++) {
                const story = remaining[i];
                const stage = `story #${story}`;
                // Only blockers already on the branch; a dependency cycle never makes the prompt call an unbuilt story committed.
                const waitsOn = (facts.blockedBy.get(story) ?? []).filter((b) => live.has(b) && builtSoFar.has(b)).sort((a, b) => a - b);
                // G23: an answer line or a test-run result that appears during the session stops the run.
                const answersBefore = pr === null ? null : readAnswerRows(pr, stage);
                const resultsBefore = pr === null ? null : readResultRows(pr, stage);
                const end = await runStage(
                    stage,
                    storyPrompt(epic, { story, waitsOn, last: i === remaining.length - 1 }, input.turns, testCommand, resolvedRef(), page === null ? null : { copy: pageCopyPath(epic), url: page.url }, retro, retro === null ? markedGuarantees() : []),
                    codeModel,
                    input.harnessArgs,
                    implementingModel,
                );
                // D7, G13: any stop before this story passes its check leaves the remote run branch at the last checked commit.
                const rejectAt = lastChecked;
                const reject = (stopStage: string, condition: string): never => {
                    const ref = rejectedRef(epic, story);
                    const r = deps.rejectWork(cwd, branch, rejectAt, ref, `nexus implement: work the session for story #${story} left, rejected by the story check`);
                    const where = !r.ok
                        ? ` ${branch} could not be moved back to the last checked commit ${rejectAt}: ${r.message} Move it back by hand before a re-run.`
                        : r.value.kept
                          ? ` ${branch} was moved back to the last checked commit ${rejectAt}, and the rejected work is kept at ${ref}.`
                          : "";
                    return fail(stopStage, `${condition} Nothing of story #${story} was pushed.${where}`);
                };
                // G13: only the command pushes. A session that pushed published unchecked work the command cannot
                // take back, so this is read first, before any other outcome of the session can stop the run.
                const seen = deps.fetch(cwd, branch, base);
                if (!seen.ok) reject(stage, `the remote copy of ${branch} could not be read after the session: ${seen.message}`);
                if (seen.ok && seen.value !== remoteKnown) {
                    reject(stage, `the session pushed ${branch} itself: the remote copy is at ${seen.value ?? "nothing"}, not ${remoteKnown ?? "absent"} as the command left it, so it holds unchecked work. Reset the remote branch to ${remoteKnown ?? "nothing"} by hand before a re-run.`);
                }
                if (pr !== null && answersBefore !== null && resultsBefore !== null) {
                    const why = changedDuring(pr, stage, answersBefore, resultsBefore);
                    if (why !== null) reject(stage, why);
                }
                // G6: a blocked outcome stops the run before the next story and says what blocked it.
                const blocked = prefixedLine(end.finalMessage, BLOCKED_PREFIX);
                if (blocked !== null) reject(stage, `the session ended blocked: ${blocked}`);
                if (end.exitCode !== 0 || end.error !== null) reject(stage, `the session failed: ${end.error ?? `exit ${end.exitCode}`}${codeModel === null ? "" : modelNote(codeModel, implementingModel)}.`);
                // D4, G10: the command, not the agent, decides whether the story is done.
                const checked = checkStory(story, lastChecked);
                // G15, G22: a re-check stop keeps the commit on the local branch, unpushed; a re-run checks it again first.
                if (!checked.ok && checked.keep === true) {
                    fail(
                        "story-commit-check",
                        `${checked.condition} The commit is kept on the local ${branch}, unpushed, for a re-check: re-run nexus implement, which runs the test command at it again before any session starts.`,
                    );
                }
                if (!checked.ok) reject("story-commit-check", checked.condition);
                const tip = checked.ok ? checked.tip : lastChecked;
                lastChecked = tip;
                builtSoFar = committedStories(checked.ok ? checked.all : [], facts.stories, facts.issuesRepo);
                // G12: the checked commit reaches the pull request before the next story starts.
                publish(lastChecked);
            }
        }
        // D5: every commit on the branch when the run started is still there, unchanged.
        if (startTip !== null) {
            const head = deps.headSha(cwd);
            if (head === null || !deps.isAncestor(cwd, startTip, head)) fail("story-commit-check", `${branch} no longer descends from its start tip ${startTip}; a commit already on the branch was rewritten.`);
        }

        // 3. Story commit check, push and draft pull request (D3, D4).
        const commits = deps.commits(cwd, baseSha);
        if (commits === null) fail("story-commit-check", `the commits on ${branch} could not be read.`);
        const bad = checkStoryCommits(commits ?? [], facts.stories, facts.blockedBy, facts.issuesRepo);
        if (bad !== null) fail("story-commit-check", bad);
        const pushed = deps.push(cwd, branch);
        if (!pushed.ok) fail("push", pushed.message);
        // Epic #1151, D6: the commit the next test run must find as the pull request head.
        let pushedHead = deps.headSha(cwd);
        const repo = deps.prRepo(cwd);
        if (repo === null) return fail("pull-request", "the pull request's repository could not be read.");
        prRepo = repo;
        // D3: Nexus runs the suite before every analyze round, including in a run that built nothing.
        const testNote = `test command \`${testCommand}\`, run by Nexus before every analyze round`;
        const existing = deps.openPr(cwd, branch);
        if (!existing.ok) fail("pull-request", existing.message);
        // Epic #1257, D7: the rewritten body keeps the flaky line the pull request already shows.
        if (existing.ok && existing.value !== null) flaky.splice(0, flaky.length, ...mergeFlaky(flakyEntries(deps.prBody(cwd, existing.value) ?? ""), flaky));
        const body = prBody(epic, facts.stories, facts.issuesRepo, prRepo, `implemented; analyze runs next (${testNote}).`, extra, flaky);
        if (existing.ok && existing.value !== null) {
            pr = existing.value;
            if (!deps.editPrBody(cwd, pr, body)) fail("pull-request", `the body of PR #${pr} could not be rewritten to claim every story.`);
        } else {
            const opened = deps.createPr(cwd, { base, branch, title: `epic #${epic}: ${facts.title}`, body });
            if (!opened.ok) return fail("pull-request", opened.message);
            pr = opened.value;
        }
        const prNum: number = pr;
        say(`implement: draft PR #${prNum}`);

        // An answer line or a test-run result that appears or changes during an agent stage stops the run (G14, 1087:G13).
        const guarded = async (stage: string, prompt: string, model: string | null = null, args: string[] = input.harnessArgs, setting: ModelSetting | null = null): Promise<SessionEnd> => {
            const answersBefore = readAnswerRows(prNum, stage);
            const resultsBefore = readResultRows(prNum, stage);
            const end = await runStage(stage, prompt, model, args, setting);
            duringStage(prNum, stage, answersBefore, resultsBefore);
            return end;
        };

        /** Poll the head GitHub reports until it is `sha`, or stop once the head-wait timeout ends (epic #1151, D6). */
        const waitForHead = async (sha: string | null): Promise<void> => {
            if (sha === null) return fail("head-wait", "the commit just pushed could not be read from the checkout.");
            const started = deps.now();
            let reported = "no head yet";
            for (;;) {
                const h = deps.prHead(cwd, prNum);
                if (h.ok && h.value === sha) return;
                reported = h.ok ? h.value : `no readable head (${h.message})`;
                if (deps.now() - started >= HEAD_WAIT_MS) {
                    return fail(
                        "head-wait",
                        `GitHub did not report the pushed commit ${sha} as the head of PR #${prNum} within ${HEAD_WAIT_MS / 1000} seconds; it last reported ${reported}. The test run did not start.`,
                    );
                }
                await deps.sleep(HEAD_POLL_MS);
            }
        };

        // D8: an item that already has a trusted answer on the pull request, whoever wrote it, gets no inferred answer.
        const prior = deps.answers(cwd, prNum, prRepo);
        if (!prior.ok) return fail("answers", `the answer lines on PR #${prNum} could not be read: ${prior.message}`);
        const posted = new Set<string>(prior.value.filter((a) => a.trusted).map((a) => a.id));
        let asBuiltDone = false;
        let round = 0;
        let lastIds: string | null = null;
        // Epic #1151, D1: analyze judges only what changed once a trusted verdict with judgments is on the
        // pull request, a re-run's earlier one included; with none, the round is a full run. The scoped mode
        // itself judges in full when the record was revised or the story set changed (G3).
        const onPr = deps.readVerdict(cwd, prNum, prRepo, facts.issuesRepo);
        if (!onPr.ok) return fail("analyze", `the verdict already on PR #${prNum} could not be read: ${onPr.message}`);
        let scoped = onPr.found && onPr.judgments !== null;
        // G7: the head the newest passing test-run result was posted for.
        let passedHead: string | null = null;
        for (;;) {
            // 3b. As-built record (epic #1041, D4–D8, D12): once, after the story commits and before the first review round.
            if (round === 0 && retroactive && !asBuiltDone) {
                asBuiltDone = true;
                const early = deps.resolveEpic(cwd, epic, false);
                if (!early.ok) fail("as-built", `epic #${epic} could not be resolved: ${early.message}`);
                if (early.ok && early.value.record !== null) fail("as-built", `decision record #${early.value.record.number} appeared during the run; the run files no second record. Continue by hand with /nxs.analyze --pr ${prNum}.`);
                const onModel = planRan !== null ? (planRan === "the harness default model" ? null : planRan) : (implementingModel?.value ?? null);
                if (planRan === null) {
                    const fallback = `Planning could not start, so the as-built record was written on ${implementingModel !== null ? `the implementing model ${implementingModel.value}` : "the harness default model"}.`;
                    say(`implement: ${fallback}`);
                    const current = deps.prBody(cwd, prNum);
                    if (current !== null) deps.editPrBody(cwd, prNum, beforeStatus(current, fallback));
                }
                const hand = `Finish by hand: /nxs.decision-record ${epic}, then /nxs.analyze --pr ${prNum}.`;
                // G32: a model in the pass-through arguments never reaches the as-built session.
                const ab = await guarded("as-built", asBuiltPrompt(epic, prNum, hasPlan, resolvedRef()), onModel, withoutModel(harness, input.harnessArgs));
                // The file the later sessions read must state the as-built record their prompts name.
                const after = deps.resolveEpic(cwd, epic, true);
                if (!after.ok) return fail("as-built", `epic #${epic} could not be resolved after the as-built stage: ${after.message} ${hand}`);
                const rec = after.value.record;
                if (rec === null) return fail("as-built", `the as-built stage left epic #${epic} with no decision record${ab.error !== null ? ` (${ab.error})` : ""}. ${hand}`);
                const st = deps.recordState(cwd, rec.number, facts.issuesRepo);
                if (!st.ok) return fail("as-built", `decision record #${rec.number} could not be read: ${st.message} ${hand}`);
                if (st.value.state.toUpperCase() !== "CLOSED" || (st.value.stateReason ?? "").toUpperCase() !== "COMPLETED") {
                    fail("as-built", `decision record #${rec.number} is ${st.value.state.toLowerCase()}${st.value.stateReason ? ` (${st.value.stateReason.toLowerCase()})` : ""}, not closed as completed. Review it and close it as completed to approve it, or ${hand.charAt(0).toLowerCase()}${hand.slice(1)}`);
                }
                recordNumber = rec.number;
                if (!opensWithAsBuilt(st.value.body)) fail("as-built", `decision record #${rec.number} does not open with the as-built statement, so it would read as approved by the lead. Finish by hand: /nxs.decision-record ${epic} --revise, then /nxs.analyze --pr ${prNum}.`);
                const msg = ab.finalMessage ?? "";
                const at = msg.lastIndexOf(AS_BUILT_NOTES_PREFIX);
                const notes = at === -1 ? "" : msg.slice(at + AS_BUILT_NOTES_PREFIX.length).trim();
                const section = [
                    `**As-built decision record:** ${issueRef(rec.number, facts.issuesRepo, prRepo)}, written after the build and approved by this run, not by the lead.`,
                    ...(notes === "" ? ["The stage listed no lines the model added and no checker observations."] : ["What the model added and the draft checker's observations (agent-written, quoted):", quoteForBody(notes)]),
                ].join("\n\n");
                const current = deps.prBody(cwd, prNum);
                if (current === null || !deps.editPrBody(cwd, prNum, beforeStatus(current, section))) fail("as-built", `the body of PR #${prNum} could not name the as-built record #${rec.number}.`);
                say(`implement: as-built decision record #${rec.number} filed and approved by the run.`);
            }

            // 3c. Head wait (epic #1151, D6, G17, G18): GitHub reports the pushed commit as the head before the test run.
            await waitForHead(pushedHead);
            // 3d. Test run (epic #1087, D3, D10): Nexus runs the fixed command at the head before every analyze round.
            // Epic #1257, D1, D3: a failing suite is run again at the same head; only the last attempt's result is posted.
            const testedHead = deps.headSha(cwd);
            if (testedHead === null) return fail("test-run", `the head of the checkout could not be read, so the test command was not run for PR #${prNum}.`);
            const ts = attemptSuite(
                () => {
                    const a = deps.testRun(cwd, prNum, testCommand);
                    return a.ok ? { ok: true, value: { ...a.value, report: a.value.cases } } : a;
                },
                () => deps.restore(cwd, testedHead),
                say,
                `head ${testedHead}`,
            );
            if (ts.kind === "error") return fail("test-run", `the test command could not be run for PR #${prNum}: ${ts.message}`);
            if (ts.kind === "environment") return fail("test-run", `the test command \`${testCommand}\` could not be judged at head ${testedHead}. ${ts.message} No result was posted on PR #${prNum}.`);
            if (ts.kind === "restore") return fail("test-run", `${ts.message} (at head ${testedHead}). No result was posted on PR #${prNum}.`);
            if (!deps.postResult(cwd, prNum, ts.value.body)) return fail("test-run", `the result of the test command could not be posted on PR #${prNum}.`);
            if (ts.kind === "fail") {
                return fail(
                    "test-run",
                    `the test command \`${testCommand}\` failed at head ${ts.value.head} (${ts.value.exitStatus === null ? "it did not finish" : `exit ${ts.value.exitStatus}`}) in all ${SUITE_ATTEMPTS} attempts. ${endingText(ts.ending)} ` +
                        `The last attempt's failing result is on PR #${prNum}, which stays a draft.`,
                );
            }
            excuse(`head ${ts.value.head}, before ${round === 0 ? "the first analyze round" : `analyze round ${round}`}`, ts.value.head, ts.earlier);
            passedHead = ts.value.head;

            // 4. Analyze, published on the pull request every time (D5).
            const stage = round === 0 ? "analyze" : `analyze (round ${round})`;
            // G2: the analyze session is told the resolved epic and its record too, and keeps its stage's live read.
            const end = await guarded(stage, `/nxs.analyze --pr ${prNum}${scoped ? " --resolve" : ""}\n\n${resolvedEpicFacts(epic, resolvedRef())}`);
            const head = deps.headSha(cwd);
            const v = deps.readVerdict(cwd, prNum, prRepo, facts.issuesRepo);
            if (!v.ok) return fail(stage, `the verdict on PR #${prNum} could not be read: ${v.message}`);
            if (!v.found || v.head !== head) {
                return fail(stage, `analyze published no verdict for ${head ?? "the head"}${end.error !== null ? ` (${end.error})` : ""}.`);
            }
            // G1: every later round, after a fix round or after posted answers, carries this verdict forward.
            scoped = v.judgments !== null;

            // 5. Answers the command can infer (D9).
            const answers = inferredAnswers(v.judgments, (p) => deps.fileAt(cwd, baseSha, p), posted);
            if (answers.length > 0) {
                if (!deps.postComment(cwd, prNum, answers.map((a) => a.line).join("\n"))) fail("answers", `the inferred answers could not be posted on PR #${prNum}.`);
                for (const a of answers) posted.add(a.id);
                say(`implement: posted inferred answers for ${answers.map((a) => a.id).join(", ")}`);
                continue;
            }

            // 8. Loop end.
            const open = openBlocking(v.judgments);
            if (open.length === 0) {
                // 9. Finish (D10; epic #1151, D2): only a verdict for the current head with no open Critical or High item.
                if (v.head !== v.prHead) fail("finish", `the newest verdict is for ${v.head}, but PR #${prNum}'s head is ${v.prHead}.`);
                if (passedHead !== v.head) fail("finish", `no passing test-run result exists for the newest verdict's head ${v.head}.`);
                const medium = openMedium(v.judgments);
                const forLead = medium.length === 0 ? "" : ` Medium items left for the lead: ${medium.map((i) => i.id).join(", ")}.`;
                if (!setStatus(`finished. The newest verdict, for ${v.head}, has no open Critical or High item (${testNote}).${forLead}`)) {
                    io.stderr(`implement could not update the status section of PR #${prNum}.`);
                }
                if (!deps.markReady(cwd, prNum)) fail("finish", `PR #${prNum} could not be marked ready for review.`);
                io.stdout(`implement: PR #${prNum} is ready for review.`);
                return 0;
            }
            // 6. Work list (D6), and the escalations the verdict already labels (D7).
            const work = workList(v.judgments);
            const ids = open.map((i) => `${i.id} (${i.severity})`).join(", ");
            const superseding = supersedingDepartures(work);
            if (superseding.length > 0) {
                fail(
                    "fix",
                    `escalation, for the lead to revise the record: ${superseding.map((d) => `${d.id} supersedes ${d.supersedes?.decision ?? "a record decision"} (${d.supersedes?.instead ?? d.summary})`).join("; ")}.`,
                );
            }
            // D8 (epic #1151, D2): progress is the set of open Critical and High item IDs, never a count.
            const idSet = work
                .map((i) => i.id)
                .sort()
                .join(",");
            if (idSet === lastIds) fail("fix", `round ${round} left the same items open: ${ids}.`);
            if (round >= input.rounds) fail("fix", `the round cap of ${input.rounds} was reached with items still open: ${ids}.`);
            lastIds = idSet;
            round++;

            // 7. Fix round: it sorts every item before it edits anything (D7).
            const fixStage = `fix (round ${round})`;
            const headBefore = deps.headSha(cwd);
            const fix = await guarded(fixStage, fixPrompt(epic, round, input.rounds, work, testCommand, input.fixTurns, resolvedRef(), markedGuarantees()), fixModel, input.harnessArgs, fixOn);
            // Epic #1151, D4: the round's fixable items are fixed and committed even when another item escalates.
            const escalations = prefixedLines(fix.finalMessage, ESCALATION_PREFIX);
            const escalated = escalations.length === 0 ? "" : `escalation, for the lead to decide or to revise the record: ${escalations.join("; ")}.`;
            const alsoEscalated = escalated === "" ? "" : ` It also named an ${escalated}`;
            // A failed session is never pushed, whatever it committed.
            if (fix.exitCode !== 0 || fix.error !== null) fail(fixStage, `the stage failed: ${fix.error ?? `exit ${fix.exitCode}`}${fixModel === null ? "" : modelNote(fixModel, fixOn)}.${alsoEscalated}`);
            onBranch(fixStage);
            const fixedHead = deps.headSha(cwd);
            const committedFixes = fixedHead !== headBefore;
            // G12: a round with only escalations committed nothing, so nothing is pushed.
            if (escalated !== "" && !committedFixes) fail(fixStage, `${escalated} The round committed nothing, and nothing was pushed.`);
            const again = deps.push(cwd, branch);
            if (!again.ok) fail("push", `${again.message}${alsoEscalated}`);
            pushedHead = fixedHead;
            // G10, G11: the fixes reach the pull request before the run stops on the escalations.
            if (escalated !== "") fail(fixStage, `${escalated} The round's fixes for the other items were committed and pushed (head ${fixedHead ?? "unreadable"}); no verdict has judged them yet.`);
        }
    } catch (e) {
        if (e instanceof RunStop) return stop(e);
        throw e;
    }
}

/**
 * The `owner/repo` a git remote URL names (https, ssh, scp-like or a local path ending in
 * `owner/repo`), or null when it names no owner.
 */
export function remoteRepo(url: string): string | null {
    const parts = url
        .trim()
        .replace(/\/+$/, "")
        .replace(/\.git$/, "")
        .split(/[/:]/)
        .filter((p) => p !== "");
    if (parts.length < 2) return null;
    return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
}

/** The remote the run pushes its branch to; in a fork checkout, the fork. */
const PUSH_REMOTE = "origin";

/** The platform-backed deps, against the real git, gh and harness. */
export function implementEpicDeps(run: Runner, suite: TestRunDeps = testRunDeps(run)): ImplementDeps {
    const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
    const err = (r: { status: number | null; stderr: string }, what: string): Outcome<never> => ({ ok: false, message: r.stderr.trim() || `${what} exited ${r.status}` });
    const prRepoOf = (cwd: string): string | null => {
        const r = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"], { cwd });
        return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
    };
    const repoOfRemote = (cwd: string, remote: string): string | null => {
        const url = git(run, cwd, "remote", "get-url", remote);
        return url === null ? null : remoteRepo(url);
    };
    // A fork checkout pushes to the fork but opens the pull request in the repository gh resolves,
    // so the base is read from the remote that names that repository; origin when none does.
    const baseRemotes = new Map<string, string>();
    const baseRemote = (cwd: string): string => {
        const known = baseRemotes.get(cwd);
        if (known !== undefined) return known;
        const target = prRepoOf(cwd);
        const remotes = (git(run, cwd, "remote") ?? "").split(/\r?\n/).filter((r) => r !== "");
        const ordered = [PUSH_REMOTE, ...remotes.filter((r) => r !== PUSH_REMOTE)];
        const found = target === null ? undefined : ordered.find((r) => remotes.includes(r) && sameRepoIdentity(repoOfRemote(cwd, r), target));
        const remote = found ?? PUSH_REMOTE;
        baseRemotes.set(cwd, remote);
        return remote;
    };
    /** The owner the run branch lives under when it is not the pull request repository's own, else null. */
    const forkOwner = (cwd: string): string | null => {
        const pushRepo = repoOfRemote(cwd, PUSH_REMOTE);
        const target = prRepoOf(cwd);
        if (pushRepo === null || target === null || sameRepoIdentity(pushRepo, target)) return null;
        return pushRepo.split("/")[0];
    };
    const pushOwner = (cwd: string): string | null => repoOfRemote(cwd, PUSH_REMOTE)?.split("/")[0] ?? null;
    return {
        resolveEpic: (cwd, epic, write = false) => {
            const ws = resolveWorkspace(cwd);
            // G1: the same status block `nexus epic-resolve` prints when the workspace cannot be resolved.
            if (!ws.ok) return { ok: false, message: renderWorkspaceStatus(ws) };
            const root = ws.workspace.mode === "workspace" ? ws.workspace.hubRoot : ws.workspace.root;
            // No singleRepo option: it would drop the issues repository, which the run needs for every claim and record read.
            const r = resolveEpic(run, root, epic);
            // G1: the resolver's own diagnostic, exactly as `nexus epic-resolve` prints it.
            if (!r.ok) return { ok: false, message: renderEpicResolveDiagnostic(r.error) };
            const issuesRepo = r.resolved.issuesRepo;
            if (issuesRepo === null) return { ok: false, message: "the epic's issues repository could not be read" };
            const labels = run("gh", ["issue", "view", String(epic), "--repo", issuesRepo, "--json", "labels", "--jq", ".labels[].name"], { cwd: root });
            if (labels.status !== 0) return err(labels, "gh");
            const needsDesignLabel = resolvePublishingKey(root, "needs-design-label");
            let epicPath: string;
            try {
                // The run's own copy, beside its plan and choices log: analyze's live resolve rewrites epic.md,
                // never this file, so story and fix sessions read the epic as the run resolved it (D1).
                const runCopy = runEpicPath(root, epic);
                epicPath = write ? writeMaterializedEpic(root, epic, r.markdown, runCopy) : runCopy;
            } catch (e) {
                return { ok: false, message: `the resolved epic could not be written: ${e instanceof Error ? e.message : String(e)}` };
            }
            return ok({
                epicPath,
                title: r.resolved.title,
                stories: r.resolved.stories.map((s) => s.number),
                blockedBy: r.resolved.blockedBy,
                record: r.record,
                issuesRepo,
                needsDesign: labels.stdout.split(/\r?\n/).some((l) => l.trim() === needsDesignLabel),
                root,
            });
        },
        testCommandSetting: (root) => resolvePublishingKey(root, TEST_COMMAND_KEY),
        testRun: (cwd, pr, command) => {
            const r = runTestRun(suite, { cwd, pr, command, post: false }, { stdout: () => undefined, stderr: (l) => process.stderr.write(`${l}\n`) });
            if (r.environment !== undefined) return { ok: false, message: r.environment.message, environment: { ran: r.environment.ran } };
            if (r.result === null || r.body === undefined) return { ok: false, message: "nexus test-run refused; its reason is printed above" };
            return ok({ head: r.result.head, passed: r.code === 0, exitStatus: r.result.exitStatus, cases: r.cases ?? null, body: r.body });
        },
        postResult: (cwd, pr, body) => suite.postComment(cwd, pr, body),
        restore: (cwd, sha) => {
            const reset = run("git", ["reset", "--hard", "-q", sha], { cwd });
            if (reset.status !== 0) return err(reset, "git reset");
            // New files are removed too; files git ignores (caches, builds) are left alone.
            const clean = run("git", ["clean", "-fdq"], { cwd });
            if (clean.status !== 0) return err(clean, "git clean");
            const at = git(run, cwd, "rev-parse", "HEAD");
            const want = git(run, cwd, "rev-parse", `${sha}^{commit}`);
            if (at === null || at !== want) return { ok: false, message: `the checkout is at ${at ?? "an unreadable commit"}, not ${sha}` };
            const left = run("git", ["status", "--porcelain"], { cwd });
            if (left.status !== 0) return err(left, "git status");
            return left.stdout.trim() === "" ? ok(null) : { ok: false, message: `changes remain after the reset (${left.stdout.trim().split("\n").length} paths)` };
        },
        prHead: (cwd, pr) => {
            const r = run("gh", ["pr", "view", String(pr), "--json", "headRefOid", "--jq", ".headRefOid"], { cwd });
            return r.status === 0 && r.stdout.trim() !== "" ? ok(r.stdout.trim()) : err(r, "gh pr view");
        },
        now: () => Date.now(),
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        testRunResults: (cwd, pr) => {
            const c = prComments(run, cwd, pr);
            return c.ok ? ok(c.value.filter((x) => isTestRunResultBody(x.body)).map((x) => `${x.url}\t${x.updatedAt ?? x.createdAt}\t${isTrustedResult(x) ? "trusted" : "untrusted"}`)) : c;
        },
        defaultBranch: (cwd) => {
            const r = run("gh", ["repo", "view", "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"], { cwd });
            const name = r.stdout.trim();
            return r.status === 0 && name !== "" ? name : null;
        },
        clean: (cwd) => {
            const r = run("git", ["status", "--porcelain"], { cwd });
            return r.status === 0 && r.stdout.trim() === "";
        },
        fetch: (cwd, branch, base) => {
            const from = baseRemote(cwd);
            const b = run("git", ["fetch", from, `+refs/heads/${base}:refs/remotes/${from}/${base}`], { cwd });
            if (b.status !== 0) return err(b, "git fetch");
            const ls = run("git", ["ls-remote", "--exit-code", "--heads", "origin", `refs/heads/${branch}`], { cwd });
            if (ls.status === 2) return ok(null);
            if (ls.status !== 0) return err(ls, "git ls-remote");
            const f = run("git", ["fetch", "origin", `+refs/heads/${branch}:refs/remotes/origin/${branch}`], { cwd });
            if (f.status !== 0) return err(f, "git fetch");
            const tip = git(run, cwd, "rev-parse", `refs/remotes/origin/${branch}`);
            return tip === null ? { ok: false, message: `origin/${branch} could not be read after the fetch` } : ok(tip);
        },
        localTip: (cwd, branch) => {
            const r = run("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { cwd });
            return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
        },
        isAncestor: (cwd, a, b) => run("git", ["merge-base", "--is-ancestor", a, b], { cwd }).status === 0,
        setLocalBranch: (cwd, branch, sha) => {
            const onIt = git(run, cwd, "rev-parse", "--abbrev-ref", "HEAD") === branch;
            const r = onIt ? run("git", ["merge", "--ff-only", sha], { cwd }) : run("git", ["branch", "-f", branch, sha], { cwd });
            return r.status === 0 ? ok(null) : err(r, "git");
        },
        forkPoint: (cwd, branch, base) => git(run, cwd, "merge-base", `refs/heads/${branch}`, `refs/remotes/${baseRemote(cwd)}/${base}`),
        prBase: (cwd, pr) => {
            const r = run("gh", ["pr", "view", String(pr), "--json", "baseRefName", "--jq", ".baseRefName"], { cwd });
            return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
        },
        switchBranch: (cwd, branch) => {
            const r = run("git", ["switch", branch], { cwd });
            return r.status === 0 ? ok(null) : err(r, "git switch");
        },
        detach: (cwd, sha) => {
            const r = run("git", ["switch", "-q", "--detach", sha], { cwd });
            return r.status === 0 ? ok(null) : err(r, "git switch --detach");
        },
        createBranch: (cwd, branch, base) => {
            const r = run("git", ["switch", "-c", branch, `refs/remotes/${baseRemote(cwd)}/${base}`, "--no-track"], { cwd });
            if (r.status !== 0) return err(r, "git switch");
            const sha = git(run, cwd, "rev-parse", "HEAD");
            return sha === null ? { ok: false, message: "HEAD could not be read" } : ok(sha);
        },
        currentBranch: (cwd) => git(run, cwd, "rev-parse", "--abbrev-ref", "HEAD"),
        headSha: (cwd) => git(run, cwd, "rev-parse", "HEAD"),
        commits: (cwd, baseSha, tip) => {
            const r = run("git", ["log", "--reverse", "--format=%H%x1f%P%x1f%B%x1e", `${baseSha}..${tip ?? "HEAD"}`], { cwd });
            if (r.status !== 0) return null;
            return r.stdout
                .split("\x1e")
                .map((rec) => rec.replace(/^\s+/, ""))
                .filter((rec) => rec !== "")
                .map((rec) => {
                    const [sha, parents, message] = rec.split("\x1f");
                    return { sha: sha.trim(), message: message ?? "", merge: (parents ?? "").trim().split(/\s+/).length > 1 };
                });
        },
        runTests: (cwd, command) => {
            const r = runSuiteOnce(suite, cwd, command, (l) => process.stderr.write(`implement: ${l}\n`));
            if (!r.ok) return { ok: false, message: r.message, environment: { ran: r.ran } };
            return ok({ exitStatus: r.exitStatus, report: r.report === null ? null : parseJunitReport(r.report) });
        },
        rejectWork: (cwd, branch, to, ref, message) => {
            const on = git(run, cwd, "rev-parse", "--abbrev-ref", "HEAD") === branch;
            if (on) {
                const status = run("git", ["status", "--porcelain"], { cwd });
                if (status.status !== 0) return err(status, "git status");
                if (status.stdout.trim() !== "") {
                    const add = run("git", ["add", "-A"], { cwd });
                    if (add.status !== 0) return err(add, "git add");
                    const commit = run("git", ["-c", "commit.gpgsign=false", "commit", "--no-verify", "-q", "-m", message], { cwd });
                    if (commit.status !== 0) return err(commit, "git commit");
                }
            }
            const tip = git(run, cwd, "rev-parse", `refs/heads/${branch}`);
            if (tip === null) return { ok: false, message: `${branch} could not be read` };
            if (tip === to) return ok({ kept: false });
            const keep = run("git", ["update-ref", ref, tip], { cwd });
            if (keep.status !== 0) return err(keep, "git update-ref");
            const back = on ? run("git", ["reset", "--hard", "-q", to], { cwd }) : run("git", ["update-ref", `refs/heads/${branch}`, to], { cwd });
            return back.status === 0 ? ok({ kept: true }) : err(back, "git");
        },
        changedFiles: (cwd, from, to) => {
            const r = run("git", ["diff", "--name-only", "--no-renames", from, to], { cwd });
            return r.status === 0 ? r.stdout.split(/\r?\n/).filter((l) => l.trim() !== "") : null;
        },
        changes: (cwd) => {
            const r = run("git", ["status", "--porcelain"], { cwd });
            if (r.status !== 0) return null;
            return r.stdout
                .split("\n")
                .filter((l) => l.trim() !== "")
                .map((l) => l.slice(3));
        },
        push: (cwd, branch, sha) => {
            const r = run("git", ["push", "-u", PUSH_REMOTE, `${sha ?? branch}:refs/heads/${branch}`], { cwd });
            return r.status === 0 ? ok(null) : err(r, "git push");
        },
        prRepo: prRepoOf,
        openPr: (cwd, branch) => {
            const r = run("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "number,headRepositoryOwner"], { cwd });
            if (r.status !== 0) return err(r, "gh");
            let prs: { number?: unknown; headRepositoryOwner?: { login?: unknown } }[];
            try {
                prs = JSON.parse(r.stdout.trim() === "" ? "[]" : r.stdout) as typeof prs;
            } catch {
                return { ok: false, message: `gh pr list printed no pull request list: ${r.stdout.trim()}` };
            }
            // gh matches the branch name in every fork; only a head under the run's own push remote is the run's.
            const owner = pushOwner(cwd)?.toLowerCase() ?? null;
            const mine = prs.find((p) => owner === null || String(p.headRepositoryOwner?.login ?? "").toLowerCase() === owner);
            return ok(mine === undefined || typeof mine.number !== "number" ? null : mine.number);
        },
        createPr: (cwd, p) => {
            const fork = forkOwner(cwd);
            const head = fork === null ? p.branch : `${fork}:${p.branch}`;
            const r = run("gh", ["pr", "create", "--draft", "--base", p.base, "--head", head, "--title", p.title, "--body", p.body], { cwd });
            if (r.status !== 0) return err(r, "gh pr create");
            const m = /\/pull\/(\d+)/.exec(r.stdout);
            return m === null ? { ok: false, message: `gh pr create printed no pull request link: ${r.stdout.trim()}` } : ok(Number(m[1]));
        },
        prBody: (cwd, pr) => {
            const r = run("gh", ["pr", "view", String(pr), "--json", "body", "--jq", ".body"], { cwd });
            return r.status === 0 ? r.stdout : null;
        },
        editPrBody: (cwd, pr, body) => run("gh", ["pr", "edit", String(pr), "--body", body], { cwd }).status === 0,
        markReady: (cwd, pr) => run("gh", ["pr", "ready", String(pr)], { cwd }).status === 0,
        readVerdict: (cwd, pr, repo, issuesRepo) => {
            const v = readPrVerdict(run, cwd, pr, repo, issuesRepo);
            if (!v.ok) return { ok: false, message: `${v.error.problem}: ${v.error.message}` };
            if (!v.verdict.found || v.verdict.receipt === null) return { ok: true, found: false, prHead: v.verdict.prHead };
            const reg = readItemRegistry(run, cwd, pr, repo, issuesRepo);
            if (!reg.ok) return { ok: false, message: `${reg.error.problem}: ${reg.error.message}` };
            return { ok: true, found: true, head: v.verdict.receipt.head, prHead: v.verdict.prHead, judgments: reg.registry };
        },
        answers: (cwd, pr, repo) => {
            const r = readPrWaivers(run, cwd, pr, { ghRepo: repo });
            return r.ok ? ok(r.value.answers) : { ok: false, message: r.error.message };
        },
        postComment: (cwd, pr, body) => run("gh", ["pr", "comment", String(pr), "--body", body], { cwd }).status === 0,
        recordComments: (cwd, record, issuesRepo) => {
            const jq = ".[] | {body, createdAt: .created_at, authorAssociation: .author_association, url: .html_url} | @json";
            const r = onIssuesHost(run, issuesRepo)("gh", ["api", "--paginate", `repos/${issuesRepoPath(issuesRepo)}/issues/${record}/comments?per_page=100`, "--jq", jq], { cwd });
            if (r.status !== 0) return err(r, "gh api");
            try {
                const out: RecordComment[] = [];
                for (const line of r.stdout.split(/\r?\n/)) {
                    if (line.trim() === "") continue;
                    const c = JSON.parse(line) as Record<string, unknown>;
                    out.push({
                        body: typeof c["body"] === "string" ? c["body"] : "",
                        createdAt: typeof c["createdAt"] === "string" ? c["createdAt"] : "",
                        authorAssociation: typeof c["authorAssociation"] === "string" ? c["authorAssociation"] : null,
                        url: typeof c["url"] === "string" ? c["url"] : "",
                    });
                }
                return ok(out);
            } catch (e) {
                return { ok: false, message: `the record's comments were not readable JSON: ${e instanceof Error ? e.message : String(e)}` };
            }
        },
        recordDigest: (cwd, record, issuesRepo) => {
            const r = fetchRecordIn(run, cwd, record, issuesRepo);
            return r.ok ? ok(r.record.digest) : { ok: false, message: `${r.error.problem}: ${r.error.message}` };
        },
        readPage: (cwd, p) => {
            if ("commit" in p) {
                const file = p.path.split("/").map(encodeURIComponent).join("/");
                const read = run("gh", ["api", "-H", "Accept: application/vnd.github.raw", `repos/${p.repo}/contents/${file}?ref=${p.commit}`], { cwd });
                return read.status === 0 ? ok(read.stdout) : err(read, "gh api");
            }
            const r = run("gh", ["issue", "artifact", "view", String(p.issue), String(p.artifact), "--repo", p.repo, "--json", "body", "--jq", ".body"], { cwd });
            return r.status === 0 ? ok(r.stdout) : err(r, "gh issue artifact view");
        },
        ignored: (cwd, file) => run("git", ["check-ignore", "-q", "--no-index", file], { cwd }).status === 0,
        writeFile: (cwd, file, text) => {
            try {
                const target = path.join(cwd, file);
                fs.mkdirSync(path.dirname(target), { recursive: true });
                fs.writeFileSync(target, text);
                return ok(null);
            } catch (e) {
                return { ok: false, message: e instanceof Error ? e.message : String(e) };
            }
        },
        fileAt: (cwd, sha, file) => {
            const r = run("git", ["show", `${sha}:${file}`], { cwd });
            return r.status === 0 ? r.stdout : null;
        },
        autoModeAvailable: () => claudeOffersAuto(run),
        modelSettings: (root, harness) => harnessModels(root, harness),
        recordState: (cwd, record, issuesRepo) => {
            const r = onIssuesHost(run, issuesRepo)("gh", ["issue", "view", String(record), "--repo", issuesRepoPath(issuesRepo), "--json", "state,stateReason,body"], { cwd });
            if (r.status !== 0) return err(r, "gh issue view");
            try {
                const j = JSON.parse(r.stdout) as { state?: string; stateReason?: string | null; body?: string };
                return ok({ state: j.state ?? "", stateReason: j.stateReason ?? null, body: j.body ?? "" });
            } catch (e) {
                return { ok: false, message: `the record was not readable JSON: ${e instanceof Error ? e.message : String(e)}` };
            }
        },
        checkoutState: (cwd) => {
            const status = run("git", ["status", "--porcelain"], { cwd });
            const head = git(run, cwd, "rev-parse", "HEAD");
            const branch = git(run, cwd, "rev-parse", "--abbrev-ref", "HEAD");
            return status.status === 0 ? `${status.stdout}\n${head ?? ""}\n${branch ?? ""}` : null;
        },
        onPath: (command) => onPath(command),
        session: spawnSession,
    };
}
