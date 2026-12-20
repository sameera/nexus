/**
 * Which repository `nexus verdict-items` reads the covered stories from (issue #1233, F1 and F4).
 * The command runs whole against a `gh` that holds stories per host and repository, as the filing
 * check's spec does, so a read aimed at the wrong place finds another issue or none.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseJudgmentsBlock } from "@nexus/pr-acceptance/judgments-block";
import { runNexusCli } from "./nexus-cli.js";

const RECORD = "## Guarantees\n\n### Group\n\n- G1. One holds. Serves: 2:AC1. (D1)\n";
const STORY = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- [ ] AC2: second\n";
const OTHER_ISSUE = "#### Acceptance Criteria\n\n- [ ] AC7: not this story\n";

/** A `gh` that answers an issue read only for a host and path the fixture holds, and a real 404 otherwise. */
const GH = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const issues = JSON.parse(fs.readFileSync(path.join(__dirname, "issues.json"), "utf8"));
if (args[0] === "repo") process.stdout.write("acme/widget\\n");
else if (args[0] === "pr") process.stdout.write(JSON.stringify({ comments: [] }));
else if (args[0] === "api") {
    const at = args.indexOf("--hostname");
    const host = at < 0 ? "github.com" : args[at + 1];
    const target = args.find((a) => a.startsWith("repos/"));
    const body = issues[host + " " + target];
    if (body === undefined) { process.stderr.write("gh: Not Found (HTTP 404)"); process.exit(1); }
    process.stdout.write(JSON.stringify({ body }));
} else process.exit(1);
`;

const made: string[] = [];
afterEach(() => {
    for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** Run the ID step in a checkout with these settings, and give its exit code, errors, marks and gaps. */
async function verdictItems(settings: string, issues: Record<string, string>): Promise<{ code: number; err: string; marked: string[] | undefined; gaps: string[] | undefined }> {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "verdict-items-story-repo-"));
    made.push(dir);
    const file = (name: string): string => path.join(dir, name);
    fs.mkdirSync(file("bin"));
    fs.writeFileSync(file("bin/package.json"), JSON.stringify({ type: "commonjs" }));
    fs.writeFileSync(file("bin/gh"), GH, { mode: 0o755 });
    fs.writeFileSync(file("bin/issues.json"), JSON.stringify(issues));
    fs.mkdirSync(file(".nexus/config"), { recursive: true });
    fs.writeFileSync(file(".nexus/config/settings.yml"), settings);
    fs.writeFileSync(file("draft.json"), JSON.stringify({ departures: [] }));
    fs.writeFileSync(file("record.md"), RECORD);
    fs.writeFileSync(
        file("facts.json"),
        JSON.stringify({ epic: { ref: "#1", title: "E" }, pr: 7, repo: "acme/widget", issuesRepo: "acme/plan", date: "2026-12-19", head: "a".repeat(40), stories: [{ number: 2, ref: "#2", title: "S" }], record: null, epicLevel: { state: "skip", lines: [] }, concepts: { pages: [], checked: 0, notFound: [] }, nexusVersion: null }),
    );
    const err: string[] = [];
    const before: string | undefined = process.env["PATH"];
    process.env["PATH"] = [file("bin"), before].join(path.delimiter);
    let code: number;
    try {
        code = await runNexusCli(
            ["verdict-items", "--pr", "7", "--repo", "acme/widget", "--draft", file("draft.json"), "--facts", file("facts.json"), "--out", file("review.md"), "--record-body", file("record.md"), "--record-hash", "d".repeat(64)],
            { cwd: dir, stdout: () => undefined, stderr: (line: string) => err.push(line) },
        );
    } finally {
        process.env["PATH"] = before;
    }
    const block = fs.existsSync(file("review.md")) ? parseJudgmentsBlock(fs.readFileSync(file("review.md"), "utf8")) : undefined;
    const judgments = block?.ok === true ? block.judgments : undefined;
    return { code, err: err.join("\n"), marked: judgments?.coverage?.map((c) => c.criterion), gaps: judgments?.gaps };
}

describe("nexus verdict-items reads each covered story where the story was filed (#1233)", () => {
    it.each([
        ["a host in front", "ghe.corp/acme/plan"],
        ["a URL", "https://ghe.corp/acme/plan.git"],
    ])("reads a story of an epic repository written with %s on that host", async (_form: string, repo: string) => {
        const r = await verdictItems(`github:\n  epic-repo: ${repo}\n`, { "ghe.corp repos/acme/plan/issues/2": STORY });
        expect(r).toEqual({ code: 0, err: "", marked: ["2:AC1"], gaps: ["2:AC2"] });
    });

    it("reads the story repository when it differs from the epic repository, never the same number in the epic's", async () => {
        const r = await verdictItems("github:\n  epic-repo: acme/plan\n  story-repo: acme/stories\n", {
            "github.com repos/acme/plan/issues/2": OTHER_ISSUE,
            "github.com repos/acme/stories/issues/2": STORY,
        });
        expect(r).toEqual({ code: 0, err: "", marked: ["2:AC1"], gaps: ["2:AC2"] });
    });

    it("reads a host-qualified story repository on its own host", async () => {
        const r = await verdictItems("github:\n  epic-repo: acme/plan\n  story-repo: ghe.corp/acme/stories\n", { "ghe.corp repos/acme/stories/issues/2": STORY });
        expect(r).toEqual({ code: 0, err: "", marked: ["2:AC1"], gaps: ["2:AC2"] });
    });

    it("reads the epic repository when no story repository is declared, and the checkout's own when neither is", async () => {
        const epic = await verdictItems("github:\n  epic-repo: acme/plan\n", { "github.com repos/acme/plan/issues/2": STORY });
        expect(epic).toEqual({ code: 0, err: "", marked: ["2:AC1"], gaps: ["2:AC2"] });
        const own = await verdictItems("github: {}\n", { "github.com repos/acme/widget/issues/2": STORY });
        expect(own).toEqual({ code: 0, err: "", marked: ["2:AC1"], gaps: ["2:AC2"] });
    });

    it("stops on a story it cannot read, naming the story and the repository it read, and writes nothing", async () => {
        const r = await verdictItems("github:\n  epic-repo: acme/plan\n  story-repo: ghe.corp/acme/stories\n", { "github.com repos/acme/plan/issues/2": OTHER_ISSUE });
        expect(r.code).toBe(1);
        expect(r.err).toContain("story-unreadable");
        expect(r.err).toMatch(/story 2\b/);
        expect(r.err).toContain("ghe.corp/acme/stories");
        expect(r.marked).toBeUndefined();
    });
});
