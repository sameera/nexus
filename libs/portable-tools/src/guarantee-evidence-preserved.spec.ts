/**
 * The guarantees of decision record #1092 that keep existing behaviour, or bound the test-fit
 * reviewer, each pinned by a test named after it (epic #1087, D1).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { assembleCloseContent } from "@nexus/epic-verdicts/close-record";
import { DEFAULT_PERMISSION_MODE } from "./implement.js";

const ANALYZE = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "..", "components", "commands", "nxs.analyze.md"), "utf8");
const TEST_CHECK = ANALYZE.slice(ANALYZE.indexOf("## 2.0 Test check"), ANALYZE.indexOf("## 2.1 Acceptance-criteria conformance"));

describe("the weakening review and analyze's limits (epic #1087)", () => {
    it("runs the weakening review in a fresh context, never given the build or fix transcript, editing and posting nothing (1087:G14)", () => {
        expect(TEST_CHECK).toMatch(/fresh-context, read-only subagent/);
        expect(TEST_CHECK).toMatch(/Never give it this conversation, the build or fix\s+transcript/);
        expect(TEST_CHECK).toMatch(/It edits nothing and posts nothing/);
    });

    it("never runs the test suite inside analyze (1087:G16)", () => {
        expect(TEST_CHECK).toMatch(/Never run\s+the test suite yourself/);
        expect(ANALYZE).toContain("Do not run the application or the test suite.");
    });

    it("never runs the test suite inside analyze, in the test check or anywhere else (1272:G25)", () => {
        expect(TEST_CHECK).toMatch(/Never run\s+the test suite yourself/);
        expect(ANALYZE).toContain("Do not run the application or the test suite.");
    });

    it("writes nothing for a run without a pull request (1087:G28)", () => {
        expect(TEST_CHECK).toMatch(/Without a pull request no suite result exists: skip this step and write nothing\./);
    });

    it("runs the weakening review in the session's own permission mode, and implement stays in auto mode by default (1087:G33)", () => {
        expect(TEST_CHECK).toMatch(/runs in the permission mode this session runs in/);
        expect(DEFAULT_PERMISSION_MODE.claude).toBe("auto");
    });
});

describe("the test check's prompt keeps the weakening review and the check's findings in step with the toolkit (epic #1087, epic #1272)", () => {
    const ANSWER_RUN = ANALYZE.slice(ANALYZE.indexOf("## Phase 0.8"), ANALYZE.indexOf("## Phase 0.8") + 4500);

    it("asks for no test-fit reviewer and no testFit on any run, and says a passing named test is a fact, never a grade (1272:G13, 1272:G14)", () => {
        expect(ANSWER_RUN).not.toMatch(/run the test-fit reviewer/);
        expect(ANSWER_RUN).toMatch(/No reviewer fit is\s+asked for/);
        expect(TEST_CHECK).toMatch(/No reviewer judges whether a\s+passing named test fits its guarantee/);
        expect(TEST_CHECK).toMatch(/Write no `testFit`/);
    });

    it("always passes the moved head's check, so its note and low findings reach the verdict (1087:G18, 1087:G34)", () => {
        expect(ANSWER_RUN).toMatch(/Always pass\s+`--test-check "<run>\/test-check.json"`/);
        expect(ANSWER_RUN).not.toMatch(/pass nothing\s+more/);
    });

    it("gives the weakening review the whole changed-file list and the base and head, never a pre-selected set of diffs (1087:G22)", () => {
        expect(TEST_CHECK).toMatch(/the full `changedFiles` list, so it reads any diff it needs itself/);
    });
});

describe("close keeps its existing behaviour (epic #1087)", () => {
    it("copies a failed result into the close record and adds no refusal or note of its own (1087:G31, 1272:G17)", () => {
        const c = assembleCloseContent({
            epic: 1087,
            title: "Executable evidence",
            feature: "Executable Evidence",
            featurePath: "docs/features/executable-evidence",
            date: "2026-11-30",
            nexusVersion: null,
            issuesRepo: "acme/app",
            codeRepo: "acme/app",
            record: { number: 1092, body: "## Guarantees\n\n- G1. One.\n", digest: "d".repeat(64) },
            verdicts: [
                {
                    repo: "acme/app",
                    pr: 900,
                    date: "2026-11-29",
                    head: "a".repeat(40),
                    recordHash: "d".repeat(64),
                    judgments: { items: [], findings: [], deferred: [], results: [{ kind: "guarantee", about: "G1", verdict: "held", files: [] }], testResults: [{ guarantee: "G1", result: "failed" }] },
                },
            ],
            ranges: { range: [], stories: [], landed: [], waivers: [] },
        });
        expect(c.evidence).toEqual([{ id: "G1", result: "failed" }]);
        expect(c.notes).toEqual([]);
    });
});
