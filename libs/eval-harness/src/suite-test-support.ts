import * as fs from "node:fs";
import * as path from "node:path";
import { CHECKOUT, makeTmpDir } from "./test-support.js";
import type { QueryFn, TrialOptions, TrialTask } from "./trial-runner.js";

/** Model usage as a result message reports it, for one model. */
export function usage(input: number, output: number, cacheRead = 0, cacheWrite = 0): Record<string, number> {
    return { inputTokens: input, outputTokens: output, cacheReadInputTokens: cacheRead, cacheCreationInputTokens: cacheWrite };
}

export const SUCCESS = { type: "result", subtype: "success", is_error: false, result: "done", modelUsage: { m: usage(1, 2) } };

/** A stage stand-in that streams the given messages. */
export function streams(...messages: unknown[]): QueryFn {
    return async function* () {
        yield* messages;
    };
}

export function plainTask(name: string, extra: Partial<TrialTask> = {}): TrialTask {
    return { name, invocation: "/nxs.epic add a thing", seed: { "a.md": "a" }, ...extra };
}

/** A trial's surroundings in throwaway directories, with no model behind it. */
export function surroundings(query: QueryFn = streams(SUCCESS)): Omit<TrialOptions, "task"> {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.mkdirSync(path.join(boundary, "account"));
    return {
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: { ANTHROPIC_API_KEY: "sk-test" },
        query,
        timeoutMs: 120000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
    };
}
