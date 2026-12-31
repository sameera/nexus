import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { writeTrialPrograms } from "./bin-programs.js";
import { completionReportReasons, resultReasons, type CompletionReportState } from "./completion-report.js";
import { readCounts, type TrialCounts } from "./counts.js";
import { classifyEnding, type OutsideCause } from "./ending.js";
import { describeFailure, failure, graderFailure, type Failure } from "./failures.js";
import { readFilesRead, type FileRead } from "./files-read.js";
import { snapshotDrafts } from "./draft-snapshot.js";
import { diffFingerprints, takeFingerprint, type BoundaryRoots } from "./boundary.js";
import { githubReasons, type CannedTable } from "./fake-gh.js";
import { copyFixtures, fixtureProblems, type TrialFixtures } from "./fixtures.js";
import { createGate, type AskedQuestion, type Gate, type GateScript } from "./gate.js";
import type { Grader, TrialRecords } from "./graders.js";
import { appendJournal, readJournal } from "./journal.js";
import { gradeTrial, type GraderQueryFn, type ModelGrade } from "./model-grade.js";
import { GRADER_MODEL, TRIAL_MODEL } from "./models.js";
import { decideToolUse, type Decision } from "./permission.js";
import { sdkGraderQuery, sdkQuery } from "./sdk-query.js";
import { createTrialFolder, resolveTrialsRoot, TRIAL_BRANCH, type TrialFolder } from "./trial-folder.js";
import { buildTrialEnv, requireCredential, type TrialCredential } from "./trial-env.js";

export interface TrialTask {
    name: string;
    /** The stage invocation, such as `/nxs.epic <intent>`. */
    invocation: string;
    /** Files put into the scratch repository before the stage starts, by relative path. */
    seed: Record<string, string>;
    /** Files copied beside the inline seed; one the task's definition does not hold fails the trial. */
    fixtures?: TrialFixtures;
    /** The ordered stops the task expects; each question is answered from it. */
    gate?: GateScript;
    /** The canned answers for GitHub; a call with no matching answer fails the trial. */
    github?: CannedTable;
    /** When true, the stage's final message must be a completion report, or the trial fails. */
    expectsCompletionReport?: boolean;
    /**
     * False when the run owes no completion report by design: it ends at a stop that wrote nothing
     * (nxs-run-discipline §3). Every other run owes one, and a missing one is recorded without failing it.
     */
    owesCompletionReport?: false;
    /** The assertions applied to the finished trial's records; each reason one returns fails the trial. */
    graders?: Grader[];
    /** Assertions on how the run ended; when a refused question ended it, what they report only follows from that. */
    outcomeGraders?: Grader[];
    /** The one check that tests what a target task's behaviour change changes. */
    changedBehaviour?: ChangedBehaviour;
}

export interface ChangedBehaviour {
    check: string;
    /** Recognises a refused question as this check's failure, saying why; the gate check then does not count it. */
    claimsRefusal?: (asked: AskedQuestion[], answered: AskedQuestion[][]) => string | undefined;
}

/** A task of the target suite states what changes and why today's stage fails it. */
export interface TargetTask extends TrialTask {
    changedBehaviour: ChangedBehaviour & { behaviour: string; failsToday: string };
}

export interface TrialQueryOptions {
    cwd: string;
    env: Record<string, string>;
    settingSources: string[];
    permissionMode: string;
    systemPrompt: { type: "preset"; preset: string };
    canUseTool: (tool: string, input: Record<string, unknown>) => Promise<Decision>;
    abortController: AbortController;
    model?: string;
    /** Keeps the agents' whole conversation in the transcript. */
    forwardSubagentText: boolean;
}

export type QueryFn = (params: { prompt: string; options: TrialQueryOptions }) => AsyncIterable<unknown>;

export interface TrialOptions {
    task: TrialTask;
    /** The maintainer's checkout; Nexus is installed from it as pointers. */
    checkout: string;
    /** The maintainer's environment; only the credential is read from it. */
    env: Record<string, string | undefined>;
    trialsRoot?: string;
    query?: QueryFn;
    /** The grading model's call. A stand-in stage with none of its own gets no real one. */
    graderQuery?: GraderQueryFn;
    model?: string;
    /** The time limit; a run past it ends as a named failure. */
    timeoutMs?: number;
    /** What the before-and-after comparison covers. Defaults to the checkout and the install location. */
    boundary?: BoundaryRoots;
    /** Called with the saved result once the stage has ended, before the grading call; its grade is still missing. */
    onEnded?: (result: TrialResult) => void;
}

export interface TrialResult {
    /** `error` when an outside cause ended the trial, which says nothing about the stage. */
    verdict: "pass" | "fail" | "error";
    reasons: string[];
    failures: Failure[];
    error?: OutsideCause;
    counts: TrialCounts;
    /** Never part of the verdict. Absent when it is not known, or when the run owes no report. */
    completionReport?: CompletionReportState;
    filesRead: FileRead[] | null;
    model: string;
    graderModel: string;
    /** The model's grade of the story bodies filed, recorded beside the verdict and never part of it. */
    modelGrade: ModelGrade;
    folder: TrialFolder;
}

const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;

function git(cwd: string, args: string[], env: Record<string, string>): void {
    const run = spawnSync("git", args, { cwd, env, encoding: "utf8" });
    if (run.status !== 0) {
        throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`);
    }
}

function prepareRepository(folder: TrialFolder, task: TrialTask, env: Record<string, string>): void {
    git(folder.repo, ["init", "-q", "-b", TRIAL_BRANCH], env);
    for (const [rel, content] of Object.entries(task.seed)) {
        const file: string = path.join(folder.repo, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }
    if (task.fixtures !== undefined) {
        copyFixtures(task.fixtures, folder.repo);
    }
    git(folder.repo, ["add", "-A"], env);
    git(folder.repo, ["-c", "user.name=trial", "-c", "user.email=trial@example.invalid", "commit", "-q", "--allow-empty", "-m", "seed"], env);
}

function installFromCheckout(folder: TrialFolder, checkout: string, env: Record<string, string>): void {
    const run = spawnSync(path.join(checkout, "node_modules", ".bin", "tsx"), [path.join(checkout, "libs", "portable-tools", "src", "nexus-cli.ts"), "install", "--from-checkout", checkout], {
        cwd: folder.repo,
        env,
        encoding: "utf8",
    });
    if (run.status !== 0) {
        throw new Error(`installing Nexus from the checkout failed: ${run.stderr || run.stdout}`);
    }
}

/** Run one trial of one task. Never reuses or deletes a trial folder. */
export async function runTrial(opts: TrialOptions): Promise<TrialResult> {
    const credential: TrialCredential = requireCredential(opts.env);
    const boundary: BoundaryRoots = opts.boundary ?? defaultBoundary(opts);
    const before = takeFingerprint(boundary);
    const requested: string = opts.model ?? TRIAL_MODEL;

    const folder: TrialFolder = createTrialFolder({ root: opts.trialsRoot ?? resolveTrialsRoot(), taskName: opts.task.name });
    const unseedable: string[] = opts.task.fixtures !== undefined ? fixtureProblems(opts.task.fixtures, folder.repo) : [];
    if (unseedable.length > 0) {
        return recordResult(folder, opts.task.name, { failures: unseedable.map((r: string) => failure("seed", r)), messages: [], model: requested });
    }
    const programs = writeTrialPrograms(folder.dir, opts.checkout, { routes: opts.task.github ?? [], journal: folder.journal });
    const env: Record<string, string> = buildTrialEnv({ home: folder.home, config: folder.config, credential, ...programs });

    try {
        prepareRepository(folder, opts.task, env);
        installFromCheckout(folder, opts.checkout, env);
    } catch (thrown) {
        const setupError: string = message(thrown);
        const error: OutsideCause | undefined = classifyEnding({ messages: [], refused: false, setupError });
        return recordResult(folder, opts.task.name, { failures: [failure("setup", setupError)], error, messages: [], model: requested });
    }
    appendJournal(folder.journal, { kind: "trial-start", task: opts.task.name });

    const gate: Gate | undefined = opts.task.gate !== undefined ? createGate(opts.task.gate, folder.journal, () => snapshotDrafts(folder.repo)) : undefined;
    const abortController = new AbortController();
    const messages: unknown[] = [];
    let timedOut: { lastEvent: unknown } | undefined;
    const timer: NodeJS.Timeout = setTimeout(() => {
        timedOut = { lastEvent: messages.at(-1) };
        abortController.abort();
    }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    const query: QueryFn = opts.query ?? sdkQuery;
    let observedModel: string | undefined;
    let streamError: string | undefined;
    try {
        const stream = query({
            prompt: opts.task.invocation,
            options: {
                cwd: folder.repo,
                env,
                settingSources: ["user", "project"],
                permissionMode: "default",
                systemPrompt: { type: "preset", preset: "claude_code" },
                abortController,
                model: requested,
                forwardSubagentText: true,
                canUseTool: (tool: string, input: Record<string, unknown>): Promise<Decision> =>
                    decideToolUse({ tool, input, trialDir: folder.dir, cwd: folder.repo, onQuestion: gate?.onQuestion }),
            },
        });
        for await (const received of stream) {
            fs.appendFileSync(folder.transcript, JSON.stringify(received) + "\n");
            messages.push(received);
            const m = received as { type?: string; subtype?: string; model?: string };
            if (m.type === "system" && m.subtype === "init" && typeof m.model === "string") {
                observedModel = m.model;
            }
        }
    } catch (thrown) {
        streamError = message(thrown);
    } finally {
        clearTimeout(timer);
    }

    const gateReasons: string[] = gate?.finish() ?? [];
    const refusals: AskedQuestion[][] = gate?.refused() ?? [];
    const refused: boolean = refusals.length > 0;
    const failures: Failure[] = [];
    if (timedOut === undefined) {
        if (streamError !== undefined) {
            failures.push(failure("stage", `stream error: ${streamError}`, refused));
        }
        // After a refused question the unsuccessful result is kept too, as what followed from it.
        if (streamError === undefined || refused) {
            failures.push(...resultReasons(messages).map((r: string) => failure("stage", r, refused)));
        }
        if (streamError === undefined && opts.task.expectsCompletionReport === true && gateReasons.length === 0) {
            failures.push(...completionReportReasons(messages).map((r: string) => failure("completion-report", r)));
        }
    }
    failures.push(...gateFailures(opts.task, gateReasons, refusals, gate?.answered() ?? []));
    failures.push(...githubReasons(readJournal(folder.journal)).map((r: string) => failure("github", r)));
    if (timedOut !== undefined) {
        failures.push(failure("time-limit", `timed out after ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS} ms`, refused));
    }

    const records: TrialRecords = { journal: readJournal(folder.journal), transcript: messages, repo: folder.repo, checkout: opts.checkout, env };
    const graded = grade(opts.task.graders ?? [], records);
    const outcome = grade(opts.task.outcomeGraders ?? [], records);
    failures.push(...graded.failures, ...outcome.failures.map((f: Failure): Failure => ({ ...f, consequence: refused })));

    for (const change of diffFingerprints(before, takeFingerprint(boundary))) {
        failures.push(failure("checkout-unchanged", `the trial changed the maintainer's checkout or account: ${change}`));
    }

    const error: OutsideCause | undefined = classifyEnding({ messages, refused, timedOut, streamError, graderError: graded.error ?? outcome.error });
    const filesRead: FileRead[] | null = readFilesRead({ messages, invocation: opts.task.invocation, repo: folder.repo, config: folder.config, home: folder.home, checkout: opts.checkout });
    const reportKnown: boolean = timedOut === undefined && streamError === undefined && opts.task.owesCompletionReport !== false;
    const completionReport: CompletionReportState | undefined = reportKnown ? (completionReportReasons(messages).length === 0 ? "present" : "missing") : undefined;
    const ended: Outcome = { failures, error, messages, completionReport, filesRead, model: opts.model ?? observedModel ?? requested };
    // Saved before the grading call, so a crash during it loses only the grade.
    const ungraded: ModelGrade = { status: "missing", model: GRADER_MODEL, cause: "the run was cut off before the grading call ended" };
    opts.onEnded?.(recordResult(folder, opts.task.name, { ...ended, modelGrade: ungraded }));
    const modelGrade: ModelGrade = await gradeTrial({ folder, checkout: opts.checkout, credential, query: graderQueryFor(opts) });
    return recordResult(folder, opts.task.name, { ...ended, modelGrade });
}

const noGraderStandIn: GraderQueryFn = () => {
    throw new Error("the stage is a stand-in and no grading stand-in was given");
};

/** The grading call a run uses: the real model only when the stage is the real one too. */
export function graderQueryFor(opts: Pick<TrialOptions, "query" | "graderQuery">): GraderQueryFn {
    return opts.graderQuery ?? (opts.query === undefined ? sdkGraderQuery : noGraderStandIn);
}

function message(thrown: unknown): string {
    return thrown instanceof Error ? thrown.message : String(thrown);
}

/** The gate script's reasons: one per refused question, then one per stop that never fired. */
function gateFailures(task: TrialTask, reasons: string[], refusals: AskedQuestion[][], answered: AskedQuestion[][]): Failure[] {
    return reasons.map((reason: string, i: number): Failure => {
        if (i >= refusals.length) {
            return failure("gate", reason, refusals.length > 0);
        }
        const claimed: string | undefined = task.changedBehaviour?.claimsRefusal?.(refusals[i], answered);
        return claimed !== undefined && task.changedBehaviour !== undefined ? failure(task.changedBehaviour.check, claimed) : failure("gate", reason);
    });
}

/** A grader that cannot run is named, so the result is still recorded. */
function grade(graders: Grader[], records: TrialRecords): { failures: Failure[]; error?: string } {
    const failures: Failure[] = [];
    let error: string | undefined;
    for (const grader of graders) {
        try {
            failures.push(...grader(records).map(graderFailure));
        } catch (thrown) {
            error = message(thrown);
            failures.push(failure("grader", `could not run: ${error}`));
        }
    }
    return { failures, error };
}

interface Outcome {
    failures: Failure[];
    error?: OutsideCause;
    messages: unknown[];
    completionReport?: CompletionReportState;
    filesRead?: FileRead[] | null;
    /** Absent when the stage never started, so nothing was filed. */
    modelGrade?: ModelGrade;
    model: string;
}

function recordResult(folder: TrialFolder, task: string, outcome: Outcome): TrialResult {
    const { failures, error, completionReport, model } = outcome;
    const verdict: TrialResult["verdict"] = error !== undefined ? "error" : failures.length === 0 ? "pass" : "fail";
    const record = {
        verdict,
        reasons: failures.map(describeFailure),
        failures,
        ...(error !== undefined ? { error } : {}),
        counts: readCounts(outcome.messages),
        ...(completionReport !== undefined ? { completionReport } : {}),
        filesRead: outcome.filesRead ?? null,
        model,
        graderModel: GRADER_MODEL,
        modelGrade: outcome.modelGrade ?? ({ status: "not-applicable" } as const),
    };
    fs.writeFileSync(folder.result, JSON.stringify({ ...record, task }, null, 2));
    return { ...record, folder };
}

function defaultBoundary(opts: TrialOptions): BoundaryRoots {
    const named: string | undefined = opts.env.CLAUDE_CONFIG_DIR;
    const account: string = named !== undefined && named.trim() !== "" ? path.resolve(named) : path.join(os.homedir(), ".claude");
    return { checkout: opts.checkout, account };
}
