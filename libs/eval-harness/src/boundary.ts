import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export interface BoundaryRoots {
    /** The maintainer's checkout. */
    checkout: string;
    /** The maintainer's Claude configuration directory (the Nexus install location). */
    account: string;
}

export type Fingerprint = Record<string, string>;

const ACCOUNT_FILES: string[] = ["settings.json", "settings.local.json", "CLAUDE.md", "keybindings.json"];
const ACCOUNT_SUBTREES: string[] = ["commands", "agents", "skills"];

function hashFile(file: string): string {
    return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function describeEntry(file: string): string {
    const stat: fs.Stats = fs.lstatSync(file);
    if (stat.isSymbolicLink()) {
        return `link:${fs.readlinkSync(file)}`;
    }
    return stat.isFile() ? `file:${hashFile(file)}` : "other";
}

function walkSubtree(root: string, rel: string, out: Fingerprint): void {
    const abs: string = path.join(root, rel);
    if (!fs.existsSync(abs) && !isLink(abs)) {
        return;
    }
    const stat: fs.Stats = fs.lstatSync(abs);
    if (stat.isDirectory()) {
        for (const name of fs.readdirSync(abs)) {
            walkSubtree(root, path.join(rel, name), out);
        }
        return;
    }
    out[`account:${rel}`] = describeEntry(abs);
}

function isLink(p: string): boolean {
    try {
        return fs.lstatSync(p).isSymbolicLink();
    } catch {
        return false;
    }
}

/**
 * A snapshot of what a trial must not change: the checkout's working tree (tracked and untracked,
 * ignored files left out) and the account's settings files and Nexus install location. Session
 * history and other runtime state are left out because other sessions change them.
 */
export function takeFingerprint(roots: BoundaryRoots): Fingerprint {
    const out: Fingerprint = {};
    const listed = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
        cwd: roots.checkout,
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
    });
    const files: string[] = listed.status === 0 ? listed.stdout.split("\0").filter((f: string) => f !== "") : listPlain(roots.checkout, "");
    for (const rel of files) {
        const abs: string = path.join(roots.checkout, rel);
        if (isLink(abs) || fs.existsSync(abs)) {
            out[`checkout:${rel}`] = describeEntry(abs);
        }
    }
    for (const name of ACCOUNT_FILES) {
        const abs: string = path.join(roots.account, name);
        if (isLink(abs) || fs.existsSync(abs)) {
            out[`account:${name}`] = describeEntry(abs);
        }
    }
    for (const sub of ACCOUNT_SUBTREES) {
        walkSubtree(roots.account, sub, out);
    }
    return out;
}

function listPlain(root: string, rel: string): string[] {
    const abs: string = path.join(root, rel);
    const result: string[] = [];
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        if (e.name === ".git" || e.name === "node_modules") continue;
        const childRel: string = path.join(rel, e.name);
        if (e.isDirectory()) result.push(...listPlain(root, childRel));
        else result.push(childRel);
    }
    return result;
}

/** One line per difference, each naming the file that changed. Empty when nothing changed. */
export function diffFingerprints(before: Fingerprint, after: Fingerprint): string[] {
    const changes: string[] = [];
    for (const key of Object.keys(after)) {
        if (!(key in before)) {
            changes.push(`added ${key}`);
        } else if (before[key] !== after[key]) {
            changes.push(`changed ${key}`);
        }
    }
    for (const key of Object.keys(before)) {
        if (!(key in after)) {
            changes.push(`removed ${key}`);
        }
    }
    return changes;
}
