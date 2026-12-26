import type { Baseline, BaselineSuite, BaselineTask } from "./baseline.js";
import type { Comparison, FileChanges, Pair, Spread, TaskComparison } from "./compare.js";
import { renderTrial } from "./suite-render.js";

const UNAVAILABLE = "not available";

function percent(rate: number | null): string {
    return rate === null ? UNAVAILABLE : `${Math.round(rate * 100)}%`;
}

function outcome(allPass: boolean): string {
    return allPass ? "all-pass" : "not all-pass";
}

function renderSuite([name, suite]: [string, BaselineSuite]): string[] {
    const passed: number = suite.tasks.filter((t: BaselineTask) => t.allPass).length;
    return [
        "",
        `suite ${name}: all-pass rate ${percent(suite.rate)} (${passed} of ${suite.tasks.length} tasks)`,
        ...suite.tasks.flatMap((t: BaselineTask) => ["", `${t.task}: ${outcome(t.allPass)}`, ...t.trials.flatMap(({ verdict, ...trial }) => renderTrial({ ...trial, status: verdict }))]),
    ];
}

/** The readable view of the baseline, printed on request and never committed. */
export function renderBaseline(baseline: Baseline): string {
    const failures: string[] = baseline.regressionFailures.map(({ task, trials }) => `  ${task}: ${trials.map((t) => `trial ${t.trial} failed on ${t.checks.join(", ")}`).join("; ")}`);
    return [
        `baseline of commit ${baseline.commit}`,
        `trial model ${baseline.model}, grader model ${baseline.graderModel}`,
        `rubric fingerprint: ${baseline.rubric ?? "none, no story was graded"}`,
        `stage file: ${baseline.stageFile.lines} lines, ${baseline.stageFile.bytes} bytes`,
        `target tasks that are not discriminating: ${baseline.notDiscriminating.join(", ") || "none"}`,
        `regression tasks that are not all-pass:${failures.length === 0 ? " none" : ""}`,
        ...failures,
        ...Object.entries(baseline.suites).flatMap(renderSuite),
    ].join("\n");
}

function signed(change: number): string {
    return change > 0 ? `+${change}` : String(change);
}

function renderRange({ range, available, trials }: Spread): string {
    const values: string = range === null ? UNAVAILABLE : `${range.low} to ${range.high}`;
    return range === null || available === trials ? values : `${values} over ${available} of ${trials} trials`;
}

/** The change in the middle value, then both ranges. */
function renderCount(name: string, { baseline, later }: Pair<Spread>): string {
    let change = "";
    if (baseline.median !== null && later.median !== null) {
        const by: number = later.median - baseline.median;
        const share: string = baseline.median === 0 ? "" : `, ${signed(Math.round((by / baseline.median) * 100))}%`;
        change = by === 0 ? " (no change)" : ` (${signed(by)}${share})`;
    }
    return `  median ${name}: ${baseline.median ?? UNAVAILABLE} -> ${later.median ?? UNAVAILABLE}${change}; range ${renderRange(baseline)} -> ${renderRange(later)}`;
}

function renderFiles(change: string, files: FileChanges | undefined): string[] {
    if (files === undefined) {
        return [`  files ${change}: ${UNAVAILABLE}`];
    }
    return [`  files ${change}: ${files.certain.join(", ") || "none"}`, ...(files.uncertain.length > 0 ? [`  uncertain, perhaps ${change}: ${files.uncertain.join(", ")}`] : [])];
}

function renderTask(t: TaskComparison): string[] {
    const { baseline, later } = t.allPass;
    const cut: string[] = [...t.cutShort.baseline.map((n: number) => `baseline trial ${n}`), ...t.cutShort.later.map((n: number) => `later trial ${n}`)];
    return [
        "",
        `${t.task}: ${baseline === later ? `${outcome(later)}, no change` : `${outcome(baseline)} -> ${outcome(later)}`} (trials passed: ${t.passed.baseline} -> ${t.passed.later})`,
        ...(cut.length > 0 ? [`  not like for like, a trial was cut short: ${cut.join(", ")}`] : []),
        renderCount("tokens", t.tokens),
        renderCount("turns", t.turns),
        ...renderFiles("added", t.files?.added),
        ...renderFiles("removed", t.files?.removed),
    ];
}

function renderModel(name: string, { baseline, later }: Pair<string>): string {
    return baseline === later ? `${name}: ${later}` : `${name}: ${baseline} -> ${later} (the model changed, so the results are not like for like)`;
}

export function renderComparison(c: Comparison): string {
    const size = ({ lines, bytes }: Baseline["stageFile"]): string => `${lines} lines, ${bytes} bytes`;
    return [
        `suite ${c.suite}: baseline -> later run`,
        `commit: ${c.commit.baseline} -> ${c.commit.later}${c.laterUncommitted ? " with uncommitted changes" : ""}`,
        renderModel("trial model", c.model),
        renderModel("grader model", c.graderModel),
        `stage file: ${size(c.stageFile.baseline)} -> ${size(c.stageFile.later)}`,
        `all-pass rate: ${percent(c.rate.baseline)} -> ${percent(c.rate.later)}`,
        ...c.tasks.flatMap(renderTask),
        ...c.added.flatMap((t: BaselineTask) => ["", `${t.task}: new, the baseline does not hold it (${outcome(t.allPass)})`]),
        ...c.absent.flatMap((task: string) => ["", `${task}: not in the later run`]),
    ].join("\n");
}
