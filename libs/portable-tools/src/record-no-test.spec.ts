/** `nexus record-no-test` (epic #1272, story #1274). */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runRecordNoTest } from "./record-no-test";

let dirs: string[] = [];
afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

function run(guarantees: string[]): { code: number; out: string; err: string } {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "record-no-test-"));
    dirs.push(dir);
    const body: string = ["# Decision Record: X", "", "## Guarantees", "", "### Group", "", ...guarantees.map((g, i) => `- G${i + 1}. ${g}`), "", "## Design rationale and mechanism", ""].join("\n");
    fs.writeFileSync(path.join(dir, "draft.md"), body);
    let out = "";
    let err = "";
    const code: number = runRecordNoTest(["--draft", "draft.md"], { cwd: dir, stdout: (l) => (out += l), stderr: (l) => (err += l) });
    return { code, out, err };
}

describe("the decision-record stage refuses a no-test statement naming anything else or placed elsewhere (1272:G8)", () => {
    it("passes a draft with well-formed statements and a draft with none", () => {
        expect(run(["A. No named test: UI. Serves: none. (D1)", "B. Serves: none. (D1)"]).code).toBe(0);
        expect(run(["B. Serves: none. (D1)"]).code).toBe(0);
    });

    it("exits 1 naming the guarantee whose statement names another value or sits elsewhere", () => {
        const r = run(["A. No named test: UI. Serves: none. (D1)", "B. No named test: speed. Serves: none. (D1)", "C. Serves: none. No named test: UI. (D1)"]);
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/G2/);
        expect(r.err).toMatch(/G3/);
        expect(r.err).not.toMatch(/G1\b/);
    });

    it("exits 2 on a usage error and 1 on an unreadable draft", () => {
        expect(runRecordNoTest([], { cwd: ".", stdout: () => undefined, stderr: () => undefined })).toBe(2);
        expect(runRecordNoTest(["--draft", "/nonexistent/draft.md"], { cwd: ".", stdout: () => undefined, stderr: () => undefined })).toBe(1);
    });
});
