import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { RELEASE_PACKAGE_NAME } from "@nexus/release-identity/release";

export const UPDATE_WORKER_ARG = "--internal-update-check";
const DAY_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

interface UpdateCache {
    checkedAt: number;
    latest: string | null;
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
        };
    } catch {
        return { checkedAt: 0, latest: null };
    }
}

function isFresh(cache: UpdateCache): boolean {
    const age = Date.now() - cache.checkedAt;
    return age >= 0 && age < DAY_MS;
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
                    `Update with npm install -g ${RELEASE_PACKAGE_NAME}@latest`,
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

export async function refreshReleaseUpdate(): Promise<void> {
    try {
        const file = cachePath();
        const lock = `${file}.lock`;
        fs.mkdirSync(path.dirname(file), { recursive: true });
        // The lock covers only the synchronous claim. Recover if a worker died holding it.
        const lockedAt = fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs;
        if (lockedAt !== undefined && Date.now() - lockedAt > DAY_MS) fs.rmdirSync(lock);
        fs.mkdirSync(lock);
        let attempt: UpdateCache;
        try {
            const cache = readCache(file);
            if (isFresh(cache)) return;
            attempt = { ...cache, checkedAt: Date.now() };
            writeCache(file, attempt);
        } finally {
            fs.rmdirSync(lock);
        }

        const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(RELEASE_PACKAGE_NAME)}/latest`, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) return;
        const release = (await response.json()) as { version?: unknown } | null;
        const latest = stableVersion(release?.version);
        if (latest && readCache(file).checkedAt === attempt.checkedAt) {
            writeCache(file, { ...attempt, latest });
        }
    } catch {
        // A failed lookup keeps the previous result and the daily retry schedule.
    }
}
