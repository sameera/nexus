/**
 * `nexus test-run` — Nexus runs the declared test command itself at a pull request's head
 * (epic #1087, story #1089, D5, D6, D10).
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { defaultRunner } from "@nexus/workspace/run";
import { afterEach, describe, expect, it } from "vitest";
import { REPORT_ENV, TEST_RUN_MARKER, baseTestCommand, isTestRunResultBody, newestTrustedResult, parseJunitReport, parseTestRunResult, renderTestRunResult, runTestRun, type TestRunDeps, type TestRunResult } from "./test-run.js";

const HEAD = "a".repeat(40);

const JUNIT = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="4" failures="1" errors="0">
    <testsuite name="src/a.spec.ts" tests="4">
        <testcase classname="src/a.spec.ts" name="refuses a dirty tree (1087:G12)" time="0.01"></testcase>
        <testcase classname="src/a.spec.ts" name="posts the result &gt; with its head (1087:G10, 1087:G6)" time="0.01">
            <failure message="expected">AssertionError</failure>
        </testcase>
        <testcase classname="src/a.spec.ts" name="later (1087:G11)" time="0"><skipped/></testcase>
        <testcase classname="src/a.spec.ts" name="an untagged test (G3)" time="0" />
    </testsuite>
</testsuites>`;

interface FakeWorld {
    head?: string;
    prHead?: string;
    clean?: boolean;
    baseSetting?: string;
    baseFails?: string;
    exit?: number | null;
    report?: string | null;
    postFails?: boolean;
    /** The free bytes each successive reading gives; the last one repeats. */
    free?: Array<number | null>;
    removeFails?: boolean;
    throws?: boolean;
}

const PLENTY = 10 * 1024 * 1024 * 1024;

function fake(w: FakeWorld = {}) {
    const ran: Array<{ command: string; env: Record<string, string> }> = [];
    const posted: string[] = [];
    let reportPath = "";
    const removed: string[] = [];
    let reads = 0;
    const deps: TestRunDeps = {
        prState: () => ({ ok: true, value: { head: w.prHead ?? HEAD, base: "main" } }),
        clean: () => w.clean ?? true,
        headSha: () => w.head ?? HEAD,
        baseSetting: (_cwd, base) => (w.baseFails !== undefined ? { ok: false, message: w.baseFails } : { ok: true, value: base === "main" ? (w.baseSetting ?? "pnpm test") : "" }),
        reportLocation: () => "/tmp/nexus-report-1",
        removeLocation: (dir) => {
            removed.push(dir);
            if (w.removeFails === true) throw new Error("EACCES: permission denied");
        },
        freeBytes: () => {
            const next = (w.free ?? [PLENTY]).slice(Math.min(reads, (w.free ?? [PLENTY]).length - 1))[0];
            reads++;
            return next;
        },
        runCommand: (_cwd, command, env) => {
            ran.push({ command, env });
            reportPath = env[REPORT_ENV];
            if (w.throws === true) throw new Error("spawn E2BIG");
            return w.exit === undefined ? 0 : w.exit;
        },
        readReport: (p) => (p === reportPath && w.report !== undefined ? w.report : p === reportPath ? JUNIT : null),
        postComment: (_cwd, _pr, body) => {
            posted.push(body);
            return !w.postFails;
        },
        release: "1.24.0",
    };
    return { deps, ran, posted, removed };
}

function go(w: FakeWorld = {}, command: string | null = null) {
    const f = fake(w);
    const out: string[] = [];
    const err: string[] = [];
    const { code, posted: wasPosted } = runTestRun(f.deps, { cwd: "/r", pr: 5, command }, { stdout: (l) => out.push(l), stderr: (l) => err.push(l) });
    return { ...f, code, wasPosted, out: out.join("\n"), err: err.join("\n") };
}

describe("reading a JUnit-style report (1087:G10)", () => {
    it("gives every test case its outcome and full name", () => {
        const tests = parseJunitReport(JUNIT);
        expect(tests).toEqual([
            { name: "refuses a dirty tree (1087:G12)", file: "src/a.spec.ts", outcome: "passed" },
            { name: "posts the result > with its head (1087:G10, 1087:G6)", file: "src/a.spec.ts", outcome: "failed" },
            { name: "later (1087:G11)", file: "src/a.spec.ts", outcome: "skipped" },
            { name: "an untagged test (G3)", file: "src/a.spec.ts", outcome: "passed" },
        ]);
    });

    it("reads nothing from a file that is not a report", () => {
        expect(parseJunitReport("not xml at all")).toBeNull();
    });
});

describe("the test-run result comment (1087:G10)", () => {
    const result: TestRunResult = {
        head: HEAD,
        command: "pnpm test",
        exitStatus: 1,
        report: true,
        reason: null,
        tests: [{ name: "x (1087:G1)", file: "a.spec.ts", outcome: "failed" }],
        release: "1.24.0",
    };

    it("states the head, the command, the exit status, whether a report was produced and each named test's outcome, and reads back the same", () => {
        const body = renderTestRunResult(result);
        expect(body.split("\n")[0]).toBe(TEST_RUN_MARKER);
        expect(body).toContain(HEAD);
        expect(body).toContain("pnpm test");
        expect(parseTestRunResult(body)).toEqual(result);
    });

    it("lists every named test with its outcome in a collapsed block, failed first, and reads back the same (1087:G10)", () => {
        const tests = [
            { name: "ok (1087:G2)", file: "a.spec.ts", outcome: "passed" as const },
            { name: "skip (1087:G3)", file: "a.spec.ts", outcome: "skipped" as const },
            { name: "bad (1087:G1)", file: "a.spec.ts", outcome: "failed" as const },
        ];
        const body = renderTestRunResult({ ...result, tests });
        expect(body).toContain("<details>");
        const list = body.slice(body.indexOf("<details>"), body.indexOf("</details>"));
        expect(list.indexOf("bad (1087:G1)")).toBeLessThan(list.indexOf("skip (1087:G3)"));
        expect(list.indexOf("skip (1087:G3)")).toBeLessThan(list.indexOf("ok (1087:G2)"));
        expect(isTestRunResultBody(body)).toBe(true);
        expect(parseTestRunResult(body)).toEqual({ ...result, tests });
    });

    it("escapes a test name so it cannot break the comment or forge the marker (1087:G10)", () => {
        const name = `x (1087:G1)\n${TEST_RUN_MARKER}\n</details><!-- nexus:test-run-deflate AAAA -->`;
        const body = renderTestRunResult({ ...result, tests: [{ name, file: "a.spec.ts", outcome: "failed" }] });
        expect(body.split("\n").filter((l) => l.trim() === TEST_RUN_MARKER)).toHaveLength(1);
        expect(body.match(/<\/details>/g)).toHaveLength(1);
        expect(body.match(/<!-- nexus:test-run-deflate/g)).toHaveLength(1);
        expect(parseTestRunResult(body)?.tests[0].name).toBe(name);
    });

    it("escapes @ in a listed test name so it cannot mention a user (1087:G10)", () => {
        const body = renderTestRunResult({ ...result, tests: [{ name: "x (1087:G1) @octocat", file: "a.spec.ts", outcome: "failed" }] });
        expect(body.slice(0, body.indexOf("<!-- nexus:test-run-deflate"))).not.toContain("@octocat");
    });

    it("keeps the comment under the platform's size limit with thousands of long names, and the result complete (1087:G10)", () => {
        const tests = Array.from({ length: 2000 }, (_v, i) => ({ name: `${"long name ".repeat(20)}${i} (1087:G1)`, file: "a.spec.ts", outcome: i < 5 ? ("failed" as const) : ("passed" as const) }));
        const body = renderTestRunResult({ ...result, tests });
        expect(body.length).toBeLessThan(65000);
        expect(body).toMatch(/and \d+ more/);
        expect(body).toContain("failed: long name");
        expect(parseTestRunResult(body)?.tests).toHaveLength(2000);
    });

    it("is read only from a trusted author and only for the exact head (1087:G13)", () => {
        const body = renderTestRunResult(result);
        const other = renderTestRunResult({ ...result, head: "b".repeat(40), exitStatus: 0 });
        const c = (b: string, at: string, who: string | null = "OWNER") => ({ body: b, createdAt: at, authorAssociation: who, url: `u${at}` });
        expect(newestTrustedResult([c(body, "1"), c(other, "2")], HEAD)?.exitStatus).toBe(1);
        expect(newestTrustedResult([c(body, "1", "NONE")], HEAD)).toBeNull();
        expect(newestTrustedResult([c(body, "1", "CONTRIBUTOR")], HEAD)).toBeNull();
        expect(newestTrustedResult([c(body, "1", null)], HEAD)?.exitStatus).toBe(1);
        expect(newestTrustedResult([c(`> ${body}`, "1")], HEAD)).toBeNull();
        const newer = renderTestRunResult({ ...result, exitStatus: 0 });
        expect(newestTrustedResult([c(newer, "3"), c(body, "1")], HEAD)?.exitStatus).toBe(0);
    });
});

describe("a recorded outcome that is not passed, failed or skipped (1087:G17)", () => {
    it("reads a comment with no author association key without throwing, as an unstated author", () => {
        const body = renderTestRunResult({ head: HEAD, command: "t", exitStatus: 0, report: true, reason: null, tests: [], release: "1.24.0" });
        const bare = [{ body, createdAt: "1", url: "u" }] as unknown as Parameters<typeof newestTrustedResult>[0];
        expect(newestTrustedResult(bare, HEAD)?.head).toBe(HEAD);
    });

    it("counts as a failure, so it can never hide one", () => {
        const base: TestRunResult = { head: HEAD, command: "t", exitStatus: 0, report: true, reason: null, tests: [{ name: "x (1087:G1)", file: "a.spec.ts", outcome: "passed" }], release: "1.24.0" };
        const body = renderTestRunResult({ ...base, tests: [{ ...base.tests[0], outcome: "weird" as unknown as "passed" }] });
        expect(parseTestRunResult(body)?.tests[0].outcome).toBe("failed");
    });
});

describe("nexus test-run (1087:G5, 1087:G10, 1087:G11, 1087:G12, 1087:G15)", () => {
    it("runs the base branch's test command unchanged, with a fresh report path in NEXUS_TEST_REPORT, and posts the result (1087:G11, 1087:G15)", () => {
        const r = go();
        expect(r.code).toBe(0);
        expect(r.ran).toHaveLength(1);
        expect(r.ran[0].command).toBe("pnpm test");
        expect(r.ran[0].env[REPORT_ENV].startsWith("/tmp/nexus-report-1/")).toBe(true);
        expect(r.posted).toHaveLength(1);
        const posted = parseTestRunResult(r.posted[0]);
        expect(posted?.head).toBe(HEAD);
        expect(posted?.report).toBe(true);
        expect(posted?.tests.map((t) => t.name)).toEqual(["refuses a dirty tree (1087:G12)", "posts the result > with its head (1087:G10, 1087:G6)", "later (1087:G11)"]);
    });

    it("passes only when the command exits 0 (1087:G5)", () => {
        expect(go({ exit: 0 }).code).toBe(0);
        expect(go({ exit: 2 }).code).toBe(1);
        expect(go({ exit: null }).code).toBe(1);
    });

    it("runs the command named on the invocation instead of the base branch's", () => {
        expect(go({}, "make check").ran[0].command).toBe("make check");
    });

    it("refuses when the base branch declares no test command and none is named", () => {
        const r = go({ baseSetting: "" });
        expect(r.code).toBe(1);
        expect(r.ran).toHaveLength(0);
        expect(r.err).toMatch(/test command/);
    });

    it.each<[string, FakeWorld, RegExp]>([
        ["a dirty checkout", { clean: false }, /not clean/],
        ["a checkout off the pull request's head", { head: "c".repeat(40) }, /not the head of pull request #5/],
    ])("refuses %s and runs nothing (1087:G12)", (_name, w, reason) => {
        const r = go(w);
        expect(r.code).toBe(1);
        expect(r.err).toMatch(reason);
        expect(r.ran).toHaveLength(0);
        expect(r.posted).toHaveLength(0);
    });

    it("still gates on the exit status when no report is written, counts no test and says no named test result is shown, with no word judged (1087:G11, 1272:G24)", () => {
        const r = go({ report: null, exit: 0 });
        expect(r.code).toBe(0);
        const posted = parseTestRunResult(r.posted[0]);
        expect(posted?.report).toBe(false);
        expect(posted?.tests).toEqual([]);
        expect(posted?.reason).toMatch(/no named test result is shown/);
        expect(posted?.reason).not.toMatch(/judged/);
        expect(r.posted[0]).not.toMatch(/judged/);
    });

    it("runs the suite, gates on its exit status and posts its result as before, whatever the report holds (1272:G24)", () => {
        for (const exit of [0, 1]) {
            const r = go({ report: null, exit });
            expect(r.code).toBe(exit === 0 ? 0 : 1);
            expect(r.posted).toHaveLength(1);
            expect(parseTestRunResult(r.posted[0])?.exitStatus).toBe(exit);
        }
    });

    it("stops when the result cannot be posted", () => {
        const r = go({ exit: 0, postFails: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/could not be posted/);
    });

    it("says the result was not posted when the suite failed and the post failed, and says it was posted otherwise (1087:G6)", () => {
        const failedPost = go({ exit: 1, postFails: true });
        expect(failedPost.code).toBe(1);
        expect(failedPost.wasPosted).toBe(false);
        expect(failedPost.err).toMatch(/could not be posted/);
        expect(go({ exit: 1 }).wasPosted).toBe(true);
        expect(go({ exit: 0 }).wasPosted).toBe(true);
        expect(go({ clean: false }).wasPosted).toBe(false);
    });
});

describe("the marker predicate agrees with the parser (1087:G13)", () => {
    const good = renderTestRunResult({ head: HEAD, command: "pnpm test", exitStatus: 0, report: true, reason: null, tests: [], release: "1.24.0" });
    const bodies = [good, `  ${good}`, `\t${good}`, `\n${good}`, `\r\n${good}`, `text\n${good}`, good.replace(TEST_RUN_MARKER, `${TEST_RUN_MARKER} extra`), "plain comment"];
    it.each(bodies.map((b, i) => [i, b] as const))("body %i", (_i, body) => {
        expect(isTestRunResultBody(body)).toBe(parseTestRunResult(body) !== null);
    });
    it("accepts a marker line with leading whitespace and rejects a marker that is not on the first line", () => {
        expect(isTestRunResultBody(`  ${good}`)).toBe(true);
        expect(isTestRunResultBody(`text\n${good}`)).toBe(false);
    });
});

describe("a base setting that cannot be read (1087:G15)", () => {
    it("refuses with the cause, runs no command and posts nothing", () => {
        const r = go({ baseFails: "could not fetch base branch main" });
        expect(r.code).not.toBe(0);
        expect(r.err).toContain("could not fetch base branch main");
        expect(r.ran).toEqual([]);
        expect(r.posted).toEqual([]);
    });

    it("is not asked when --command names one", () => {
        const r = go({ baseFails: "could not fetch base branch main" }, "npm t");
        expect(r.code).toBe(0);
        expect(r.ran.map((x) => x.command)).toEqual(["npm t"]);
    });
});

describe("the base branch's test command (1087:G15, 1087:G29)", () => {
    const dirs: string[] = [];
    afterEach(() => {
        for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
    });
    const sh = (cwd: string, ...args: string[]): void => {
        execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd, stdio: "ignore" });
    };
    /** A bare origin whose main holds `files` under .nexus/config, and a clone of it. */
    function world(files: Record<string, string>, withOrigin = true): string {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-base-spec-"));
        dirs.push(root);
        const seed = path.join(root, "seed");
        fs.mkdirSync(path.join(seed, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(seed, "README.md"), "x");
        for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(seed, ".nexus", "config", n), c);
        sh(seed, "init", "-b", "main");
        sh(seed, "add", "-A");
        sh(seed, "commit", "-m", "base");
        if (!withOrigin) return seed;
        const bare = path.join(root, "origin.git");
        sh(root, "clone", "--bare", seed, bare);
        const clone = path.join(root, "clone");
        sh(root, "clone", bare, clone);
        return clone;
    }
    const yml = (cmd: string): string => `github:\n  test-command: ${cmd}\n`;

    it("reads the base's settings, not the checkout's own (1087:G15)", () => {
        const clone = world({ "settings.yml": yml("base-cmd") });
        fs.writeFileSync(path.join(clone, ".nexus", "config", "settings.yml"), yml("head-cmd"));
        expect(baseTestCommand(defaultRunner, clone, "main")).toEqual({ ok: true, value: "base-cmd" });
    });

    it("reads a base that has only the legacy config.yml", () => {
        const clone = world({ "config.yml": yml("legacy-cmd") });
        expect(baseTestCommand(defaultRunner, clone, "main")).toEqual({ ok: true, value: "legacy-cmd" });
    });

    it("prefers settings.yml when the base has both files", () => {
        const clone = world({ "config.yml": yml("legacy-cmd"), "settings.yml": yml("new-cmd") });
        expect(baseTestCommand(defaultRunner, clone, "main")).toEqual({ ok: true, value: "new-cmd" });
    });

    it("gives an empty command when the base declares none", () => {
        const clone = world({});
        expect(baseTestCommand(defaultRunner, clone, "main")).toEqual({ ok: true, value: "" });
    });

    it("is not-ok, naming the base, when the fetch fails", () => {
        const lone = world({ "settings.yml": yml("x") }, false);
        const r = baseTestCommand(defaultRunner, lone, "main");
        expect(r.ok).toBe(false);
        expect(r.ok ? "" : r.message).toContain("main");
    });

    it("is not-ok, naming the cause, when the base's settings are invalid", () => {
        const clone = world({ "settings.yml": "github:\n  bogus-key: 1\n  test-command: x\n" });
        const r = baseTestCommand(defaultRunner, clone, "main");
        expect(r.ok).toBe(false);
        expect(r.ok ? "" : r.message).toContain("bogus-key");
    });
});

describe("the test-run command a lead runs by hand does not retry (1257:G15)", () => {
    it("runs the suite once and posts that run's result, even when it fails (1257:G15)", () => {
        const r = go({ exit: 1 });
        expect(r.code).toBe(1);
        expect(r.ran).toHaveLength(1);
        expect(r.posted).toHaveLength(1);
    });
});

describe("a private temporary folder and a full disk", () => {
    it("gives the command the report folder as its temporary folder and removes it, pass or fail", () => {
        for (const exit of [0, 1]) {
            const f = go({ exit });
            expect(f.ran[0].env.TMPDIR).toBe("/tmp/nexus-report-1");
            expect(f.ran[0].env.TMP).toBe("/tmp/nexus-report-1");
            expect(f.ran[0].env.TEMP).toBe("/tmp/nexus-report-1");
            expect(f.ran[0].env[REPORT_ENV].startsWith("/tmp/nexus-report-1/")).toBe(true);
            expect(f.removed).toEqual(["/tmp/nexus-report-1"]);
        }
    });

    it("removes the folder when the run throws, and a failed removal does not hide the error", () => {
        const f = fake({ throws: true, removeFails: true });
        const err: string[] = [];
        expect(() => runTestRun(f.deps, { cwd: "/r", pr: 5, command: null }, { stdout: () => undefined, stderr: (l) => err.push(l) })).toThrow("spawn E2BIG");
        expect(f.removed).toEqual(["/tmp/nexus-report-1"]);
    });

    it("keeps a passed run passed when the folder cannot be removed, and says so in one line", () => {
        const f = go({ removeFails: true });
        expect(f.code).toBe(0);
        expect(f.wasPosted).toBe(true);
        expect(f.err.split("\n").filter((l) => l.includes("EACCES"))).toHaveLength(1);
    });

    it("does not run the command on a nearly full disk, and names the path, the free space and the need", () => {
        const f = go({ free: [5 * 1024 * 1024] });
        expect(f.code).toBe(1);
        expect(f.ran).toHaveLength(0);
        expect(f.posted).toHaveLength(0);
        expect(f.err).toMatch(/Environment problem: .*\/tmp.*5 MiB free.*256 MiB/);
        expect(f.removed).toEqual(["/tmp/nexus-report-1"]);
    });

    it("posts no result when the command failed and left the disk full", () => {
        const f = go({ exit: 1, free: [PLENTY, 0] });
        expect(f.code).toBe(1);
        expect(f.ran).toHaveLength(1);
        expect(f.posted).toHaveLength(0);
        expect(f.err).toMatch(/Environment problem: .*0 MiB free/);
    });

    it("takes a command that exited 0 as a pass however full the disk is", () => {
        const f = go({ exit: 0, free: [PLENTY, 0] });
        expect(f.code).toBe(0);
        expect(f.posted).toHaveLength(1);
    });

    it("runs when the free space cannot be read", () => {
        const f = go({ exit: 1, free: [null] });
        expect(f.ran).toHaveLength(1);
        expect(f.posted).toHaveLength(1);
    });
});
