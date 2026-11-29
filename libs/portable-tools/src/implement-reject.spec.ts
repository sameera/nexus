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
        expect(deps.runTests(cwd, "exit 0")).toEqual({ ok: true, value: { exitStatus: 0 } });
        expect(deps.runTests(cwd, "exit 3")).toEqual({ ok: true, value: { exitStatus: 3 } });
        expect(deps.runTests(cwd, 'case "$NEXUS_TEST_REPORT" in "$PWD"*) exit 9;; "") exit 8;; *) exit 0;; esac')).toEqual({ ok: true, value: { exitStatus: 0 } });
        expect(sh(cwd, "status", "--porcelain")).toBe("");
    });
});
