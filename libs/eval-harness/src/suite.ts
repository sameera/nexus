import { approvalInputTask, clarificationTask } from "./approval-tasks.js";
import { discoveryTask, fromEpicTask, promotionTask } from "./entry-mode-tasks.js";
import { assetsTask, oversizedTask, resumeTask } from "./filing-path-tasks.js";
import { finishRunTask } from "./finish-run-tasks.js";
import { approveAllTask } from "./first-task.js";
import { closureRefusalTask, declinedApprovalTask, underspecifiedTask } from "./nothing-filed-tasks.js";
import { rightSizeTask, smallEpicTask } from "./planning-tasks.js";
import type { TargetTask, TrialTask } from "./trial-runner.js";

/** Each suite's tasks, by the name the suite command takes. */
export type SuiteTasks = Record<string, Array<() => TrialTask>>;

/** The regression suite of /nxs.epic, by name. Running it as a whole runs each of these tasks. */
export const REGRESSION_SUITE: Array<() => TrialTask> = [approveAllTask, promotionTask, fromEpicTask, discoveryTask, underspecifiedTask, declinedApprovalTask, closureRefusalTask, oversizedTask, resumeTask, assetsTask, finishRunTask];

/** The target suite of /nxs.epic: one task per behaviour the rewrite changes. */
export const TARGET_SUITE: Array<() => TargetTask> = [smallEpicTask, rightSizeTask, approvalInputTask, clarificationTask];

export const SUITES: SuiteTasks = { regression: REGRESSION_SUITE, target: TARGET_SUITE };
