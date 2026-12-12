import { spawn } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RELEASE_PACKAGE_NAME } from "@nexus/release-identity/release";
import { buildBundle } from "./bundle.js";

let root: string;
let bin: string;
let preload: string;

beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-update-"));
    bin = path.join(root, "nexus.mjs");
    preload = path.join(root, "registry.mjs");
    const { code } = await buildBundle(path.join(import.meta.dirname, "nexus-cli.ts"));
    await fs.writeFile(bin, code);
    await fs.writeFile(
        path.join(root, "package.json"),
        JSON.stringify({ name: RELEASE_PACKAGE_NAME, version: "1.30.0" }),
    );
    await fs.writeFile(
        preload,
        `
        import { appendFile, access } from "node:fs/promises";
        import { setTimeout } from "node:timers/promises";
        const now = Date.now.bind(Date);
        Date.now = () => now() + Number(process.env.TEST_CLOCK_OFFSET_MS ?? 0);
        globalThis.fetch = async (url, { signal }) => {
            await appendFile(process.env.XDG_CACHE_HOME + "/requests", url + "\\n");
            if (process.env.TEST_REGISTRY_VERSION === "offline") throw new Error("offline");
            while (!(await access(process.env.XDG_CACHE_HOME + "/respond").then(() => true, () => false))) {
                await setTimeout(20, undefined, { signal });
            }
            return Response.json({ version: process.env.TEST_REGISTRY_VERSION });
        };
    `,
    );
});

afterAll(async () => {
    if (root) await fs.rm(root, { recursive: true, force: true });
});

async function fixture(latest: string) {
    const cache = await fs.mkdtemp(path.join(root, "cache-"));
    return {
        cacheFile: path.join(cache, "nexus", "update-check.json"),
        async run(args: string[], clockOffsetMs = 0, registry = latest) {
            const capture = path.join(cache, randomUUID());
            const stdout = await fs.open(`${capture}.out`, "w+");
            const stderr = await fs.open(`${capture}.err`, "w+");
            try {
                const child = spawn(process.execPath, ["--import", preload, bin, ...args], {
                    cwd: root,
                    env: {
                        ...process.env,
                        HOME: root,
                        XDG_CACHE_HOME: cache,
                        TEST_REGISTRY_VERSION: registry,
                        TEST_CLOCK_OFFSET_MS: String(clockOffsetMs),
                    },
                    stdio: ["ignore", stdout.fd, stderr.fd],
                    signal: AbortSignal.timeout(8000),
                });
                const [code] = await once(child, "close");
                return {
                    code,
                    stdout: await fs.readFile(`${capture}.out`, "utf8"),
                    stderr: await fs.readFile(`${capture}.err`, "utf8"),
                };
            } finally {
                await Promise.all([stdout.close(), stderr.close()]);
            }
        },
        respond: () => fs.writeFile(path.join(cache, "respond"), ""),
        requests: () => fs.readFile(path.join(cache, "requests"), "utf8").catch(() => ""),
    };
}

describe("release update notice", { timeout: 30000 }, () => {
    it("checks npm after the first command exits and warns on stderr of later commands", async () => {
        const cli = await fixture("1.31.0");
        const [first] = await Promise.all([cli.run(["--help"]), cli.run(["--help"])]);
        expect(first.code).toBe(0);
        expect(first.stderr).not.toContain("1.31.0");
        await cli.respond();

        await expect
            .poll(cli.requests, { timeout: 8000 })
            .toBe(`https://registry.npmjs.org/${encodeURIComponent(RELEASE_PACKAGE_NAME)}/latest\n`);
        await expect.poll(async () => (await cli.run(["--help"])).stderr, { timeout: 8000 }).toContain("1.31.0");

        const { stdout, stderr } = await cli.run(["version"]);
        expect(JSON.parse(stdout).version).toBe("1.30.0");
        expect(stderr).toContain("1.30.0");
        expect(stderr).toContain("1.31.0");
        expect(stderr).toContain(`npm install -g ${RELEASE_PACKAGE_NAME}`);
        expect((await cli.requests()).trim().split("\n")).toHaveLength(1);
    });

    const HOUR = 60 * 60 * 1000;
    const MINUTE = 60 * 1000;
    const requestCount = async (cli: Awaited<ReturnType<typeof fixture>>): Promise<number> =>
        (await cli.requests()).split("\n").filter(Boolean).length;
    const settle = (): Promise<void> => sleep(800);

    async function firstSuccess(latest = "1.31.0") {
        const cli = await fixture(latest);
        await cli.respond();
        await cli.run(["--help"]);
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(1);
        await expect
            .poll(() => fs.readFile(cli.cacheFile, "utf8").catch(() => ""), {
                timeout: 8000,
            })
            .toContain(latest);
        return cli;
    }

    it("asks again only after 12 hours following a success (1162:G11)", async () => {
        const cli = await firstSuccess();
        await cli.run(["--help"], 12 * HOUR - 5 * MINUTE);
        await settle();
        expect(await requestCount(cli)).toBe(1);
        await cli.run(["--help"], 12 * HOUR + MINUTE);
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(2);
    });

    it("asks again after 1 hour, not before, following a failure (1162:G12)", async () => {
        const cli = await fixture("offline");
        await cli.run(["--help"]);
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(1);
        await settle();
        await cli.run(["--help"], 50 * MINUTE);
        await settle();
        expect(await requestCount(cli)).toBe(1);
        await cli.run(["--help"], HOUR + 5 * MINUTE);
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(2);
    });

    it.each(["offline", "invalid", "1.32.0-beta.1"])(
        "treats registry result %s as a failure due again in 1 hour (1162:G12)",
        async (registry) => {
            const cli = await fixture(registry);
            await cli.respond();
            await cli.run(["--help"]);
            await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(1);
            await settle();
            await cli.run(["--help"], 30 * MINUTE);
            await settle();
            expect(await requestCount(cli)).toBe(1);
            await cli.run(["--help"], 2 * HOUR);
            await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(2);
        },
    );

    it("keeps the last good version through a failed check (1162:G10)", async () => {
        const cli = await firstSuccess();
        await cli.run(["--help"], 13 * HOUR, "offline");
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(2);
        await settle();
        const { stderr } = await cli.run(["--help"], 13 * HOUR + MINUTE, "offline");
        expect(stderr).toContain("1.31.0");
    });

    it("names both update steps in the notice (1162:G4)", async () => {
        const cli = await firstSuccess();
        const { stderr } = await cli.run(["--help"]);
        expect(stderr).toContain(`npm install -g ${RELEASE_PACKAGE_NAME}@latest`);
        expect(stderr).toContain("nexus install");
        expect(stderr.indexOf("npm install")).toBeLessThan(stderr.indexOf("nexus install"));
    });

    it("keeps the version from a cache written by 1.31.0 and rechecks after an hour (1162:G2)", async () => {
        const cli = await fixture("1.31.0");
        await cli.respond();
        await fs.mkdir(path.dirname(cli.cacheFile), { recursive: true });
        await fs.writeFile(cli.cacheFile, JSON.stringify({ checkedAt: Date.now(), latest: "1.31.0" }));
        const early = await cli.run(["--help"], 30 * MINUTE);
        expect(early.code).toBe(0);
        expect(early.stderr).toContain("1.31.0");
        await settle();
        expect(await requestCount(cli)).toBe(0);
        await cli.run(["--help"], 2 * HOUR);
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(1);
    });

    it.each(["not json", "null", JSON.stringify({ checkedAt: "x", latest: 5 })])(
        "ignores an unreadable cache %s and checks",
        async (content) => {
            const cli = await fixture("1.31.0");
            await cli.respond();
            await fs.mkdir(path.dirname(cli.cacheFile), { recursive: true });
            await fs.writeFile(cli.cacheFile, content);
            expect((await cli.run(["--help"])).code).toBe(0);
            await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBe(1);
        },
    );

    // Directory times come from the real clock, so the lock is backdated instead of shifting Date.now().
    async function abandonedLock(cli: Awaited<ReturnType<typeof fixture>>, ageMs: number): Promise<void> {
        const lock = `${cli.cacheFile}.lock`;
        await fs.mkdir(lock, { recursive: true });
        const then = new Date(Date.now() - ageMs);
        await fs.utimes(lock, then, then);
    }

    it("recovers from a lock left by a dead worker after about a minute (1162:G13)", async () => {
        const young = await fixture("1.31.0");
        await young.respond();
        await abandonedLock(young, 30 * 1000);
        await young.run(["--help"]);
        await settle();
        expect(await requestCount(young)).toBe(0);

        const old = await fixture("1.31.0");
        await old.respond();
        await abandonedLock(old, 2 * MINUTE);
        await old.run(["--help"]);
        await expect.poll(() => requestCount(old), { timeout: 8000 }).toBe(1);
    });

    it("makes one request when commands start together after a stale lock (1162:G13)", async () => {
        const cli = await fixture("1.31.0");
        await cli.respond();
        await abandonedLock(cli, 5 * MINUTE);
        await Promise.all([1, 2, 3, 4].map(() => cli.run(["--help"])));
        await expect.poll(() => requestCount(cli), { timeout: 8000 }).toBeGreaterThan(0);
        await settle();
        expect(await requestCount(cli)).toBe(1);
    });

    it.each(["1.30.0", "1.29.9", "invalid", "offline"])(
        "is quiet and throttles checks with registry result %s",
        async (latest) => {
            const cli = await fixture(latest);
            await cli.respond();
            expect((await cli.run(["unknown-verb"])).code).toBe(2);
            await expect.poll(cli.requests, { timeout: 8000 }).not.toBe("");
            const results = await Promise.all([cli.run(["--help"]), cli.run(["version"])]);
            for (const { stderr } of results) {
                expect(stderr).not.toContain("npm install");
                expect(stderr).not.toContain("offline");
            }
            expect((await cli.requests()).trim().split("\n")).toHaveLength(1);
        },
    );
});
