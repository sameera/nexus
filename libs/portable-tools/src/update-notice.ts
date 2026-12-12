import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { RELEASE_PACKAGE_NAME } from "@nexus/release-identity/release";

export const UPDATE_WORKER_ARG = "--internal-update-check";
const SUCCESS_TTL_MS = 12 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 60 * 1000;
const STALE_LOCK_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

interface UpdateCache {
    checkedAt: number;
    latest: string | null;
    // False for a claimed attempt that has not finished, and for a failed one.
    succeeded: boolean;
}

function cachePath(): string {
    const xdg = process.env.XDG_CACHE_HOME;
    const root = xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".cache");
    return path.join(root, "nexus", "update-check.json");
}

function stableVersion(value: unknown): string | null {
    return typeof value === "string" && STABLE_VERSION.test(value) ? value : null;
}

function readCache(file: string): UpdateCache {
    try {
        const value = JSON.parse(fs.readFileSync(file, "utf8"));
        return {
            checkedAt: Number.isFinite(value?.checkedAt) ? value.checkedAt : 0,
            latest: stableVersion(value?.latest),
            // A cache from 1.31.0 has no success field. Treat it as unsuccessful so it is rechecked in an hour.
            succeeded: value?.succeeded === true,
        };
    } catch {
        return { checkedAt: 0, latest: null, succeeded: false };
    }
}

function isFresh(cache: UpdateCache): boolean {
    const age = Date.now() - cache.checkedAt;
    return age >= 0 && age < (cache.succeeded ? SUCCESS_TTL_MS : FAILURE_TTL_MS);
}

function isNewer(latest: string, installed: string): boolean {
    const current = installed.split(".").map(BigInt);
    const candidate = latest.split(".").map(BigInt);
    const differingPart = candidate.findIndex((part, index) => part !== current[index]);
    return differingPart !== -1 && candidate[differingPart] > current[differingPart];
}

export function reportReleaseUpdate(installed: string | null, stderr: (line: string) => void): void {
    if (installed === null || !STABLE_VERSION.test(installed)) return;
    try {
        const cache = readCache(cachePath());
        if (!isFresh(cache)) {
            // Ignored stdio and unref let the command exit while the worker is still running.
            const worker = spawn(process.execPath, [...process.execArgv, process.argv[1], UPDATE_WORKER_ARG], {
                detached: true,
                stdio: "ignore",
            });
            worker.on("error", () => {});
            worker.unref();
        }
        if (cache.latest && isNewer(cache.latest, installed)) {
            stderr(
                `Nexus ${installed} is older than the latest release (${cache.latest}). ` +
                    `Update the package with npm install -g ${RELEASE_PACKAGE_NAME}@latest, ` +
                    `then run nexus install to update the pipeline components.`,
            );
        }
    } catch {
        // Update notices are best-effort, including when the cache or process is unavailable.
    }
}

function writeCache(file: string, cache: UpdateCache): void {
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
        fs.writeFileSync(temporary, JSON.stringify(cache), {
            mode: 0o600,
            flag: "wx",
        });
        fs.renameSync(temporary, file);
    } finally {
        fs.rmSync(temporary, { force: true });
    }
}

// A lock older than a minute belongs to a dead worker. The stale directory is renamed to a name
// no other worker uses, so only one worker clears it, then every worker races on mkdir again.
// If the rename took a live lock instead (another worker replaced it first), this worker backs off.
function acquireLock(lock: string): boolean {
    try {
        fs.mkdirSync(lock);
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") return false;
    }
    const lockedAt = fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs;
    if (lockedAt === undefined || Date.now() - lockedAt <= STALE_LOCK_MS) return false;
    const graveyard = `${lock}.${randomUUID()}.stale`;
    try {
        fs.renameSync(lock, graveyard);
    } catch {
        return false;
    }
    const removedAt = fs.statSync(graveyard, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    fs.rmSync(graveyard, { recursive: true, force: true });
    if (Date.now() - removedAt <= STALE_LOCK_MS) return false;
    try {
        fs.mkdirSync(lock);
        return true;
    } catch {
        return false;
    }
}

export async function refreshReleaseUpdate(): Promise<void> {
    try {
        const file = cachePath();
        const lock = `${file}.lock`;
        fs.mkdirSync(path.dirname(file), { recursive: true });
        // The lock covers only the synchronous claim.
        if (!acquireLock(lock)) return;
        let attempt: UpdateCache;
        try {
            const cache = readCache(file);
            if (isFresh(cache)) return;
            // Claim before asking, as an unfinished attempt, so a killed worker counts as a failure.
            attempt = {
                latest: cache.latest,
                checkedAt: Date.now(),
                succeeded: false,
            };
            writeCache(file, attempt);
        } finally {
            fs.rmSync(lock, { recursive: true, force: true });
        }

        const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(RELEASE_PACKAGE_NAME)}/latest`, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) return;
        const release = (await response.json()) as { version?: unknown } | null;
        const latest = stableVersion(release?.version);
        if (latest && readCache(file).checkedAt === attempt.checkedAt) {
            writeCache(file, {
                checkedAt: attempt.checkedAt,
                latest,
                succeeded: true,
            });
        }
    } catch {
        // A failed lookup keeps the previous result and stays marked as a failed attempt.
    }
}
