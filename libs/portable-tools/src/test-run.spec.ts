/**
 * `nexus test-run` — Nexus runs the declared test command itself at a pull request's head
 * (epic #1087, story #1089, D5, D6, D10).
 */
import { describe, expect, it } from "vitest";
import { REPORT_ENV, TEST_RUN_MARKER, newestTrustedResult, parseJunitReport, parseTestRunResult, renderTestRunResult, runTestRun, type TestRunDeps, type TestRunResult } from "./test-run.js";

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
    exit?: number | null;
    report?: string | null;
    postFails?: boolean;
}

function fake(w: FakeWorld = {}) {
    const ran: Array<{ command: string; env: Record<string, string> }> = [];
    const posted: string[] = [];
    let reportPath = "";
    const deps: TestRunDeps = {
        prState: () => ({ ok: true, value: { head: w.prHead ?? HEAD, base: "main" } }),
        clean: () => w.clean ?? true,
        headSha: () => w.head ?? HEAD,
        baseSetting: (_cwd, base) => (base === "main" ? (w.baseSetting ?? "pnpm test") : ""),
        reportLocation: () => "/tmp/nexus-report-1",
        runCommand: (_cwd, command, env) => {
            ran.push({ command, env });
            reportPath = env[REPORT_ENV];
            return w.exit === undefined ? 0 : w.exit;
        },
        readReport: (p) => (p === reportPath && w.report !== undefined ? w.report : p === reportPath ? JUNIT : null),
        postComment: (_cwd, _pr, body) => {
            posted.push(body);
            return !w.postFails;
        },
        release: "1.24.0",
    };
    return { deps, ran, posted };
}

function go(w: FakeWorld = {}, command: string | null = null) {
    const f = fake(w);
    const out: string[] = [];
    const err: string[] = [];
    const { code } = runTestRun(f.deps, { cwd: "/r", pr: 5, command }, { stdout: (l) => out.push(l), stderr: (l) => err.push(l) });
    return { ...f, code, out: out.join("\n"), err: err.join("\n") };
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

    it("is read only from a trusted author and only for the exact head (1087:G13)", () => {
        const body = renderTestRunResult(result);
        const other = renderTestRunResult({ ...result, head: "b".repeat(40), exitStatus: 0 });
        const c = (b: string, at: string, who: string | null = "OWNER") => ({ body: b, createdAt: at, authorAssociation: who, url: `u${at}` });
        expect(newestTrustedResult([c(body, "1"), c(other, "2")], HEAD)?.exitStatus).toBe(1);
        expect(newestTrustedResult([c(body, "1", "NONE")], HEAD)).toBeNull();
        expect(newestTrustedResult([c(`> ${body}`, "1")], HEAD)).toBeNull();
        const newer = renderTestRunResult({ ...result, exitStatus: 0 });
        expect(newestTrustedResult([c(newer, "3"), c(body, "1")], HEAD)?.exitStatus).toBe(0);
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

    it("still gates on the exit status when no report is written, counts no test and says every guarantee is judged (1087:G11)", () => {
        const r = go({ report: null, exit: 0 });
        expect(r.code).toBe(0);
        const posted = parseTestRunResult(r.posted[0]);
        expect(posted?.report).toBe(false);
        expect(posted?.tests).toEqual([]);
        expect(posted?.reason).toMatch(/judged/);
        expect(r.posted[0]).toMatch(/judged/);
    });

    it("stops when the result cannot be posted", () => {
        const r = go({ exit: 0, postFails: true });
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/could not be posted/);
    });
});
