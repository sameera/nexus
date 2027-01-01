/**
 * Where a suite attempt's private temporary folder is made, against a real checkout: under the
 * declared `worktree-path` base, and otherwise under the system temporary folder, never inside the
 * checkout the test command runs in.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defaultRunner } from "@nexus/workspace/run";
import { implementEpicDeps } from "./implement.js";
import { testRunDeps, type TestRunDeps } from "./test-run.js";

let dirs: string[] = [];

afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

const sh = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function temp(prefix: string): string {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
    dirs.push(dir);
    return dir;
}

function declare(root: string, value: string): void {
    fs.mkdirSync(path.join(root, ".nexus", "config"), { recursive: true });
    fs.writeFileSync(path.join(root, ".nexus", "config", "settings.yml"), `github:\n  worktree-path: ${value}\n`);
}

/** A committed checkout, declaring `value` as its worktree base when one is given. */
function checkout(value: string | null): string {
    const cwd = temp("suite-repo-");
    sh(cwd, "init", "-q", "-b", "main");
    sh(cwd, "config", "user.email", "test@example.invalid");
    sh(cwd, "config", "user.name", "Test");
    if (value !== null) declare(cwd, value);
    fs.writeFileSync(path.join(cwd, "a.txt"), "a\n");
    sh(cwd, "add", "-A");
    sh(cwd, "commit", "-q", "-m", "base");
    return cwd;
}

/** What the test command saw as its temporary folder, through implement's own local suite run. */
function seen(cwd: string, suite: TestRunDeps = testRunDeps(defaultRunner)): { tmpdir: string; exists: boolean } {
    const out = path.join(temp("suite-out-"), "seen");
    const r = implementEpicDeps(defaultRunner, suite).runTests(cwd, `printf '%s' "$TMPDIR" > '${out}'; touch "$TMPDIR/leak"`);
    expect(r).toEqual({ ok: true, value: { exitStatus: 0, report: null } });
    const tmpdir = fs.readFileSync(out, "utf8");
    return { tmpdir, exists: fs.existsSync(tmpdir) };
}

const under = (dir: string, parent: string): boolean => !path.relative(parent, dir).startsWith("..") && dir !== parent;

describe("the private temporary folder of a suite attempt", () => {
    it("is made under the declared worktree base, apart from the worktrees, and removed afterwards", () => {
        const base = temp("suite-base-");
        const cwd = checkout(base);
        const s = seen(cwd);
        expect(path.dirname(s.tmpdir)).toBe(path.join(base, "_nexus-tmp"));
        expect(s.exists).toBe(false);
    });

    it("is a fresh folder for each attempt", () => {
        const cwd = checkout(temp("suite-base-"));
        const suite = testRunDeps(defaultRunner);
        expect(seen(cwd, suite).tmpdir).not.toBe(seen(cwd, suite).tmpdir);
    });

    it("is made under the system temporary folder when no worktree base is declared", () => {
        const s = seen(checkout(null));
        expect(path.dirname(s.tmpdir)).toBe(os.tmpdir());
        expect(s.exists).toBe(false);
    });

    it.each(["worktrees", "."])("is never inside the checkout: a base of %s falls back to the system temporary folder", (value) => {
        const cwd = checkout(value);
        const s = seen(cwd);
        expect(path.dirname(s.tmpdir)).toBe(os.tmpdir());
        expect(under(s.tmpdir, cwd)).toBe(false);
        expect(sh(cwd, "status", "--porcelain")).toBe("");
    });

    it("reads the base from the main checkout when the command runs in a linked worktree", () => {
        const base = temp("suite-base-");
        const main = checkout(base);
        const linked = path.join(temp("suite-linked-"), "wt");
        sh(main, "worktree", "add", "-q", "-b", "side", linked);
        declare(linked, temp("suite-other-"));
        expect(path.dirname(seen(linked).tmpdir)).toBe(path.join(base, "_nexus-tmp"));
    });

    it("is never inside the linked worktree the command runs in", () => {
        const linked = path.join(temp("suite-linked-"), "wt");
        const main = checkout(path.join(linked, "base"));
        sh(main, "worktree", "add", "-q", "-b", "side", linked);
        expect(path.dirname(seen(linked).tmpdir)).toBe(os.tmpdir());
    });

    it("keeps the base read first, so a commit the run checks out later cannot move it", () => {
        const base = temp("suite-base-");
        const cwd = checkout(base);
        const suite = testRunDeps(defaultRunner);
        seen(cwd, suite);
        declare(cwd, temp("suite-other-"));
        expect(path.dirname(seen(cwd, suite).tmpdir)).toBe(path.join(base, "_nexus-tmp"));
    });

    it("reports an environment problem, without running the command, when the base cannot be used", () => {
        const notAFolder = path.join(temp("suite-base-"), "file");
        fs.writeFileSync(notAFolder, "");
        const cwd = checkout(notAFolder);
        const r = implementEpicDeps(defaultRunner).runTests(cwd, "exit 0");
        expect(r).toMatchObject({ ok: false, environment: { ran: false } });
    });

    it("hands implement's local run and its head run a full disk as an environment problem", () => {
        const cwd = checkout(null);
        const full: TestRunDeps = { ...testRunDeps(defaultRunner), freeBytes: () => 0 };
        expect(implementEpicDeps(defaultRunner, full).runTests(cwd, "exit 0")).toMatchObject({ ok: false, environment: { ran: false } });
        const head: TestRunDeps = { ...full, prState: () => ({ ok: true, value: { head: sh(cwd, "rev-parse", "HEAD"), base: "main" } }) };
        const r = implementEpicDeps(defaultRunner, head).testRun(cwd, 5, "exit 0");
        expect(r).toMatchObject({ ok: false, environment: { ran: false } });
        expect(r.ok ? "" : r.message).toMatch(/Environment problem/);
    });
});

describe("folders an interrupted run left under the worktree base", () => {
    const HOUR = 60 * 60 * 1000;

    /** A folder named `name` under `parent`, holding a file and last modified `hours` ago. */
    function leftover(parent: string, name: string, hours: number): string {
        const dir = path.join(parent, name);
        fs.mkdirSync(path.join(dir, "inner"), { recursive: true });
        fs.writeFileSync(path.join(dir, "inner", "fixture"), "x");
        const at = new Date(Date.now() - hours * HOUR);
        fs.utimesSync(dir, at, at);
        return dir;
    }

    function declared(): { cwd: string; parent: string } {
        const base = temp("suite-base-");
        const parent = path.join(base, "_nexus-tmp");
        fs.mkdirSync(parent);
        return { cwd: checkout(base), parent };
    }

    it("removes one over a day old and keeps a recent one, which another run may be using", () => {
        const { cwd, parent } = declared();
        const old = leftover(parent, "s-old111", 25);
        const recent = leftover(parent, "s-new111", 23);
        seen(cwd);
        expect(fs.existsSync(old)).toBe(false);
        expect(fs.existsSync(recent)).toBe(true);
    });

    it("keeps whatever it did not make, however old", () => {
        const { cwd, parent } = declared();
        const other = leftover(parent, "notes", 100);
        const beside = leftover(path.dirname(parent), "s-beside", 100);
        const system = leftover(os.tmpdir(), `s-${path.basename(path.dirname(parent))}`, 100);
        dirs.push(system);
        seen(cwd);
        expect([other, beside, system].map((d) => fs.existsSync(d))).toEqual([true, true, true]);
    });

    it("leaves the system temporary folder alone when no worktree base is declared", () => {
        const system = leftover(os.tmpdir(), `s-${path.basename(temp("suite-id-"))}`, 100);
        dirs.push(system);
        seen(checkout(null));
        expect(fs.existsSync(system)).toBe(true);
    });

    // Permissions do not stop root, and Windows does not honour them.
    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("still runs when one cannot be removed, and removes the others", () => {
        const { cwd, parent } = declared();
        const stuck = leftover(parent, "s-stuck1", 48);
        const old = leftover(parent, "s-old222", 48);
        fs.chmodSync(path.join(stuck, "inner"), 0o500);
        try {
            seen(cwd);
            expect(fs.existsSync(stuck)).toBe(true);
            expect(fs.existsSync(old)).toBe(false);
        } finally {
            fs.chmodSync(path.join(stuck, "inner"), 0o700);
        }
    });
});
