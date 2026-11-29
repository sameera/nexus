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

describe("the test-fit reviewer and analyze's limits (epic #1087)", () => {
    it("runs the reviewer in a fresh context, never given the build or fix transcript, editing and posting nothing (1087:G14)", () => {
        expect(TEST_CHECK).toMatch(/fresh-context, read-only subagent/);
        expect(TEST_CHECK).toMatch(/Never give it this conversation, the\s+build or fix transcript/);
        expect(TEST_CHECK).toMatch(/It edits nothing and posts nothing/);
    });

    it("never runs the test suite inside analyze (1087:G16)", () => {
        expect(TEST_CHECK).toMatch(/Never run\s+the test suite yourself/);
        expect(ANALYZE).toContain("Do not run the application or the test suite.");
    });

    it("writes nothing for a run without a pull request (1087:G28)", () => {
        expect(TEST_CHECK).toMatch(/Without a pull request no suite result exists: skip this step and write nothing\./);
    });

    it("runs the reviewer in the session's own permission mode, and implement stays in auto mode by default (1087:G33)", () => {
        expect(TEST_CHECK).toMatch(/runs in the permission mode this session runs in/);
        expect(DEFAULT_PERMISSION_MODE.claude).toBe("auto");
    });
});

describe("close keeps its existing behaviour (epic #1087)", () => {
    it("copies a failing mark into the close record and adds no refusal or note of its own (1087:G31)", () => {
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
                    judgments: { items: [], findings: [], deferred: [], results: [{ kind: "guarantee", about: "G1", verdict: "held", files: [], mark: "failing" }] },
                },
            ],
            ranges: { range: [], stories: [], landed: [], waivers: [] },
        });
        expect(c.evidence).toEqual([{ id: "G1", mark: "failing" }]);
        expect(c.notes).toEqual([]);
    });
});
