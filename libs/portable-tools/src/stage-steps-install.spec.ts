/**
 * Step files travel with their stage (epic #1327, story #1330): the release carries them, and both
 * installs and removal treat them as files of the stage folder `skills/<stage>/`. Every stage here
 * is a fixture.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONFIG_DIR_VAR } from "./install-location";
import { runNexusCli, type CliIo } from "./nexus-cli";
import { listPayloadFiles } from "./release-payload";
import { AUTHORED_ROOT_DIRNAME, COMPONENT_PAYLOAD_DIRNAME, hashComponentTree } from "./vendor-components";

const STAGE: string = "skills/nxs.demo";

/** Component-root-relative path to file text. */
type Tree = Record<string, string>;

const OLDER: Tree = {
    "commands/nxs.demo.md": "main file\n",
    [`${STAGE}/steps.json`]: "older declaration\n",
    [`${STAGE}/draft.md`]: "older draft\n",
    [`${STAGE}/dropped.md`]: "dropped\n",
    [`${STAGE}/file/dropped-too.md`]: "dropped too\n",
    "skills/nxs.retired/steps.json": "retired declaration\n",
    "skills/nxs.retired/only.md": "retired step\n",
};

const NEWER: Tree = {
    "commands/nxs.demo.md": "main file\n",
    [`${STAGE}/steps.json`]: "newer declaration\n",
    [`${STAGE}/draft.md`]: "newer draft\n",
};

let tmpDirs: string[] = [];
function makeTmpDir(prefix: string): string {
    const dir: string = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
    tmpDirs.push(dir);
    return dir;
}

let priorConfigDir: string | undefined;
let location: string = "";
beforeEach(() => {
    priorConfigDir = process.env[CONFIG_DIR_VAR];
    location = makeTmpDir("steps-location-");
    process.env[CONFIG_DIR_VAR] = location;
});
afterEach(() => {
    if (priorConfigDir === undefined) {
        delete process.env[CONFIG_DIR_VAR];
    } else {
        process.env[CONFIG_DIR_VAR] = priorConfigDir;
    }
    for (const dir of tmpDirs) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    tmpDirs = [];
});

function writeFile(file: string, text: string | Buffer): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
}

function writeTree(root: string, tree: Tree): string {
    for (const [rel, text] of Object.entries(tree)) {
        writeFile(path.join(root, rel), text);
    }
    return root;
}

function payloadOf(tree: Tree): string {
    return writeTree(makeTmpDir("steps-payload-"), tree);
}

/** A checkout whose authored tree holds `tree`. */
function checkoutOf(tree: Tree): string {
    const checkout: string = makeTmpDir("steps-checkout-");
    writeTree(path.join(checkout, AUTHORED_ROOT_DIRNAME), tree);
    return checkout;
}

function installed(rel: string): string {
    return path.join(location, rel);
}

async function nexus(...args: string[]): Promise<void> {
    const io: CliIo = { cwd: makeTmpDir("steps-cwd-"), stdout: (): void => {}, stderr: (): void => {} };
    expect(await runNexusCli(args, io)).toBe(0);
}

/** The repository has no property-testing library, so the runner's own seeded generator stands in. */
function generator(seed: number): (bound: number) => number {
    let state: number = seed;
    return (bound: number): number => {
        state = (state * 48271) % 2147483647;
        return state % bound;
    };
}

describe("step files in a release", () => {
    it("carries every step file and every declaration, byte for byte (1327:G7)", () => {
        const repo: string = checkoutOf(OLDER);

        const staged: Map<string, string> = new Map(listPayloadFiles(repo).map((f) => [f.staged, f.source]));

        for (const [rel, text] of Object.entries(OLDER)) {
            const source: string | undefined = staged.get(`${COMPONENT_PAYLOAD_DIRNAME}/${rel}`);
            expect(source, rel).toBeDefined();
            expect(fs.readFileSync(source as string, "utf8"), rel).toBe(text);
        }
    });

    it("property: changing one byte of a step file or a declaration changes the fingerprint (1327:G7)", () => {
        const next = generator(7);
        for (let round = 0; round < 40; round++) {
            const files: string[] = [`${STAGE}/steps.json`];
            const count: number = 1 + next(5);
            for (let i = 0; i < count; i++) {
                files.push(next(2) === 1 ? `${STAGE}/nested/${i}.md` : `${STAGE}/${i}.md`);
            }
            const root: string = payloadOf(Object.fromEntries(files.map((rel) => [rel, `text ${next(1000)} of ${rel}\n`])));
            const before: string = hashComponentTree(root);

            const target: string = path.join(root, files[next(files.length)]);
            const bytes: Buffer = fs.readFileSync(target);
            const at: number = next(bytes.length);
            bytes[at] = (bytes[at] + 1 + next(255)) % 256;
            fs.writeFileSync(target, bytes);

            expect(hashComponentTree(root)).not.toBe(before);
        }
    });
});

describe("step files through install and removal", () => {
    it("replaces changed step files and deletes the ones the release no longer has (1327:G8)", async () => {
        await nexus("install", "--payload", payloadOf(OLDER));

        await nexus("install", "--payload", payloadOf(NEWER));

        expect(fs.readFileSync(installed(`${STAGE}/draft.md`), "utf8")).toBe("newer draft\n");
        expect(fs.readFileSync(installed(`${STAGE}/steps.json`), "utf8")).toBe("newer declaration\n");
        for (const gone of [`${STAGE}/dropped.md`, `${STAGE}/file`, "skills/nxs.retired"]) {
            expect(fs.existsSync(installed(gone)), gone).toBe(false);
        }
    });

    it("leaves no step file behind when Nexus is removed (1327:G8)", async () => {
        await nexus("install", "--payload", payloadOf(OLDER));

        await nexus("uninstall");

        expect(fs.existsSync(installed(STAGE))).toBe(false);
        expect(fs.existsSync(installed("skills/nxs.retired"))).toBe(false);
    });

    it("deletes no file that Nexus does not own (1327:G23)", async () => {
        const foreign: Tree = { "skills/my-stage/steps.json": "mine\n", "skills/my-stage/draft.md": "my draft\n" };
        await nexus("install", "--payload", payloadOf(OLDER));
        writeTree(location, foreign);

        await nexus("install", "--payload", payloadOf(NEWER));
        await nexus("uninstall");

        for (const [rel, text] of Object.entries(foreign)) {
            expect(fs.readFileSync(installed(rel), "utf8"), rel).toBe(text);
        }
    });

    it("never writes or deletes through a pointer into the checkout (1327:G23)", async () => {
        const checkout: string = checkoutOf(OLDER);
        const authored = (rel: string): string => path.join(checkout, AUTHORED_ROOT_DIRNAME, rel);
        await nexus("install", "--from-checkout", checkout);

        await nexus("install", "--payload", payloadOf(NEWER));
        await nexus("install", "--from-checkout", checkout);
        await nexus("uninstall");

        for (const [rel, text] of Object.entries(OLDER)) {
            expect(fs.readFileSync(authored(rel), "utf8"), rel).toBe(text);
        }
    });

    it("points at a newly added step file once the install from the checkout runs again (1327:G10)", async () => {
        const checkout: string = checkoutOf(NEWER);
        const added: string = path.join(checkout, AUTHORED_ROOT_DIRNAME, STAGE, "added.md");
        await nexus("install", "--from-checkout", checkout);
        writeFile(added, "added\n");

        await nexus("install", "--from-checkout", checkout);

        expect(fs.realpathSync(installed(`${STAGE}/added.md`))).toBe(added);
    });

    it("has the contributor guide say that adding or removing a step file needs that run (1327:G10)", () => {
        const guide: string = fs.readFileSync(path.resolve(__dirname, "../../../CONTRIBUTING.md"), "utf8");
        const paragraph: string | undefined = guide
            .split(/\n\s*\n/)
            .find((block) => /step file/i.test(block) && /install/i.test(block));

        expect(paragraph).toMatch(/add or remove/i);
    });
});
