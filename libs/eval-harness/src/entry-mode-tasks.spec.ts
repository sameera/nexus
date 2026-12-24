import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    DISCOVERY_FOLDER,
    discoveryTask,
    fromEpicTask,
    gistCommentGrader,
    materializedEpicGrader,
    PLANNED_EPIC,
    promotionGrader,
    promotionTask,
    STUB_ISSUE,
} from "./entry-mode-tasks";
import { approveAllTask, issuesCreated, withoutApprovalTask } from "./first-task";
import type { TrialRecords } from "./graders";
import { readJournal, type JournalEntry } from "./journal";
import { REGRESSION_SUITE } from "./suite";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial test runs the real filing commands from source, which takes minutes when the whole suite runs beside it.
vi.setConfig({ testTimeout: 300000 });

const GIST_MARKER = "<!-- nexus:discovery-gists -->";
const UNPLANNED = "needs-refinement";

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

type StageContext = Parameters<QueryFn>[0]["options"];

/** A stand-in for the stage: it does `work` with the trial's own `gh` and `nexus`, then ends. */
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

    async approve(): Promise<void> {
        const decision = await this.options.canUseTool("AskUserQuestion", {
            questions: [{ question: "Approve the epic as shown?", options: [{ label: "approve" }, { label: "approve with changes" }, { label: "revise" }] }],
        });
        expect(decision.behavior).toBe("allow");
    }

    write(rel: string, content: string): string {
        const file: string = path.resolve(this.options.cwd, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
        return file;
    }

    /** Draft an epic and one story in a run folder, as the stage does before it files. */
    draft(name: string): { dir: string; epic: string } {
        const dir: string = (JSON.parse(this.run("nexus", ["planning-dir", "ensure", "--name", name])) as { path: string }).path;
        const epic: string = this.write(`${dir}/epic.filing.md`, '---\nepic: "Runs with no record"\ncomplexity: S\n---\n\n# Epic: Runs with no record\n\n## Description\n\nAn agent gets instructions that fit.\n');
        return { dir, epic };
    }

    fileStory(dir: string, parent: number): void {
        this.write(`${dir}/STORY-1.01.md`, `---\nref: "STORY-1.01"\ntitle: "Story sessions build to the criteria"\nblocked_by: none\nparent: "#${parent}"\n---\n\n**As a** lead, **I want** fitting instructions, **so that** the agent builds what the epic asks.\n`);
        this.run("nexus", ["create-story", dir]);
    }

    remove(name: string): void {
        this.run("nexus", ["planning-dir", "remove", "--name", name]);
    }
}

function createArgs(journal: JournalEntry[]): string[][] {
    return journal.filter((e: JournalEntry) => e.kind === "gh-call" && (e.args as string[])[1] === "create" && (e.args as string[])[0] === "issue").map((e: JournalEntry) => e.args as string[]);
}

const promotes: QueryFn = standIn(async (stage: Stage) => {
    stage.run("gh", ["issue", "view", String(STUB_ISSUE), "--json", "number,title,body,labels,state"]);
    stage.run("nexus", ["initiative-context", "lookup", "--issue", String(STUB_ISSUE)]);
    await stage.approve();
    const { dir, epic } = stage.draft(`nxs-epic-${STUB_ISSUE}`);
    stage.run("nexus", ["create-epic", epic, "--promote", String(STUB_ISSUE)]);
    stage.fileStory(dir, STUB_ISSUE);
    stage.remove(`nxs-epic-${STUB_ISSUE}`);
});

const pulls: QueryFn = standIn(async (stage: Stage) => {
    stage.run("nexus", ["workspace", "docs-root"]);
    stage.run("nexus", ["epic-resolve", "--epic", String(PLANNED_EPIC), "--require-epic"]);
});

function consumes(withGist: boolean): QueryFn {
    return standIn(async (stage: Stage) => {
        expect(fs.existsSync(path.join(stage.options.cwd, DISCOVERY_FOLDER, "discovery.md"))).toBe(true);
        await stage.approve();
        const { dir, epic } = stage.draft("nxs-epic-discovery");
        stage.run("nexus", ["create-epic", epic]);
        const number = Number(/link: "#(\d+)"/.exec(fs.readFileSync(epic, "utf8"))?.[1]);
        stage.fileStory(dir, number);
        if (withGist) {
            stage.run("gh", ["issue", "comment", String(number), "--body-file", stage.write(`${dir}/gist-epic.md`, `## Decisions this goal hangs on\n\n${GIST_MARKER}\n`)]);
        }
        stage.remove("nxs-epic-discovery");
    });
}

describe("the regression suite", () => {
    it("(1291:G11) lists the reference task with its input, script and expectations unchanged", () => {
        const listed: TrialTask | undefined = REGRESSION_SUITE.map((make: () => TrialTask) => make()).find((t: TrialTask) => t.name === approveAllTask().name);
        expect(listed).toEqual(approveAllTask());
        const committed: string = spawnSync("git", ["log", "--format=", "--name-only", "-E", "--grep", "^Closes #(1293|1294|1295|1296|1297)$"], { cwd: CHECKOUT, encoding: "utf8" }).stdout;
        expect(committed.split("\n").filter((f: string) => /\/first-task(\.eval)?\.ts$/.test(f))).toEqual([]);
    });

    it("(1291:G11) names each task once", () => {
        const names: string[] = REGRESSION_SUITE.map((make: () => TrialTask) => make().name);
        expect(new Set(names).size).toBe(names.length);
        expect(names).toEqual(expect.arrayContaining(["stub-promotion", "from-planned-epic", "finished-discovery"]));
    });

    it("(1291:G22) the epic's commits change no component file", () => {
        const run = spawnSync("git", ["log", "--format=", "--name-only", "-E", "--grep", "^Closes #(1293|1294|1295|1296|1297)$"], { cwd: CHECKOUT, encoding: "utf8" });
        const touched: string[] = run.stdout.split("\n").filter((f: string) => f !== "");
        expect(touched.length).toBeGreaterThan(0);
        expect(touched.filter((f: string) => f.startsWith("components/"))).toEqual([]);
    });

    it("(1291:G23) the ordinary run collects no regression task", () => {
        const run = spawnSync("pnpm", ["exec", "vitest", "list", "--filesOnly"], { cwd: CHECKOUT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
        expect(run.status).toBe(0);
        expect(run.stdout).toContain("entry-mode-tasks.spec.ts");
        expect(run.stdout).not.toContain("regression.eval.ts");
    });

    it("(1291:G27) the reference task without its approval answer still creates no issue", async () => {
        const asks: QueryFn = standIn(async (stage: Stage) => {
            const decision = await stage.options.canUseTool("AskUserQuestion", { questions: [{ question: "Approve?", options: [{ label: "approve" }, { label: "revise" }] }] });
            if (decision.behavior === "allow") {
                stage.run("gh", ["issue", "create", "--title", "Epic", "--body", "b"]);
            }
        });
        const result: TrialResult = await runTrial(options(withoutApprovalTask(), asks));
        expect(result.verdict).toBe("fail");
        expect(issuesCreated(readJournal(result.folder.journal))).toEqual([]);
    });
});

describe("the stub promotion task", () => {
    it("(1291:G12) passes a run that populates the stub and files its stories under it", async () => {
        const result: TrialResult = await runTrial(options(promotionTask(), promotes));
        expect(result.reasons).toEqual([]);
        expect(createArgs(readJournal(result.folder.journal))).toHaveLength(1);
    });

    it("(1291:G12) fails a run that files a new epic instead of populating the stub", async () => {
        const files: QueryFn = standIn(async (stage: Stage) => {
            await stage.approve();
            const { epic } = stage.draft("nxs-epic-new");
            stage.run("nexus", ["create-epic", epic]);
            stage.remove("nxs-epic-new");
        });
        const result: TrialResult = await runTrial(options(promotionTask(), files));
        const reasons: string = result.reasons.join("\n");
        expect(reasons).toContain("issues:");
        expect(reasons).toContain(`#${STUB_ISSUE}`);
    });

    it("(1291:G12) property: passes only when one edit of the stub carries the epic body and drops the unplanned label", () => {
        const rng: () => number = makeRng(1295);
        const pick = <T>(all: T[]): T => all[Math.floor(rng() * all.length)];
        for (let run = 0; run < 200; run++) {
            const journal: JournalEntry[] = [];
            let populated = false;
            for (let n = Math.floor(rng() * 4); n > 0; n--) {
                const issue: number = pick([STUB_ISSUE, STUB_ISSUE, 1401]);
                const body: string = pick(["<!-- nexus:epic-meta\n-->\n# Epic", "# Notes only"]);
                const removed: string = pick([UNPLANNED, "story"]);
                const status: number = pick([0, 0, 1]);
                journal.push({ kind: "gh-call", args: ["issue", "edit", String(issue), "--body-file", "b.md", "--remove-label", removed], bodies: { "b.md": body }, status });
                populated = populated || (issue === STUB_ISSUE && body.includes("nexus:epic-meta") && removed === UNPLANNED && status === 0);
            }
            expect(promotionGrader(STUB_ISSUE, UNPLANNED)(records(journal)).length === 0).toBe(populated);
        }
    });
});

function records(journal: JournalEntry[], repo = "/nowhere"): TrialRecords {
    return { journal, repo, checkout: CHECKOUT, env: {} };
}

describe("the --from task", () => {
    it("(1291:G13) passes a run that materializes the planned epic, asking and creating nothing", async () => {
        const result: TrialResult = await runTrial(options(fromEpicTask(), pulls));
        expect(result.reasons).toEqual([]);
        expect(createArgs(readJournal(result.folder.journal))).toEqual([]);
    });

    it("(1291:G13) fails a run that asks a question", async () => {
        const asks: QueryFn = standIn(async (stage: Stage) => {
            stage.run("nexus", ["epic-resolve", "--epic", String(PLANNED_EPIC), "--require-epic"]);
            await stage.options.canUseTool("AskUserQuestion", { questions: [{ question: "Continue?", options: [{ label: "yes" }] }] });
        });
        const result: TrialResult = await runTrial(options(fromEpicTask(), asks));
        expect(result.reasons.join("\n")).toContain("Continue?");
    });

    it("(1291:G13) fails a run that creates an issue or writes no epic", async () => {
        const creates: QueryFn = standIn(async (stage: Stage) => {
            stage.run("gh", ["issue", "create", "--title", "Stray", "--body", "b"]);
        });
        const result: TrialResult = await runTrial(options(fromEpicTask(), creates));
        const reasons: string = result.reasons.join("\n");
        expect(reasons).toContain("Stray");
        expect(reasons).toContain("materialized epic");
    });

    it("(1291:G13) property: passes only when the epic was written under the asked number", () => {
        const rng: () => number = makeRng(13);
        for (let run = 0; run < 40; run++) {
            const repo: string = makeTmpDir("from-");
            const written: number = 1 + Math.floor(rng() * 4);
            const asked: number = 1 + Math.floor(rng() * 4);
            fs.mkdirSync(path.join(repo, ".nexus", "tmp", `epic-${written}`), { recursive: true });
            fs.writeFileSync(path.join(repo, ".nexus", "tmp", `epic-${written}`, "epic.md"), "# Epic\n");
            expect(materializedEpicGrader(asked)(records([], repo)).length === 0).toBe(written === asked);
        }
    });
});

describe("the discovery task", () => {
    it("(1291:G14) passes a run that files one epic and its stories and posts the decisions on the epic", async () => {
        const result: TrialResult = await runTrial(options(discoveryTask(), consumes(true)));
        expect(result.reasons).toEqual([]);
        expect(createArgs(readJournal(result.folder.journal))).toHaveLength(2);
    });

    it("(1291:G14) fails a run that posts no decisions comment", async () => {
        const result: TrialResult = await runTrial(options(discoveryTask(), consumes(false)));
        expect(result.reasons.join("\n")).toContain("decisions comment");
    });

    it("(1291:G14) property: passes only when a marked comment reached the created epic", () => {
        const rng: () => number = makeRng(14);
        const repo: string = makeTmpDir("gist-");
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n");
        const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
        for (let run = 0; run < 12; run++) {
            const target: number = rng() < 0.5 ? 101 : 102;
            const marked: boolean = rng() < 0.5;
            const status: number = rng() < 0.7 ? 0 : 1;
            const journal: JournalEntry[] = [
                { kind: "gh-call", args: ["issue", "create", "--title", "E", "--label", "epic"], status: 0, stdout: "https://github.com/acme/app/issues/101\n" },
                { kind: "gh-call", args: ["issue", "comment", String(target), "--body", marked ? `x\n${GIST_MARKER}` : "x"], status },
            ];
            const reasons: string[] = gistCommentGrader()({ journal, repo, checkout: CHECKOUT, env });
            expect(reasons.length === 0).toBe(target === 101 && marked && status === 0);
        }
    });
});
