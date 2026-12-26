/** A trial's cost, read from its transcript. A count that cannot be read is null, never zero. */

import { findLast } from "./find-last.js";

export interface Tokens {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
}

export interface TrialCounts {
    tokens: Tokens | null;
    /** Model responses in the stage's own conversation. */
    turns: number | null;
    /** Model responses of the agents it started, counted beside the turns. */
    subagentTurns: number | null;
}

interface Message {
    type?: string;
    error?: string;
    parent_tool_use_id?: string | null;
    message?: { id?: string };
    modelUsage?: unknown;
}

/** The run's own totals over every model, subagents included, from its last result message. */
function readTokens(messages: Message[]): Tokens | null {
    const usage: unknown = findLast(messages, (m) => m.type === "result")?.modelUsage;
    if (typeof usage !== "object" || usage === null) {
        return null;
    }
    const sum: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
    for (const model of Object.values(usage) as Array<Record<string, unknown>>) {
        const parts: unknown[] = [model?.inputTokens, model?.outputTokens, model?.cacheReadInputTokens, model?.cacheCreationInputTokens];
        if (!parts.every((n: unknown) => typeof n === "number")) {
            return null;
        }
        const [input, output, cacheRead, cacheWrite] = parts as number[];
        sum.input += input;
        sum.output += output;
        sum.cacheRead += cacheRead;
        sum.cacheWrite += cacheWrite;
        sum.total += input + output + cacheRead + cacheWrite;
    }
    return sum.total > 0 ? sum : null;
}

export function readCounts(transcript: readonly unknown[]): TrialCounts {
    const messages = transcript as Message[];
    const own: Set<string> = new Set();
    const sub: Set<string> = new Set();
    for (const m of messages) {
        // A message carrying an error is the harness's own note of a failed call, not a response.
        if (m.type === "assistant" && m.error === undefined && m.message?.id !== undefined) {
            (typeof m.parent_tool_use_id === "string" ? sub : own).add(m.message.id);
        }
    }
    const read: boolean = own.size > 0;
    return { tokens: readTokens(messages), turns: read ? own.size : null, subagentTurns: read ? sub.size : null };
}
