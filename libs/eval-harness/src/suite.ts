import { discoveryTask, fromEpicTask, promotionTask } from "./entry-mode-tasks.js";
import { assetsTask, oversizedTask, resumeTask } from "./filing-path-tasks.js";
import { approveAllTask } from "./first-task.js";
import { closureRefusalTask, declinedApprovalTask, underspecifiedTask } from "./nothing-filed-tasks.js";
import type { TrialTask } from "./trial-runner.js";

/** The regression suite of /nxs.epic, by name. Running it as a whole runs each of these tasks. */
export const REGRESSION_SUITE: Array<() => TrialTask> = [approveAllTask, promotionTask, fromEpicTask, discoveryTask, underspecifiedTask, declinedApprovalTask, closureRefusalTask, oversizedTask, resumeTask, assetsTask];
