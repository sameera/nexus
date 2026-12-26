/** One reason a trial did not pass, and the check that raised it. */
export interface Failure {
    check: string;
    /** The whole reason; it starts with the check's name. */
    reason: string;
    /** True when the reason exists only because the script refused a question and ended the run. */
    consequence: boolean;
}

/** A reason as its check wrote it, `check: what happened`; `check` is prefixed when it is not already. */
export function failure(check: string, message: string, consequence = false): Failure {
    return { check, reason: message.startsWith(`${check}:`) ? message : `${check}: ${message}`, consequence };
}

const NAMED = /^((?:--)?[a-z][a-z0-9 -]{0,30}):/i;

/** A grader's reason names its own check before the first colon; one that does not is the grader's. */
export function graderFailure(message: string): Failure {
    return failure(NAMED.exec(message)?.[1] ?? "grader", message);
}

export function describeFailure({ reason, consequence }: Failure): string {
    return consequence ? `${reason} (follows from the refused question)` : reason;
}
