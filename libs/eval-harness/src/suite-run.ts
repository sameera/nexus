/**
 * A suite run: three trials of every task of one named suite, one after another, on one commit and
 * one model. Each trial's result is saved as it ends, so an incomplete run can be continued, and a
 * trial that passed or failed is never run again.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { checkoutState, type CheckoutState } from "./checkout-state.js";
import type { CompletionReportState } from "./completion-report.js";
import type { TrialCounts } from "./counts.js";
import type { OutsideCause } from "./ending.js";
import { failure, type Failure } from "./failures.js";
import type { FileRead } from "./files-read.js";
import { findLast } from "./find-last.js";
import { gradeTrial, type ModelGrade } from "./model-grade.js";
import { GRADER_MODEL, TRIAL_MODEL } from "./models.js";
import { SUITES, type SuiteTasks } from "./suite.js";
import { requireCredential, type TrialCredential } from "./trial-env.js";
import { resolveTrialsRoot, trialFolderAt, type TrialFolder } from "./trial-folder.js";
import { graderQueryFor, runTrial, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner.js";

export const TRIALS_PER_TASK = 3;

export interface TrialEntry {
    task: string;
    /** 1 to 3. */
    trial: number;
    verdict: TrialResult["verdict"];
    failures: Failure[];
    error?: OutsideCause;
    counts?: TrialCounts;
    completionReport?: CompletionReportState;
    filesRead?: FileRead[] | null;
    modelGrade?: ModelGrade;
    folder?: string;
    model: string;
}

/** The saved state of a suite run. It lives beside the trial folders, outside the checkout. */
export interface SuiteRecord extends CheckoutState {
    suite: string;
    tasks: string[];
    model: string;
    graderModel: string;
    stageFile: { lines: number; bytes: number };
    entries: TrialEntry[];
}

export interface TaskResult {
    task: string;
    outcome: "all-pass" | "not-all-pass" | "undecided";
    trials: Array<Omit<Partial<TrialEntry>, "task" | "verdict"> & { trial: number; status: TrialResult["verdict"] | "not run" }>;
}

export interface SuiteResult extends Omit<SuiteRecord, "entries" | "tasks"> {
    complete: boolean;
    tasks: TaskResult[];
    allPass: number;
    notAllPass: number;
    undecided: number;
    /** All-pass tasks over all tasks; null while the run is incomplete. */
    rate: number | null;
}

export interface SuiteOptions extends Omit<TrialOptions, "task"> {
    suites?: SuiteTasks;
    readState?: () => CheckoutState;
    /** Called once each trial's result is saved. */
    onTrial?: (entry: TrialEntry, runDir: string) => void;
}

export interface SuiteRun {
    runDir: string;
    result: SuiteResult;
}

const RECORD_FILE = "run.json";

export function summarize(record: SuiteRecord): SuiteResult {
    const { entries, tasks: names, ...run } = record;
    const tasks: TaskResult[] = names.map((task: string): TaskResult => {
        const trials: TaskResult["trials"] = Array.from({ length: TRIALS_PER_TASK }, (_, i) => {
            const entry: TrialEntry | undefined = findLast(entries, (e) => e.task === task && e.trial === i + 1);
            if (entry === undefined) {
                return { trial: i + 1, status: "not run" as const };
            }
            const { verdict, ...rest } = entry;
            return { ...rest, status: verdict };
        });
        const failed: boolean = trials.some((t) => t.status === "fail");
        const outcome: TaskResult["outcome"] = trials.every((t) => t.status === "pass") ? "all-pass" : failed ? "not-all-pass" : "undecided";
        return { task, outcome, trials };
    });
    const count = (outcome: TaskResult["outcome"]): number => tasks.filter((t) => t.outcome === outcome).length;
    const complete: boolean = tasks.every((t) => t.trials.every((trial) => trial.status === "pass" || trial.status === "fail"));
    return {
        ...run,
        complete,
        tasks,
        allPass: count("all-pass"),
        notAllPass: count("not-all-pass"),
        undecided: count("undecided"),
        rate: complete ? count("all-pass") / tasks.length : null,
    };
}

function readRecord(runDir: string): SuiteRecord {
    const file: string = path.join(runDir, RECORD_FILE);
    if (!fs.existsSync(file)) {
        throw new Error(`no suite run is saved in ${runDir}`);
    }
    return JSON.parse(fs.readFileSync(file, "utf8")) as SuiteRecord;
}

/** Written whole and then renamed, so a crash never leaves half a record. */
function saveRecord(runDir: string, record: SuiteRecord): void {
    const file: string = path.join(runDir, RECORD_FILE);
    fs.writeFileSync(`${file}.new`, JSON.stringify(record, null, 2));
    fs.renameSync(`${file}.new`, file);
}

export function readSuiteResult(runDir: string): SuiteResult {
    return summarize(readRecord(runDir));
}

function suiteTasks(name: string, suites: SuiteTasks): TrialTask[] {
    if (!Object.hasOwn(suites, name)) {
        throw new Error(`unknown suite "${name}": the suites are ${Object.keys(suites).join(" and ")}`);
    }
    if (suites[name].length === 0) {
        throw new Error(`the suite "${name}" holds no task`);
    }
    return suites[name].map((make) => make());
}

function stageFileSize(checkout: string): SuiteRecord["stageFile"] {
    const content: Buffer = fs.readFileSync(path.join(checkout, "components", "commands", "nxs.epic.md"));
    return { lines: content.toString("utf8").split("\n").length - 1, bytes: content.length };
}

/** Runs one trial; `save` is given its entry when the stage has ended, before the grading call. */
async function runOne(opts: SuiteOptions, task: TrialTask, trial: number, model: string, save: (entry: TrialEntry) => void): Promise<TrialEntry> {
    const entryOf = ({ verdict, failures, error, counts, completionReport, filesRead, modelGrade, folder }: TrialResult): TrialEntry => ({
        task: task.name,
        trial,
        verdict,
        failures,
        ...(error !== undefined ? { error } : {}),
        counts,
        ...(completionReport !== undefined ? { completionReport } : {}),
        filesRead,
        modelGrade,
        folder: folder.dir,
        model,
    });
    try {
        return entryOf(await runTrial({ ...opts, task, model, onEnded: (result: TrialResult) => save(entryOf(result)) }));
    } catch (thrown) {
        // The harness itself broke, so every later trial would meet the same break.
        const cause = `the harness failed: ${thrown instanceof Error ? thrown.message : String(thrown)}`;
        return { task: task.name, trial, verdict: "error", failures: [failure("harness", cause)], error: { cause, stopsRun: true }, model };
    }
}

/** How the checkout differs now from the one the run started on. */
function stateDifferences(opts: SuiteOptions, record: SuiteRecord): string[] {
    const now: CheckoutState = opts.readState?.() ?? checkoutState(opts.checkout);
    return [
        ...(now.commit !== record.commit ? [`the commit is ${now.commit}, the run's is ${record.commit}`] : []),
        ...(now.uncommitted !== record.uncommitted ? ["the uncommitted changes differ from the run's"] : []),
    ];
}

/** Run every trial that has no pass and no fail, until done or until a cause that stops the run. */
async function runUndecided(opts: SuiteOptions, runDir: string, record: SuiteRecord, tasks: TrialTask[]): Promise<SuiteRun> {
    const todo = tasks.flatMap((task) => Array.from({ length: TRIALS_PER_TASK }, (_, i) => ({ task, trial: i + 1 })));
    for (const { task, trial } of todo) {
        const earlier: TrialEntry | undefined = findLast(record.entries, (e) => e.task === task.name && e.trial === trial);
        if (earlier !== undefined && earlier.verdict !== "error") {
            continue;
        }
        const differences: string[] = stateDifferences(opts, record);
        if (differences.length > 0) {
            throw new Error(`the checkout changed during the run, so ${task.name} trial ${trial} was not started: ${differences.join("; ")}. Restore it and continue ${runDir}`);
        }
        const at: number = record.entries.length;
        const save = (saved: TrialEntry): void => {
            record.entries[at] = saved;
            saveRecord(runDir, record);
        };
        const entry: TrialEntry = await runOne(opts, task, trial, record.model, save);
        save(entry);
        opts.onTrial?.(entry, runDir);
        if (entry.error?.stopsRun === true) {
            break;
        }
    }
    return { runDir, result: summarize(record) };
}

/**
 * Grade again, from its kept records, each decided trial whose grade is missing. The stage is not
 * run again and no verdict changes.
 */
async function fillMissingGrades(opts: SuiteOptions, runDir: string, record: SuiteRecord, credential: TrialCredential): Promise<void> {
    for (const entry of record.entries) {
        if (entry.modelGrade?.status !== "missing" || entry.verdict === "error" || entry.folder === undefined) {
            continue;
        }
        const folder: TrialFolder = trialFolderAt(entry.folder);
        entry.modelGrade = await gradeTrial({ folder, checkout: opts.checkout, credential, query: graderQueryFor(opts) });
        saveRecord(runDir, record);
        if (fs.existsSync(folder.result)) {
            const result: object = JSON.parse(fs.readFileSync(folder.result, "utf8")) as object;
            fs.writeFileSync(folder.result, JSON.stringify({ ...result, modelGrade: entry.modelGrade }, null, 2));
        }
    }
}

export async function runSuite(suite: string, opts: SuiteOptions): Promise<SuiteRun> {
    const tasks: TrialTask[] = suiteTasks(suite, opts.suites ?? SUITES);
    requireCredential(opts.env);
    const record: SuiteRecord = {
        suite,
        tasks: tasks.map((t) => t.name),
        ...(opts.readState?.() ?? checkoutState(opts.checkout)),
        model: opts.model ?? TRIAL_MODEL,
        graderModel: GRADER_MODEL,
        stageFile: stageFileSize(opts.checkout),
        entries: [],
    };
    const runs: string = path.join(opts.trialsRoot ?? resolveTrialsRoot(), "suite-runs");
    fs.mkdirSync(runs, { recursive: true });
    const runDir: string = fs.mkdtempSync(path.join(runs, `${suite}-`));
    saveRecord(runDir, record);
    return runUndecided(opts, runDir, record, tasks);
}

export async function continueSuite(runDir: string, opts: SuiteOptions): Promise<SuiteRun> {
    const record: SuiteRecord = readRecord(runDir);
    const tasks: TrialTask[] = suiteTasks(record.suite, opts.suites ?? SUITES);
    const credential: TrialCredential = requireCredential(opts.env);
    const model: string = opts.model ?? TRIAL_MODEL;
    const differences: string[] = [
        ...stateDifferences(opts, record),
        ...(model !== record.model ? [`the model is ${model}, the run's is ${record.model}`] : []),
    ];
    if (differences.length > 0) {
        throw new Error(`the run cannot be continued: ${differences.join("; ")}`);
    }
    await fillMissingGrades(opts, runDir, record, credential);
    return runUndecided(opts, runDir, record, tasks);
}
