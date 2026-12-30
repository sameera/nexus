/**
 * Whether a trial ended by an outside cause: the harness, the credential or the model service
 * failed, so the run proves nothing about the stage. The list is closed. Every other ending is
 * judged by the trial's checks.
 */

import { findLast } from "./find-last.js";

export interface OutsideCause {
    cause: string;
    /** True when the cause would hit every later trial too. */
    stopsRun: boolean;
}

export interface Ending {
    /** The messages the stage streamed, in order. */
    messages: readonly unknown[];
    /** The script refused a question and so ended the run. */
    refused: boolean;
    /** Set when the time limit was reached, with the last message streamed before it. */
    timedOut?: { lastEvent: unknown };
    /** The scratch repository or the install step failed. */
    setupError?: string;
    graderError?: string;
    /** The stream threw: the stage's process died. */
    streamError?: string;
}

interface Message {
    type?: string;
    subtype?: string;
    is_error?: boolean;
    parent_tool_use_id?: string | null;
    error?: string;
    api_error_status?: number | null;
    startup_failure_reason?: string;
    usage_limit?: unknown;
    rate_limit_info?: { status?: string };
}

/** The service and credential errors on the list, and whether each would hit every later trial. */
const API_ERRORS: Record<string, boolean> = {
    authentication_failed: true,
    oauth_org_not_allowed: true,
    account_on_hold: true,
    verification_required: true,
    billing_error: true,
    cloud_credential_error: true,
    rate_limit: true,
    overloaded: false,
    server_error: false,
    model_not_found: true,
};

const STATUS_ERRORS: Record<number, string> = { 401: "authentication_failed", 402: "billing_error", 403: "authentication_failed", 429: "rate_limit", 529: "overloaded" };

function refusedByLimit(m: Message): boolean {
    return m.type === "rate_limit_event" && m.rate_limit_info?.status === "rejected";
}

/** A message of the stage itself, not of a subagent. */
function isOwnMessage(m: Message): boolean {
    return m.type === "assistant" && typeof m.parent_tool_use_id !== "string";
}

function apiCause(error: string): OutsideCause {
    return { cause: `the model service or credential failed: ${error}`, stopsRun: API_ERRORS[error] };
}

function timeoutCause(lastEvent: unknown): OutsideCause | undefined {
    const m = (lastEvent ?? {}) as Message;
    const retrying: boolean = m.type === "system" && m.subtype === "api_retry";
    if (!retrying && !refusedByLimit(m)) {
        return undefined;
    }
    return { cause: "the time limit was reached while waiting on the model service", stopsRun: refusedByLimit(m) || m.usage_limit !== undefined };
}

function streamCause(messages: Message[], streamError: string | undefined): OutsideCause | undefined {
    const result: Message | undefined = findLast(messages, (m) => m.type === "result");
    if (result?.subtype === "success" && result.is_error !== true) {
        return streamError === undefined ? undefined : { cause: `the harness lost the run after a successful result: ${streamError}`, stopsRun: false };
    }
    // Only the stage's own last response counts: an earlier error it recovered from does not.
    const error: string | undefined = findLast(messages, isOwnMessage)?.error;
    if (error !== undefined && Object.hasOwn(API_ERRORS, error)) {
        return apiCause(error);
    }
    if (result === undefined) {
        return { cause: "the harness lost the run: it ended with no result message", stopsRun: false };
    }
    const status: number = result.api_error_status ?? 0;
    const byStatus: string | undefined = STATUS_ERRORS[status] ?? (status >= 500 ? "server_error" : undefined);
    if (byStatus !== undefined) {
        return apiCause(byStatus);
    }
    if (result.startup_failure_reason !== undefined) {
        return { cause: `the stage never started: ${result.startup_failure_reason}`, stopsRun: true };
    }
    // A limit the stage responded after did not end the run; an error in place of a response is no response.
    const responded: number = messages.map((m) => isOwnMessage(m) && m.error === undefined).lastIndexOf(true);
    const limit: Message | undefined = findLast(messages.slice(responded + 1), (m) => m.type === "rate_limit_event");
    return limit !== undefined && refusedByLimit(limit) ? { cause: "the usage limit was reached", stopsRun: true } : undefined;
}

export function classifyEnding(ending: Ending): OutsideCause | undefined {
    // A refused question decides the trial first: what follows it is the script's doing.
    if (ending.refused) {
        return undefined;
    }
    if (ending.setupError !== undefined) {
        return { cause: ending.setupError, stopsRun: true };
    }
    if (ending.timedOut !== undefined) {
        // Past the time limit the stage did not finish, whatever the graders then met.
        return timeoutCause(ending.timedOut.lastEvent);
    }
    const fromRun: OutsideCause | undefined = streamCause(ending.messages as Message[], ending.streamError);
    if (fromRun !== undefined) {
        return fromRun;
    }
    return ending.graderError !== undefined ? { cause: `a grader could not run: ${ending.graderError}`, stopsRun: false } : undefined;
}
