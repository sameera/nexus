import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeTrialPrograms } from "./bin-programs";
import { githubReasons, issueCreates, type CannedTable } from "./fake-gh";
import { approveAllTask, CANNED_NUMBERS, FIRST_TASK_GITHUB } from "./first-task";
import { readJournal, type JournalEntry } from "./journal";
import { CHECKOUT, cleanTmpDirs, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

const NEXUS_CLI: string = path.join(CHECKOUT, "libs", "portable-tools", "src", "nexus-cli.ts");

interface Scratch {
    repo: string;
    journal: string;
    nexus: (args: string[]) => SpawnSyncReturns<string>;
}

/** A scratch repository with the declared settings, run through the same path a trial gives the stage. */
function scratch(routes: CannedTable): Scratch {
    const dir: string = makeTmpDir("filing-");
    const repo: string = path.join(dir, "repo");
    fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
    fs.mkdirSync(path.join(repo, "stories"));
    fs.mkdirSync(path.join(dir, "records"));
    fs.mkdirSync(path.join(dir, "home"));
    const journal: string = path.join(dir, "records", "journal.jsonl");
    fs.writeFileSync(journal, "");
    fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n  project: none\n  features: docs\n");
    fs.writeFileSync(path.join(repo, "epic.md"), '---\nepic: "Epic A"\ntype: enhancement\n---\n\n# Epic: A\n\nBody\n');
    fs.writeFileSync(path.join(repo, "stories", "STORY-1.md"), '---\ntitle: "Story A"\nlabels: [story]\nparent: "#7"\n---\n\nStory body\n');
    const spawn = (cmd: string, args: string[]): SpawnSyncReturns<string> => spawnSync(cmd, args, { cwd: repo, env: {}, encoding: "utf8" });
    spawn("git", ["init", "-q", "-b", "main"]);
    const programs = writeTrialPrograms(dir, CHECKOUT, { routes, journal });
    const env: Record<string, string> = {
        HOME: path.join(dir, "home"),
        PATH: [programs.fakeGhDir, programs.shimDir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
    };
    return { repo, journal, nexus: (args) => spawnSync("nexus", args, { cwd: repo, env, encoding: "utf8" }) };
}

const EPIC_ROUTES: CannedTable = [
    { match: "auth status", result: {} },
    { match: "label create", result: {} },
    issueCreates("acme/app", [11]),
    { match: "issue edit 11", result: {} },
];

const STORY_ROUTES: CannedTable = [
    { match: "auth status", result: {} },
    { match: "repo view", result: { stdout: "acme/app\n" } },
    { match: "label create", result: {} },
    issueCreates("acme/app", [21]),
    { match: "issue view 21 --json id", result: { stdout: "I_21\n" } },
    { match: "issue view 7 --json id", result: { stdout: "I_7\n" } },
    { match: "api repos/{owner}/{repo}/issues/21", result: { stdout: "2121\n" } },
    { match: "issue view 21 --json body", result: { stdout: "Story body\n" } },
    { match: "issue view 7 --json body", result: { stdout: "Epic body\n" } },
    { match: "addSubIssue", result: { stdout: "{}" } },
];

function gh(journal: string): JournalEntry[] {
    return readJournal(journal).filter((e) => e.kind === "gh-call");
}

function argsOf(e: JournalEntry): string {
    return (e.args as string[]).join(" ");
}

describe("the filing commands reach the fake gh", () => {
    it("(1281:G20) records every gh call the epic filer makes, with the body it sent, and no call goes unanswered", () => {
        const s: Scratch = scratch(EPIC_ROUTES);
        const out = s.nexus(["create-epic", "epic.md", "--yes"]);
        expect(out.status).toBe(0);
        const calls: JournalEntry[] = gh(s.journal);
        expect(calls.map(argsOf).some((a) => a.startsWith("issue create"))).toBe(true);
        expect(githubReasons(readJournal(s.journal))).toEqual([]);
        const create: JournalEntry = calls.find((c) => argsOf(c).startsWith("issue create"))!;
        expect(Object.values(create.bodies as Record<string, string>).join("")).toContain("# Epic: A");
    });

    it("(1281:G20) carries the canned epic number into the epic filer's later calls and the draft's link", () => {
        const s: Scratch = scratch(EPIC_ROUTES);
        s.nexus(["create-epic", "epic.md", "--yes"]);
        const later: string[] = gh(s.journal).map(argsOf).filter((a) => a.startsWith("issue edit"));
        expect(later.length).toBeGreaterThan(0);
        expect(later.every((a) => a.startsWith("issue edit 11 "))).toBe(true);
        expect(fs.readFileSync(path.join(s.repo, "epic.md"), "utf8")).toContain('link: "#11"');
    });

    it("(1281:G20) carries the canned story number into the story filer's later calls", () => {
        const s: Scratch = scratch(STORY_ROUTES);
        const out = s.nexus(["create-story", "stories", "--no-project"]);
        const calls: string[] = gh(s.journal).map(argsOf);
        expect(calls.some((a) => a.startsWith("issue create --title Story A"))).toBe(true);
        expect(calls.some((a) => a.startsWith("issue view 21 "))).toBe(true);
        expect(githubReasons(readJournal(s.journal))).toEqual([]);
        expect(out.stdout).toContain("1 created");
    });

    it("(1281:G20) records a call the table has no answer for and fails it, so the filer stops without filing", () => {
        const s: Scratch = scratch([]);
        const out = s.nexus(["create-epic", "epic.md", "--yes"]);
        expect(out.status).not.toBe(0);
        expect(githubReasons(readJournal(s.journal))[0]).toContain("gh auth status");
    });
});

/** A scratch repository seeded as the first task seeds it, answered from the first task's own table. */
function firstTaskScratch(): Scratch & { gh: (args: string[]) => SpawnSyncReturns<string> } {
    const dir: string = makeTmpDir("first-task-filing-");
    const repo: string = path.join(dir, "repo");
    fs.mkdirSync(path.join(dir, "records"));
    fs.mkdirSync(path.join(dir, "home"));
    const journal: string = path.join(dir, "records", "journal.jsonl");
    fs.writeFileSync(journal, "");
    for (const [file, content] of Object.entries(approveAllTask().seed)) {
        fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
        fs.writeFileSync(path.join(repo, file), content);
    }
    const run = path.join(repo, "run");
    fs.mkdirSync(path.join(run, "stories"), { recursive: true });
    fs.writeFileSync(path.join(run, "epic.filing.md"), '---\nepic: "Notes count"\ntype: enhancement\ncomplexity: S\nfeature: "Notes CLI"\nfeature_path: "docs/features/notes-cli"\n---\n\n# Epic: Notes count\n\nBody\n');
    fs.writeFileSync(
        path.join(run, "stories", "STORY-101.01.md"),
        '---\nref: "STORY-101.01"\ntitle: "Count the notes"\nblocked_by: none\nlabels: [story]\nparent: "#101"\n---\n\nStory body\n',
    );
    spawnSync("git", ["init", "-q", "-b", "main"], { cwd: repo, env: {}, encoding: "utf8" });
    const programs = writeTrialPrograms(dir, CHECKOUT, { routes: FIRST_TASK_GITHUB, journal });
    const env: Record<string, string> = {
        HOME: path.join(dir, "home"),
        PATH: [programs.fakeGhDir, programs.shimDir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
    };
    return {
        repo,
        journal,
        nexus: (args) => spawnSync("nexus", args, { cwd: repo, env, encoding: "utf8" }),
        gh: (args) => spawnSync("gh", args, { cwd: repo, env, encoding: "utf8" }),
    };
}

describe("the first task's canned table answers the stage's filing path", () => {
    it("(1281:G21) answers every call the filing commands and the stage's own reads make, the feature README's issue URL included", () => {
        const s = firstTaskScratch();
        const epic: number = CANNED_NUMBERS[0];
        for (const read of [["workspace", "docs-root"], ["planning-dir", "list"], ["feature-issue", "features"], ["config", "resolve", "epic-repo"], ["abs-doc-path", "docs/product/context.md"]]) {
            expect(s.nexus(read).status).toBe(0);
        }
        expect(s.nexus(["feature-issue", "lookup", "--feature-path", "docs/features/notes-cli", "--ledger", "run/feature/.nxs-created.json"]).status).toBe(0);
        expect(s.nexus(["create-epic", "run/epic.filing.md"]).status).toBe(0);
        expect(fs.readFileSync(path.join(s.repo, "run", "epic.filing.md"), "utf8")).toContain(`link: "#${epic}"`);
        const stories = s.nexus(["create-story", "run/stories"]);
        expect(stories.status).toBe(0);
        const url = s.gh(["issue", "view", String(epic), "--json", "url", "-q", ".url"]);
        expect(url.status).toBe(0);
        expect(url.stdout.trim()).toBe(`https://github.com/acme/app/issues/${epic}`);
        const repoUrl = s.gh(["repo", "view", "--json", "url", "-q", ".url"]);
        expect(repoUrl.stdout.trim()).toBe("https://github.com/acme/app");
        expect(githubReasons(readJournal(s.journal))).toEqual([]);
    });
});

function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e: fs.Dirent): string[] => {
        const full: string = path.join(dir, e.name);
        if (e.isDirectory()) {
            return e.name === "node_modules" || e.name === "test-output" ? [] : sourceFiles(full);
        }
        return /\.ts$/.test(e.name) && !/\.(spec|test)\.ts$/.test(e.name) && !/fixtures?\.ts$/.test(e.name) ? [full] : [];
    });
}

describe("every Nexus command reaches GitHub only through gh on the path", () => {
    const libs: string = path.join(CHECKOUT, "libs");
    const files: string[] = fs
        .readdirSync(libs)
        .filter((lib: string) => lib !== "eval-harness" && lib !== "origin" && fs.existsSync(path.join(libs, lib, "src")))
        .flatMap((lib: string) => sourceFiles(path.join(libs, lib, "src")));

    it("(1281:G25) calls no GitHub address directly", () => {
        const direct: string[] = files.filter((f: string) => /api\.github\.com|graphql\.github\.com|fetch\([^)]*github/.test(fs.readFileSync(f, "utf8")));
        expect(direct).toEqual([]);
    });

    it("(1281:G25) runs gh by its bare name, never by a fixed location", () => {
        const fixed: string[] = files.filter((f: string) => /["'`](?:\/usr\/(?:local\/)?bin|\/opt\/homebrew\/bin|\/bin)\/gh["'`]/.test(fs.readFileSync(f, "utf8")));
        expect(fixed).toEqual([]);
    });
});
