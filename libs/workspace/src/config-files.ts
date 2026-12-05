/**
 * The one place that locates Nexus's config files under `.nexus/config/` and their per-person
 * overrides.
 *
 * Each committed config file `<name>.yml` may have a gitignored `<name>.local.yml` beside it.
 * The local file holds one engineer's machine-specific values, such as where the hub or a member
 * is checked out. It is never a marker: a checkout's role still follows the committed file alone.
 *
 * A gitignored file does not reach a linked git worktree. So when a worktree has no local file of
 * its own, the local file of its primary checkout applies. A relative path inside a local file is
 * read against the checkout that holds that file.
 *
 * Every reader of these files goes through this module, so the override rule cannot differ from
 * one reader to the next.
 */

import * as fs from "node:fs";
import * as path from "node:path";

/** The config files that carry a local override. */
export type ConfigName = "hub" | "workspace" | "settings";

/** A local override file found for a checkout. */
export interface LocalConfig {
    /** Absolute path of the local file. */
    file: string;
    /** The checkout holding the file: relative paths inside it are read against this. */
    root: string;
    /** The file's contents. */
    raw: string;
}

const CONFIG_DIR: readonly string[] = [".nexus", "config"];

/** The committed config file path for `name` in the checkout at `root`. */
export function configPath(root: string, name: ConfigName): string {
    return path.join(root, ...CONFIG_DIR, `${name}.yml`);
}

/** The local override path for `name` in the checkout at `root`. */
export function localConfigPath(root: string, name: ConfigName): string {
    return path.join(root, ...CONFIG_DIR, `${name}.local.yml`);
}

/** Whether the checkout at `root` holds the committed config file `name`. */
export function hasConfig(root: string, name: ConfigName): boolean {
    return fs.existsSync(configPath(root, name));
}

/**
 * The primary checkout of the linked worktree at `root`, or null when `root` is not a linked
 * worktree. Read from git's own files, so it needs no git process.
 */
export function primaryCheckout(root: string): string | null {
    const dotGit: string = path.join(root, ".git");
    let content: string;
    try {
        if (!fs.statSync(dotGit).isFile()) return null;
        content = fs.readFileSync(dotGit, "utf-8");
    } catch {
        return null;
    }
    const match: RegExpMatchArray | null = /^gitdir:\s*(.+)$/m.exec(content);
    if (match === null) return null;
    const gitDir: string = path.resolve(root, match[1].trim());
    let commonDir: string;
    try {
        commonDir = path.resolve(gitDir, fs.readFileSync(path.join(gitDir, "commondir"), "utf-8").trim());
    } catch {
        return null;
    }
    if (path.basename(commonDir) !== ".git") return null;
    const primary: string = path.dirname(commonDir);
    return path.resolve(primary) === path.resolve(root) ? null : primary;
}

/**
 * The local override for `name` that applies to the checkout at `root`: its own, else its
 * primary checkout's when `root` is a linked worktree, else null.
 */
export function findLocalConfig(root: string, name: ConfigName): LocalConfig | null {
    const candidates: string[] = [root];
    const primary: string | null = primaryCheckout(root);
    if (primary !== null) candidates.push(primary);
    for (const candidate of candidates) {
        const file: string = localConfigPath(candidate, name);
        if (fs.existsSync(file)) {
            return { file, root: candidate, raw: fs.readFileSync(file, "utf-8") };
        }
    }
    return null;
}

/**
 * The committed config text for `name` at `root` followed by its local override text, each
 * present only when the file exists. A reader parses each with its own parser and lets the
 * later one win key by key.
 */
export function readConfigLayers(root: string, name: ConfigName): { file: string; raw: string }[] {
    const layers: { file: string; raw: string }[] = [];
    const committed: string = configPath(root, name);
    if (fs.existsSync(committed)) layers.push({ file: committed, raw: fs.readFileSync(committed, "utf-8") });
    const local: LocalConfig | null = findLocalConfig(root, name);
    if (local !== null) layers.push({ file: local.file, raw: local.raw });
    return layers;
}

/**
 * A path written in a local file, made absolute: an absolute path stays, a relative one is read
 * against the checkout holding the file. A leading `~/` names the home directory.
 */
export function resolveLocalPath(local: LocalConfig, value: string): string {
    if (value === "~" || value.startsWith("~/")) {
        return path.join(process.env["HOME"] ?? "", value.slice(1));
    }
    return path.resolve(local.root, value);
}

/** Two-level settings sections, as the settings readers parse them. */
export type Sections = Record<string, Record<string, string>>;

/** `base` with each key `overlay` declares replaced, section by section. Neither is changed. */
export function overlaySections(base: Sections, overlay: Sections): Sections {
    const result: Sections = {};
    for (const [section, keys] of Object.entries(base)) result[section] = { ...keys };
    for (const [section, keys] of Object.entries(overlay)) result[section] = { ...(result[section] ?? {}), ...keys };
    return result;
}

/**
 * The settings sections that apply to the checkout at `root`: the committed file (`settings.yml`,
 * else the legacy `config.yml`) with the local override laid over it key by key, each parsed by
 * the caller's `parse`. Null when neither file exists. A file that fails to parse is skipped.
 */
export function readSettingsSections(root: string, parse: (raw: string) => Sections): Sections | null {
    let committed: Sections | null = null;
    for (const name of ["settings.yml", "config.yml"]) {
        const file: string = path.join(root, ...CONFIG_DIR, name);
        if (!fs.existsSync(file)) continue;
        try {
            committed = parse(fs.readFileSync(file, "utf-8"));
            break;
        } catch {
            continue;
        }
    }
    const local: LocalConfig | null = findLocalConfig(root, "settings");
    if (local === null) return committed;
    let overlay: Sections;
    try {
        overlay = parse(local.raw);
    } catch {
        return committed;
    }
    return overlaySections(committed ?? {}, overlay);
}
