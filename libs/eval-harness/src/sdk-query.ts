import type { QueryFn } from "./trial-runner.js";

/**
 * The default query: the Claude Agent SDK, loaded only when a trial actually runs so that
 * importing the harness (as the ordinary test run does) never loads the SDK or calls a model.
 */
export const sdkQuery: QueryFn = async function* (params) {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const stream = sdk.query({ prompt: params.prompt, options: params.options as Parameters<typeof sdk.query>[0]["options"] });
    yield* stream;
};
