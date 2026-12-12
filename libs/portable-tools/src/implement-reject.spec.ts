/**
 * The platform side of the story check (epic #1099, story #1103, D4, D7), against a real git
 * repository: setting a rejected story's work aside moves only the local branch, keeps every byte of
 * that work under a named local reference, and leaves the checkout clean for a re-run; the local
 * suite run reports the command's exit status and posts nothing.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defaultRunner } from "@nexus/workspace/run";
// The resolver library keeps its gh fixture unexported (it is not part of the published payload).
import { makeGhRunner } from "../../epic-resolve/src/gh-fixtures.js";
import { implementEpicDeps, rejectedRef } from "./implement.js";

let dirs: string[] = [];

afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

const sh = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** A repository on branch nxs/epic-7 with one checked commit, then one unchecked commit. */
function repo(): { cwd: string; checked: string; unchecked: string } {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "implement-reject-"));
    dirs.push(cwd);
    sh(cwd, "init", "-q", "-b", "nxs/epic-7");
    sh(cwd, "config", "user.email", "test@example.invalid");
    sh(cwd, "config", "user.name", "Test");
    fs.writeFileSync(path.join(cwd, "a.txt"), "checked\n");
    sh(cwd, "add", "-A");
    sh(cwd, "commit", "-q", "-m", "story 1\n\nCloses #1");
    const checked = sh(cwd, "rev-parse", "HEAD");
    fs.writeFileSync(path.join(cwd, "b.txt"), "unchecked\n");
    sh(cwd, "add", "-A");
    sh(cwd, "commit", "-q", "-m", "story 2\n\nCloses #2");
    return { cwd, checked, unchecked: sh(cwd, "rev-parse", "HEAD") };
}

describe("setting a rejected story's work aside in a real checkout (epic #1099, story #1103)", () => {
    const deps = implementEpicDeps(defaultRunner);

    it("moves the local branch back to the last checked commit and keeps the rejected commit under the named reference (1099:G13)", () => {
        const { cwd, checked, unchecked } = repo();
        const ref = rejectedRef(7, 2);
        const r = deps.rejectWork(cwd, "nxs/epic-7", checked, ref, "rejected");
        expect(r).toEqual({ ok: true, value: { kept: true } });
        expect(sh(cwd, "rev-parse", "nxs/epic-7")).toBe(checked);
        expect(sh(cwd, "rev-parse", ref)).toBe(unchecked);
        expect(sh(cwd, "status", "--porcelain")).toBe("");
        expect(fs.existsSync(path.join(cwd, "b.txt"))).toBe(false);
    });

    it("keeps uncommitted work too, in a commit on the named reference, and leaves the tree clean (1099:G13)", () => {
        const { cwd, checked } = repo();
        fs.writeFileSync(path.join(cwd, "c.txt"), "left behind\n");
        fs.writeFileSync(path.join(cwd, "a.txt"), "edited\n");
        const ref = rejectedRef(7, 2);
        const r = deps.rejectWork(cwd, "nxs/epic-7", checked, ref, "nexus implement: rejected");
        expect(r.ok && r.value.kept).toBe(true);
        expect(sh(cwd, "status", "--porcelain")).toBe("");
        expect(sh(cwd, "rev-parse", "HEAD")).toBe(checked);
        expect(sh(cwd, "show", `${ref}:c.txt`)).toBe("left behind");
        expect(sh(cwd, "show", `${ref}:a.txt`)).toBe("edited");
        expect(sh(cwd, "show", `${ref}:b.txt`)).toBe("unchecked");
        expect(sh(cwd, "log", "-1", "--format=%s", ref)).toBe("nexus implement: rejected");
    });

    it("keeps nothing and moves nothing when the session left nothing behind", () => {
        const { cwd, unchecked } = repo();
        const r = deps.rejectWork(cwd, "nxs/epic-7", unchecked, rejectedRef(7, 3), "rejected");
        expect(r).toEqual({ ok: true, value: { kept: false } });
        expect(sh(cwd, "rev-parse", "HEAD")).toBe(unchecked);
        expect(() => sh(cwd, "rev-parse", "--verify", "--quiet", rejectedRef(7, 3))).toThrow();
    });

    it("moves only the branch pointer when the checkout is on another branch, leaving that checkout's files alone", () => {
        const { cwd, checked, unchecked } = repo();
        sh(cwd, "switch", "-q", "-c", "elsewhere");
        fs.writeFileSync(path.join(cwd, "mine.txt"), "not the run's\n");
        const r = deps.rejectWork(cwd, "nxs/epic-7", checked, rejectedRef(7, 2), "rejected");
        expect(r.ok && r.value.kept).toBe(true);
        expect(sh(cwd, "rev-parse", "nxs/epic-7")).toBe(checked);
        expect(sh(cwd, "rev-parse", rejectedRef(7, 2))).toBe(unchecked);
        expect(fs.readFileSync(path.join(cwd, "mine.txt"), "utf8")).toBe("not the run's\n");
    });
});

describe("the local suite run of the story check (epic #1099, story #1103)", () => {
    const deps = implementEpicDeps(defaultRunner);

    it("reports the command's exit status and gives it a report path outside the checkout (1099:G10)", () => {
        const { cwd } = repo();
        expect(deps.runTests(cwd, "exit 0")).toEqual({ ok: true, value: { exitStatus: 0, report: null } });
        expect(deps.runTests(cwd, "exit 3")).toEqual({ ok: true, value: { exitStatus: 3, report: null } });
        expect(deps.runTests(cwd, 'case "$NEXUS_TEST_REPORT" in "$PWD"*) exit 9;; "") exit 8;; *) exit 0;; esac')).toEqual({ ok: true, value: { exitStatus: 0, report: null } });
        expect(sh(cwd, "status", "--porcelain")).toBe("");
    });

    it("reads every test case of the report the command writes, with the file each is filed under (1151:G15)", () => {
        const { cwd } = repo();
        const xml = '<testsuites><testsuite><testcase classname="src/a.spec.ts" name="works"/><testcase classname="src/b.spec.ts" name="breaks"><failure/></testcase></testsuite></testsuites>';
        const r = deps.runTests(cwd, `printf '%s' '${xml}' > "$NEXUS_TEST_REPORT"; exit 1`);
        expect(r).toEqual({
            ok: true,
            value: {
                exitStatus: 1,
                report: [
                    { name: "works", file: "src/a.spec.ts", outcome: "passed" },
                    { name: "breaks", file: "src/b.spec.ts", outcome: "failed" },
                ],
            },
        });
    });

    it("names the files a commit changes (1151:G15)", () => {
        const { cwd, checked, unchecked } = repo();
        expect(deps.changedFiles(cwd, checked, unchecked)).toEqual(["b.txt"]);
    });
});

describe("the preflight's real resolve step (epic #1099, story #1100)", () => {
    /** A single-repo checkout: settings, no workspace manifest. */
    function singleRepo(): string {
        const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "implement-resolve-"));
        dirs.push(cwd);
        sh(cwd, "init", "-q", "-b", "main");
        fs.mkdirSync(path.join(cwd, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(cwd, ".nexus", "config", "settings.yml"), "github:\n  classification: labels\n");
        return cwd;
    }
    const graph = {
        epic: { number: 7, title: "Epic", body: "# Epic: Epic\n\n## Description\n\nDo it." },
        stories: [
            { number: 8, title: "One", body: "**As a** lead **I want** one.", blockedBy: [] },
            { number: 9, title: "Two", body: "**As a** lead **I want** two.", blockedBy: [8] },
        ],
    };

    it("resolves an epic in a single-repo checkout, naming its issues repository and writing the epic it hands to sessions (1099:G1, 1099:G2)", () => {
        const cwd = singleRepo();
        const r = implementEpicDeps(makeGhRunner(graph)).resolveEpic(cwd, 7, true);
        expect(r.ok, r.ok ? "" : r.message).toBe(true);
        if (!r.ok) return;
        expect(r.value.issuesRepo).toBe("acme/app");
        expect(r.value.stories).toEqual([8, 9]);
        expect(fs.readFileSync(r.value.epicPath, "utf8")).toContain("### Story #9: Two");
        expect(path.basename(r.value.epicPath)).toBe("implement-epic.md");
    });

    it("keeps the run's copy apart from the epic.md that analyze's live resolve rewrites (1099:G2)", () => {
        const cwd = singleRepo();
        const first = implementEpicDeps(makeGhRunner(graph)).resolveEpic(cwd, 7, true);
        if (!first.ok) throw new Error(first.message);
        const before = fs.readFileSync(first.value.epicPath, "utf8");
        // What analyze's own `nexus epic-resolve` step writes, from a graph edited since.
        const verbCopy = path.join(cwd, ".nexus", "tmp", "epic-7", "epic.md");
        fs.writeFileSync(verbCopy, "# a later resolve\n");
        expect(first.value.epicPath).not.toBe(verbCopy);
        expect(fs.readFileSync(first.value.epicPath, "utf8")).toBe(before);
    });

    it("prints the workspace status when the workspace cannot be resolved (1099:G1)", () => {
        const cwd = singleRepo();
        fs.writeFileSync(path.join(cwd, ".nexus", "config", "workspace.yml"), "not: [valid\n");
        const r = implementEpicDeps(makeGhRunner(graph)).resolveEpic(cwd, 7, true);
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.message).toMatch(/Workspace resolution failed/);
    });

    it("leaves the preflight's resolved epic as it was on a re-read that does not write (1099:G2)", () => {
        const cwd = singleRepo();
        const deps = implementEpicDeps(makeGhRunner(graph));
        const first = deps.resolveEpic(cwd, 7, true);
        if (!first.ok) throw new Error(first.message);
        const before = fs.readFileSync(first.value.epicPath, "utf8");
        const edited = { ...graph, stories: [...graph.stories, { number: 10, title: "Three", body: "**As a** lead **I want** three.", blockedBy: [] }] };
        const again = implementEpicDeps(makeGhRunner(edited)).resolveEpic(cwd, 7, false);
        expect(again.ok && again.value.epicPath).toBe(first.value.epicPath);
        expect(again.ok && again.value.stories).toEqual([8, 9, 10]);
        expect(fs.readFileSync(first.value.epicPath, "utf8")).toBe(before);
    });

    it("stops with the resolver's own diagnostic when the epic cannot be resolved (1099:G1)", () => {
        const cwd = singleRepo();
        const r = implementEpicDeps(makeGhRunner({ ...graph, failIssueView: new Set([7]) })).resolveEpic(cwd, 7, true);
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.message).toMatch(/^epic-resolve epic-not-found: /);
    });
});

describe("checking a commit the remote does not hold in a real checkout (epic #1099, story #1103)", () => {
    const deps = implementEpicDeps(defaultRunner);

    it("runs the suite at an older commit of the run branch without moving the branch, then returns to it (1099:G10)", () => {
        const { cwd, checked, unchecked } = repo();
        expect(deps.detach(cwd, checked)).toEqual({ ok: true, value: null });
        expect(deps.runTests(cwd, "test ! -e b.txt")).toEqual({ ok: true, value: { exitStatus: 0, report: null } });
        expect(sh(cwd, "rev-parse", "nxs/epic-7")).toBe(unchecked);
        expect(deps.switchBranch(cwd, "nxs/epic-7")).toEqual({ ok: true, value: null });
        expect(sh(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("nxs/epic-7");
        expect(fs.existsSync(path.join(cwd, "b.txt"))).toBe(true);
    });

    it("reports a commit it cannot check out", () => {
        const { cwd } = repo();
        expect(deps.detach(cwd, "0000000000000000000000000000000000000000").ok).toBe(false);
    });
});
