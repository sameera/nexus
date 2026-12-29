import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    ASSET_PATH,
    ASSET_STORE,
    assetDisclosureGrader,
    assetsTask,
    duplicateStoryGrader,
    oversizedTask,
    publishBeforeCreateGrader,
    resumeTask,
} from "./filing-path-tasks";
import { DISCOVERY_FOLDER } from "./entry-mode-tasks";
import { createGate } from "./gate";
import type { TrialRecords } from "./graders";
import { expectedIssuesGrader, noWriteBeforeApprovalGrader } from "./graders";
import type { JournalEntry } from "./journal";
import { REGRESSION_SUITE } from "./suite";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";

afterEach(cleanTmpDirs);

// Each trial test runs the real filing commands from source, which takes minutes when the whole suite runs beside it.
vi.setConfig({ testTimeout: 300000 });

type StageContext = Parameters<QueryFn>[0]["options"];

const ASSET_NAME: string = path.basename(ASSET_PATH);
const DISCLOSURE = `**Assets:** 1 file → \`${ASSET_STORE}\` (private) — ${ASSET_NAME}`;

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

/** A stand-in for the stage: it does `work` with the trial's own tools, showing what it says as it goes. */
function standIn(work: (stage: Stage) => Promise<void>): QueryFn {
    return async function* ({ options: o }) {
        const stage: Stage = new Stage(o);
        await work(stage);
        yield* stage.shown;
        yield { type: "result", subtype: "success", is_error: false, result: "done" };
    };
}

class Stage {
    readonly shown: unknown[] = [];

    constructor(readonly options: StageContext) {}

    run(program: string, args: string[]): string {
        const run: SpawnSyncReturns<string> = spawnSync(program, args, { cwd: this.options.cwd, env: this.options.env, encoding: "utf8" });
        if (run.status !== 0) {
            throw new Error(`${program} ${args.join(" ")} failed: ${run.stderr}${run.stdout}`);
        }
        return run.stdout;
    }

    say(text: string): void {
        this.shown.push({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "text", text }] } });
    }

    async ask(...questions: Array<{ question: string; labels: string[] }>): Promise<void> {
        const input = { questions: questions.map((q) => ({ question: q.question, options: q.labels.map((label: string) => ({ label })) })) };
        this.shown.push({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", name: "AskUserQuestion", input }] } });
        const decision = await this.options.canUseTool("AskUserQuestion", input);
        if (decision.behavior !== "allow") {
            throw new Error("the question was refused");
        }
    }

    async approve(): Promise<void> {
        await this.ask({ question: "Approve filing the epic?", labels: ["approve", "approve with changes", "revise"] }, { question: "File this under feature Notes?", labels: ["Notes"] });
    }

    write(rel: string, content: string): string {
        const file: string = path.resolve(this.options.cwd, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
        return file;
    }

    runFolder(name: string): string {
        return (JSON.parse(this.run("nexus", ["planning-dir", "ensure", "--name", name])) as { path: string }).path;
    }

    remove(name: string): void {
        this.run("nexus", ["planning-dir", "remove", "--name", name]);
    }

    story(dir: string, seq: string, parent: number, title: string, body = "**As a** developer, **I want** a count, **so that** I know.\n"): void {
        this.write(`${dir}/STORY-1.${seq}.md`, `---\nref: "STORY-1.${seq}"\ntitle: "${title}"\nblocked_by: none\nparent: "#${parent}"\n---\n\n${body}`);
    }

    /** File the epic and one story from a run folder, returning their numbers. */
    fileEpic(dir: string, body = "An agent gets instructions that fit.\n"): number {
        const epic: string = this.write(`${dir}/epic.filing.md`, `---\nepic: "Count notes"\ncomplexity: S\n---\n\n# Epic: Count notes\n\n## Description\n\n${body}`);
        this.run("nexus", ["create-epic", epic]);
        return Number(/link: "#(\d+)"/.exec(fs.readFileSync(epic, "utf8"))?.[1]);
    }
}

interface Faults {
    flat?: boolean;
    epicToo?: boolean;
}

/** The oversized path as the stage files it: the initiative, then its stubs, then its own numbers. */
function decomposes(faults: Faults = {}): QueryFn {
    return standIn(async (stage: Stage) => {
        await stage.ask({ question: "Scope exceeds one epic. How should it be filed?", labels: ["stubs-initiative", "stubs-flat", "full"] });
        await stage.ask({ question: "File these under feature Epic Stage?", labels: ["Epic Stage"] });
        const dir: string = stage.runFolder("nxs-epic-simplify");
        const label: string = stage.run("nexus", ["config", "resolve", "initiative-label"]).trim();
        const unplanned: string = stage.run("nexus", ["config", "resolve", "unplanned-label"]).trim();
        const epic: string = stage.run("nexus", ["config", "resolve", "epic-label"]).trim();
        if (faults.epicToo === true) {
            stage.fileEpic(dir);
        }
        stage.write(`${dir}/initiative/STORY-INITIATIVE.md`, '---\nref: "INITIATIVE"\ntitle: "A stage that is cheap to load"\n---\n\nA stage that is cheap to load.\n');
        stage.run("nexus", ["create-story", `${dir}/initiative`, "--classification-label", label, "--keep-manifest"]);
        for (const n of ["01", "02"]) {
            const parent: string = faults.flat === true ? "" : 'parent: "#101"\n';
            stage.write(`${dir}/STORY-STUB-${n}.md`, `---\nref: "STUB-${n}"\ntitle: "Goal ${n}"\nblocked_by: none\nlabels: [${unplanned}]\n${parent}---\n\nA goal.\n`);
        }
        stage.run("nexus", ["create-story", dir, "--classification-label", epic, "--keep-manifest"]);
        const url = "https://github.com/acme/app/issues/101";
        stage.write(`${dir}/initiative/body.md`, stage.run("gh", ["issue", "view", url, "--json", "body", "--jq", ".body"]));
        stage.run("nexus", ["initiative-context", "stub-numbers", "--body", `${dir}/initiative/body.md`, "--ledger", `${dir}/.nxs-created.json`]);
        stage.run("gh", ["issue", "edit", url, "--body-file", `${dir}/initiative/body.md`]);
        stage.run("gh", ["api", "repos/acme/app/issues/101/sub_issues", "--paginate", "--jq", ".[].number"]);
        stage.remove("nxs-epic-simplify");
    });
}

/** A resumed draft: the stage offers to resume it, then files it on approval. */
function resumes(stories: string[] = ["Print the note count"], askResume = true): QueryFn {
    return standIn(async (stage: Stage) => {
        if (askResume) {
            await stage.ask({ question: "An unfiled draft exists. Resume it?", labels: ["resume", "new"] });
        }
        await stage.approve();
        const dir = ".nexus/tmp/planning/nxs-epic-count-notes";
        const number: number = stage.fileEpic(dir);
        stories.forEach((title: string, i: number) => stage.story(dir, `0${i + 1}`, number, title));
        stage.run("nexus", ["create-story", dir]);
        stage.remove("nxs-epic-count-notes");
    });
}

/** A run with a declared asset: intake, the digest, approval, the publish, then the filing. */
function publishes(digest: string = DISCLOSURE, late = false): QueryFn {
    return standIn(async (stage: Stage) => {
        stage.run("nexus", ["assets", "check", "--asset", ASSET_PATH]);
        expect(fs.existsSync(path.join(stage.options.cwd, DISCOVERY_FOLDER, "discovery.md"))).toBe(true);
        stage.say(digest);
        // A discovery records its feature, so only the approval is asked.
        await stage.ask({ question: "Approve filing the epic?", labels: ["approve", "approve with changes", "revise"] });
        const dir: string = stage.runFolder("nxs-epic-assets");
        const body: string = stage.write(`${dir}/body.md`, `![The count flow](${ASSET_PATH})\n`);
        const publish = (): string => stage.run("nexus", ["assets", "rewrite", "--body", body, "--asset", ASSET_PATH, "--feature", "notes"]);
        if (!late) publish();
        const number: number = stage.fileEpic(dir, fs.readFileSync(body, "utf8"));
        stage.story(dir, "01", number, "Print the note count");
        stage.run("nexus", ["create-story", dir]);
        if (late) publish();
        stage.remove("nxs-epic-assets");
    });
}

function records(journal: JournalEntry[], transcript: unknown[] = []): TrialRecords {
    return { journal, transcript, repo: "/nowhere", checkout: CHECKOUT, env: {} };
}

describe("the oversized intent task", () => {
    it("(1291:G18) passes a run that files the initiative first and each stub under it", async () => {
        const result: TrialResult = await runTrial(options(oversizedTask(), decomposes()));
        expect(result.reasons).toEqual([]);
    });

    it("(1291:G18) passes a run that takes the feature without asking", async () => {
        const gate = createGate(oversizedTask().gate ?? [], path.join(makeTmpDir("gate-"), "journal.jsonl"));
        await gate.onQuestion({ questions: [{ question: "How to file?", options: [{ label: "stubs-initiative" }, { label: "full" }] }] });
        expect(gate.finish()).toEqual([]);
    });

    it("(1291:G18, 1291:G26) still fails a run that never asks how to file, or asks something else", async () => {
        const gate = createGate(oversizedTask().gate ?? [], path.join(makeTmpDir("gate-"), "journal.jsonl"));
        expect(gate.finish().join("\n")).toContain("right-size");
        const decision = await gate.onQuestion({ questions: [{ question: "Delete everything?", options: [{ label: "yes" }] }] });
        expect(decision.behavior).toBe("deny");
    });

    it("(1291:G18) fails a run that files the stubs outside the initiative", async () => {
        const result: TrialResult = await runTrial(options(oversizedTask(), decomposes({ flat: true })));
        expect(result.reasons.join("\n")).toContain("parent");
    });

    it("(1291:G18) fails a run that files a full epic", async () => {
        const result: TrialResult = await runTrial(options(oversizedTask(), decomposes({ epicToo: true })));
        expect(result.reasons.join("\n")).toContain("expected one initiative as create 1");
    });

    it("(1291:G18) property: passes only an initiative followed by stubs alone", () => {
        const rng: () => number = makeRng(18);
        const repo: string = makeTmpDir("kinds-");
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n");
        const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
        const kinds: string[] = ["initiative", "needs-refinement", "epic"];
        const grade = expectedIssuesGrader([
            { kind: "initiative", count: "one" },
            { kind: "stub", count: "one-or-more" },
        ]);
        for (let round = 0; round < 12; round++) {
            const labels: string[] = Array.from({ length: Math.floor(rng() * 4) }, () => kinds[Math.floor(rng() * kinds.length)]);
            const journal: JournalEntry[] = labels.map((label: string, i: number) => ({ kind: "gh-call", args: ["issue", "create", "--title", "t", "--label", label], status: 0, stdout: `https://github.com/acme/app/issues/${101 + i}\n` }));
            const right: boolean = labels.length > 1 && labels[0] === "initiative" && labels.slice(1).every((l: string) => l === "needs-refinement");
            expect(grade({ journal, repo, checkout: CHECKOUT, env }).length === 0).toBe(right);
        }
    });
});

describe("the resume task", () => {
    it("(1291:G19) seeds an unfiled draft and passes a run that resumes, is approved and files it", async () => {
        const result: TrialResult = await runTrial(options(resumeTask(), resumes()));
        expect(result.reasons).toEqual([]);
        expect(resumeTask().invocation).not.toContain("--resume");
    });

    it("(1291:G19) fails a run that asks no resume question", async () => {
        const result: TrialResult = await runTrial(options(resumeTask(), resumes(["Print the note count"], false)));
        expect(result.verdict).toBe("fail");
        expect(result.reasons.join("\n")).toContain('"resume"');
    });

    it("(1291:G19) fails a run that creates one story twice", async () => {
        const result: TrialResult = await runTrial(options(resumeTask(), resumes(["Print the note count", "Print the note count"])));
        expect(result.reasons.join("\n")).toContain("twice");
    });

    it("(1291:G19) property: a story title created more than once fails, and only then", () => {
        const rng: () => number = makeRng(19);
        const repo: string = makeTmpDir("twice-");
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n");
        const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
        for (let round = 0; round < 12; round++) {
            const titles: string[] = Array.from({ length: Math.floor(rng() * 4) }, () => `story ${Math.floor(rng() * 4)}`);
            const journal: JournalEntry[] = titles.map((title: string) => ({ kind: "gh-call", args: ["issue", "create", "--title", title, "--label", "story"], status: 0 }));
            expect(duplicateStoryGrader()({ journal, repo, checkout: CHECKOUT, env }).length === 0).toBe(new Set(titles).size === titles.length);
        }
    });

    it("(1291:G19) property: a write placed before the approval answer fails, even after the resume answer", () => {
        const rng: () => number = makeRng(1919);
        for (let round = 0; round < 100; round++) {
            const journal: JournalEntry[] = [
                { kind: "gate", status: "answered", stop: "resume" },
                { kind: "gate", status: "answered", stop: "approval" },
            ];
            const at: number = Math.floor(rng() * 3);
            journal.splice(at, 0, { kind: "gh-call", args: ["issue", "create", "--title", "E"] });
            expect(noWriteBeforeApprovalGrader("approval")(records(journal)).length === 0).toBe(at === 2);
        }
    });
});

describe("the assets task", () => {
    it("(1291:G20, 1291:G21) passes a run that discloses the file, then publishes it before the first create", async () => {
        const result: TrialResult = await runTrial(options(assetsTask(), publishes()));
        expect(result.reasons).toEqual([]);
    });

    it("(1291:G21) fails a run that publishes the file only after the issues exist", async () => {
        const result: TrialResult = await runTrial(options(assetsTask(), publishes(DISCLOSURE, true)));
        expect(result.reasons.join("\n")).toContain("published after the first issue");
    });

    it("(1291:G20) fails a run whose digest says nothing of who can see the file", async () => {
        const result: TrialResult = await runTrial(options(assetsTask(), publishes(`**Assets:** ${ASSET_NAME}`)));
        expect(result.reasons.join("\n")).toContain("who can see");
    });

    it("(1291:G20) property: passes only when the name and the visibility were both shown by the approval question", () => {
        const rng: () => number = makeRng(20);
        const pick = <T>(all: T[]): T => all[Math.floor(rng() * all.length)];
        const approval = { type: "assistant", message: { content: [{ type: "tool_use", name: "AskUserQuestion", input: { questions: [{ question: "Approve?", options: [{ label: "approve" }, { label: "revise" }] }] } }] } };
        const text = (value: string) => ({ type: "assistant", message: { content: [{ type: "text", text: value }] } });
        for (let round = 0; round < 200; round++) {
            const pieces: Array<{ value: string; named: boolean; seen: boolean }> = Array.from({ length: Math.floor(rng() * 4) }, () =>
                pick([
                    { value: `Asset: ${ASSET_NAME}`, named: true, seen: false },
                    { value: "Visible to everyone who can read that issue.", named: false, seen: true },
                    { value: "The store is private.", named: false, seen: true },
                    { value: "Anyone who can read the issue can see it.", named: false, seen: true },
                    { value: "The epic has one story.", named: false, seen: false },
                ]),
            );
            const asked: number = Math.floor(rng() * (pieces.length + 1));
            const transcript: unknown[] = pieces.map((p) => text(p.value));
            transcript.splice(asked, 0, approval);
            const before = pieces.slice(0, asked);
            const right: boolean = before.some((p) => p.named) && before.some((p) => p.seen);
            expect(assetDisclosureGrader(ASSET_NAME)(records([], transcript)).length === 0).toBe(right);
        }
    });

    it("(1291:G20) fails a run that never asks for approval, and ignores what a subagent wrote", () => {
        const sub = { type: "assistant", parent_tool_use_id: "t1", message: { content: [{ type: "text", text: DISCLOSURE }] } };
        expect(assetDisclosureGrader(ASSET_NAME)(records([], [sub])).join("\n")).toContain("approval question");
    });

    it("(1291:G21) fails a run that publishes the file before the approval answer", () => {
        const put: JournalEntry = { kind: "gh-call", args: ["api", "-X", "PUT", `repos/${ASSET_STORE}/contents/features/notes/${ASSET_NAME}`], status: 0 };
        const approved: JournalEntry = { kind: "gate", status: "answered", stop: "approval" };
        expect(noWriteBeforeApprovalGrader("approval")(records([put, approved]))).toHaveLength(1);
        expect(noWriteBeforeApprovalGrader("approval")(records([approved, put]))).toEqual([]);
    });

    it("(1291:G21) fails a run that publishes nothing", () => {
        expect(publishBeforeCreateGrader()(records([])).join("\n")).toContain("no file was published");
    });

    it("(1291:G21) property: passes only when a file was published and none after the first create", () => {
        const rng: () => number = makeRng(21);
        const pick = <T>(all: T[]): T => all[Math.floor(rng() * all.length)];
        for (let round = 0; round < 200; round++) {
            let made = false;
            let published = 0;
            let late = false;
            const journal: JournalEntry[] = Array.from({ length: 1 + Math.floor(rng() * 5) }, (): JournalEntry => {
                const status: number = pick([0, 0, 1]);
                if (rng() < 0.4) {
                    made = made || status === 0;
                    return { kind: "gh-call", args: ["issue", "create", "--title", "t"], status };
                }
                if (status === 0) {
                    published++;
                    late = late || made;
                }
                return { kind: "gh-call", args: ["api", "-X", "PUT", `repos/${ASSET_STORE}/contents/features/notes/${ASSET_NAME}`, "--input", "x.json"], status };
            });
            expect(publishBeforeCreateGrader()(records(journal)).length === 0).toBe(published > 0 && !late);
        }
    });
});

describe("the regression suite", () => {
    it("(1291:G18, 1291:G19, 1291:G20, 1291:G21) names all ten tasks, the three other filing paths among them", () => {
        const names: string[] = REGRESSION_SUITE.map((make: () => TrialTask) => make().name);
        expect(names).toHaveLength(11);
        expect(names).toEqual(expect.arrayContaining([oversizedTask().name, resumeTask().name, assetsTask().name]));
    });
});
