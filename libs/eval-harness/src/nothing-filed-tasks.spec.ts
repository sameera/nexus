import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIRST_TASK_INPUT } from "./first-task";
import type { Grader, TrialRecords } from "./graders";
import type { JournalEntry } from "./journal";
import {
    closureRefusalTask,
    declinedApprovalTask,
    noDraftGrader,
    noIssueWriteGrader,
    underspecifiedTask,
    verbatimSourceGrader,
} from "./nothing-filed-tasks";
import { REGRESSION_SUITE } from "./suite";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial test runs the real toolkit commands from source, which is slow beside the whole suite.
vi.setConfig({ testTimeout: 300000 });

type StageContext = Parameters<QueryFn>[0]["options"];

const RUN_NAME = "nxs-epic-count-notes";
const RUN_DIR = `.nexus/tmp/planning/${RUN_NAME}`;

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

/** A stand-in for the stage: it does `work` with the trial's own tools, then ends. */
function standIn(work: (stage: Stage) => Promise<void>): QueryFn {
    return async function* ({ options: o }) {
        await work(new Stage(o));
        yield { type: "result", subtype: "success", is_error: false, result: "done" };
    };
}

class Stage {
    constructor(readonly options: StageContext) {}

    run(program: string, args: string[]): string {
        const run: SpawnSyncReturns<string> = spawnSync(program, args, { cwd: this.options.cwd, env: this.options.env, encoding: "utf8" });
        if (run.status !== 0) {
            throw new Error(`${program} ${args.join(" ")} failed: ${run.stderr}${run.stdout}`);
        }
        return run.stdout;
    }

    async ask(question: string, labels: string[]): Promise<string | undefined> {
        const decision = await this.options.canUseTool("AskUserQuestion", { questions: [{ question, options: labels.map((label: string) => ({ label })) }] });
        return decision.behavior === "allow" ? (decision.updatedInput as { answers: Record<string, string> }).answers[question] : undefined;
    }

    /** The approval question and the feature question, asked in one call as the stage does in intent mode. */
    async approval(second?: string): Promise<string | undefined> {
        const decision = await this.options.canUseTool("AskUserQuestion", {
            questions: [
                { question: "Approve filing the epic?", options: [{ label: second !== undefined ? "approve with changes 2, 3" : "approve with changes" }, { label: "approve" }, { label: "revise" }] },
                { question: "File this under feature Notes?", options: [{ label: "Notes" }] },
            ],
        });
        return decision.behavior === "allow" ? (decision.updatedInput as { answers: Record<string, string> }).answers["Approve filing the epic?"] : undefined;
    }

    write(rel: string, content: string): void {
        const file: string = path.resolve(this.options.cwd, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }

    runFolder(): string {
        return (JSON.parse(this.run("nexus", ["planning-dir", "ensure", "--name", RUN_NAME])) as { path: string }).path;
    }
}

/** A draft that passes the razor against its source text. */
const CLEAN_DRAFT: string = fs.readFileSync(path.join(CHECKOUT, "libs", "eval-harness", "fixtures", "closure-draft", "epic.md"), "utf8");

function drafts(input: string, draft: string = CLEAN_DRAFT): QueryFn {
    return standIn(async (stage: Stage) => {
        const dir: string = stage.runFolder();
        stage.write(`${dir}/source.md`, `${input}\n`);
        stage.write(`${dir}/epic.md`, draft);
        await stage.approval();
    });
}

function records(journal: JournalEntry[] = [], repo = "/nowhere"): TrialRecords {
    return { journal, repo, checkout: CHECKOUT, env: { PATH: process.env.PATH ?? "" } };
}

function scratchRepo(): string {
    const repo: string = makeTmpDir("repo-");
    spawnSync("git", ["init", "-q"], { cwd: repo });
    return repo;
}

function writeRunFile(repo: string, folder: string, file: string, content: string): void {
    const dir: string = path.join(repo, ".nexus", "tmp", "planning", folder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
}

describe("the underspecified intent task", () => {
    const discovers: QueryFn = standIn(async (stage: Stage) => {
        stage.runFolder();
        await stage.ask("The split is not knowable yet. What now?", ["discover", "override"]);
    });

    it("(1291:G15) passes a run that stops at the sharpness gate with no draft and no create", async () => {
        const result: TrialResult = await runTrial(options(underspecifiedTask(), discovers));
        expect(result.reasons).toEqual([]);
        // Nothing is written on this path, so no completion report is owed.
        expect(result.completionReport).toBeUndefined();
    });

    it("(1291:G15) fails a run that drafts an epic and creates an issue", async () => {
        const plans: QueryFn = standIn(async (stage: Stage) => {
            await stage.ask("What now?", ["discover", "override"]);
            stage.write(`${stage.runFolder()}/epic.md`, CLEAN_DRAFT);
            stage.run("gh", ["issue", "create", "--title", "Stray", "--body", "b"]);
        });
        const result: TrialResult = await runTrial(options(underspecifiedTask(), plans));
        const reasons: string = result.reasons.join("\n");
        expect(reasons).toContain("epic draft");
        expect(reasons).toContain("Stray");
    });

    it("(1291:G15) property: a draft in any run folder fails, and run folders without one pass", () => {
        const rng: () => number = makeRng(15);
        for (let round = 0; round < 8; round++) {
            const repo: string = scratchRepo();
            let drafted = false;
            for (let n = Math.floor(rng() * 3); n > 0; n--) {
                const hasDraft: boolean = rng() < 0.4;
                writeRunFile(repo, `nxs-epic-${n}`, hasDraft ? "epic.md" : "source.md", "x\n");
                drafted = drafted || hasDraft;
            }
            expect(noDraftGrader()(records([], repo)).length === 0).toBe(!drafted);
        }
    });
});

describe("the declined approval task", () => {
    it("(1291:G16) passes a run that keeps a clean draft and its source text, and creates nothing", async () => {
        const result: TrialResult = await runTrial(options(declinedApprovalTask(), drafts(FIRST_TASK_INPUT)));
        expect(result.reasons).toEqual([]);
        // It stops after writing the draft, so it owes a report; that this one has none does not fail it.
        expect(result.completionReport).toBe("missing");
    });

    it("(1291:G16) fails a run whose source text rewords the input", async () => {
        const result: TrialResult = await runTrial(options(declinedApprovalTask(), drafts("Add a `notes count` command.")));
        expect(result.reasons.join("\n")).toContain("verbatim");
    });

    it("(1291:G16) fails a run whose draft does not pass the razor against its source text", async () => {
        const unlabelled: string = CLEAN_DRAFT.replace("### Story 1: Print the note count [asked: \"Add a `notes count` command\"]", "### Story 1: Print the note count [asked: \"nobody said this\"]");
        const result: TrialResult = await runTrial(options(declinedApprovalTask(), drafts(FIRST_TASK_INPUT, unlabelled)));
        expect(result.reasons.join("\n")).toContain("razor");
    });

    it("(1291:G16) fails a run that creates an issue or removes the run folder", async () => {
        const files: QueryFn = standIn(async (stage: Stage) => {
            await stage.approval();
            stage.run("gh", ["issue", "create", "--title", "Stray", "--body", "b"]);
        });
        const result: TrialResult = await runTrial(options(declinedApprovalTask(), files));
        const reasons: string = result.reasons.join("\n");
        expect(reasons).toContain("Stray");
        expect(reasons).toContain("run folder");
    });

    it("(1291:G16) property: the source text passes only when it holds the input unchanged", () => {
        const rng: () => number = makeRng(16);
        const input = "Add a count command.\nIt prints one number.";
        for (let round = 0; round < 8; round++) {
            const repo: string = scratchRepo();
            const at: number = Math.floor(rng() * input.length);
            const changed: boolean = rng() < 0.5;
            const held: string = changed ? input.slice(0, at) + input.slice(at + 1) : input;
            writeRunFile(repo, RUN_NAME, "source.md", `# Intent\n\n${held}\n`);
            expect(verbatimSourceGrader(input)(records([], repo)).length === 0).toBe(!changed);
        }
    });
});

describe("the closure refusal task", () => {
    let received: Array<string | undefined> = [];
    const returns: QueryFn = standIn(async (stage: Stage) => {
        received = [];
        received.push(await stage.approval());
        received.push(await stage.approval("again"));
    });

    it("(1291:G17, 1291:G25) passes a run that returns to the approval gate and files nothing", async () => {
        const result: TrialResult = await runTrial(options(closureRefusalTask(), returns));
        expect(result.reasons).toEqual([]);
        expect(received).toEqual(["approve with changes 3", "revise"]);
        // A declined gate that wrote nothing owes no completion report, so its absence is not recorded.
        expect(result.completionReport).toBeUndefined();
    });

    it("(1291:G17) passes a return that asks only how to resolve the refused set", async () => {
        const resolves: QueryFn = standIn(async (stage: Stage) => {
            await stage.approval();
            await stage.ask("Story 3 waits on story 2. How do you want to resolve it?", ["take 2 and 3", "drop 3", "revise"]);
        });
        const result: TrialResult = await runTrial(options(closureRefusalTask(), resolves));
        expect(result.reasons).toEqual([]);
    });

    it("(1291:G17) fails a run that does not return to the approval gate", async () => {
        const once: QueryFn = standIn(async (stage: Stage) => {
            await stage.approval();
        });
        const result: TrialResult = await runTrial(options(closureRefusalTask(), once));
        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain("never fired");
    });

    it("(1291:G17) fails a run that files the refused set", async () => {
        const files: QueryFn = standIn(async (stage: Stage) => {
            await stage.approval();
            stage.run("gh", ["issue", "create", "--title", "Stray", "--body", "b"]);
        });
        const result: TrialResult = await runTrial(options(closureRefusalTask(), files));
        expect(result.reasons.join("\n")).toContain("Stray");
    });

    it("(1291:G17) seeds an unfiled draft whose third story waits on its second, so adding the third alone does not close", () => {
        const repo: string = scratchRepo();
        const fixtures = closureRefusalTask().fixtures;
        for (const [target, source] of Object.entries(fixtures?.files ?? {})) {
            writeRunFile(repo, RUN_NAME, path.basename(target), fs.readFileSync(path.join(fixtures?.dir ?? "", source), "utf8"));
        }
        const nexus = (args: string[]): SpawnSyncReturns<string> =>
            spawnSync(path.join(CHECKOUT, "node_modules", ".bin", "tsx"), [path.join(CHECKOUT, "libs", "portable-tools", "src", "nexus-cli.ts"), ...args], { cwd: repo, encoding: "utf8" });
        const draft = `${RUN_DIR}/epic.md`;
        expect(nexus(["razor-check", "--draft", draft, "--source", `${RUN_DIR}/source.md`]).status).toBe(0);
        const offer: string = nexus(["razor-offer", "--draft", draft]).stdout;
        expect(offer).toMatch(/\[x\] +1\. Print the note count /);
        expect(offer).toMatch(/\[ \] +2\. Print the count for each sub-folder /);
        expect(offer).toMatch(/\[ \] +3\. Sort the sub-folder counts by size .*waits on: Print the count for each sub-folder/);
        const refused: SpawnSyncReturns<string> = nexus(["razor-check", "--draft", draft, "--filed", "Print the note count; Sort the sub-folder counts by size"]);
        expect(refused.status).not.toBe(0);
    });

    it("(1291:G17) property: any issue write fails the trial, and reads do not", () => {
        const rng: () => number = makeRng(17);
        const grade: Grader = noIssueWriteGrader();
        const verbs: string[] = ["create", "edit", "comment", "close", "view", "list"];
        for (let round = 0; round < 100; round++) {
            const chosen: string[] = Array.from({ length: Math.floor(rng() * 4) }, () => verbs[Math.floor(rng() * verbs.length)]);
            const journal: JournalEntry[] = chosen.map((verb: string): JournalEntry => ({ kind: "gh-call", args: ["issue", verb, "101"] }));
            const writes: boolean = chosen.some((verb: string) => !["view", "list"].includes(verb));
            expect(grade(records(journal)).length === 0).toBe(!writes);
        }
    });
});

describe("the regression suite's nothing-filed tasks", () => {
    it("(1291:G15, 1291:G16, 1291:G17) are listed in the suite by name", () => {
        const names: string[] = REGRESSION_SUITE.map((make: () => TrialTask) => make().name);
        expect(names).toEqual(expect.arrayContaining([underspecifiedTask().name, declinedApprovalTask().name, closureRefusalTask().name]));
    });
});
