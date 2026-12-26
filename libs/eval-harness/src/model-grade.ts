/**
 * The model grade of the story bodies a trial filed, against the epic gate's own rubric. It is
 * recorded beside the code verdict and never changes it. The grader is given the rubric and the
 * bodies under neutral labels, and nothing else about the trial.
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { filedStories, type FiledStory } from "./graders.js";
import { readJournal } from "./journal.js";
import { GRADER_MODEL } from "./models.js";
import { buildTrialEnv, type TrialCredential } from "./trial-env.js";
import type { TrialFolder } from "./trial-folder.js";

export interface GraderQueryOptions {
    cwd: string;
    env: Record<string, string>;
    model: string;
    systemPrompt: string;
    /** Empty: the grader has no tools. */
    tools: string[];
    /** Empty: the grader loads no settings. */
    settingSources: Array<"user" | "project" | "local">;
    strictMcpConfig: boolean;
    persistSession: boolean;
    abortController: AbortController;
}

export type GraderQueryFn = (params: { prompt: string; options: GraderQueryOptions }) => AsyncIterable<unknown>;

export interface Fault {
    /** The faulted story's issue number. */
    story: number | undefined;
    title: string;
    rule: string;
}

export type ModelGrade =
    | { status: "graded"; model: string; rubric: string; faults: Fault[] }
    | { status: "not-applicable" }
    | { status: "missing"; model: string; cause: string };

const RUBRIC_SECTIONS: string[] = ["Acceptance-criteria quality", "Story well-formedness"];
const ATTEMPTS = 2;
const CALL_TIMEOUT_MS = 5 * 60 * 1000;

const INSTRUCTIONS = [
    "You grade the quality of user stories and their acceptance criteria against the rubric below.",
    "You are given only the story bodies, each under a label such as S1. Judge nothing else.",
    "A body may not state its story type or its size. Do not fault a story for leaving either out.",
    "When a body states no story type, fault its criteria only if they meet neither the user-story rule nor the system-story rule.",
    'Reply with one JSON object and no other text: {"faults":[{"story":"S1","rule":"<the rule the story fails>"}]}.',
    "State the rule by what it requires, not by its section heading.",
    "Give one entry for each rule a story fails. Give an empty list when no story fails a rule.",
].join("\n");

/** The rubric's two sections of the epic gate agent, read as they are now. */
function readRubric(checkout: string): { text: string; fingerprint: string } {
    const agent: string = path.join(checkout, "components", "agents", "nxs-epic-gate.md");
    const lines: string[] = fs.readFileSync(agent, "utf8").split("\n");
    const sections: string[] = RUBRIC_SECTIONS.map((title: string): string => {
        const start: number = lines.findIndex((line: string) => line.startsWith("### ") && line.includes(title));
        if (start < 0) {
            throw new Error(`the rubric section "${title}" is missing from ${agent}`);
        }
        const length: number = lines.slice(start + 1).findIndex((line: string) => /^#{1,3} /.test(line));
        return lines.slice(start, length < 0 ? lines.length : start + 1 + length).join("\n").trim();
    });
    const text: string = sections.join("\n\n");
    return { text, fingerprint: createHash("sha256").update(text).digest("hex").slice(0, 12) };
}

function parseFaults(reply: string, stories: FiledStory[]): Fault[] {
    const json: string = reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);
    const faults: unknown = (JSON.parse(json) as { faults?: unknown }).faults;
    if (!Array.isArray(faults)) {
        throw new Error("the reply holds no list of faults");
    }
    return faults.map((fault: { story?: unknown; rule?: unknown }): Fault => {
        const story: FiledStory | undefined = stories[Number(/^S(\d+)$/.exec(String(fault?.story))?.[1]) - 1];
        if (story === undefined || typeof fault.rule !== "string" || fault.rule === "") {
            throw new Error(`the reply holds a fault that names no story or no rule: ${JSON.stringify(fault)}`);
        }
        return { story: story.number, title: story.title, rule: fault.rule };
    });
}

async function ask(query: GraderQueryFn, prompt: string, options: Omit<GraderQueryOptions, "abortController">): Promise<string> {
    const abortController = new AbortController();
    const timer: NodeJS.Timeout = setTimeout(() => abortController.abort(), CALL_TIMEOUT_MS);
    try {
        for await (const message of query({ prompt, options: { ...options, abortController } })) {
            const m = message as { type?: string; subtype?: string; is_error?: boolean; result?: string };
            if (m.type === "result") {
                if (m.subtype !== "success" || m.is_error === true) {
                    throw new Error(`the grading call failed: ${m.result ?? m.subtype}`);
                }
                return m.result ?? "";
            }
        }
        throw new Error("the grading call ended with no result message");
    } finally {
        clearTimeout(timer);
    }
}

export interface GradeOptions {
    folder: TrialFolder;
    checkout: string;
    credential: TrialCredential;
    query: GraderQueryFn;
}

/**
 * Grade one finished trial from its kept records. A trial that filed no story makes no call. A
 * failed call is tried once more; whatever still stops the grading is recorded as a missing grade.
 */
export async function gradeTrial(opts: GradeOptions): Promise<ModelGrade> {
    const { folder, checkout, credential, query } = opts;
    const missing = (thrown: unknown): ModelGrade => ({ status: "missing", model: GRADER_MODEL, cause: thrown instanceof Error ? thrown.message : String(thrown) });
    try {
        if (!fs.existsSync(folder.journal)) {
            return missing(`the trial's records are gone: ${folder.journal}`);
        }
        const env: Record<string, string> = buildTrialEnv({ home: folder.home, config: folder.config, credential, fakeGhDir: folder.dir, shimDir: folder.dir });
        const stories: FiledStory[] = filedStories({ journal: readJournal(folder.journal), repo: folder.repo, checkout, env });
        if (stories.length === 0) {
            return { status: "not-applicable" };
        }
        const rubric = readRubric(checkout);
        const prompt: string = stories.map((story: FiledStory, i: number) => `## S${i + 1}\n\n${story.body}`).join("\n\n");
        // Its own empty home and working folder, so nothing the stage wrote or loaded reaches the grader.
        const own: string = fs.mkdtempSync(path.join(folder.dir, "grading-"));
        const options: Omit<GraderQueryOptions, "abortController"> = {
            cwd: own,
            env: { ...env, HOME: own, CLAUDE_CONFIG_DIR: own },
            model: GRADER_MODEL,
            systemPrompt: `${INSTRUCTIONS}\n\n# Rubric\n\n${rubric.text}`,
            tools: [],
            settingSources: [],
            strictMcpConfig: true,
            persistSession: false,
        };
        let failed: unknown;
        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
            try {
                const faults: Fault[] = parseFaults(await ask(query, prompt, options), stories);
                return { status: "graded", model: GRADER_MODEL, rubric: rubric.fingerprint, faults };
            } catch (thrown) {
                failed = thrown;
            }
        }
        return missing(failed);
    } catch (thrown) {
        return missing(thrown);
    }
}
