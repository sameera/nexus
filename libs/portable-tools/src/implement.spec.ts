/**
 * `nexus implement` (epic #928, story #929, decision record #966): one command implements an
 * approved epic unattended. The platform is injected, so each case states what git, the issue graph,
 * the harness and the published verdicts say, and asserts what the command did about it.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type Departure, type Finding, type Judgments } from "@nexus/pr-acceptance/judgments-block";
import { type PrAnswer } from "@nexus/pr-acceptance/waiver";
import { type SessionEnd, type SessionSpec } from "./distill-command.js";
import { CLEAN_VERDICT as READER_CLEAN_VERDICT, HLD_MARKER, commentDigest, commentVerdict, isCleanVerdict, isHldComment as isHldCommentLine, newestHldComment, type RecordComment } from "./implement-hld.js";
import { BLOCKED_PREFIX, ESCALATION_PREFIX, FLAKY_PREFIX, STATUS_OPEN, classifyFailures, endingText, failedAttempt, flakyStoryFailure, statusSection, UNATTENDED_CLAUSE, checkStoryCommits, fixPrompt, rejectedRef, runImplementEpic, storyOfPrompt, storyPrompt, untouchedFailure, type Commit, type EpicFacts, type ImplementDeps, type ImplementInput, type VerdictRead } from "./implement.js";
import { VERB_NAMES } from "./nexus-cli.js";
import { decideAnswerMode } from "@nexus/epic-verdicts/answer-scope";
import { parseJunitReport, type TestCaseOutcome } from "./test-run.js";
import { type HarnessModels } from "@nexus/delivery-config/harness-models";
import { AS_BUILT_OPENING, asBuiltPrompt, asBuiltStatement, claimedStories, planFilePath, planningPrompt, PLANNING_MARK, quoteForBody } from "./implement.js";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");

const finding = (id: string, severity: Finding["severity"], over: Partial<Finding> = {}): Finding => ({
    id,
    kind: "finding",
    found: true,
    severity,
    about: "#1 AC1",
    summary: `${id} is wrong`,
    files: ["src/a.ts"],
    answer: null,
    fix: `fix ${id}`,
    ...over,
});

const departure = (id: string, over: Partial<Departure> = {}): Departure => ({
    id,
    kind: "departure",
    found: true,
    severity: "high",
    departsFrom: "D2",
    summary: `${id} departs`,
    files: ["src/a.ts"],
    stub: null,
    supersedes: null,
    answer: null,
    ...over,
});

const judged = (...items: Array<Departure | Finding>): Judgments => ({
    items: items.filter((i): i is Departure => i.kind === "departure"),
    findings: items.filter((i): i is Finding => i.kind === "finding"),
    deferred: [],
});

const DIGEST = "a".repeat(64);
const EPIC_PATH = ".nexus/tmp/epic-7/epic.md";
const REF = { epicPath: EPIC_PATH, record: 9, issuesRepo: "o/r" };
const STORE_SHA = "c".repeat(40);
const PAGE_KEY = `o/store@${STORE_SHA}:features/epic-7/hld.md`;
const PAGE_URL = `https://github.com/o/store/blob/${STORE_SHA}/features/epic-7/hld.md`;
/** A page posted while /nxs.hld put its pages on the record as issue artifacts (releases 1.29 to 1.63). */
const ARTIFACT_KEY = "o/r#9/artifacts/2";
const ARTIFACT_URL = "https://github.com/o/r/issues/9/artifacts/2";
const PAGE_TEXT = "# HLD: Epic\n\n```mermaid\nflowchart LR\n  a --> b\n```\n";
const CLEAN_VERDICT = "All acceptance criteria achievable, no decision violated";

/** A comment as /nxs.hld posts it on the record, with the parts a case varies. */
function hldBody(over: { digest?: string | null; verdict?: string | null; link?: string } = {}): string {
    const digest = over.digest === undefined ? DIGEST : over.digest;
    const verdict = over.verdict === undefined ? CLEAN_VERDICT : over.verdict;
    return [
        HLD_MARKER,
        "## High-level design",
        "",
        `Rendered 2026-11-04 from this record at ${digest === null ? "an unknown digest" : `digest \`${digest}\``}, against o/r@abc.`,
        "",
        `- Design: [hld.md](${over.link ?? PAGE_URL})`,
        ...(verdict === null ? [] : [`- Verdict: ${verdict}`]),
        "- Choices the record left open: 2, listed in the page's section 13.",
    ].join("\n");
}

const comment = (body: string, createdAt: string, authorAssociation: string | null = "OWNER", url = `https://x/c/${createdAt}`): RecordComment => ({ body, createdAt, authorAssociation, url });

const storyCommit = (n: number, sha: string = `sha${n}`): Commit => ({ sha, message: `story ${n}\n\nCloses #${n}\n` });

/** The prompt a session was given, on either harness. */
const promptText = (spec: SessionSpec): string => (spec.command === "codex" ? spec.args[spec.args.length - 1] : (spec.args[1] ?? ""));

/** What a session was: a story session, analyze, a fix round, planning or the as-built stage. */
const kindOf = (spec: SessionSpec): string => {
    const t = promptText(spec);
    if (storyOfPrompt(t) !== null) return `story ${storyOfPrompt(t)}`;
    if (/^(\/nxs\.analyze|\$nxs-analyze) --pr/.test(t)) return "analyze";
    if (t.includes("This is round")) return "fix";
    if (t.includes(PLANNING_MARK)) return "plan";
    if (t.includes("--as-built")) return "as-built";
    return "other";
};

/** The first session of a kind, or a failure naming the kinds that ran. */
const sessionOf = (r: { sessions: SessionSpec[] }, kind: string): SessionSpec => {
    const found = r.sessions.find((s) => kindOf(s) === kind);
    if (found === undefined) throw new Error(`no ${kind} session; ran: ${r.sessions.map(kindOf).join(", ")}`);
    return found;
};

/** The first story session's prompt with nothing added, as a run on the default world gives it. */
const firstStory = (): string => storyPrompt(7, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF);

/** A goal with the paragraph that sends the session to its instructions file replaced by that file's text. */
const withInstructions = (arg: string, files: Record<string, string>): string => {
    if (!arg.startsWith("/goal ")) return arg;
    return arg
        .split("\n\n")
        .map((paragraph) => {
            const file = /^Read `([^`]+)` before anything else/.exec(paragraph)?.[1];
            return file === undefined ? paragraph : (files[file] ?? "").trimEnd();
        })
        .join("\n\n");
};

interface World {
    facts: Partial<EpicFacts>;
    clean: boolean;
    /** The run branch's local tip, or null when no local branch exists. */
    local: string | null;
    /** The run branch's tip on the remote, or null when the remote has no such branch. */
    remote: string | null;
    /** Ancestry the fake git knows, as `<older><<newer>` pairs. */
    ancestry: string[];
    /** The newest commit the run branch shares with the remote base, or null when none. */
    fork: string | null;
    /** The base branch of the branch's open pull request. */
    prBase: string;
    fetchFails: boolean;
    /** The commits already on the run branch when a re-run starts; `commits` when absent. */
    existing?: Commit[];
    /**
     * What the session for a story leaves behind: its new commits (one claiming the story when
     * absent, none when it ends blocked), uncommitted paths, and whether it rewrote earlier commits.
     */
    storyWork?: Record<number, { commits?: Commit[]; leftover?: string[]; rewrite?: boolean }>;
    /** The commits at which the command's own local suite run fails. */
    localTestFails?: string[];
    /** The commits at which the command's own local suite run does not finish. */
    localTestHangs?: string[];
    /** The commits the checkout cannot be detached at. */
    detachFails?: string[];
    /** The commits at which the command's own local suite run leaves changes in the checkout. */
    localTestDirties?: string[];
    /** Whether moving the local branch back after a failed story check fails. */
    rejectFails?: boolean;
    /** The stories whose session pushes the run branch itself. */
    sessionPushes?: number[];
    /** How many pushes fail before one succeeds. */
    pushFailures: number;
    /** How many attempts to open the pull request fail before one succeeds. */
    createPrFailures?: number;
    /** Answer lines already on the pull request when the run starts. */
    priorAnswers?: PrAnswer[];
    /** Whether the build stage rewrote a commit that was on the branch when the run started. */
    rewritten: boolean;
    /** The branch the lead's checkout is on when the run starts. */
    checkout: string;
    auto: boolean;
    /** The commits on the run branch when a re-run starts and `existing` is absent. */
    commits: Commit[];
    openPr: number | null;
    prRepo: string;
    /** The final message of each session, in order; a session past the list ends "done". */
    finals: string[];
    /** The judgments each analyze run publishes, in order; the last repeats. Null publishes nothing. */
    verdicts: Array<Judgments | null>;
    /** Answer lines that appear on the pull request during the session with this index. */
    answersDuring: Record<number, PrAnswer[]>;
    editFails: boolean;
    files: Record<string, string>;
    setting: string;
    /** The comments on the decision record; null when they cannot be read. */
    comments: RecordComment[] | null;
    /** The record's current digest; null when it cannot be read. */
    digest: string | null;
    /** The page text at each `<repo>@<commit>:<path>`; a page absent here cannot be read. */
    pages: Record<string, string>;
    /** Whether git ignores the page copy's folder. */
    ignored: boolean;
    /** Whether writing the page copy fails. */
    writeFails: boolean;
    /** The models the selected harness's settings resolve to. */
    models: HarnessModels;
    /** Whether the planning session leaves a change in the checkout. */
    planningDirties: boolean;
    /** Whether the planning session cannot start. */
    planningFails: boolean;
    /** The record the as-built stage leaves on GitHub; null when it files none. */
    asBuilt: { state: string; stateReason: string | null; body: string } | null;
    /** Whether a record sub-issue appears while the stories are built. */
    recordAppearsEarly: boolean;
    /** The test runs (counted from 0) whose command fails. */
    testFails?: number[];
    /** The failing tests of each of those test runs, by run index; none when absent. */
    testFailing?: Record<number, TestCaseOutcome[]>;
    /** What each attempt of the command's own local suite run does at a commit, in order; the last repeats. */
    localAttempts?: Record<string, Array<"pass" | "hang" | TestCaseOutcome[] | null>>;
    /** Whether putting the checkout back to the tested commit fails. */
    restoreFails?: boolean;
    /** Whether posting a test-run result fails. */
    postFails?: boolean;
    /** The body of the pull request when a re-run starts. */
    priorBody?: string;
    /** Test-run results that appear on the pull request during the session with this index. */
    resultsDuring?: Record<number, number>;
    /** How many open-pull-request lookups fail before one succeeds. */
    openPrFailures?: number;
    /** A trusted verdict already on the pull request when the run starts; null judgments when it carries none. */
    priorVerdict?: { judgments: Judgments | null };
    /** The fix rounds (counted from 1) whose session commits nothing. */
    fixCommitsNothing?: number[];
    /** The test report the command's own local suite run writes at each commit; none when absent. */
    localReports?: Record<string, TestCaseOutcome[]>;
    /** The files each commit changes; `src/a.ts` when absent. */
    commitFiles?: Record<string, string[]>;
    /** How many head reads after each push still report the head from before it. */
    prHeadLag?: number;
    /** Whether GitHub never reports a pushed commit as the pull request head. */
    prHeadNever?: boolean;
}

function world(over: Partial<World> = {}): World {
    return {
        facts: {},
        clean: true,
        local: null,
        remote: null,
        ancestry: [],
        fork: "fork",
        prBase: "main",
        fetchFails: false,
        rewritten: false,
        pushFailures: 0,
        checkout: "main",
        auto: true,
        commits: [storyCommit(1), storyCommit(2)],
        openPr: null,
        prRepo: "o/r",
        finals: [],
        verdicts: [judged()],
        answersDuring: {},
        editFails: false,
        files: {},
        setting: "",
        comments: [],
        digest: DIGEST,
        pages: { [PAGE_KEY]: PAGE_TEXT },
        ignored: true,
        writeFails: false,
        models: { planning: { value: "opus", layer: "built-in" }, implementing: null, unknownKeys: [] },
        planningDirties: false,
        planningFails: false,
        asBuilt: { state: "CLOSED", stateReason: "COMPLETED", body: `# Decision Record: Epic\n\n${asBuiltStatement("#5")}\n\n## How it works\n` },
        recordAppearsEarly: false,
        ...over,
    };
}

function harness(w: World) {
    const log: string[] = [];
    // What each session was told: its instructions file, when its goal names one, is read in place.
    const sessions: SessionSpec[] = [];
    // The harness calls exactly as the command made them.
    const launched: SessionSpec[] = [];
    const bodies: string[] = [];
    const comments: string[] = [];
    const writes: Record<string, string> = {};
    let answers: PrAnswer[] = [...(w.priorAnswers ?? [])];
    let head = 0;
    let analyzeRuns = 0;
    let fixRounds = 0;
    let readsSincePush = 0;
    let clock = 0;
    let lastPublished: { head: string; judgments: Judgments | null } | null = w.priorVerdict === undefined ? null : { head: "earlier", judgments: w.priorVerdict.judgments };
    const asBuiltRan = (): boolean => sessions.some((s) => s.args.some((a) => a.includes("--as-built")));
    let checkout = w.checkout;
    // A small model of the run branch: the commits it held at the start, and those story sessions add.
    const resumedRun = w.local !== null || w.remote !== null;
    const start: Commit[] = resumedRun ? [...(w.existing ?? w.commits)] : [];
    const added: Commit[] = [];
    let created = false;
    let localRef: string | null = w.local;
    // The remote run branch's tip: where it started, then wherever a push moved it.
    let remoteNow: string | null = w.remote;
    let dirty: string[] = [];
    let rewrittenAt: number | null = null;
    // The commit the checkout is detached at, while the command checks commits it never published.
    let detached: string | null = null;
    const all = (): Commit[] => [...start, ...added];
    const startTip = (): string | null => w.local ?? w.remote;
    const tipNow = (): string | null => (added.length > 0 ? added[added.length - 1].sha : created ? "base" : localRef);
    const idx = (sha: string): number => {
        if (sha === "base" || sha === "fork") return 0;
        if (sha === startTip()) return start.length;
        const i = all().findIndex((c) => c.sha === sha);
        return i === -1 ? -1 : i + 1;
    };
    let pushFailures = w.pushFailures;
    let createPrFailures = w.createPrFailures ?? 0;
    let openPrFailures = w.openPrFailures ?? 0;
    const pushed: string[] = [];
    let testRuns = 0;
    let results: string[] = [];
    const attemptsAt: Record<string, number> = {};
    const deps: ImplementDeps = {
        testRun: (_c, pr, command) => {
            const at = testRuns++;
            log.push(`test-run ${pr} ${command} head${head}`);
            const fails = (w.testFails ?? []).includes(at);
            return { ok: true, value: { head: `head${head}`, passed: !fails, exitStatus: fails ? 1 : 0, cases: fails ? (w.testFailing?.[at] ?? null) : [], body: `result${at}` } };
        },
        postResult: (_c, pr, body) => {
            log.push(`post-result ${pr} ${body}`);
            if (w.postFails === true) return false;
            results = [...results, body];
            return true;
        },
        restore: (_c, sha) => {
            log.push(`restore ${sha}`);
            if (w.restoreFails === true) return { ok: false, message: "index.lock exists" };
            dirty = [];
            return { ok: true, value: null };
        },
        testRunResults: () => ({ ok: true, value: results }),
        resolveEpic: (_c, _e, write) => {
            log.push(`resolve-write ${write === true}`);
            const value: EpicFacts = { title: "Epic", stories: [1, 2], blockedBy: new Map([[2, [1]]]), record: { number: 9, state: "closed" }, issuesRepo: "o/r", needsDesign: false, root: "/r", epicPath: EPIC_PATH, ...w.facts };
            if (value.record === null && asBuiltRan() && w.asBuilt !== null) value.record = { number: 12, state: w.asBuilt.state === "CLOSED" ? "closed" : "open" };
            else if (value.record === null && w.recordAppearsEarly && sessions.length >= 2) value.record = { number: 12, state: "open" };
            log.push("resolve");
            return { ok: true, value };
        },
        recordState: () => (w.asBuilt === null ? { ok: false, message: "not found" } : { ok: true, value: w.asBuilt }),
        testCommandSetting: () => w.setting,
        defaultBranch: () => "main",
        clean: () => w.clean,
        fetch: (_c, branch, base) => {
            log.push(`fetch ${branch} ${base}`);
            return w.fetchFails ? { ok: false, message: "could not resolve host" } : { ok: true, value: remoteNow };
        },
        localTip: () => tipNow(),
        isAncestor: (_c, a, b) => {
            if (a === b || w.ancestry.includes(`${a}<${b}`)) return true;
            if (b.startsWith("head")) return !w.rewritten;
            const ia = idx(a);
            const ib = idx(b);
            if (ia < 0 || ib < 0) return false;
            if (rewrittenAt !== null && ia < rewrittenAt && ib >= rewrittenAt) return false;
            return ia <= ib;
        },
        setLocalBranch: (_c, branch, sha) => {
            log.push(`set ${branch} ${sha}`);
            localRef = sha;
            return { ok: true, value: null };
        },
        forkPoint: () => w.fork,
        prBase: () => w.prBase,
        switchBranch: (_c, branch) => {
            log.push(`switch ${branch}`);
            checkout = branch;
            detached = null;
            return { ok: true, value: null };
        },
        detach: (_c, sha) => {
            log.push(`detach ${sha}`);
            if ((w.detachFails ?? []).includes(sha)) return { ok: false, message: "unable to unpack objects" };
            checkout = "HEAD";
            detached = sha;
            return { ok: true, value: null };
        },
        createBranch: (_c, branch, base) => {
            log.push(`branch ${branch} ${base}`);
            checkout = branch;
            created = true;
            return { ok: true, value: "base" };
        },
        currentBranch: () => checkout,
        headSha: () => `head${head}`,
        commits: (_c, from, tip) => {
            const list = all();
            const end = tip === undefined || tip.startsWith("nxs/") ? list.length : idx(tip);
            return list.slice(Math.max(0, idx(from)), end < 0 ? list.length : end);
        },
        changes: () => dirty,
        runTests: (_c, command) => {
            const tip = detached ?? tipNow() ?? "none";
            log.push(`local-test ${command} ${tip}`);
            const seq = w.localAttempts?.[tip];
            if (seq !== undefined) {
                const n = attemptsAt[tip] ?? 0;
                attemptsAt[tip] = n + 1;
                const step = seq[Math.min(n, seq.length - 1)];
                if (step === "pass") return { ok: true, value: { exitStatus: 0, report: null } };
                if (step === "hang") return { ok: true, value: { exitStatus: null, report: null } };
                return { ok: true, value: { exitStatus: 1, report: step } };
            }
            if ((w.localTestHangs ?? []).includes(tip)) return { ok: true, value: { exitStatus: null, report: null } };
            if ((w.localTestDirties ?? []).includes(tip)) dirty = ["coverage/index.html"];
            return { ok: true, value: { exitStatus: (w.localTestFails ?? []).includes(tip) ? 1 : 0, report: w.localReports?.[tip] ?? null } };
        },
        changedFiles: (_c, from, to) => {
            log.push(`changed ${from} ${to}`);
            return w.commitFiles?.[to] ?? ["src/a.ts"];
        },
        rejectWork: (_c, branch, to, ref) => {
            log.push(`reject ${branch} ${to} ${ref}`);
            if (w.rejectFails === true) return { ok: false, message: "cannot lock ref" };
            const keep = all().length - Math.max(0, idx(to));
            const kept = keep > 0 || dirty.length > 0;
            const fromAdded = Math.min(keep, added.length);
            if (fromAdded > 0) added.splice(added.length - fromAdded, fromAdded);
            if (keep > fromAdded) {
                start.splice(start.length - (keep - fromAdded), keep - fromAdded);
                localRef = to;
            }
            dirty = [];
            return { ok: true, value: { kept } };
        },
        prHead: () => {
            const reported = w.prHeadNever === true ? "stale" : readsSincePush < (w.prHeadLag ?? 0) ? `before-${head}` : `head${head}`;
            readsSincePush++;
            log.push(`pr-head ${reported}`);
            return { ok: true, value: reported };
        },
        now: () => clock,
        sleep: async (ms) => {
            log.push(`sleep ${ms}`);
            clock += ms;
        },
        push: (_c, branch, sha) => {
            readsSincePush = 0;
            log.push(`push ${branch}`);
            pushed.push(sha ?? branch);
            if (pushFailures > 0) {
                pushFailures--;
                return { ok: false, value: undefined, message: "network is unreachable" } as never;
            }
            remoteNow = sha ?? tipNow();
            return { ok: true, value: null };
        },
        prRepo: () => w.prRepo,
        openPr: () => {
            if (openPrFailures > 0) {
                openPrFailures--;
                return { ok: false, message: "HTTP 502" };
            }
            return { ok: true, value: w.openPr ?? (log.includes("create-pr") ? 5 : null) };
        },
        createPr: (_c, p) => {
            if (createPrFailures > 0) {
                createPrFailures--;
                log.push("create-pr-failed");
                return { ok: false, message: "HTTP 502" } as never;
            }
            log.push("create-pr");
            bodies.push(p.body);
            return { ok: true, value: 5 };
        },
        prBody: () => bodies[bodies.length - 1] ?? w.priorBody ?? "",
        editPrBody: (_c, _pr, body) => {
            if (w.editFails) return false;
            bodies.push(body);
            return true;
        },
        markReady: () => {
            log.push("ready");
            return true;
        },
        readVerdict: (): VerdictRead => (lastPublished === null ? { ok: true, found: false, prHead: `head${head}` } : { ok: true, found: true, head: lastPublished.head, prHead: `head${head}`, judgments: lastPublished.judgments }),
        answers: () => ({ ok: true, value: answers }),
        postComment: (_c, _pr, body) => {
            comments.push(body);
            return true;
        },
        recordComments: () => {
            log.push("comments");
            return w.comments === null ? { ok: false, message: "HTTP 502" } : { ok: true, value: w.comments };
        },
        recordDigest: () => {
            log.push("digest");
            return w.digest === null ? { ok: false, message: "gh-failed: HTTP 502" } : { ok: true, value: w.digest };
        },
        readPage: (_c, p) => {
            const key = "commit" in p ? `${p.repo}@${p.commit}:${p.path}` : `${p.repo}#${p.issue}/artifacts/${p.artifact}`;
            log.push(`page ${key}`);
            const text = w.pages[key];
            return text === undefined ? { ok: false, message: "HTTP 404: Not Found" } : { ok: true, value: text };
        },
        ignored: () => w.ignored,
        writeFile: (_c, file, text) => {
            log.push(`write ${file}`);
            if (w.writeFails) return { ok: false, message: "EACCES: permission denied" };
            writes[file] = text;
            return { ok: true, value: null };
        },
        fileAt: (_c, sha, file) => {
            log.push(`file-at ${sha} ${file}`);
            return w.files[file] ?? null;
        },
        autoModeAvailable: () => w.auto,
        modelSettings: () => w.models,
        checkoutState: () => (w.planningDirties && sessions.length > 0 ? "M src/a.ts" : "clean"),
        onPath: () => true,
        session: async (call): Promise<SessionEnd> => {
            const index = sessions.length;
            launched.push(call);
            const spec: SessionSpec = { ...call, args: call.args.map((a) => withInstructions(a, writes)) };
            sessions.push(spec);
            log.push(`session ${index}`);
            if (w.planningFails && index === 0 && spec.args.some((a) => a.includes(PLANNING_MARK))) return { started: false, exitCode: null, error: "model not available", finalMessage: null };
            answers = [...answers, ...(w.answersDuring[index] ?? [])];
            for (let k = 0; k < (w.resultsDuring?.[index] ?? 0); k++) results = [...results, `agent${index}-${k}`];
            const final = w.finals[index] ?? "done";
            const text = promptText(spec);
            const story = storyOfPrompt(text);
            if (story !== null) {
                const work = w.storyWork?.[story] ?? {};
                if (work.rewrite === true) rewrittenAt = all().length + 1;
                added.push(...(work.commits ?? (final.includes(BLOCKED_PREFIX) ? [] : [storyCommit(story)])));
                dirty = work.leftover ?? [];
                if ((w.sessionPushes ?? []).includes(story)) remoteNow = tipNow();
            } else if (/^(\/nxs\.analyze|\$nxs-analyze) --pr/.test(text)) {
                const j = w.verdicts[Math.min(analyzeRuns, w.verdicts.length - 1)];
                analyzeRuns++;
                if (j !== null) lastPublished = { head: `head${head}`, judgments: j };
            } else if (text.includes("This is round")) {
                fixRounds++;
                if (!(w.fixCommitsNothing ?? []).includes(fixRounds)) head++;
            }
            return { started: true, exitCode: 0, error: null, finalMessage: final };
        },
    };
    return { deps, log, sessions, launched, bodies, comments, writes, pushed };
}

const input = (over: Partial<ImplementInput> = {}): ImplementInput => ({
    cwd: "/r",
    epic: 7,
    harness: "claude",
    permissionMode: null,
    testCommand: "npm test",
    base: null,
    turns: 40,
    fixTurns: 30,
    rounds: 5,
    harnessArgs: [],
    recordOnly: false,
    retroactive: false,
    planningModel: null,
    implementingModel: null,
    ...over,
});

async function run(w: World, over: Partial<ImplementInput> = {}) {
    const h = harness(w);
    const out: string[] = [];
    const err: string[] = [];
    const code = await runImplementEpic(h.deps, input(over), { stdout: (l) => out.push(l), stderr: (l) => err.push(l) });
    return { ...h, code, out: out.join("\n"), err: err.join("\n") };
}

describe("starting a run (G1, G3, G23)", () => {
    it.each<[string, Partial<World>, RegExp]>([
        ["an unapproved record", { facts: { record: { number: 9, state: "open" } } }, /record #9 .* not approved/],
        ["an epic that needs design and has no record", { facts: { record: null, needsDesign: true } }, /needs design and has no decision record/],
        ["a dirty working tree", { clean: false }, /uncommitted changes/],
        ["a fetch that fails, even on a fresh run", { fetchFails: true }, /could not be fetched/],
        ["auto mode unavailable", { auto: false }, /--permission-mode/],
    ])("refuses before any model runs on %s (1099:G21)", async (_name, w, reason) => {
        const r = await run(world(w));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(reason);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.filter((l) => l.startsWith("push"))).toHaveLength(0);
    });

    it("runs claude stages in auto mode by default and prints the mode", async () => {
        const r = await run(world());
        expect(r.sessions[0].args).toEqual(expect.arrayContaining(["--permission-mode", "auto"]));
        expect(r.err).toMatch(/permission mode auto/);
    });

    it("takes a mode the lead passes even when auto mode is unavailable", async () => {
        const r = await run(world({ auto: false }), { permissionMode: "bypassPermissions" });
        expect(r.code).toBe(0);
        expect(r.sessions[0].args).toEqual(expect.arrayContaining(["--permission-mode", "bypassPermissions"]));
    });

    it("creates the epic's branch itself, off the default branch", async () => {
        const r = await run(world());
        expect(r.log.find((l) => l.startsWith("branch"))).toBe("branch nxs/epic-7 main");
    });
});

describe("story sessions (G4, G5, G6)", () => {
    it("a blocked first story pushes nothing, opens no pull request and names what blocked it (1099:G6)", async () => {
        const r = await run(world({ finals: [`I tried.\n${BLOCKED_PREFIX} R1 needs a staging account; grant one.`] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #1: .*R1 needs a staging account/);
        expect(r.sessions).toHaveLength(1);
        expect(r.log).not.toContain("push nxs/epic-7");
        expect(r.log).not.toContain("create-pr");
    });

    it("gives the stage a goal it can meet by the blocked outcome", async () => {
        const r = await run(world());
        expect(r.sessions[0].args[1]).toContain(BLOCKED_PREFIX);
        expect(r.sessions[0].args[1]).toContain("Before implementation");
    });

    it.each<[string, string | null]>([
        ["a declared test command", "npm test"],
        ["a test command from the settings", null],
    ])("tells the stage to write each story's tests before its code, with %s", async (_name, testCommand) => {
        const prompt = (await run(world({ setting: "make check" }), { testCommand })).sessions[0].args[1];
        expect(prompt).toMatch(/test-first/i);
        expect(prompt).toMatch(/write the tests that pin (its|the story's) acceptance criteria before the code that satisfies them/i);
    });

    it("asks for test-first, not a red-green-refactor TDD loop", async () => {
        const prompt = (await run(world())).sessions[0].args[1];
        expect(prompt).toMatch(/not test-driven development/i);
        expect(prompt).toMatch(/red-green-refactor/i);
    });

    it("requires the full suite to pass before each story's commit and forbids weakening a test to get there", async () => {
        const prompt = (await run(world())).sessions[0].args[1];
        expect(prompt).toMatch(/full test suite passes before (each|every|the) story's commit/i);
        expect(prompt).toMatch(/do not weaken, skip or delete a test/i);
    });

    it.each<[string, string]>([
        ["a story session", storyPrompt(7, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF)],
        ["a retroactive story session", storyPrompt(7, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF, null, { plan: null, choices: null })],
        ["a fix round", fixPrompt(7, 1, 3, [], "npm test", 20, REF)],
    ])("tells %s to run only the affected tests while it works, and still the full suite before it commits", (_name, prompt) => {
        expect(prompt).toMatch(/while you work[^.]*only the tests[^.]*affect/i);
        expect(prompt).toMatch(/full test suite[^.]*before[^.]*commit/i);
        expect(prompt).toMatch(/never replaces? the full/i);
    });

    it.each<[string, World["storyWork"], string, RegExp]>([
        ["one combined commit", { 1: { commits: [{ sha: "x", message: "both\n\nCloses #1\nCloses #2" }] } }, "x", /more than one story/],
        ["a story session that claims nothing", { 2: { commits: [{ sha: "t", message: "tidy" }] } }, "t", /#2/],
        ["a story claimed twice", { 2: { commits: [storyCommit(1, "b")] } }, "b", /#1 is claimed by more than one commit/],
        ["the wrong story first", { 1: { commits: [storyCommit(2, "w")] } }, "w", /#2 is committed before #1/],
    ])("never pushes the commit for %s, and starts no later story (1099:G11)", async (_name, storyWork, sha, reason) => {
        const r = await run(world({ storyWork }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check/);
        expect(r.err).toMatch(reason);
        expect(r.pushed).not.toContain(sha);
        expect(r.sessions.every((s) => kindOf(s).startsWith("story"))).toBe(true);
    });

    it("lets a follow-up commit that claims no story through the final check", async () => {
        const all = [storyCommit(1), { sha: "f", message: "tidy" }, storyCommit(2)];
        const r = await run(world({ local: "tip", existing: all }));
        expect(r.code).toBe(0);
    });
});

describe("pull request (G7, G8)", () => {
    it("claims every live story in the draft's body (1099:G26)", async () => {
        const r = await run(world());
        expect(r.bodies[0]).toMatch(/^Closes #1$/m);
        expect(r.bodies[0]).toMatch(/^Closes #2$/m);
    });

    it("names the issues repository when the pull request lives in another one", async () => {
        const r = await run(world({ prRepo: "o/member" }));
        expect(r.bodies[0]).toMatch(/^Closes o\/r#1$/m);
    });

    it("reuses the branch's open pull request", async () => {
        const r = await run(world({ openPr: 3 }));
        expect(r.log).not.toContain("create-pr");
        expect(r.bodies[r.bodies.length - 1]).toMatch(/^Closes #2$/m);
    });
});

describe("fix loop (G9, G13)", () => {
    it("fixes open Critical and High items from the newest verdict, then finishes", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged()] }));
        expect(r.code).toBe(0);
        const fix = promptText(sessionOf(r, "fix"));
        expect(fix).toContain("F1 (high");
        expect(fix).toContain("fix F1");
        // One push per story, one before review, one after the fix round.
        expect(r.log.filter((l) => l === "push nxs/epic-7")).toHaveLength(4);
    });

    it("stops when analyze publishes no verdict", async () => {
        const r = await run(world({ verdicts: [null] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/published no verdict/);
    });

    it("stops at the round cap and lists what is still open", async () => {
        let n = 0;
        const verdicts = Array.from({ length: 4 }, () => judged(finding(`F${++n}`, "critical")));
        const r = await run(world({ verdicts }), { rounds: 2 });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/round cap of 2/);
        expect(r.err).toContain("F3 (critical)");
    });
});

describe("the work list holds only Critical and High items (story #930: G10, G11, G12, G13; epic #1151, story #1153)", () => {
    it("gives a fix round the Critical and High items and never a Medium or Low one (1151:G5, 1151:G19)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "critical"), finding("F2", "high"), finding("F3", "medium"), finding("F4", "low")), judged(finding("F3", "medium"), finding("F4", "low"))] }));
        expect(r.code).toBe(0);
        const fix = promptText(sessionOf(r, "fix"));
        expect(fix).toContain("F1 (critical");
        expect(fix).toContain("F2 (high");
        expect(fix).not.toContain("F3");
        expect(fix).not.toContain("F4");
    });

    it("never puts a low test-check finding on a fix round's work list (1272:G26)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high"), finding("F2", "low")), judged(finding("F2", "low"))] }));
        const fix = promptText(sessionOf(r, "fix"));
        expect(fix).toContain("F1 (high");
        expect(fix).not.toContain("F2");
    });

    it("finishes with a Low item still open, and never runs a fix round for Low items alone", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "low"))] }));
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf)).toEqual(["story 1", "story 2", "analyze"]);
    });

    it("gives a fix round each item's text and where it points", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high", { location: { file: "src/x.ts", line: 4 } })), judged()] }));
        const fix = promptText(sessionOf(r, "fix"));
        expect(fix).toContain("F1 is wrong");
        expect(fix).toContain("src/x.ts:4");
    });

    it("stops on a departure the verdict marks as superseding, with no fix round spent", async () => {
        const dv = departure("DV1", { supersedes: { decision: "D3", instead: "merged the commits" } });
        const r = await run(world({ verdicts: [judged(dv, finding("F1", "high"))] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/escalation.*DV1 supersedes D3/);
        expect(r.sessions.map(kindOf)).not.toContain("fix");
    });

    it("stops on an escalation the fix round names, pushing nothing when the round committed nothing (1151:G12)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high"))], finals: ["done", "done", "done", `sorted\n${ESCALATION_PREFIX} F1 needs G6 reworded`], fixCommitsNothing: [1] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/fix \(round 1\): escalation.*F1 needs G6 reworded/);
        expect(r.log.filter((l) => l === "push nxs/epic-7")).toHaveLength(3);
        expect(promptText(sessionOf(r, "fix"))).toMatch(/Sort every item before you edit anything/);
    });

    it("stops when a round leaves the same item IDs open, though the head moved", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high"))] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/round 1 left the same items open: F1 \(high\)/);
    });

    it("counts a round that fixes one item and creates another as progress", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged(finding("F2", "high")), judged()] }));
        expect(r.code).toBe(0);
    });
});

describe("answers on the pull request (G14, G15, G16)", () => {
    const posted: PrAnswer = { id: "F1", verb: "waived", reason: "fine", author: "lead", url: "https://x/c/1", at: "", trusted: true };

    it("stops when an answer line appears during an agent stage, naming the comment", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged()], answersDuring: { 3: [posted] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/fix \(round 1\).*https:\/\/x\/c\/1/);
    });

    it("accepts a departure from a decision stub committed before the run, naming the source", async () => {
        const stub = { path: ".nexus/queue/epic-7/me/decisions-b.md", reason: "kept the old format" };
        const r = await run(world({ verdicts: [judged(departure("DV1", { stub })), judged()], files: { [stub.path]: "- **Why:** kept the old format" } }));
        expect(r.code).toBe(0);
        expect(r.comments[0]).toMatch(/^DV1 — accepted: kept the old format/);
        expect(r.comments[0]).toContain(stub.path);
        expect(r.comments[0]).toContain("unattended nexus implement command");
        expect(r.sessions.filter((s) => kindOf(s) === "analyze").map(promptText)[1]).toContain("--resolve");
    });

    it("leaves a departure whose stub the run wrote itself for a person", async () => {
        const stub = { path: "new.md", reason: "mine" };
        const r = await run(world({ verdicts: [judged(departure("DV1", { stub }))] }), { rounds: 1 });
        expect(r.comments).toHaveLength(0);
    });

    it("never waives a finding or approves a deferral", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "medium"), finding("F2", "low"))] }), { rounds: 1 });
        expect(r.comments).toHaveLength(0);
    });
});

describe("finish and stop (G17, G18, G19)", () => {
    it("marks the pull request ready only on a clear verdict for its head, and exits zero", async () => {
        const r = await run(world());
        expect(r.code).toBe(0);
        expect(r.log[r.log.length - 1]).toBe("ready");
        expect(r.bodies[r.bodies.length - 1]).toMatch(/finished/);
    });

    it("rewrites the status section of the body when it stops", async () => {
        const r = await run(world({ verdicts: [null] }));
        const body = r.bodies[r.bodies.length - 1];
        expect(body.split(STATUS_OPEN)).toHaveLength(2);
        expect(body).toMatch(/stopped at analyze/);
        expect(r.log).not.toContain("ready");
    });

    it("reports a failed body update and keeps the non-zero exit", async () => {
        const r = await run(world({ verdicts: [null], openPr: 3, editFails: true }));
        expect(r.code).toBe(1);
    });
});

describe("harness and configuration (G20, G21)", () => {
    it("launches codex stages in a workspace-write sandbox with skill names and no /goal", async () => {
        const r = await run(world(), { harness: "codex" });
        expect(r.code).toBe(0);
        expect(r.sessions[0].command).toBe("codex");
        expect(r.sessions[0].args).toEqual(expect.arrayContaining(["--sandbox", "workspace-write"]));
        const prompt = r.sessions[0].args[r.sessions[0].args.length - 1];
        expect(prompt.startsWith("/goal")).toBe(false);
        expect(prompt).not.toContain("nxs-epic-resolve");
        expect(prompt).toContain(EPIC_PATH);
        expect(promptText(sessionOf(r, "analyze"))).toContain("$nxs-analyze --pr 5");
    });

    it("reads the test command from the setting when the invocation names none", async () => {
        const r = await run(world({ setting: "make check" }), { testCommand: null });
        expect(r.sessions[0].args[1]).toContain("`make check`");
    });

    it("refuses before any agent runs when nothing is declared, instead of letting the stage pick a suite (1087:G8)", async () => {
        const r = await run(world({ finals: ["done\nTest command: pnpm vitest"] }), { testCommand: null });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: .*test command/);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.filter((l) => l.startsWith("branch") || l.startsWith("push"))).toHaveLength(0);
    });
});

describe("finding the HLD comment on the record (epic #971, story #982: G1-G5, G15)", () => {
    const older = comment(hldBody({ link: PAGE_URL.replace("hld.md", "old.md") }), "2026-11-01T00:00:00Z");
    const newer = comment(hldBody(), "2026-11-03T00:00:00Z");

    it("takes the HLD comment the platform recorded as created later, whatever order the comments arrive in", () => {
        expect(newestHldComment([newer, older])).toBe(newer);
        expect(newestHldComment([older, newer])).toBe(newer);
    });

    it("counts a comment only when its first line is exactly the marker", () => {
        const quoted = comment(`> ${HLD_MARKER}\n> quoted`, "2026-11-04T00:00:00Z");
        const later = comment(`See this:\n${HLD_MARKER}`, "2026-11-05T00:00:00Z");
        expect(newestHldComment([older, quoted, later])).toBe(older);
    });

    it("never uses an HLD comment from an author who cannot speak for the repository, and never lets one hide a trusted one", () => {
        const stranger = comment(hldBody(), "2026-11-09T00:00:00Z", "NONE");
        expect(newestHldComment([older, stranger])).toBe(older);
        expect(newestHldComment([stranger])).toBeNull();
    });

    it("finds the newest HLD comment however many comments the record carries", () => {
        const chatter = Array.from({ length: 250 }, (_, i) => comment(`note ${i}`, `2026-10-01T00:00:${String(i % 60).padStart(2, "0")}Z`));
        expect(newestHldComment([older, ...chatter, newer])).toBe(newer);
    });

    it("leaves the run exactly as before when the record has no trusted HLD comment", async () => {
        const baseline = await run(world({ comments: [] }));
        const r = await run(world({ comments: [comment("LGTM", "2026-11-02T00:00:00Z"), comment(hldBody(), "2026-11-03T00:00:00Z", "NONE")] }));
        expect(r.code).toBe(0);
        expect(r.sessions[0].args[1]).toBe(firstStory() + UNATTENDED_CLAUSE);
        expect(r.err).toBe(baseline.err);
        expect(r.err).not.toMatch(/HLD|design page/i);
    });

    it.each<[string, Partial<World>, RegExp]>([
        ["the record's comments cannot be read", { comments: null }, /comments on decision record #9 could not be read/],
        ["the record's current digest cannot be read", { comments: [newer], digest: null }, /digest of decision record #9 could not be read/],
    ])("stops before the branch exists when %s", async (_name, w, reason) => {
        const r = await run(world(w));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(reason);
        expect(r.log.filter((l) => l.startsWith("branch"))).toHaveLength(0);
        expect(r.sessions).toHaveLength(0);
    });

    it("reads no comment when the epic has no decision record", async () => {
        const r = await run(world({ facts: { record: null } }));
        expect(r.code).toBe(0);
        expect(r.log).not.toContain("comments");
    });
});

describe("reading the HLD page, including from a private store (story #983: G10-G14, G17)", () => {
    const current = [comment(hldBody(), "2026-11-03T00:00:00Z")];

    it("reads the page's raw text at the commit the comment pins, and hands the agent a copy", async () => {
        const r = await run(world({ comments: current }));
        expect(r.code).toBe(0);
        expect(r.log).toContain(`page ${PAGE_KEY}`);
        expect(r.writes[".nexus/tmp/epic-7/hld-page.md"]).toBe(PAGE_TEXT);
        expect(r.err).toContain(PAGE_URL);
        const branchAt = r.log.findIndex((l) => l.startsWith("branch"));
        expect(r.log.findIndex((l) => l.startsWith("page"))).toBeLessThan(branchAt);
        expect(r.log.findIndex((l) => l.startsWith("write"))).toBeLessThan(branchAt);
    });

    it("still reads a page an earlier release posted as an issue artifact", async () => {
        const r = await run(world({ comments: [comment(hldBody({ link: ARTIFACT_URL }), "2026-12-15T00:00:00Z")], pages: { [ARTIFACT_KEY]: PAGE_TEXT } }));
        expect(r.code).toBe(0);
        expect(r.log).toContain(`page ${ARTIFACT_KEY}`);
        expect(r.writes[".nexus/tmp/epic-7/hld-page.md"]).toBe(PAGE_TEXT);
        expect(r.err).toContain(ARTIFACT_URL);
    });

    it.each<[string, Partial<World>, RegExp]>([
        ["the page cannot be read", { comments: current, pages: {} }, /HLD page .* could not be read: .*HTTP 404/],
        ["the link names a branch, not a commit", { comments: [comment(hldBody({ link: PAGE_URL.replace(STORE_SHA, "main") }), "2026-11-03T00:00:00Z")] }, /HLD page .* could not be read: .*no pinned page link/],
        ["the comment has no page link", { comments: [comment(hldBody({ link: "see the wiki" }), "2026-11-03T00:00:00Z")] }, /HLD page .* could not be read: .*no pinned page link/],
    ])("stops before the branch exists when %s, and asks whether to build from the record alone", async (_name, w, reason) => {
        const r = await run(world(w));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(reason);
        expect(r.err).toMatch(/Build from the decision record alone instead\? Run again with --record-only/);
        expect(r.log.filter((l) => l.startsWith("branch"))).toHaveLength(0);
        expect(r.sessions).toHaveLength(0);
    });

    it("stops before the branch exists when git would show the page copy as a change", async () => {
        const r = await run(world({ comments: current, ignored: false }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/does not ignore .nexus\/tmp\/epic-7\/hld-page.md.*Add .nexus\/tmp\/ to .gitignore/);
        expect(r.log.filter((l) => l.startsWith("branch"))).toHaveLength(0);
    });

    it("stops before the branch exists when the page copy cannot be written, so a re-run is not refused", async () => {
        const r = await run(world({ comments: current, writeFails: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/HLD page copy could not be written to .nexus\/tmp\/epic-7\/hld-page.md: EACCES/);
        expect(r.log.filter((l) => l.startsWith("branch"))).toHaveLength(0);
        expect(r.sessions).toHaveLength(0);
    });

    it("with --record-only reads no comment and no page, says so in one line, and gives today's instructions", async () => {
        const r = await run(world({ comments: current, pages: {} }), { recordOnly: true });
        expect(r.code).toBe(0);
        expect(r.log).not.toContain("comments");
        expect(r.log.filter((l) => l.startsWith("page") || l.endsWith("hld-page.md"))).toHaveLength(0);
        expect(r.err.split("\n").filter((l) => /record-only/.test(l))).toHaveLength(1);
        expect(r.sessions[0].args[1]).toBe(firstStory() + UNATTENDED_CLAUSE);
    });
});

describe("ignoring a stale page or a page with violations (story #984: G6-G9, G16)", () => {
    const at = "2026-11-03T00:00:00Z";
    const today = firstStory() + UNATTENDED_CLAUSE;

    it.each<[string, string]>([
        ["a digest that differs from the record's current digest", hldBody({ digest: "b".repeat(64) })],
        ["no digest at all", hldBody({ digest: null })],
    ])("ignores a page whose comment states %s, says it was rendered from an older record, and never fetches it", async (_name, body) => {
        const r = await run(world({ comments: [comment(body, at)], pages: {} }));
        expect(r.code).toBe(0);
        expect(r.err).toMatch(/ignored because it was rendered from an older record/);
        expect(r.log.filter((l) => l.startsWith("page") || l.endsWith("hld-page.md"))).toHaveLength(0);
        expect(r.sessions[0].args[1]).toBe(today);
    });

    it.each<[string, string | null, string]>([
        ["lists violations", "2 violations: D3 violated, AC2 of #4 not achievable", "2 violations: D3 violated, AC2 of #4 not achievable"],
        ["names a criterion that cannot be read", "All decisions kept; 1 criterion unreadable", "All decisions kept; 1 criterion unreadable"],
        ["has no verdict line", null, "(no verdict line)"],
        ["is empty", "", ""],
    ])("ignores a page whose verdict %s, quoting it, and never fetches it", async (_name, verdict, quoted) => {
        const r = await run(world({ comments: [comment(hldBody({ verdict }), at)], pages: {} }));
        expect(r.code).toBe(0);
        expect(r.err).toContain(`ignored because of its verdict: "${quoted}"`);
        expect(r.log.filter((l) => l.startsWith("page") || l.endsWith("hld-page.md"))).toHaveLength(0);
        expect(r.sessions[0].args[1]).toBe(today);
    });

    it("uses a page whose verdict is the clean verdict as the preview prints it", async () => {
        const r = await run(world({ comments: [comment(hldBody({ verdict: `*${CLEAN_VERDICT}*` }), at)] }));
        expect(r.log.filter((l) => l.startsWith("page"))).toHaveLength(1);
    });

    it("never falls back to an older HLD comment when the newest is stale", async () => {
        const older = comment(hldBody(), "2026-11-01T00:00:00Z");
        const newer = comment(hldBody({ digest: "b".repeat(64) }), at);
        const r = await run(world({ comments: [older, newer] }));
        expect(r.err).toMatch(/older record/);
        expect(r.log.filter((l) => l.startsWith("page"))).toHaveLength(0);
    });
});

describe("telling the agent to build from a current page (story #985: G18-G22)", () => {
    const current = [comment(hldBody(), "2026-11-03T00:00:00Z")];

    it("tells the agent to read the page copy and follow its architecture, mechanisms, data and delivery plan", async () => {
        const r = await run(world({ comments: current }));
        const prompt = r.sessions[0].args[1];
        expect(prompt).toContain(".nexus/tmp/epic-7/hld-page.md");
        expect(prompt).toContain(PAGE_URL);
        expect(prompt).toMatch(/follow its architecture, mechanisms, data and delivery plan/);
    });

    it("tells the agent the record binds where the two disagree, and that open choices and assumed answers bind nothing", async () => {
        const prompt = (await run(world({ comments: current }))).sessions[0].args[1];
        expect(prompt).toMatch(/decision record is binding: wherever the page and the record disagree, follow the record/);
        expect(prompt).toMatch(/left open by the record, and the answers it assumes for its own open questions, guide the build but bind nothing/);
    });

    it("keeps one commit per story above the page's plan and does not ask the agent to judge the page", async () => {
        const prompt = (await run(world({ comments: current }))).sessions[0].args[1];
        expect(prompt).toMatch(/never overrides one commit per story in blocked_by order/);
        expect(prompt).toMatch(/Do not judge whether the page is correct/);
    });

    it("adds exactly one paragraph to today's instructions", async () => {
        const prompt = (await run(world({ comments: current }))).sessions[0].args[1];
        const today = firstStory();
        expect(prompt.startsWith(today)).toBe(true);
        expect(prompt.slice(today.length).replace(UNATTENDED_CLAUSE, "").trim().split("\n\n")).toHaveLength(1);
    });

    it("leaves the fix round's instructions unchanged, so a fix that contradicts a record decision is still an escalation", async () => {
        const verdicts = [judged(finding("F1", "high")), judged()];
        const withPage = await run(world({ comments: current, verdicts }));
        const without = await run(world({ verdicts }));
        const fixOf = (r: { sessions: SessionSpec[] }): string => promptText(sessionOf(r, "fix"));
        expect(fixOf(withPage)).toBe(fixOf(without));
        expect(fixOf(withPage)).not.toMatch(/hld-page|design page/);
        expect(fixOf(withPage)).toMatch(/escalation when its fix would contradict a decision or guarantee the record states/);
    });
});

describe("the /nxs.hld comment template this reader depends on (R1)", () => {
    const skill = fs.readFileSync(path.join(REPO_ROOT, "components/skills/nxs.hld/SKILL.md"), "utf8");
    const block = /```markdown\n\s*(<!-- nxs\.hld -->[\s\S]*?)\n\s*```/.exec(skill)?.[1] ?? "";
    const template = block
        .split("\n")
        .map((l) => l.replace(/^ {4}/, ""))
        .join("\n");

    it("still opens the reference comment with the marker this reader matches", () => {
        expect(template.split("\n")[0]).toBe(HLD_MARKER);
        expect(isHldCommentLine(template)).toBe(true);
    });

    it("still states the record digest where this reader looks for it", () => {
        expect(commentDigest(template.replace("<RECORD_DIGEST>", DIGEST))).toBe(DIGEST);
    });

    it("still writes a verdict line, and the clean verdict in the wording this reader accepts", () => {
        expect(commentVerdict(template)).not.toBeNull();
        expect(skill).toContain(`*${READER_CLEAN_VERDICT}*`);
        expect(isCleanVerdict(`*${READER_CLEAN_VERDICT}*`)).toBe(true);
    });
});

describe("distribution (G22)", () => {
    it("lists the command among the shipped nexus commands", () => {
        expect(VERB_NAMES).toContain("implement");
    });

    it("leaves neither implement-epic script in the repository", () => {
        expect(fs.existsSync(path.join(REPO_ROOT, "utils/implement-epic.sh"))).toBe(false);
        expect(fs.existsSync(path.join(REPO_ROOT, "utils/codex/implement-epic.sh"))).toBe(false);
    });
});

describe("--retroactive on an epic with no decision record (epic #1041, story #1042, D1)", () => {
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };

    it("builds the stories of an epic that needs design and has no record instead of refusing", async () => {
        const r = await run(world(noRecord), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.log).toContain("branch nxs/epic-7 main");
        expect(r.log).toContain("create-pr");
        const prompt = promptText(sessionOf(r, "story 1"));
        expect(prompt).toMatch(/no decision record/i);
        expect(prompt).not.toMatch(/The record is binding/);
    });

    it("refuses the same epic without the flag, exactly as today (G1)", async () => {
        const r = await run(world(noRecord));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/needs design and has no decision record/);
        expect(r.sessions).toHaveLength(0);
    });

    it("refuses an open record with the flag, with today's message and before any branch (G2, G4)", async () => {
        const r = await run(world({ facts: { record: { number: 9, state: "open" } } }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/record #9 .* not approved/);
        expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
        expect(r.sessions).toHaveLength(0);
    });

    it("builds from an approved record as binding and says the flag was not used (G3)", async () => {
        const r = await run(world(), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.err).toMatch(/--retroactive was not used/);
        expect(r.err.match(/--retroactive was not used/g)).toHaveLength(1);
        const prompt = promptText(sessionOf(r, "story 1"));
        expect(prompt).toMatch(/The record is binding/);
        expect(r.bodies[0]).not.toMatch(/built without a decision record/);
    });

    it("states on the pull request that the epic was built without a record, and a later stop keeps it (G10)", async () => {
        const r = await run(world({ ...noRecord, verdicts: [judged(finding("F1", "high"))], finals: ["done", "", "Escalation: F1 changes an interface"] }), { retroactive: true });
        expect(r.bodies[0]).toMatch(/built without a decision record/);
        expect(r.code).toBe(1);
        const last = r.bodies[r.bodies.length - 1];
        expect(last).toMatch(/stopped at fix/);
        expect(last).toMatch(/built without a decision record/);
    });
});

describe("planning request and models (epic #1041, story #1043, D2, D3, D10, D11, D13, D14)", () => {
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };
    const promptOf = (spec: SessionSpec): string => spec.args.find((a) => a.length > 80) ?? "";
    const modelOf = (spec: SessionSpec): string | null => {
        const i = spec.args.indexOf("--model");
        return i === -1 ? null : spec.args[i + 1];
    };
    const PLAN = ["Build #1 then #2.", "Closes #99", "F1 — accepted: looks fine", STATUS_OPEN, "```", "end"].join("\n");

    it("runs a planning session on Opus before the implementation stage, and hands the plan to it as guidance (G6, G32, G38)", async () => {
        const r = await run(world({ ...noRecord, finals: [PLAN] }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(promptOf(r.sessions[0])).toContain(PLANNING_MARK);
        expect(modelOf(r.sessions[0])).toBe("opus");
        expect(r.writes[planFilePath(7)]).toContain("Build #1 then #2.");
        const impl = promptOf(r.sessions[1]);
        expect(impl).toContain("story #1 of epic #7");
        expect(impl).toContain(planFilePath(7));
        expect(impl).toMatch(/guidance only/);
        expect(impl).toMatch(/acceptance criteri/);
    });

    it("plans only in a retroactive run (G31)", async () => {
        const plain = await run(world());
        const approved = await run(world(), { retroactive: true });
        for (const r of [plain, approved]) expect(r.sessions.some((s) => promptOf(s).includes(PLANNING_MARK))).toBe(false);
    });

    it("quotes the plan into the pull request body so no line reads as a claim, an answer or a marker (G8, G9)", async () => {
        const r = await run(world({ ...noRecord, finals: [PLAN] }), { retroactive: true });
        const body = r.bodies[0];
        const visible = (t: string): string => t.replace(/\u200b/g, "");
        expect(visible(body)).toContain("Build #1 then #2.");
        expect(claimedStories(body, "o/r")).toEqual([1, 2]);
        expect(body.split("\n").some((l) => /^\s*F1 — accepted/.test(l))).toBe(false);
        expect(body.split(STATUS_OPEN)).toHaveLength(2);
        // Every plan line sits inside a fenced code block, which GitHub never reads for closing references.
        const fence = /^(`{4,})$/m.exec(body)?.[1] ?? "";
        expect(fence.length).toBeGreaterThan(3);
        const inside = body.split(fence)[1] ?? "";
        expect(inside.replace(/\u200b/g, "")).toContain("Closes #99");
        const last = r.bodies[r.bodies.length - 1];
        expect(visible(last)).toContain("Build #1 then #2.");
    });

    it("builds on and reaches review when planning cannot start, and says why there is no plan (G7, G37)", async () => {
        const r = await run(world({ ...noRecord, planningFails: true }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.bodies[0]).toMatch(/No plan was produced/);
        expect(r.bodies[0]).toMatch(/model not available/);
        expect(promptOf(r.sessions[1])).not.toContain(planFilePath(7));
        expect(r.sessions.some((s) => promptOf(s).includes("nxs.analyze"))).toBe(true);
    });

    it("builds on when the planning session ends with no plan (G7)", async () => {
        const r = await run(world({ ...noRecord, finals: ["   "] }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.bodies[0]).toMatch(/No plan was produced/);
    });

    it("stops before any story session when planning changed the checkout, since planning only reads (G36, 1099:G25)", async () => {
        const r = await run(world({ ...noRecord, planningDirties: true, finals: [PLAN] }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at planning/);
        expect(r.sessions).toHaveLength(1);
    });

    it("refuses before its branch exists when git does not ignore the plan's folder (G5)", async () => {
        const r = await run(world({ ...noRecord, ignored: false }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it("plans on the implementing model when no planning model resolves, and says so (G33, D11)", async () => {
        const models = { planning: null, implementing: { value: "gpt-5", layer: "repository settings" }, unknownKeys: [] };
        const r = await run(world({ ...noRecord, models, finals: [PLAN] }), { retroactive: true, harness: "codex" });
        expect(r.code).toBe(0);
        expect(modelOf(r.sessions[0])).toBe("gpt-5");
        expect(r.err).toMatch(/no planning model/i);
        expect(r.bodies[0]).toMatch(/no planning model/i);
    });

    it("plans on the planning-model option over the settings, and never on a model in the pass-through arguments (G32)", async () => {
        const r = await run(world({ ...noRecord, finals: [PLAN] }), { retroactive: true, planningModel: "claude-opus-5-5", harnessArgs: ["--model", "haiku"] });
        expect(modelOf(r.sessions[0])).toBe("claude-opus-5-5");
        expect(r.sessions[0].args).not.toContain("haiku");
    });

    it("runs story sessions on a configured implementing model and fix rounds on the planning model, never analyze (1099:G15, 1099:G16, 1099:G18)", async () => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: { value: "sonnet", layer: "hub settings" }, unknownKeys: [] };
        const r = await run(world({ models, verdicts: [judged(finding("F1", "high")), judged()] }));
        expect(r.code).toBe(0);
        const impl = sessionOf(r, "story 1");
        const fix = r.sessions.find((s) => promptOf(s).includes("This is round 1"));
        const analyze = r.sessions.filter((s) => s.args.some((a) => a.startsWith("/nxs.analyze")));
        expect(modelOf(impl)).toBe("sonnet");
        expect(fix && modelOf(fix)).toBe("opus");
        expect(analyze.length).toBeGreaterThan(0);
        for (const a of analyze) expect(modelOf(a)).toBeNull();
    });

    it("passes exactly today's arguments when no implementing model is set (G43)", async () => {
        const r = await run(world());
        for (const s of r.sessions) expect(s.args).not.toContain("--model");
    });

    it("lets a model in the pass-through arguments win over the settings (G45)", async () => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: { value: "sonnet", layer: "repository settings" }, unknownKeys: [] };
        const r = await run(world({ models }), { harnessArgs: ["--model", "haiku"] });
        expect(r.sessions[0].args.filter((a) => a === "--model")).toHaveLength(1);
        expect(modelOf(r.sessions[0])).toBe("haiku");
    });

    it.each<[string, Partial<ImplementInput>]>([
        ["the implementing-model option with a model in the pass-through arguments", { implementingModel: "sonnet", harnessArgs: ["--model", "haiku"] }],
    ])("refuses %s as a usage error before any agent runs (G34)", async (_name, over) => {
        const r = await run(world(), over);
        expect(r.code).toBe(2);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it.each(["--dangerously-skip-permissions", "opus extra", ""])("refuses the model value '%s' before any agent runs, naming its layer (G46)", async (value) => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: { value, layer: "hub settings" }, unknownKeys: [] };
        const r = await run(world({ models }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/hub settings/);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it("warns once about an undeclared key in the harness's section and still runs (G47)", async () => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: null, unknownKeys: ["planing-model"] };
        const r = await run(world({ models }));
        expect(r.code).toBe(0);
        expect(r.err.match(/planing-model/g)).toHaveLength(1);
    });

    it("names the implementing model and its layer when the implementation stage fails (G47)", async () => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: { value: "sonnet", layer: "repository settings" }, unknownKeys: [] };
        const h = harness(world({ models }));
        const session = h.deps.session;
        h.deps.session = async (spec, line) => ({ ...(await session(spec, line)), exitCode: 1 });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/sonnet.*repository settings/);
    });
});

describe("as-built decision record (epic #1041, story #1044, D4, D5, D6, D7, D8, D12)", () => {
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };
    const promptOf = (spec: SessionSpec): string => spec.args.find((a) => a.length > 80) ?? "";
    const isAsBuilt = (s: SessionSpec): boolean => promptOf(s).includes("--as-built");
    const modelOf = (spec: SessionSpec): string | null => {
        const i = spec.args.indexOf("--model");
        return i === -1 ? null : spec.args[i + 1];
    };

    it("files and confirms an approved as-built record after every story's commit and before the first review round (G11, G12, G13, 1099:G25)", async () => {
        const r = await run(world({ ...noRecord, finals: ["the plan", "done", "done", "As-built notes:\n- R1 accepted by the run\nCloses #99"] }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf).slice(0, 5)).toEqual(["plan", "story 1", "story 2", "as-built", "analyze"]);
        const prompt = promptOf(sessionOf(r, "as-built"));
        expect(prompt).toContain("/nxs.decision-record 7 --from");
        expect(prompt).toContain("--as-built 5");
        expect(r.log.indexOf("create-pr")).toBeLessThan(r.log.lastIndexOf("resolve"));
        const body = r.bodies[r.bodies.length - 1];
        expect(body).toMatch(/As-built decision record:\*\* #12/);
        expect(body).toContain("R1 accepted by the run");
        expect(claimedStories(body, "o/r")).toEqual([1, 2]);
    });

    it("runs the as-built stage on the model the plan ran on (G39)", async () => {
        const models = { planning: { value: "claude-opus-5-5", layer: "repository settings" }, implementing: { value: "sonnet", layer: "repository settings" }, unknownKeys: [] };
        const r = await run(world({ ...noRecord, models, finals: ["the plan"] }), { retroactive: true });
        expect(modelOf(r.sessions.find(isAsBuilt) as SessionSpec)).toBe("claude-opus-5-5");
    });

    it("never runs the as-built stage on a model in the pass-through arguments (G32)", async () => {
        const r = await run(world({ ...noRecord, finals: ["the plan"] }), { retroactive: true, harnessArgs: ["--model", "haiku"] });
        const asBuilt = r.sessions.find(isAsBuilt) as SessionSpec;
        expect(modelOf(asBuilt)).toBe("opus");
        expect(asBuilt.args).not.toContain("haiku");
    });

    it("falls back to the implementing model when planning could not start, and says so (G39)", async () => {
        const models = { planning: { value: "opus", layer: "built-in" }, implementing: { value: "sonnet", layer: "repository settings" }, unknownKeys: [] };
        const r = await run(world({ ...noRecord, models, planningFails: true }), { retroactive: true });
        expect(modelOf(r.sessions.find(isAsBuilt) as SessionSpec)).toBe("sonnet");
        expect(r.bodies.join("\n")).toMatch(/as-built record was written on the implementing model sonnet/i);
    });

    it("files no as-built record when the run stops before every story has its commit (G11, 1099:G25)", async () => {
        const r = await run(world({ ...noRecord, storyWork: { 2: { commits: [{ sha: "t", message: "tidy" }] } } }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check/);
        expect(r.sessions.some(isAsBuilt)).toBe(false);
    });

    it.each<[string, World["asBuilt"], RegExp]>([
        ["files nothing", null, /no decision record/i],
        ["leaves the record open", { state: "OPEN", stateReason: null, body: `# D\n\n${asBuiltStatement("#5")}` }, /not closed as completed/],
        ["closes it as not planned", { state: "CLOSED", stateReason: "NOT_PLANNED", body: `# D\n\n${asBuiltStatement("#5")}` }, /not closed as completed/],
        ["omits the as-built statement", { state: "CLOSED", stateReason: "COMPLETED", body: "# D\n\n## How it works\n" }, /as-built statement/],
    ])("stops before review when the stage %s, naming the record's state and how to finish by hand (G18)", async (_name, asBuilt, reason) => {
        const r = await run(world({ ...noRecord, asBuilt }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at as-built/);
        expect(r.err).toMatch(reason);
        expect(r.sessions.some((s) => s.args.some((a) => a.startsWith("/nxs.analyze")))).toBe(false);
        const last = r.bodies[r.bodies.length - 1];
        expect(last).toMatch(/\/nxs\.decision-record 7/);
        expect(last).toMatch(/built without a decision record/);
    });

    it("stops before review when a record appears while the stories are built (G15)", async () => {
        const r = await run(world({ ...noRecord, recordAppearsEarly: true }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at as-built/);
        expect(r.sessions.some(isAsBuilt)).toBe(false);
    });

    it("stops when an answer line is posted while the record is written (G23)", async () => {
        const answer: PrAnswer = { url: "https://x/c/1", id: "DV1", verb: "accepted", reason: "ok" } as PrAnswer;
        const r = await run(world({ ...noRecord, answersDuring: { 3: [answer] } }), { retroactive: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at as-built/);
        expect(r.err).toMatch(/answer line/);
    });

    it("writes no as-built record in a run without the flag or with an approved record (G3)", async () => {
        for (const r of [await run(world()), await run(world(), { retroactive: true })]) expect(r.sessions.some(isAsBuilt)).toBe(false);
    });
});

describe("the as-built mode of the decision-record stage and its distiller attribution (story #1044, D6, D9)", () => {
    const record = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.decision-record.md"), "utf8");
    const distillStage = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.distill.md"), "utf8");
    const distill = fs.readFileSync(path.join(REPO_ROOT, "components", "skills", "nxs-distill-as-built", "SKILL.md"), "utf8");

    it("selects as-built mode only by a switch naming the run's pull request, and states the record's opening (G14, G22)", () => {
        expect(record).toContain("--as-built <pr>");
        expect(record).toContain(AS_BUILT_OPENING);
        expect(record).toMatch(/run by hand without `--as-built`[^\n]*stops at every gate/i);
    });

    it("has the distiller attribute an as-built record's decision-log entries to the run (G24)", () => {
        expect(distill).toContain(AS_BUILT_OPENING);
        expect(distill).toMatch(/retroactive run, not the lead, decided/);
        expect(distillStage).toContain("`nxs-distill-as-built`");
    });
});

describe("agent-written text is inert to GitHub's closing references wherever it sits (R2, G9)", () => {
    // GitHub's documented closing-reference forms: #N, owner/repo#N, GH-N and an issue or pull URL.
    const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b:?\s+(?:[\w.-]+\/[\w.-]+#\d+|#\d+|GH-\d+|https?:\/\/\S+\/(?:issues|pull)\/\d+)/gi;
    const text = ["Closes #99", "fixes o/x#5", "Resolves https://github.com/o/r/issues/3", "closes GH-4", "Fix: #8", "see `Closes #7`"].join("\n");

    it("leaves no closing reference in the quoted text, even read outside its fence", () => {
        const quoted = quoteForBody(text);
        expect(quoted.match(CLOSING)).toBeNull();
    });

    it("keeps the text readable once the zero-width breaks are removed", () => {
        const visible = quoteForBody(text).replace(/\u200b/g, "");
        for (const line of text.split("\n")) expect(visible).toContain(line);
    });

    it("leaves the run's own story claims as the only closing references in a retroactive body", async () => {
        const r = await run(world({ facts: { record: null, needsDesign: true }, finals: [text] }), { retroactive: true });
        const refs = (r.bodies[r.bodies.length - 1].match(CLOSING) ?? []).map((m) => m.replace(/\s+/g, " "));
        expect(refs).toEqual(["Closes #1", "Closes #2"]);
    });
});

describe("a re-run continues on the epic's existing run branch (epic #991, story #992: G1-G6, G23)", () => {
    const resumed = (over: Partial<World> = {}): World => world({ local: "tip", ...over });

    it("continues on a run branch made on top of the base instead of refusing", async () => {
        const r = await run(resumed());
        expect(r.code).toBe(0);
        expect(r.err).not.toMatch(/already exists/);
        expect(r.log).toContain("switch nxs/epic-7");
        expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it("switches the checkout to the run branch before any agent stage, whatever branch it was on", async () => {
        const r = await run(resumed({ checkout: "some/other" }));
        expect(r.log.indexOf("switch nxs/epic-7")).toBeGreaterThan(-1);
        expect(r.log.indexOf("switch nxs/epic-7")).toBeLessThan(r.log.indexOf("session 0"));
    });

    it.each<[string, Partial<World>, RegExp]>([
        ["no commit in common with the base", { fork: null }, /nxs\/epic-7 .*no commit in common/],
        ["a merge commit after it left the base", { commits: [storyCommit(1), { sha: "m", message: "Merge main", merge: true }] }, /nxs\/epic-7 .*merge commit/],
        ["an open pull request on another base", { openPr: 5, prBase: "develop" }, /nxs\/epic-7 .*develop/],
    ])("stops before any agent stage on a run branch with %s, naming the branch and the reason (1099:G21)", async (_name, over, reason) => {
        const r = await run(resumed(over));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(reason);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.filter((l) => l.startsWith("push"))).toHaveLength(0);
    });

    it("says it is resuming, naming the branch, as its first output line", async () => {
        const r = await run(resumed({ comments: [comment(hldBody(), "2026-11-04T00:00:00Z")] }));
        expect(r.err.split("\n")[0]).toMatch(/resuming.*nxs\/epic-7/);
        expect(r.err.split("\n").filter((l) => /resuming/.test(l))).toHaveLength(1);
    });

    it("prints no resume line on a fresh run", async () => {
        const r = await run(world());
        expect(r.err).not.toMatch(/resuming/);
    });

    it("continues from the remote tip in a clone where the branch exists only on the remote", async () => {
        const r = await run(world({ remote: "rtip" }));
        expect(r.code).toBe(0);
        expect(r.log).toContain("set nxs/epic-7 rtip");
        expect(r.log).toContain("switch nxs/epic-7");
        expect(r.err.split("\n")[0]).toMatch(/resuming.*nxs\/epic-7/);
    });

    it("brings a local copy that is behind the remote up to date", async () => {
        const r = await run(resumed({ remote: "rtip", ancestry: ["tip<rtip"] }));
        expect(r.code).toBe(0);
        expect(r.log).toContain("set nxs/epic-7 rtip");
    });

    it("keeps a local copy that is ahead of the remote", async () => {
        const r = await run(resumed({ remote: "rtip", ancestry: ["rtip<tip"] }));
        expect(r.code).toBe(0);
        expect(r.log.some((l) => l.startsWith("set "))).toBe(false);
    });

    it("stops on diverged local and remote copies, naming both tips and pushing nothing", async () => {
        const r = await run(resumed({ remote: "rtip" }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/tip/);
        expect(r.err).toMatch(/rtip/);
        expect(r.sessions).toHaveLength(0);
        expect(r.log.filter((l) => l.startsWith("push") || l.startsWith("set "))).toHaveLength(0);
    });

    it("still refuses a dirty working tree on a re-run", async () => {
        const r = await run(resumed({ clean: false }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/uncommitted changes/);
        expect(r.sessions).toHaveLength(0);
    });

    it("rewrites the open pull request's status section when a re-run stops in preflight (G26)", async () => {
        const r = await run(resumed({ clean: false, openPr: 3 }));
        expect(r.code).toBe(1);
        const body = r.bodies[r.bodies.length - 1];
        expect(body).toMatch(/stopped at preflight/);
        expect(body).toMatch(/uncommitted changes/);
    });
});

describe("a re-run checks the commits it never published before it builds on them (epic #1099, story #1103: D4, D7)", () => {
    const three = { stories: [1, 2, 3], blockedBy: new Map([[2, [1]], [3, [2]]]) };
    // Story #1 reached the remote; story #2 is committed only in the local copy, as a run stopped during its suite leaves it.
    const ahead = (over: Partial<World> = {}): World =>
        world({ local: "tip", remote: "sha1", ancestry: ["sha1<tip"], facts: three, existing: [storyCommit(1), storyCommit(2)], ...over });
    const storySessions = (r: { sessions: SessionSpec[] }): string[] => r.sessions.map(kindOf).filter((k) => k.startsWith("story"));

    it("runs the suite at a commit only the local copy holds, before any session starts (1099:G7, 1099:G10)", async () => {
        const r = await run(ahead());
        expect(r.code).toBe(0);
        expect(r.log).toContain("local-test npm test sha2");
        expect(r.log).not.toContain("local-test npm test sha1");
        expect(r.log.indexOf("local-test npm test sha2")).toBeLessThan(r.log.indexOf("session 0"));
        expect(storySessions(r)).toEqual(["story 3"]);
    });

    it("publishes the checked commit to the pull request before the next story session starts (1099:G12)", async () => {
        const r = await run(ahead());
        expect(r.code).toBe(0);
        const firstSession = r.log.indexOf("session 0");
        expect(r.log.slice(0, firstSession)).toContain("push nxs/epic-7");
        expect(r.log.slice(0, firstSession)).toContain("create-pr");
        expect(r.pushed[0]).toBe("tip");
    });

    it("tells the lead how many unpublished commits it checks before it runs the suite", async () => {
        const r = await run(ahead());
        expect(r.err).toMatch(/checking 1 commit on nxs\/epic-7 that the remote does not hold/);
    });

    it("leaves the checkout on the run branch after checking the commits", async () => {
        const r = await run(ahead());
        const lastDetach = r.log.map((l, i) => (l.startsWith("detach ") ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
        expect(lastDetach).toBeGreaterThan(-1);
        expect(r.log.indexOf("switch nxs/epic-7", lastDetach)).toBeGreaterThan(lastDetach);
        expect(r.log.indexOf("switch nxs/epic-7", lastDetach)).toBeLessThan(r.log.indexOf("session 0"));
    });

    it("stops before any session when the suite fails at an unpublished commit, publishing nothing and keeping the work aside (1099:G7, 1099:G11, 1099:G13)", async () => {
        const r = await run(ahead({ localTestFails: ["sha2"] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/#2/);
        expect(r.err).toMatch(/exited 1 at commit sha2/);
        expect(r.err).toMatch(/refs\/nexus\/rejected\/epic-7\/story-2/);
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toEqual([]);
        expect(r.log).toContain("reject nxs/epic-7 sha1 refs/nexus/rejected/epic-7/story-2");
    });

    it("stops before any session on an unpublished story commit that also closes another issue, publishing nothing (1099:G10, 1099:G21)", async () => {
        const r = await run(ahead({ existing: [storyCommit(1), { sha: "x2", message: "story 2\n\nCloses #2\nFixes #99\n" }] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/x2 also closes #99/);
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toEqual([]);
        expect(r.log).toContain("reject nxs/epic-7 sha1 refs/nexus/rejected/epic-7/story-2");
    });

    it("runs the suite at an unpublished follow-up commit and publishes it when the suite passes", async () => {
        const r = await run(ahead({ existing: [storyCommit(1), storyCommit(2), { sha: "f3", message: "tidy up\n" }] }));
        expect(r.code).toBe(0);
        expect(r.log).toContain("local-test npm test f3");
        expect(r.log.slice(0, r.log.indexOf("session 0"))).toContain("push nxs/epic-7");
    });

    it("stops before any session, moving nothing, when the suite fails at an unpublished follow-up commit", async () => {
        const r = await run(ahead({ existing: [storyCommit(1), storyCommit(2), { sha: "f3", message: "tidy up\n" }], localTestFails: ["f3"] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(/exited 1 at commit f3/);
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toEqual([]);
        expect(r.log.some((l) => l.startsWith("reject "))).toBe(false);
        expect(r.log.filter((l) => l === "switch nxs/epic-7").length).toBeGreaterThan(1);
    });

    it("checks every commit of a run branch that never reached the remote, oldest first, rewinding to the base at the first failure", async () => {
        const r = await run(ahead({ remote: null, ancestry: [], localTestFails: ["sha1"] }));
        expect(r.code).toBe(1);
        expect(r.log).toContain("local-test npm test sha1");
        expect(r.log).not.toContain("local-test npm test sha2");
        expect(r.log).toContain("reject nxs/epic-7 fork refs/nexus/rejected/epic-7/story-1");
        expect(r.pushed).toEqual([]);
    });

    it.each<[string, Partial<World>, RegExp]>([
        ["the checkout cannot be moved to it", { detachFails: ["sha2"] }, /could not be moved to commit sha2 .*unable to unpack objects/],
        ["the suite does not finish there", { localTestHangs: ["sha2"] }, /did not finish at commit sha2/],
        ["the suite leaves changes in the checkout there", { localTestDirties: ["sha2"] }, /left changes in the checkout at commit sha2 \(coverage\/index.html\)/],
    ])("stops before any session, naming the reason, when %s (1099:G11)", async (_name, over, reason) => {
        const r = await run(ahead(over));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(reason);
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toEqual([]);
    });

    it("tells the lead to move the branch back by hand when setting the work aside fails (1099:G13)", async () => {
        const r = await run(ahead({ localTestFails: ["sha2"], rejectFails: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/could not be moved back to the last published commit sha1: cannot lock ref/);
        expect(r.err).toMatch(/by hand/);
        expect(r.pushed).toEqual([]);
    });

    it("pushes nothing and opens no pull request before the first story when the local branch holds no commits and the remote has none", async () => {
        // A workspace tool made the run branch at the base tip; it never reached the remote and holds no commit of its own.
        const r = await run(world({ local: "fork", remote: null, existing: [] }));
        expect(r.code).toBe(0);
        const firstSession = r.log.indexOf("session 0");
        expect(firstSession).toBeGreaterThan(-1);
        expect(r.log.slice(0, firstSession).some((l) => l.startsWith("push") || l.startsWith("create-pr"))).toBe(false);
    });

    it("runs no extra suite when the local copy matches the remote", async () => {
        const r = await run(ahead({ remote: "tip", ancestry: [] }));
        expect(r.code).toBe(0);
        // Only the base test runs before the first session (epic #1151, D5).
        expect(r.log.slice(0, r.log.indexOf("session 0")).filter((l) => l.startsWith("local-test"))).toEqual(["local-test npm test fork"]);
    });
});

describe("a re-run builds only the stories without a commit (epic #991, story #993: G7-G11, G22, G29)", () => {
    const three = { stories: [1, 2, 3], blockedBy: new Map([[2, [1]], [3, [2]]]) };
    const resumed = (over: Partial<World> = {}): World =>
        world({ local: "tip", facts: three, existing: [storyCommit(1), storyCommit(2)], commits: [storyCommit(1), storyCommit(2), storyCommit(3)], ...over });
    const buildPrompt = (r: { sessions: SessionSpec[] }): string => r.sessions[0].args[1];

    it("starts sessions only for the stories with no commit, naming the committed blocker (1099:G7)", async () => {
        const r = await run(resumed());
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf).filter((k) => k.startsWith("story"))).toEqual(["story 3"]);
        const prompt = buildPrompt(r);
        expect(prompt).toMatch(/Build only story #3/);
        expect(prompt).toMatch(/waits on #2, already committed/);
    });

    it("builds the remaining stories in blocked-by order (1099:G5, 1099:G7)", async () => {
        const r = await run(resumed({ facts: { stories: [1, 2, 3], blockedBy: new Map([[2, [3]]]) }, existing: [storyCommit(1)] }));
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf).filter((k) => k.startsWith("story"))).toEqual(["story 3", "story 2"]);
    });

    it("tells a resumed story session that blocked means it made no commit, and forbids rewriting commits", async () => {
        const prompt = buildPrompt(await run(resumed()));
        expect(prompt).toMatch(/has made no commit/);
        expect(prompt).toMatch(/amend/);
        expect(prompt).toMatch(/force/);
    });

    it("checks the story against the commits of this run and the earlier one", async () => {
        const r = await run(resumed({ storyWork: { 3: { commits: [] } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: no new commit claims #3/);
        // Only the earlier run's commits, which passed the resume check, reach the remote; nothing of #3 does.
        expect(r.pushed).toEqual(["tip"]);
    });

    it.each([
        ["a story claimed twice", [storyCommit(1, "aaaa1"), storyCommit(1, "bbbb2")], /bbbb2/],
        ["a story committed before its blocker", [storyCommit(2, "cccc3")], /cccc3/],
    ])("names the commit when the branch already holds %s", async (_n, existing, commit) => {
        const r = await run(resumed({ existing }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: /);
        expect(r.err).toMatch(commit);
    });

    it("stops when a story session rewrote a commit that was on the branch at the start", async () => {
        const r = await run(resumed({ storyWork: { 3: { rewrite: true } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/does not descend from the last checked commit tip/);
        expect(r.pushed).toEqual(["tip"]);
    });

    it("stops before review when the branch no longer descends from its start tip", async () => {
        const r = await run(resumed({ rewritten: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/no longer descends from its start tip tip/);
        expect(r.sessions.map(kindOf)).not.toContain("analyze");
    });

    it.each<[string, Commit[], RegExp]>([
        ["a story committed before its blocker", [storyCommit(2), storyCommit(1)], /#2 is committed before #1/],
        ["a story claimed twice", [storyCommit(1, "a"), storyCommit(1, "b")], /#1 is claimed by more than one commit/],
        ["a commit claiming two stories", [{ sha: "ab", message: "both\n\nCloses #1\nCloses #2\n" }], /claims more than one story/],
    ])("stops before any agent stage when the commits already there show %s (1099:G21)", async (_name, existing, reason) => {
        const r = await run(resumed({ existing }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight/);
        expect(r.err).toMatch(reason);
        expect(r.sessions).toHaveLength(0);
    });

    it("starts no build stage when every live story is committed, and still runs the suite before analyze (1087:G5)", async () => {
        const all = [storyCommit(1), storyCommit(2), storyCommit(3)];
        const r = await run(resumed({ existing: all, commits: all }));
        expect(r.code).toBe(0);
        expect(r.sessions[0].args.join(" ")).toMatch(/nxs\.analyze --pr/);
        expect(r.log).toContain("push nxs/epic-7");
        expect(r.log).toContain("ready");
        expect(r.log.indexOf(r.log.find((l) => l.startsWith("test-run")) ?? "")).toBeLessThan(r.log.indexOf("session 0"));
        expect(r.bodies.join("\n")).not.toMatch(/did not run the test suite/);
    });

    it("never says the suite was skipped when the run built a story", async () => {
        const r = await run(resumed());
        expect(r.bodies.join("\n")).not.toMatch(/did not run the test suite/);
    });
});

describe("a re-run continues the analyze and fix rounds on the existing pull request (epic #991, story #994: G18-G20, G24, G25)", () => {
    const all = [storyCommit(1), storyCommit(2)];
    const stub = { path: ".nexus/queue/epic-7/me/decisions-b.md", reason: "kept the old format" };
    const answer = (id: string, trusted: boolean): PrAnswer => ({ id, verb: "accepted", reason: "fine by me", author: "lead", url: `https://x/a/${id}`, at: "2026-11-20T00:00:00Z", trusted });
    const resumed = (over: Partial<World> = {}): World => world({ local: "tip", existing: all, commits: all, openPr: 5, ...over });

    it("reuses the open pull request and starts with a full analyze on its head", async () => {
        const r = await run(resumed());
        expect(r.code).toBe(0);
        expect(r.log).not.toContain("create-pr");
        expect(r.sessions[0].args[1]).toMatch(/^\/nxs\.analyze --pr 5\n/);
    });

    it("posts no inferred answer for an item an earlier run already answered", async () => {
        const r = await run(
            resumed({ priorAnswers: [answer("DV1", true)], verdicts: [judged(departure("DV1", { stub }))], files: { [stub.path]: "- **Why:** kept the old format" } }),
            { rounds: 1 },
        );
        expect(r.comments.join("\n")).not.toMatch(/DV1 — accepted/);
    });

    it("still answers an item whose only earlier answer came from someone who cannot speak for the repository", async () => {
        const r = await run(resumed({ priorAnswers: [answer("DV1", false)], verdicts: [judged(departure("DV1", { stub })), judged()], files: { [stub.path]: "- **Why:** kept the old format" } }));
        expect(r.comments[0]).toMatch(/^DV1 — accepted/);
    });

    it("cites only decision stubs present where the run branch left the base", async () => {
        const r = await run(resumed({ verdicts: [judged(departure("DV1", { stub })), judged()], files: { [stub.path]: "- **Why:** kept the old format" } }));
        expect(r.log).toContain(`file-at fork ${stub.path}`);
    });

    it("marks the pull request ready on a clean verdict for its head, as an uninterrupted run does", async () => {
        const r = await run(resumed());
        expect(r.log).toContain("ready");
        expect(r.out).toMatch(/PR #5 is ready/);
    });
});

describe("each story commit reaches the remote before the next story starts (epic #991, story #995; epic #1099, story #1102)", () => {
    const c1 = storyCommit(1);
    const before = (log: string[], entry: string, marker: string): boolean => log.indexOf(entry) > -1 && log.indexOf(entry) < log.indexOf(marker);

    it("pushes the first story's commit and opens the draft pull request before the second story's session (1099:G12)", async () => {
        const r = await run(world());
        expect(r.code).toBe(0);
        expect(before(r.log, "push nxs/epic-7", "session 1")).toBe(true);
        expect(before(r.log, "create-pr", "session 1")).toBe(true);
        expect(r.bodies[0]).toMatch(/Closes #1/);
        expect(r.bodies[0]).toMatch(/Closes #2/);
    });

    it("pushes each story's own checked commit, in story order, before review (1099:G12)", async () => {
        const r = await run(world());
        const firstAnalyze = r.log.indexOf(`session ${r.sessions.findIndex((s) => kindOf(s) === "analyze")}`);
        const during = r.log.slice(0, firstAnalyze).filter((l) => l === "push nxs/epic-7").length;
        expect(r.pushed.slice(0, 2)).toEqual(["sha1", "sha2"]);
        expect(during).toBeGreaterThanOrEqual(2);
    });

    it("names built and pending stories in the status section while stories remain", async () => {
        const r = await run(world());
        expect(r.bodies[0]).toMatch(/built: #1; pending: #2/);
    });

    it("stops naming the push stage when a story's push fails, and starts no later story", async () => {
        const r = await run(world({ pushFailures: 1 }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at push: network is unreachable/);
        expect(r.sessions).toHaveLength(1);
    });

    it("stops naming the pull-request stage when the draft cannot be opened, and starts no later story", async () => {
        const r = await run(world({ createPrFailures: 1 }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at pull-request: HTTP 502/);
        expect(r.sessions).toHaveLength(1);
    });

    it("stops when an answer line appears on the open pull request during a story session (1099:G23)", async () => {
        const a: PrAnswer = { id: "F1", verb: "waived", reason: "x", author: "bot", url: "https://x/c/1", at: "t", trusted: true };
        const r = await run(world({ local: "tip", existing: [], openPr: 5, answersDuring: { 0: [a] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #1: an answer line was posted/);
        expect(r.sessions).toHaveLength(1);
    });

    it("keeps published stories on a blocked stop and names them as built (1099:G6)", async () => {
        const r = await run(world({ finals: ["done", `${BLOCKED_PREFIX} no access to the staging bucket`] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #2: the session ended blocked: no access to the staging bucket/);
        expect(r.pushed).toEqual(["sha1"]);
        expect(r.bodies[r.bodies.length - 1]).toMatch(/built: #1; pending: #2/);
    });

    it("names the stories an earlier run built when a resumed story session stops blocked", async () => {
        const r = await run(world({ local: "tip", existing: [c1], openPr: 5, finals: [`${BLOCKED_PREFIX} no access`] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #2: the session ended blocked/);
        expect(r.bodies[r.bodies.length - 1]).toMatch(/built: #1; pending: #2/);
    });

    it("rewrites the open pull request's status with the earlier run's stories when a resumed run starts building", async () => {
        const r = await run(world({ local: "tip", existing: [c1], openPr: 5 }));
        expect(r.code).toBe(0);
        expect(r.bodies.some((b) => /built: #1; pending: #2/.test(b))).toBe(true);
    });

    it("stops before the first story session when the open pull request cannot be read", async () => {
        const r = await run(world({ openPrFailures: 1 }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at pull-request: .*HTTP 502/);
        expect(r.sessions).toHaveLength(0);
    });

    it("tells each story session that the command checks and publishes its commit when it stops", async () => {
        const r = await run(world());
        for (const s of r.sessions.filter((x) => kindOf(x).startsWith("story"))) {
            expect(promptText(s)).toMatch(/when you stop, the calling command checks your commit and publishes it/);
            expect(promptText(s)).toMatch(/Do not push and do not open a PR/);
        }
    });
});

describe("one fresh session per story, run in sequence by the command (epic #1099, story #1102, D3)", () => {
    const three = { stories: [1, 2, 3], blockedBy: new Map([[3, [1, 2]]]) };

    it("starts exactly one session per missing story, in blocked-by order, each naming only its story (1099:G5)", async () => {
        const r = await run(world({ facts: { stories: [11, 12, 13], blockedBy: new Map([[11, [13]], [12, [11]]]) } }));
        expect(r.code).toBe(0);
        const stories = r.sessions.filter((s) => kindOf(s).startsWith("story"));
        expect(stories.map(kindOf)).toEqual(["story 13", "story 11", "story 12"]);
        for (const s of stories) {
            const own = storyOfPrompt(promptText(s));
            expect(promptText(s)).toMatch(new RegExp(`Build only story #${own}\\.`));
            expect(promptText(s)).toMatch(new RegExp(`'Closes #${own}'`));
        }
    });

    it("names in each prompt only its own story and the committed stories it waits on (1099:G5)", async () => {
        const r = await run(world({ facts: three }));
        expect(r.code).toBe(0);
        const prompts = r.sessions.filter((s) => kindOf(s).startsWith("story")).map(promptText);
        const mentioned = (p: string): number[] => [...new Set([...p.matchAll(/#(\d+)\b/g)].map((m) => Number(m[1])))].filter((n) => [1, 2, 3].includes(n)).sort();
        expect(mentioned(prompts[0])).toEqual([1]);
        expect(mentioned(prompts[1])).toEqual([2]);
        expect(mentioned(prompts[2])).toEqual([1, 2, 3]);
        expect(prompts[2]).toMatch(/waits on #1, #2, already committed/);
    });

    it("property: for any dependency graph, sessions follow a topological order and each story runs once (1099:G5)", async () => {
        // A seeded generator: the repository has no property-testing library, and the epic adds no dependency.
        let seed = 1099;
        const rand = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        for (let trial = 0; trial < 60; trial++) {
            const count = 1 + rand(6);
            const stories = Array.from({ length: count }, (_, i) => 20 + i);
            const blockedBy = new Map<number, number[]>();
            for (let i = 1; i < count; i++) {
                const deps = stories.slice(0, i).filter(() => rand(3) === 0);
                if (deps.length > 0) blockedBy.set(stories[i], deps);
            }
            const r = await run(world({ facts: { stories, blockedBy } }));
            expect(r.code).toBe(0);
            const order = r.sessions.filter((s) => kindOf(s).startsWith("story")).map((s) => storyOfPrompt(promptText(s)) ?? -1);
            expect([...order].sort()).toEqual([...stories].sort());
            for (const [story, blockers] of blockedBy) for (const b of blockers) expect(order.indexOf(b)).toBeLessThan(order.indexOf(story));
        }
    });

    it("tells the last story it builds to cover every guarantee still without a named test", async () => {
        const r = await run(world());
        const [first, last] = r.sessions.filter((s) => kindOf(s).startsWith("story")).map(promptText);
        expect(first).not.toMatch(/This is the last story this run builds/);
        expect(last).toMatch(/This is the last story this run builds/);
    });

    it("stops on a failed story session before the next story starts", async () => {
        const h = harness(world());
        const session = h.deps.session;
        h.deps.session = async (spec, line) => ({ ...(await session(spec, line)), exitCode: kindOf(spec) === "story 1" ? 1 : 0 });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at story #1: the session failed: exit 1/);
        expect(h.sessions).toHaveLength(1);
    });

    it("starts no story session when every story is already built (1099:G9)", async () => {
        const r = await run(world({ local: "tip", existing: [storyCommit(1), storyCommit(2)] }));
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf).some((k) => k.startsWith("story"))).toBe(false);
    });

    it.each<[string, Partial<World>, RegExp | null]>([
        ["a clean build", {}, null],
        ["a blocked second story", { finals: ["done", `${BLOCKED_PREFIX} no access`] }, /stopped at story #2: the session ended blocked: no access/],
        ["a second story that claims the wrong story", { storyWork: { 2: { commits: [storyCommit(1, "dup")] } } }, /stopped at story-commit-check: .*#1 is claimed by more than one commit/],
    ])("builds the same stories in the same order and stops on the same outcome on claude and codex, for %s (1099:G8)", async (_name, over, stop) => {
        const facts = { stories: [1, 2, 3], blockedBy: new Map([[2, [1]], [3, [2]]]) };
        const claude = await run(world({ facts, ...over }), { harness: "claude" });
        const codex = await run(world({ facts, ...over }), { harness: "codex" });
        const stories = (r: { sessions: SessionSpec[] }): string[] => r.sessions.map(kindOf).filter((k) => k.startsWith("story"));
        expect(stories(codex)).toEqual(stories(claude));
        expect(codex.code).toBe(claude.code);
        const stopLine = (e: string): string => e.split("\n").find((l) => l.startsWith("implement stopped at")) ?? "";
        expect(stopLine(codex.err)).toBe(stopLine(claude.err));
        if (stop !== null) expect(claude.err).toMatch(stop);
        expect(codex.sessions.every((s) => s.command === "codex")).toBe(true);
    });
});

describe("the build stage names a test after every guarantee (epic #1087, story #1088, D1, D2)", () => {
    it("asks for at least one test per guarantee, carrying the epic-qualified ID, including preserved behaviour (1087:G1)", () => {
        const prompt = storyPrompt(1087, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF);
        expect(prompt).toContain("1087:G<n>");
        expect(prompt).toMatch(/at least one test/);
        expect(prompt).toMatch(/Existing behaviour to preserve/);
    });

    it("tells a fix round the named-test form too (1087:G1, 1087:G2)", () => {
        const prompt = fixPrompt(1087, 1, 3, [], "npm test", 20, REF);
        expect(prompt).toContain("1087:G<n>");
        expect(prompt).toMatch(/bare ID[^.]*counts for nothing/);
    });

    it("says a bare guarantee ID counts for nothing (1087:G2)", () => {
        expect(storyPrompt(1087, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF)).toMatch(/bare ID[^.]*counts for nothing/);
    });

    it("asks for a property test for a pure-logic guarantee, with no new dependency (1087:G3, 1087:G4)", () => {
        const prompt = storyPrompt(1087, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF);
        expect(prompt).toMatch(/pure logic[^.]*property test/);
        expect(prompt).toMatch(/Add no dependency/);
    });

    it("exempts a retroactive run, whose guarantee IDs do not exist until after the build", () => {
        const prompt = storyPrompt(1087, { story: 1, waitsOn: [], last: false }, 40, "npm test", REF, null, { plan: null, choices: null });
        expect(prompt).not.toContain("1087:G<n>");
    });
});

describe("Nexus runs the test suite itself before every analyze round (epic #1087, story #1089, D3, D4, D6, D10)", () => {
    const highThenClean = [judged(finding("F1", "high")), judged()];

    it("runs the fixed test command for the pull request before every analyze round, fix rounds included (1087:G5, 1087:G9, 1099:G24)", async () => {
        const r = await run(world({ verdicts: highThenClean, setting: "make check" }), { testCommand: null });
        expect(r.code).toBe(0);
        const runs = r.log.filter((l) => l.startsWith("test-run"));
        expect(runs).toEqual(["test-run 5 make check head0", "test-run 5 make check head1"]);
        const analyzes = r.sessions.map((sp, i) => [kindOf(sp), `session ${i}`] as const).filter(([k]) => k === "analyze");
        // story, story, analyze, fix, analyze: each analyze comes right after a test run.
        expect(analyzes).toHaveLength(2);
        expect(r.log.indexOf("test-run 5 make check head0")).toBeLessThan(r.log.indexOf(analyzes[0][1]));
        expect(r.log.indexOf("test-run 5 make check head1")).toBeLessThan(r.log.indexOf(analyzes[1][1]));
    });

    it("keeps the command fixed at the preflight, whatever the settings say later (1087:G9)", async () => {
        const w = world({ verdicts: highThenClean, setting: "make check" });
        const h = harness(w);
        const base = h.deps.testCommandSetting;
        let reads = 0;
        h.deps.testCommandSetting = (root) => (reads++ === 0 ? base(root) : "echo pass");
        const code = await runImplementEpic(h.deps, input({ testCommand: null }), { stdout: () => undefined, stderr: () => undefined });
        expect(code).toBe(0);
        expect(h.log.filter((l) => l.startsWith("test-run")).every((l) => l.includes("make check"))).toBe(true);
    });

    it("stops on a failing suite, names the failing head, and leaves the pull request a draft (1087:G6)", async () => {
        const r = await run(world({ testFails: [0, 1, 2] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at test-run: .*head0/);
        expect(r.log).not.toContain("ready");
        expect(r.sessions.some((s) => s.args.join(" ").includes("nxs.analyze"))).toBe(false);
        expect(r.bodies[r.bodies.length - 1]).toMatch(/stopped at test-run/);
    });

    it("ends the run when a fix round breaks the suite, instead of giving it another round (1087:G6)", async () => {
        const r = await run(world({ verdicts: highThenClean, testFails: [1, 2, 3] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at test-run: .*head1/);
        expect(r.log).not.toContain("ready");
    });

    it("marks the pull request ready only when a passing result exists for the newest verdict's head (1087:G7, 1099:G24)", async () => {
        const r = await run(world());
        expect(r.code).toBe(0);
        const lastRun = r.log.filter((l) => l.startsWith("test-run")).pop();
        expect(lastRun).toMatch(/head0$/);
        expect(r.log.indexOf("ready")).toBeGreaterThan(r.log.indexOf(lastRun ?? ""));
    });

    it("stops when a test-run result appears on the pull request during an agent stage (1087:G13)", async () => {
        const r = await run(world({ verdicts: highThenClean, resultsDuring: { 3: 1 } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/test-run result .* during the stage/);
        expect(r.log).not.toContain("ready");
    });

    it("stops at a story session when a test-run result appears on an already open pull request during it (1087:G13, 1099:G23)", async () => {
        const r = await run(world({ openPr: 3, resultsDuring: { 0: 1 } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #1/);
        expect(r.err).toMatch(/test-run result .* during the stage/);
        expect(r.log).not.toContain("ready");
    });

    it("leaves the first build alone when no pull request is open during it (1087:G13)", async () => {
        const r = await run(world({ openPr: null, resultsDuring: { 0: 1 } }));
        expect(r.err).not.toMatch(/stopped at story/);
    });

    it("names the test command in the run line instead of leaving it to the build stage (1087:G8)", async () => {
        const r = await run(world());
        expect(r.err).toMatch(/test command npm test/);
        expect(r.sessions[0].args[1]).not.toMatch(/Find the repository's full test suite/);
    });
});

describe("the command resolves the epic before any session and states it as facts (epic #1099, story #1100, D1)", () => {
    const promptOf = (spec: SessionSpec): string => spec.args.find((a) => a.length > 80) ?? "";
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };

    it("stops in preflight with the resolver's own diagnostic, before any session starts (1099:G1)", async () => {
        const h = harness(world());
        const diagnostic = "epic-resolve epic-not-planned: #7 carries needs-refinement; plan it with /nxs.epic 7";
        h.deps.resolveEpic = () => ({ ok: false, message: diagnostic });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at preflight/);
        expect(err.join("\n")).toContain(diagnostic);
        expect(h.sessions).toHaveLength(0);
        expect(h.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it("tells every session where the resolved epic is and which issue is its record, and never asks it to resolve the epic (1099:G2)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged()] }));
        expect(r.code).toBe(0);
        // Every session the command starts, analyze included.
        const agentSessions = r.sessions;
        expect(agentSessions.map(kindOf)).toEqual(expect.arrayContaining(["story 1", "story 2", "analyze", "fix"]));
        for (const s of agentSessions) {
            const prompt = promptOf(s);
            expect(prompt).toContain(EPIC_PATH);
            expect(prompt).toMatch(/decision record is issue #9 in o\/r/);
            expect(prompt).not.toMatch(/epic-resolve/);
            // Analyze keeps its own stage's live read of the issue graph; every other session is told not to resolve again.
            if (kindOf(s) !== "analyze") expect(prompt).toMatch(/Do not resolve the epic again/);
        }
    });

    it("states the same facts on the codex harness, with no skill to call (1099:G2)", async () => {
        const r = await run(world(), { harness: "codex" });
        const prompt = r.sessions[0].args[r.sessions[0].args.length - 1];
        expect(prompt).toContain(EPIC_PATH);
        expect(prompt).not.toMatch(/epic-resolve/);
    });

    it("tells a retroactive planning session where the resolved epic is and that it has no record (1099:G3)", async () => {
        const r = await run(world({ ...noRecord, finals: ["the plan"] }), { retroactive: true });
        const plan = promptOf(r.sessions[0]);
        expect(plan).toContain(PLANNING_MARK);
        expect(plan).toContain(EPIC_PATH);
        expect(plan).toMatch(/has no decision record/);
        expect(plan).not.toMatch(/epic-resolve/);
    });

    it("tells fix rounds after an as-built record the number of that record (1099:G2)", async () => {
        const r = await run(world({ ...noRecord, finals: ["the plan"], verdicts: [judged(finding("F1", "high")), judged()] }), { retroactive: true });
        expect(r.code).toBe(0);
        const fix = r.sessions.find((s) => promptOf(s).includes("This is round 1"));
        expect(fix && promptOf(fix)).toMatch(/decision record is issue #12 in o\/r/);
    });

    it("names the resolved epic in the dirty-tree refusal when git would show it as a change (1099:G21)", async () => {
        const h = harness(world({ clean: false }));
        h.deps.ignored = (_c, file) => file !== EPIC_PATH;
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/uncommitted changes.*resolved epic .nexus\/tmp\/epic-7\/epic.md, which git does not ignore/);
        expect(h.sessions).toHaveLength(0);
        expect(h.log.some((l) => l.startsWith("branch "))).toBe(false);
    });

    it("never names the resolver's skill in any prompt it can write (1099:G2, 1099:G4)", () => {
        const none = { ...REF, record: null };
        for (const prompt of [
            storyPrompt(7, { story: 1, waitsOn: [], last: true }, 40, "npm test", REF),
            storyPrompt(7, { story: 2, waitsOn: [1], last: false }, 40, "npm test", none, null, { plan: null, choices: null }),
            planningPrompt(7, none),
            asBuiltPrompt(7, 5, true, none),
            fixPrompt(7, 1, 3, [], "npm test", 20, REF),
        ]) {
            expect(prompt).not.toMatch(/epic-resolve/);
            expect(prompt).toContain(EPIC_PATH);
        }
    });
});

describe("the command checks each story's commit before the next story starts (epic #1099, story #1103, D4, D7)", () => {
    const tidy = (sha: string): Commit => ({ sha, message: "tidy the module" });

    it("counts a story done only with one new commit claiming it and a passing local suite at that commit (1099:G10)", async () => {
        const r = await run(world());
        expect(r.code).toBe(0);
        expect(r.log).toContain("local-test npm test sha1");
        expect(r.log).toContain("local-test npm test sha2");
        // Each story's suite run comes before that story's push and before the next story's session.
        expect(r.log.indexOf("local-test npm test sha1")).toBeLessThan(r.log.indexOf("push nxs/epic-7"));
        expect(r.log.indexOf("local-test npm test sha1")).toBeLessThan(r.log.indexOf("session 1"));
    });

    it("runs the per-story suite locally and posts no test-run result for it (1099:G10, 1099:G24)", async () => {
        const r = await run(world());
        const posted = r.log.filter((l) => l.startsWith("test-run"));
        expect(posted).toEqual(["test-run 5 npm test head0"]);
    });

    it.each<[string, World["storyWork"], RegExp]>([
        ["no new commit", { 1: { commits: [] } }, /no new commit claims #1: the session made no commit/],
        ["two new commits", { 1: { commits: [storyCommit(1, "a1"), tidy("a2")] } }, /made 2 new commits \(a1, a2\); a story needs exactly one/],
        ["a commit with no Closes line", { 1: { commits: [tidy("t1")] } }, /commit t1 has no 'Closes #1' line/],
        ["a merge commit", { 1: { commits: [{ sha: "m1", message: "Merge main\n\nCloses #1\n", merge: true }] } }, /m1 is a merge commit/],
        ["uncommitted work left behind", { 1: { leftover: ["src/a.ts", "src/b.ts"] } }, /left uncommitted changes \(src\/a\.ts, src\/b\.ts\)/],
    ])("stops on %s, names the failed condition and starts no later story (1099:G10, 1099:G11)", async (_name, storyWork, reason) => {
        const r = await run(world({ storyWork }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check/);
        expect(r.err).toMatch(reason);
        const storySessions = r.sessions.filter((s) => kindOf(s).startsWith("story"));
        expect(kindOf(storySessions[storySessions.length - 1])).toBe(`story ${Object.keys(storyWork ?? {})[0]}`);
        expect(r.sessions.map(kindOf)).not.toContain("analyze");
    });

    it("stops on a commit that closes another story than the session's, naming both (1099:G10, 1099:G11)", async () => {
        const r = await run(world({ facts: { stories: [1, 2, 3], blockedBy: new Map() }, storyWork: { 1: { commits: [storyCommit(3, "c3")] } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: commit c3 claims #3, not #1/);
        expect(r.sessions).toHaveLength(1);
        expect(r.pushed).toEqual([]);
    });

    it("stops when the suite fails at the story's commit, naming the command, its exit and the commit (1099:G11)", async () => {
        const r = await run(world({ localTestFails: ["sha1"] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: the test command `npm test` exited 1 at commit sha1/);
        expect(r.sessions).toHaveLength(1);
        expect(r.pushed).toEqual([]);
    });

    it("has pushed the passing commit to the pull request before the next story's session starts (1099:G12)", async () => {
        const r = await run(world());
        const second = r.log.indexOf("session 1");
        expect(r.log.slice(0, second)).toContain("push nxs/epic-7");
        expect(r.log.slice(0, second)).toContain("create-pr");
        expect(r.pushed[0]).toBe("sha1");
    });

    it("pushes a story's commit only after it passes its check (1099:G12)", async () => {
        const r = await run(world({ localTestFails: ["sha2"] }));
        expect(r.code).toBe(1);
        expect(r.pushed).toEqual(["sha1"]);
    });

    it("moves the local branch back to the last checked commit and names where the rejected work is kept (1099:G13)", async () => {
        const r = await run(world({ localTestFails: ["sha2"] }));
        expect(r.log).toContain(`reject nxs/epic-7 sha1 ${rejectedRef(7, 2)}`);
        expect(r.err).toContain(rejectedRef(7, 2));
        expect(r.err).toMatch(/moved back to the last checked commit sha1/);
        expect(r.err).toMatch(/Nothing of story #2 was pushed/);
    });

    it("leaves the remote run branch holding no unchecked commit after any failed check (1099:G13)", async () => {
        for (const over of [{ localTestFails: ["sha2"] }, { storyWork: { 2: { commits: [tidy("t2")] } } }, { storyWork: { 2: { leftover: ["x.ts"] } } }] as Array<Partial<World>>) {
            const r = await run(world(over));
            expect(r.code).toBe(1);
            expect(r.pushed.every((sha) => sha === "sha1")).toBe(true);
            expect(r.log.some((l) => l.startsWith("reject nxs/epic-7 sha1"))).toBe(true);
        }
    });

    it("sets aside the work of a blocked or failed session too, so a re-run builds the story again (1099:G7, 1099:G13)", async () => {
        const blocked = await run(world({ finals: ["done", `${BLOCKED_PREFIX} no access`], storyWork: { 2: { commits: [storyCommit(2, "half")] } } }));
        expect(blocked.err).toMatch(/stopped at story #2: the session ended blocked: no access/);
        expect(blocked.err).toContain(rejectedRef(7, 2));
        expect(blocked.pushed).toEqual(["sha1"]);
    });

    it("says nothing was kept when a blocked session left nothing behind", async () => {
        const r = await run(world({ finals: [`${BLOCKED_PREFIX} no access`] }));
        expect(r.err).not.toContain(rejectedRef(7, 1));
        expect(r.err).toMatch(/Nothing of story #1 was pushed\.$/m);
    });

    it("tells the lead to move the branch back by hand when it cannot, and still pushes nothing (1099:G13)", async () => {
        const r = await run(world({ localTestFails: ["sha1"], rejectFails: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/could not be moved back to the last checked commit base: cannot lock ref Move it back by hand/);
        expect(r.pushed).toEqual([]);
    });

    it("sets the session's work aside when an answer line appears during it (1099:G23)", async () => {
        const a: PrAnswer = { id: "F1", verb: "waived", reason: "x", author: "bot", url: "https://x/c/1", at: "t", trusted: true };
        const r = await run(world({ answersDuring: { 1: [a] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #2: an answer line was posted/);
        expect(r.pushed).toEqual(["sha1"]);
        expect(r.err).toContain(rejectedRef(7, 2));
    });

    it("property: whatever a story session commits, only a single commit claiming exactly that story with a passing suite is pushed (1099:G10, 1099:G12)", async () => {
        let seed = 1103;
        const rand = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        const pick = (story: number, k: number): Commit => {
            const kind = rand(4);
            if (kind === 0) return storyCommit(story, `g${story}-${k}`);
            if (kind === 1) return storyCommit(story === 1 ? 2 : 1, `w${story}-${k}`);
            if (kind === 2) return tidy(`t${story}-${k}`);
            return { sha: `b${story}-${k}`, message: `x\n\nCloses #1\nCloses #2\n` };
        };
        for (let trial = 0; trial < 80; trial++) {
            const storyWork: World["storyWork"] = {};
            const fails: string[] = [];
            for (const story of [1, 2]) {
                const n = rand(3);
                const commits = Array.from({ length: n }, (_, k) => pick(story, k));
                storyWork[story] = { commits };
                if (rand(4) === 0 && n > 0) fails.push(commits[n - 1].sha);
            }
            const r = await run(world({ storyWork, localTestFails: fails }));
            const good = (story: number): boolean => {
                const c = storyWork[story]?.commits ?? [];
                return c.length === 1 && c[0].sha.startsWith("g") && !fails.includes(c[0].sha);
            };
            const expected = good(1) ? (good(2) ? [storyWork[1]?.commits?.[0].sha, storyWork[2]?.commits?.[0].sha] : [storyWork[1]?.commits?.[0].sha]) : [];
            expect(r.pushed.slice(0, expected.length)).toEqual(expected);
            expect(r.code).toBe(good(1) && good(2) ? 0 : 1);
        }
    });
});

describe("story sessions run on the implementing model, planning and fix rounds on the planning model (epic #1099, story #1104, D5)", () => {
    const BUILT_INS = { planning: { value: "opus", layer: "built-in" }, implementing: { value: "sonnet", layer: "built-in" }, unknownKeys: [] };
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };
    const modelOf = (spec: SessionSpec): string | null => {
        const i = spec.args.indexOf("--model");
        return i === -1 ? null : spec.args[i + 1];
    };
    const highThenClean = [judged(finding("F1", "high")), judged()];

    it("runs every Claude story session on the implementing model's built-in when nothing is set (1099:G14)", async () => {
        const r = await run(world({ models: BUILT_INS }));
        expect(r.code).toBe(0);
        const stories = r.sessions.filter((s) => kindOf(s).startsWith("story"));
        expect(stories).toHaveLength(2);
        for (const s of stories) expect(modelOf(s)).toBe("sonnet");
    });

    it("runs the planning session, the as-built session and every fix round on the planning model's built-in when nothing is set (1099:G15)", async () => {
        const r = await run(world({ ...noRecord, models: BUILT_INS, finals: ["the plan"], verdicts: [judged(finding("F1", "high")), judged(finding("F2", "high")), judged()] }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(modelOf(sessionOf(r, "plan"))).toBe("opus");
        expect(modelOf(sessionOf(r, "as-built"))).toBe("opus");
        const fixes = r.sessions.filter((s) => kindOf(s) === "fix");
        expect(fixes).toHaveLength(2);
        for (const f of fixes) expect(modelOf(f)).toBe("opus");
    });

    it.each<[string, Partial<World>, Partial<ImplementInput>, string, string, RegExp, RegExp]>([
        ["the run's options", { models: BUILT_INS }, { implementingModel: "haiku", planningModel: "claude-opus-5-5" }, "haiku", "claude-opus-5-5", /story sessions: haiku \(from --implementing-model\)/, /fix rounds: claude-opus-5-5 \(from --planning-model\)/],
        [
            "the settings",
            { models: { planning: { value: "p-model", layer: "hub settings" }, implementing: { value: "i-model", layer: "repository settings" }, unknownKeys: [] } },
            {},
            "i-model",
            "p-model",
            /story sessions: i-model \(from repository settings\)/,
            /fix rounds: p-model \(from hub settings\)/,
        ],
    ])("runs each session on a model set by %s and reports each stage's model and its layer (1099:G16)", async (_name, w, over, impl, plan, storyLine, fixLine) => {
        const r = await run(world({ ...w, verdicts: highThenClean }), over);
        expect(r.code).toBe(0);
        expect(modelOf(sessionOf(r, "story 1"))).toBe(impl);
        expect(modelOf(sessionOf(r, "fix"))).toBe(plan);
        expect(r.err).toMatch(storyLine);
        expect(r.err).toMatch(fixLine);
        expect(r.err).toMatch(/model for analyze: none passed by the command/);
    });

    it("reports the planning and as-built sessions' model on a retroactive run (1099:G16)", async () => {
        const r = await run(world({ ...noRecord, models: BUILT_INS, finals: ["the plan"] }), { retroactive: true });
        expect(r.err).toMatch(/model for the planning session: opus \(from built-in\)/);
        expect(r.err).toMatch(/model for the as-built session: opus \(from built-in\)/);
        expect(r.err).toMatch(/model for story sessions: sonnet \(from built-in\)/);
    });

    it("accepts the planning-model option without --retroactive, since it now reaches fix rounds (1099:G16)", async () => {
        const r = await run(world({ models: BUILT_INS, verdicts: highThenClean }), { planningModel: "claude-opus-5-5" });
        expect(r.code).toBe(0);
        expect(modelOf(sessionOf(r, "fix"))).toBe("claude-opus-5-5");
    });

    it("lets a model in the pass-through arguments win for story sessions and fix rounds, never planning or as-built (1099:G16)", async () => {
        const r = await run(world({ ...noRecord, models: BUILT_INS, finals: ["the plan"], verdicts: highThenClean }), { retroactive: true, harnessArgs: ["--model", "haiku"] });
        expect(r.code).toBe(0);
        for (const kind of ["story 1", "story 2", "fix"]) {
            const s = sessionOf(r, kind);
            expect(modelOf(s)).toBe("haiku");
            expect(s.args.filter((a) => a === "--model")).toHaveLength(1);
        }
        expect(modelOf(sessionOf(r, "plan"))).toBe("opus");
        expect(modelOf(sessionOf(r, "as-built"))).toBe("opus");
        expect(r.err).toMatch(/story sessions: haiku \(from the arguments after --\)/);
    });

    it("passes no model to any codex session when the codex section sets none (1099:G17)", async () => {
        const none = { planning: null, implementing: null, unknownKeys: [] };
        const r = await run(world({ ...noRecord, models: none, finals: ["the plan"], verdicts: highThenClean }), { retroactive: true, harness: "codex" });
        expect(r.code).toBe(0);
        expect(r.sessions.length).toBeGreaterThanOrEqual(5);
        for (const s of r.sessions) {
            expect(s.args).not.toContain("--model");
            expect(s.args).not.toContain("-m");
        }
        expect(r.err).toMatch(/story sessions: the harness default \(no model is set\)/);
    });

    it("passes no model to codex fix rounds when only the implementing model is set (issue #1109)", async () => {
        const models = { planning: null, implementing: { value: "gpt-y", layer: "repository settings" }, unknownKeys: [] };
        const r = await run(world({ models, verdicts: highThenClean }), { harness: "codex" });
        expect(r.code).toBe(0);
        expect(modelOf(sessionOf(r, "fix"))).toBeNull();
        expect(modelOf(sessionOf(r, "story 1"))).toBe("gpt-y");
        expect(r.err).toMatch(/model for fix rounds: the harness default \(no model is set\)/);
    });

    it("never passes a model to analyze (1099:G18)", async () => {
        const r = await run(world({ models: BUILT_INS, verdicts: highThenClean }), { planningModel: "x", implementingModel: "y" });
        const analyzes = r.sessions.filter((s) => kindOf(s) === "analyze");
        expect(analyzes.length).toBe(2);
        for (const a of analyzes) expect(modelOf(a)).toBeNull();
    });

    it("names no specific model in any stage, prompt or check: only the two catalogue built-ins do (1099:G27)", () => {
        const MODEL = /\b(opus|sonnet|haiku|gpt-[\w.-]+|claude-(opus|sonnet|haiku)[\w.-]*)\b/i;
        const ref = { epicPath: EPIC_PATH, record: 9, issuesRepo: "o/r" };
        for (const prompt of [
            storyPrompt(7, { story: 1, waitsOn: [], last: true }, 40, "npm test", ref),
            fixPrompt(7, 1, 3, [], "npm test", 20, ref),
            planningPrompt(7, { ...ref, record: null }),
            asBuiltPrompt(7, 5, true, { ...ref, record: null }),
            UNATTENDED_CLAUSE,
        ]) {
            expect(prompt).not.toMatch(MODEL);
        }
        // The command's source: no string literal names a model; comments may describe the built-ins.
        const source = fs.readFileSync(path.join(REPO_ROOT, "libs/portable-tools/src/implement.ts"), "utf8");
        const literals = source.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
        expect(literals.filter((l) => MODEL.test(l))).toEqual([]);
        const catalogue = fs.readFileSync(path.join(REPO_ROOT, "libs/delivery-config/src/keys.ts"), "utf8");
        const builtins = [...catalogue.matchAll(/builtin: "([^"]+)"/g)].map((m) => m[1]).filter((v) => MODEL.test(v));
        expect(builtins.sort()).toEqual(["opus", "sonnet"]);
    });

    it("checks every model value before any agent runs and before the branch exists (1099:G22)", async () => {
        for (const value of ["--yolo", "two words", ""]) {
            const r = await run(world({ models: { ...BUILT_INS, planning: { value, layer: "hub settings" } } }));
            expect(r.code).toBe(1);
            expect(r.err).toMatch(/stopped at preflight: the planning model .* from hub settings/);
            expect(r.sessions).toHaveLength(0);
            expect(r.log.some((l) => l.startsWith("branch "))).toBe(false);
        }
    });

    it("never lets the codex section reach a claude run or the reverse (1099:G22)", async () => {
        const h = harness(world());
        const asked: string[] = [];
        h.deps.modelSettings = (_root, which) => {
            asked.push(which);
            return which === "claude" ? BUILT_INS : { planning: { value: "gpt-x", layer: "repository settings" }, implementing: null, unknownKeys: [] };
        };
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: () => undefined });
        expect(code).toBe(0);
        expect(asked).toEqual(["claude"]);
        expect(h.sessions.every((s) => !s.args.includes("gpt-x"))).toBe(true);
    });
});

describe("the pull request body keeps its form (epic #1099, G26)", () => {
    it("opens the draft with the same intro, claims, close note and status markers as before (1099:G26)", async () => {
        const r = await run(world({ facts: { stories: [1, 2, 3], blockedBy: new Map() } }));
        expect(r.code).toBe(0);
        const first = r.bodies[0].split("\n");
        expect(first.slice(0, 7)).toEqual([
            "Implements the story sub-issues of #7, one commit per story in blocked-by order.",
            "",
            "Closes #1",
            "Closes #2",
            "Closes #3",
            "",
            "The epic itself closes through `nexus close`, not by merge.",
        ]);
        expect(r.bodies[0]).toContain(`${STATUS_OPEN}\n**Run status (\`nexus implement\`):** Stories built: #1; pending: #2, #3.\n<!-- /nexus:implement-epic-status -->`);
    });

    it("keeps every claim and exactly one status section through every rewrite, to the finished body (1099:G26)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged()] }));
        expect(r.code).toBe(0);
        for (const body of r.bodies) {
            expect(claimedStories(body, "o/r")).toEqual([1, 2]);
            expect(body.split(STATUS_OPEN)).toHaveLength(2);
        }
        expect(r.bodies[r.bodies.length - 1]).toMatch(/Run status \(`nexus implement`\):\*\* finished\./);
    });
});

describe("a later fix found in a story session", () => {
    it("tells a story session to fold a fix to an earlier story into its own one commit, which claims only its story (1099:G10)", () => {
        const prompt: string = storyPrompt(7, { story: 2, waitsOn: [1], last: true }, 40, "npm test", REF);
        expect(prompt).toMatch(/exactly one new commit/i);
        expect(prompt).toMatch(/fix you find to an earlier story goes in this story's one commit/i);
        expect(prompt).toMatch(/no other 'Closes', 'Fixes' or 'Resolves' line/i);
    });

    it("passes a follow-up commit with no Closes line after the story commits", () => {
        const commits: Commit[] = [
            { sha: "a".repeat(40), message: "feat: one\n\nCloses #1" },
            { sha: "b".repeat(40), message: "feat: two\n\nCloses #2" },
            { sha: "c".repeat(40), message: "fix: a later fix to story one" },
        ];
        expect(checkStoryCommits(commits, [1, 2], new Map(), "o/r")).toBeNull();
    });

    it("stops on a later fix that claims a story already committed", () => {
        const commits: Commit[] = [
            { sha: "a".repeat(40), message: "feat: one\n\nCloses #1" },
            { sha: "b".repeat(40), message: "feat: two\n\nCloses #2" },
            { sha: "c".repeat(40), message: "fix: a later fix to story one\n\nCloses #1" },
        ];
        expect(checkStoryCommits(commits, [1, 2], new Map(), "o/r")).toMatch(/story #1 is claimed by more than one commit/);
    });
});

describe("the story check's edges (epic #1099, stories #1100, #1102, #1103, #1104)", () => {
    const modelOf = (spec: SessionSpec): string | null => {
        const i = spec.args.indexOf("--model");
        return i === -1 ? null : spec.args[i + 1];
    };

    it("starts analyze with the slash command first and the resolved facts after it (1099:G2)", async () => {
        const r = await run(world());
        const analyze = promptText(sessionOf(r, "analyze"));
        expect(analyze).toMatch(/^\/nxs\.analyze --pr 5\n\nThe calling command resolved epic #7/);
        expect(analyze).toContain(EPIC_PATH);
        expect(analyze).toMatch(/decision record is issue #9 in o\/r/);
        expect(analyze).not.toMatch(/epic-resolve|Do not resolve/);
    });

    it("stops when a story session pushed the run branch itself, naming it and the reset to make (1099:G13)", async () => {
        const r = await run(world({ sessionPushes: [2] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #2: the session pushed nxs\/epic-7 itself: the remote copy is at sha2, not sha1/);
        expect(r.err).toMatch(/Reset the remote branch to sha1 by hand/);
        expect(r.pushed).toEqual(["sha1"]);
        expect(r.sessions.map(kindOf)).not.toContain("analyze");
    });

    it("refuses a story commit that also closes an issue that is not a live story (1099:G10)", async () => {
        const r = await run(world({ storyWork: { 1: { commits: [{ sha: "x1", message: "story 1\n\nCloses #1\nCloses #99\n" }] } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: commit x1 claims #1, #99, not #1/);
        expect(r.pushed).toEqual([]);
    });

    it("never tells a story in a dependency cycle that an unbuilt story is committed (1099:G5)", async () => {
        const r = await run(world({ facts: { stories: [1, 2], blockedBy: new Map([[1, [2]], [2, [1]]]) } }));
        const [first] = r.sessions.filter((x) => kindOf(x).startsWith("story")).map(promptText);
        expect(first).toMatch(/Story #1 waits on no other story/);
        expect(first).not.toMatch(/waits on #2/);
    });

    it("reports a model passed after -- as reaching analyze too (1099:G16, 1099:G18)", async () => {
        const r = await run(world(), { harnessArgs: ["--model", "haiku"] });
        expect(r.err).toMatch(/model for analyze: haiku \(from the arguments after --, which reach analyze too\)/);
        for (const a of r.sessions.filter((x) => kindOf(x) === "analyze")) expect(modelOf(a)).toBe("haiku");
    });

    it("names the layer of the setting a failed fix round ran on, even when both models share a value (1099:G16)", async () => {
        const models = { planning: { value: "same", layer: "hub settings" }, implementing: { value: "same", layer: "repository settings" }, unknownKeys: [] };
        const h = harness(world({ models, verdicts: [judged(finding("F1", "high")), judged()] }));
        const session = h.deps.session;
        h.deps.session = async (spec, line) => ({ ...(await session(spec, line)), exitCode: kindOf(spec) === "fix" ? 1 : 0 });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at fix \(round 1\): the stage failed: exit 1 \(model same, from hub settings\)/);
    });
});

describe("a retroactive story session builds one story (epic #1099, story #1102)", () => {
    it("never tells a retroactive story session to build every story (1099:G5)", async () => {
        const r = await run(world({ facts: { record: null, needsDesign: true }, finals: ["the plan"] }), { retroactive: true });
        for (const s of r.sessions.filter((x) => kindOf(x).startsWith("story"))) {
            expect(promptText(s)).not.toMatch(/every story|before the first story/i);
            expect(promptText(s)).toMatch(/Build to the epic's acceptance criteria, which bind/);
        }
    });
});

describe("the second fix round's edges (epic #1099, stories #1100, #1103)", () => {
    it("catches a session's own push even when the session also ended blocked (1099:G13)", async () => {
        const r = await run(world({ sessionPushes: [2], finals: ["done", `${BLOCKED_PREFIX} no access`], storyWork: { 2: { commits: [storyCommit(2, "half")] } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #2: the session pushed nxs\/epic-7 itself: the remote copy is at half, not sha1/);
    });

    it.each<[string, string, RegExp]>([
        ["a closing keyword in running text", "story 1\n\nThis also fixes #99 on the way.\n\nCloses #1\n", /also closes #99/],
        ["a closing line for another repository", "story 1\n\nCloses #1\nCloses other/repo#5\n", /also closes other\/repo#5/],
        ["an issue URL", "story 1\n\nResolves https://github.com/o/r/issues/42\n\nCloses #1\n", /also closes https:\/\/github\.com\/o\/r\/issues\/42/],
    ])("refuses a story commit that also closes something else through %s (1099:G10)", async (_name, message, reason) => {
        const r = await run(world({ storyWork: { 1: { commits: [{ sha: "c1", message }] } } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(reason);
        expect(r.pushed).toEqual([]);
    });

    it("accepts the story's own closing line in either form (1099:G10)", async () => {
        const r = await run(world({ storyWork: { 1: { commits: [{ sha: "q1", message: "story 1\n\nCloses o/r#1\n" }] } } }));
        expect(r.code).toBe(0);
    });

    it("writes the resolved epic in the preflight and again once the as-built record exists, never on the early re-read (1099:G2, 1099:G3)", async () => {
        const r = await run(world({ facts: { record: null, needsDesign: true }, finals: ["the plan"] }), { retroactive: true });
        expect(r.code).toBe(0);
        expect(r.log.filter((l) => l.startsWith("resolve-write"))).toEqual(["resolve-write true", "resolve-write false", "resolve-write true"]);
    });
});

describe("a Claude goal stays inside the harness's limit", () => {
    const GOAL_LIMIT = 4000;
    const noRecord: Partial<World> = { facts: { record: null, needsDesign: true } };
    const goals = (r: { launched: SessionSpec[] }): string[] => r.launched.map((s) => s.args[1]).filter((a) => a.startsWith("/goal "));
    const LONG_COMMAND = `PATH=${"/a/long/folder:".repeat(300)}$PATH pnpm test`;
    const manyItems = Array.from({ length: 40 }, (_, i) => finding(`F${i + 1}`, "high", { summary: "a long finding ".repeat(20) }));

    it("keeps every story and fix goal short, however long the test command, the page or the work list is", async () => {
        const r = await run(world({ comments: [comment(hldBody(), "2026-11-03T00:00:00Z")], verdicts: [judged(...manyItems), judged()] }), { testCommand: LONG_COMMAND });
        expect(r.code).toBe(0);
        expect(goals(r)).toHaveLength(3);
        for (const g of goals(r)) expect(g.length).toBeLessThan(GOAL_LIMIT / 2);
        expect(promptText(sessionOf(r, "fix"))).toContain("F40");
        expect(promptText(sessionOf(r, "story 1"))).toContain(LONG_COMMAND);
    });

    it("keeps the as-built goal short", async () => {
        const r = await run(world({ ...noRecord, finals: ["the plan"] }), { retroactive: true });
        expect(goals(r)).toHaveLength(3);
        for (const g of goals(r)) expect(g.length).toBeLessThan(GOAL_LIMIT / 2);
    });

    it("leaves in each goal every way its session may stop, and its turn cap", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged()] }));
        const [story, , fix] = goals(r);
        expect(story).toContain(BLOCKED_PREFIX);
        expect(story).toMatch(/Stop after 40 turns/);
        expect(fix).toContain(ESCALATION_PREFIX);
        expect(fix).toMatch(/Stop after 30 turns/);
    });

    it("writes the instructions beside the resolved epic, which git already ignores", async () => {
        const h = harness(world({ facts: { epicPath: "/r/.nexus/tmp/epic-7/implement-epic.md" } }));
        await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: () => undefined });
        expect(Object.keys(h.writes).length).toBeGreaterThan(0);
        for (const file of Object.keys(h.writes)) expect(path.dirname(file)).toBe(".nexus/tmp/epic-7");
    });

    it("stops before the session starts when its instructions cannot be written", async () => {
        const r = await run(world({ writeFails: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story #1: .*instructions could not be written.*EACCES/);
        expect(r.sessions).toHaveLength(0);
    });

    it("gives codex its whole text and writes no file", async () => {
        const r = await run(world(), { harness: "codex" });
        expect(r.writes).toEqual({});
        expect(promptText(r.launched[0])).toMatch(/Build only story #1/);
    });
});

describe("every analyze round after the first verdict runs in the scoped mode (epic #1151, story #1152, D1)", () => {
    const all = [storyCommit(1), storyCommit(2)];
    const resumed = (over: Partial<World> = {}): World => world({ local: "tip", existing: all, commits: all, openPr: 5, ...over });
    const analyzePrompts = (r: { sessions: SessionSpec[] }): string[] => r.sessions.filter((s) => kindOf(s) === "analyze").map(promptText);

    it("runs the analyze round after a fix round in the scoped mode, so it carries the open items of unchanged files (1151:G1)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high")), judged(finding("F2", "high")), judged()] }));
        expect(r.code).toBe(0);
        const [first, ...later] = analyzePrompts(r);
        expect(first).toMatch(/^\/nxs\.analyze --pr 5\n/);
        expect(later).toHaveLength(2);
        for (const p of later) expect(p).toMatch(/^\/nxs\.analyze --pr 5 --resolve\n/);
    });

    it("runs a re-run's first analyze round in the scoped mode when a trusted verdict is already on the pull request (1151:G2)", async () => {
        const r = await run(resumed({ priorVerdict: { judgments: judged(finding("F1", "high")) } }));
        expect(r.code).toBe(0);
        expect(analyzePrompts(r)[0]).toMatch(/^\/nxs\.analyze --pr 5 --resolve\n/);
    });

    it("runs a re-run's first analyze round in full when the pull request has no trusted verdict (1151:G2)", async () => {
        const r = await run(resumed());
        expect(analyzePrompts(r)[0]).toMatch(/^\/nxs\.analyze --pr 5\n/);
    });

    it("runs the first round in full when the verdict on the pull request carries no judgments to carry forward (1151:G2)", async () => {
        const r = await run(resumed({ priorVerdict: { judgments: null } }));
        expect(analyzePrompts(r)[0]).toMatch(/^\/nxs\.analyze --pr 5\n/);
    });

    it("leaves the full-or-scoped choice to analyze's scope, which judges in full after a record revision (1151:G3)", async () => {
        // The command only asks for the scoped mode; the scope decides from the stamped record digest.
        const j: Judgments = { ...judged(finding("F1", "high")), results: [], epicLevel: "skip" };
        const earlierVerdict = { head: "h1", at: "2026-12-01T00:00:00Z", stories: [1, 2], recordHash: "a".repeat(64), judgments: j };
        expect(decideAnswerMode(earlierVerdict, { head: "h2", stories: [1, 2], recordHash: "b".repeat(64), epicLevel: "skip" })).toEqual({ mode: "full", reason: "record-revised" });
        const r = await run(resumed({ priorVerdict: { judgments: j } }));
        expect(analyzePrompts(r)[0]).toContain("--resolve");
    });

    it("stops before any analyze round when the verdict already on the pull request cannot be read", async () => {
        const h = harness(resumed());
        h.deps.readVerdict = () => ({ ok: false, message: "gh-failed: HTTP 502" });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at analyze: .*HTTP 502/);
        expect(h.sessions.map(kindOf)).not.toContain("analyze");
    });
});

describe("the loop ends at analyze's own gate: no open Critical or High item (epic #1151, story #1153, D2)", () => {
    it("marks the pull request ready with Medium items open when no Critical or High item is and the head's test run passed (1151:G4, 1151:G20)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "medium"), finding("F2", "low"))] }));
        expect(r.code).toBe(0);
        expect(r.log[r.log.length - 1]).toBe("ready");
        expect(r.log.indexOf("ready")).toBeGreaterThan(r.log.lastIndexOf("test-run 5 npm test head0"));
        expect(r.bodies[r.bodies.length - 1]).toMatch(/finished\. .*no open Critical or High item/);
    });

    it("runs no fix round for Medium items and names them for the lead in the finished status (1151:G7)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "medium"), finding("F2", "medium"))] }));
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf)).toEqual(["story 1", "story 2", "analyze"]);
        expect(r.bodies[r.bodies.length - 1]).toMatch(/Medium items left for the lead: F1, F2/);
    });

    it("still fixes a High item open beside Medium items, then finishes once only Medium items are open (1151:G4, 1151:G5)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high"), finding("F2", "medium")), judged(finding("F2", "medium"))] }));
        expect(r.code).toBe(0);
        expect(r.sessions.map(kindOf)).toEqual(["story 1", "story 2", "analyze", "fix", "analyze"]);
        expect(r.log).toContain("ready");
    });

    it("counts a round that only changes Medium items as no progress (1151:G6, 1151:G23)", async () => {
        const r = await run(world({ verdicts: [judged(finding("F1", "high"), finding("F2", "medium")), judged(finding("F1", "high"), finding("F3", "medium"))] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/round 1 left the same items open: F1 \(high\)\./);
        expect(r.log).not.toContain("ready");
    });

    it("never marks the pull request ready on a verdict for another head than the pull request's (1151:G20)", async () => {
        const h = harness(world({ verdicts: [judged(finding("F1", "medium"))] }));
        const read = h.deps.readVerdict;
        h.deps.readVerdict = (...a) => {
            const v = read(...a);
            return v.ok && v.found ? { ...v, prHead: "elsewhere" } : v;
        };
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at finish: .*elsewhere/);
        expect(h.log).not.toContain("ready");
    });
});

describe("a fix round reads every record decision and guarantee that governs its change (epic #1151, story #1154, D3)", () => {
    const fixOf = async (): Promise<string> => promptText(sessionOf(await run(world({ verdicts: [judged(finding("F1", "high", { about: "D2" })), judged()] })), "fix"));

    it("tells the fixer to read every decision and guarantee that governs the code it changes, not only the one an item cites (1151:G8)", async () => {
        const fix = await fixOf();
        expect(fix).toMatch(/every decision \(D<n>\) and guarantee \(G<n>\) of the decision record that governs the code/);
        expect(fix).toMatch(/not only the ones an item cites/);
    });

    it("no longer tells the fixer to read only what an item cites (1151:G8)", async () => {
        const fix = await fixOf();
        expect(fix).not.toMatch(/Read only what an item cites/i);
        expect(fix).not.toMatch(/Do not read the epic or the decision record end to end/);
    });

    it("makes an item whose fix needs a choice between designs an escalation that changes no code (1151:G9)", async () => {
        const fix = await fixOf();
        expect(fix).toMatch(/escalation when its fix would make you choose between two viable designs/);
        expect(fix).toMatch(/decision stub/);
        expect(fix).toMatch(/change no code for an escalation/i);
    });

    it("keeps the record conflict and the architectural fix as escalations (1151:G9)", async () => {
        const fix = await fixOf();
        expect(fix).toMatch(/escalation when its fix would contradict a decision or guarantee the record states/);
        expect(fix).toMatch(/escalation when the fix is architectural/);
    });
});

describe("a fix round fixes the fixable items when one escalates (epic #1151, story #1155, D4)", () => {
    const three = judged(finding("F1", "high"), finding("F2", "high"), finding("F3", "critical"));
    const final = `F1 fixed\nF2 fixed\n${ESCALATION_PREFIX} F3 needs a choice between D2 and D4`;
    const pushes = (r: { log: string[] }): number => r.log.filter((l) => l === "push nxs/epic-7").length;

    it("tells the fixer to fix and commit every fixable item even when another item escalates (1151:G10)", async () => {
        const fix = promptText(sessionOf(await run(world({ verdicts: [three, judged()] })), "fix"));
        expect(fix).toMatch(/Fix and commit every fixable item even when another item is an escalation/);
        expect(fix).toMatch(/When every item is an escalation, change nothing and commit nothing/);
        expect(fix).not.toMatch(/If any item is an escalation, change nothing/);
    });

    it("lets the fix goal end with fixes committed and escalation lines both (1151:G10)", async () => {
        const r = await run(world({ verdicts: [three, judged()] }));
        const goal = r.launched.map((sp) => sp.args[1]).find((a) => a.includes("This is round")) ?? "";
        expect(goal).toMatch(/the fixes are committed, the full test suite passes, and the final message ends with one line per escalation/);
    });

    it("pushes the round's committed fixes, then stops naming the escalation, with no analyze or test run after it (1151:G10, 1151:G11)", async () => {
        const r = await run(world({ verdicts: [three], finals: ["done", "done", "done", final] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at fix \(round 1\): escalation.*F3 needs a choice between D2 and D4/);
        expect(r.err).toMatch(/fixes .* were committed and pushed/);
        // One push per story, one before review, one for the round's fixes.
        expect(pushes(r)).toBe(4);
        expect(r.log.indexOf("push nxs/epic-7", r.log.indexOf("session 3"))).toBeGreaterThan(r.log.indexOf("session 3"));
        expect(r.sessions.map(kindOf)).toEqual(["story 1", "story 2", "analyze", "fix"]);
        expect(r.log.filter((l) => l.startsWith("test-run"))).toHaveLength(1);
        expect(r.log).not.toContain("ready");
    });

    it("names every escalation with its reason in the stop report and the status section (1151:G11)", async () => {
        const two = `F1 fixed\n${ESCALATION_PREFIX} F2 contradicts G6\n${ESCALATION_PREFIX} F3 needs a choice between D2 and D4`;
        const r = await run(world({ verdicts: [three], finals: ["done", "done", "done", two] }));
        expect(r.err).toMatch(/F2 contradicts G6; F3 needs a choice between D2 and D4/);
        expect(r.bodies[r.bodies.length - 1]).toMatch(/stopped at fix \(round 1\)\. .*F2 contradicts G6; F3 needs a choice between D2 and D4/);
    });

    it("stops with no commit and no push when the round holds only escalations (1151:G12)", async () => {
        const r = await run(world({ verdicts: [three], finals: ["done", "done", "done", `${ESCALATION_PREFIX} F1 x\n${ESCALATION_PREFIX} F2 y\n${ESCALATION_PREFIX} F3 z`], fixCommitsNothing: [1] }));
        expect(r.code).toBe(1);
        expect(pushes(r)).toBe(3);
        expect(r.err).toMatch(/F1 x; F2 y; F3 z\. The round committed nothing, and nothing was pushed\./);
    });

    it("pushes nothing from a failed fix session and still names its escalations", async () => {
        const h = harness(world({ verdicts: [three], finals: ["done", "done", "done", final] }));
        const session = h.deps.session;
        h.deps.session = async (spec, line) => ({ ...(await session(spec, line)), exitCode: kindOf(spec) === "fix" ? 1 : 0 });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at fix \(round 1\): the stage failed: exit 1.*F3 needs a choice between D2 and D4/);
        expect(h.log.filter((l) => l === "push nxs/epic-7")).toHaveLength(3);
    });

    it("stops naming the push and the escalation when the round's fixes cannot be pushed", async () => {
        const h = harness(world({ verdicts: [three], finals: ["done", "done", "done", final] }));
        const push = h.deps.push;
        let n = 0;
        h.deps.push = (...a) => (++n === 4 ? { ok: false, message: "network is unreachable" } : push(...a));
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at push: network is unreachable.*F3 needs a choice between D2 and D4/);
    });
});

describe("the preflight runs the test command at the base commit, and a failure only in untouched files keeps the story (epic #1151, story #1156, D5)", () => {
    const failed = (name: string, file: string): TestCaseOutcome => ({ name, file, outcome: "failed" });
    const passed = (name: string, file: string): TestCaseOutcome => ({ name, file, outcome: "passed" });

    it("refuses before any agent session when the base commit fails the test command, and shows the failing result (1151:G13)", async () => {
        const r = await run(world({ localTestFails: ["base"], localReports: { base: [failed("flaky clock", "src/clock.spec.ts"), passed("fine", "src/a.spec.ts")] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: the test command `npm test` exited 1 at the base commit base/);
        expect(r.err).toMatch(/flaky clock \(src\/clock\.spec\.ts\)/);
        expect(r.err).not.toMatch(/fine \(src/);
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toHaveLength(0);
    });

    it("refuses a re-run whose fork point fails the test command, before any session (1151:G13)", async () => {
        const all = [storyCommit(1)];
        const r = await run(world({ local: "tip", existing: all, commits: all, localTestFails: ["fork"] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: .*at the base commit fork/);
        expect(r.sessions).toHaveLength(0);
    });

    it("runs the base test before the first session and continues on the run branch when it passes (1151:G14)", async () => {
        const r = await run(world());
        expect(r.code).toBe(0);
        const at = r.log.indexOf("local-test npm test base");
        expect(at).toBeGreaterThan(r.log.indexOf("detach base"));
        expect(r.log.indexOf("switch nxs/epic-7", at)).toBeGreaterThan(at);
        expect(r.log.indexOf("switch nxs/epic-7", at)).toBeLessThan(r.log.indexOf("session 0"));
        expect(kindOf(r.sessions[0])).toBe("story 1");
    });

    it("refuses when the base test leaves changes in the checkout (1151:G14)", async () => {
        const r = await run(world({ localTestDirties: ["base"] }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: .*left changes in the checkout at the base commit/);
        expect(r.sessions).toHaveLength(0);
    });

    it("keeps a story commit unpushed and stops for a re-check when it fails only in tests of files it did not change (1151:G15, 1151:G22)", async () => {
        const r = await run(world({ localTestFails: ["sha1"], localReports: { sha1: [failed("times out", "src/other.spec.ts")] }, commitFiles: { sha1: ["src/a.ts", "src/a.spec.ts"] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: .*times out \(src\/other\.spec\.ts\)/);
        expect(r.err).toMatch(/kept on the local nxs\/epic-7, unpushed/);
        expect(r.log.some((l) => l.startsWith("reject"))).toBe(false);
        expect(r.pushed).not.toContain("sha1");
        expect(r.sessions.map(kindOf)).toEqual(["story 1"]);
    });

    it.each<[string, Partial<World>]>([
        ["a failing test in a file the story changed", { localReports: { sha1: [failed("breaks", "src/a.spec.ts"), failed("times out", "src/other.spec.ts")] }, commitFiles: { sha1: ["src/a.spec.ts"] } }],
        ["no test report", { commitFiles: { sha1: ["src/a.ts"] } }],
        ["a failing test the report files under no file", { localReports: { sha1: [failed("anonymous", "")] } }],
        ["a report that names no failing test", { localReports: { sha1: [passed("fine", "src/x.spec.ts")] } }],
    ])("rejects the story as today on %s (1151:G16)", async (_name, over) => {
        const r = await run(world({ localTestFails: ["sha1"], ...over }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: the test command `npm test` exited 1 at commit sha1\./);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
        expect(r.pushed).not.toContain("sha1");
    });

    // A runner's own JUnit report, read the way the command reads it: each case is filed under what the report names.
    const reportOf = (xml: string): TestCaseOutcome[] => parseJunitReport(`<testsuites><testsuite>${xml}</testsuite></testsuites>`) ?? [];

    it.each<[string, string]>([
        ["a pytest report, which names a dotted module and class", '<testcase classname="tests.test_foo.TestFoo" name="test_bar"><failure/></testcase>'],
        ["a jest-junit report, which names the describe title", '<testcase classname="Foo computes bar" name="Foo computes bar returns 2"><failure/></testcase>'],
        ["a report that names a package path with no file", '<testcase classname="github.com/acme/app/foo" name="TestBar"><failure/></testcase>'],
    ])("rejects a story whose own test fails in %s (1151:G16)", async (_name, xml) => {
        const r = await run(world({ localTestFails: ["sha1"], localReports: { sha1: reportOf(xml) }, commitFiles: { sha1: ["foo.py", "tests/test_foo.py"] } }));
        expect(r.code).toBe(1);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
        expect(r.err).not.toMatch(/kept on the local/);
        expect(r.pushed).not.toContain("sha1");
    });

    it.each<[string, string]>([
        ["a classname that is the file's path, as vitest writes it", '<testcase classname="src/other.spec.ts" name="times out"><failure/></testcase>'],
        ["a file attribute beside a dotted classname, as pytest's xunit1 report writes it", '<testcase classname="tests.test_other.TestOther" file="tests/test_other.py" name="test_times_out"><failure/></testcase>'],
    ])("still keeps a story whose failing test is filed under an unchanged file by %s (1151:G15)", async (_name, xml) => {
        const r = await run(world({ localTestFails: ["sha1"], localReports: { sha1: reportOf(xml) }, commitFiles: { sha1: ["foo.py", "tests/test_foo.py", "src/a.ts"] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/kept on the local nxs\/epic-7, unpushed/);
        expect(r.log.some((l) => l.startsWith("reject"))).toBe(false);
    });

    it("rejects a story whose report files its failing test under a changed file by the file attribute (1151:G16)", async () => {
        const xml = '<testcase classname="tests.test_other.TestOther" file="tests/test_foo.py" name="test_bar"><failure/></testcase>';
        const r = await run(world({ localTestFails: ["sha1"], localReports: { sha1: reportOf(xml) }, commitFiles: { sha1: ["foo.py", "tests/test_foo.py"] } }));
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
    });

    it("rejects a story whose suite did not finish, whatever the report says (1151:G16)", async () => {
        const r = await run(world({ localTestHangs: ["sha1"], localReports: { sha1: [failed("times out", "src/other.spec.ts")] } }));
        expect(r.err).toMatch(/did not finish at commit sha1/);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
    });

    it("property: an untouched-file failure needs a failing test, each filed under a file the commit did not change (1151:G15, 1151:G16)", () => {
        let seed = 1156;
        const rand = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        const files = ["src/a.spec.ts", "src/b.spec.ts", "libs/x/src/c.spec.ts", "c.spec.ts", ""];
        for (let trial = 0; trial < 300; trial++) {
            const report = rand(5) === 0 ? null : Array.from({ length: rand(5) }, (_, i): TestCaseOutcome => ({ name: `t${i}`, file: files[rand(files.length)], outcome: rand(2) === 0 ? "failed" : "passed" }));
            const changed = files.filter((f) => f !== "" && rand(3) === 0);
            const got = untouchedFailure(report, changed);
            const failing = (report ?? []).filter((t) => t.outcome === "failed");
            const touches = (f: string): boolean => changed.some((c) => c === f || c.endsWith(`/${f}`) || f.endsWith(`/${c}`));
            const expected = report !== null && failing.length > 0 && failing.every((t) => t.file !== "" && !touches(t.file));
            expect(got !== null).toBe(expected);
            if (got !== null) expect(got).toEqual(failing);
        }
    });
});

describe("the command waits for the pushed head before every test run (epic #1151, story #1157, D6)", () => {
    const highThenClean = [judged(finding("F1", "high")), judged()];

    it("reads the pull request head until it is the pushed commit before every test run, the one after a fix round included (1151:G17)", async () => {
        const r = await run(world({ verdicts: highThenClean }));
        expect(r.code).toBe(0);
        for (const [h, n] of [["head0", 0], ["head1", 1]] as const) {
            const testRun = r.log.indexOf(`test-run 5 npm test ${h}`);
            const match = r.log.lastIndexOf(`pr-head ${h}`, testRun);
            const push = r.log.filter((l, i) => l === "push nxs/epic-7" && i < match).length;
            expect(match).toBeGreaterThan(-1);
            expect(match).toBeLessThan(testRun);
            // Two story pushes, the push before review, then one per fix round.
            expect(push).toBe(3 + n);
        }
    });

    it("starts the test run once GitHub reports the new head within the timeout, and the run does not stop (1151:G17)", async () => {
        const r = await run(world({ verdicts: highThenClean, prHeadLag: 2 }));
        expect(r.code).toBe(0);
        const testRun = r.log.indexOf("test-run 5 npm test head1");
        const fixAt = r.log.indexOf("session 3");
        const between = r.log.slice(fixAt, testRun);
        expect(between.filter((l) => l === "pr-head before-1")).toHaveLength(2);
        expect(between.filter((l) => l.startsWith("sleep "))).toHaveLength(2);
        expect(r.log).toContain("ready");
    });

    it("stops naming the pushed commit, the head GitHub reported and the timeout when the head never matches (1151:G18)", async () => {
        const r = await run(world({ prHeadNever: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/stopped at head-wait: .*pushed commit head0.*PR #5.*within 180 seconds.*reported stale/);
        expect(r.log.some((l) => l.startsWith("test-run"))).toBe(false);
        expect(r.sessions.map(kindOf)).not.toContain("analyze");
        expect(r.log).not.toContain("ready");
        const slept = r.log.filter((l) => l.startsWith("sleep ")).reduce((t, l) => t + Number(l.split(" ")[1]), 0);
        expect(slept).toBe(180000);
    });

    it("keeps waiting through a head read that fails, and names it when the timeout ends (1151:G18)", async () => {
        const h = harness(world());
        h.deps.prHead = () => ({ ok: false, message: "HTTP 502" });
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at head-wait: .*HTTP 502/);
    });
});

describe("a failing suite is run again before the run stops (epic #1257, story #1258)", () => {
    const bad = (name: string, file = "src/x.spec.ts"): TestCaseOutcome => ({ name, file, outcome: "failed" });
    const tests = (r: { log: string[] }, at: string): number => r.log.filter((l) => l === `local-test npm test ${at}`).length;
    const three = { stories: [1, 2, 3], blockedBy: new Map([[2, [1]], [3, [2]]]) };
    const ahead = (over: Partial<World> = {}): World => world({ local: "tip", remote: "sha1", ancestry: ["sha1<tip"], facts: three, existing: [storyCommit(1), storyCommit(2)], ...over });

    it("runs the suite again at the base commit and continues once a retry passes, naming the flaky test (1257:G1, 1257:G4)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("clock")], "pass"] } }));
        expect(r.code).toBe(0);
        expect(tests(r, "base")).toBe(2);
        expect(r.err).toMatch(/flaky: clock \(src\/x\.spec\.ts\)/);
    });

    it("starts no attempt after one passes, and stops after the third failure (1257:G1)", async () => {
        const second = await run(world({ localAttempts: { base: [[bad("a")], "pass"] } }));
        expect(tests(second, "base")).toBe(2);
        const third = await run(world({ localAttempts: { base: [[bad("a")], [bad("a")], "pass"] } }));
        expect(third.code).toBe(0);
        expect(tests(third, "base")).toBe(3);
        const never = await run(world({ localAttempts: { base: [[bad("a")]] } }));
        expect(never.code).toBe(1);
        expect(tests(never, "base")).toBe(3);
    });

    it("applies the same rule at an unpublished commit, at a story's commit and before an analyze round (1257:G1)", async () => {
        const resumed = await run(ahead({ localAttempts: { sha2: [[bad("a", "src/z.spec.ts")], "pass"] } }));
        expect(resumed.code).toBe(0);
        expect(tests(resumed, "sha2")).toBe(2);
        const story = await run(world({ localAttempts: { sha1: [[bad("a", "src/z.spec.ts")], "pass"] } }));
        expect(story.code).toBe(0);
        expect(tests(story, "sha1")).toBe(2);
        const analyze = await run(world({ testFails: [0], testFailing: { 0: [bad("a")] } }));
        expect(analyze.code).toBe(0);
        expect(analyze.log.filter((l) => l.startsWith("test-run"))).toHaveLength(2);
    });

    it("puts the checkout back to the tested commit before each retry, and stops saying so when it cannot (1257:G2)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("a")]] } }));
        expect(r.log.filter((l) => l === "restore base")).toHaveLength(2);
        const at = r.log.indexOf("local-test npm test base");
        expect(r.log.indexOf("restore base")).toBeGreaterThan(at);
        const stuck = await run(world({ localAttempts: { base: [[bad("a")], "pass"] }, restoreFails: true }));
        expect(stuck.code).toBe(1);
        expect(stuck.err).toMatch(/could not be put back to the tested commit/);
        expect(tests(stuck, "base")).toBe(1);
        expect(stuck.sessions).toHaveLength(0);
    });

    it("sets a story's commit aside when the checkout cannot be restored (1257:G2)", async () => {
        const r = await run(world({ localAttempts: { sha1: [[bad("a", "src/z.spec.ts")], "pass"] }, restoreFails: true }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/could not be put back/);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
    });

    it("does not retry a suite that cannot be run, a test run that refuses, or a result that cannot be posted (1257:G3)", async () => {
        const h = harness(world());
        const runTests = h.deps.runTests;
        let calls = 0;
        h.deps.runTests = (...a) => (++calls === 1 ? { ok: false, message: "spawn ENOENT" } : runTests(...a));
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(calls).toBe(1);
        expect(err.join("\n")).toMatch(/could not be run at the base commit/);

        const h2 = harness(world());
        let runs = 0;
        h2.deps.testRun = () => {
            runs++;
            return { ok: false, message: "nexus test-run refused" };
        };
        const code2 = await runImplementEpic(h2.deps, input(), { stdout: () => undefined, stderr: () => undefined });
        expect(code2).toBe(1);
        expect(runs).toBe(1);

        const posting = await run(world({ postFails: true }));
        expect(posting.code).toBe(1);
        expect(posting.log.filter((l) => l.startsWith("test-run"))).toHaveLength(1);
        expect(posting.err).toMatch(/could not be posted/);
    });

    it("names every test that failed earlier as flaky, and says so when an attempt named none (1257:G4)", async () => {
        const named = await run(world({ localAttempts: { base: [[bad("one"), bad("two", "src/y.spec.ts")], [bad("one")], "pass"] } }));
        expect(named.err).toMatch(/flaky: one \(src\/x\.spec\.ts\); two \(src\/y\.spec\.ts\)/);
        const silent = await run(world({ localAttempts: { base: ["hang", "pass"] } }));
        expect(silent.code).toBe(0);
        expect(silent.err).toMatch(/attempt 1 failed at the base commit base and named no failing test/);
    });

    it("continues at the base commit, before an analyze round and at a follow-up commit, whichever file the flake is in (1257:G5)", async () => {
        const base = await run(world({ localAttempts: { base: [[bad("a", "src/a.ts")], "pass"] }, commitFiles: { sha1: ["src/a.ts"] } }));
        expect(base.code).toBe(0);
        const analyze = await run(world({ testFails: [0], testFailing: { 0: [bad("a", "src/a.ts")] } }));
        expect(analyze.code).toBe(0);
        const tidy = { sha: "f3", message: "tidy up\n" };
        const all = [storyCommit(1), storyCommit(2), tidy];
        const follow = await run(ahead({ existing: all, commits: all, localAttempts: { f3: [[bad("a", "src/a.ts")], "pass"] } }));
        expect(follow.code).toBe(0);
        expect(follow.err).toMatch(/flaky: a \(src\/a\.ts\)/);
    });

    it("stops naming the tests that failed in all three attempts as a real failure (1257:G6)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("keep"), bad("x1")], [bad("keep"), bad("x2")], [bad("keep")]] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/Real failure: keep \(src\/x\.spec\.ts\) failed in all 3 attempts/);
        expect(r.err).not.toMatch(/unstable/);
    });

    it("says the environment is unstable when every attempt names tests and none failed every time (1257:G7)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("a")], [bad("b")], [bad("c")]] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/environment is unstable/);
        expect(r.err).toMatch(/attempt 1: a .*attempt 2: b .*attempt 3: c /);
    });

    it("tells two tests with one name in different files apart (1257:G7)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("same", "src/a.spec.ts")], [bad("same", "src/b.spec.ts")], [bad("same", "src/c.spec.ts")]] } }));
        expect(r.err).toMatch(/environment is unstable/);
    });

    it("reports a real failure when any of three failed attempts names no test, or did not finish (1257:G8)", async () => {
        const none = await run(world({ localAttempts: { base: [[bad("a")], [], [bad("a")]] } }));
        expect(none.code).toBe(1);
        expect(none.err).toMatch(/Real failure: attempt 2 named no failing test/);
        const unreadable = await run(world({ localAttempts: { base: [[bad("a")], null, [bad("b")]] } }));
        expect(unreadable.err).toMatch(/Real failure: attempt 2 named no failing test/);
        const hung = await run(world({ localAttempts: { base: [[bad("a")], [bad("a")], "hang"] } }));
        expect(hung.err).toMatch(/Real failure: attempt 3 named no failing test/);
        expect(hung.err).not.toMatch(/unstable/);
    });

    it("sorts any three failed attempts by the same rule, as a property (1257:G6, 1257:G7, 1257:G8)", () => {
        let seed = 1257;
        const next = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return Math.floor(seed / 65536) % n;
        };
        const names = ["a", "b", "c", "d"];
        const files = ["src/a.spec.ts", "src/b.spec.ts"];
        for (let round = 0; round < 500; round++) {
            const attempts = [0, 1, 2].map(() => {
                if (next(5) === 0) return failedAttempt(next(2) === 0 ? null : 1, next(2) === 0 ? null : []);
                const list: TestCaseOutcome[] = [];
                for (const n of names) if (next(2) === 0) list.push({ name: n, file: files[next(2)], outcome: "failed" });
                return failedAttempt(next(8) === 0 ? null : 1, list);
            });
            const ending = classifyFailures(attempts);
            const inAll = attempts[0].failing.filter((t) => attempts.every((a) => a.failing.some((u) => u.name === t.name && u.file === t.file)));
            if (attempts.some((a) => !a.named)) expect(ending.kind).toBe("unnamed");
            else if (inAll.length > 0) {
                expect(ending.kind).toBe("real");
                if (ending.kind === "real") expect(ending.tests).toEqual(inAll);
            } else expect(ending.kind).toBe("unstable");
            expect(endingText(ending)).not.toBe("");
        }
    });

    it("keeps a failed story's commit only when every attempt names its tests, all in files it did not change (1257:G12)", async () => {
        const out = await run(world({ localAttempts: { sha1: [[bad("a", "src/other.spec.ts")], [bad("b", "src/other.spec.ts")], [bad("a", "src/other.spec.ts")]] }, commitFiles: { sha1: ["src/a.ts"] } }));
        expect(out.code).toBe(1);
        expect(out.err).toMatch(/kept on the local nxs\/epic-7, unpushed/);
        expect(out.log.some((l) => l.startsWith("reject"))).toBe(false);
        const own = await run(world({ localAttempts: { sha1: [[bad("a", "src/other.spec.ts")], [bad("b", "src/a.spec.ts")], [bad("a", "src/other.spec.ts")]] }, commitFiles: { sha1: ["src/a.ts", "src/a.spec.ts"] } }));
        expect(own.log.some((l) => l.startsWith("reject"))).toBe(true);
    });

    it("moves the branch back and names the local reference for every other failed story check (1257:G13)", async () => {
        const unnamed = await run(world({ localAttempts: { sha1: [[bad("a", "src/other.spec.ts")], "hang", [bad("a", "src/other.spec.ts")]] }, commitFiles: { sha1: ["src/a.ts"] } }));
        expect(unnamed.code).toBe(1);
        expect(unnamed.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
        expect(unnamed.err).toContain(rejectedRef(7, 1));
        expect(unnamed.pushed).toEqual([]);
    });

    it("posts one result per analyze round, from the last attempt (1257:G14)", async () => {
        const flaky = await run(world({ testFails: [0], testFailing: { 0: [bad("a")] } }));
        expect(flaky.log.filter((l) => l.startsWith("post-result"))).toEqual(["post-result 5 result1"]);
        const failing = await run(world({ testFails: [0, 1, 2] }));
        expect(failing.log.filter((l) => l.startsWith("post-result"))).toEqual(["post-result 5 result2"]);
        expect(failing.code).toBe(1);
    });

    it("pushes no story commit before it passes the story check (1257:G16)", async () => {
        const r = await run(world({ localAttempts: { sha1: [[bad("a")]] } }));
        expect(r.code).toBe(1);
        expect(r.pushed).toEqual([]);
        const retried = await run(world({ localAttempts: { sha1: [[bad("a", "src/z.spec.ts")], "pass"] } }));
        expect(retried.log.indexOf("push nxs/epic-7")).toBeGreaterThan(retried.log.lastIndexOf("local-test npm test sha1"));
    });

    it("sets an unpublished story commit aside and leaves the branch for a failing follow-up commit (1257:G17)", async () => {
        const story = await run(ahead({ localAttempts: { sha2: [[bad("a")]] } }));
        expect(story.log).toContain("reject nxs/epic-7 sha1 refs/nexus/rejected/epic-7/story-2");
        expect(tests(story, "sha2")).toBe(3);
        const tidy = { sha: "f3", message: "tidy up\n" };
        const all = [storyCommit(1), storyCommit(2), tidy];
        const follow = await run(ahead({ existing: all, commits: all, localAttempts: { f3: [[bad("a")]] } }));
        expect(follow.code).toBe(1);
        expect(follow.log.some((l) => l.startsWith("reject"))).toBe(false);
        expect(follow.err).toMatch(/left as it was/);
    });

    it("marks the pull request ready only with a passing result for the newest head, also after a retry (1257:G18)", async () => {
        const stuck = await run(world({ testFails: [0, 1, 2] }));
        expect(stuck.log).not.toContain("ready");
        const retried = await run(world({ testFails: [0], testFailing: { 0: [bad("a")] } }));
        expect(retried.code).toBe(0);
        expect(retried.log).toContain("ready");
    });

    it("stops before any agent session when the base commit fails all three attempts (1257:G19)", async () => {
        const r = await run(world({ localTestFails: ["base"] }));
        expect(r.code).toBe(1);
        expect(r.sessions).toHaveLength(0);
        expect(tests(r, "base")).toBe(3);
    });

    it("still stops when a passing suite leaves changes in the checkout at the base or an unpublished commit (1257:G20)", async () => {
        const base = await run(world({ localTestDirties: ["base"] }));
        expect(base.code).toBe(1);
        expect(base.err).toMatch(/left changes in the checkout at the base commit/);
        const resumed = await run(ahead({ localTestDirties: ["sha2"] }));
        expect(resumed.code).toBe(1);
        expect(resumed.err).toMatch(/left changes in the checkout at commit sha2/);
    });

    it("names the flaky tests in one line of the status section once the pull request exists, and keeps it (1257:G21)", async () => {
        const r = await run(world({ localAttempts: { base: [[bad("clock")], "pass"] }, finals: [] }));
        expect(r.code).toBe(0);
        const lines = (b: string): string[] => b.split("\n").filter((l) => l.startsWith(FLAKY_PREFIX));
        expect(lines(r.bodies[0])).toHaveLength(1);
        expect(lines(r.bodies[0])[0]).toMatch(/clock \(src\/x\.spec\.ts\) at the base commit base, base/);
        for (const b of r.bodies) expect(lines(b)).toHaveLength(1);
        expect(lines(r.bodies[r.bodies.length - 1])[0]).toMatch(/clock/);
    });

    it("writes a flake excused after the pull request opened, and adds to a line a re-run finds (1257:G21)", async () => {
        const prior = `Implements.\n\n${statusSection("stopped.", ["old (src/o.spec.ts) at commit sha9, sha9"])}\n`;
        const r = await run(world({ openPr: 5, priorBody: prior, testFails: [0], testFailing: { 0: [bad("late")] } }));
        expect(r.code).toBe(0);
        const last = r.bodies[r.bodies.length - 1];
        expect(last).toMatch(/old \(src\/o\.spec\.ts\) at commit sha9, sha9; late \(src\/x\.spec\.ts\)/);
        expect(last.split("\n").filter((l) => l.startsWith(FLAKY_PREFIX))).toHaveLength(1);
    });
});

describe("a flaky test in the story's own files fails the story (epic #1257, story #1259)", () => {
    const bad = (name: string, file = "src/x.spec.ts"): TestCaseOutcome => ({ name, file, outcome: "failed" });
    const flakyIn = (file: string): World => world({ localAttempts: { sha1: [[bad("clock", file)], "pass"] }, commitFiles: { sha1: ["src/a.ts", "src/a.spec.ts"] } });
    const three = { stories: [1, 2, 3], blockedBy: new Map([[2, [1]], [3, [2]]]) };
    const ahead = (over: Partial<World> = {}): World => world({ local: "tip", remote: "sha1", ancestry: ["sha1<tip"], facts: three, existing: [storyCommit(1), storyCommit(2)], ...over });

    it("fails the story check naming the flaky test when it is in a file the commit changed, right after the story is built (1257:G9)", async () => {
        const r = await run(flakyIn("src/a.spec.ts"));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/clock/);
        expect(r.err).toMatch(/flaky/);
        expect(r.pushed).toEqual([]);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
    });

    it("fails the check of an unpublished story commit on a resumed run the same way (1257:G9)", async () => {
        const r = await run(ahead({ localAttempts: { sha2: [[bad("clock", "src/b.spec.ts")], "pass"] }, commitFiles: { sha2: ["src/b.spec.ts"] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/clock.*flaky|flaky.*clock/);
        expect(r.log).toContain("reject nxs/epic-7 sha1 refs/nexus/rejected/epic-7/story-2");
    });

    it("passes the suite part of the check when every earlier failure is in a file the commit did not change (1257:G10)", async () => {
        const r = await run(flakyIn("src/other.spec.ts"));
        expect(r.code).toBe(0);
        expect(r.err).toMatch(/flaky: clock/);
        expect(r.log.some((l) => l.startsWith("reject"))).toBe(false);
        const resumed = await run(ahead({ localAttempts: { sha2: [[bad("clock", "src/other.spec.ts")], "pass"] }, commitFiles: { sha2: ["src/b.spec.ts"] } }));
        expect(resumed.code).toBe(0);
    });

    it("fails the check saying why when an earlier failure cannot be traced to a file (1257:G11)", async () => {
        const r = await run(flakyIn("Some describe title"));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/cannot be traced to a file/);
        expect(r.log).toContain(`reject nxs/epic-7 base ${rejectedRef(7, 1)}`);
    });

    it("fails the check saying why when an earlier attempt named no failing test (1257:G11)", async () => {
        const r = await run(world({ localAttempts: { sha1: ["hang", "pass"] }, commitFiles: { sha1: ["src/a.ts"] } }));
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/named no failing test/);
    });

    it("does not hold a follow-up commit that claims no story to the rule (1257:G5, 1257:G9)", async () => {
        const tidy = { sha: "f3", message: "tidy up\n" };
        const all = [storyCommit(1), storyCommit(2), tidy];
        const r = await run(ahead({ existing: all, commits: all, localAttempts: { f3: [[bad("clock", "src/f.spec.ts")], "pass"] }, commitFiles: { f3: ["src/f.spec.ts"] } }));
        expect(r.code).toBe(0);
    });

    it("property: the story check passes exactly when every earlier failure is a named, traced test in an unchanged file (1257:G9, 1257:G10, 1257:G11)", () => {
        let seed = 1259;
        const rand = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        const files = ["src/a.spec.ts", "src/b.spec.ts", "libs/x/src/c.spec.ts", "Some title", ""];
        for (let trial = 0; trial < 300; trial++) {
            const attempts = Array.from({ length: 1 + rand(2) }, () =>
                failedAttempt(rand(6) === 0 ? null : 1, Array.from({ length: rand(3) }, (_, i): TestCaseOutcome => ({ name: `t${i}`, file: files[rand(files.length)], outcome: "failed" }))),
            );
            const changed = files.filter((f) => f !== "" && f !== "Some title" && rand(3) === 0);
            const got = flakyStoryFailure(attempts, changed);
            const tests = attempts.flatMap((a) => a.failing);
            const touches = (f: string): boolean => changed.some((c) => c === f || c.endsWith(`/${f}`) || f.endsWith(`/${c}`));
            const ok = attempts.every((a) => a.named) && tests.every((t) => /\.ts$/.test(t.file) && !touches(t.file));
            expect(got === null).toBe(ok);
        }
    });
});

describe("implement asks for no named test for a guarantee the record marks as UI, I/O or timing (epic #1272, story #1274, D4)", () => {
    const recordBody = (marks: Record<string, string>): string =>
        [
            "# Decision Record: X",
            "",
            "## Guarantees",
            "",
            "### Group",
            "",
            ...["G1", "G2", "G3"].map((id) => `- ${id}. A guarantee text. ${marks[id] ?? ""} Serves: none. (D1)`),
            "",
            "## Design rationale and mechanism",
            "",
        ].join("\n");
    const marked = ["G2"];
    const story = (noTest: readonly string[], last = false): string => storyPrompt(1272, { story: 1, waitsOn: [], last }, 40, "npm test", REF, null, null, noTest);

    it("leaves a marked guarantee out of the story session's named-test instruction and says to add no slow test for it (1272:G9)", () => {
        const prompt = story(marked);
        expect(prompt).toMatch(/every guarantee of the record except G2/);
        expect(prompt).toMatch(/write no test named after it/);
        expect(prompt).toMatch(/no slow, end-to-end or timing-dependent test/);
    });

    it("tells a story session, the sweep and a fix round to carry a Go tag in a subtest name, never only in a comment (1272:G19)", () => {
        for (const prompt of [story([]), story([], true), fixPrompt(1272, 1, 3, [], "npm test", 20, REF)]) {
            expect(prompt).toMatch(/Go/);
            expect(prompt).toMatch(/subtest/);
            expect(prompt).toMatch(/never only in a comment/);
        }
    });

    it("leaves a marked guarantee out of the last story's sweep and a fix round (1272:G9)", () => {
        expect(story(marked, true)).toMatch(/still has no named test on this branch, except G2/);
        const fix = fixPrompt(1272, 1, 3, [], "npm test", 20, REF, ["G2", "G3"]);
        expect(fix).toMatch(/every guarantee of the record except G2, G3/);
        expect(fix).toMatch(/no slow, end-to-end or timing-dependent test/);
    });

    it("still asks for a named test for every guarantee when none is marked, in every prompt that carries the rule (1272:G10)", () => {
        for (const prompt of [story([]), story([], true), fixPrompt(1272, 1, 3, [], "npm test", 20, REF)]) {
            expect(prompt).toMatch(/For every guarantee of the record, including those under 'Existing behaviour to preserve', write at least one test/);
            expect(prompt).not.toMatch(/except G\d/);
            expect(prompt).not.toMatch(/No named test/);
        }
    });

    it("gives a story session and a fix round the same named-test text, so a marked record changes both alike (1272:G10, 1272:G12)", () => {
        const rule = (p: string): string => /Name tests after[\s\S]*?(?:analyze reads the code for it\.|Add no dependency to write these tests\.)/.exec(p)?.[0] ?? "";
        expect(rule(story(marked))).not.toBe("");
        expect(rule(story(marked))).toBe(rule(fixPrompt(1272, 1, 3, [], "npm test", 20, REF, marked)));
    });

    it("sends the same story-session text to Claude Code and Codex (1272:G12)", async () => {
        const w = world({ asBuilt: { state: "CLOSED", stateReason: "COMPLETED", body: recordBody({ G2: "No named test: timing." }) } });
        const claude = await run(w);
        const prompts = claude.sessions.filter((s) => kindOf(s).startsWith("story")).map(promptText);
        expect(prompts.length).toBeGreaterThan(0);
        for (const p of prompts) expect(p).toMatch(/except G2/);
        const codex = await run(world({ asBuilt: { state: "CLOSED", stateReason: "COMPLETED", body: recordBody({ G2: "No named test: timing." }) } }), { harness: "codex" });
        const codexPrompts = codex.sessions.filter((s) => kindOf(s).startsWith("story")).map(promptText);
        expect(codexPrompts.map((p) => /except G2/.test(p))).toEqual(codexPrompts.map(() => true));
    });

    it("reads the marks from the approved record for story sessions and fix rounds alike (1272:G9)", async () => {
        const w = world({ verdicts: [judged(finding("F1", "high")), judged()], asBuilt: { state: "CLOSED", stateReason: "COMPLETED", body: recordBody({ G3: "No named test: I/O." }) } });
        const r = await run(w);
        const fix = r.sessions.find((s) => kindOf(s) === "fix");
        expect(fix).toBeDefined();
        expect(promptText(fix as SessionSpec)).toMatch(/except G3/);
        for (const s of r.sessions.filter((x) => kindOf(x).startsWith("story"))) expect(promptText(s)).toMatch(/except G3/);
    });

    it("keeps the named-test instruction for every guarantee when the record is unreadable or has no marks (1272:G10)", async () => {
        for (const asBuilt of [null, { state: "CLOSED", stateReason: "COMPLETED", body: recordBody({}) }]) {
            const r = await run(world({ asBuilt }));
            for (const s of r.sessions.filter((x) => kindOf(x).startsWith("story"))) expect(promptText(s)).not.toMatch(/except G\d/);
        }
    });
});

describe("a fix round's work list", () => {
    it("names the criterion that asked for a departure, so the round does not fix it by breaking the criterion", () => {
        const item = { id: "DV1", kind: "departure" as const, found: true, severity: "high" as const, departsFrom: "picker page, invariant 1", summary: "hides some", files: ["a.ts"], stub: null, supersedes: null, answer: null, rule: { kind: "invariant" as const, text: "Lists every repository." }, askedBy: { criterion: "2:AC3", text: "it is not listed" } };
        const prompt = fixPrompt(7, 1, 3, [item], "npm test", 20, REF);
        expect(prompt).toContain("2:AC3");
        expect(prompt).toContain("it is not listed");
        expect(prompt).toContain("Lists every repository.");
    });
});

describe("an environment problem at a suite point stops the run without retries and keeps the work", () => {
    const MESSAGE = "Environment problem: /w has only 1 MiB free.";
    const broken = { ok: false as const, message: MESSAGE, environment: { ran: true } };

    /** A run whose local suite hits an environment problem at commit `at`. */
    async function runAt(at: string, w: World) {
        const h = harness(w);
        const runTests = h.deps.runTests;
        let hits = 0;
        h.deps.runTests = (cwd, command) => {
            const inner = runTests(cwd, command);
            if (h.log[h.log.length - 1] !== `local-test ${command} ${at}`) return inner;
            hits++;
            return broken;
        };
        const out: string[] = [];
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: (l) => out.push(l), stderr: (l) => err.push(l) });
        return { ...h, code, hits, err: err.join("\n"), out: out.join("\n") };
    }

    it("stops in the preflight at the base commit, before any session", async () => {
        const r = await runAt("base", world());
        expect(r.code).toBe(1);
        expect(r.hits).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: .*at the base commit base.*Environment problem/);
        expect(r.err).not.toMatch(/Real failure/);
        expect(r.sessions).toHaveLength(0);
        expect(r.log).toContain("restore base");
        expect(r.log).toContain("switch nxs/epic-7");
    });

    it("keeps a story's commit on the local branch, unpushed, for a re-check", async () => {
        const r = await runAt("sha1", world());
        expect(r.code).toBe(1);
        expect(r.hits).toBe(1);
        expect(r.err).toMatch(/stopped at story-commit-check: .*Environment problem/);
        expect(r.err).toMatch(/kept on the local nxs\/epic-7, unpushed/);
        expect(r.err).not.toMatch(/Real failure/);
        expect(r.log.some((l) => l.startsWith("reject"))).toBe(false);
        expect(r.log).toContain("restore sha1");
        expect(r.pushed).toHaveLength(0);
    });

    it("leaves a resumed branch as it was when its unpublished commit cannot be checked", async () => {
        const all = [storyCommit(1)];
        const r = await runAt("sha1", world({ local: "sha1", existing: all, commits: all }));
        expect(r.code).toBe(1);
        expect(r.hits).toBe(1);
        expect(r.err).toMatch(/stopped at preflight: .*Environment problem/);
        expect(r.err).toMatch(/nxs\/epic-7 was left as it was/);
        expect(r.err).not.toMatch(/Real failure|rejected/);
        expect(r.log.some((l) => l.startsWith("reject"))).toBe(false);
        expect(r.log[r.log.length - 1]).not.toMatch(/^local-test/);
        expect(r.log).toContain("switch nxs/epic-7");
        expect(r.sessions).toHaveLength(0);
        expect(r.pushed).toHaveLength(0);
    });

    it("stops at the pull request head without posting a result", async () => {
        const h = harness(world());
        let runs = 0;
        h.deps.testRun = () => {
            runs++;
            return broken;
        };
        const err: string[] = [];
        const code = await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(1);
        expect(runs).toBe(1);
        expect(err.join("\n")).toMatch(/stopped at test-run: .*Environment problem.*No result was posted/);
        expect(err.join("\n")).not.toMatch(/Real failure/);
        expect(h.log.some((l) => l.startsWith("post-result"))).toBe(false);
        expect(h.log).not.toContain("ready");
    });

    it("does not clear the checkout when the command never ran", async () => {
        const h = harness(world());
        h.deps.testRun = () => ({ ok: false, message: MESSAGE, environment: { ran: false } });
        await runImplementEpic(h.deps, input(), { stdout: () => undefined, stderr: () => undefined });
        expect(h.log.some((l) => l.startsWith("restore"))).toBe(false);
    });
});
