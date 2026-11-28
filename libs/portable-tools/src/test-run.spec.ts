/**
 * The test-run command (epic #1087, story #1089: D3, D5, D6, D10).
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { TEST_RUN_MARKER, newestTrustedResult, parseJunit, parseResult, renderResult, runTestRun, type TestRunDeps, type TestRunResult } from "./test-run.js";

const JUNIT = `<?xml version="1.0"?>
<testsuites><testsuite name="s">
<testcase classname="src/a.spec.ts" name="keeps it (1087:G3)"/>
<testcase classname="src/a.spec.ts" name="breaks (1087:G5)"><failure message="x"/></testcase>
<testcase classname="src/a.spec.ts" name="later (1087:G7)"><skipped/></testcase>
<testcase classname="src/a.spec.ts" name="untagged &amp; fine"/>
</testsuite></testsuites>`;

interface Fake {
    clean?: boolean;
    head?: string;
    prHead?: string;
    baseSetting?: string;
    exit?: number;
    report?: string | null;
}

function fake(f: Fake = {}) {
    const posted: string[] = [];
    const ran: Array<{ command: string; dir: string }> = [];
    const deps: TestRunDeps = {
        clean: () => f.clean ?? true,
        headSha: () => f.head ?? "h1",
        prHead: () => f.prHead ?? "h1",
        baseTestCommand: () => f.baseSetting ?? "pnpm test",
        run: (command, _cwd, env) => {
            const dir = env["NEXUS_TEST_REPORT_DIR"];
            ran.push({ command, dir });
            if (f.report !== null) fs.writeFileSync(path.join(dir, "junit.xml"), f.report ?? JUNIT);
            return f.exit ?? 0;
        },
        postComment: (_pr, body) => {
            posted.push(body);
            return true;
        },
        release: () => "9.9.9",
    };
    return { deps, posted, ran };
}

const io = () => {
    const out: string[] = [];
    const err: string[] = [];
    return { io: { stdout: (l: string) => out.push(l), stderr: (l: string) => err.push(l) }, out, err };
};

describe("running the suite at a pull request's head (1087:G5, 1087:G12, 1087:G15)", () => {
    it("passes only when the test command exits 0 (1087:G5)", () => {
        const a = fake({ exit: 0 });
        expect(runTestRun(a.deps, { cwd: "/r", pr: 5, command: null }, io().io).code).toBe(0);
        const b = fake({ exit: 2 });
        expect(runTestRun(b.deps, { cwd: "/r", pr: 5, command: null }, io().io).code).toBe(1);
    });

    it.each([
        ["a dirty tree", { clean: false }, /clean/],
        ["a head that is not the pull request's", { head: "h0", prHead: "h1" }, /head/],
    ])("refuses %s and runs nothing (1087:G12)", (_w, f, why) => {
        const x = fake(f);
        const o = io();
        expect(runTestRun(x.deps, { cwd: "/r", pr: 5, command: null }, o.io).code).toBe(1);
        expect(o.err.join("\n")).toMatch(why);
        expect(x.ran).toHaveLength(0);
        expect(x.posted).toHaveLength(0);
    });

    it("reads the command from the base branch's settings unless the invocation names one (1087:G15)", () => {
        const a = fake({ baseSetting: "make check" });
        runTestRun(a.deps, { cwd: "/r", pr: 5, command: null }, io().io);
        expect(a.ran[0].command).toBe("make check");
        const b = fake({ baseSetting: "make check" });
        runTestRun(b.deps, { cwd: "/r", pr: 5, command: "npm test" }, io().io);
        expect(b.ran[0].command).toBe("npm test");
    });

    it("refuses when no command is named or declared on the base", () => {
        const a = fake({ baseSetting: "" });
        const o = io();
        expect(runTestRun(a.deps, { cwd: "/r", pr: 5, command: null }, o.io).code).toBe(1);
        expect(a.ran).toHaveLength(0);
    });
});

describe("the test-run result (1087:G10, 1087:G11, 1087:G6)", () => {
    it("states head, command, exit status, report and each named test's outcome, and posts it (1087:G10, 1087:G6)", () => {
        const x = fake({ exit: 1 });
        const r = runTestRun(x.deps, { cwd: "/r", pr: 5, command: null }, io().io);
        expect(x.posted).toHaveLength(1);
        expect(x.posted[0]).toContain(TEST_RUN_MARKER);
        const back = parseResult(x.posted[0]) as TestRunResult;
        expect(back).toEqual(r.result);
        expect(back).toMatchObject({ head: "h1", command: "pnpm test", exitStatus: 1, report: true, release: "9.9.9" });
        expect(back.tests).toEqual([
            { name: "src/a.spec.ts keeps it (1087:G3)", outcome: "passed" },
            { name: "src/a.spec.ts breaks (1087:G5)", outcome: "failed" },
            { name: "src/a.spec.ts later (1087:G7)", outcome: "skipped" },
        ]);
    });

    it("reads only a report written to this run's fresh location outside the checkout (1087:G11)", () => {
        const x = fake();
        const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "tr-"));
        runTestRun(x.deps, { cwd, pr: 5, command: null }, io().io);
        expect(path.relative(cwd, x.ran[0].dir).startsWith("..")).toBe(true);
        const y = fake();
        runTestRun(y.deps, { cwd, pr: 5, command: null }, io().io);
        expect(y.ran[0].dir).not.toBe(x.ran[0].dir);
    });

    it("with no report, counts no test and says every guarantee is judged (1087:G11)", () => {
        const x = fake({ report: null });
        const r = runTestRun(x.deps, { cwd: "/r", pr: 5, command: null }, io().io);
        expect(r.result?.report).toBe(false);
        expect(r.result?.tests).toEqual([]);
        expect(x.posted[0]).toMatch(/judged/);
    });

    it("parses a JUnit report's test cases and outcomes", () => {
        expect(parseJunit(JUNIT).map((t) => t.outcome)).toEqual(["passed", "failed", "skipped", "passed"]);
        expect(parseJunit(JUNIT)[3].name).toBe("src/a.spec.ts untagged & fine");
    });
});

describe("reading a result back (1087:G13)", () => {
    const body = (head: string, exit: number): string => renderResult({ head, command: "c", exitStatus: exit, report: false, tests: [], release: "1" });
    it("reads only a trusted author's result, for the exact head, newest first (1087:G13)", () => {
        const comments = [
            { body: body("h1", 1), authorAssociation: "OWNER", createdAt: "1" },
            { body: body("h1", 0), authorAssociation: "OWNER", createdAt: "2" },
            { body: body("h1", 1), authorAssociation: "NONE", createdAt: "3" },
            { body: body("h2", 1), authorAssociation: "OWNER", createdAt: "4" },
        ];
        expect(newestTrustedResult(comments, "h1")?.exitStatus).toBe(0);
        expect(newestTrustedResult(comments, "h9")).toBeNull();
    });
});
