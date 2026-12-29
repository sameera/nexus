/**
 * Read, parse, and validate the hub-side workspace manifest, and produce a canonical
 * workspace description from the hub.
 *
 * The manifest (`<hub>/.nexus/config/workspace.yml`) is the single source of truth for
 * the workspace shape: the hub identity plus the member set, each member's remote
 * identity, and its expected sibling checkout name. This module is the shared, importable
 * producer of workspace context — later stories (the member pointer, cross-entry parity,
 * the single-repo fallback, the status read-out) consume it rather than re-deriving it.
 *
 * Every failure is a structured {@link Diagnostic} naming the artifact, the offending
 * entry, and the defect — never a generic error and never a silently partial workspace.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { parse } from "yaml";
import { isBareSegment, isSafeRelativePath } from "./bare-name.js";
import { type LocalConfig, configPath, findLocalConfig, primaryCheckout, resolveLocalPath } from "./config-files.js";
import { normalizeRemote } from "./remote.js";

export type DiagnosticProblem =
    | "malformed-yaml"
    | "missing-manifest"
    | "missing-field"
    | "unknown-key"
    | "duplicate-member"
    | "unsafe-name"
    | "wrong-type"
    // Member-side resolution (see ./pointer):
    | "missing-pointer"
    | "missing-hub-checkout"
    | "hub-remote-mismatch"
    | "undeclared-member";

export interface Diagnostic {
    /** Path to the workspace.yml that was read. */
    file: string;
    /** The offending entry, e.g. "hub" or "members[1] (api)"; absent for file-level faults. */
    entry?: string;
    /** The defect category. */
    problem: DiagnosticProblem;
    /** One human sentence naming the file, the entry, and the defect. */
    message: string;
}

export interface MemberDescription {
    /** Expected sibling checkout directory name. */
    name: string;
    /** Remote identity exactly as written in the manifest. */
    remote: string;
    /** Canonical remote identity (see {@link normalizeRemote}). */
    normalizedRemote: string;
    /** Expected checkout path: a sibling of the hub under the shared parent. */
    expectedPath: string;
    /** Repo-relative docs root (epic #74): always "docs" — only the hub role moves the default. */
    docsRoot: string;
}

export interface WorkspaceDescription {
    /** The hub checkout path resolution started from. */
    hubRoot: string;
    /** The shared parent folder that holds the hub and every member checkout. */
    parentDir: string;
    hub: {
        name: string;
        remote: string;
        normalizedRemote: string;
        /** The hub checkout path (equals hubRoot). */
        path: string;
        /**
         * Repo-relative docs root (epic #74): the manifest's explicit `docs-root` override, or
         * "." (the repo root) when none is given — the hub-role default.
         */
        docsRoot: string;
    };
    members: MemberDescription[];
    /**
     * Workspace-wide GitHub-publishing defaults (epic #121, STORY-121.05): the optional top-level
     * `github:` block, as a flat string→string map keyed by the same names the repo-level
     * `.nexus/config/settings.yml` github block uses (`project`, `classification`, `issues-repo`,
     * `epic-repo`, `story-repo`, …). Absent when the manifest declares no `github:` block. A member
     * inherits each key it does not itself declare from here — the `hub` layer of the shared
     * resolver's precedence chain (the Python resolver reads these via the `workspace
     * github-defaults` CLI verb). The manifest only carries them; it never resolves precedence.
     */
    github?: Record<string, string>;
}

export type LoadResult =
    | { ok: true; workspace: WorkspaceDescription }
    | { ok: false; error: Diagnostic };

const HUB_KEYS = ["name", "remote", "docs-root"];
const MEMBER_KEYS = ["name", "remote"];
const TOP_LEVEL_KEYS = ["hub", "members", "github"];
/**
 * Keys allowed in the optional top-level `github:` defaults block (STORY-121.05). These mirror the
 * repo-level settings.yml github block the Python resolver reads, so a hub default and a repo
 * override name the same key. An unknown key here is a reported error, matching the manifest's
 * strict-validation stance for `hub`/`members`.
 */
const GITHUB_DEFAULT_KEYS = [
    "project",
    "classification",
    "issues-repo",
    "epic-repo",
    "story-repo",
    "epic-type",
    "story-type",
    "epic-label",
    "story-label",
    // Epic #178: where the `--pr` flow creates its worktrees. Registration here is not optional
    // bookkeeping — the allowlist rejects unlisted keys outright, so without it a hub declaring the
    // key fails validation and the workspace-wide default can never be expressed at all.
    "worktree-path",
    // Epic #594: the asset store the filing stages publish into. Same reason as above — a key
    // absent from this allowlist cannot be declared on a hub at all, and the store is meant to be
    // declared once for the whole workspace.
    "asset-store",
    "asset-size-cap",
    // Epic #613: the renderer template an HTML asset's reference is built through. Registered here
    // for the same reason as the store — a key absent from this allowlist cannot be declared on a
    // hub at all, and a workspace names one renderer for every member.
    "asset-renderer",
    // Decision record #1061, D1: how features are recorded (docs, types or labels). Registered for
    // the same reason — a workspace sets it once for every member.
    "features",
];
/** The hub-role default docs root when no explicit override is given: the repo root. */
const DEFAULT_HUB_DOCS_ROOT = ".";
/** The member-role docs root — unchanged regardless of hub configuration (epic #74 Assumption). */
const MEMBER_DOCS_ROOT = "docs";

function isMapping(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A present, non-empty string field, or null. */
function stringField(value: unknown): string | null {
    return typeof value === "string" && value.trim() !== "" ? value : null;
}

/**
 * Parse and validate manifest source, returning either a resolved workspace description
 * or a structured diagnostic. Pure: no filesystem access, so it is directly unit-testable.
 *
 * @param raw     the manifest file contents
 * @param file    the manifest path (used to name the artifact in diagnostics)
 * @param hubRoot the hub checkout path (used to compute expected sibling checkout paths)
 */
export function parseAndValidateManifest(raw: string, file: string, hubRoot: string): LoadResult {
    const name = path.basename(file);
    const fail = (problem: DiagnosticProblem, entry: string | undefined, message: string): LoadResult => ({
        ok: false,
        error: entry === undefined ? { file, problem, message } : { file, entry, problem, message },
    });

    let doc: unknown;
    try {
        doc = parse(raw);
    } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        return fail("malformed-yaml", undefined, `${name}: could not parse YAML — ${detail}`);
    }

    if (doc === null || doc === undefined) {
        return fail("missing-field", "hub", `${name}: manifest is empty; missing required section 'hub'`);
    }
    if (!isMapping(doc)) {
        return fail("wrong-type", undefined, `${name}: manifest must be a mapping with 'hub' and 'members'`);
    }

    for (const key of Object.keys(doc)) {
        if (!TOP_LEVEL_KEYS.includes(key)) {
            return fail("unknown-key", undefined, `${name}: unknown top-level key '${key}'`);
        }
    }

    // --- hub -----------------------------------------------------------------
    if (!("hub" in doc)) {
        return fail("missing-field", "hub", `${name}: missing required section 'hub'`);
    }
    const hub = doc.hub;
    if (!isMapping(hub)) {
        return fail("wrong-type", "hub", `${name}: 'hub' must be a mapping with 'name' and 'remote'`);
    }
    for (const key of Object.keys(hub)) {
        if (!HUB_KEYS.includes(key)) {
            return fail("unknown-key", "hub", `${name}: unknown key '${key}' on 'hub'`);
        }
    }
    const hubName = stringField(hub.name);
    if (!hubName) {
        return fail("missing-field", "hub", `${name}: 'hub' is missing required field 'name'`);
    }
    if (!isBareSegment(hubName)) {
        return fail(
            "unsafe-name",
            "hub",
            `${name}: hub name '${hubName}' must be a bare directory name (no path separators or '..')`,
        );
    }
    const hubRemote = stringField(hub.remote);
    if (!hubRemote) {
        return fail("missing-field", "hub", `${name}: 'hub' is missing required field 'remote'`);
    }
    const docsRootOverride = stringField(hub["docs-root"]);
    if (docsRootOverride && !isSafeRelativePath(docsRootOverride)) {
        return fail(
            "unsafe-name",
            "hub",
            `${name}: hub docs-root '${docsRootOverride}' must be a repo-relative path (no absolute path, no '..' traversal)`,
        );
    }
    const hubDocsRoot = docsRootOverride ?? DEFAULT_HUB_DOCS_ROOT;

    // --- members -------------------------------------------------------------
    const parentDir = path.dirname(hubRoot);
    const normalizedHubRemote = normalizeRemote(hubRemote);
    const membersRaw = doc.members ?? [];
    if (!Array.isArray(membersRaw)) {
        return fail("wrong-type", "members", `${name}: 'members' must be a list`);
    }

    const members: MemberDescription[] = [];
    const seenNames = new Map<string, number>();
    const seenRemotes = new Map<string, string>();

    for (let i = 0; i < membersRaw.length; i++) {
        const entry = `members[${i}]`;
        const member = membersRaw[i];
        if (!isMapping(member)) {
            return fail("wrong-type", entry, `${name}: ${entry} must be a mapping with 'name' and 'remote'`);
        }
        for (const key of Object.keys(member)) {
            if (!MEMBER_KEYS.includes(key)) {
                return fail("unknown-key", entry, `${name}: unknown key '${key}' on ${entry}`);
            }
        }
        const memberName = stringField(member.name);
        if (!memberName) {
            return fail("missing-field", entry, `${name}: ${entry} is missing required field 'name'`);
        }
        if (!isBareSegment(memberName)) {
            return fail(
                "unsafe-name",
                entry,
                `${name}: ${entry} name '${memberName}' must be a bare sibling directory name (no path separators or '..')`,
            );
        }
        const label = `${entry} (${memberName})`;
        const memberRemote = stringField(member.remote);
        if (!memberRemote) {
            return fail("missing-field", label, `${name}: member '${memberName}' is missing required field 'remote'`);
        }

        // The hub participates in the identity rules: a member may not reuse the hub's
        // sibling-directory name or its remote identity (the remote-identity collision rule).
        if (memberName === hubName) {
            return fail(
                "duplicate-member",
                label,
                `${name}: member '${memberName}' shares the hub's name — a member cannot be the hub`,
            );
        }

        const priorNameIndex = seenNames.get(memberName);
        if (priorNameIndex !== undefined) {
            return fail(
                "duplicate-member",
                label,
                `${name}: duplicate member name '${memberName}' (also declared at members[${priorNameIndex}])`,
            );
        }
        seenNames.set(memberName, i);

        const normalizedRemote = normalizeRemote(memberRemote);
        if (normalizedRemote === normalizedHubRemote) {
            return fail(
                "duplicate-member",
                label,
                `${name}: member '${memberName}' shares the hub's remote '${normalizedHubRemote}'`,
            );
        }
        const priorRemoteName = seenRemotes.get(normalizedRemote);
        if (priorRemoteName !== undefined) {
            return fail(
                "duplicate-member",
                label,
                `${name}: members '${priorRemoteName}' and '${memberName}' both resolve to the same remote '${normalizedRemote}'`,
            );
        }
        seenRemotes.set(normalizedRemote, memberName);

        members.push({
            name: memberName,
            remote: memberRemote,
            normalizedRemote,
            expectedPath: path.join(parentDir, memberName),
            docsRoot: MEMBER_DOCS_ROOT,
        });
    }

    // --- github defaults (STORY-121.05) --------------------------------------
    // Optional top-level `github:` block of workspace-wide publishing defaults. Validated with
    // the same strictness as hub/members (a mapping of allowed string keys); carried verbatim,
    // never resolved here — the Python resolver applies precedence over it.
    let github: Record<string, string> | undefined;
    if ("github" in doc) {
        const githubRaw = doc.github;
        if (!isMapping(githubRaw)) {
            return fail("wrong-type", "github", `${name}: 'github' must be a mapping of publishing defaults`);
        }
        const collected: Record<string, string> = {};
        for (const [key, value] of Object.entries(githubRaw)) {
            if (!GITHUB_DEFAULT_KEYS.includes(key)) {
                return fail("unknown-key", "github", `${name}: unknown key '${key}' on 'github'`);
            }
            const scalar = stringField(value);
            if (!scalar) {
                return fail("wrong-type", "github", `${name}: github key '${key}' must be a non-empty string`);
            }
            collected[key] = scalar.trim();
        }
        github = collected;
    }

    return {
        ok: true,
        workspace: {
            hubRoot,
            parentDir,
            hub: {
                name: hubName,
                remote: hubRemote,
                normalizedRemote: normalizeRemote(hubRemote),
                path: hubRoot,
                docsRoot: hubDocsRoot,
            },
            members,
            ...(github ? { github } : {}),
        },
    };
}

/**
 * Parse a hub's `workspace.local.yml`: a `members` mapping from a declared member's name to its
 * `path` on this engineer's machine. Returns the absolute path per member, or a diagnostic.
 */
export function parseLocalManifest(
    local: LocalConfig,
    declared: readonly string[],
): { ok: true; paths: Map<string, string> } | { ok: false; error: Diagnostic } {
    const file: string = local.file;
    const name: string = path.basename(file);
    const fail = (problem: DiagnosticProblem, entry: string, message: string): { ok: false; error: Diagnostic } => ({
        ok: false,
        error: { file, entry, problem, message },
    });
    let doc: unknown;
    try {
        doc = parse(local.raw);
    } catch (e) {
        const detail: string = e instanceof Error ? e.message : String(e);
        return { ok: false, error: { file, problem: "malformed-yaml", message: `${name}: could not parse YAML — ${detail}` } };
    }
    const paths = new Map<string, string>();
    if (doc === null || doc === undefined) return { ok: true, paths };
    if (!isMapping(doc)) return fail("wrong-type", "members", `${name}: must be a mapping with a 'members' section`);
    for (const key of Object.keys(doc)) {
        if (key !== "members") return fail("unknown-key", key, `${name}: unknown top-level key '${key}'; a local manifest holds only 'members'`);
    }
    const members: unknown = doc.members ?? {};
    if (!isMapping(members)) {
        return fail("wrong-type", "members", `${name}: 'members' must map each member's name to its 'path'`);
    }
    for (const [memberName, entry] of Object.entries(members)) {
        const label = `members (${memberName})`;
        if (!declared.includes(memberName)) {
            return fail("undeclared-member", label, `${name}: '${memberName}' is not a member the hub manifest declares`);
        }
        if (!isMapping(entry)) return fail("wrong-type", label, `${name}: member '${memberName}' must be a mapping holding 'path'`);
        for (const key of Object.keys(entry)) {
            if (key !== "path") return fail("unknown-key", label, `${name}: unknown key '${key}' on member '${memberName}'`);
        }
        const value: string | null = stringField(entry.path);
        if (value === null) return fail("missing-field", label, `${name}: member '${memberName}' is missing required field 'path'`);
        paths.set(memberName, resolveLocalPath(local, value.trim()));
    }
    return { ok: true, paths };
}

/** True if the path exists and is a directory (read-only stat, never throws). */
function isDirectory(p: string): boolean {
    try {
        return fs.statSync(p).isDirectory();
    } catch {
        return false;
    }
}

/**
 * Place each member's expected checkout path for this engineer: the local override's path when
 * one names the member; otherwise the sibling of the hub, or, when the hub is a linked worktree
 * and that sibling is absent, the sibling of the hub's primary checkout.
 */
function placeMembers(workspace: WorkspaceDescription): LoadResult {
    const local: LocalConfig | null = findLocalConfig(workspace.hubRoot, "workspace");
    let overrides = new Map<string, string>();
    if (local !== null) {
        const parsed = parseLocalManifest(local, workspace.members.map((m) => m.name));
        if (!parsed.ok) return parsed;
        overrides = parsed.paths;
    }
    const primary: string | null = primaryCheckout(workspace.hubRoot);
    const members: MemberDescription[] = workspace.members.map((m) => {
        const override: string | undefined = overrides.get(m.name);
        if (override !== undefined) return { ...m, expectedPath: override };
        if (primary !== null && !isDirectory(m.expectedPath)) {
            const besidePrimary: string = path.join(path.dirname(primary), m.name);
            if (isDirectory(besidePrimary)) return { ...m, expectedPath: besidePrimary };
        }
        return m;
    });
    return { ok: true, workspace: { ...workspace, members } };
}

/**
 * Read and resolve the workspace manifest from a hub checkout.
 *
 * Read-only: it reads `<hubRoot>/.nexus/config/workspace.yml`, then places each member's
 * checkout for this engineer from the gitignored `workspace.local.yml` (see ./config-files).
 * It never clones, fetches or writes. A hub without a manifest yields a named
 * `missing-manifest` diagnostic.
 */
export function loadWorkspaceFromHub(hubRoot: string): LoadResult {
    const file = configPath(hubRoot, "workspace");
    if (!fs.existsSync(file)) {
        return {
            ok: false,
            error: {
                file,
                problem: "missing-manifest",
                message: `${path.basename(file)} not found at ${file}; this checkout has no workspace manifest`,
            },
        };
    }
    const parsed: LoadResult = parseAndValidateManifest(fs.readFileSync(file, "utf-8"), file, hubRoot);
    return parsed.ok ? placeMembers(parsed.workspace) : parsed;
}
