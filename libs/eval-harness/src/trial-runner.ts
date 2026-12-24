import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { writeTrialPrograms } from "./bin-programs.js";
import { completionReportReasons, resultReasons } from "./completion-report.js";
import { diffFingerprints, takeFingerprint, type BoundaryRoots } from "./boundary.js";
import { githubReasons, type CannedTable } from "./fake-gh.js";
import { copyFixtures, fixtureProblems, type TrialFixtures } from "./fixtures.js";
import { createGate, type Gate, type GateScript } from "./gate.js";
import type { Grader, TrialRecords } from "./graders.js";
import { appendJournal, readJournal } from "./journal.js";
import { decideToolUse, type Decision } from "./permission.js";
import { sdkQuery } from "./sdk-query.js";
import { createTrialFolder, resolveTrialsRoot, type TrialFolder } from "./trial-folder.js";
import { buildTrialEnv, requireCredential, type TrialCredential } from "./trial-env.js";

export interface TrialTask {
    name: string;
    /** The stage invocation, such as `/nxs.epic <intent>`. */
    invocation: string;
    /** Files put into the scratch repository before the stage starts, by relative path. */
    seed: Record<string, string>;
    /** Files copied beside the inline seed; one the task's definition does not hold fails the trial. */
    fixtures?: TrialFixtures;
    /** The ordered stops the task expects; each question is answered from it. */
    gate?: GateScript;
    /** The canned answers for GitHub; a call with no matching answer fails the trial. */
    github?: CannedTable;
    /** When true, the stage's final message must be a completion report, or the trial fails. */
    expectsCompletionReport?: boolean;
    /** The assertions applied to the finished trial's records; each reason one returns fails the trial. */
    graders?: Grader[];
}

export interface TrialQueryOptions {
    cwd: string;
    env: Record<string, string>;
    settingSources: string[];
    permissionMode: string;
    systemPrompt: { type: "preset"; preset: string };
    canUseTool: (tool: string, input: Record<string, unknown>) => Promise<Decision>;
    abortController: AbortController;
    model?: string;
}

export type QueryFn = (params: { prompt: string; options: TrialQueryOptions }) => AsyncIterable<unknown>;

export interface TrialOptions {
    task: TrialTask;
    /** The maintainer's checkout; Nexus is installed from it as pointers. */
    checkout: string;
    /** The maintainer's environment; only the credential is read from it. */
    env: Record<string, string | undefined>;
    trialsRoot?: string;
    query?: QueryFn;
    model?: string;
    /** The time limit; a run past it ends as a named failure. */
    timeoutMs?: number;
    /** What the before-and-after comparison covers. Defaults to the checkout and the install location. */
    boundary?: BoundaryRoots;
}

export interface TrialResult {
    verdict: "pass" | "fail";
    reasons: string[];
    model: string;
    folder: TrialFolder;
}

const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;

function git(cwd: string, args: string[], env: Record<string, string>): void {
    const run = spawnSync("git", args, { cwd, env, encoding: "utf8" });
    if (run.status !== 0) {
        throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`);
    }
}

function prepareRepository(folder: TrialFolder, task: TrialTask, env: Record<string, string>): void {
    git(folder.repo, ["init", "-q", "-b", "main"], env);
    for (const [rel, content] of Object.entries(task.seed)) {
        const file: string = path.join(folder.repo, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }
    if (task.fixtures !== undefined) {
        copyFixtures(task.fixtures, folder.repo);
    }
    git(folder.repo, ["add", "-A"], env);
    git(folder.repo, ["-c", "user.name=trial", "-c", "user.email=trial@example.invalid", "commit", "-q", "--allow-empty", "-m", "seed"], env);
}

function installFromCheckout(folder: TrialFolder, checkout: string, env: Record<string, string>): void {
    const run = spawnSync(path.join(checkout, "node_modules", ".bin", "tsx"), [path.join(checkout, "libs", "portable-tools", "src", "nexus-cli.ts"), "install", "--from-checkout", checkout], {
        cwd: folder.repo,
        env,
        encoding: "utf8",
    });
    if (run.status !== 0) {
        throw new Error(`installing Nexus from the checkout failed: ${run.stderr || run.stdout}`);
    }
}

/** Run one trial of one task. Never reuses or deletes a trial folder. */
export async function runTrial(opts: TrialOptions): Promise<TrialResult> {
    const credential: TrialCredential = requireCredential(opts.env);
    const boundary: BoundaryRoots = opts.boundary ?? defaultBoundary(opts);
    const before = takeFingerprint(boundary);

    const folder: TrialFolder = createTrialFolder({ root: opts.trialsRoot ?? resolveTrialsRoot(), taskName: opts.task.name });
    const unseedable: string[] = opts.task.fixtures !== undefined ? fixtureProblems(opts.task.fixtures, folder.repo) : [];
    if (unseedable.length > 0) {
        return recordResult(folder, opts.task.name, unseedable, opts.model ?? "default");
    }
    const programs = writeTrialPrograms(folder.dir, opts.checkout, { routes: opts.task.github ?? [], journal: folder.journal });
    const env: Record<string, string> = buildTrialEnv({ home: folder.home, config: folder.config, credential, ...programs });

    const reasons: string[] = [];
    let model: string | undefined = opts.model;
    let observedModel: string | undefined;
    prepareRepository(folder, opts.task, env);
    installFromCheckout(folder, opts.checkout, env);
    appendJournal(folder.journal, { kind: "trial-start", task: opts.task.name });

    const gate: Gate | undefined = opts.task.gate !== undefined ? createGate(opts.task.gate, folder.journal) : undefined;
    const abortController = new AbortController();
    let timedOut = false;
    const timer: NodeJS.Timeout = setTimeout(() => {
        timedOut = true;
        abortController.abort();
    }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    const query: QueryFn = opts.query ?? sdkQuery;
    const messages: unknown[] = [];
    let streamFailed = false;
    try {
        const stream = query({
            prompt: opts.task.invocation,
            options: {
                cwd: folder.repo,
                env,
                settingSources: ["user", "project"],
                permissionMode: "default",
                systemPrompt: { type: "preset", preset: "claude_code" },
                abortController,
                ...(opts.model !== undefined ? { model: opts.model } : {}),
                canUseTool: (tool: string, input: Record<string, unknown>): Promise<Decision> =>
                    decideToolUse({ tool, input, trialDir: folder.dir, cwd: folder.repo, onQuestion: gate?.onQuestion }),
            },
        });
        for await (const message of stream) {
            fs.appendFileSync(folder.transcript, JSON.stringify(message) + "\n");
            messages.push(message);
            const m = message as { type?: string; subtype?: string; model?: string };
            if (m.type === "system" && m.subtype === "init" && typeof m.model === "string") {
                observedModel = m.model;
            }
        }
    } catch (error) {
        streamFailed = true;
        if (!timedOut) {
            reasons.push(`stage error: ${error instanceof Error ? error.message : String(error)}`);
        }
    } finally {
        clearTimeout(timer);
    }
    const gateReasons: string[] = gate?.finish() ?? [];
    if (!streamFailed && !timedOut) {
        reasons.push(...resultReasons(messages));
        if (opts.task.expectsCompletionReport === true && gateReasons.length === 0) {
            reasons.push(...completionReportReasons(messages));
        }
    }
    for (const reason of gateReasons) {
        reasons.push(`gate: ${reason}`);
    }
    reasons.push(...githubReasons(readJournal(folder.journal)));
    if (timedOut) {
        reasons.push(`timed out after ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS} ms`);
    }

    const records: TrialRecords = { journal: readJournal(folder.journal), transcript: messages, repo: folder.repo, checkout: opts.checkout, env };
    reasons.push(...gradeReasons(opts.task.graders ?? [], records));

    for (const change of diffFingerprints(before, takeFingerprint(boundary))) {
        reasons.push(`the trial changed the maintainer's checkout or account: ${change}`);
    }

    model = model ?? observedModel ?? "default";
    return recordResult(folder, opts.task.name, reasons, model);
}

/** A grader that cannot run fails the trial by name, so the result is still recorded. */
function gradeReasons(graders: Grader[], records: TrialRecords): string[] {
    return graders.flatMap((grade: Grader): string[] => {
        try {
            return grade(records);
        } catch (error) {
            return [`grader error: ${error instanceof Error ? error.message : String(error)}`];
        }
    });
}

function recordResult(folder: TrialFolder, task: string, reasons: string[], model: string): TrialResult {
    const verdict: TrialResult["verdict"] = reasons.length === 0 ? "pass" : "fail";
    fs.writeFileSync(folder.result, JSON.stringify({ verdict, reasons, model, task }, null, 2));
    return { verdict, reasons, model, folder };
}

function defaultBoundary(opts: TrialOptions): BoundaryRoots {
    const named: string | undefined = opts.env.CLAUDE_CONFIG_DIR;
    const account: string = named !== undefined && named.trim() !== "" ? path.resolve(named) : path.join(os.homedir(), ".claude");
    return { checkout: opts.checkout, account };
}
