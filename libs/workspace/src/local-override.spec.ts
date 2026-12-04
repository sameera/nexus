import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type ResolveResult, type ResolvedWorkspace, resolveWorkspace } from "./resolve";
import { readSettingsSections } from "./config-files";

const MANIFEST = `hub:
  name: docs-hub
  remote: git@github.com:acme/docs-hub.git
members:
  - name: web-app
    remote: git@github.com:acme/web-app.git
  - name: api
    remote: https://github.com/acme/api.git
`;

const POINTER = `hub:
  name: docs-hub
  remote: git@github.com:acme/docs-hub.git
`;

const dirs: string[] = [];

afterEach(() => {
    for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tmp(): string {
    const d: string = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-local-")));
    dirs.push(d);
    return d;
}

function write(root: string, rel: string, content: string): void {
    const file: string = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
}

function git(cwd: string, ...args: string[]): void {
    execFileSync("git", args, { cwd, stdio: "ignore" });
}

/** A git repo at `dir` with one commit holding `files`. */
function repo(dir: string, files: Record<string, string>): string {
    fs.mkdirSync(dir, { recursive: true });
    git(dir, "init", "-q");
    for (const [rel, content] of Object.entries(files)) write(dir, rel, content);
    git(dir, "add", "-A");
    git(dir, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init");
    return dir;
}

function asWorkspace(result: ResolveResult): ResolvedWorkspace {
    if (!result.ok) throw new Error(`expected ok, got: ${result.error.message}`);
    if (result.workspace.mode !== "workspace") throw new Error("expected workspace mode");
    return result.workspace;
}

describe("hub.local.yml — a member finds a hub checked out elsewhere", () => {
    it("resolves the hub from the path the local file names", () => {
        const base: string = tmp();
        repo(path.join(base, "elsewhere", "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        const member: string = repo(path.join(base, "ws", "web-app"), { ".nexus/config/hub.yml": POINTER });
        write(member, ".nexus/config/hub.local.yml", "hub:\n  path: ../../elsewhere/docs-hub\n");

        const ws: ResolvedWorkspace = asWorkspace(resolveWorkspace(member));
        expect(ws.hubRoot).toBe(path.join(base, "elsewhere", "docs-hub"));
    });

    it("names the local file when the hub is not at the path it gives", () => {
        const base: string = tmp();
        const member: string = repo(path.join(base, "web-app"), { ".nexus/config/hub.yml": POINTER });
        write(member, ".nexus/config/hub.local.yml", "hub:\n  path: /nowhere/docs-hub\n");

        const result: ResolveResult = resolveWorkspace(member);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.problem).toBe("missing-hub-checkout");
        expect(result.error.message).toContain("hub.local.yml");
    });

    it("refuses a local file that holds anything but hub.path", () => {
        const base: string = tmp();
        repo(path.join(base, "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        const member: string = repo(path.join(base, "web-app"), { ".nexus/config/hub.yml": POINTER });
        write(member, ".nexus/config/hub.local.yml", "hub:\n  path: ../docs-hub\n  name: other\n");

        const result: ResolveResult = resolveWorkspace(member);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.file).toContain("hub.local.yml");
        expect(result.error.problem).toBe("unknown-key");
    });

    it("does not make a checkout a member on its own", () => {
        const base: string = tmp();
        const single: string = repo(path.join(base, "solo"), {});
        write(single, ".nexus/config/hub.local.yml", "hub:\n  path: ../docs-hub\n");

        const result: ResolveResult = resolveWorkspace(single);
        expect(result.ok && result.workspace.mode).toBe("single-repo");
    });

    it("suggests hub.local.yml when the hub is missing and no local file exists", () => {
        const base: string = tmp();
        const member: string = repo(path.join(base, "web-app"), { ".nexus/config/hub.yml": POINTER });

        const result: ResolveResult = resolveWorkspace(member);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.message).toContain("hub.local.yml");
    });
});

describe("a member run from a linked worktree", () => {
    it("finds the hub beside the primary checkout with no local file", () => {
        const base: string = tmp();
        repo(path.join(base, "repos", "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        const member: string = repo(path.join(base, "repos", "web-app"), { ".nexus/config/hub.yml": POINTER });
        const worktree: string = path.join(base, "worktrees", "epic-654-dev-mode-help");
        git(member, "worktree", "add", "-q", "-b", "epic-654", worktree);

        const ws: ResolvedWorkspace = asWorkspace(resolveWorkspace(worktree));
        expect(ws.hubRoot).toBe(path.join(base, "repos", "docs-hub"));
    });

    it("uses the primary checkout's hub.local.yml, read against the primary checkout", () => {
        const base: string = tmp();
        repo(path.join(base, "hubs", "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        const member: string = repo(path.join(base, "repos", "web-app"), { ".nexus/config/hub.yml": POINTER });
        write(member, ".nexus/config/hub.local.yml", "hub:\n  path: ../../hubs/docs-hub\n");
        const worktree: string = path.join(base, "worktrees", "epic-654");
        git(member, "worktree", "add", "-q", "-b", "epic-654", worktree);

        const ws: ResolvedWorkspace = asWorkspace(resolveWorkspace(worktree));
        expect(ws.hubRoot).toBe(path.join(base, "hubs", "docs-hub"));
    });
});

describe("workspace.local.yml — a hub places members checked out elsewhere", () => {
    it("reports a member present at the path the local file names", () => {
        const base: string = tmp();
        const hub: string = repo(path.join(base, "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        fs.mkdirSync(path.join(base, "code", "api"), { recursive: true });
        write(hub, ".nexus/config/workspace.local.yml", "members:\n  api:\n    path: ../code/api\n");

        const ws: ResolvedWorkspace = asWorkspace(resolveWorkspace(hub));
        const api = ws.members.find((m) => m.name === "api");
        expect(api?.expectedPath).toBe(path.join(base, "code", "api"));
        expect(api?.checkout).toBe("present");
        expect(ws.members.find((m) => m.name === "web-app")?.checkout).toBe("missing");
    });

    it("refuses a member the manifest does not declare", () => {
        const base: string = tmp();
        const hub: string = repo(path.join(base, "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        write(hub, ".nexus/config/workspace.local.yml", "members:\n  ghost:\n    path: ../ghost\n");

        const result: ResolveResult = resolveWorkspace(hub);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.problem).toBe("undeclared-member");
        expect(result.error.file).toContain("workspace.local.yml");
    });

    it("finds members beside the primary checkout when the hub runs from a worktree", () => {
        const base: string = tmp();
        const hub: string = repo(path.join(base, "repos", "docs-hub"), { ".nexus/config/workspace.yml": MANIFEST });
        fs.mkdirSync(path.join(base, "repos", "api"));
        const worktree: string = path.join(base, "worktrees", "docs-hub-epic-9");
        git(hub, "worktree", "add", "-q", "-b", "epic-9", worktree);

        const ws: ResolvedWorkspace = asWorkspace(resolveWorkspace(worktree));
        expect(ws.members.find((m) => m.name === "api")?.checkout).toBe("present");
    });
});

describe("settings.local.yml — per-person settings", () => {
    const parse = (raw: string): Record<string, Record<string, string>> => {
        const out: Record<string, Record<string, string>> = {};
        let section = "";
        for (const line of raw.split("\n")) {
            if (/^\S.*:\s*$/.test(line)) out[(section = line.split(":")[0])] = {};
            else if (line.includes(":")) out[section][line.split(":")[0].trim()] = line.split(":")[1].trim();
        }
        return out;
    };

    it("replaces only the keys it declares", () => {
        const root: string = tmp();
        write(root, ".nexus/config/settings.yml", "github:\n  project: acme/1\n  worktree-path: ../wt\n");
        write(root, ".nexus/config/settings.local.yml", "github:\n  worktree-path: /home/me/wt\n");

        expect(readSettingsSections(root, parse)).toEqual({ github: { "project": "acme/1", "worktree-path": "/home/me/wt" } });
    });

    it("applies in a linked worktree from the primary checkout", () => {
        const base: string = tmp();
        const main: string = repo(path.join(base, "app"), { ".nexus/config/settings.yml": "github:\n  project: acme/1\n" });
        write(main, ".nexus/config/settings.local.yml", "github:\n  project: me/2\n");
        const worktree: string = path.join(base, "wt");
        git(main, "worktree", "add", "-q", "-b", "x", worktree);

        expect(readSettingsSections(worktree, parse)?.["github"]?.["project"]).toBe("me/2");
    });
});
