/**
 * The test check's mechanical half (epic #1087, story #1090: D7, D8).
 */
import { describe, expect, it } from "vitest";
import { mechanicalCheck } from "./test-check.js";
import { type TestRunResult } from "./test-run.js";

const result = (over: Partial<TestRunResult> = {}): TestRunResult => ({
    head: "h1",
    command: "c",
    exitStatus: 0,
    report: true,
    release: "1",
    tests: [
        { name: "a keeps (7:G1)", outcome: "passed" },
        { name: "a later (7:G2)", outcome: "skipped" },
        { name: "a other epic (8:G1)", outcome: "passed" },
    ],
    ...over,
});

describe("the mechanical test check (1087:G17, 1087:G18, 1087:G20, 1087:G21)", () => {
    it("names a skipped or disabled test as no evidence, with the reason (1087:G17)", () => {
        const c = mechanicalCheck(7, ["G1", "G2"], result(), "", "", "h1");
        expect(c.guarantees[0].tests).toEqual([{ name: "a keeps (7:G1)", outcome: "passed", excluded: null }]);
        expect(c.guarantees[1].tests[0].excluded).toMatch(/skipped/);
    });

    it("counts only this epic's tags (1087:G2)", () => {
        const c = mechanicalCheck(7, ["G1"], result(), "", "", "h1");
        expect(c.guarantees[0].tests.map((t) => t.name)).not.toContain("a other epic (8:G1)");
    });

    it("reports a named test present at the base and missing at the head against its guarantee (1087:G18)", () => {
        const base = 'it("keeps (7:G1)")\nit("also (7:G1)")';
        const c = mechanicalCheck(7, ["G1"], result(), base, 'it("keeps (7:G1)")', "h1");
        expect(c.guarantees[0].deleted).toHaveLength(1);
        expect(c.guarantees[0].deleted[0]).toMatch(/7:G1/);
    });

    it("does not run the reviewer when the suite failed (1087:G20)", () => {
        expect(mechanicalCheck(7, ["G1"], result({ exitStatus: 1 }), "", "", "h1").reviewerRuns).toBe(false);
        expect(mechanicalCheck(7, ["G1"], result(), "", "", "h1").reviewerRuns).toBe(true);
    });

    it("is bound to the head of the result it used, and says why when there is none (1087:G21, 1087:G26)", () => {
        const c = mechanicalCheck(7, ["G1"], null, "", "", "h1");
        expect(c.head).toBe("h1");
        expect(c.reviewerRuns).toBe(false);
        expect(c.judgedBecause).toMatch(/nexus test-run/);
    });
});

describe("nexus test-check reads the result for the analyzed head and never runs the suite (1087:G16, 1087:G21)", () => {
    it("prints the check for the pull request's head from the trusted result", async () => {
        const { runTestCheckCli } = await import("./nexus-cli.js");
        const { renderResult } = await import("./test-run.js");
        const calls: string[] = [];
        const body = renderResult(result({ head: "h1" }));
        const runner = (cmd: string, args: string[]) => {
            calls.push(`${cmd} ${args.join(" ")}`);
            if (cmd === "gh" && args[0] === "pr") return { status: 0, stdout: "h1\tb0\thttps://github.com/o/r/pull/5\n", stderr: "" };
            if (cmd === "gh") return { status: 0, stdout: JSON.stringify({ body, createdAt: "1", authorAssociation: "OWNER" }) + "\n", stderr: "" };
            return { status: 0, stdout: args.includes("b0") ? 'it("x (7:G1)")\nit("y (7:G1)")' : 'it("x (7:G1)")', stderr: "" };
        };
        const out: string[] = [];
        const code = runTestCheckCli(["--epic", "7", "--pr", "5", "--guarantees", "G1,G2"], { stdout: (l) => out.push(l), stderr: () => {} }, runner as never, "/r");
        expect(code).toBe(0);
        const check = JSON.parse(out.join("\n"));
        expect(check.head).toBe("h1");
        expect(check.reviewerRuns).toBe(true);
        expect(check.guarantees[0].deleted).toHaveLength(1);
        expect(calls.every((c) => !/test-run|vitest|npm test/.test(c))).toBe(true);
    });
});

describe("analyze's test-check instructions (1087:G14, 1087:G19, 1087:G22, 1087:G33)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const md = fs.readFileSync(path.resolve(import.meta.dirname, "../../../components/commands/nxs.analyze.md"), "utf8");
    const section = md.slice(md.indexOf("## 2.0 Test check"), md.indexOf("## 2.2 Guarantee"));
    it("gives the reviewer a fresh context, no transcript, and no power to edit or post (1087:G14)", () => {
        expect(section).toMatch(/fresh-context, read-only/);
        expect(section).toMatch(/Never give it the build or fix\s+transcript/);
        expect(section).toMatch(/edits nothing and posts nothing/);
    });
    it("asks for one reason per guarantee and every change to how the suite runs (1087:G19, 1087:G22)", () => {
        expect(section).toMatch(/For every guarantee with named tests/);
        expect(section).toMatch(/reason/);
        expect(section).toMatch(/every\s+change in the diff to how the\s+suite runs/);
    });
    it("runs the reviewer in the session's own permission mode, never a wider one (1087:G33)", () => {
        expect(section).toMatch(/same\s+permission mode as this session/);
    });
});
