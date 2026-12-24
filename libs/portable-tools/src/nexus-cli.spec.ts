/**
 * The `nexus` CLI entrypoint (STORY-60.01). Pins the user-visible verb surface: `nexus deploy`
 * installs the vendored component payload into the invoking repo, usage errors are named and
 * non-zero, and the bundled artifact runs to completion on a plain `node` binary in a checkout
 * with no in-repo toolchain — resolving its payload beside itself (the vendored posture).
 */

import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { JUDGMENTS_MARKER, parseJudgmentsBlock, renderJudgmentsBlock } from "@nexus/pr-acceptance/judgments-block";
import { buildBundle } from "./bundle";
import { renderTestRunResult } from "./test-run.js";
import { DISPATCH_NAMES, epicVerdictsPayload, runNexusCli, VERB_NAMES, type CliIo } from "./nexus-cli";
import { copyComponentTree, COMPONENT_PAYLOAD_DIRNAME } from "./vendor-components";

let tmpDirs: string[] = [];

function makeTmpDir(prefix: string): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tmpDirs.push(dir);
    return dir;
}

afterEach(() => {
    for (const dir of tmpDirs) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    tmpDirs = [];
});

function makePayload(): string {
    const dir: string = makeTmpDir("cli-payload-");
    fs.mkdirSync(path.join(dir, "commands"), { recursive: true });
    fs.mkdirSync(path.join(dir, "skills", "nxs-setup"), { recursive: true });
    fs.writeFileSync(path.join(dir, "commands", "nxs.epic.md"), "epic\n");
    fs.writeFileSync(path.join(dir, "skills", "nxs-setup", "SKILL.md"), "setup\n");
    return dir;
}

interface CapturedIo extends CliIo {
    out: string[];
    err: string[];
}

function makeIo(cwd: string): CapturedIo {
    const out: string[] = [];
    const err: string[] = [];
    return {
        cwd,
        out,
        err,
        stdout: (s: string): void => {
            out.push(s);
        },
        stderr: (s: string): void => {
            err.push(s);
        },
    };
}

describe("verb dispatch", () => {
    it("prints usage and exits 0 on --help", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus deploy");
    });

    it("prints usage and exits 2 when no verb is given", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli([], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage");
    });

    it("names an unknown verb and exits 2", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["frobnicate"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("frobnicate");
    });

    it("--help names every registered verb, including the three new resolvers (story #272)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        const help: string = io.out.join("\n");
        expect(help).toContain("nexus abs-doc-path");
        expect(help).toContain("nexus epic-resolve");
        expect(help).toContain("nexus planning-dir");
        expect(help).toContain("nexus record-digest");
    });

    it("--help names the worktree verb, and lists the retired migration verb as retired (story #273, epic #215)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        const help: string = io.out.join("\n");
        expect(help).toContain("nexus pr-worktree");
        expect(help).toContain("nexus close-migration");
        expect(help.toLowerCase()).toContain("retired");
    });

    it("VERB_NAMES is derived from the registry and lists every registered verb", () => {
        expect(VERB_NAMES).toEqual(
            expect.arrayContaining([
                "deploy",
                "workspace",
                "abs-doc-path",
                "epic-resolve",
                "planning-dir",
                "record-digest",
                "pr-worktree",
                "close-migration",
                "version",
            ]),
        );
        expect(new Set(VERB_NAMES).size).toBe(VERB_NAMES.length);
    });

    // Story #301: the names a component body may write. A verb that dispatches subverbs
    // contributes its two-token names, not its bare verb — `nexus workspace` alone is not
    // something a body invokes, and the commonest realistic typo lives in the second token
    // (decision record #325, "The gate checks the full dispatch name, including subverbs").
    it("DISPATCH_NAMES carries the two-token name of every subverb, and no bare dispatching verb", () => {
        expect(DISPATCH_NAMES).toEqual(
            expect.arrayContaining([
                "deploy",
                "abs-doc-path",
                "workspace status",
                "workspace docs-root",
                "workspace init",
                "workspace add-repo",
                "workspace github-defaults",
                "pr-worktree preflight",
                "pr-worktree open",
                "pr-worktree range",
                "pr-worktree remove",
                "planning-dir ensure",
                "planning-dir list",
                "planning-dir remove",
                // The retired migration verb dispatches no subverbs any more (epic #215): every
                // subcommand hits the same retirement marker, so it appears bare.
                "close-migration",
                "queue-relocate",
            ]),
        );
        expect(DISPATCH_NAMES).not.toContain("workspace");
        expect(DISPATCH_NAMES).not.toContain("pr-worktree");
        expect(new Set(DISPATCH_NAMES).size).toBe(DISPATCH_NAMES.length);
    });

    it("a subverb the registry does not declare is rejected, naming the offending token", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["workspace", "statuss"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("statuss");
    });
});

describe("nexus deploy", () => {
    it("installs the payload into the invoking repo", async () => {
        const payload: string = makePayload();
        const repo: string = makeTmpDir("cli-repo-");
        const io: CapturedIo = makeIo(repo);

        const code: number = await runNexusCli(["deploy", "--payload", payload], io);

        expect(code).toBe(0);
        expect(fs.readFileSync(path.join(repo, ".claude", "commands", "nxs.epic.md"), "utf8")).toBe("epic\n");
        expect(io.out.join("\n")).toContain("deployed");
    });

    it("re-running converges to an identical component set and still exits 0", async () => {
        const payload: string = makePayload();
        const repo: string = makeTmpDir("cli-repo-");

        expect(await runNexusCli(["deploy", "--payload", payload], makeIo(repo))).toBe(0);
        expect(await runNexusCli(["deploy", "--payload", payload], makeIo(repo))).toBe(0);
        expect(fs.readFileSync(path.join(repo, ".claude", "commands", "nxs.epic.md"), "utf8")).toBe("epic\n");
    });

    it("fails with a named error when the payload directory does not exist", async () => {
        const repo: string = makeTmpDir("cli-repo-");
        const io: CapturedIo = makeIo(repo);

        const code: number = await runNexusCli(["deploy", "--payload", path.join(repo, "missing")], io);

        expect(code).toBe(1);
        expect(io.err.join("\n")).toContain("payload");
    });
});

describe("nexus abs-doc-path", () => {
    function makeAbsDocPathRepo(settingsYaml?: string): string {
        const repo: string = makeTmpDir("cli-abs-doc-path-repo-");
        fs.mkdirSync(path.join(repo, ".git"));
        if (settingsYaml !== undefined) {
            fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
            fs.writeFileSync(path.join(repo, ".nexus", "config", "settings.yml"), settingsYaml);
        }
        return repo;
    }

    it("prints one absolute URL per relative path", async () => {
        const repo: string = makeAbsDocPathRepo(["cross-ref:", "  docs-root: https://github.com/acme/app/blob/main/docs"].join("\n"));
        const io: CapturedIo = makeIo(repo);

        const code: number = await runNexusCli(["abs-doc-path", "docs/a.md", "docs/b.md"], io);

        expect(code).toBe(0);
        expect(io.out.join("\n")).toBe(
            ["https://github.com/acme/app/blob/main/docs/a.md", "https://github.com/acme/app/blob/main/docs/b.md"].join("\n"),
        );
    });

    it("exits 3 (not the generic usage code 2) when no path is given", async () => {
        const io: CapturedIo = makeIo(makeAbsDocPathRepo());
        expect(await runNexusCli(["abs-doc-path"], io)).toBe(3);
    });

    it("exits 1 with a named diagnostic when the cross-ref URL disagrees with the resolved docs root", async () => {
        const repo: string = makeAbsDocPathRepo(["cross-ref:", "  docs-root: https://github.com/acme/app/blob/main/other"].join("\n"));
        const io: CapturedIo = makeIo(repo);

        const code: number = await runNexusCli(["abs-doc-path", "docs/a.md"], io);

        expect(code).toBe(1);
        expect(io.err.join("\n")).toContain("disagrees with the resolved docs root");
    });
});

describe("nexus epic-resolve (registration only — network path covered by the migration-axis parity corpus)", () => {
    it("exits 2 with a usage diagnostic when --epic is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-epic-resolve-"));
        expect(await runNexusCli(["epic-resolve"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--epic");
    });
});

describe("nexus planning-dir (story #639, decision record #646)", () => {
    it("exits 2 with a usage diagnostic when no subverb is given", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-planning-dir-"));
        expect(await runNexusCli(["planning-dir"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage");
    });

    it("ensure creates the run folder and prints its path", async () => {
        const root = makeTmpDir("cli-planning-dir-");
        const io: CapturedIo = makeIo(root);
        expect(await runNexusCli(["planning-dir", "ensure", "--name", "nxs-epic-onboarding"], io)).toBe(0);
        const printed = JSON.parse(io.out.join(""));
        expect(printed.path).toBe(path.join(root, ".nexus", "tmp", "planning", "nxs-epic-onboarding"));
        expect(fs.existsSync(printed.path)).toBe(true);
    });

    it("ensure exits 2 with a usage diagnostic when --name is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-planning-dir-"));
        expect(await runNexusCli(["planning-dir", "ensure"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--name");
    });

    it("list prints every run folder under the planning namespace", async () => {
        const root = makeTmpDir("cli-planning-dir-");
        const io: CapturedIo = makeIo(root);
        await runNexusCli(["planning-dir", "ensure", "--name", "nxs-epic-a"], io);
        await runNexusCli(["planning-dir", "ensure", "--name", "nxs-epic-b"], io);
        io.out.length = 0;
        expect(await runNexusCli(["planning-dir", "list"], io)).toBe(0);
        const printed = JSON.parse(io.out.join(""));
        expect(printed.dirs.sort()).toEqual(["nxs-epic-a", "nxs-epic-b"]);
    });

    it("remove deletes the named run folder and reports removed: true", async () => {
        const root = makeTmpDir("cli-planning-dir-");
        const io: CapturedIo = makeIo(root);
        await runNexusCli(["planning-dir", "ensure", "--name", "nxs-epic-onboarding"], io);
        io.out.length = 0;
        expect(await runNexusCli(["planning-dir", "remove", "--name", "nxs-epic-onboarding"], io)).toBe(0);
        const printed = JSON.parse(io.out.join(""));
        expect(printed.removed).toBe(true);
        expect(fs.existsSync(printed.path)).toBe(false);
    });

    it("remove exits 1 with a named diagnostic on an unsafe name, and removes nothing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-planning-dir-"));
        expect(await runNexusCli(["planning-dir", "remove", "--name", "../escaped"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("planning-dir");
    });
});

describe("nexus pr-verdict (registration only — the selection rule is covered by its own unit specs)", () => {
    it("is a registered verb the help names", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-verdict-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus pr-verdict");
        expect(VERB_NAMES).toContain("pr-verdict");
    });

    it("refuses without a pull request number", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-verdict-"));
        expect(await runNexusCli(["pr-verdict", "--repo", "acme/widget"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--pr");
    });

    it("refuses without the repository it is reading, so the trust check is never inert", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-verdict-"));
        expect(await runNexusCli(["pr-verdict", "--pr", "665"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--repo");
    });

    /**
     * The two refusals above pass whether or not the flags are read at all, so neither can see a
     * verb that rejects its own well-formed invocation. The close gate and distill recovery both
     * shell out to this exact line, so a parse that never accepts it takes both stages down.
     */
    it("accepts a well-formed invocation and gets past flag parsing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-verdict-"));
        const code: number = await runNexusCli(["pr-verdict", "--pr", "665", "--repo", "acme/widget"], io);
        expect(io.err.join("\n")).not.toContain("usage:");
        expect(code).not.toBe(2);
    });
});

describe("nexus verdict-items (epic #829, story #858 — the numbering rule is covered by its own unit specs)", () => {
    const usage = (dir: string) => ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", path.join(dir, "draft.json"), "--out", path.join(dir, "block.md")];

    it("is a registered verb the help names", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-verdict-items-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus verdict-items");
        expect(VERB_NAMES).toContain("verdict-items");
    });

    it("refuses without the repository it reads the registry from, so the trust check is never inert", async () => {
        const dir = makeTmpDir("cli-verdict-items-");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(usage(dir).filter((a, i, all) => a !== "--repo" && all[i - 1] !== "--repo"), io)).toBe(2);
        expect(io.err.join("\n")).toContain("--repo");
    });

    it("refuses without a draft or an output path", async () => {
        const dir = makeTmpDir("cli-verdict-items-");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["verdict-items", "--pr", "7", "--repo", "acme/widget"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--draft");
    });

    it("refuses a draft departure that names nothing it departs from, before reading the pull request", async () => {
        const dir = makeTmpDir("cli-verdict-items-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [{ departsFrom: "", summary: "x", breaksGuarantee: false, files: [] }] }));
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(usage(dir), io)).toBe(1);
        expect(io.err.join("\n")).toContain("draft-malformed");
        expect(fs.existsSync(path.join(dir, "block.md"))).toBe(false);
    });
});

describe("nexus verdict-items --facts (epic #923, story #924)", () => {
    it("refuses run facts it cannot read, naming the field, before reading the pull request", async () => {
        const dir = makeTmpDir("cli-verdict-items-facts-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [] }));
        fs.writeFileSync(path.join(dir, "facts.json"), JSON.stringify({ epic: { ref: "#1", title: "E" }, pr: 7 }));
        const io: CapturedIo = makeIo(dir);
        const args = ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", path.join(dir, "draft.json"), "--facts", path.join(dir, "facts.json"), "--out", path.join(dir, "review.md")];
        expect(await runNexusCli(args, io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/facts-malformed: .*repo/);
        expect(fs.existsSync(path.join(dir, "review.md"))).toBe(false);
    });
});

describe("nexus verdict-items — the key decisions' record half (epic #829, story #862)", () => {
    const base = (dir: string) => ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", path.join(dir, "draft.json"), "--out", path.join(dir, "block.md")];

    it("refuses a record body without the digest it is tied to, or a digest without its body", async () => {
        for (const extra of [["--record-body", "record.md"], ["--record-hash", "d".repeat(64)]]) {
            const dir = makeTmpDir("cli-verdict-items-record-");
            const io: CapturedIo = makeIo(dir);
            expect(await runNexusCli([...base(dir), ...extra], io)).toBe(2);
            expect(io.err.join("\n")).toContain("--record-hash");
        }
    });

    it("names an unreadable record body, before reading the pull request", async () => {
        const dir = makeTmpDir("cli-verdict-items-record-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [] }));
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli([...base(dir), "--record-body", path.join(dir, "missing.md"), "--record-hash", "d".repeat(64)], io)).toBe(1);
        expect(io.err.join("\n")).toContain("record-unreadable");
        expect(fs.existsSync(path.join(dir, "block.md"))).toBe(false);
    });
});

describe("nexus verdict-items — the test result of a full run (epic #1272, story #1275)", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");
    const HEAD = "h".repeat(40);
    const guaranteeRow = (id: string, over: { passed?: string[]; failing?: string[] }) => ({ id, passed: over.passed ?? [], failing: over.failing ?? [], rejected: [], fit: null, files: [] });
    const mechanical = (rows: ReturnType<typeof guaranteeRow>[]) => ({
        check: { head: HEAD, result: "passed", report: true, reviewer: "ran", guarantees: rows },
        findings: [],
        reviewer: "run",
        changedFiles: [],
    });
    const heldG = (id: string, mark?: string) => ({ kind: "guarantee", about: id, verdict: "held", files: ["a.ts"], evidence: "a.ts:1", ...(mark === undefined ? {} : { mark }) });

    /** Run a full-mode verdict-items under the gh stand-in; the grades on the printed result rows and the test results the block records. */
    async function outcome(draft: Record<string, unknown>, mech: unknown): Promise<{ marks: Record<string, string | undefined>; results: Record<string, string> | undefined; block: string }> {
        const dir: string = makeTmpDir("cli-verdict-items-marks-");
        const fixture: string = path.join(dir, "gh.json");
        fs.writeFileSync(
            fixture,
            JSON.stringify({ repoView: { status: 0, stdout: "acme/widget\n" }, prView: { "7": { status: 0, stdout: JSON.stringify({ comments: [] }) } } }),
        );
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [], weakening: { tests: [], suite: [] }, ...draft }));
        const args = ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", path.join(dir, "draft.json"), "--out", path.join(dir, "block.md")];
        if (mech !== undefined) {
            fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mech));
            args.push("--test-check", path.join(dir, "check.json"));
        }
        const prevPath = process.env.PATH;
        const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
        process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixture;
        try {
            const io: CapturedIo = makeIo(dir);
            const code = await runNexusCli(args, io);
            expect(io.err.join("\n")).toBe("");
            expect(code).toBe(0);
            const out = JSON.parse(io.out.join("\n")) as { results: Array<{ about: string; mark?: string }> };
            const block = fs.readFileSync(path.join(dir, "block.md"), "utf8");
            const parsed = parseJudgmentsBlock(block);
            const tr = parsed.ok ? parsed.judgments?.testResults : undefined;
            return { marks: Object.fromEntries(out.results.map((r) => [r.about, r.mark])), results: tr === undefined ? undefined : Object.fromEntries(tr.map((t) => [t.guarantee, t.result])), block };
        } finally {
            process.env.PATH = prevPath;
            if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
        }
    }

    it("records a failed named test as the guarantee's test result and writes no grade, whatever the draft wrote (1272:G13, 1272:G23)", async () => {
        const o = await outcome({ results: [heldG("G1", "tested")] }, mechanical([guaranteeRow("G1", { passed: ["a (7:G1)"], failing: ["b (7:G1)"] })]));
        expect(o.results).toEqual({ G1: "failed" });
        expect(o.marks["G1"]).toBeUndefined();
    });

    it("records a passed named test as the test result with no grade, and needs no fit for it (1272:G13)", async () => {
        const o = await outcome({ results: [heldG("G1")] }, mechanical([guaranteeRow("G1", { passed: ["a (7:G1)"] })]));
        expect(o.results).toEqual({ G1: "passed" });
        expect(o.marks["G1"]).toBeUndefined();
    });

    it("never changes a guarantee's verdict because its named test passed, and never grades it (1272:G14)", async () => {
        const o = await outcome({ results: [{ ...heldG("G1"), verdict: "broken" }] }, mechanical([guaranteeRow("G1", { passed: ["a (7:G1)"] })]));
        const parsed = parseJudgmentsBlock(o.block);
        expect(parsed.ok && parsed.judgments?.results?.[0].verdict).toBe("broken");
        expect(parsed.ok && parsed.judgments?.results?.[0].mark).toBeUndefined();
    });

    it("writes the block in a form an earlier release reads: no grade, no coverage list, every fit explicitly null (1272:G27)", async () => {
        const o = await outcome({ results: [heldG("G1", "tested")], testFit: [{ id: "G1", fits: true, reason: "asserts the behaviour" }] }, mechanical([guaranteeRow("G1", { passed: ["a (7:G1)"] })]));
        const parsed = parseJudgmentsBlock(o.block);
        expect(parsed.ok && parsed.judgments?.testCheck?.guarantees.every((g) => g.fit === null)).toBe(true);
        expect(parsed.ok && parsed.judgments?.coverage).toBeUndefined();
        expect(parsed.ok && parsed.judgments?.weakening).toEqual({ tests: [], suite: [] });
    });

    it("shows no named test result and no grade when no test check was given, even for a row the draft graded (1272:G18)", async () => {
        const o = await outcome({ results: [heldG("G1", "tested"), heldG("G2")] }, undefined);
        expect(o.marks).toEqual({ G1: undefined, G2: undefined });
        expect(o.results).toBeUndefined();
    });
});

describe("nexus verdict-items — a test fit that covers every guarantee with a passing named test (epic #1087)", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");
    const HEAD = "h".repeat(40);
    const row = (id: string, over: { passed?: string[]; files?: string[]; fit?: { fits: boolean; reason: string } }) => ({ id, passed: over.passed ?? [], failing: [], rejected: [], fit: over.fit ?? null, files: over.files ?? [] });
    const mechanical = (rows: Array<ReturnType<typeof row>>, findings: unknown[] = [], extra: Record<string, unknown> = {}) => ({
        check: { head: HEAD, result: "passed", report: true, reviewer: "ran", guarantees: rows },
        findings,
        reviewer: "run",
        changedFiles: [],
        // These cases are about the test-fit check, not the weakening review, which the answer run then carries forward.
        weakeningReview: "carry",
        ...extra,
    });

    /** Run the CLI under the gh stand-in with `comments` on pull request 7. */
    async function runCli(dir: string, args: string[], comments: unknown[] = []): Promise<{ code: number; io: CapturedIo }> {
        const fixture: string = path.join(dir, "gh.json");
        fs.writeFileSync(fixture, JSON.stringify({ repoView: { status: 0, stdout: "acme/widget\n" }, prView: { "7": { status: 0, stdout: JSON.stringify({ comments, reviews: [], headRefOid: HEAD }) } } }));
        const prevPath = process.env.PATH;
        const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
        process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixture;
        try {
            const io: CapturedIo = makeIo(dir);
            const code = await runNexusCli(args, io);
            return { code, io };
        } finally {
            process.env.PATH = prevPath;
            if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
        }
    }

    it("writes the verdict for a guarantee with a passing named test and no fit, refusing nothing (1272:G13)", async () => {
        const dir = makeTmpDir("cli-verdict-items-fit-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [], weakening: { tests: [], suite: [] } }));
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })], [], { weakeningReview: "run" })));
        const { code, io } = await runCli(dir, ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", path.join(dir, "draft.json"), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")]);
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(fs.existsSync(path.join(dir, "block.md"))).toBe(true);
    });

    /** A verdict comment on the pull request that carries the judgments block `block`. */
    const verdictComment = (block: string, createdAt: string) => ({
        body: `<!-- nexus:analyze-receipt -->\n\`\`\`yaml\nhead: ${"e".repeat(40)}\npr: 7\nstories: [1]\nrecord_hash: ${"d".repeat(64)}\n\`\`\`\n${block.slice(block.indexOf(JUDGMENTS_MARKER))}`,
        createdAt,
        authorAssociation: "OWNER",
    });
    const scopeFile = (dir: string, over: Record<string, unknown> = {}): string => {
        const file = path.join(dir, "scope.json");
        fs.writeFileSync(file, JSON.stringify({ mode: "unchanged", reason: null, earlier: { head: "e".repeat(40), at: "2026-11-01T00:00:00Z" }, changedFiles: [], rejudge: { items: [], results: [] }, unlisted: [], lines: [], ...over }));
        return file;
    };
    const priorCheck = (rows: Array<ReturnType<typeof row>>) => ({ head: "e".repeat(40), result: "passed" as const, report: true, reviewer: "ran" as const, guarantees: rows });
    const finding = (id: string, about: string, summary: string) => ({ id, kind: "finding" as const, found: true, severity: "low" as const, about, summary, files: [] as string[], answer: null, fix: "x" });

    it("records a low finding for a check finding on an answer run once, however many runs follow (1087:G18)", async () => {
        const dir = makeTmpDir("cli-verdict-items-checkfinding-");
        const gone = { about: "G2", severity: "low", summary: "a named test tagged 7:G2 at the base is missing at the head, so it no longer counts as evidence for G2.", files: ["a.spec.ts"] };
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", {})], [gone])));
        const args = (out: string, scope: string) => ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scope, "--test-check", path.join(dir, "check.json"), "--out", out];
        const earlier = renderJudgmentsBlock({ items: [], findings: [finding("F4", "G9", "older")], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", {})]) });
        const first = await runCli(dir, args(path.join(dir, "one.md"), scopeFile(dir)), [verdictComment(earlier, "2026-11-01T00:00:00Z")]);
        expect(first.io.err.join("\n")).toBe("");
        expect(first.code).toBe(0);
        const one = JSON.parse(first.io.out.join("\n")) as { findings: Array<{ id: string; about: string }> };
        expect(one.findings.filter((f) => f.about === "G2")).toEqual([expect.objectContaining({ id: "F5" })]);
        // The block this run wrote is the earlier verdict of the next run.
        const second = await runCli(dir, args(path.join(dir, "two.md"), scopeFile(dir, { earlier: { head: "e".repeat(40), at: "2026-11-02T00:00:00Z" } })), [verdictComment(fs.readFileSync(path.join(dir, "one.md"), "utf8"), "2026-11-02T00:00:00Z")]);
        expect(second.io.err.join("\n")).toBe("");
        const two = JSON.parse(second.io.out.join("\n")) as { findings: Array<{ about: string }> };
        expect(two.findings.filter((f) => f.about === "G2")).toHaveLength(1);
    });
    const CHECK_FIX = "Restore the named test, retag it with a guarantee the record carries, or answer why it no longer applies.";
    const GONE_SUMMARY = "a named test tagged 7:G2 at the base is missing at the head, so it no longer counts as evidence for G2.";

    it("reopens a check finding an earlier verdict marked unfound instead of adding a duplicate, and marks it unfound again once the check stops reporting it (1087:G18)", async () => {
        const dir = makeTmpDir("cli-verdict-items-checkfinding-reopen-");
        const gone = { about: "G2", severity: "low", summary: GONE_SUMMARY, files: ["a.spec.ts"] };
        const args = (out: string, scope: string, check: string) => ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scope, "--test-check", check, "--out", out];
        const unfound = { ...finding("F5", "G2", GONE_SUMMARY), found: false, fix: CHECK_FIX };
        const earlier = renderJudgmentsBlock({ items: [], findings: [unfound], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", {})]) });
        fs.writeFileSync(path.join(dir, "recurs.json"), JSON.stringify(mechanical([row("G1", {})], [gone])));
        fs.writeFileSync(path.join(dir, "restored.json"), JSON.stringify(mechanical([row("G1", {})], [])));
        const one = await runCli(dir, args(path.join(dir, "one.md"), scopeFile(dir), path.join(dir, "recurs.json")), [verdictComment(earlier, "2026-11-01T00:00:00Z")]);
        expect(one.io.err.join("\n")).toBe("");
        const reopened = (JSON.parse(one.io.out.join("\n")) as { findings: Array<{ id: string; about: string; found: boolean }> }).findings.filter((f) => f.about === "G2");
        expect(reopened).toEqual([expect.objectContaining({ id: "F5", found: true })]);
        // The same run again gives the same findings.
        const again = await runCli(dir, args(path.join(dir, "two.md"), scopeFile(dir, { earlier: { head: "e".repeat(40), at: "2026-11-02T00:00:00Z" } }), path.join(dir, "recurs.json")), [verdictComment(fs.readFileSync(path.join(dir, "one.md"), "utf8"), "2026-11-02T00:00:00Z")]);
        expect((JSON.parse(again.io.out.join("\n")) as { findings: Array<{ about: string; found: boolean }> }).findings.filter((f) => f.about === "G2")).toEqual([expect.objectContaining({ found: true })]);
        // The test is restored: the check no longer reports it, so the finding is no longer found.
        const fixed = await runCli(dir, args(path.join(dir, "three.md"), scopeFile(dir, { earlier: { head: "e".repeat(40), at: "2026-11-03T00:00:00Z" } }), path.join(dir, "restored.json")), [verdictComment(fs.readFileSync(path.join(dir, "two.md"), "utf8"), "2026-11-03T00:00:00Z")]);
        expect(fixed.io.err.join("\n")).toBe("");
        expect((JSON.parse(fixed.io.out.join("\n")) as { findings: Array<{ about: string; found: boolean }> }).findings.filter((f) => f.about === "G2")).toEqual([expect.objectContaining({ found: false })]);
    });

    const factsFile = (dir: string, head: string): string => {
        const file = path.join(dir, "facts.json");
        fs.writeFileSync(file, JSON.stringify({ epic: { ref: "#1", title: "E" }, pr: 7, repo: "acme/widget", issuesRepo: "acme/widget", date: "2026-11-29", head, stories: [{ number: 2, ref: "#2", title: "S" }], record: null, epicLevel: { state: "skip", lines: [] }, concepts: { pages: [], checked: 0, notFound: [] }, nexusVersion: null }));
        return file;
    };
    const noCheckEarlier = () => renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [{ kind: "guarantee", about: "G1", verdict: "held", files: [] }, { kind: "guarantee", about: "G2", verdict: "held", files: [] }], epicLevel: "skip" });
    const testCheckOf = (dir: string) => {
        const parsed = parseJudgmentsBlock(fs.readFileSync(path.join(dir, "block.md"), "utf8"));
        return parsed.ok ? parsed.judgments?.testCheck : undefined;
    };

    it("on a moved head with no check and an earlier verdict that has none, shows no grade and no named test result, and names nexus test-run at the analyzed head (1087:G26, 1087:G35, 1272:G18)", async () => {
        const dir = makeTmpDir("cli-verdict-items-nocheck-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [] }));
        fs.writeFileSync(path.join(dir, "record.md"), "## Guarantees\n\n- G1. One.\n- G2. Two.\n");
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir, { mode: "moved" }), "--draft", path.join(dir, "draft.json"), "--facts", factsFile(dir, "a".repeat(40)), "--record-body", path.join(dir, "record.md"), "--record-hash", "d".repeat(64), "--out", path.join(dir, "block.md")],
            [verdictComment(noCheckEarlier(), "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        const out = JSON.parse(io.out.join("\n")) as { results: Array<{ mark?: string }> };
        expect(out.results.map((r) => r.mark)).toEqual([undefined, undefined]);
        expect(testCheckOf(dir)?.note).toMatch(/no named test result is shown/i);
        expect(testCheckOf(dir)?.note).toContain("nexus test-run");
        expect(testCheckOf(dir)?.head).toBe("a".repeat(40));
    });

    it("on a moved head with no known head, writes no check rather than a made-up head (1087:G26)", async () => {
        const dir = makeTmpDir("cli-verdict-items-nohead-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [] }));
        fs.writeFileSync(path.join(dir, "record.md"), "## Guarantees\n\n- G1. One.\n");
        const { code } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir, { mode: "moved" }), "--draft", path.join(dir, "draft.json"), "--record-body", path.join(dir, "record.md"), "--record-hash", "d".repeat(64), "--out", path.join(dir, "block.md")],
            [verdictComment(noCheckEarlier(), "2026-11-01T00:00:00Z")],
        );
        expect(code).toBe(0);
        expect(testCheckOf(dir)).toBeUndefined();
    });

    it("on an unchanged head with an earlier verdict that has no check, does not claim no result exists when none is given (1087:G26)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-nocheck-");
        fs.writeFileSync(path.join(dir, "record.md"), "## Guarantees\n\n- G1. One.\n- G2. Two.\n");
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--facts", factsFile(dir, "a".repeat(40)), "--record-body", path.join(dir, "record.md"), "--record-hash", "d".repeat(64), "--out", path.join(dir, "block.md")],
            [verdictComment(noCheckEarlier(), "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(testCheckOf(dir)).toBeUndefined();
    });

    it("on an unchanged head with an earlier verdict that has no check, records the check it is given (1087:G26)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-given-");
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })])));
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(noCheckEarlier(), "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(testCheckOf(dir)?.guarantees[0].passed).toEqual(["a (7:G1)"]);
    });

    it("on an unchanged head with no check given, carries the earlier check with every fit set to null (1272:G27)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-carried-fit-");
        const fit = { fits: true, reason: "asserted" };
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"], fit }), row("G2", { fit: { fits: false, reason: "no" } })]) });
        const { code, io } = await runCli(dir, ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--out", path.join(dir, "block.md")], [verdictComment(earlier, "2026-11-01T00:00:00Z")]);
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        const carried = testCheckOf(dir);
        expect(carried?.guarantees.map((g) => g.fit)).toEqual([null, null]);
        expect(carried?.guarantees[0].passed).toEqual(["a (7:G1)"]);
    });

    const weakeningOf = (dir: string) => {
        const parsed = parseJudgmentsBlock(fs.readFileSync(path.join(dir, "block.md"), "utf8"));
        return parsed.ok ? parsed.judgments?.weakening : undefined;
    };

    it("on an unchanged head whose earlier verdict has no weakening lists, is not refused and records the review as skipped with empty lists (1272:G29, 1272:G6)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-skipped-");
        // What `nexus test-check` without --since writes: weakeningReview "run".
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })], [], { weakeningReview: "run" })));
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"] })]) });
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(earlier, "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(weakeningOf(dir)).toEqual({ tests: [], suite: [] });
        expect(testCheckOf(dir)?.reviewer).toBe("skipped");
    });

    it("on an unchanged head with no check given and no earlier weakening lists, records the review as skipped with empty lists (1272:G29)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-skipped-nocheck-");
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"] })]) });
        const { code, io } = await runCli(dir, ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--out", path.join(dir, "block.md")], [verdictComment(earlier, "2026-11-01T00:00:00Z")]);
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(weakeningOf(dir)).toEqual({ tests: [], suite: [] });
        expect(testCheckOf(dir)?.reviewer).toBe("skipped");
    });

    it("on an unchanged head whose earlier verdict recorded the review as skipped, keeps it skipped rather than reused (1272:G29)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-skipped-again-");
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })])));
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: { ...priorCheck([row("G1", { passed: ["a (7:G1)"] })]), reviewer: "skipped" }, weakening: { tests: [], suite: [] } });
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(earlier, "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(testCheckOf(dir)?.reviewer).toBe("skipped");
    });

    it("on an unchanged head whose earlier verdict reviewed, carries the lists and records the review as reused (1272:G29, 1272:G6)", async () => {
        const dir = makeTmpDir("cli-verdict-items-unchanged-reused-");
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })], [], { weakeningReview: "run" })));
        const lists = { tests: [], suite: [{ file: "vitest.config.ts", reason: "pins the clock" }] };
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"] })]), weakening: lists });
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(earlier, "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        expect(weakeningOf(dir)).toEqual(lists);
        expect(testCheckOf(dir)?.reviewer).toBe("reused");
    });

    it("refuses a check made without --since on a moved head, naming the command, and writes nothing (1087:G24, 1087:G27)", async () => {
        const dir = makeTmpDir("cli-verdict-items-notsince-");
        fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [] }));
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] })])));
        const fit = { fits: true, reason: "asserted" };
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"], fit })]) });
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir, { mode: "moved" }), "--draft", path.join(dir, "draft.json"), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(earlier, "2026-11-01T00:00:00Z")],
        );
        expect(code).toBe(1);
        expect(io.err.join("\n")).toContain("test-check-not-since");
        expect(io.err.join("\n")).toContain("nexus test-check");
        expect(fs.existsSync(path.join(dir, "block.md"))).toBe(false);
    });

    it("records no fit on an answer run, whatever fit an earlier verdict carried, and refuses nothing for it (1272:G27)", async () => {
        const dir = makeTmpDir("cli-verdict-items-rejudge-");
        const fit = { fits: true, reason: "asserted" };
        fs.writeFileSync(path.join(dir, "check.json"), JSON.stringify(mechanical([row("G1", { passed: ["a (7:G1)"] }), row("G2", { passed: ["b (7:G2)"] })], [], { rejudgeGuarantees: ["G1"] })));
        const earlier = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", testCheck: priorCheck([row("G1", { passed: ["a (7:G1)"], fit }), row("G2", { passed: ["b (7:G2)"], fit })]) });
        const { code, io } = await runCli(
            dir,
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", scopeFile(dir), "--test-check", path.join(dir, "check.json"), "--out", path.join(dir, "block.md")],
            [verdictComment(earlier, "2026-11-01T00:00:00Z")],
        );
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        const parsed = parseJudgmentsBlock(fs.readFileSync(path.join(dir, "block.md"), "utf8"));
        expect(parsed.ok && parsed.judgments?.testCheck?.guarantees.every((g) => g.fit === null)).toBe(true);
    });
});

describe("nexus test-check --since — the guarantees an answer run on a moved head judges again (epic #1087)", () => {
    const git = (cwd: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8" }).trim();
    const RECORD = "- G1. One.\n- G2. Two.\n";
    const row = (id: string, over: { passed?: string[]; files?: string[]; fit?: { fits: boolean; reason: string } | null }) => ({ id, passed: over.passed ?? [], failing: [], rejected: [], fit: over.fit ?? null, files: over.files ?? [] });
    const FIT = { fits: true, reason: "asserted" };

    /** A repo with one named test file per guarantee and a suite configuration, committed once. */
    function repo(): { dir: string; first: string } {
        const dir = makeTmpDir("cli-test-check-since-");
        git(dir, "init", "-q");
        fs.mkdirSync(path.join(dir, "src"));
        fs.writeFileSync(path.join(dir, "src", "a.spec.ts"), 'it("holds one (7:G1)", () => {});\n');
        fs.writeFileSync(path.join(dir, "src", "b.spec.ts"), 'it("holds two (7:G2)", () => {});\n');
        fs.writeFileSync(path.join(dir, "vitest.config.ts"), "export default {};\n");
        git(dir, "add", ".");
        git(dir, "commit", "-q", "-m", "first");
        return { dir, first: git(dir, "rev-parse", "HEAD") };
    }

    /** A `gh` that answers the repository, the pull request's comments and the test-run results from files in `dir`. */
    function ghStandIn(dir: string): string {
        const bin = makeTmpDir("cli-test-check-bin-");
        fs.writeFileSync(path.join(bin, "gh"), `#!/bin/sh\ncase "$1" in\n  repo) echo acme/widget;;\n  pr) cat "${dir}/gh-pr.json";;\n  api) cat "${dir}/gh-api.jsonl";;\nesac\n`, { mode: 0o755 });
        return bin;
    }

    /** The newest verdict on the pull request: a receipt at `head` with a judgments block, or none. */
    function earlierVerdict(head: string, testCheck: unknown, weakening?: unknown): unknown {
        const block = renderJudgmentsBlock({ items: [], findings: [], deferred: [], results: [], epicLevel: "skip", ...(testCheck === undefined ? {} : { testCheck }), ...(weakening === undefined ? {} : { weakening }) } as Parameters<typeof renderJudgmentsBlock>[0]);
        return { body: `<!-- nexus:analyze-receipt -->\n\`\`\`yaml\nhead: ${head}\npr: 7\nstories: [1]\nrecord_hash: ${"d".repeat(64)}\n\`\`\`\n${block.slice(block.indexOf(JUDGMENTS_MARKER))}`, createdAt: "2026-11-01T00:00:00Z", authorAssociation: "OWNER" };
    }

    /** Run a command under the stand-in gh, with the given earlier verdict and test-run result for the head. */
    async function runUnder(dir: string, args: string[], verdicts: unknown[], tests: Array<{ name: string; file: string }> | null): Promise<{ code: number; io: CapturedIo }> {
        const head = git(dir, "rev-parse", "HEAD");
        fs.writeFileSync(path.join(dir, "gh-pr.json"), JSON.stringify({ comments: verdicts, reviews: [], headRefOid: head }));
        const result = tests === null ? [] : [{ body: renderTestRunResult({ head, command: "pnpm test", exitStatus: 0, report: true, reason: null, tests: tests.map((t) => ({ ...t, outcome: "passed" as const })), release: "1.24.0" }), createdAt: "2026-11-02T00:00:00Z", authorAssociation: "OWNER" }];
        fs.writeFileSync(path.join(dir, "gh-api.jsonl"), result.map((r) => JSON.stringify(r)).join("\n"));
        const prevPath = process.env.PATH;
        process.env.PATH = [ghStandIn(dir), prevPath].join(path.delimiter);
        try {
            const io: CapturedIo = makeIo(dir);
            return { code: await runNexusCli(args, io), io };
        } finally {
            process.env.PATH = prevPath;
        }
    }

    /** Run `nexus test-check --since` and return the guarantees it names, and the file it wrote. */
    async function rejudge(dir: string, since: string, over: { earlier?: unknown; tests?: Array<{ name: string; file: string }> | null } = {}): Promise<{ list: string[]; file: string }> {
        fs.writeFileSync(path.join(dir, "record.md"), RECORD);
        const file = path.join(makeTmpDir("cli-test-check-out-"), "check.json");
        const base = git(dir, "rev-list", "--max-parents=0", "HEAD");
        const { code, io } = await runUnder(dir, ["test-check", "--pr", "7", "--epic", "7", "--record-body", path.join(dir, "record.md"), "--base", base, "--since", since, "--out", file], over.earlier === undefined ? [] : [over.earlier], over.tests ?? null);
        expect(io.err.join("\n")).toBe("");
        expect(code).toBe(0);
        return { list: (JSON.parse(fs.readFileSync(file, "utf8")) as { rejudgeGuarantees: string[] }).rejudgeGuarantees, file };
    }

    it("lists every guarantee when a suite configuration file changed between the heads (1087:G35)", async () => {
        const { dir, first } = repo();
        fs.writeFileSync(path.join(dir, "vitest.config.ts"), "export default { test: {} };\n");
        git(dir, "commit", "-q", "-am", "config");
        expect((await rejudge(dir, first)).list.sort()).toEqual(["G1", "G2"]);
    });

    it("lists only the guarantee whose named test file changed between the heads (1087:G35)", async () => {
        const { dir, first } = repo();
        fs.writeFileSync(path.join(dir, "src", "b.spec.ts"), 'it("holds two again (7:G2)", () => {});\n');
        git(dir, "commit", "-q", "-am", "test");
        expect((await rejudge(dir, first)).list).toEqual(["G2"]);
    });

    it("refuses a --since that is not the head the newest verdict analyzed, naming that head and writing nothing (1087:G35)", async () => {
        const { dir, first } = repo();
        fs.writeFileSync(path.join(dir, "unrelated.txt"), "x\n");
        git(dir, "add", ".");
        git(dir, "commit", "-q", "-m", "second");
        fs.writeFileSync(path.join(dir, "record.md"), RECORD);
        const file = path.join(makeTmpDir("cli-test-check-out-"), "check.json");
        const base = git(dir, "rev-list", "--max-parents=0", "HEAD");
        const wrong = git(dir, "rev-parse", "HEAD");
        const { code, io } = await runUnder(dir, ["test-check", "--pr", "7", "--epic", "7", "--record-body", path.join(dir, "record.md"), "--base", base, "--since", wrong, "--out", file], [earlierVerdict(first, undefined)], null);
        expect(code).toBe(1);
        expect(io.err.join("\n")).toContain("since-mismatch");
        expect(io.err.join("\n")).toContain(first);
        expect(fs.existsSync(file)).toBe(false);
    });

    it("accepts a short name for the head the newest verdict analyzed (1087:G35)", async () => {
        const { dir, first } = repo();
        fs.writeFileSync(path.join(dir, "unrelated.txt"), "x\n");
        git(dir, "add", ".");
        git(dir, "commit", "-q", "-m", "second");
        const { list } = await rejudge(dir, first.slice(0, 9), { earlier: earlierVerdict(first, undefined) });
        expect(list).toEqual([]);
    });

    for (const [reviewer, expected] of [
        ["skipped", "run"],
        ["ran", "carry"],
        ["reused", "carry"],
    ] as const) {
        it(`on a head the pull request's own changes left alone, ${expected === "run" ? "runs the weakening review when the earlier check records it as skipped" : `carries the lists when the earlier check records the review as ${reviewer}`} (1272:G6, 1272:G29)`, async () => {
            const { dir, first } = repo();
            const earlierCheck = { head: first, result: "passed", report: true, reviewer, guarantees: [row("G1", { files: ["src/a.spec.ts"] }), row("G2", { files: ["src/b.spec.ts"] })] };
            const { file } = await rejudge(dir, first, { earlier: earlierVerdict(first, earlierCheck, { tests: [], suite: [] }) });
            expect((JSON.parse(fs.readFileSync(file, "utf8")) as { weakeningReview: string }).weakeningReview).toBe(expected);
        });
    }

    it("lists every guarantee when the two heads cannot be compared (1087:G35)", async () => {
        const { dir } = repo();
        expect((await rejudge(dir, "f".repeat(40))).list.sort()).toEqual(["G1", "G2"]);
    });

    const TESTS = [
        { name: "holds one (7:G1)", file: "src/a.spec.ts" },
        { name: "holds two (7:G2)", file: "src/b.spec.ts" },
    ];
    for (const [label, earlierCheck] of [
        ["whose fits are all empty", (first: string) => ({ head: first, result: "failed", report: true, reviewer: "skipped", guarantees: [row("G1", { files: ["src/a.spec.ts"] }), row("G2", { files: ["src/b.spec.ts"] })] })],
        ["that has no test check at all", () => undefined],
    ] as const) {
        it(`lists every guarantee with a passing named test when the earlier verdict ${label}, and a verdict that fits exactly those succeeds (1087:G35, 1087:G19)`, async () => {
            const { dir, first } = repo();
            fs.writeFileSync(path.join(dir, "unrelated.txt"), "x\n");
            git(dir, "add", ".");
            git(dir, "commit", "-q", "-m", "unrelated");
            const { list, file } = await rejudge(dir, first, { earlier: earlierVerdict(first, earlierCheck(first)), tests: TESTS });
            expect([...list].sort()).toEqual(["G1", "G2"]);
            fs.writeFileSync(path.join(dir, "scope.json"), JSON.stringify({ mode: "moved", reason: null, earlier: { head: first, at: "2026-11-01T00:00:00Z" }, changedFiles: ["unrelated.txt"], rejudge: { items: [], results: [] }, unlisted: [], lines: [] }));
            fs.writeFileSync(path.join(dir, "draft.json"), JSON.stringify({ departures: [], weakening: { tests: [], suite: [] }, testFit: list.map((id) => ({ id, fits: true, reason: "asserted" })) }));
            const { code, io } = await runUnder(
                dir,
                ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", path.join(dir, "scope.json"), "--draft", path.join(dir, "draft.json"), "--test-check", file, "--out", path.join(dir, "block.md")],
                [earlierVerdict(first, earlierCheck(first))],
                TESTS,
            );
            expect(io.err.join("\n")).toBe("");
            expect(code).toBe(0);
        });
    }

    it("lists a guarantee whose earlier named test file no longer carries its tag, though another file still passes (1087:G35)", async () => {
        const { dir, first } = repo();
        fs.writeFileSync(path.join(dir, "src", "a.spec.ts"), 'it("holds nothing", () => {});\n');
        fs.writeFileSync(path.join(dir, "src", "c.spec.ts"), 'it("holds one too (7:G1)", () => {});\n');
        git(dir, "add", ".");
        git(dir, "commit", "-q", "-m", "retag");
        const earlierCheck = {
            head: first,
            result: "passed",
            report: true,
            reviewer: "ran",
            guarantees: [row("G1", { passed: ["holds one (7:G1)"], files: ["src/a.spec.ts"], fit: FIT }), row("G2", { passed: ["holds two (7:G2)"], files: ["src/b.spec.ts"], fit: FIT })],
        };
        // The old file's tag is gone and a new file passes: the new check's files do not name the old file.
        const { list } = await rejudge(dir, first, { earlier: earlierVerdict(first, earlierCheck), tests: [{ name: "holds one too (7:G1)", file: "src/c.spec.ts" }, TESTS[1]] });
        expect(list).toEqual(["G1"]);
    });
});

describe("nexus verdict-scope (epic #829, story #861 — the scoping rules are covered by answer-scope's own specs)", () => {
    const args = ["verdict-scope", "--pr", "7", "--repo", "acme/widget", "--head", "a".repeat(40), "--base", "b".repeat(40), "--stories", "861", "--epic-level", "skip"];

    it("is a registered verb the help names", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-verdict-scope-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus verdict-scope");
        expect(VERB_NAMES).toContain("verdict-scope");
    });

    it("refuses without the repository the trust check reads against", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-verdict-scope-"));
        expect(await runNexusCli(args.filter((a, i, all) => a !== "--repo" && all[i - 1] !== "--repo"), io)).toBe(2);
        expect(io.err.join("\n")).toContain("--repo");
    });

    it("refuses without the heads, the story set or the epic-level state it compares", async () => {
        for (const flag of ["--head", "--base", "--stories", "--epic-level"]) {
            const io: CapturedIo = makeIo(makeTmpDir("cli-verdict-scope-"));
            expect(await runNexusCli(args.filter((a, i, all) => a !== flag && all[i - 1] !== flag), io)).toBe(2);
            expect(io.err.join("\n")).toContain(flag);
        }
    });
});

describe("nexus verdict-items --scope (epic #829, story #861)", () => {
    it("refuses a scope file that cannot be read, before reading the pull request", async () => {
        const dir = makeTmpDir("cli-verdict-items-scope-");
        fs.writeFileSync(path.join(dir, "scope.json"), "{ nope");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", path.join(dir, "scope.json"), "--out", path.join(dir, "block.md")], io)).toBe(1);
        expect(io.err.join("\n")).toContain("scope-malformed");
        expect(fs.existsSync(path.join(dir, "block.md"))).toBe(false);
    });

    it("refuses a scope that records no answers: a stop or a full run", async () => {
        const dir = makeTmpDir("cli-verdict-items-scope-");
        fs.writeFileSync(path.join(dir, "scope.json"), JSON.stringify({ mode: "full", reason: "record-revised", earlier: null, changedFiles: [], rejudge: { items: [], results: [] }, unlisted: [], lines: [] }));
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["verdict-items", "--pr", "7", "--repo", "acme/widget", "--scope", path.join(dir, "scope.json"), "--out", path.join(dir, "block.md")], io)).toBe(1);
        expect(io.err.join("\n")).toContain("scope-malformed");
    });
});

describe("nexus pr-answers (epic #829, story #860 — the answer form is covered by the waiver reader's own specs)", () => {
    it("is a registered verb the help names", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-answers-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus pr-answers");
        expect(VERB_NAMES).toContain("pr-answers");
    });

    it("refuses without the pull request to read", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-answers-"));
        expect(await runNexusCli(["pr-answers", "--urls"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--pr");
    });

    // Epic #875, story #884: an answer edited into a comment keeps the comment's link, so the
    // implement scripts compare the answer lines themselves, not the links of the comments that hold them.
    describe("with --lines", () => {
        const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");
        const url = (n: number): string => `https://github.com/acme/widget/pull/7#issuecomment-${n}`;

        async function linesFor(comments: { body: string; n: number }[]): Promise<string[]> {
            const dir: string = makeTmpDir("cli-pr-answers-lines-");
            const fixture: string = path.join(dir, "gh.json");
            const doc = {
                comments: comments.map((c) => ({ body: c.body, url: url(c.n), createdAt: "2026-10-01T00:00:00Z", author: { login: "lead" }, authorAssociation: "OWNER" })),
            };
            fs.writeFileSync(fixture, JSON.stringify({ prView: { "7": { status: 0, stdout: JSON.stringify(doc) } } }));
            const prevPath = process.env.PATH;
            const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
            process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
            process.env.NEXUS_PARITY_GH_FIXTURE = fixture;
            try {
                const io: CapturedIo = makeIo(dir);
                expect(await runNexusCli(["pr-answers", "--pr", "7", "--lines"], io)).toBe(0);
                return io.out.join("\n").split("\n").filter((l) => l !== "");
            } finally {
                process.env.PATH = prevPath;
                if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
                else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
            }
        }

        it("prints one row per answer line, naming the comment that holds it", async () => {
            const rows = await linesFor([
                { n: 5, body: "Looks fine.\n\nDV1 — accepted: the platform has no such API\nF2 — waived: tracked in #900" },
                { n: 6, body: "No answers here." },
            ]);
            expect(rows).toHaveLength(2);
            expect(rows.every((r) => r.startsWith(`${url(5)}\t`))).toBe(true);
            expect(rows.some((r) => r.includes("DV1") && r.includes("accepted") && r.includes("the platform has no such API"))).toBe(true);
            expect(rows.some((r) => r.includes("F2") && r.includes("waived"))).toBe(true);
        });

        it("prints the same rows when only other text in the comment changes, and a new row when an answer changes", async () => {
            const before = await linesFor([{ n: 5, body: "Looks fine.\n\nDV1 — accepted: ok" }]);
            const prose = await linesFor([{ n: 5, body: "Looks fine, rechecked.\n\nDV1 — accepted: ok" }]);
            const changed = await linesFor([{ n: 5, body: "Looks fine.\n\nDV1 — waived: ok" }]);
            expect(prose).toEqual(before);
            expect(changed).not.toEqual(before);
        });
    });
});

describe("nexus merge-precheck (registration only — the four receipt states are covered by its own unit specs)", () => {
    it("is a registered verb the help names", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-merge-precheck-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus merge-precheck");
        expect(VERB_NAMES).toContain("merge-precheck");
    });

    it("refuses without a pull request number", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-merge-precheck-"));
        expect(await runNexusCli(["merge-precheck", "--repo", "acme/widget"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--pr");
    });

    it("refuses without the repository it is reading, so the trust check is never inert", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-merge-precheck-"));
        expect(await runNexusCli(["merge-precheck", "--pr", "665"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--repo");
    });

    it("accepts a well-formed invocation and gets past flag parsing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-merge-precheck-"));
        const code: number = await runNexusCli(["merge-precheck", "--pr", "665", "--repo", "acme/widget"], io);
        expect(io.err.join("\n")).not.toContain("usage:");
        expect(code).not.toBe(2);
    });
});

describe("nexus record-digest (registration only — network path covered by the migration-axis parity corpus)", () => {
    it("exits 2 with a usage diagnostic when --issue is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-record-digest-"));
        expect(await runNexusCli(["record-digest"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--issue");
    });
});

describe("nexus prose-verify", () => {
    it("exits 2 with a usage diagnostic when a copy is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-prose-verify-"));
        expect(await runNexusCli(["prose-verify", "--before", "a.md"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--after");
    });

    it("is a dispatch name the executable declares, so a component body may invoke it (story #417)", () => {
        expect(DISPATCH_NAMES).toContain("prose-verify");
    });

    it("exits 0 when only the prose differs between the two copies", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(
            path.join(dir, "before.md"),
            "---\nslug: a\n---\n\nthe gate must hold, so the run stops.\n",
        );
        fs.writeFileSync(
            path.join(dir, "after.md"),
            "---\nslug: a\n---\n\nthe gate must hold. The run stops because the gate held.\n",
        );
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "before.md", "--after", "after.md"], io)).toBe(0);
    });

    it("exits non-zero and names the region when the translated copy edited frontmatter", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "---\nslug: a\n---\n\nprose\n");
        fs.writeFileSync(path.join(dir, "after.md"), "---\nslug: b\n---\n\nprose\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "before.md", "--after", "after.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("frontmatter");
    });

    it("exits non-zero rather than reporting success when a copy cannot be read", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "after.md"), "prose\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "gone.md", "--after", "after.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("gone.md");
    });

    it("exits non-zero and names the tracked item the translation dropped (story #423)", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "the gate must hold at 95% of statements\n");
        fs.writeFileSync(path.join(dir, "after.md"), "the gate must hold for most statements\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "before.md", "--after", "after.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("95%");
    });

    it("exits non-zero on an introduced item when the run names no grounding source", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "the gate holds\n");
        fs.writeFileSync(path.join(dir, "after.md"), "the gate holds at 95%\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "before.md", "--after", "after.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("introduced");
    });

    it("permits an introduced item a named grounding source carries", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "the gate holds\n");
        fs.writeFileSync(path.join(dir, "after.md"), "the gate holds at 95%\n");
        fs.writeFileSync(path.join(dir, "epic.md"), "coverage is 95% of statements\n");
        const io: CapturedIo = makeIo(dir);
        expect(
            await runNexusCli(
                ["prose-verify", "--before", "before.md", "--after", "after.md", "--source", "epic.md"],
                io,
            ),
        ).toBe(0);
    });

    it("reads every --source the run names, so a second source can ground the addition", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "the gate holds\n");
        fs.writeFileSync(path.join(dir, "after.md"), "the gate holds at 95%\n");
        fs.writeFileSync(path.join(dir, "epic.md"), "nothing relevant here\n");
        fs.writeFileSync(path.join(dir, "why.md"), "coverage is 95% of statements\n");
        const io: CapturedIo = makeIo(dir);
        expect(
            await runNexusCli(
                [
                    "prose-verify",
                    "--before",
                    "before.md",
                    "--after",
                    "after.md",
                    "--source",
                    "epic.md",
                    "--source",
                    "why.md",
                ],
                io,
            ),
        ).toBe(0);
    });

    it("returns one verdict covering both comparisons, so no run satisfies one and skips the other", async () => {
        const dir: string = makeTmpDir("cli-prose-verify-");
        fs.writeFileSync(path.join(dir, "before.md"), "---\nslug: a\n---\n\nthe gate must hold\n");
        fs.writeFileSync(path.join(dir, "after.md"), "---\nslug: b\n---\n\nthe gate should hold\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["prose-verify", "--before", "before.md", "--after", "after.md"], io)).toBe(1);
        const rendered: string = io.err.join("\n");
        expect(rendered).toContain("frontmatter");
        expect(rendered).toContain("must");
    });
});

describe("nexus pr-worktree (registration only — git/gh effect path covered by the migration-axis parity corpus)", () => {
    it("exits 2 with a usage diagnostic when --pr is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["pr-worktree", "preflight"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--pr");
    });

    it("exits 2 with a usage diagnostic when remove has no wtPath", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["pr-worktree", "remove"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("remove");
    });

    it("names an unknown subcommand and exits 2", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["pr-worktree", "bogus"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage");
    });

    it("exits 2 with a usage diagnostic when range has no --pr (story #264)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["pr-worktree", "range"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--pr");
    });

    it("range reads a member's pull request from the hub, refusing a repository the hub does not declare", async () => {
        const hub: string = makeTmpDir("cli-pr-worktree-hub-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: hub });
        execFileSync("git", ["remote", "add", "origin", "git@github.com:acme/hub.git"], { cwd: hub });
        fs.mkdirSync(path.join(hub, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(
            path.join(hub, ".nexus", "config", "workspace.yml"),
            "hub:\n  name: hub\n  remote: git@github.com:acme/hub.git\n" +
                "members:\n  - name: widget\n    remote: git@github.com:acme/widget.git\n",
        );
        execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"], { cwd: hub });

        const io: CapturedIo = makeIo(hub);
        expect(await runNexusCli(["pr-worktree", "range", "--pr", "acme/other#7"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("undeclared-member");

        const list: CapturedIo = makeIo(hub);
        expect(await runNexusCli(["pr-worktree", "range", "--pr", "acme/widget#7,8"], list)).toBe(2);
        expect(list.err.join("\n")).toContain("usage");
    });

    it("--help names the range read (story #264)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus pr-worktree range");
    });

    it("--help names the analyze-mode member reference and the stories ladder (epic #211)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus pr-worktree stories");
    });

    it("exits 2 with a usage diagnostic when stories is missing --issues-repo", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-pr-worktree-"));
        expect(await runNexusCli(["pr-worktree", "stories", "--pr", "492"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--issues-repo");
    });
});

// Story #501: a comma-separated `--pr` list derives one range entry per pull request. This one
// effect path is not "registration only" like its siblings above — it needs the hermetic `gh`
// stand-in (decision record #277) the migration-axis parity corpus uses, so it is exercised here
// with real git and a canned `gh` answer rather than only asserting a usage diagnostic.
describe("nexus pr-worktree range --pr <list> (story #501)", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");

    async function withGhStandIn<T>(fixtureAbsPath: string, fn: () => Promise<T>): Promise<T> {
        const prevPath = process.env.PATH;
        const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
        process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixtureAbsPath;
        try {
            return await fn();
        } finally {
            process.env.PATH = prevPath;
            if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
        }
    }

    function shq(cwd: string, cmd: string, ...args: string[]): string {
        return execFileSync(cmd, args, { cwd, encoding: "utf8" }).trim();
    }

    function writeFixtureCommit(dir: string, file: string, content: string, msg: string): string {
        fs.writeFileSync(path.join(dir, file), content);
        execFileSync("git", ["add", "-A"], { cwd: dir, stdio: "ignore" });
        execFileSync("git", ["commit", "-q", "-m", msg], { cwd: dir, stdio: "ignore" });
        return shq(dir, "git", "rev-parse", "HEAD");
    }

    interface SquashPrFixture {
        number: number;
        baseRefOid: string;
        prHead: string;
        mergeCommit: string;
    }

    /** A repo with a bare origin and `n` sequential squash-merged PRs, each pushed to its own pull ref. */
    function buildSequentialSquashPrs(n: number): { repo: string; fixtures: SquashPrFixture[] } {
        const parent: string = makeTmpDir("cli-pr-worktree-range-list-");
        const origin: string = path.join(parent, "origin.git");
        fs.mkdirSync(origin, { recursive: true });
        execFileSync("git", ["init", "-q", "--bare", "-b", "main"], { cwd: origin, stdio: "ignore" });
        const repo: string = path.join(parent, "repo");
        fs.mkdirSync(repo, { recursive: true });
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["config", "user.email", "spec@example.com"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["config", "user.name", "spec"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["remote", "add", "origin", origin], { cwd: repo, stdio: "ignore" });

        let trunk: string = writeFixtureCommit(repo, "base.txt", "base\n", "C0");
        execFileSync("git", ["push", "-q", "-u", "origin", "main"], { cwd: repo, stdio: "ignore" });

        const fixtures: SquashPrFixture[] = [];
        for (let i = 1; i <= n; i++) {
            const baseRefOid = trunk;
            execFileSync("git", ["checkout", "-q", "-b", `feature-${i}`, trunk], { cwd: repo, stdio: "ignore" });
            writeFixtureCommit(repo, `f${i}a.txt`, `${i}a\n`, `F${i}A`);
            const prHead = writeFixtureCommit(repo, `f${i}b.txt`, `${i}b\n`, `F${i}B`);
            execFileSync("git", ["push", "-q", "origin", `feature-${i}:refs/pull/${i}/head`], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["checkout", "-q", "main"], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["merge", "-q", "--squash", `feature-${i}`], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["commit", "-q", "-m", `Squash feature ${i} (#${i})`], { cwd: repo, stdio: "ignore" });
            const mergeCommit = shq(repo, "git", "rev-parse", "HEAD");
            trunk = mergeCommit;
            fixtures.push({ number: i, baseRefOid, prHead, mergeCommit });
        }
        return { repo, fixtures };
    }

    function mergedPrViewDoc(f: SquashPrFixture): Record<string, unknown> {
        return {
            status: 0,
            stdout:
                JSON.stringify({
                    state: "MERGED",
                    mergedAt: "2026-09-08T00:00:00Z",
                    baseRefOid: f.baseRefOid,
                    headRefOid: f.prHead,
                    mergeCommit: { oid: f.mergeCommit },
                    commits: [{}, {}],
                    headRefName: `feature-${f.number}`,
                    url: `https://example.com/pr/${f.number}`,
                    isCrossRepository: false,
                    author: { login: "dev" },
                }) + "\n",
        };
    }

    function writeGhFixture(prView: Record<string, { status: number; stdout: string }>): string {
        const dir: string = makeTmpDir("cli-pr-worktree-gh-fixture-");
        const fixturePath: string = path.join(dir, "fixture.json");
        fs.writeFileSync(fixturePath, JSON.stringify({ prView }));
        return fixturePath;
    }

    it("prints one range entry per pull request, each naming the pull request it came from", async () => {
        const { repo, fixtures } = buildSequentialSquashPrs(3);
        const fixturePath = writeGhFixture(Object.fromEntries(fixtures.map((f) => [String(f.number), mergedPrViewDoc(f)])));
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () => runNexusCli(["pr-worktree", "range", "--pr", "1,2,3"], io));

        expect(code).toBe(0);
        const printed = JSON.parse(io.out.join("")) as { command: string; ranges: Array<{ repo: string; base: string; head: string; pr: number }> };
        expect(printed.command).toBe("range");
        expect(printed.ranges).toHaveLength(3);
        expect(printed.ranges.map((r) => r.pr)).toEqual([1, 2, 3]);
        for (const [i, r] of printed.ranges.entries()) {
            expect(r.head).toBe(fixtures[i].mergeCommit);
            expect(r.repo.length).toBeGreaterThan(0);
        }
    });

    it("stops before printing anything when one of several pull requests is not merged", async () => {
        const { repo, fixtures } = buildSequentialSquashPrs(1);
        const fixturePath = writeGhFixture({
            "1": mergedPrViewDoc(fixtures[0]),
            "2": {
                status: 0,
                stdout:
                    JSON.stringify({
                        state: "OPEN",
                        mergedAt: null,
                        baseRefOid: fixtures[0].mergeCommit,
                        headRefOid: "0".repeat(40),
                        mergeCommit: null,
                        commits: [{}],
                        headRefName: "feature-2",
                        url: "https://example.com/pr/2",
                        isCrossRepository: false,
                        author: { login: "dev" },
                    }) + "\n",
            },
        });
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () => runNexusCli(["pr-worktree", "range", "--pr", "1,2,3"], io));

        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("pr-not-merged");
        expect(io.err.join("\n")).toContain("#2");
    });
});

// Story #503: closing an epic that shipped as several story pull requests writes its close
// artifacts on ONE branch for the whole epic, cut only after every stamped head is verified as an
// ancestor of the trunk (decision record #509's order-inversion requirement) — never a worktree
// per pull request, and never a worktree opened before that verification passes.
describe("nexus pr-worktree open --pr <list> --mode close (story #503)", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");
    const createdWorktrees: Array<{ repo: string; wtPath: string }> = [];

    // Runs before the outer-level `afterEach` above (inner hooks fire first), so `repo` still
    // exists when the worktree — which lives outside `repo` under the shared worktree base — is
    // removed. Left behind, it would leak into the system temp dir across test runs.
    afterEach(() => {
        for (const { repo, wtPath } of createdWorktrees) {
            try {
                execFileSync("git", ["worktree", "remove", "--force", wtPath], { cwd: repo, stdio: "ignore" });
            } catch {
                // best-effort
            }
        }
        createdWorktrees.length = 0;
    });

    async function withGhStandIn<T>(fixtureAbsPath: string, fn: () => Promise<T>): Promise<T> {
        const prevPath = process.env.PATH;
        const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
        process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixtureAbsPath;
        try {
            return await fn();
        } finally {
            process.env.PATH = prevPath;
            if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
        }
    }

    function shq(cwd: string, cmd: string, ...args: string[]): string {
        return execFileSync(cmd, args, { cwd, encoding: "utf8" }).trim();
    }

    function writeFixtureCommit(dir: string, file: string, content: string, msg: string): string {
        fs.writeFileSync(path.join(dir, file), content);
        execFileSync("git", ["add", "-A"], { cwd: dir, stdio: "ignore" });
        execFileSync("git", ["commit", "-q", "-m", msg], { cwd: dir, stdio: "ignore" });
        return shq(dir, "git", "rev-parse", "HEAD");
    }

    interface SquashPrFixture {
        number: number;
        baseRefOid: string;
        prHead: string;
        mergeCommit: string;
    }

    /**
     * A repo with a bare origin and `n` sequential squash-merged PRs, each pushed to its own pull
     * ref. `pushToOriginThrough` controls how far origin's `main` is advanced (default: every PR) —
     * passing a value less than `n` leaves the later PRs' merges landed only in the local `repo`,
     * simulating a trunk `git fetch origin main` would resolve as stale relative to what actually
     * merged (decision record #509's race).
     */
    function buildSequentialSquashPrs(n: number, opts: { pushToOriginThrough?: number } = {}): { repo: string; fixtures: SquashPrFixture[] } {
        const pushThrough: number = opts.pushToOriginThrough ?? n;
        const parent: string = makeTmpDir("cli-pr-worktree-open-list-");
        const origin: string = path.join(parent, "origin.git");
        fs.mkdirSync(origin, { recursive: true });
        execFileSync("git", ["init", "-q", "--bare", "-b", "main"], { cwd: origin, stdio: "ignore" });
        const repo: string = path.join(parent, "repo");
        fs.mkdirSync(repo, { recursive: true });
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["config", "user.email", "spec@example.com"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["config", "user.name", "spec"], { cwd: repo, stdio: "ignore" });
        execFileSync("git", ["remote", "add", "origin", origin], { cwd: repo, stdio: "ignore" });

        let trunk: string = writeFixtureCommit(repo, "base.txt", "base\n", "C0");
        execFileSync("git", ["push", "-q", "-u", "origin", "main"], { cwd: repo, stdio: "ignore" });

        const fixtures: SquashPrFixture[] = [];
        for (let i = 1; i <= n; i++) {
            const baseRefOid = trunk;
            execFileSync("git", ["checkout", "-q", "-b", `feature-${i}`, trunk], { cwd: repo, stdio: "ignore" });
            writeFixtureCommit(repo, `f${i}a.txt`, `${i}a\n`, `F${i}A`);
            const prHead = writeFixtureCommit(repo, `f${i}b.txt`, `${i}b\n`, `F${i}B`);
            execFileSync("git", ["push", "-q", "origin", `feature-${i}:refs/pull/${i}/head`], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["checkout", "-q", "main"], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["merge", "-q", "--squash", `feature-${i}`], { cwd: repo, stdio: "ignore" });
            execFileSync("git", ["commit", "-q", "-m", `Squash feature ${i} (#${i})`], { cwd: repo, stdio: "ignore" });
            const mergeCommit = shq(repo, "git", "rev-parse", "HEAD");
            trunk = mergeCommit;
            if (i <= pushThrough) {
                execFileSync("git", ["push", "-q", "origin", "main"], { cwd: repo, stdio: "ignore" });
            }
            fixtures.push({ number: i, baseRefOid, prHead, mergeCommit });
        }
        return { repo, fixtures };
    }

    function mergedPrViewDoc(f: SquashPrFixture): Record<string, unknown> {
        return {
            status: 0,
            stdout:
                JSON.stringify({
                    state: "MERGED",
                    mergedAt: "2026-09-08T00:00:00Z",
                    baseRefOid: f.baseRefOid,
                    headRefOid: f.prHead,
                    mergeCommit: { oid: f.mergeCommit },
                    commits: [{}, {}],
                    headRefName: `feature-${f.number}`,
                    url: `https://example.com/pr/${f.number}`,
                    isCrossRepository: false,
                    author: { login: "dev" },
                }) + "\n",
        };
    }

    function writeGhFixture(prView: Record<string, { status: number; stdout: string }>): string {
        const dir: string = makeTmpDir("cli-pr-worktree-open-list-gh-fixture-");
        const fixturePath: string = path.join(dir, "fixture.json");
        fs.writeFileSync(fixturePath, JSON.stringify({ prView }));
        return fixturePath;
    }

    function worktreeCount(fromDir: string): number {
        const out = shq(fromDir, "git", "worktree", "list", "--porcelain");
        return out.split("\n").filter((l) => l.startsWith("worktree ")).length;
    }

    it("opens one worktree for all three merged pull requests and prints one range entry each", async () => {
        const { repo, fixtures } = buildSequentialSquashPrs(3);
        const fixturePath = writeGhFixture(Object.fromEntries(fixtures.map((f) => [String(f.number), mergedPrViewDoc(f)])));
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () =>
            runNexusCli(["pr-worktree", "open", "--pr", "1,2,3", "--mode", "close", "--branch", "distill/2026-09-08-epic-213"], io),
        );

        expect(code).toBe(0);
        const printed = JSON.parse(io.out.join("")) as {
            command: string;
            mode: string;
            wtPath: string;
            ranges: Array<{ repo: string; base: string; head: string; pr: number }>;
        };
        expect(printed.command).toBe("open");
        expect(printed.mode).toBe("close");
        expect(fs.existsSync(printed.wtPath)).toBe(true);
        expect(printed.ranges).toHaveLength(3);
        expect(printed.ranges.map((r) => r.pr)).toEqual([1, 2, 3]);
        for (const [i, r] of printed.ranges.entries()) {
            expect(r.head).toBe(fixtures[i].mergeCommit);
        }
        // One branch/worktree for the whole epic, not one per pull request.
        expect(worktreeCount(repo)).toBe(2); // the main checkout + this one epic worktree

        createdWorktrees.push({ repo, wtPath: printed.wtPath });
    });

    it("stops before opening any worktree when a stamped head is not yet reachable from the trunk", async () => {
        // PR #2's merge never reached origin's main (a stale local trunk) even though PR #3 did
        // land locally — the order-inversion requirement means this must be caught, and must be
        // caught, before a worktree is ever created.
        const { repo, fixtures } = buildSequentialSquashPrs(3, { pushToOriginThrough: 1 });
        const fixturePath = writeGhFixture(Object.fromEntries(fixtures.map((f) => [String(f.number), mergedPrViewDoc(f)])));
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () =>
            runNexusCli(["pr-worktree", "open", "--pr", "1,2,3", "--mode", "close", "--branch", "distill/2026-09-08-epic-213"], io),
        );

        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("trunk-missing-head");
        expect(io.err.join("\n")).toContain("#2");
        // No worktree was created — order-inversion actually holds in code, not just in prose.
        expect(worktreeCount(repo)).toBe(1); // only the main checkout
    });

    // Decision record #777, "Trunk verification narrows to the repository the distillation branch
    // is cut in": the close runs where the epic issue lives, and every story pull request may have
    // merged somewhere else entirely. `nxs.close` tells the lead to pass only the pull requests
    // whose range entry names this repository, "and pass none at all when no entry does" — the
    // epic's headline shape. Without this path the close has no way to open its distillation
    // worktree in exactly that shape, so the close record is never written.
    it("opens the distillation worktree with no pull requests when none merged in this repository", async () => {
        const { repo } = buildSequentialSquashPrs(1);
        const fixturePath = writeGhFixture({});
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () =>
            runNexusCli(["pr-worktree", "open", "--mode", "close", "--branch", "distill/2026-09-22-epic-769"], io),
        );

        expect(code).toBe(0);
        const printed = JSON.parse(io.out.join("")) as {
            command: string;
            mode: string;
            wtPath: string;
            ranges: Array<{ repo: string; base: string; head: string; pr: number }>;
        };
        expect(printed.command).toBe("open");
        expect(printed.mode).toBe("close");
        expect(printed.ranges).toEqual([]);
        expect(fs.existsSync(printed.wtPath)).toBe(true);
        expect(worktreeCount(repo)).toBe(2); // the main checkout + the one epic worktree

        createdWorktrees.push({ repo, wtPath: printed.wtPath });
    });

    it("still refuses to open a close worktree with no pull requests and no branch", async () => {
        const { repo } = buildSequentialSquashPrs(1);
        const io: CapturedIo = makeIo(repo);

        const code = await runNexusCli(["pr-worktree", "open", "--mode", "close"], io);

        expect(code).toBe(2);
        expect(io.out).toEqual([]);
        expect(worktreeCount(repo)).toBe(1); // only the main checkout
    });

    it("still refuses an analyze worktree with no pull request", async () => {
        const { repo } = buildSequentialSquashPrs(1);
        const io: CapturedIo = makeIo(repo);

        const code = await runNexusCli(["pr-worktree", "open", "--mode", "analyze"], io);

        expect(code).toBe(2);
        expect(io.out).toEqual([]);
    });
});

// Story #502: the close-time waiver's one write — `gh issue edit --add-label`. Like story #501's
// range list above, this effect path is exercised with the hermetic `gh` stand-in rather than only
// a registration-only usage check, since the happy and failure paths both turn on what `gh` answers.
describe("nexus epic-verdicts waive-story (story #502)", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");

    async function withGhStandIn<T>(fixtureAbsPath: string, fn: () => Promise<T>): Promise<T> {
        const prevPath = process.env.PATH;
        const prevFixture = process.env.NEXUS_PARITY_GH_FIXTURE;
        process.env.PATH = [GH_STANDIN_DIR, prevPath].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixtureAbsPath;
        try {
            return await fn();
        } finally {
            process.env.PATH = prevPath;
            if (prevFixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prevFixture;
        }
    }

    function writeGhFixture(issueEdit: Record<string, { status: number; stdout?: string; stderr?: string }>): string {
        const dir: string = makeTmpDir("cli-epic-verdicts-gh-fixture-");
        const fixturePath: string = path.join(dir, "fixture.json");
        fs.writeFileSync(fixturePath, JSON.stringify({ issueEdit }));
        return fixturePath;
    }

    it("exits 2 with a usage diagnostic when --story is missing", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-epic-verdicts-"));
        expect(await runNexusCli(["epic-verdicts", "waive-story"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--story");
    });

    it("adds the resolved no-pull-request label and prints the command, story, and label", async () => {
        const repo: string = makeTmpDir("cli-epic-verdicts-waive-");
        const fixturePath = writeGhFixture({ "502": { status: 0, stdout: "" } });
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () => runNexusCli(["epic-verdicts", "waive-story", "--story", "502", "--root", repo], io));

        expect(code).toBe(0);
        expect(JSON.parse(io.out.join(""))).toEqual({ command: "waive-story", story: 502, label: "no-pull-request" });
    });

    it("exits 1 with a named diagnostic when gh fails, naming the story and the label", async () => {
        const repo: string = makeTmpDir("cli-epic-verdicts-waive-");
        const fixturePath = writeGhFixture({ "502": { status: 1, stderr: "gh: issue #502 not found\n" } });
        const io: CapturedIo = makeIo(repo);

        const code = await withGhStandIn(fixturePath, () => runNexusCli(["epic-verdicts", "waive-story", "--story", "502", "--root", repo], io));

        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("502");
        expect(io.err.join("\n")).toContain("no-pull-request");
    });
});

describe("nexus close-role (epic #215 — the surviving role-gate half of the retired close-migration verb)", () => {
    it("reports single-repo mode from a plain git repo", async () => {
        const repo: string = makeTmpDir("cli-close-role-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
        const io: CapturedIo = makeIo(repo);

        expect(await runNexusCli(["close-role", repo], io)).toBe(0);
        expect(io.out.join("\n")).toContain("single-repo");
    });

    it("reports not-a-git-repo outside any checkout", async () => {
        const dir: string = makeTmpDir("cli-close-role-bare-");
        const io: CapturedIo = makeIo(dir);

        expect(await runNexusCli(["close-role", dir], io)).toBe(1);
        expect(io.err.join("\n")).toContain("not-a-git-repo");
    });
});

describe("nexus close-migration (retired, epic #215)", () => {
    it("refuses with no subcommand at all, naming the replacement", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-migration-"));
        expect(await runNexusCli(["close-migration"], io)).toBe(1);
        const err = io.err.join("\n").toLowerCase();
        expect(err).toContain("retired");
        expect(err).toContain("hub");
    });

    it("refuses a former subcommand the same way, exiting 1 rather than dispatching it", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-migration-"));
        expect(await runNexusCli(["close-migration", "preflight", "some-dir"], io)).toBe(1);
        expect(io.err.join("\n").toLowerCase()).toContain("retired");
    });

    it("refuses any other subcommand the same way — nothing about it is dispatched any more", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-migration-"));
        expect(await runNexusCli(["close-migration", "bogus"], io)).toBe(1);
        expect(io.err.join("\n").toLowerCase()).toContain("retired");
    });
});

describe("bare-runtime portability (epic #60 success metric)", () => {
    it("prints the gray release version before dispatch on every invocation", async () => {
        const toolsDir: string = makeTmpDir("cli-version-banner-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        const manifest: string = fs.readFileSync(path.join(__dirname, "..", "..", "..", "package.json"), "utf8");
        fs.writeFileSync(path.join(toolsDir, "package.json"), manifest);
        const version: string = JSON.parse(manifest).version;

        for (const args of [["--help"], ["frobnicate"], ["version"]]) {
            const result = spawnSync(process.execPath, [bundlePath, ...args], {
                cwd: toolsDir,
                encoding: "utf8",
            });
            expect(result.error).toBeUndefined();
            expect(result.stderr.startsWith(`\u001b[90mnexus v${version}\u001b[0m\n`)).toBe(true);
            if (args[0] === "version") {
                expect(JSON.parse(result.stdout).version).toBe(version);
            }
        }
    });

    it("the bundled nexus.mjs deploys on plain node, resolving its payload beside itself", async () => {
        // Arrange a distributable: bundle + vendored payload side by side, no node_modules anywhere.
        const toolsDir: string = makeTmpDir("cli-tools-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        copyComponentTree(makePayload(), path.join(toolsDir, COMPONENT_PAYLOAD_DIRNAME));
        const repo: string = makeTmpDir("cli-bare-repo-");

        const stdout: string = execFileSync(process.execPath, [bundlePath, "deploy"], {
            cwd: repo,
            encoding: "utf8",
        });

        expect(stdout).toContain("deployed");
        expect(fs.readFileSync(path.join(repo, ".claude", "commands", "nxs.epic.md"), "utf8")).toBe("epic\n");
    });

    it("the bundled nexus.mjs runs abs-doc-path on plain node with no installed packages", async () => {
        const toolsDir: string = makeTmpDir("cli-tools-abs-doc-path-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        const repo: string = makeTmpDir("cli-bare-repo-abs-doc-path-");
        fs.mkdirSync(path.join(repo, ".git"));

        const stdout: string = execFileSync(process.execPath, [bundlePath, "abs-doc-path", "docs/a.md"], {
            cwd: repo,
            encoding: "utf8",
        });

        expect(stdout.trim()).toContain("{username|orgname}/{reponame}");
    });

    it("the bundled nexus.mjs refuses the retired close-migration verb on plain node with no installed packages", async () => {
        const toolsDir: string = makeTmpDir("cli-tools-close-migration-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        const repo: string = makeTmpDir("cli-bare-repo-close-migration-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });

        let stderr = "";
        try {
            execFileSync(process.execPath, [bundlePath, "close-migration", "preflight", repo], {
                cwd: repo,
                encoding: "utf8",
            });
            throw new Error("expected the retired verb to exit non-zero");
        } catch (e) {
            stderr = (e as { stderr?: string }).stderr ?? "";
        }

        expect(stderr.toLowerCase()).toContain("retired");
    });

    it("the bundled nexus.mjs runs pr-worktree on plain node with no installed packages", async () => {
        const toolsDir: string = makeTmpDir("cli-tools-pr-worktree-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        const repo: string = makeTmpDir("cli-bare-repo-pr-worktree-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });

        // No worktree is registered at this path; `remove` is a no-op success — proves the verb
        // resolves every module it touches (identity/worktree/diagnostic/render) on a bare runtime
        // without needing gh or a real PR.
        const stdout: string = execFileSync(
            process.execPath,
            [bundlePath, "pr-worktree", "remove", path.join(repo, "nonexistent-worktree")],
            { cwd: repo, encoding: "utf8" },
        );

        expect(stdout).toContain('"removed":true');
    });
});

describe("nexus razor-check", () => {
    it("is a dispatch name the executable declares, so a component body may invoke it (story #285)", () => {
        expect(DISPATCH_NAMES).toContain("razor-check");
    });

    it("exits 2 with a usage diagnostic when no draft is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-razor-check-"));
        expect(await runNexusCli(["razor-check", "--assert-clean"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--draft");
    });

    it("exits 0 when the derived body carries no drafting-time token", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.filing.md"), "# Epic: A\n\n- The user can log out\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-clean"], io)).toBe(0);
    });

    it("derives numbered criteria and refuses a body whose criterion has no ID before filing (1095:G1, 1095:G20)", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.md"), "# Epic: A\n\n### Story #1: One\n\n#### Acceptance Criteria\n\n- [ ] first `[inferred]`\n- [ ] second `[inferred]`\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--derive", "epic.filing.md"], io)).toBe(0);
        expect(fs.readFileSync(path.join(dir, "epic.filing.md"), "utf8")).toContain("- [ ] AC2: second");
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-criterion-ids"], io)).toBe(0);
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--assert-criterion-ids"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("first");
    });

    it("exits non-zero and names the line when a provenance label survived into the filing body", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.filing.md"), "# Epic: A\n\n- The user can log out `[inferred]`\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-clean"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("3");
        expect(io.err.join("\n")).toContain("inferred");
    });

    it("exits non-zero and names the path when a declared local asset path survived into the filing body (epic #594)", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.filing.md"), "# Epic: A\n\n![flow](assets/flow.png)\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-clean", "--asset-path", "assets/flow.png"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("assets/flow.png");
        expect(io.err.join("\n")).toContain("3");
        const clean: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-clean", "--asset-path", "assets/other.png"], clean)).toBe(0);
    });

    it("exits non-zero and names the token when a template placeholder survived into the filing body", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "record-body.md"), "# Decision Record: A\n\n- **Why:** {{RATIONALE}}\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "record-body.md", "--assert-clean"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("{{RATIONALE}}");
    });

    it("exits non-zero when an observation marker survived into the filing body", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "record-body.md"), "- **Refuted alternative:** a queue\n  \u26a0\ufe0f razor: names no trade-off\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "record-body.md", "--assert-clean"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("observation marker");
    });

    it("still files a body carrying a warning callout of its own", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.filing.md"), "# Epic: A\n\n> \u26a0\ufe0f **Utilization risk:** assessed L.\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.filing.md", "--assert-clean"], io)).toBe(0);
    });

    it("exits non-zero rather than reporting success when the draft cannot be read", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-razor-check-"));
        expect(await runNexusCli(["razor-check", "--draft", "gone.md", "--assert-clean"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("gone.md");
    });
});

describe("nexus razor-check against a source text (story #287)", () => {
    function drafted(dir: string, body: string, source: string): CapturedIo {
        fs.writeFileSync(path.join(dir, "epic.md"), body);
        fs.writeFileSync(path.join(dir, "source.md"), source);
        return makeIo(dir);
    }

    const clean: string = [
        "# Epic: A", "", "## Personas", "", "Per `docs/product/context.md`.", "",
        "## Implementation Order", "", "- **One** — blocked by: none", "",
        "## User Stories", "", "### Story 1: One `[inferred]`", "", "#### Acceptance Criteria", "",
        "- [ ] **Given** a, **when** b, **then** c `[inferred]`", "", "## Assumptions", "", "- one `[inferred]`", "",
        "## Out of Scope", "", "- one `[inferred]`", "",
    ].join("\n");

    it("exits 2 when neither a source nor an assertion is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-razor-check-"));
        expect(await runNexusCli(["razor-check", "--draft", "epic.md"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--source");
    });

    it("exits 0 and reports nothing broken for a draft that meets every rule", async () => {
        const io: CapturedIo = drafted(makeTmpDir("cli-razor-check-"), clean, "a capability");
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--source", "source.md"], io)).toBe(0);
    });

    it("exits non-zero and names the story when a counted limit breaks", async () => {
        const six: string = clean.replace(
            "- [ ] **Given** a, **when** b, **then** c `[inferred]`",
            Array.from({ length: 6 }, (_, i) => `- [ ] **Given** a${i}, **when** b, **then** c \`[inferred]\``).join("\n"),
        );
        const io: CapturedIo = drafted(makeTmpDir("cli-razor-check-"), six, "a capability");
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--source", "source.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("Story 1: One");
    });

    it("exits non-zero and names the item when an acceptance criterion carries no provenance label", async () => {
        const body: string = clean.replace("- [ ] **Given** a, **when** b, **then** c `[inferred]`", "- [ ] **Given** a, **when** b, **then** c");
        const io: CapturedIo = drafted(makeTmpDir("cli-razor-check-"), body, "a capability");
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--source", "source.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("provenance label");
    });

    it("exits non-zero and names the item when an asked fragment is not in the source text", async () => {
        const body: string = clean.replace("- one `[inferred]`\n", '- an air-gapped deployment `[asked: "an air-gapped deployment"]`\n');
        const io: CapturedIo = drafted(makeTmpDir("cli-razor-check-"), body, "a login screen the lead asked for");
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--source", "source.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("air-gapped");
    });

    it("exits non-zero rather than reporting success when the source text cannot be read", async () => {
        const dir: string = makeTmpDir("cli-razor-check-");
        fs.writeFileSync(path.join(dir, "epic.md"), clean);
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--source", "gone.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("gone.md");
    });
});

describe("nexus razor-check over the set the reviewer approved (epic #576)", () => {
    const drafted: string = [
        "---",
        'epic: "A"',
        "complexity: M",
        "complexity_drivers: [two services]",
        "---",
        "",
        "# Epic: A",
        "",
        "## Implementation Order",
        "",
        "- **One** — blocked by: none",
        "- **Two** — blocked by: One",
        "",
        "## Smallest Usable Version",
        "",
        "One",
        "",
        "## User Stories",
        "",
        "### Story 1: One `[inferred]`",
        "",
        "- **size:** S",
        "",
        "### Story 2: Two `[asked: \"a way to report on it\"]`",
        "",
        "- **size:** M",
        "",
    ].join("\n");

    function scratch(body: string = drafted): CapturedIo {
        const dir: string = makeTmpDir("cli-razor-filed-");
        fs.writeFileSync(path.join(dir, "epic.md"), body);
        return makeIo(dir);
    }

    it("exits non-zero and names both stories when an addition's blocker was not also taken", async () => {
        const io: CapturedIo = scratch();
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--filed", "Two"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("Two");
        expect(io.err.join("\n")).toContain("One");
    });

    it("exits 0 for an approved set that is closed and whose rollup describes it", async () => {
        const io: CapturedIo = scratch();
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--filed", "One; Two"], io)).toBe(0);
    });

    it("exits non-zero when the rollup still describes stories the reviewer did not file", async () => {
        const io: CapturedIo = scratch(drafted.replace("complexity_drivers: [two services]", "complexity_drivers: []").replace("complexity: M", "complexity: L"));
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--filed", "One"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("rollup");
    });

    it("exits 2 with a usage diagnostic when no draft is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-razor-filed-"));
        expect(await runNexusCli(["razor-check", "--filed", "One"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--filed");
    });

    it("derives the filing body and asserts it in one step, leaving no ordering block behind", async () => {
        const io: CapturedIo = scratch();
        expect(await runNexusCli(["razor-check", "--draft", "epic.md", "--derive", "epic.filing.md"], io)).toBe(0);
        const filed: string = fs.readFileSync(path.join(io.cwd, "epic.filing.md"), "utf8");
        expect(filed).not.toContain("## Implementation Order");
        expect(filed).not.toContain("[inferred]");
        expect(filed).not.toContain("[asked:");
        expect(filed).toContain("### Story 2: Two");
    });
});

describe("nexus razor-offer (epic #576)", () => {
    const drafted: string = [
        "## Implementation Order",
        "",
        "- **One** — blocked by: none",
        "- **Two** — blocked by: One",
        "- **Three** — blocked by: One",
        "",
        "## Smallest Usable Version",
        "",
        "One",
        "",
        "## User Stories",
        "",
        "### Story 1: One `[inferred]`",
        "",
        "- **size:** M",
        "",
        "#### Acceptance Criteria",
        "",
        "- [ ] **Given** a run, **when** it ends, **then** it is recorded `[inferred]`",
        "",
        "### Story 2: Two `[inferred]`",
        "",
        "### Story 3: Three `[asked: \"a way to export it\"]`",
        "",
        "## Assumptions",
        "",
        "- Runs are single-tenant `[inferred]`",
        "",
    ].join("\n");

    const run = async (body: string): Promise<string> => {
        const dir: string = makeTmpDir("cli-razor-offer-");
        fs.writeFileSync(path.join(dir, "epic.md"), body);
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-offer", "--draft", "epic.md"], io)).toBe(0);
        return io.out.join("\n");
    };

    it("is a dispatch name the executable declares, so the gate may invoke it", () => {
        expect(DISPATCH_NAMES).toContain("razor-offer");
    });

    it("ticks the smallest usable version and leaves every story it excludes unticked", async () => {
        const out: string = await run(drafted);
        expect(out).toMatch(/\[x\] +1\. One/);
        expect(out).toMatch(/\[ \] +2\. Three/);
        expect(out).toMatch(/\[ \] +3\. Two/);
    });

    it("sorts the asked-for stories ahead of the model-added ones, each with its claim", async () => {
        const out: string = await run(drafted);
        expect(out.indexOf("Three")).toBeLessThan(out.indexOf("Two"));
        expect(out).toContain('you asked: "a way to export it"');
        expect(out).toContain("waits on: One");
    });

    it("carries the model-added criteria and the boundaries into the same numbered sequence, ticked", async () => {
        const out: string = await run(drafted);
        expect(out).toMatch(/\[x\] +4\. \*\*Given\*\* a run/);
        expect(out).toMatch(/\[x\] +5\. Runs are single-tenant/);
        expect(out).toContain("Assumptions");
    });

    it("writes no markdown list marker, so a renderer cannot eat the tick or renumber the line", async () => {
        const out: string = await run(drafted);
        const items: string[] = out.split("\n").filter((line: string) => /\[[x ]\]/.test(line));
        expect(items.length).toBeGreaterThan(0);
        for (const line of items) expect(line).toMatch(/^ *\[[x ]\] +\d+\. /);
    });

    it("still lists every story, all ticked, when the smallest usable version needs them all", async () => {
        const out: string = await run(drafted.replace("\nOne\n", "\nOne; Two; Three\n"));
        expect(out).not.toMatch(/\[ \]/);
        expect(out).toMatch(/\[x\] +1\. One/);
    });
});

describe("nexus razor-offer --record (epic #722)", () => {
    const record: string = [
        "# Decision Record: Something",
        "",
        "## Key Decisions",
        "",
        "### The list is a render over the draft",
        "",
        "- **Decision:** read the labelled draft.",
        "- **Refuted alternative:** have the architect return its own list — it loses on single-source provenance.",
        "",
        "## Constraints & Invariants",
        "",
        "1. Every model-added invariant appears on the list `[inferred]`",
        '2. One typed selection covers every kind `[asked: "one typed number means the same thing"]`',
        "",
        "## Risks (BLOCKER / ADDRESS only)",
        "",
        "- **ADDRESS — a claimed citation hides an invariant:** mark the claim. `[inferred]`",
        "",
    ].join("\n");

    const run = async (body: string): Promise<string> => {
        const dir: string = makeTmpDir("cli-razor-record-");
        fs.writeFileSync(path.join(dir, "record.md"), body);
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-offer", "--draft", "record.md", "--record"], io)).toBe(0);
        return io.out.join("\n");
    };

    it("prints the model-added invariants and risks alongside the refuted alternatives, in one sequence", async () => {
        const out: string = await run(record);
        expect(out).toMatch(/ 1\. rejected: have the architect return its own list/);
        expect(out).toMatch(/ 2\. Every model-added invariant appears on the list/);
        expect(out).toMatch(/ 3\. \*\*ADDRESS — a claimed citation hides an invariant:\*\*/);
    });

    it("names the decision each refuted alternative belongs to", async () => {
        expect(await run(record)).toContain("The list is a render over the draft");
    });

    it("prints no invariant and no risk the lead asked for", async () => {
        expect(await run(record)).not.toContain("One typed selection covers every kind");
    });

    it("writes no markdown list marker, so a renderer cannot renumber the line the reviewer names", async () => {
        const out: string = await run(record);
        const numbered: string[] = out.split("\n").filter((line: string) => /^ *\d+\. /.test(line.trimStart()) === false && /\d+\. /.test(line));
        for (const line of numbered) expect(line).not.toMatch(/^ *[-*] /);
    });

    it("says so plainly when the record holds nothing the model added", async () => {
        const out: string = await run("# Decision Record: Empty\n\n## Summary\n\nNothing.\n");
        expect(out).toMatch(/nothing to (cut|tick)/i);
    });

    it("ticks every line, since a plain approval files the record minus nothing", async () => {
        const out: string = await run(record);
        expect(out).not.toMatch(/\[ \]/);
        expect(out).toMatch(/\[x\] +1\. rejected: have the architect return its own list/);
        expect(out).toMatch(/\[x\] +3\. \*\*ADDRESS/);
    });

    it("writes no markdown list marker, so a renderer cannot eat the tick or renumber the line", async () => {
        const out: string = await run(record);
        const items: string[] = out.split("\n").filter((line: string) => /\[[x ]\]/.test(line));
        expect(items.length).toBeGreaterThan(0);
        for (const line of items) expect(line).toMatch(/^ *\[[x ]\] +\d+\. /);
    });

    it("marks a line the approved record body already carries, and names why it cannot be flipped", async () => {
        const dir: string = makeTmpDir("cli-razor-frozen-");
        fs.writeFileSync(path.join(dir, "record.md"), record);
        fs.writeFileSync(path.join(dir, "approved.md"), "## Constraints & Invariants\n\n1. Every model-added invariant appears on the list\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-offer", "--draft", "record.md", "--record", "--approved-body", "approved.md"], io)).toBe(0);
        const out: string = io.out.join("\n");
        expect(out).toMatch(/\[x\] +2\. Every model-added invariant appears on the list.*approved/);
        expect(out).toMatch(/\[x\] +1\. rejected: have the architect return its own list[^\n]*$/m);
        expect(out.split("\n").find((line: string) => line.includes("have the architect"))).not.toContain("frozen");
    });

    it("stops rather than guessing when the approved body it was pointed at cannot be read", async () => {
        const dir: string = makeTmpDir("cli-razor-frozen-missing-");
        fs.writeFileSync(path.join(dir, "record.md"), record);
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["razor-offer", "--draft", "record.md", "--record", "--approved-body", "gone.md"], io)).toBe(1);
        expect(io.out.join("\n")).toBe("");
    });
});

describe("the record checkpoint over a new-format draft (epic #787, story #789)", () => {
    const labelled: string = fs.readFileSync(path.join(path.resolve(import.meta.dirname, "..", "..", ".."), "libs", "scope-razor", "src", "__fixtures__", "record-new.labelled.md"), "utf8");

    const inDir = (files: Record<string, string>): CapturedIo => {
        const dir: string = makeTmpDir("cli-razor-new-record-");
        for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
        return makeIo(dir);
    };

    it("prints the model-added guarantees under a Guarantees group, with the alternatives and risks", async () => {
        const io: CapturedIo = inDir({ "record.md": labelled });
        expect(await runNexusCli(["razor-offer", "--draft", "record.md", "--record"], io)).toBe(0);
        const out: string = io.out.join("\n");
        expect(out).toMatch(/Guarantees — model-added/);
        expect(out).not.toMatch(/Invariants — model-added/);
        expect(out).toMatch(/\[x\] +4\. G1\./);
        expect(out).toMatch(/\[x\] +8\. R3 ADDRESS/);
        expect(out).toContain("Existing behaviour to preserve");
    });

    it("derives a filing body with no field written as `none` in it", async () => {
        const io: CapturedIo = inDir({ "record.md": labelled });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--derive", "record-body.md"], io)).toBe(0);
        const filed: string = fs.readFileSync(path.join(io.cwd, "record-body.md"), "utf8");
        expect(filed).not.toMatch(/^- \*\*[^*]+:\*\* *none\.?$/im);
        expect(filed).toContain("- **Delivered by:** #224");
    });

    it("stops before deriving when a surviving line cites a cut guarantee, naming the line and writing nothing", async () => {
        const cut: string = labelled.replace(/^- G3\..*\n/m, "");
        const io: CapturedIo = inDir({ "record.md": cut });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--derive", "record-body.md", "--cut", "G3"], io)).toBe(1);
        expect(fs.existsSync(path.join(io.cwd, "record-body.md"))).toBe(false);
        const err: string = io.err.join("\n");
        const citing: number = cut.split("\n").findIndex((line: string) => line === "- **Guarantees:** G1, G3") + 1;
        expect(err).toContain(`record.md:${citing}`);
        expect(err).toContain("G3");
    });

    it("derives as usual when no surviving line cites the cut items, the gap in the numbering kept", async () => {
        const cut: string = labelled.replace(/^- G4\..*\n/m, "").replace(/^- R3 .*\n/m, "");
        const io: CapturedIo = inDir({ "record.md": cut });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--derive", "record-body.md", "--cut", "G4,R3"], io)).toBe(0);
        const filed: string = fs.readFileSync(path.join(io.cwd, "record-body.md"), "utf8");
        expect(filed).toContain("- G5. The Value List function");
        expect(filed).not.toContain("G4.");
    });

    it("matches a cut ID as a whole token, so cutting G1 is not stopped by a line citing G11", async () => {
        const body: string = "## Guarantees\n\n- G11. A thing. (D1) `[inferred]`\n";
        const io: CapturedIo = inDir({ "record.md": body });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--derive", "record-body.md", "--cut", "G1"], io)).toBe(0);
    });

    it("refuses a cut list that names something other than a guarantee or a risk, or comes without --derive", async () => {
        const io: CapturedIo = inDir({ "record.md": labelled });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--derive", "record-body.md", "--cut", "D2"], io)).toBe(2);
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--assert-clean", "--cut", "G3"], io)).toBe(2);
        expect(fs.existsSync(path.join(io.cwd, "record-body.md"))).toBe(false);
    });

    it("fails the clean-body assertion on a `none` field that survived into a body derived some other way", async () => {
        const io: CapturedIo = inDir({ "record-body.md": "#### D1 — A thing\n\n- **Decision:** a thing.\n- **Trade-off:** none\n" });
        expect(await runNexusCli(["razor-check", "--draft", "record-body.md", "--assert-clean"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("record-body.md:4");
    });
});

describe("nexus record-sections: the read-only section reader the later stages call (epic #787, story #790)", () => {
    const REPO: string = path.resolve(import.meta.dirname, "..", "..", "..");
    const TRIAL: string = path.join(REPO, "docs", "features", "artifact-prose-style", "decision-record-trial");
    const FIXTURES: string = path.join(REPO, "libs", "scope-razor", "src", "__fixtures__");

    const run = async (body: string): Promise<{ code: number; io: CapturedIo; json: () => Record<string, unknown> }> => {
        const dir: string = makeTmpDir("cli-record-sections-");
        fs.writeFileSync(path.join(dir, "record-body.md"), body);
        const io: CapturedIo = makeIo(dir);
        const code: number = await runNexusCli(["record-sections", "--body", "record-body.md"], io);
        return { code, io, json: () => JSON.parse(io.out.join("\n")) as Record<string, unknown> };
    };

    it("prints a new-format record's decisions, guarantees, risks and concept-store changes as JSON", async () => {
        const { code, json } = await run(fs.readFileSync(path.join(TRIAL, "record-786.md"), "utf8"));
        expect(code).toBe(0);
        const read = json() as { format: string; decisions: Array<{ id: string; why: string }>; guarantees: Array<{ id: string; group: string }>; invariants: unknown[]; risks: unknown[]; conceptChanges: Array<{ page: string }> };
        expect(read.format).toBe("new");
        expect(read.decisions).toHaveLength(11);
        expect(read.decisions[0].why).toMatch(/^The objective must be settled/);
        expect(read.guarantees.filter((g) => g.group === "Existing behaviour to preserve").map((g) => g.id)).toEqual(["G9", "G10"]);
        expect(read.invariants).toEqual([]);
        expect(read.risks).toHaveLength(2);
        expect(read.conceptChanges.map((c) => c.page)).toEqual(["Epic stub", "Issue kind"]);
    });

    it("reads the other worked example too", async () => {
        const { code, json } = await run(fs.readFileSync(path.join(TRIAL, "record-245.md"), "utf8"));
        expect(code).toBe(0);
        expect((json() as { decisions: unknown[] }).decisions).toHaveLength(13);
    });

    it("prints an old-format filed record's Key Decisions, invariants and risks, and no guarantees", async () => {
        const { code, json } = await run(fs.readFileSync(path.join(FIXTURES, "record-old.filed.md"), "utf8"));
        expect(code).toBe(0);
        const read = json() as { format: string; decisions: unknown[]; guarantees: unknown[]; invariants: unknown[]; risks: unknown[] };
        expect(read.format).toBe("old");
        expect(read.decisions).toHaveLength(8);
        expect(read.invariants).toHaveLength(16);
        expect(read.risks).toHaveLength(3);
        expect(read.guarantees).toEqual([]);
    });

    it("prints a labelled draft without its labels", async () => {
        const { code, io } = await run(fs.readFileSync(path.join(FIXTURES, "record-new.labelled.md"), "utf8"));
        expect(code).toBe(0);
        expect(io.out.join("\n")).not.toContain("[inferred]");
    });

    it("reports a body in neither format and exits 0, so the stage reads that body whole", async () => {
        const { code, json } = await run("# Decision Record: X\n\n## Summary\n\nA thing.\n");
        expect(code).toBe(0);
        expect(json()).toMatchObject({ format: "neither", decisions: [], guarantees: [], invariants: [] });
    });

    it("writes nothing, leaving the body it read unchanged", async () => {
        const body: string = fs.readFileSync(path.join(TRIAL, "record-245.md"), "utf8");
        const { io } = await run(body);
        expect(fs.readdirSync(io.cwd)).toEqual(["record-body.md"]);
        expect(fs.readFileSync(path.join(io.cwd, "record-body.md"), "utf8")).toBe(body);
    });

    it("exits 1 on a body it cannot read, naming the path", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-record-sections-"));
        expect(await runNexusCli(["record-sections", "--body", "missing.md"], io)).toBe(1);
        expect(io.err.join("\n")).toContain("missing.md");
    });

    it("exits 2 with usage when no body is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-record-sections-"));
        expect(await runNexusCli(["record-sections"], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/usage: nexus record-sections --body/);
    });

    it("is listed in --help", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus record-sections --body <path>");
    });
});

describe("nexus record-amendments (registration only; the gh path is covered by record-amendments.spec.ts) (epic #787, story #791)", () => {
    it("exits 2 with usage when no draft is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-record-amendments-"));
        expect(await runNexusCli(["record-amendments"], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/usage: nexus record-amendments --draft <path>/);
    });

    it("prints an empty list, reading nothing, for a draft that promises no change", async () => {
        const dir: string = makeTmpDir("cli-record-amendments-");
        fs.writeFileSync(path.join(dir, "draft.md"), "# Decision Record: X\n\n## Guarantees\n\n- G1. A thing. (D1)\n");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["record-amendments", "--draft", "draft.md"], io)).toBe(0);
        expect(JSON.parse(io.out.join("\n"))).toMatchObject({ command: "record-amendments", amendments: [] });
    });

    it("is listed in --help", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-cwd-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        expect(io.out.join("\n")).toContain("nexus record-amendments --draft <path>");
    });
});

describe("the record checkpoint blocks a draft in neither format (epic #787, story #790, G20)", () => {
    const inDir = (files: Record<string, string>): CapturedIo => {
        const dir: string = makeTmpDir("cli-razor-record-format-");
        for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
        return makeIo(dir);
    };
    const neither: string = "# Decision Record: X\n\n## Summary\n\nA thing.\n\n## Key Decisions\n\n### A thing\n\n- **Decision:** a thing.\n";

    it("exits 1 on a record draft that reads as neither format, naming the missing sections", async () => {
        const io: CapturedIo = inDir({ "record.md": neither, "source.md": "src" });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/record-format/);
    });

    it("passes the same draft when it is not declared a record, as before", async () => {
        const io: CapturedIo = inDir({ "record.md": neither, "source.md": "src" });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md"], io)).toBe(0);
    });

    it("passes a new-format record draft", async () => {
        const labelled: string = fs.readFileSync(path.join(path.resolve(import.meta.dirname, "..", "..", ".."), "libs", "scope-razor", "src", "__fixtures__", "record-new.labelled.md"), "utf8");
        const io: CapturedIo = inDir({ "record.md": labelled, "source.md": "never the author's raw text keeps working unchanged alongside Query case-insensitive matching must use an index" });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record"], io)).toBe(0);
    });
});

describe("the record checkpoint blocks a draft whose cross-references do not hold (epic #787, story #792)", () => {
    const inDir = (files: Record<string, string>): CapturedIo => {
        const dir: string = makeTmpDir("cli-razor-record-xref-");
        for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
        return makeIo(dir);
    };
    const draft = (deliveredBy: string, resolve: string): string =>
        [
            "# Decision Record: X",
            "",
            "## Approval brief",
            "",
            "**Resolve before approval**",
            "",
            resolve,
            "",
            "## Guarantees",
            "",
            "- G1. A thing holds. (D7) `[inferred]`",
            "",
            "## Design rationale and mechanism",
            "",
            "### Decisions and reasons",
            "",
            "#### D7 — A choice",
            "",
            "- **Decision:** a thing.",
            "- **Trade-off:** none",
            `- **Delivered by:** ${deliveredBy}`,
            "",
        ].join("\n");
    const epic: string = "# Epic: X\n\n## User Stories\n\n### Story #1: One\n\n### Story #2: Two\n";

    it("exits 1 and names the decision that no story delivers in a multi-story epic", async () => {
        const io: CapturedIo = inDir({ "record.md": draft("none", "- R1 BLOCKER: a thing."), "source.md": "src", "epic.md": epic });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record", "--epic", "epic.md"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/cross-reference\] D7\b/);
    });

    it("exits 0 once the brief lists the decision under Resolve before approval", async () => {
        const io: CapturedIo = inDir({ "record.md": draft("none", "- D7 has no delivering story."), "source.md": "src", "epic.md": epic });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record", "--epic", "epic.md"], io)).toBe(0);
    });

    it("counts the stories in the source text when no epic is named", async () => {
        const io: CapturedIo = inDir({ "record.md": draft("none", "- R1 BLOCKER: a thing."), "source.md": "src" });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record"], io)).toBe(0);
    });

    it("exits 1 when the named epic cannot be read", async () => {
        const io: CapturedIo = inDir({ "record.md": draft("#1", "- R1 BLOCKER: a thing."), "source.md": "src" });
        expect(await runNexusCli(["razor-check", "--draft", "record.md", "--source", "source.md", "--record", "--epic", "gone.md"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/cannot read gone\.md/);
    });
});

describe("nexus trunk", () => {
    function repoWithRemotes(remotes: Array<[string, string]>): string {
        const dir: string = makeTmpDir("cli-trunk-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
        for (const [name, url] of remotes) execFileSync("git", ["remote", "add", name, url], { cwd: dir });
        return dir;
    }

    it("names the upstream trunk in a fork checkout, where origin is the lead's own copy", async () => {
        const io: CapturedIo = makeIo(
            repoWithRemotes([
                ["origin", "https://github.com/lead/docs.git"],
                ["upstream", "https://github.com/acme/docs.git"],
            ]),
        );

        expect(await runNexusCli(["trunk"], io)).toBe(0);
        expect(io.out).toEqual(["upstream/main"]);
    });

    it("names the remote alone, for a git fetch", async () => {
        const io: CapturedIo = makeIo(
            repoWithRemotes([
                ["origin", "https://github.com/lead/docs.git"],
                ["upstream", "https://github.com/acme/docs.git"],
            ]),
        );

        expect(await runNexusCli(["trunk", "--form", "remote"], io)).toBe(0);
        expect(io.out).toEqual(["upstream"]);
    });

    it("falls back to origin when the checkout declares no upstream", async () => {
        const io: CapturedIo = makeIo(repoWithRemotes([["origin", "https://github.com/acme/docs.git"]]));

        expect(await runNexusCli(["trunk"], io)).toBe(0);
        expect(io.out).toEqual(["origin/main"]);
    });

    it("rejects an unknown form, naming it", async () => {
        const io: CapturedIo = makeIo(repoWithRemotes([["origin", "https://github.com/acme/docs.git"]]));

        expect(await runNexusCli(["trunk", "--form", "branch"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("branch");
    });

    it("is a registered verb", () => {
        expect(VERB_NAMES).toContain("trunk");
        expect(DISPATCH_NAMES).toContain("trunk");
    });
});

describe("nexus epic-verdicts — every state names the records it refused to trust (epic #751, #769)", () => {
    const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
    const read = (name: string): string => fs.readFileSync(path.join(REPO_ROOT, "components", "commands", name), "utf8");

    const refused = { commentId: "IC_1", key: "geo-nexus/giccp#665", author: "drive-by", authorAssociation: "NONE" };

    it("carries untrusted in every state the verb prints, not only the ones that were remembered", () => {
        for (const state of ["none", "aggregate"] as const) {
            expect(epicVerdictsPayload(751, state, [])).toHaveProperty("untrusted", []);
        }
    });

    it("keeps untrusted when a state supplies fields of its own", () => {
        const payload = epicVerdictsPayload(751, "aggregate", [refused], { receipt: { epic: "#751" } });
        expect(payload["untrusted"]).toEqual([refused]);
        expect(payload["receipt"]).toEqual({ epic: "#751" });
        expect(payload["state"]).toBe("aggregate");
        expect(payload["epic"]).toBe(751);
    });

    it("never lets a state's own field shadow untrusted", () => {
        const payload = epicVerdictsPayload(751, "aggregate", [refused], { untrusted: [] });
        expect(payload["untrusted"]).toEqual([refused]);
    });

    // Since story #869 the close stage is `nexus close`, which acts on these states in code: it names
    // each untrusted shipped record it did not read, and stops on an issues repository it cannot
    // resolve without calling it a missing analysis. Both are pinned in
    // libs/epic-verdicts/src/close-command.spec.ts.
    it("analyze no longer runs the derivation (epic #829, D11)", () => {
        expect(read("nxs.analyze.md")).not.toContain("nexus epic-verdicts derive");
    });
});

/**
 * Story #775 AC2 — a lead invoking a retired check *by name* is told it no longer exists. The
 * names are `nexus epic-verdicts merge-gate` and `nexus epic-verdicts currency`, so the refusal
 * belongs to the epic-verdicts dispatcher: reaching a live derivation because `--epic` happened to
 * be supplied is the "silently succeeding [which] would read as a live requirement met" outcome
 * decision record #777 refutes.
 */
describe("nexus epic-verdicts — the retired checks report their own removal (story #775)", () => {
    for (const subverb of ["merge-gate", "currency"] as const) {
        it(`refuses \`epic-verdicts ${subverb}\` with no --epic, naming what replaced it`, async () => {
            const io: CapturedIo = makeIo(makeTmpDir("cli-retired-"));
            expect(await runNexusCli(["epic-verdicts", subverb], io)).toBe(1);
            expect(io.out).toEqual([]);
            expect(io.err.join("\n")).toContain(`nexus epic-verdicts ${subverb}`);
            expect(io.err.join("\n")).toContain("no longer exists");
        });

        it(`refuses \`epic-verdicts ${subverb} --epic <N>\` rather than running a live derivation`, async () => {
            const io: CapturedIo = makeIo(makeTmpDir("cli-retired-"));
            expect(await runNexusCli(["epic-verdicts", subverb, "--epic", "769"], io)).toBe(1);
            expect(io.out).toEqual([]);
            expect(io.err.join("\n")).toContain("no longer exists");
        });
    }

    it("names the replacement for merge-gate and the reason currency is gone", async () => {
        const mergeGate: CapturedIo = makeIo(makeTmpDir("cli-retired-"));
        await runNexusCli(["epic-verdicts", "merge-gate", "--epic", "769"], mergeGate);
        expect(mergeGate.err.join("\n")).toContain("close-gate");

        const currency: CapturedIo = makeIo(makeTmpDir("cli-retired-"));
        await runNexusCli(["epic-verdicts", "currency", "--epic", "769"], currency);
        expect(currency.err.join("\n")).toContain("code-staleness");
    });

    it("leaves epic-resolve alone — a retired epic-verdicts name is not an epic-resolve concern", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-retired-"));
        expect(await runNexusCli(["epic-resolve", "merge-gate"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage:");
        expect(io.err.join("\n")).not.toContain("no longer exists");
    });
});

describe("nexus epic-verdicts ranges (epic #828, story #841)", () => {
    it("exits 2 with a usage diagnostic naming the subverb when no epic is named", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-ranges-"));
        expect(await runNexusCli(["epic-verdicts", "ranges"], io)).toBe(2);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("ranges");
    });
});

/**
 * Story #843 (decision record #849, D8, G16, G19) — analyze no longer writes a shipped record,
 * close no longer requires one, and analyze reports no coverage of its own. Each retired verb
 * still answers, naming what replaced it, so a lead or a script calling it learns why.
 */
describe("nexus epic-verdicts — the ledger write, the coverage report and the ledger gate are retired (epic #828, story #843)", () => {
    const retired = async (argv: string[]): Promise<{ code: number; io: CapturedIo }> => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-retired-843-"));
        return { code: await runNexusCli(["epic-verdicts", ...argv], io), io };
    };

    it("writes no shipped record: `record` reports its removal and touches nothing", async () => {
        const { code, io } = await retired(["record", "--epic", "828", "--pr", "12", "--stories", "843", "--findings", "c:0,h:0"]);
        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("no longer exists");
        expect(io.err.join("\n")).toContain("nexus close --epic");
    });

    it("reports no coverage, and names close as the place that reports each story's state", async () => {
        const { code, io } = await retired(["coverage", "--epic", "828"]);
        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        const err = io.err.join("\n");
        expect(err).toContain("no longer exists");
        expect(err).toContain("nexus close --epic");
        expect(err).toContain("nexus epic-verdicts ranges --epic");
    });

    it("no longer runs the ledger gate that blocked a story with no record, and names close's own gate", async () => {
        const { code, io } = await retired(["close-gate", "--epic", "828"]);
        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        expect(io.err.join("\n")).toContain("no longer exists");
        expect(io.err.join("\n")).toContain("nexus epic-verdicts ranges --epic");
    });

    it("no longer lists the retired verbs as live in its usage", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-retired-843-"));
        expect(await runNexusCli(["epic-verdicts", "derive"], io)).toBe(2);
        const usage = io.err.join("\n");
        expect(usage).not.toContain("coverage");
        expect(usage).not.toContain("close-gate");
    });
});

/**
 * Story #859 (decision record #871, D9–D11) — whether a pull request completes its epic, and where
 * analyze addressed by epic number goes. The rules are covered by epic-completion.spec.ts; these
 * cases pin the verbs' registration and the retired combined change set.
 */
describe("nexus epic-verdicts completion, pr-target and the retired combined change set (epic #829, story #859)", () => {
    const run = async (argv: string[]): Promise<{ code: number; io: CapturedIo }> => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-completion-859-"));
        return { code: await runNexusCli(["epic-verdicts", ...argv], io), io };
    };

    it("refuses completion without the pull request, its repository, its stories and its worktree", async () => {
        for (const argv of [
            ["completion", "--epic", "829"],
            ["completion", "--epic", "829", "--pr", "12", "--repo", "acme/web", "--stories", "859"],
            ["completion", "--epic", "829", "--pr", "12", "--stories", "859", "--worktree", "/wt"],
            ["completion", "--epic", "829", "--pr", "12", "--repo", "acme/web", "--worktree", "/wt"],
        ]) {
            const { code, io } = await run(argv);
            expect(code).toBe(2);
            expect(io.out).toEqual([]);
            expect(io.err.join("\n")).toContain("completion");
        }
    });

    it("refuses pr-target without an epic", async () => {
        const { code, io } = await run(["pr-target"]);
        expect(code).toBe(2);
        expect(io.err.join("\n")).toContain("pr-target");
    });

    it("no longer combines an epic's pull requests: `combined` reports its removal and names the completing pull request", async () => {
        const { code, io } = await run(["combined", "--epic", "829"]);
        expect(code).toBe(1);
        expect(io.out).toEqual([]);
        const err = io.err.join("\n");
        expect(err).toContain("no longer exists");
        expect(err).toContain("/nxs.analyze --pr <N>");
        expect(err).toContain("nexus epic-verdicts pr-target --epic <N>");
    });
});

/**
 * #906 — analyze's previews read the epic where close reads it: in the configured epic-repo, on the
 * host its written form states, whichever form it is written in. A gh stand-in logs each call and
 * answers nothing but the checkout's own repository, so every run stops at the epic read; the read
 * is what is pinned.
 */
describe("nexus epic-verdicts completion, pr-target and derive read the issues repository as close does (#906)", () => {
    function checkout(epicRepo: string): { root: string; log: string } {
        const root: string = makeTmpDir("cli-preview-repos-906-");
        execFileSync("git", ["init", "-q"], { cwd: root });
        execFileSync("git", ["remote", "add", "origin", "https://github.com/acme/widget.git"], { cwd: root });
        fs.mkdirSync(path.join(root, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(root, ".nexus", "config", "settings.yml"), `github:\n  epic-repo: ${epicRepo}\n`);
        const bin = path.join(root, ".bin");
        fs.mkdirSync(bin);
        const log = path.join(root, "gh.log");
        fs.writeFileSync(
            path.join(bin, "gh"),
            [
                "#!/usr/bin/env node",
                "const args = process.argv.slice(2);",
                `require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + "\\n");`,
                // The checkout's own repository resolves; nothing else answers.
                'if (args[0] === "repo" && args[1] === "view") { console.log("acme/widget"); process.exit(0); }',
                'process.stderr.write("stand-in: no answer\\n");',
                "process.exit(1);",
                "",
            ].join("\n"),
            { mode: 0o755 },
        );
        return { root, log };
    }

    async function epicRead(epicRepo: string, argv: string[]): Promise<string[] | undefined> {
        const { root, log } = checkout(epicRepo);
        const prevPath = process.env.PATH;
        process.env.PATH = [path.join(root, ".bin"), prevPath].join(path.delimiter);
        try {
            expect(await runNexusCli(["epic-verdicts", ...argv, "--root", root], makeIo(root))).toBe(1);
        } finally {
            process.env.PATH = prevPath;
        }
        const calls: string[][] = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]) : [];
        return calls.find((c) => c[0] === "issue" && c[1] === "view" && c[2] === "5");
    }

    const subverbs: [string, string[]][] = [
        ["pr-target", ["pr-target", "--epic", "5"]],
        ["completion", ["completion", "--epic", "5", "--pr", "12", "--repo", "acme/widget", "--stories", "6", "--worktree", "/wt"]],
        ["derive", ["derive", "--epic", "5"]],
    ];

    for (const [name, argv] of subverbs) {
        it(`${name} reads the epic in a plain epic-repo, not the checkout's repository`, async () => {
            const read = await epicRead("acme/hub", argv);
            expect(read).toBeDefined();
            expect(read?.[read.indexOf("--repo") + 1]).toBe("acme/hub");
        });

        for (const form of ["https://ghe.corp/acme/hub", "git@ghe.corp:acme/hub.git"]) {
            it(`${name} reads the epic on the host a ${form.startsWith("git@") ? "SSH" : "URL"}-form epic-repo states`, async () => {
                const read = await epicRead(form, argv);
                expect(read).toBeDefined();
                expect(read?.[read.indexOf("--repo") + 1]).toBe("ghe.corp/acme/hub");
            });
        }
    }
});

describe("nexus story-fingerprints is gone (epic #828, story #857)", () => {
    it("is no longer a registered verb: analyze records no story text", () => {
        expect(VERB_NAMES).not.toContain("story-fingerprints");
    });
});

describe("nexus verdict-judgments (#877)", () => {
    const judgment = { schema: 1, items: [], results: [{ kind: "criterion", about: "#877 AC5", verdict: "met", files: ["libs/a.ts"] }] };

    it("prints a published verdict's encoded judgments as readable JSON", async () => {
        const dir = makeTmpDir("cli-judgments-");
        const body = path.join(dir, "verdict.md");
        fs.writeFileSync(body, `Summary\n\n${renderJudgmentsBlock({ items: [], results: judgment.results as never })}`);
        const io = makeIo(dir);
        expect(await runNexusCli(["verdict-judgments", "--body", body], io)).toBe(0);
        const printed = JSON.parse(io.out.join("\n"));
        expect(printed.results).toEqual(judgment.results);
        expect(io.out.join("\n")).toContain("\n  ");
    });

    it("prints the judgments of a verdict published in the earlier, visible form", async () => {
        const dir = makeTmpDir("cli-judgments-");
        const body = path.join(dir, "verdict.md");
        fs.writeFileSync(body, `${JUDGMENTS_MARKER}\n\`\`\`json\n${JSON.stringify(judgment)}\n\`\`\`\n`);
        const io = makeIo(dir);
        expect(await runNexusCli(["verdict-judgments", "--body", body], io)).toBe(0);
        expect(JSON.parse(io.out.join("\n")).results).toEqual(judgment.results);
    });

    it("exits 1 naming the cause when the body carries no judgments or unreadable ones", async () => {
        const dir = makeTmpDir("cli-judgments-");
        const body = path.join(dir, "verdict.md");
        fs.writeFileSync(body, "no block here\n");
        expect(await runNexusCli(["verdict-judgments", "--body", body], makeIo(dir))).toBe(1);
        fs.writeFileSync(body, `${JUDGMENTS_MARKER}\n<!-- nexus:judgments-deflate AAAA -->\n`);
        const io = makeIo(dir);
        expect(await runNexusCli(["verdict-judgments", "--body", body], io)).toBe(1);
        expect(io.err.join("\n")).toContain("judgments-malformed");
    });

    it("exits 2 with usage when no source is given", async () => {
        expect(await runNexusCli(["verdict-judgments"], makeIo(makeTmpDir("cli-judgments-")))).toBe(2);
    });
});

// Epic #1068, stories #1069, #1070, #1071: one command per planning stage. The session itself is
// specified in stage-command.spec.ts; here, the verbs' own surface on the executable.
describe("nexus epic, nexus decision-record and nexus analyze (epic #1068)", () => {
    it("registers the three verbs, and --help lists each with the slash command it starts", async () => {
        expect(VERB_NAMES).toEqual(expect.arrayContaining(["epic", "decision-record", "analyze"]));
        expect(DISPATCH_NAMES).toEqual(expect.arrayContaining(["epic", "decision-record", "analyze"]));
        const io: CapturedIo = makeIo(makeTmpDir("cli-stages-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        const help: string = io.out.join("\n");
        expect(help).toContain("nexus epic <description>");
        expect(help).toContain("nexus decision-record <N>");
        expect(help).toContain("nexus analyze [--pr <N>]");
        expect(help).toContain("/nxs.epic");
        expect(help).toContain("/nxs.decision-record");
        expect(help).toContain("/nxs.analyze");
    });

    it("refuses nexus epic with no argument, naming its usage and starting no session", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-stage-epic-"));
        expect(await runNexusCli(["epic"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage: nexus epic");
    });

    it("refuses nexus decision-record without an epic number, naming its usage", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-stage-record-"));
        expect(await runNexusCli(["decision-record"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("usage: nexus decision-record");
    });

    it("refuses a planning model that could be read as an option, naming its layer", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-stage-model-"));
        expect(await runNexusCli(["epic", "x", "--planning-model", "--dangerously-skip-permissions"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--planning-model");
    });

    it("runs each verb on plain node with no installed packages, refusing rather than starting a session", async () => {
        const toolsDir: string = makeTmpDir("cli-tools-stages-");
        const { code } = await buildBundle(path.join(__dirname, "nexus-cli.ts"));
        const bundlePath: string = path.join(toolsDir, "nexus.mjs");
        fs.writeFileSync(bundlePath, code);
        const repo: string = makeTmpDir("cli-bare-repo-stages-");

        let stderr = "";
        try {
            execFileSync(process.execPath, [bundlePath, "decision-record"], { cwd: repo, encoding: "utf8" });
            throw new Error("expected the verb to exit non-zero");
        } catch (e) {
            stderr = (e as { stderr?: string }).stderr ?? "";
        }

        expect(stderr).toContain("usage: nexus decision-record");
    });
});

// Epic #830, story #864 (decision record #872, D1, D3): close as a plain command. The gates and the
// worktree step are specified in close-command.spec.ts; here, the verb's own surface.
describe("nexus close (story #864)", () => {
    it("is a verb whose help says it closes an epic, not a worktree (D1 trade-off)", async () => {
        expect(VERB_NAMES).toContain("close");
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        const help = io.out.join("\n");
        expect(help).toContain("nexus close --epic <N>");
        expect(help).toContain("nexus close --pr <ref>");
        expect(help).toMatch(/Closes an EPIC/);
        expect(help).toContain("--handoff");
    });

    it("prints the usage when it is given no epic, without claiming a pull request is unmerged (#906)", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close"], io)).toBe(2);
        const err = io.err.join("\n");
        expect(err).toContain("nexus close --epic <N>");
        expect(err).not.toMatch(/runs only against a merged pull request/);
    });

    it("refuses an unknown option rather than ignoring it", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", "--pr", "5", "--yes"], io)).toBe(2);
        expect(io.err.join("\n")).toContain("--yes");
    });

    it("stops a member checkout before reading anything, naming the checkout and the hub, and exits 1 (G44)", async () => {
        const repo: string = makeTmpDir("cli-close-member-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "hub.yml"), "hub: acme/hub\n");
        const io: CapturedIo = makeIo(repo);
        expect(await runNexusCli(["close", "--pr", "5"], io)).toBe(1);
        const err = io.err.join("\n");
        expect(err).toMatch(/reason: .*member/);
        expect(err).toContain(fs.realpathSync(repo));
        expect(err).toMatch(/remedy: .*hub/);
        expect(io.out).toEqual([]);
    });

    it("stops outside a git checkout and exits 1", async () => {
        const dir: string = makeTmpDir("cli-close-nogit-");
        const io: CapturedIo = makeIo(dir);
        expect(await runNexusCli(["close", "--pr", "5"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/remedy:/);
    });
});

// Issue #906: close takes the epic. The command's behaviour is in close-command.spec.ts; here, the
// argument forms the verb accepts and the refusal each malformed one gets.
describe("nexus close — the argument forms (#906)", () => {
    function memberCheckout(): string {
        const repo: string = makeTmpDir("cli-close-forms-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "hub.yml"), "hub: acme/hub\n");
        return repo;
    }

    // A member checkout stops at the role gate, the first step after parsing: reaching it proves
    // the arguments were accepted, and its remedy shows how close names the run.
    it.each([
        [["--epic", "159"], "nexus close --epic 159"],
        [["159"], "nexus close --epic 159"],
        [["--pr", "5"], "nexus close --pr 5"],
        [["--pr", "geo-nexus/giccp#704"], "nexus close --pr 'geo-nexus/giccp#704'"],
        [["--pr", "https://github.com/geo-nexus/giccp/pull/704"], "nexus close --pr https://github.com/geo-nexus/giccp/pull/704"],
        [["--epic", "159", "epic.md", "--handoff", "note.txt"], "nexus close --epic 159"],
        [["159", "epic.md"], "nexus close --epic 159"],
        [["#159"], "nexus close --epic 159"],
        [["--epic", "#159"], "nexus close --epic 159"],
        [["--epic", "geo-nexus/docs#159"], "nexus close --epic 'geo-nexus/docs#159'"],
        [["github.com/geo-nexus/docs#159"], "nexus close --epic 'github.com/geo-nexus/docs#159'"],
        [["--epic", "https://github.com/geo-nexus/docs/issues/159", "geo-nexus/docs#159"], "nexus close --epic 'github.com/geo-nexus/docs#159'"],
        [["--epic", "https://github.com/geo-nexus/docs/issues/159"], "nexus close --epic 'github.com/geo-nexus/docs#159'"],
        [["geo-nexus/docs#159"], "nexus close --epic 'geo-nexus/docs#159'"],
        [["159", "--epic", "geo-nexus/docs#159"], "nexus close --epic 'geo-nexus/docs#159'"],
        [["--pr", "#5"], "nexus close --pr 5"],
        [["159", "--epic", "159"], "nexus close --epic 159"],
        [["--pr", "5", "--pr", "5"], "nexus close --pr 5"],
        [["--pr", "acme/app#5", "--pr", "https://github.com/acme/app/pull/5"], "nexus close --pr 'acme/app#5'"],
        [["--pr", "https://ghe.corp/acme/app/pull/7"], "nexus close --pr https://ghe.corp/acme/app/pull/7"],
        // A path with `#` whose first segment is no host stays a path.
        [["--pr", "5", "notes/epics/e#3"], "nexus close --pr 5"],
        [["--pr", "12", "./queue/epic#7"], "nexus close --pr 12"],
        [["https://github.com/geo-nexus/docs/issues/159"], "nexus close --epic 'github.com/geo-nexus/docs#159'"],
        // The form close prints an epic on a dotless intranet host in, read back.
        [["--epic", "https://ghe/acme/app/issues/7"], "nexus close --epic https://ghe/acme/app/issues/7"],
    ])("accepts %j", async (args, named) => {
        const io: CapturedIo = makeIo(memberCheckout());
        expect(await runNexusCli(["close", ...args], io)).toBe(1);
        const err = io.err.join("\n");
        expect(err).toMatch(/reason: .*member/);
        expect(err).toContain(named);
    });

    it.each([
        [["--pr", "geo-nexus/giccp"], ["--pr", "number, owner/repo#N or a pull-request URL", "geo-nexus/giccp"]],
        [["--pr"], ["--pr", "number, owner/repo#N or a pull-request URL", "nothing"]],
        [["--epic", "abc"], ["--epic", "issue number", "abc"]],
        [["--epic", "0"], ["--epic", "issue number", "0"]],
        [["--epic"], ["--epic", "issue number", "nothing"]],
        [["--recover", "abc"], ["--recover", "issue number", "abc"]],
        [["--handoff", "--epic", "5"], ["--handoff", "path", "--epic"]],
        [["--recover", "10", "--recover", "12"], ["--recover", "one closed epic", "10", "12"]],
        [["--pr", "https://ghe.corp:8443/acme/app/pull/7"], ["--pr", "port", "ghe.corp:8443"]],
        // A positional shaped like owner/repo#N is the epic; the refusal says how to pass it as a path.
        [["--pr", "12", "queue/epic#7"], ["one way", "./queue/epic#7"]],
        [["https://ghe.corp:8443/acme/app/issues/7"], ["port", "ghe.corp:8443"]],
        [["https://github.com/acme/app/pull/12"], ["--pr", "https://github.com/acme/app/pull/12"]],
    ])("refuses the malformed value in %j, naming what it expected and what it got", async (args, named) => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", ...args], io)).toBe(2);
        const err = io.err.join("\n");
        for (const part of named) expect(err).toContain(part);
        expect(err).not.toMatch(/runs only against a merged pull request/);
    });

    it.each([
        [["--epic", "acme/app#159", "--epic", "acme/other#159"]],
        [["--epic", "acme/app#5", "--epic", "https://h1.corp/acme/app/issues/5", "--epic", "https://h2.corp/acme/app/issues/5"]],
        [["--epic", "159", "--pr", "5"]],
        [["159", "--epic", "160"]],
        [["159", "--pr", "5"]],
        [["159", "160"]],
    ])("refuses two ways of naming the epic in %j", async (args) => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", ...args], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/one of/);
    });

    it("refuses two entry paths, naming both", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", "--epic", "159", "a.md", "b.md"], io)).toBe(2);
        const err = io.err.join("\n");
        expect(err).toMatch(/one entry path/);
        expect(err).toContain("a.md");
        expect(err).toContain("b.md");
    });

    it("refuses an entry path given alone, naming the forms that name the epic", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", ".nexus/queue/epic-90/epic.md"], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/entry path does not name the epic/);
    });

    it("takes a bare --pr and the same pull request qualified with the checkout's repository as one", async () => {
        const repo = memberCheckout();
        execFileSync("git", ["remote", "add", "origin", "git@github.com:acme/app.git"], { cwd: repo });
        const io: CapturedIo = makeIo(repo);
        expect(await runNexusCli(["close", "--pr", "5", "--pr", "acme/app#5"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/reason: .*member/);
        const other: CapturedIo = makeIo(repo);
        expect(await runNexusCli(["close", "--pr", "5", "--pr", "acme/other#5"], other)).toBe(2);
    });

    it("names what is missing when it is given arguments but no epic", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", "--handoff", "note.md"], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/close: .*needs the epic/);
    });

    it("refuses a bare 0 as an epic number", async () => {
        const zero: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", "0"], zero)).toBe(2);
        expect(zero.err.join("\n")).toMatch(/epic's issue number; got '0'/);
    });



    it("refuses --handoff with no path, naming the flag", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["close", "--epic", "159", "--handoff"], io)).toBe(2);
        expect(io.err.join("\n")).toMatch(/--handoff takes the path/);
    });
});

// Epic #830, story #867 (decision record #872, D1, D13): recovery is a mode of the same verb,
// addressed at the closed epic. Its behaviour is specified in close-recovery.spec.ts.
describe("nexus close --recover (story #867)", () => {
    it("is named in the verb's help as re-stamping a closed epic", async () => {
        const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
        expect(await runNexusCli(["--help"], io)).toBe(0);
        const help = io.out.join("\n");
        expect(help).toContain("nexus close --recover <epic>");
        expect(help).toMatch(/re-stamps a CLOSED epic/);
    });

    it("refuses to mix recovery with a pull request, a hand-off or an entry path, and a non-number", async () => {
        for (const argv of [
            ["close", "--recover", "830", "--pr", "5"],
            ["close", "--recover", "830", "--handoff", "x"],
            ["close", "--recover", "830", "epic.md"],
            ["close", "--recover", "abc"],
            ["close", "--recover"],
        ]) {
            const io: CapturedIo = makeIo(makeTmpDir("cli-close-"));
            expect(await runNexusCli(argv, io), argv.join(" ")).toBe(2);
            expect(io.err.join("\n")).toContain("nexus close --recover <epic>");
        }
    });

    it("stops a member checkout before reading anything, and exits 1 (G44)", async () => {
        const repo: string = makeTmpDir("cli-close-recover-member-");
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(repo, ".nexus", "config", "hub.yml"), "hub: acme/hub\n");
        const io: CapturedIo = makeIo(repo);
        expect(await runNexusCli(["close", "--recover", "830"], io)).toBe(1);
        expect(io.err.join("\n")).toMatch(/remedy: .*hub/);
        expect(io.err.join("\n")).toContain("nexus close --recover 830");
    });
});

describe("nexus verdict-items quotes the rule a departure breaks and the criterion that asked for it", () => {
    const GH_STANDIN_DIR: string = path.join(__dirname, "..", "corpus", "bin");
    const STORY = "## Acceptance Criteria\n\n- [ ] AC1: one\n- ~~AC2: gone~~ (removed)\n- [ ] AC3: **Given** an excluded project, **then** it is not listed\n";
    const departure = (over: Record<string, unknown> = {}) => ({ departsFrom: "picker page, invariant 1", summary: "hides some", breaksGuarantee: false, files: ["a.ts"], location: { file: "a.ts", line: 3 }, askedBy: "2:AC3", ...over });
    const invariants = { invariants: [{ page: "picker", number: 1, text: "The menu lists every repository.", covered: false, url: "https://github.com/acme/widget/blob/abc/.nexus/concepts/picker.md" }], missing: [], sentence: "" };

    async function verdict(d: Record<string, unknown>, opts: { list?: unknown; record?: string; draft?: unknown; args?: string[]; comments?: unknown[]; dir?: string } = {}): Promise<{ code: number; err: string; body: string; dir: string }> {
        const dir = opts.dir ?? makeTmpDir("cli-verdict-items-quotes-");
        const file = (name: string, text: string): string => {
            fs.writeFileSync(path.join(dir, name), text);
            return path.join(dir, name);
        };
        const fixture = file("gh.json", JSON.stringify({ repoView: { status: 0, stdout: "acme/widget\n" }, prView: { "7": { status: 0, stdout: JSON.stringify({ comments: opts.comments ?? [], reviews: [] }) } }, apiIssue: { "2": { status: 0, stdout: JSON.stringify({ body: STORY }) } } }));
        const facts = { epic: { ref: "#1", title: "E" }, pr: 7, repo: "acme/widget", issuesRepo: "acme/widget", date: "2026-12-24", head: "a".repeat(40), stories: [{ number: 2, ref: "#2", title: "S" }], record: null, epicLevel: { state: "skip", lines: [] }, concepts: { pages: ["picker"], checked: 1, notFound: [] }, nexusVersion: null };
        const args = ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--facts", file("facts.json", JSON.stringify(facts)), "--out", path.join(dir, "out.md"), ...(opts.args ?? ["--draft", file("draft.json", JSON.stringify({ departures: [d] }))])];
        if (opts.list !== null) args.push("--invariants", file("invariants.json", JSON.stringify(opts.list ?? invariants)));
        if (opts.record !== undefined) args.push("--record-body", file("record.md", opts.record), "--record-hash", "d".repeat(64));
        fs.rmSync(path.join(dir, "out.md"), { force: true });
        const prev = { path: process.env.PATH, fixture: process.env.NEXUS_PARITY_GH_FIXTURE };
        process.env.PATH = [GH_STANDIN_DIR, prev.path].join(path.delimiter);
        process.env.NEXUS_PARITY_GH_FIXTURE = fixture;
        try {
            const io: CapturedIo = makeIo(dir);
            const code = await runNexusCli(args, io);
            const out = path.join(dir, "out.md");
            return { code, err: io.err.join("\n"), body: fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "", dir };
        } finally {
            process.env.PATH = prev.path;
            if (prev.fixture === undefined) delete process.env.NEXUS_PARITY_GH_FIXTURE;
            else process.env.NEXUS_PARITY_GH_FIXTURE = prev.fixture;
        }
    }

    it("copies the invariant from the lister's file and the criterion in full from the story", async () => {
        const r = await verdict(departure());
        expect(r.err).toBe("");
        expect(r.body).toContain("**BREAKS** [picker page, invariant 1](https://github.com/acme/widget/blob/abc/.nexus/concepts/picker.md)");
        expect(r.body).toContain('"The menu lists every repository."');
        expect(r.body).toContain('**Asked for by 2:AC3:** "Given an excluded project, then it is not listed"');
    });

    it("copies a guarantee and a decision from the record, without their citations", async () => {
        const record = "## Guarantees\n\n- G1. One writer only. Serves: 2:AC1. (D4)\n\n## Design rationale and mechanism\n\n### Decisions and reasons\n\n#### D4 — Write in one place\n\n- **Decision:** One place.\n- **Why:** Simple.\n";
        const g = await verdict(departure({ departsFrom: "G1", breaksGuarantee: true }), { record });
        expect(g.err).toBe("");
        expect(g.body).toContain('**Guarantee:** "One writer only."');
        const d = await verdict(departure({ departsFrom: "D4" }), { record });
        expect(d.body).toContain('**Decision:** "Write in one place"');
    });

    it.each([
        ["an invariant the list does not hold", departure({ departsFrom: "picker page, invariant 9" }), undefined, /invariant-unknown.*invariant 9/],
        ["an invariant when no list was passed", departure(), null, /invariant-unknown.*--invariants/],
        ["a removed criterion", departure({ askedBy: "2:AC2" }), undefined, /criterion-unknown.*2:AC2/],
        ["a criterion of a story the pull request does not cover", departure({ askedBy: "5:AC1" }), undefined, /criterion-unknown.*5:AC1/],
        ["text that names no criterion", departure({ askedBy: "the epic" }), undefined, /criterion-unknown.*the epic/],
        ["an unreadable list", departure(), { nothing: true }, /invariants-malformed/],
    ])("writes nothing for %s", async (_name, d, list, message) => {
        const r = await verdict(d, { list });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(message);
        expect(r.body).toBe("");
    });

    it("carries both quotes forward on an answer run that reads no code and passes no list", async () => {
        const first = await verdict(departure());
        const comment = { body: first.body, createdAt: "2026-12-24T00:00:00Z", authorAssociation: "OWNER" };
        const scope = path.join(first.dir, "scope.json");
        fs.writeFileSync(scope, JSON.stringify({ mode: "unchanged", reason: null, earlier: { head: "a".repeat(40), at: "2026-12-24T00:00:00Z" }, changedFiles: [], rejudge: { items: [], results: [] }, unlisted: [], lines: [] }));
        const again = await verdict(departure(), { dir: first.dir, list: null, args: ["--scope", scope], comments: [comment] });
        expect(again.err).toBe("");
        expect(again.body).toContain('**Invariant:** "The menu lists every repository."');
        expect(again.body).toContain("**Asked for by 2:AC3:**");
    });
});
