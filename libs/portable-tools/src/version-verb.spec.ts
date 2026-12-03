/**
 * `nexus version` (story #305): the one command that reports what is installed — the release
 * version, the component payload's fingerprint and the install location. It is what a user runs
 * when something is already wrong, so a broken environment must not stop it reporting.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runNexusCli, type CliIo } from "./nexus-cli";
import { RELEASE_MANIFEST_FILE, RELEASE_PACKAGE_NAME, releaseVersion } from "@nexus/release-identity/release";
import { authoredComponentRoot, AUTHORED_ROOT_DIRNAME, hashComponentTree } from "./vendor-components";

let tmpDirs: string[] = [];
beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ tag_name: `v${releaseVersion()}` })));
});

function makeTmpDir(prefix: string): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tmpDirs.push(dir);
    return dir;
}
afterEach(() => {
    vi.unstubAllGlobals();
    for (const dir of tmpDirs) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    tmpDirs = [];
});

interface CapturedIo extends CliIo {
    out: string[];
    err: string[];
}
function makeIo(cwd: string): CapturedIo {
    const out: string[] = [];
    const err: string[] = [];
    return {
        cwd,
        out,
        err,
        stdout: (s: string): void => {
            out.push(s);
        },
        stderr: (s: string): void => {
            err.push(s);
        },
    };
}

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");

describe("nexus version", () => {
    it("warns on stderr when the Nexus repository has a newer release", async () => {
        const [major, minor] = releaseVersion()!.split(".").map(Number);
        const latest = `${major}.${minor + 1}.0`;
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({ tag_name: `v${latest}` }));
        const io = makeIo(REPO_ROOT);

        expect(await runNexusCli(["version"], io)).toBe(0);
        expect(fetch).toHaveBeenCalledWith(
            "https://api.github.com/repos/sameera/nexus/releases/latest",
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(io.out).toHaveLength(1);
        expect(JSON.parse(io.out[0]).version).toBe(releaseVersion());
        expect(io.err.join("\n")).toContain(latest);
        expect(io.err.join("\n")).toContain(`npm install -g ${RELEASE_PACKAGE_NAME}`);
    });

    it.each([
        ["an older release", () => Response.json({ tag_name: "v0.0.0" })],
        ["an unexpected tag", () => Response.json({ tag_name: "nightly" })],
        ["a rate limit", () => new Response(null, { status: 429 })],
    ] as const)("reports the installed version quietly with %s", async (_, response) => {
        vi.mocked(fetch).mockResolvedValueOnce(response());
        const io = makeIo(REPO_ROOT);

        expect(await runNexusCli(["version"], io)).toBe(0);
        expect(JSON.parse(io.out[0]).version).toBe(releaseVersion());
        expect(io.err).toEqual([]);
    });

    it("reports the installed version when the release check fails", async () => {
        vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
        const io = makeIo(REPO_ROOT);

        expect(await runNexusCli(["version"], io)).toBe(0);
        expect(JSON.parse(io.out[0]).version).toBe(releaseVersion());
        expect(io.err).toEqual([]);
    });

    it("prints exactly one JSON object carrying the release, the payload fingerprint and the install location", async () => {
        const io: CapturedIo = makeIo(REPO_ROOT);
        const code: number = await runNexusCli(["version"], io);

        expect(code).toBe(0);
        expect(io.out).toHaveLength(1);
        const reported = JSON.parse(io.out[0]);
        expect(reported.version).toBe(releaseVersion());
        expect(reported.componentPayload).toBe(hashComponentTree(authoredComponentRoot(import.meta.dirname)));
        expect(reported.installLocation).toBeDefined();
        expect(reported).not.toHaveProperty("python");
    });

    it("reports the release the one declaration states", () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, RELEASE_MANIFEST_FILE), "utf8"));
        expect(manifest.name).toBe(RELEASE_PACKAGE_NAME);
        expect(releaseVersion()).toBe(manifest.version);
    });

    it("still reports every key, and exits zero, on a machine with no interpreter on PATH", async () => {
        const io: CapturedIo = makeIo(REPO_ROOT);
        const emptyPath: string = makeTmpDir("no-python-");
        const saved: string | undefined = process.env["PATH"];
        process.env["PATH"] = emptyPath;
        let code: number;
        try {
            code = await runNexusCli(["version"], io);
        } finally {
            process.env["PATH"] = saved;
        }

        expect(code).toBe(0);
        expect(io.out).toHaveLength(1);
        const reported = JSON.parse(io.out[0]);
        expect(reported).not.toHaveProperty("python");
        expect(reported.version).toBe(releaseVersion());
        expect(io.err).toEqual([]);
    });

    it("rejects an unknown argument rather than reporting something it was not asked for", async () => {
        const io: CapturedIo = makeIo(REPO_ROOT);
        expect(await runNexusCli(["version", "--wat"], io)).toBe(2);
        expect(io.out).toHaveLength(0);
    });
});

describe("no repository carries a Nexus version (AC4 — the refuted per-repository pin)", () => {
    it("deploying the components writes no file naming a version into the target repo", async () => {
        const payload: string = makeTmpDir("version-payload-");
        fs.mkdirSync(path.join(payload, "commands"), { recursive: true });
        fs.writeFileSync(path.join(payload, "commands", "nxs.epic.md"), "epic\n");
        const target: string = makeTmpDir("version-target-");
        const io: CapturedIo = makeIo(target);

        expect(await runNexusCli(["deploy", "--payload", payload, "--target", target], io)).toBe(0);

        const version: string = releaseVersion() ?? "";
        const written: string[] = [];
        const walk = (dir: string): void => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const abs: string = path.join(dir, entry.name);
                if (entry.isDirectory()) walk(abs);
                else written.push(abs);
            }
        };
        walk(target);
        expect(written.length).toBeGreaterThan(0);
        for (const file of written) {
            expect(fs.readFileSync(file, "utf8")).not.toContain(version);
        }
    });
});

/**
 * Story #319 AC3: the maintainer whose install location points at a checkout has to be able to
 * see that from the one verb they run when they want to know what is installed — and it has to
 * name the checkout, because "a pointing install" without the path does not tell them which
 * working tree is currently the one that runs.
 */
describe("nexus version reports what the install location holds", () => {
    function pointingInstall(): { location: string; checkout: string } {
        const checkout: string = makeTmpDir("version-checkout-");
        fs.mkdirSync(path.join(checkout, AUTHORED_ROOT_DIRNAME, "commands"), { recursive: true });
        fs.writeFileSync(path.join(checkout, AUTHORED_ROOT_DIRNAME, "commands", "nxs.epic.md"), "authored\n");
        const location: string = makeTmpDir("version-location-");
        fs.mkdirSync(path.join(location, "commands"), { recursive: true });
        fs.symlinkSync(
            path.join(checkout, AUTHORED_ROOT_DIRNAME, "commands", "nxs.epic.md"),
            path.join(location, "commands", "nxs.epic.md"),
        );
        return { location, checkout };
    }

    async function reportWithLocation(location: string): Promise<Record<string, unknown>> {
        const io: CapturedIo = makeIo(REPO_ROOT);
        const saved: string | undefined = process.env["CLAUDE_CONFIG_DIR"];
        process.env["CLAUDE_CONFIG_DIR"] = location;
        try {
            expect(await runNexusCli(["version"], io)).toBe(0);
        } finally {
            if (saved === undefined) delete process.env["CLAUDE_CONFIG_DIR"];
            else process.env["CLAUDE_CONFIG_DIR"] = saved;
        }
        expect(io.out).toHaveLength(1);
        return JSON.parse(io.out[0]);
    }

    it("says the location points at a checkout, and names the checkout", async () => {
        const { location, checkout } = pointingInstall();

        const reported = await reportWithLocation(location);

        const installLocation = reported["installLocation"] as Record<string, unknown>;
        expect(installLocation["path"]).toBe(location);
        expect(installLocation["content"]).toBe("checkout-pointer");
        expect(installLocation["checkout"]).toBe(path.join(checkout, AUTHORED_ROOT_DIRNAME));
    });

    it("says a copied release is a copy, and names no checkout", async () => {
        const location: string = makeTmpDir("version-copy-");
        fs.mkdirSync(path.join(location, "commands"), { recursive: true });
        fs.writeFileSync(path.join(location, "commands", "nxs.epic.md"), "copied\n");

        const reported = await reportWithLocation(location);

        const installLocation = reported["installLocation"] as Record<string, unknown>;
        expect(installLocation["content"]).toBe("copy");
        expect(installLocation["checkout"]).toBeNull();
    });

    it("reports no component set rather than guessing when the location holds none", async () => {
        const reported = await reportWithLocation(makeTmpDir("version-empty-"));

        const installLocation = reported["installLocation"] as Record<string, unknown>;
        expect(installLocation["content"]).toBeNull();
        expect(installLocation["checkout"]).toBeNull();
    });
});
