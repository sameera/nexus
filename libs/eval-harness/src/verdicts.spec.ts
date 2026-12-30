import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { classifyEnding, type Ending } from "./ending";
import type { GateScript } from "./gate";
import { expectedIssuesGrader, type TrialRecords } from "./graders";
import type { JournalEntry } from "./journal";
import { SUITES } from "./suite";
import { streams, SUCCESS, surroundings, plainTask } from "./suite-test-support";
import { CHECKOUT, cleanTmpDirs, makeRng } from "./test-support";
import { runTrial, type QueryFn, type TrialResult } from "./trial-runner";

afterEach(cleanTmpDirs);

const API_ERRORS: string[] = ["authentication_failed", "oauth_org_not_allowed", "account_on_hold", "verification_required", "billing_error", "cloud_credential_error", "rate_limit", "overloaded", "server_error", "model_not_found"];

const apiError = (error: string, parent: string | null = null): unknown => ({ type: "assistant", parent_tool_use_id: parent, error, message: { id: "x", model: "<synthetic>", content: [] } });
const said = (id: string): unknown => ({ type: "assistant", parent_tool_use_id: null, message: { id, content: [{ type: "text", text: "hi" }] } });
const failedResult = { type: "result", subtype: "success", is_error: true, result: "API Error" };
const retryWait = { type: "system", subtype: "api_retry", attempt: 1, error: "rate_limit" };
const limitRefused = { type: "rate_limit_event", rate_limit_info: { status: "rejected" } };

const ending = (messages: unknown[], extra: Partial<Ending> = {}): Ending => ({ messages, refused: false, ...extra });

describe("how a trial's ending is classified", () => {
    it("(1292:G5) reports a lost credential as an error with its cause, counted as neither pass nor fail", async () => {
        const result: TrialResult = await runTrial({ ...surroundings(streams(apiError("authentication_failed"), failedResult)), task: plainTask("t") });
        expect(result.verdict).toBe("error");
        expect(result.error?.cause).toContain("authentication_failed");
        expect(result.error?.stopsRun).toBe(true);
        expect(JSON.parse(fs.readFileSync(result.folder.result, "utf8")).verdict).toBe("error");
    });

    it("(1292:G5) reports a failed scratch repository or install step as an error", async () => {
        const result: TrialResult = await runTrial({ ...surroundings(), checkout: path.join(CHECKOUT, "no-such-checkout"), task: plainTask("t") });
        expect(result.verdict).toBe("error");
        expect(result.error?.cause).toMatch(/install/);
    });

    it("(1292:G5) reports a grader that could not run as an error", async () => {
        const broken = (): string[] => {
            throw new Error("cannot read");
        };
        const result: TrialResult = await runTrial({ ...surroundings(), task: plainTask("t", { graders: [broken] }) });
        expect(result.verdict).toBe("error");
        expect(result.error?.cause).toContain("cannot read");
    });

    it("(1292:G5) reports a stage that died, or ended with no result message, as an error", async () => {
        const dies: QueryFn = async function* () {
            yield said("a");
            throw new Error("process exited with code 1");
        };
        for (const query of [dies, streams(said("a"))]) {
            const result: TrialResult = await runTrial({ ...surroundings(query), task: plainTask("t") });
            expect(result.verdict).toBe("error");
        }
    });

    it("(1292:G5) reports a stage whose process died after an earlier successful result as an error", async () => {
        const dies: QueryFn = async function* () {
            yield SUCCESS;
            yield said("a");
            throw new Error("process exited with code 137");
        };
        const result: TrialResult = await runTrial({ ...surroundings(dies), task: plainTask("t") });
        expect(result.verdict).toBe("error");
        expect(result.error?.cause).toContain("lost the run");
        expect(result.error?.stopsRun).toBe(false);
    });

    it("(1292:G5) property: every listed model service cause is an outside cause, wherever earlier messages fall", () => {
        const rng: () => number = makeRng(12925);
        for (let i = 0; i < 200; i++) {
            const error: string = API_ERRORS[Math.floor(rng() * API_ERRORS.length)];
            const before: unknown[] = Array.from({ length: Math.floor(rng() * 5) }, (_, n) => said(`m${n}`));
            const after: unknown[] = rng() < 0.5 ? [failedResult] : [];
            expect(classifyEnding(ending([...before, apiError(error), ...after]))?.cause).toContain(error);
        }
    });

    it("(1292:G6) fails a trial whose ending is not on the list", async () => {
        const unsuccessful = { type: "result", subtype: "error_max_turns", is_error: true };
        for (const messages of [[said("a"), unsuccessful], [apiError("invalid_request"), failedResult], [apiError("unknown"), failedResult]]) {
            const result: TrialResult = await runTrial({ ...surroundings(streams(...messages)), task: plainTask("t") });
            expect(result.verdict).toBe("fail");
            expect(result.error).toBeUndefined();
        }
    });

    it("(1292:G6) does not treat an API error the run recovered from, or a subagent's, as the ending", () => {
        expect(classifyEnding(ending([apiError("server_error"), said("b"), SUCCESS]))).toBeUndefined();
        expect(classifyEnding(ending([said("a"), apiError("rate_limit", "toolu_1"), said("b"), SUCCESS]))).toBeUndefined();
    });

    it("fails a run that responded after a rejected usage limit and then ended for its own reason", async () => {
        const ownReason = { type: "result", subtype: "error_max_turns", is_error: true };
        const result: TrialResult = await runTrial({ ...surroundings(streams(said("a"), limitRefused, said("b"), ownReason)), task: plainTask("t") });
        expect(result.verdict).toBe("fail");
        expect(result.error).toBeUndefined();
    });

    it("reports a rejected usage limit as an error that stops the run when the stage never responded after it", () => {
        const allowed = { type: "rate_limit_event", rate_limit_info: { status: "allowed" } };
        // An error in place of a response, and a subagent's response, do not show that the stage went on.
        for (const messages of [
            [limitRefused],
            [said("a"), limitRefused],
            [limitRefused, said("a"), limitRefused],
            [said("a"), allowed, limitRefused, { type: "user" }],
            [said("a"), limitRefused, apiError("unknown")],
            [said("a"), limitRefused, { ...(said("b") as object), parent_tool_use_id: "toolu_1" }],
        ]) {
            expect(classifyEnding(ending([...messages, failedResult])), JSON.stringify(messages)).toEqual({ cause: "the usage limit was reached", stopsRun: true });
        }
        expect(classifyEnding(ending([said("a"), limitRefused, allowed, failedResult]))).toBeUndefined();
    });

    it("(1292:G6) property: a run that ends in a successful result has no outside cause unless its process then died, and a refused question never has one", () => {
        const rng: () => number = makeRng(12926);
        const pool: unknown[] = [said("a"), retryWait, limitRefused, apiError("rate_limit"), apiError("authentication_failed", "toolu_1")];
        for (let i = 0; i < 200; i++) {
            const noise: unknown[] = Array.from({ length: Math.floor(rng() * 6) }, () => pool[Math.floor(rng() * pool.length)]);
            expect(classifyEnding(ending([...noise, said("z"), SUCCESS]))).toBeUndefined();
            expect(classifyEnding(ending([...noise, said("z"), SUCCESS], { streamError: "exited" }))?.cause).toContain("lost the run");
            expect(classifyEnding(ending([...noise, SUCCESS], { refused: true, streamError: "exited" }))).toBeUndefined();
            expect(classifyEnding(ending(noise, { refused: true, timedOut: { lastEvent: retryWait } }))).toBeUndefined();
        }
    });

    it("(1292:G7) a time limit is an error only when the last event was a wait on the model service", async () => {
        const hangsAfter = (last: unknown): QueryFn =>
            async function* ({ options }) {
                yield said("a");
                yield last;
                await new Promise<void>((resolve) => options.abortController.signal.addEventListener("abort", () => resolve()));
                throw new Error("aborted");
            };
        const waiting: TrialResult = await runTrial({ ...surroundings(hangsAfter(retryWait)), timeoutMs: 50, task: plainTask("t") });
        expect(waiting.verdict).toBe("error");
        const working: TrialResult = await runTrial({ ...surroundings(hangsAfter(said("b"))), timeoutMs: 50, task: plainTask("t") });
        expect(working.verdict).toBe("fail");
        expect(working.reasons.join("\n")).toContain("timed out");
    });

    it("(1292:G6, 1292:G7) keeps a time limit that was no service wait a fail, even when a grader could not run", () => {
        expect(classifyEnding(ending([said("a")], { timedOut: { lastEvent: said("a") }, graderError: "cannot read" }))).toBeUndefined();
        expect(classifyEnding(ending([said("a")], { timedOut: { lastEvent: retryWait }, graderError: "cannot read" }))?.cause).toContain("time limit");
    });

    it("(1292:G7) property: only a last event that is a wait on the service makes a time limit an error", () => {
        const rng: () => number = makeRng(12927);
        const waits: unknown[] = [retryWait, limitRefused];
        const others: unknown[] = [said("a"), SUCCESS, { type: "rate_limit_event", rate_limit_info: { status: "allowed" } }, { type: "system", subtype: "init" }, undefined];
        for (let i = 0; i < 200; i++) {
            const isWait: boolean = rng() < 0.5;
            const pool: unknown[] = isWait ? waits : others;
            const lastEvent: unknown = pool[Math.floor(rng() * pool.length)];
            expect(classifyEnding(ending([retryWait, said("a")], { timedOut: { lastEvent } })) !== undefined).toBe(isWait);
        }
    });
});

const APPROVAL: GateScript = [{ name: "approval", questions: [{ match: { labels: ["approve", "revise"] }, answer: { label: "revise" } }] }];

/** A stage that asks a question the script does not expect, then dies the way an interrupted run does. */
const asksUnexpected = (acted: string[] = []): QueryFn =>
    async function* ({ options }) {
        const decision = await options.canUseTool("AskUserQuestion", { questions: [{ question: "Surprise?", options: [{ label: "yes" }] }] });
        if (decision.behavior === "allow" || decision.interrupt !== true) {
            acted.push("acted");
        }
        yield { type: "result", subtype: "error_during_execution", is_error: true };
        throw new Error("interrupted");
    };

describe("failure reasons", () => {
    it("(1292:G12) names in every reason the check that raised it", async () => {
        const result: TrialResult = await runTrial({
            ...surroundings(streams({ type: "result", subtype: "success", is_error: false, result: "no report" })),
            task: plainTask("t", { gate: APPROVAL, expectsCompletionReport: true, graders: [() => ["run folder: gone"], () => ["no prefix here at all"]] }),
        });
        expect(result.failures.length).toBeGreaterThanOrEqual(3);
        for (const failure of result.failures) {
            expect(failure.check).not.toBe("");
            expect(failure.reason.startsWith(`${failure.check}:`)).toBe(true);
        }
        expect(result.failures.map((f) => f.check)).toEqual(expect.arrayContaining(["gate", "run folder", "grader"]));
    });

    it("(1292:G12) property: whatever a grader reports, its reason names a check", async () => {
        const rng: () => number = makeRng(129212);
        const alphabet = "ab : -/#1\n";
        const messages: string[] = Array.from({ length: 25 }, () => Array.from({ length: Math.floor(rng() * 20) }, () => alphabet[Math.floor(rng() * alphabet.length)]).join(""));
        const result: TrialResult = await runTrial({ ...surroundings(), task: plainTask("t", { graders: [() => messages] }) });
        expect(result.failures).toHaveLength(messages.length);
        result.failures.forEach((failure, i) => {
            expect(failure.check).not.toBe("");
            expect(failure.reason.startsWith(`${failure.check}:`)).toBe(true);
            expect(failure.reason).toContain(messages[i]);
        });
    });

    it("(1292:G13) keeps what follows from a refused question and marks it", async () => {
        const result: TrialResult = await runTrial({ ...surroundings(asksUnexpected()), task: plainTask("t", { gate: APPROVAL }) });
        expect(result.verdict).toBe("fail");
        const direct = result.failures.filter((f) => !f.consequence).map((f) => f.reason);
        const followed = result.failures.filter((f) => f.consequence).map((f) => f.reason).join("\n");
        expect(direct).toHaveLength(1);
        expect(direct[0]).toContain("Surprise?");
        expect(followed).toContain("interrupted");
        expect(followed).toContain("error_during_execution");
        expect(followed).toContain("never fired");
        expect(result.reasons.filter((r) => r.includes("follows from the refused question"))).toHaveLength(result.failures.length - 1);
    });

    it.each([...SUITES.regression, ...SUITES.target].map((make) => [make().name, make] as const))("(1292:G13) %s blames only the gate when a refused question ends it", async (_name, make) => {
        const result: TrialResult = await runTrial({ ...surroundings(asksUnexpected()), task: make() });
        expect(result.verdict).toBe("fail");
        expect(result.failures.filter((f) => !f.consequence).map((f) => f.check)).toEqual(["gate"]);
    }, 120000);

    it("(1292:G13) marks a time limit reached after a refused question, and no other", async () => {
        const lingers = (options: string[]): QueryFn =>
            async function* ({ options: o }) {
                yield said("a");
                await o.canUseTool("AskUserQuestion", { questions: [{ question: "Which?", options: options.map((label) => ({ label })) }] });
                await new Promise<void>((resolve) => o.abortController.signal.addEventListener("abort", () => resolve()));
                throw new Error("aborted");
            };
        for (const [options, follows] of [[["yes"], true], [["approve", "revise"], false]] as const) {
            const result: TrialResult = await runTrial({ ...surroundings(lingers([...options])), timeoutMs: 200, task: plainTask("t", { gate: APPROVAL }) });
            expect(result.verdict).toBe("fail");
            expect(result.failures.filter((f) => f.check === "time-limit").map((f) => f.consequence)).toEqual([follows]);
        }
    });

    it("(1292:G13) property: a stop that never fired is marked only when a question was refused", async () => {
        const rng: () => number = makeRng(129213);
        for (let i = 0; i < 4; i++) {
            const stops: GateScript = Array.from({ length: 1 + Math.floor(rng() * 3) }, (_, n) => ({ ...APPROVAL[0], name: `stop-${n}` }));
            for (const refuses of [true, false]) {
                const result: TrialResult = await runTrial({ ...surroundings(refuses ? asksUnexpected() : streams(SUCCESS)), task: plainTask("t", { gate: stops }) });
                const unfired = result.failures.filter((f) => f.reason.includes("never fired"));
                expect(unfired).toHaveLength(stops.length);
                expect(unfired.every((f) => f.consequence === refuses)).toBe(true);
            }
        }
    });

    it("(1292:G12, 1292:G13) lets a task's changed-behaviour check claim a refused question, which the gate check then does not count", async () => {
        const result: TrialResult = await runTrial({
            ...surroundings(asksUnexpected()),
            task: plainTask("t", {
                gate: APPROVAL,
                changedBehaviour: { check: "one size question", claimsRefusal: (asked) => (asked[0].options.includes("yes") ? "asked twice" : undefined) },
            }),
        });
        const direct = result.failures.filter((f) => !f.consequence);
        expect(direct.map((f) => f.check)).toEqual(["one size question"]);
    });
});

describe("existing behaviour", () => {
    it("(1292:G40) a trial leaves the stage file and the epic gate as they were", async () => {
        const files: string[] = ["components/commands/nxs.epic.md", "components/agents/nxs-epic-gate.md"].map((f) => path.join(CHECKOUT, f));
        const before: Buffer[] = files.map((f) => fs.readFileSync(f));
        await runTrial({ ...surroundings(), task: plainTask("t") });
        expect(files.map((f) => fs.readFileSync(f))).toEqual(before);
    });

    it("(1292:G41) a question the script does not expect ends the run before the stage can act on it", async () => {
        const acted: string[] = [];
        const result: TrialResult = await runTrial({ ...surroundings(asksUnexpected(acted)), task: plainTask("t", { gate: APPROVAL }) });
        expect(acted).toEqual([]);
        expect(result.verdict).toBe("fail");
    });

    it("(1292:G42) property: the shared graders judge the same whatever the titles are, with no model credential", () => {
        const rng: () => number = makeRng(129242);
        const seeded = spawnSync("git", ["init", "-q"], { cwd: surroundings().trialsRoot });
        expect(seeded.status).toBe(0);
        const repo: string = surroundings().trialsRoot as string;
        const grader = expectedIssuesGrader([{ kind: "epic", count: "one" }, { kind: "story", count: "one-or-more" }]);
        const judge = (titles: string[]): number => {
            const journal: JournalEntry[] = titles.map((title, i) => ({ kind: "gh-call", args: ["issue", "create", "--title", title, "--label", i === 0 ? "epic" : "story"], status: 0 }));
            const records: TrialRecords = { journal, repo, checkout: CHECKOUT, env: { PATH: process.env.PATH ?? "", HOME: repo } };
            return grader(records).length;
        };
        for (let i = 0; i < 3; i++) {
            expect(judge([`Epic ${rng()}`, `Story ${rng()}`, `${rng()}`])).toBe(0);
        }
    });
});
