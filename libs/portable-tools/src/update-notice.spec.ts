import { spawn } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { once } from "node:events";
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
        async run(args: string[], clockOffsetMs = 0) {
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
                        TEST_REGISTRY_VERSION: latest,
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

describe("release update notice", () => {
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

        await cli.run(["--help"], 24 * 60 * 60 * 1000 + 1000);
        await expect
            .poll(async () => (await cli.requests()).trim().split("\n"), {
                timeout: 8000,
            })
            .toHaveLength(2);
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
