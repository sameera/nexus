/** The three headings every Nexus stage's completion report carries, in this order. */
export const COMPLETION_REPORT_HEADINGS: readonly string[] = ["Blocked on me", "Changed", "Found"];

/** Whether a run that owes a completion report ended with one. */
export type CompletionReportState = "present" | "missing";

interface ResultMessage {
    type: "result";
    subtype?: unknown;
    is_error?: unknown;
    result?: unknown;
}

function lastResult(messages: readonly unknown[]): ResultMessage | undefined {
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i] as { type?: unknown } | null;
        if (m !== null && typeof m === "object" && m.type === "result") {
            return m as ResultMessage;
        }
    }
    return undefined;
}

/** Why the run did not end with a successful result message; empty when it did. */
export function resultReasons(messages: readonly unknown[]): string[] {
    const result: ResultMessage | undefined = lastResult(messages);
    if (result === undefined) {
        return ["the stage ended without a result message"];
    }
    if (result.subtype !== "success" || result.is_error === true) {
        return [`the stage ended with a ${String(result.subtype)} result${result.is_error === true ? " marked as an error" : ""}`];
    }
    return [];
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A line that is the heading itself: a markdown heading or a bold label, optionally ending in a colon. */
function headingLine(heading: string): RegExp {
    const name: string = escapeRegExp(heading);
    return new RegExp(`^\\s*(?:#{1,6}\\s+${name}\\s*:?\\s*$|\\*\\*${name}\\s*:?\\s*\\*\\*|__${name}\\s*:?\\s*__)`, "i");
}

/**
 * Why the stage's final message is not a completion report; empty when it is. The report is the
 * final result's text, and it must carry every heading of the run-discipline layout, in order.
 */
export function completionReportReasons(messages: readonly unknown[]): string[] {
    const result: ResultMessage | undefined = lastResult(messages);
    const text: string = typeof result?.result === "string" ? result.result : "";
    const lines: string[] = text.split("\n");
    let from = 0;
    const missing: string[] = [];
    for (const heading of COMPLETION_REPORT_HEADINGS) {
        const pattern: RegExp = headingLine(heading);
        const at: number = lines.findIndex((line: string, i: number) => i >= from && pattern.test(line));
        if (at === -1) {
            missing.push(heading);
        } else {
            from = at + 1;
        }
    }
    if (missing.length === 0) {
        return [];
    }
    return [`the stage's final message is not a completion report: no ${missing.map((h: string) => `"${h}"`).join(", ")} heading in order`];
}
