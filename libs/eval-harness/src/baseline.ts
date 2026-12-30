/**
 * The baseline: one committed file beside the harness that joins a complete run of each suite, made
 * on one clean commit with one pair of models. Every later run is compared with it.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import type { CompletionReportState } from "./completion-report.js";
import type { TrialCounts } from "./counts.js";
import type { Failure } from "./failures.js";
import type { FileRead } from "./files-read.js";
import type { ModelGrade } from "./model-grade.js";
import type { SuiteResult, TaskResult } from "./suite-run.js";

export interface BaselineTrial {
    trial: number;
    verdict: "pass" | "fail";
    failures: Failure[];
    counts: TrialCounts;
    /** Absent when it is not known, as in every trial kept before it was recorded. */
    completionReport?: CompletionReportState;
    filesRead: FileRead[] | null;
    modelGrade: ModelGrade;
}

export interface BaselineTask {
    task: string;
    allPass: boolean;
    trials: BaselineTrial[];
}

export interface BaselineSuite {
    /** All-pass tasks over all tasks. */
    rate: number;
    tasks: BaselineTask[];
}

export interface FailedTask {
    task: string;
    trials: Array<{ trial: number; checks: string[] }>;
}

export interface Baseline {
    /** The commit both runs used, which is earlier than the one that adds this file. */
    commit: string;
    model: string;
    graderModel: string;
    /** The rubric's fingerprint; null when no trial filed a story to grade. */
    rubric: string | null;
    stageFile: { lines: number; bytes: number };
    /** Target tasks that passed all three trials, so they do not tell today's stage from a changed one. */
    notDiscriminating: string[];
    /** Regression tasks that did not pass all three trials. */
    regressionFailures: FailedTask[];
    suites: { regression: BaselineSuite; target: BaselineSuite };
}

type SuiteTrial = TaskResult["trials"][number];

export function baselineFileIn(checkout: string): string {
    return path.join(checkout, "libs", "eval-harness", "baseline.json");
}

function keptTrial(trial: SuiteTrial): BaselineTrial {
    return {
        trial: trial.trial,
        verdict: trial.status === "pass" ? "pass" : "fail",
        failures: trial.failures ?? [],
        counts: trial.counts ?? { tokens: null, turns: null, subagentTurns: null },
        ...(trial.completionReport !== undefined ? { completionReport: trial.completionReport } : {}),
        filesRead: trial.filesRead ?? null,
        modelGrade: trial.modelGrade ?? { status: "not-applicable" },
    };
}

/** A complete result in the shape the baseline keeps. An incomplete one is refused. */
export function keptSuite(result: SuiteResult): BaselineSuite {
    if (result.rate === null) {
        throw new Error(`the ${result.suite} run is incomplete`);
    }
    return { rate: result.rate, tasks: result.tasks.map(({ task, outcome, trials }): BaselineTask => ({ task, allPass: outcome === "all-pass", trials: trials.map(keptTrial) })) };
}

/** Why one run cannot be half of a baseline. */
function runProblems(result: SuiteResult): string[] {
    const trials = result.tasks.flatMap(({ task, trials: all }) => all.map((trial: SuiteTrial) => ({ name: `${task} trial ${trial.trial}`, grade: trial.modelGrade?.status })));
    const ungraded: string[] = trials.filter((t) => t.grade === undefined || t.grade === "missing").map((t) => t.name);
    return [
        ...(result.complete ? [] : [`the ${result.suite} run is incomplete`]),
        ...(result.complete && ungraded.length > 0 ? [`the ${result.suite} run has no model grade for ${ungraded.join(", ")}`] : []),
        ...(result.uncommitted === null ? [] : [`the ${result.suite} run was made with uncommitted changes`]),
    ];
}

function rubricsOf(result: SuiteResult): string[] {
    return result.tasks.flatMap((t) => t.trials).flatMap((t) => (t.modelGrade?.status === "graded" ? [t.modelGrade.rubric] : []));
}

/** The checks that failed a trial, without those that only follow from a refused question. */
function failedChecks(trial: BaselineTrial): string[] {
    return [...new Set(trial.failures.filter((f: Failure) => !f.consequence).map((f: Failure) => f.check))];
}

export function buildBaseline(results: [SuiteResult, SuiteResult]): Baseline {
    const regression: SuiteResult | undefined = results.find((r) => r.suite === "regression");
    const target: SuiteResult | undefined = results.find((r) => r.suite === "target");
    if (regression === undefined || target === undefined) {
        throw new Error(`no baseline was written: it needs one regression run and one target run, and got ${results.map((r) => r.suite).join(" and ")}`);
    }
    const rubrics: string[] = [...new Set([...rubricsOf(regression), ...rubricsOf(target)])];
    const differ = (what: string, one: string, other: string): string[] => (one === other ? [] : [`the runs differ in ${what}: ${one} and ${other}`]);
    const problems: string[] = [
        ...runProblems(regression),
        ...runProblems(target),
        ...differ("commit", regression.commit, target.commit),
        ...differ("trial model", regression.model, target.model),
        ...differ("grader model", regression.graderModel, target.graderModel),
        ...(rubrics.length > 1 ? [`the grades were made under different rubric texts: ${rubrics.join(" and ")}`] : []),
    ];
    if (problems.length > 0) {
        throw new Error(`no baseline was written: ${problems.join("; ")}`);
    }
    const suites: Baseline["suites"] = { regression: keptSuite(regression), target: keptSuite(target) };
    return {
        commit: regression.commit,
        model: regression.model,
        graderModel: regression.graderModel,
        rubric: rubrics[0] ?? null,
        stageFile: regression.stageFile,
        notDiscriminating: suites.target.tasks.filter((t) => t.allPass).map((t) => t.task),
        regressionFailures: suites.regression.tasks
            .filter((t) => !t.allPass)
            .map(({ task, trials }): FailedTask => ({ task, trials: trials.filter((t) => t.verdict === "fail").map((t) => ({ trial: t.trial, checks: failedChecks(t) })) })),
        suites,
    };
}

/** Write the baseline once. An existing one is never replaced. */
export function writeBaseline(file: string, results: [SuiteResult, SuiteResult]): void {
    if (fs.existsSync(file)) {
        throw new Error(`no baseline was written: ${file} already exists`);
    }
    fs.writeFileSync(file, `${JSON.stringify(buildBaseline(results), null, 2)}\n`, { flag: "wx" });
}

export function readBaseline(file: string): Baseline {
    if (!fs.existsSync(file)) {
        throw new Error(`there is no baseline at ${file}`);
    }
    return JSON.parse(fs.readFileSync(file, "utf8")) as Baseline;
}
