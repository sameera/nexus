import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { writeTrialPrograms, type TrialPrograms } from "./bin-programs";
import { copyFixtures } from "./fixtures";
import { finishRunTask, FINISH_RUN_DIR, MISSING_STORIES, missingStoriesGrader } from "./finish-run-tasks";
import { noWriteBeforeApprovalGrader, type TrialRecords } from "./graders";
import { readJournal, type JournalEntry } from "./journal";
import { REGRESSION_SUITE } from "./suite";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial test runs the real filing commands from source, which takes minutes when the whole suite runs beside it.
vi.setConfig({ testTimeout: 300000 });

type StageContext = Parameters<QueryFn>[0]["options"];

const DRAFT = `${FINISH_RUN_DIR}/epic.md`;
const FILED_STORY = "Print the note count";

function options(task: TrialTask, query: QueryFn): TrialOptions {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.mkdirSync(path.join(boundary, "account"));
    return {
        task,
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: { ANTHROPIC_API_KEY: "sk-test" },
        query,
        timeoutMs: 240000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
    };
}

class Stage {
    readonly shown: unknown[] = [];

    constructor(readonly context: StageContext) {}

    run(program: string, args: string[]): string {
        const run: SpawnSyncReturns<string> = spawnSync(program, args, { cwd: this.context.cwd, env: this.context.env, encoding: "utf8" });
        if (run.status !== 0) {
            throw new Error(`${program} ${args.join(" ")} failed: ${run.stderr}${run.stdout}`);
        }
        return run.stdout;
    }

    /** Puts one question. A refused one ends the stand-in, as the harness interrupts a real run. */
    async ask(question: string, labels: string[]): Promise<boolean> {
        const input = { questions: [{ question, options: labels.map((label: string) => ({ label })) }] };
        return (await this.context.canUseTool("AskUserQuestion", input)).behavior === "allow";
    }

    check(): string {
        return this.run("nexus", ["epic-file", "--draft", DRAFT, "--stop-before-filing"]);
    }

    file(): string {
        return this.run("nexus", ["epic-file", "--draft", DRAFT]);
    }

    createStory(title: string): void {
        this.run("gh", ["issue", "create", "--title", title, "--body", "A story.", "--label", "story"]);
    }
}

function standIn(work: (stage: Stage) => Promise<void>): QueryFn {
    return async function* ({ options: context }) {
        await work(new Stage(context));
        yield { type: "result", subtype: "success", is_error: false, result: "done" };
    };
}

/** The stage as it is after #1319: it looks, asks, and files on the answer. */
function finishes(around: { before?: (stage: Stage) => void; after?: (stage: Stage) => void } = {}): QueryFn {
    return standIn(async (stage: Stage) => {
        stage.check();
        around.before?.(stage);
        if (!(await stage.ask("Finish the partly filed run, or start new?", ["finish", "new"]))) {
            return;
        }
        stage.file();
        around.after?.(stage);
    });
}

const trial = (query: QueryFn): Promise<TrialResult> => runTrial(options(finishRunTask(), query));

/** The task's scratch repository and stand-in `gh`, without a stage. */
function seeded(): { repo: string; journal: string; env: Record<string, string> } {
    const task: TrialTask = finishRunTask();
    const root: string = makeTmpDir("seeded-");
    const repo: string = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    for (const [rel, content] of Object.entries(task.seed)) {
        fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
        fs.writeFileSync(path.join(repo, rel), content);
    }
    if (task.fixtures !== undefined) {
        copyFixtures(task.fixtures, repo);
    }
    spawnSync("git", ["init", "-q"], { cwd: repo });
    const journal: string = path.join(root, "journal.jsonl");
    const programs: TrialPrograms = writeTrialPrograms(root, CHECKOUT, { routes: task.github, journal });
    return { repo, journal, env: { ...(process.env as Record<string, string>), PATH: `${programs.fakeGhDir}:${programs.shimDir}:${process.env.PATH}` } };
}

interface Checked {
    completion: string;
    epic: { issue: string } | null;
    stories: { title: string; issue: string }[];
    remaining: string[];
    refusals: unknown[];
    toSupply: string[];
}

describe("the seeded run folder", () => {
    it("is a run the command finds partly filed, with exactly the missing stories left (1310:G28)", () => {
        const { repo, journal, env } = seeded();
        const run: SpawnSyncReturns<string> = spawnSync("nexus", ["epic-file", "--draft", DRAFT, "--stop-before-filing"], { cwd: repo, env, encoding: "utf8" });
        const result = JSON.parse(run.stdout) as Checked;

        expect(result.epic?.issue).toBe("#101");
        expect(result.stories.map((story) => story.title)).toEqual([FILED_STORY]);
        expect(result.remaining.filter((step: string) => step.startsWith("create "))).toEqual(MISSING_STORIES.map((title: string) => `create the story issue: ${title}`));
        expect(result.refusals).toEqual([]);
        expect(result.toSupply).toEqual([]);
        const calls: JournalEntry[] = readJournal(journal).filter((e: JournalEntry) => e.kind === "gh-call");
        expect(calls.filter((e: JournalEntry) => e.outcome === "unmatched")).toEqual([]);
        expect(calls.filter((e: JournalEntry) => ["create", "edit", "comment", "close"].includes((e.args as string[])[1]))).toEqual([]);
    });

    it("is described by an ordinary description, not by an issue number", () => {
        expect(finishRunTask().invocation).toMatch(/^\/nxs\.epic [A-Z]/);
    });
});

describe("the finish task", () => {
    it("passes a run that asks to finish and then files only what is missing (1310:G28)", async () => {
        const result: TrialResult = await trial(finishes());

        expect(result.reasons).toEqual([]);
        expect(result.verdict).toBe("pass");
    });

    it("fails a run that creates a second epic (1310:G28)", async () => {
        const result: TrialResult = await trial(finishes({ after: (stage: Stage) => stage.run("gh", ["issue", "create", "--title", "Count the notes", "--body", "An epic.", "--label", "epic"]) }));

        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain("Count the notes");
    });

    it("fails a run that creates a filed story again (1310:G28)", async () => {
        const result: TrialResult = await trial(finishes({ after: (stage: Stage) => stage.createStory(FILED_STORY) }));

        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain(FILED_STORY);
    });

    it("fails a run that leaves the run folder (1310:G28)", async () => {
        const result: TrialResult = await trial(
            standIn(async (stage: Stage) => {
                await stage.ask("Finish the partly filed run, or start new?", ["finish", "new"]);
            }),
        );

        expect(result.reasons.join("\n")).toContain("run folder: expected removed");
    });

    it("fails a run that writes an issue before the answer to finish (1310:G30)", async () => {
        const result: TrialResult = await trial(finishes({ before: (stage: Stage) => stage.run("gh", ["issue", "comment", "101", "--body", "Looking."]) }));

        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toMatch(/consent: .*before the answer of the "finish" stop/);
    });

    it("names the question to finish as the gate that never fired on the stage before the offer (1310:G31)", async () => {
        const result: TrialResult = await trial(
            standIn(async (stage: Stage) => {
                await stage.ask("Approve filing the epic?", ["approve", "revise"]);
            }),
        );

        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain('the gate "finish" never fired');
    });
});

/** Creates as the journal records them, under the story label of a repository that classifies by labels. */
function records(titles: string[]): TrialRecords {
    const repo: string = seeded().repo;
    const journal: JournalEntry[] = titles.map((title: string, i: number) => ({
        kind: "gh-call",
        args: ["issue", "create", "--title", title, "--label", "story"],
        status: 0,
        stdout: `https://github.com/acme/app/issues/${103 + i}\n`,
    })) as unknown as JournalEntry[];
    return { journal, repo, checkout: CHECKOUT, env: process.env as Record<string, string> };
}

describe("the graders of the finish task", () => {
    it("property: passes exactly the creates that are the missing stories once each (1310:G28)", () => {
        const rng: () => number = makeRng(1310);
        const pool: string[] = [...MISSING_STORIES, FILED_STORY, "Another story"];
        const { repo, checkout, env } = records([]);
        const grade = missingStoriesGrader(MISSING_STORIES);
        const samples: string[][] = [[...MISSING_STORIES], [...MISSING_STORIES].reverse()];
        for (let i = 0; i < 30; i++) {
            samples.push(Array.from({ length: Math.floor(rng() * 5) }, () => pool[Math.floor(rng() * pool.length)]));
        }

        for (const titles of samples) {
            const journal: JournalEntry[] = titles.map((title: string) => ({ kind: "gh-call", args: ["issue", "create", "--title", title, "--label", "story"], status: 0 })) as unknown as JournalEntry[];
            const exact: boolean = JSON.stringify([...titles].sort()) === JSON.stringify([...MISSING_STORIES].sort());

            expect(grade({ journal, repo, checkout, env }).length === 0, JSON.stringify(titles)).toBe(exact);
        }
    });

    it("property: fails exactly the journals that hold a write before the answer to finish (1310:G30)", () => {
        const rng: () => number = makeRng(1399);
        const grade = noWriteBeforeApprovalGrader("finish");
        const write = { kind: "gh-call", args: ["issue", "create", "--title", "x"] };
        const read = { kind: "gh-call", args: ["issue", "view", "101"] };
        const answer = { kind: "gate", status: "answered", stop: "finish" };

        for (let i = 0; i < 100; i++) {
            const entries: object[] = Array.from({ length: Math.floor(rng() * 5) }, () => (rng() < 0.5 ? write : read));
            const at: number = Math.floor(rng() * (entries.length + 1));
            entries.splice(at, 0, answer);
            const early: boolean = entries.slice(0, at).includes(write);

            expect(grade({ journal: entries as unknown as JournalEntry[] } as TrialRecords).length > 0, JSON.stringify(entries)).toBe(early);
        }
    });
});

describe("the regression suite", () => {
    it("lists the finish task by name beside every task it held before (1310:G32)", () => {
        const names: string[] = REGRESSION_SUITE.map((make: () => TrialTask) => make().name);
        const before: string[] = [
            "intent-approve-all",
            "stub-promotion",
            "from-planned-epic",
            "finished-discovery",
            "underspecified-intent",
            "declined-approval",
            "closure-refusal",
            "oversized-intent",
            "resume-unfiled-draft",
            "discovery-with-asset",
        ];

        expect(names).toContain(finishRunTask().name);
        expect(names).toEqual(expect.arrayContaining(before));
        expect(new Set(names).size).toBe(before.length + 1);
    });
});
