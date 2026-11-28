/**
 * Evidence marks (epic #1087, story #1091: D9).
 */
import { describe, expect, it } from "vitest";
import { evidenceMarks, renderMarks } from "./evidence-marks.js";
import { mechanicalCheck } from "./test-check.js";
import { type TestRunResult } from "./test-run.js";

const result = (tests: TestRunResult["tests"], over: Partial<TestRunResult> = {}): TestRunResult => ({ head: "h", command: "c", exitStatus: 0, report: true, release: "1", tests, ...over });
const check = (r: TestRunResult | null) => mechanicalCheck(7, ["G1", "G2", "G3"], r, "", "", "h");

describe("evidence marks (1087:G23, 1087:G24, 1087:G25, 1087:G26, 1087:G27)", () => {
    it("marks a passing, accepted named test tested, and one the check rejected judged (1087:G24)", () => {
        const c = check(result([{ name: "a (7:G1)", outcome: "passed" }, { name: "b (7:G2)", outcome: "passed" }]));
        const m = evidenceMarks(c, [{ id: "G1", accepted: ["a (7:G1)"], reason: "fits" }, { id: "G2", accepted: [], reason: "asserts nothing" }]);
        expect(m.map((x) => x.mark)).toEqual(["tested", "judged", "judged"]);
    });

    it("marks every guarantee tested, judged or broken (1087:G23)", () => {
        const next = ((s: number) => () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)(1087);
        const outcomes = ["passed", "failed", "skipped"] as const;
        for (let i = 0; i < 200; i++) {
            const tests = ["G1", "G2", "G3"].flatMap((g) => (next() < 0.5 ? [{ name: `t (7:${g})`, outcome: outcomes[Math.floor(next() * 3)] }] : []));
            const c = check(result(tests, { exitStatus: tests.some((t) => t.outcome === "failed") ? 1 : 0 }));
            const m = evidenceMarks(c, tests.map((t) => ({ id: t.name.slice(5, 7), accepted: [t.name], reason: "r" })));
            for (const x of m) {
                expect(["tested", "judged", "broken"]).toContain(x.mark);
                const own = tests.filter((t) => t.name.includes(`7:${x.id}`));
                if (own.some((t) => t.outcome === "failed")) expect(x.mark).toBe("broken");
                if (x.mark === "tested") expect(own.some((t) => t.outcome === "passed")).toBe(true);
            }
        }
    });

    it("reports a failing named test as broken, citing it, whatever the reviewer says (1087:G25, 1087:G27)", () => {
        const c = check(result([{ name: "a (7:G1)", outcome: "failed" }], { exitStatus: 1 }));
        const m = evidenceMarks(c, [{ id: "G1", accepted: ["a (7:G1)"], reason: "fits" }]);
        expect(m[0]).toEqual({ id: "G1", mark: "broken", because: expect.stringContaining("a (7:G1)") });
    });

    it("never marks tested from a reviewer's word alone when no named test passed (1087:G27)", () => {
        const m = evidenceMarks(check(result([])), [{ id: "G1", accepted: ["invented (7:G1)"], reason: "fits" }]);
        expect(m[0].mark).toBe("judged");
    });

    it("marks every guarantee judged and names the command when no result exists, as on a hand-built pull request (1087:G26)", () => {
        const m = evidenceMarks(check(null), []);
        expect(m.every((x) => x.mark === "judged")).toBe(true);
        expect(renderMarks(m)).toMatch(/nexus test-run/);
    });
});

describe("analyze's evidence-mark instructions (1087:G27, 1087:G28, 1087:G30, 1087:G31, 1087:G32)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const md = fs.readFileSync(path.resolve(import.meta.dirname, "../../../components/commands/nxs.analyze.md"), "utf8");
    const section = md.slice(md.indexOf("### Evidence marks (`--pr` mode"), md.indexOf("## 2.2b Concept invariants"));
    it("copies computed marks verbatim and never writes one itself (1087:G27)", () => {
        expect(section).toMatch(/verbatim/);
        expect(section).toMatch(/never write or\s+change a mark yourself/);
    });
    it("keeps the code reading, the no-write rule without a pull request, and old verdicts as they were (1087:G28, 1087:G30, 1087:G32)", () => {
        expect(section).toMatch(/still judge every\s+guarantee from the code as held, broken or unconfirmed/);
        expect(section).toMatch(/without a pull request runs no check,\s+writes nothing/);
        expect(section).toMatch(/read exactly as before/);
    });
    it("adds no close refusal: a broken mark is an ordinary critical departure (1087:G31)", () => {
        expect(section).toMatch(/critical departure/);
        expect(section).not.toMatch(/close (refuses|stops)/);
    });
});

describe("nexus test-check --review computes the marks (1087:G24, 1087:G27)", () => {
    it("prints a tested mark only for an accepted, passing named test", async () => {
        const fsm = await import("node:fs");
        const os = await import("node:os");
        const path = await import("node:path");
        const { runTestCheckCli } = await import("./nexus-cli.js");
        const { renderResult } = await import("./test-run.js");
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), "marks-"));
        fsm.writeFileSync(path.join(dir, "r.json"), JSON.stringify([{ id: "G1", accepted: ["a (7:G1)"], reason: "fits" }]));
        const body = renderResult(result([{ name: "a (7:G1)", outcome: "passed" }, { name: "b (7:G2)", outcome: "passed" }]));
        const runner = (cmd: string, args: string[]) =>
            cmd === "gh" && args[0] === "pr"
                ? { status: 0, stdout: "h\tb0\thttps://github.com/o/r/pull/5\n", stderr: "" }
                : cmd === "gh"
                  ? { status: 0, stdout: JSON.stringify({ body, createdAt: "1", authorAssociation: "MEMBER" }) + "\n", stderr: "" }
                  : { status: 0, stdout: "", stderr: "" };
        const out: string[] = [];
        expect(runTestCheckCli(["--epic", "7", "--pr", "5", "--guarantees", "G1,G2", "--review", "r.json"], { stdout: (l) => out.push(l), stderr: () => {} }, runner as never, dir)).toBe(0);
        const parsed = JSON.parse(out.join("\n"));
        expect(parsed.marks.map((m: { mark: string }) => m.mark)).toEqual(["tested", "judged"]);
        expect(parsed.section).toMatch(/### Evidence marks/);
    });
});
