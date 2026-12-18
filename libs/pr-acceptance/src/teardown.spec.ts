import * as fs from "node:fs";
import * as path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { builtinWorktreeBase, legacyBuiltinWorktreeBase } from "@nexus/pr-worktree/worktree";
import { harnessTempRoots, teardown } from "./teardown.js";
import { MARKER_PATH, MARKER_SIGNATURE, SCRATCH_REPO_NAME, harnessRoot, legacyHarnessRoot } from "./names.js";
import { type Route, callsMatching, fakeRunner, initRepo, makeTempDir, sh, writeCommit } from "./harness-fixtures.js";
import { defaultRunner } from "./run.js";

const tracked: string[] = [];
afterAll(() => {
    for (const d of tracked) fs.rmSync(d, { recursive: true, force: true });
});

const NWO = `sameera/${SCRATCH_REPO_NAME}`;

const LOGIN: Route = { match: "gh api user", result: { stdout: "sameera\n" } };
const SCOPES: Route = { match: "gh auth status", result: { stdout: "Token scopes: 'repo', 'delete_repo'\n" } };
const EXISTS: Route = { match: "gh repo view", result: { stdout: JSON.stringify({ url: `https://github.com/${NWO}` }) } };
const GONE: Route = { match: "gh repo view", result: { status: 1, stderr: "Could not resolve to a Repository" } };
const OWN_MARKER: Route = {
    match: `gh api repos/${NWO}/contents/${MARKER_PATH}`,
    result: {
        stdout: Buffer.from(
            `signature: ${MARKER_SIGNATURE}\nnameWithOwner: ${NWO}\ntoolchainCommit: ${"a".repeat(40)}\nprovisionedAt: 2026-07-20\n`,
        ).toString("base64"),
    },
};
const NO_MARKER: Route = { match: "gh api repos/", result: { status: 1, stderr: "Not Found" } };

/** A host checkout plus a clone that carries a worktree, under the harness's temp root. */
function world(opts: { hostWorktree?: boolean; hostBranch?: boolean; cloneWorktree?: boolean; hostWorktreeRoot?: string } = {}) {
    const host = path.join(makeTempDir(tracked), "nexus");
    initRepo(host);
    writeCommit(host, "a.txt", "a\n", "C0");

    // The clone lives under the harness temp root, as it does in a real run.
    const scratchRoot = path.join(harnessRoot(), `spec-${process.pid}-${Math.random().toString(16).slice(2)}`);
    tracked.push(scratchRoot);
    const clone = path.join(scratchRoot, "clone");
    initRepo(clone);
    writeCommit(clone, "a.txt", "a\n", "C0");

    if (opts.cloneWorktree) {
        sh(clone, "git", "worktree", "add", "--detach", path.join(scratchRoot, "wt"), "HEAD");
    }
    if (opts.hostWorktree) {
        sh(host, "git", "worktree", "add", "--detach", path.join(opts.hostWorktreeRoot ?? scratchRoot, "host-wt"), "HEAD");
    }
    if (opts.hostBranch) {
        sh(host, "git", "branch", "acceptance/leftover");
    }
    return { host, clone, harnessRoot: scratchRoot };
}

function runner(routes: Route[]) {
    return fakeRunner(routes, defaultRunner);
}

describe("the harness's temp roots", () => {
    it("cover the per-user harness root, the pre-upgrade shared one, the per-user pr-worktree base and the pre-upgrade shared one", () => {
        const roots = harnessTempRoots();
        expect(roots).toContain(harnessRoot());
        expect(roots).toContain(legacyHarnessRoot());
        expect(roots).toContain(builtinWorktreeBase());
        expect(roots).toContain(legacyBuiltinWorktreeBase());
    });
});

describe("teardown", () => {
    it("deletes the scratch repo and leaves zero local residue", () => {
        const w = world({ cloneWorktree: true, hostBranch: true });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok ? "ok" : r.error).toBe("ok");
        if (!r.ok) return;
        expect(r.value.remoteDeleted).toBe(true);
        expect(r.value.residue.clean).toBe(true);
        expect(fs.existsSync(w.clone)).toBe(false);
        expect(sh(w.host, "git", "worktree", "list")).not.toContain("host-wt");
        expect(sh(w.host, "git", "branch", "--list")).not.toContain("acceptance/leftover");
    });

    it("removes a worktree the flow left registered in the host checkout", () => {
        const w = world({ hostWorktree: true });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.removedLocal.some((p) => p.includes("host-wt"))).toBe(true);
        expect(r.value.residue.hostWorktrees).toEqual([]);
    });

    it("removes a worktree opened under the pre-upgrade shared base", () => {
        // A worktree made before the base was scoped per user is still registered under the old
        // path; teardown has to find it there or it is left behind.
        // The real shared base may belong to another account, so the worktree lives in a scratch
        // dir that the run treats as the legacy base.
        const legacyRoot = path.join(makeTempDir(tracked), "legacy-base");
        fs.mkdirSync(legacyRoot, { recursive: true });
        const w = world({ hostWorktree: true, hostWorktreeRoot: legacyRoot });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false, extraTempRoots: [legacyRoot] });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.removedLocal.some((p) => p.includes("host-wt"))).toBe(true);
        expect(r.value.residue.hostWorktrees).toEqual([]);
    });

    it("removes a worktree opened under the per-user base", () => {
        const userRoot = path.join(builtinWorktreeBase(), `spec-${process.pid}-${Math.random().toString(16).slice(2)}`);
        fs.mkdirSync(userRoot, { recursive: true });
        tracked.push(userRoot);
        const w = world({ hostWorktree: true, hostWorktreeRoot: userRoot });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.removedLocal.some((p) => p.includes("host-wt"))).toBe(true);
        expect(r.value.residue.hostWorktrees).toEqual([]);
    });

    it("keeps the repo and prints its URL on keep-alive, while still removing local residue", () => {
        const w = world({ cloneWorktree: true });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: true });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.remoteDeleted).toBe(false);
        expect(r.value.survivingUrl).toBe(`https://github.com/${NWO}`);
        expect(callsMatching(run, "gh repo delete")).toEqual([]);
        expect(fs.existsSync(w.clone)).toBe(false);
        expect(r.value.residue.clean).toBe(true);
    });

    it("refuses to delete a repo that does not carry the harness's own marker", () => {
        const w = world();
        const run = runner([LOGIN, SCOPES, EXISTS, NO_MARKER]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.problem).toBe("marker-mismatch");
        expect(callsMatching(run, "gh repo delete")).toEqual([]);
    });

    it("still removes local residue when the remote delete is refused", () => {
        const w = world({ cloneWorktree: true });
        const run = runner([LOGIN, SCOPES, EXISTS, NO_MARKER]);
        teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(fs.existsSync(w.clone)).toBe(false);
    });

    it("converges when run twice — a repo that is already gone is success", () => {
        const w = world();
        const run = runner([LOGIN, SCOPES, GONE]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.remoteDeleted).toBe(false);
        expect(r.value.residue.clean).toBe(true);
        expect(callsMatching(run, "gh repo delete")).toEqual([]);
    });

    it("needs no state from provision — it derives its targets from the deterministic name", () => {
        const w = world();
        fs.rmSync(w.clone, { recursive: true, force: true });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.nameWithOwner).toBe(NWO);
        expect(r.value.remoteDeleted).toBe(true);
    });

    it("never removes an unrelated worktree the maintainer keeps in the host checkout", () => {
        const w = world();
        const mine = path.join(makeTempDir(tracked), "my-feature-wt");
        sh(w.host, "git", "worktree", "add", "--detach", mine, "HEAD");
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(fs.existsSync(mine)).toBe(true);
        // It is reported as residue, but it is the maintainer's to remove, not the harness's.
        expect(r.value.residue.hostWorktrees.length).toBe(1);
        expect(r.value.removedLocal.some((p) => p.includes("my-feature-wt"))).toBe(false);
    });

    it("never removes a branch outside the harness prefix", () => {
        const w = world();
        sh(w.host, "git", "branch", "feature/mine");
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(sh(w.host, "git", "branch", "--list")).toContain("feature/mine");
    });

    it("leaves the run's emitted evidence in place", () => {
        const w = world();
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.evidencePath).toContain("evidence");
        expect(r.value.evidencePath.startsWith(w.clone)).toBe(false);
    });

    it("reports a failing remote delete instead of claiming the repo is gone", () => {
        const w = world();
        const run = runner([
            LOGIN,
            SCOPES,
            EXISTS,
            OWN_MARKER,
            { match: "gh repo delete", result: { status: 1, stderr: "must have admin rights" } },
        ]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.problem).toBe("gh-failed");
        expect(r.error.message).toContain("admin rights");
    });

    it("fails clearly when gh cannot report an identity to derive the target from", () => {
        const w = world();
        const run = runner([{ match: "gh api user", result: { status: 1, stderr: "not logged in" } }]);
        const r = teardown(run, { sourceRepoRoot: w.host, cloneDir: w.clone, keepAlive: false });
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.problem).toBe("gh-unauthenticated");
    });
});

describe("teardown — manual cleanup", () => {
    it("leaves the repo standing and reports why, while still removing every local trace", () => {
        const w = world({ cloneWorktree: true, hostBranch: true });
        const run = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER]);
        const r = teardown(run, {
            sourceRepoRoot: w.host,
            cloneDir: w.clone,
            keepAlive: false,
            manualTeardown: true,
        });
        expect(r.ok ? "ok" : r.error).toBe("ok");
        if (!r.ok) return;
        expect(r.value.remoteDisposition).toBe("manual");
        expect(r.value.remoteDeleted).toBe(false);
        expect(r.value.survivingUrl).toBe(`https://github.com/${NWO}`);
        expect(callsMatching(run, "gh repo delete")).toEqual([]);
        // Local residue is the part that must never be skipped, whatever the remote does.
        expect(fs.existsSync(w.clone)).toBe(false);
        expect(sh(w.host, "git", "branch", "--list")).not.toContain("acceptance/leftover");
        expect(r.value.residue.clean).toBe(true);
    });

    it("succeeds on a credential that could never have deleted anything", () => {
        const w = world();
        const noDelete: Route = { match: "gh auth status", result: { stdout: "Token scopes: 'repo'\n" } };
        const run = runner([LOGIN, noDelete, EXISTS, OWN_MARKER]);
        const r = teardown(run, {
            sourceRepoRoot: w.host,
            cloneDir: w.clone,
            keepAlive: false,
            manualTeardown: true,
        });
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.remoteDisposition).toBe("manual");
        expect(callsMatching(run, "gh repo delete")).toEqual([]);
    });

    it("distinguishes a manual hand-off from a keep-alive and from a repo already gone", () => {
        const kept = world();
        const keptRun = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER]);
        const a = teardown(keptRun, { sourceRepoRoot: kept.host, cloneDir: kept.clone, keepAlive: true });
        expect(a.ok && a.value.remoteDisposition).toBe("kept-alive");

        const absent = world();
        const absentRun = runner([LOGIN, SCOPES, GONE]);
        const b = teardown(absentRun, { sourceRepoRoot: absent.host, cloneDir: absent.clone, keepAlive: false });
        expect(b.ok && b.value.remoteDisposition).toBe("already-gone");

        const deleted = world();
        const deletedRun = runner([LOGIN, SCOPES, EXISTS, OWN_MARKER, { match: "gh repo delete" }]);
        const c = teardown(deletedRun, { sourceRepoRoot: deleted.host, cloneDir: deleted.clone, keepAlive: false });
        expect(c.ok && c.value.remoteDisposition).toBe("deleted");
    });
});
