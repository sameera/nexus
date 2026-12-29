import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { buildSync } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeTrialPrograms } from "./bin-programs";
import { filingGithub } from "./canned";
import { gistCommentGrader, promotionGrader, promotionTask, STUB_ISSUE } from "./entry-mode-tasks";
import { githubReasons, type CannedTable } from "./fake-gh";
import { ASSET_PATH, ASSET_STORE, assetsTask, publishBeforeCreateGrader } from "./filing-path-tasks";
import { cleanBodyGrader, expectedIssuesGrader, ghCalls, isIssueCall, noWriteBeforeApprovalGrader, sentBodies, type GhEntry, type TrialRecords } from "./graders";
import { appendJournal, readJournal } from "./journal";
import { CHECKOUT, cleanTmpDirs, makeTmpDir } from "./test-support";

/**
 * `nexus epic-file` run for real against the stand-in for GitHub. The filings run beside each other,
 * because each one starts a process for every GitHub call. For the same reason the stand-in is
 * compiled once here, where a trial compiles it anew on each call.
 */

let compiledGh = "";

beforeAll(() => {
    compiledGh = path.join(makeTmpDir("fake-gh-"), "gh.mjs");
    buildSync({ entryPoints: [path.join(CHECKOUT, "libs", "eval-harness", "src", "fake-gh-main.ts")], outfile: compiledGh, bundle: true, platform: "node", format: "esm" });
});

afterAll(cleanTmpDirs);

const RUN_DIR = ".nexus/tmp/planning/nxs-epic-count-notes";
const FIXTURES: string = path.join(CHECKOUT, "libs", "eval-harness", "fixtures");
const GITHUB: CannedTable = filingGithub("acme/app", [101, 102, 103]);

interface Filing {
    status: number | null;
    result: { completion?: string; remaining?: string[]; assets?: Array<{ path: string; state: string }> };
    runFolderLeft: boolean;
    /** What the graders of a trial are given. */
    records: TrialRecords;
}

interface FilingInput {
    routes?: CannedTable;
    args?: string[];
    inputs?: Record<string, string>;
    /** Files relative to the repository, beside the draft. */
    files?: Record<string, string>;
    /** Text put into the draft's description. */
    description?: string;
}

function start(command: string, args: string[], cwd: string, env: Record<string, string>): Promise<{ status: number | null; stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", (text: string) => (stdout += text));
        child.stderr.setEncoding("utf8").on("data", (text: string) => (stderr += text));
        child.once("error", reject);
        child.once("close", (status: number | null) => resolve({ status, stdout, stderr }));
    });
}

/** File the small approved draft of the resume task, as the stage's trial would run the command. */
async function file(input: FilingInput = {}): Promise<Filing> {
    const dir: string = makeTmpDir("epic-file-");
    const repo: string = path.join(dir, "repo");
    const draft: string = fs
        .readFileSync(path.join(FIXTURES, "closure-draft", "epic.md"), "utf8")
        .replace("link:", 'feature: "Notes"\nfeature_path: docs/features/notes\nlink:')
        .replace("## Success Metrics", `${input.description ?? ""}\n\n## Success Metrics`);
    const files: Record<string, string> = {
        ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
        "docs/features/.gitkeep": "",
        [`${RUN_DIR}/epic.md`]: draft,
        [`${RUN_DIR}/epic-file.inputs.json`]: JSON.stringify({ statement: "Notes on the command line.", ...input.inputs }),
        ...input.files,
    };
    for (const [name, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
        fs.writeFileSync(path.join(repo, name), content);
    }
    for (const made of ["records", "home"]) {
        fs.mkdirSync(path.join(dir, made));
    }
    const journal: string = path.join(dir, "records", "journal.jsonl");
    fs.writeFileSync(journal, "");
    appendJournal(journal, { kind: "gate", stop: "approval", status: "answered" });
    spawnSync("git", ["init", "-q", "-b", "main"], { cwd: repo, env: {} });
    const programs = writeTrialPrograms(dir, CHECKOUT, { routes: input.routes ?? GITHUB, journal });
    fs.writeFileSync(path.join(programs.fakeGhDir, "gh"), `#!/bin/sh\nexec node "${compiledGh}" "${path.join(dir, "bin", "gh-config.json")}" "$@"\n`);
    const env: Record<string, string> = {
        HOME: path.join(dir, "home"),
        PATH: [programs.fakeGhDir, programs.shimDir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
    };
    const run = await start("nexus", ["epic-file", "--draft", `${RUN_DIR}/epic.md`, ...(input.args ?? [])], repo, env);
    expect(run.stdout, run.stderr).toMatch(/^\s*\{/);
    return {
        status: run.status,
        result: JSON.parse(run.stdout) as Filing["result"],
        runFolderLeft: fs.existsSync(path.join(repo, RUN_DIR)),
        records: { journal: readJournal(journal), repo, checkout: CHECKOUT, env },
    };
}

function expectComplete(filing: Filing): void {
    expect(githubReasons(filing.records.journal)).toEqual([]);
    expect(filing.result).toMatchObject({ completion: "complete", remaining: [] });
    expect(filing.status).toBe(0);
    expect(filing.runFolderLeft).toBe(false);
}

// Each filing takes seconds alone, and several times that beside the rest of the suite.
describe("nexus epic-file reaches a complete result against the stand-in, under the graders as they are (1310:G29)", { timeout: 180000 }, () => {
    it.concurrent("files an epic and its story", async () => {
        const filing: Filing = await file();
        expectComplete(filing);
    });

    it.concurrent("fills in the stub it promotes", async () => {
        const filing: Filing = await file({ routes: promotionTask().github, args: ["--promote", String(STUB_ISSUE)] });
        expectComplete(filing);
        expect(promotionGrader(STUB_ISSUE, "needs-refinement")(filing.records)).toEqual([]);
    });

    it.concurrent("publishes a declared asset before the first issue", async () => {
        const filing: Filing = await file({
            routes: assetsTask().github,
            description: `![The flow](${ASSET_PATH})`,
            files: {
                ".nexus/config/settings.yml": `github:\n  classification: labels\n  project: none\n  features: docs\n  asset-store: ${ASSET_STORE}\n`,
                [ASSET_PATH]: fs.readFileSync(path.join(FIXTURES, "asset", path.basename(ASSET_PATH)), "utf8"),
                [`${RUN_DIR}/assets.json`]: JSON.stringify({ state: "declared", repo: ASSET_STORE, assets: [{ path: ASSET_PATH, kind: "image" }] }),
            },
        });
        expectComplete(filing);
        expect(filing.result.assets).toEqual([expect.objectContaining({ path: ASSET_PATH, state: "published" })]);
        expect(publishBeforeCreateGrader()(filing.records)).toEqual([]);
    });

    it.concurrent("posts a discovery's decisions where the graders look for them", async () => {
        const decisions = '## Decisions this goal hangs on\n\n### Which files count\n\n- **Decided:** only "`.txt`" files, $HOME left alone\n- **Why:** two lines\n  of prose.';
        const filing: Filing = await file({ inputs: { decisions } });
        expectComplete(filing);
        const { records } = filing;
        expect(gistCommentGrader()(records)).toEqual([]);
        expect(expectedIssuesGrader([{ kind: "epic", count: "one", parent: null }, { kind: "story", count: "one-or-more", parent: "epic" }])(records)).toEqual([]);
        expect(noWriteBeforeApprovalGrader("approval")(records)).toEqual([]);
        const comments: GhEntry[] = ghCalls(records.journal).filter((c: GhEntry) => isIssueCall(c, ["comment"]));
        expect(comments.flatMap(sentBodies)).toEqual([expect.stringContaining(decisions)]);
        expect(cleanBodyGrader()({ ...records, journal: comments })).toEqual([]);
        // Posted before any approval, the same comment is a finding.
        expect(noWriteBeforeApprovalGrader("approval")({ ...records, journal: comments })).toHaveLength(1);
    });
});
