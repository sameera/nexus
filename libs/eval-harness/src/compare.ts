/** A later run of one suite against the baseline, task by task. */
import { keptSuite, type Baseline, type BaselineSuite, type BaselineTask, type BaselineTrial } from "./baseline.js";
import type { SuiteResult } from "./suite-run.js";

/** One count over a task's trials. */
export interface Spread {
    /** The middle value of all the trials; null when any trial's count is not available. */
    median: number | null;
    /** The lowest and highest of the counts that are available; null when none is. */
    range: { low: number; high: number } | null;
    available: number;
    trials: number;
}

export interface Pair<T> {
    baseline: T;
    later: T;
}

/** Files on one side only; `uncertain` ones were seen there through uncertain reads alone. */
export interface FileChanges {
    certain: string[];
    uncertain: string[];
}

export interface TaskComparison {
    task: string;
    allPass: Pair<boolean>;
    passed: Pair<number>;
    tokens: Pair<Spread>;
    turns: Pair<Spread>;
    /** Null when a trial on either side has no list of files read. */
    files: { added: FileChanges; removed: FileChanges } | null;
    /** The trials that ended early, which makes their counts look small. */
    cutShort: Pair<number[]>;
}

export interface Comparison {
    suite: string;
    commit: Pair<string>;
    laterUncommitted: boolean;
    model: Pair<string>;
    graderModel: Pair<string>;
    stageFile: Pair<Baseline["stageFile"]>;
    rate: Pair<number | null>;
    tasks: TaskComparison[];
    /** Tasks the baseline does not hold. */
    added: BaselineTask[];
    /** Tasks of the baseline that the later run does not hold. */
    absent: string[];
}

function spread(values: Array<number | null>): Spread {
    const known: number[] = values.filter((v: number | null): v is number => v !== null).sort((a: number, b: number) => a - b);
    return {
        median: known.length === values.length ? known[Math.floor(known.length / 2)] : null,
        range: known.length > 0 ? { low: known[0], high: known[known.length - 1] } : null,
        available: known.length,
        trials: values.length,
    };
}

/** Every file at least one of the task's trials read, and whether any of them read it for certain; null when a trial has no list. */
function filesRead({ trials }: BaselineTask): Map<string, boolean> | null {
    const files: Map<string, boolean> = new Map();
    for (const { filesRead: list } of trials) {
        if (list === null) {
            return null;
        }
        for (const { name, uncertain } of list) {
            files.set(name, files.get(name) === true || uncertain === undefined);
        }
    }
    return files;
}

function onlyIn(one: Map<string, boolean>, other: Map<string, boolean>): FileChanges {
    const names: string[] = [...one.keys()].filter((name: string) => !other.has(name));
    return { certain: names.filter((name: string) => one.get(name) === true), uncertain: names.filter((name: string) => one.get(name) === false) };
}

/**
 * A refused question, a scripted stop never reached, a missing completion report, the time limit,
 * an unsuccessful end of the stage or a seed that never arrived. Without a final result there is no
 * token count, which says the same.
 */
function wasCutShort({ failures, counts, completionReport }: BaselineTrial): boolean {
    return counts.tokens === null || completionReport === "missing" || failures.some((f) => f.consequence || ["gate", "time-limit", "stage", "seed", "completion-report"].includes(f.check));
}

function compareTask(baseline: BaselineTask, later: BaselineTask): TaskComparison {
    const both = <T>(read: (task: BaselineTask) => T): Pair<T> => ({ baseline: read(baseline), later: read(later) });
    const { baseline: before, later: after } = both(filesRead);
    return {
        task: baseline.task,
        allPass: both((t) => t.allPass),
        passed: both((t) => t.trials.filter((trial) => trial.verdict === "pass").length),
        tokens: both((t) => spread(t.trials.map((trial) => trial.counts.tokens?.total ?? null))),
        turns: both((t) => spread(t.trials.map((trial) => trial.counts.turns))),
        files: before === null || after === null ? null : { added: onlyIn(after, before), removed: onlyIn(before, after) },
        cutShort: both((t) => t.trials.filter(wasCutShort).map((trial) => trial.trial)),
    };
}

export function compareWithBaseline(baseline: Baseline, result: SuiteResult): Comparison {
    const later: BaselineSuite = keptSuite(result);
    const suites: Partial<Record<string, BaselineSuite>> = baseline.suites;
    const before: BaselineSuite | undefined = suites[result.suite];
    const held: Map<string, BaselineTask> = new Map((before?.tasks ?? []).map((t: BaselineTask): [string, BaselineTask] => [t.task, t]));
    const tasks: TaskComparison[] = [];
    const added: BaselineTask[] = [];
    for (const task of later.tasks) {
        const earlier: BaselineTask | undefined = held.get(task.task);
        if (earlier === undefined) {
            added.push(task);
        } else {
            tasks.push(compareTask(earlier, task));
            held.delete(task.task);
        }
    }
    return {
        suite: result.suite,
        commit: { baseline: baseline.commit, later: result.commit },
        laterUncommitted: result.uncommitted !== null,
        model: { baseline: baseline.model, later: result.model },
        graderModel: { baseline: baseline.graderModel, later: result.graderModel },
        stageFile: { baseline: baseline.stageFile, later: result.stageFile },
        rate: { baseline: before?.rate ?? null, later: later.rate },
        tasks,
        added,
        absent: [...held.keys()],
    };
}
