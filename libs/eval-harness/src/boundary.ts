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
/** Claude Code rewrites these itself, in the background, whatever a trial does. */
const ACCOUNT_RUNTIME: string[] = ["skills/synced", "skills/.trash"];

/** What `read` gives, or undefined when the file or folder is no longer there. */
function unlessGone<T>(read: () => T): T | undefined {
    try {
        return read();
    } catch (thrown) {
        if ((thrown as NodeJS.ErrnoException).code === "ENOENT") {
            return undefined;
        }
        throw thrown;
    }
}

/** Record one file. It may vanish between its listing and its reading, and then it is not there. */
function record(out: Fingerprint, key: string, abs: string): void {
    const entry: string | undefined = unlessGone(() => describeEntry(abs));
    if (entry !== undefined) {
        out[key] = entry;
    }
}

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
    if (ACCOUNT_RUNTIME.includes(rel)) {
        return;
    }
    if (unlessGone(() => fs.lstatSync(abs))?.isDirectory() === true) {
        for (const name of unlessGone(() => fs.readdirSync(abs)) ?? []) {
            walkSubtree(root, path.join(rel, name), out);
        }
        return;
    }
    record(out, `account:${rel}`, abs);
}

/**
 * A snapshot of what a trial must not change: the checkout's working tree (tracked and untracked,
 * ignored files left out) and the account's settings files and Nexus install location. Session
 * history and other runtime state are left out because other sessions and Claude Code change them.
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
        record(out, `checkout:${rel}`, path.join(roots.checkout, rel));
    }
    for (const name of ACCOUNT_FILES) {
        record(out, `account:${name}`, path.join(roots.account, name));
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
