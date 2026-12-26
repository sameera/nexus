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

export interface TaskComparison {
    task: string;
    allPass: Pair<boolean>;
    passed: Pair<number>;
    tokens: Pair<Spread>;
    turns: Pair<Spread>;
    /** Null when a trial on either side has no list of files read. */
    files: { added: string[]; removed: string[] } | null;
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

/** The stage names its own planning folder in each run, so that part of the path is not compared. */
function comparable(name: string): string {
    return name.replace(/^\.nexus\/tmp\/planning\/[^/]+\//, ".nexus/tmp/planning/<run>/");
}

/** Every file at least one of the task's trials read; null when a trial has no list. */
function filesRead({ trials }: BaselineTask): string[] | null {
    const names: string[] = [];
    for (const { filesRead: files } of trials) {
        if (files === null) {
            return null;
        }
        names.push(...files.map((f) => comparable(f.name)));
    }
    return [...new Set(names)];
}

/**
 * A refused question, the time limit, an unsuccessful end of the stage or a seed that never
 * arrived. Without a final result there is no token count, which says the same.
 */
function wasCutShort({ failures, counts }: BaselineTrial): boolean {
    return counts.tokens === null || failures.some((f) => f.consequence || ["time-limit", "stage", "seed"].includes(f.check));
}

function compareTask(baseline: BaselineTask, later: BaselineTask): TaskComparison {
    const both = <T>(read: (task: BaselineTask) => T): Pair<T> => ({ baseline: read(baseline), later: read(later) });
    const files: Pair<string[] | null> = both(filesRead);
    const { baseline: before, later: after } = files;
    return {
        task: baseline.task,
        allPass: both((t) => t.allPass),
        passed: both((t) => t.trials.filter((trial) => trial.verdict === "pass").length),
        tokens: both((t) => spread(t.trials.map((trial) => trial.counts.tokens?.total ?? null))),
        turns: both((t) => spread(t.trials.map((trial) => trial.counts.turns))),
        files: before === null || after === null ? null : { added: after.filter((f) => !before.includes(f)), removed: before.filter((f) => !after.includes(f)) },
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
