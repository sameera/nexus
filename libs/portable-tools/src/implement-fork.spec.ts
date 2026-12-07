/**
 * The run branch in a fork checkout, against real git repositories: `origin` is the lead's fork, and
 * the pull request lives in the repository gh resolves, which another remote names. The run pushes to
 * the fork, cuts and measures the branch against the pull request repository's base, and opens and
 * finds the pull request with its head named in the fork.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defaultRunner, type Runner } from "@nexus/workspace/run";
import { implementEpicDeps, remoteRepo } from "./implement.js";

let dirs: string[] = [];

afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

const sh = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

const BRANCH = "nxs/epic-7";

function commit(cwd: string, file: string, message: string): string {
    fs.writeFileSync(path.join(cwd, file), `${message}\n`);
    sh(cwd, "add", "-A");
    sh(cwd, "commit", "-q", "-m", message);
    return sh(cwd, "rev-parse", "HEAD");
}

/**
 * Bare repositories at `<tmp>/<owner>/widget.git`, so each remote URL names its owner. The upstream
 * main is one commit ahead of the fork's main, as a fork that was not synced is.
 */
function forkCheckout(): { cwd: string; upstreamTip: string; forkTip: string; fork: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "implement-fork-"));
    dirs.push(root);
    const upstream = path.join(root, "acme", "widget.git");
    const fork = path.join(root, "me", "widget.git");
    for (const bare of [upstream, fork]) {
        fs.mkdirSync(bare, { recursive: true });
        sh(bare, "init", "-q", "--bare", "-b", "main");
    }
    const cwd = path.join(root, "work");
    fs.mkdirSync(cwd);
    sh(cwd, "init", "-q", "-b", "main");
    sh(cwd, "config", "user.email", "test@example.invalid");
    sh(cwd, "config", "user.name", "Test");
    sh(cwd, "remote", "add", "origin", fork);
    sh(cwd, "remote", "add", "upstream", upstream);
    const forkTip = commit(cwd, "a.txt", "first");
    sh(cwd, "push", "-q", "origin", "main");
    const upstreamTip = commit(cwd, "b.txt", "second");
    sh(cwd, "push", "-q", "upstream", "main");
    return { cwd, upstreamTip, forkTip, fork };
}

/** Real git; gh answers as a checkout whose pull request repository is `prRepo`, recording every call. */
function runner(prRepo: string, prs: { number: number; owner: string }[] = []): { run: Runner; gh: string[][] } {
    const gh: string[][] = [];
    const run: Runner = (cmd, args, opts) => {
        if (cmd !== "gh") return defaultRunner(cmd, args, opts);
        gh.push(args);
        const ok = (stdout: string) => ({ status: 0, stdout, stderr: "" });
        if (args[0] === "repo" && args[1] === "view") return ok(`${prRepo}\n`);
        if (args[0] === "pr" && args[1] === "create") return ok(`https://github.com/${prRepo}/pull/12\n`);
        if (args[0] === "pr" && args[1] === "list") {
            return ok(JSON.stringify(prs.map((p) => ({ number: p.number, headRepositoryOwner: { login: p.owner } }))));
        }
        return { status: 1, stdout: "", stderr: `unexpected gh ${args.join(" ")}` };
    };
    return { run, gh };
}

/** The `--head` value the recorded pull request creation passed. */
const createdHead = (gh: string[][]): string | undefined => {
    const create = gh.find((a) => a[0] === "pr" && a[1] === "create") ?? [];
    return create[create.indexOf("--head") + 1];
};

describe("the remote URL's repository", () => {
    it.each([
        ["https://github.com/acme/widget", "acme/widget"],
        ["https://github.com/acme/widget.git", "acme/widget"],
        ["git@github.com:acme/widget.git", "acme/widget"],
        ["ssh://git@github.com/acme/widget.git", "acme/widget"],
        ["/tmp/x/acme/widget.git", "acme/widget"],
    ])("reads %s as %s", (url, repo) => {
        expect(remoteRepo(url)).toBe(repo);
    });

    it("reads no repository from a URL without an owner", () => {
        expect(remoteRepo("widget")).toBeNull();
    });
});

describe("a run in a fork checkout", () => {
    it("opens the pull request with its head named in the fork", () => {
        const { cwd } = forkCheckout();
        const { run, gh } = runner("acme/widget");
        const r = implementEpicDeps(run).createPr(cwd, { base: "main", branch: BRANCH, title: "t", body: "b" });
        expect(r).toEqual({ ok: true, value: 12 });
        expect(createdHead(gh)).toBe(`me:${BRANCH}`);
    });

    it("cuts the run branch from the pull request repository's base, not the fork's older copy", () => {
        const { cwd, upstreamTip } = forkCheckout();
        const deps = implementEpicDeps(runner("acme/widget").run);
        expect(deps.fetch(cwd, BRANCH, "main")).toEqual({ ok: true, value: null });
        expect(deps.createBranch(cwd, BRANCH, "main")).toEqual({ ok: true, value: upstreamTip });
        expect(deps.forkPoint(cwd, BRANCH, "main")).toBe(upstreamTip);
    });

    it("still pushes the run branch to the fork and reads its tip there", () => {
        const { cwd, fork, upstreamTip } = forkCheckout();
        const deps = implementEpicDeps(runner("acme/widget").run);
        deps.fetch(cwd, BRANCH, "main");
        deps.createBranch(cwd, BRANCH, "main");
        expect(deps.push(cwd, BRANCH)).toEqual({ ok: true, value: null });
        expect(sh(fork, "rev-parse", BRANCH)).toBe(upstreamTip);
        expect(deps.fetch(cwd, BRANCH, "main")).toEqual({ ok: true, value: upstreamTip });
    });

    it("finds only the open pull request whose head is in the fork", () => {
        const { cwd } = forkCheckout();
        const deps = implementEpicDeps(runner("acme/widget", [{ number: 3, owner: "someone-else" }, { number: 4, owner: "Me" }]).run);
        expect(deps.openPr(cwd, BRANCH)).toEqual({ ok: true, value: 4 });
    });

    it("finds no pull request when only another fork has one on the same branch name", () => {
        const { cwd } = forkCheckout();
        const deps = implementEpicDeps(runner("acme/widget", [{ number: 3, owner: "someone-else" }]).run);
        expect(deps.openPr(cwd, BRANCH)).toEqual({ ok: true, value: null });
    });
});

describe("a run in a checkout whose origin is the pull request repository", () => {
    it("names the head by the branch alone and cuts from origin's base", () => {
        const { cwd, forkTip } = forkCheckout();
        const { run, gh } = runner("me/widget", [{ number: 6, owner: "me" }]);
        const deps = implementEpicDeps(run);
        deps.fetch(cwd, BRANCH, "main");
        expect(deps.createBranch(cwd, BRANCH, "main")).toEqual({ ok: true, value: forkTip });
        deps.createPr(cwd, { base: "main", branch: BRANCH, title: "t", body: "b" });
        expect(createdHead(gh)).toBe(BRANCH);
        expect(deps.openPr(cwd, BRANCH)).toEqual({ ok: true, value: 6 });
    });
});
