import type { TaskResult, SuiteResult } from "./suite-run.js";

export function renderTrial(trial: TaskResult["trials"][number]): string[] {
    const lines: string[] = [`  trial ${trial.trial}: ${trial.status}`];
    if (trial.error !== undefined) {
        lines.push(`    cause: ${trial.error.cause}`);
    }
    for (const { reason, consequence } of trial.failures ?? []) {
        lines.push(`    - ${reason}${consequence ? " (follows from the refused question)" : ""}`);
    }
    if (trial.counts !== undefined) {
        const { tokens, turns, subagentTurns } = trial.counts;
        const parts: string = tokens === null ? "not available" : `${tokens.total} (input ${tokens.input}, output ${tokens.output}, cache read ${tokens.cacheRead}, cache write ${tokens.cacheWrite})`;
        lines.push(`    tokens: ${parts}`);
        lines.push(`    turns: ${turns ?? "not available"} (subagents: ${subagentTurns ?? "not available"})`);
    }
    if (trial.filesRead !== undefined) {
        const files: string = trial.filesRead === null ? "not available" : trial.filesRead.map((f) => `${f.name} [${f.how}${f.subagent ? ", subagent" : ""}${f.uncertain !== undefined ? `, ${f.uncertain}` : ""}]`).join(", ");
        lines.push(`    files read (shell reads are recognised from a fixed set of commands): ${files}`);
    }
    const grade = trial.modelGrade;
    if (grade !== undefined) {
        const summary: Record<typeof grade.status, string> = { graded: "no story faulted", "not-applicable": "does not apply, no story filed", missing: "missing" };
        if (grade.status === "graded" && grade.faults.length > 0) {
            lines.push("    model grade:", ...grade.faults.map((f) => `      #${f.story} ${f.title}: ${f.rule}`));
        } else {
            lines.push(`    model grade: ${summary[grade.status]}${grade.status === "missing" ? ` (${grade.cause})` : ""}`);
        }
    }
    if (trial.folder !== undefined) {
        lines.push(`    folder: ${trial.folder}`);
    }
    return lines;
}

/** The result of a suite run as text. */
export function renderResult(result: SuiteResult, runDir: string): string {
    const lines: string[] = [
        `suite ${result.suite}: ${result.complete ? "complete" : "incomplete"}`,
        `commit ${result.commit}${result.uncommitted === null ? "" : " with uncommitted changes"}`,
        `trial model ${result.model}, grader model ${result.graderModel}`,
        `stage file: ${result.stageFile.lines} lines, ${result.stageFile.bytes} bytes`,
    ];
    for (const task of result.tasks) {
        lines.push("", `${task.task}: ${task.outcome}`, ...task.trials.flatMap(renderTrial));
    }
    lines.push("");
    if (result.rate !== null) {
        lines.push(`all-pass rate: ${Math.round(result.rate * 100)}% (${result.allPass} of ${result.tasks.length} tasks)`);
    } else {
        lines.push(`incomplete, so no rate. Tasks: ${result.allPass} all-pass, ${result.notAllPass} not all-pass, ${result.undecided} undecided`);
        lines.push(`continue with: pnpm eval:suite --continue ${runDir}`);
    }
    const ungraded: number = result.tasks.flatMap((t) => t.trials).filter((t) => t.modelGrade?.status === "missing").length;
    if (ungraded > 0) {
        lines.push(`trials without a model grade: ${ungraded}. Fill them with: pnpm eval:suite --continue ${runDir}`);
    }
    return lines.join("\n");
}
