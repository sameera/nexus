/**
 * `nexus stage-steps <stage> <entry-mode>` (epic #1327, story #1329): plain code reads a stage's
 * declaration at the install location and prints the step files a run of that entry mode reads.
 * Every stage here is a fixture.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deployComponents } from "./deploy-components";
import { runNexusCli, type CliIo } from "./nexus-cli";
import { copyComponentTree, hashComponentTree } from "./vendor-components";

interface Step {
    file: string;
    modes: string[];
}

interface Run {
    code: number;
    out: string[];
    err: string[];
}

let tmpDirs: string[] = [];
function makeTmpDir(prefix: string): string {
    const dir: string = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
    tmpDirs.push(dir);
    return dir;
}

const savedEnv: Record<string, string | undefined> = {};
beforeEach(() => {
    for (const name of ["CLAUDE_CONFIG_DIR", "HOME"]) {
        savedEnv[name] = process.env[name];
    }
    process.env["HOME"] = makeTmpDir("stage-home-");
    delete process.env["CLAUDE_CONFIG_DIR"];
});

afterEach(() => {
    for (const [name, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
    for (const dir of tmpDirs) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    tmpDirs = [];
});

function useConfigDir(): string {
    const dir: string = makeTmpDir("stage-config-");
    process.env["CLAUDE_CONFIG_DIR"] = dir;
    return dir;
}

function writeFile(file: string, text: string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
}

/** A stage folder under `root`: the declaration, and one step file for each step it names. */
function writeStage(root: string, stage: string, steps: Step[]): string {
    const folder: string = path.join(root, "skills", stage);
    writeFile(path.join(folder, "steps.json"), JSON.stringify({ steps }));
    for (const step of steps) {
        writeFile(path.join(folder, step.file), `text of ${step.file}\n`);
    }
    return folder;
}

const DEMO_STEPS: Step[] = [
    { file: "read-input.md", modes: ["intent", "promotion"] },
    { file: "draft.md", modes: ["intent"] },
    { file: "load-stub.md", modes: ["promotion"] },
    { file: "file/issues.md", modes: ["intent", "promotion"] },
];

async function run(args: string[], cwd: string = makeTmpDir("stage-cwd-")): Promise<Run> {
    const out: string[] = [];
    const err: string[] = [];
    const io: CliIo = {
        cwd,
        stdout: (line: string): void => {
            out.push(line);
        },
        stderr: (line: string): void => {
            err.push(line);
        },
    };
    const code: number = await runNexusCli(args, io);
    return { code, out, err };
}

/** The repository has no property-testing library, so the runner's own seeded generator stands in. */
function generator(seed: number): (bound: number) => number {
    let state: number = seed;
    return (bound: number): number => {
        state = (state * 48271) % 2147483647;
        return state % bound;
    };
}

describe("nexus stage-steps: the list", () => {
    it("prints one path per step of the entry mode, in declared order (1327:G1)", async () => {
        const config: string = useConfigDir();
        const folder: string = writeStage(config, "nxs.demo", DEMO_STEPS);

        const promotion: Run = await run(["stage-steps", "nxs.demo", "promotion"]);

        expect(promotion.code).toBe(0);
        expect(promotion.out).toEqual(["read-input.md", "load-stub.md", "file/issues.md"].map((f) => path.join(folder, f)));
    });

    it("property: any declaration lists exactly the mode's steps, in declared order (1327:G1)", async () => {
        const next = generator(1329);
        const modes: string[] = ["intent", "promotion", "from", "discovery"];
        for (let round = 0; round < 40; round++) {
            const config: string = useConfigDir();
            const count: number = 1 + next(6);
            const steps: Step[] = [];
            for (let i = 0; i < count; i++) {
                const chosen: string[] = modes.filter(() => next(2) === 1);
                // Names that sort in another order than the declaration lists them.
                steps.push({ file: `${next(90) + 10}-${i}.md`, modes: chosen.length > 0 ? chosen : [modes[next(4)]] });
            }
            const folder: string = writeStage(config, "nxs.demo", steps);
            const mode: string = steps[next(count)].modes[0];

            const result: Run = await run(["stage-steps", "nxs.demo", mode]);

        expect(result.code).toBe(0);
            expect(result.out).toEqual(steps.filter((s) => s.modes.includes(mode)).map((s) => path.join(folder, s.file)));
        }
    });

    it("prints absolute paths only, and no step text (1327:G2)", async () => {
        const config: string = useConfigDir();
        writeStage(config, "nxs.demo", DEMO_STEPS);

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.out.length).toBeGreaterThan(0);
        for (const line of result.out) {
            expect(path.isAbsolute(line)).toBe(true);
            expect(fs.statSync(line).isFile()).toBe(true);
        }
        expect(result.out.join("\n")).not.toContain("text of");
    });

    it("takes stage names and entry modes only from the installed declarations (1327:G5)", async () => {
        const config: string = useConfigDir();
        const folder: string = writeStage(config, "nxs-anything", [{ file: "only.md", modes: ["whenever"] }]);
        const repo: string = makeTmpDir("stage-repo-");
        writeStage(repo, "nxs.local", DEMO_STEPS);
        writeStage(path.join(repo, "components"), "nxs.local", DEMO_STEPS);
        writeStage(path.join(repo, ".claude"), "nxs.local", DEMO_STEPS);

        const installed: Run = await run(["stage-steps", "nxs-anything", "whenever"], repo);
        const local: Run = await run(["stage-steps", "nxs.local", "intent"], repo);

        expect(installed.out).toEqual([path.join(folder, "only.md")]);
        expect(local.code).not.toBe(0);
        expect(local.out).toEqual([]);
    });

    it.each([
        ["an unknown stage", ["stage-steps", "nxs.nope", "intent"]],
        ["an unknown entry mode", ["stage-steps", "nxs.demo", "nope"]],
        ["a missing entry mode", ["stage-steps", "nxs.demo"]],
        ["an extra argument", ["stage-steps", "nxs.demo", "intent", "--extra"]],
    ])("prints no path for %s", async (_: string, args: string[]) => {
        writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS);

        const result: Run = await run(args);

        expect(result.code).not.toBe(0);
        expect(result.out).toEqual([]);
        expect(result.err.join("\n")).toContain("stage-steps");
    });

    it.each([
        ["is not JSON", "{ nope"],
        ["holds no step list", "{}"],
        ["holds a step with no file", JSON.stringify({ steps: [{ modes: ["intent"] }] })],
        ["holds a step with no entry mode", JSON.stringify({ steps: [{ file: "a.md", modes: [] }] })],
    ])("prints no path when the declaration %s", async (_: string, text: string) => {
        const config: string = useConfigDir();
        writeFile(path.join(config, "skills", "nxs.demo", "steps.json"), text);

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).not.toBe(0);
        expect(result.out).toEqual([]);
    });

    it("property: any missing or dangling step file is named, and no path is printed (1327:G19)", async () => {
        const next = generator(19);
        for (let round = 0; round < 20; round++) {
            const config: string = useConfigDir();
            const folder: string = writeStage(config, "nxs.demo", DEMO_STEPS);
            const intent: Step[] = DEMO_STEPS.filter((s) => s.modes.includes("intent"));
            const gone: string = path.join(folder, intent[next(intent.length)].file);
            fs.rmSync(gone);
            if (next(2) === 1) {
                fs.symlinkSync(path.join(config, "no-such-file"), gone);
            }

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

            expect(result.code).not.toBe(0);
            expect(result.out).toEqual([]);
            expect(result.err.join("\n")).toContain(gone);
        }
    });
});

describe("nexus stage-steps: where the paths point", () => {
    it("in a copied install, prints paths under the named directory and none under the home default (1327:G3)", async () => {
        const payload: string = makeTmpDir("stage-payload-");
        writeStage(payload, "nxs.demo", DEMO_STEPS);
        // A release of the same name under the home default, which must not answer.
        deployComponents({ kind: "directory", dir: payload }, path.join(process.env["HOME"] as string, ".claude"), { owner: "nexus" });
        const config: string = useConfigDir();
        deployComponents({ kind: "directory", dir: payload }, config, { owner: "nexus" });

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).toBe(0);
        expect(result.out).toHaveLength(3);
        for (const line of result.out) {
            expect(line.startsWith(config + path.sep)).toBe(true);
            expect(fs.existsSync(line)).toBe(true);
        }
    });

    it("in an install from a checkout, a printed path reads the checkout's uncommitted text (1327:G4, 1327:G3)", async () => {
        const checkout: string = makeTmpDir("stage-checkout-");
        const authored: string = writeStage(path.join(checkout, "components"), "nxs.demo", DEMO_STEPS);
        const config: string = useConfigDir();
        expect((await run(["install", "--from-checkout", checkout])).code).toBe(0);
        fs.writeFileSync(path.join(authored, "draft.md"), "edited after the install\n");

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).toBe(0);
        for (const line of result.out) {
            expect(line.startsWith(config + path.sep)).toBe(true);
            expect(fs.existsSync(line)).toBe(true);
        }
        expect(fs.readFileSync(result.out[1], "utf8")).toBe("edited after the install\n");
    });
});

describe("nexus stage-steps: release and install", () => {
    it("property: a release holds every stage file, and one changed byte changes its fingerprint (1327:G7)", () => {
        const next = generator(7);
        const authored: string = makeTmpDir("stage-authored-");
        writeStage(authored, "nxs.demo", DEMO_STEPS);
        const release: string = makeTmpDir("stage-release-");
        const files: string[] = ["steps.json", ...DEMO_STEPS.map((s) => s.file)].map((f) => `skills/nxs.demo/${f}`);

        expect(copyComponentTree(authored, release).sort()).toEqual([...files].sort());

        const fingerprint: string = hashComponentTree(release);
        for (const file of files) {
            const target: string = path.join(release, file);
            const original: Buffer = fs.readFileSync(target);
            const changed: Buffer = Buffer.from(original);
            changed[next(changed.length)] ^= 1;
            fs.writeFileSync(target, changed);

            expect(hashComponentTree(release), file).not.toBe(fingerprint);
            fs.writeFileSync(target, original);
        }
    });

    it("finds a newly added step file once the install from the checkout is run again (1327:G10)", async () => {
        const checkout: string = makeTmpDir("stage-checkout-");
        const components: string = path.join(checkout, "components");
        writeStage(components, "nxs.demo", DEMO_STEPS);
        const config: string = useConfigDir();
        await run(["install", "--from-checkout", checkout]);
        writeStage(components, "nxs.demo", [...DEMO_STEPS, { file: "added.md", modes: ["intent"] }]);

        const before: Run = await run(["stage-steps", "nxs.demo", "intent"]);
        await run(["install", "--from-checkout", checkout]);
        const after: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(before.out).toEqual([]);
        expect(after.out).toContain(path.join(config, "skills", "nxs.demo", "added.md"));
    });

    it("the contributor guide says that a step file added or removed needs that run (1327:G10)", () => {
        const guide: string = fs.readFileSync(path.resolve(__dirname, "../../..", "CONTRIBUTING.md"), "utf8");

        expect(guide.replace(/\s+/g, " ")).toMatch(/Re-run the install verb[^.]*add or remove[^.]*step file/);
    });
});

describe("nexus stage-steps: never outside the stage folder", () => {
    it.each([["../nxs.demo"], ["nxs.demo/../nxs.demo"], ["/etc"], [".."], [""]])(
        "refuses the stage name '%s' (1327:G6)",
        async (stage: string) => {
            writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS);

            const result: Run = await run(["stage-steps", stage, "intent"]);

            expect(result.code).not.toBe(0);
            expect(result.out).toEqual([]);
        },
    );

    it("property: whatever file a declaration names, no printed path leaves the stage folder (1327:G6)", async () => {
        const next = generator(6);
        const segments: string[] = ["..", ".", "a", "nxs.other", "", "b.md", "..b"];
        const config: string = useConfigDir();
        writeFile(path.join(config, "skills", "nxs.other", "b.md"), "another stage\n");
        writeFile(path.join(config, "b.md"), "outside\n");
        const folder: string = path.join(config, "skills", "nxs.demo");
        writeFile(path.join(folder, "b.md"), "inside\n");
        writeFile(path.join(folder, "..b"), "inside\n");
        writeFile(path.join(folder, "a", "b.md"), "inside\n");
        const named: string[] = [path.join(config, "b.md"), "../nxs.other/b.md", "../../b.md", "b.md\n/etc/hostname"];
        for (let round = 0; round < 60; round++) {
            const parts: string[] = [];
            for (let i = 0, count = 1 + next(4); i < count; i++) {
                parts.push(segments[next(segments.length)]);
            }
            named.push((next(5) === 0 ? "/" : "") + parts.join("/"));
        }

        for (const file of named) {
            writeFile(path.join(folder, "steps.json"), JSON.stringify({ steps: [{ file, modes: ["intent"] }] }));

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

            if (result.code !== 0) {
                expect(result.out).toEqual([]);
                continue;
            }
            expect(result.out).toHaveLength(1);
            expect(path.resolve(result.out[0])).toBe(result.out[0]);
            expect(result.out[0].startsWith(folder + path.sep)).toBe(true);
        }
    });
});

describe("nexus stage-steps: existing behaviour to preserve", () => {
    it.each([
        ["empty", ""],
        ["relative", "some/dir"],
        ["a file", "FILE"],
    ])("an unusable configuration directory (%s) is an error, never the home default (1327:G22)", async (_: string, value: string) => {
        writeStage(path.join(process.env["HOME"] as string, ".claude"), "nxs.demo", DEMO_STEPS);
        const file: string = path.join(makeTmpDir("stage-file-"), "not-a-directory");
        fs.writeFileSync(file, "");
        process.env["CLAUDE_CONFIG_DIR"] = value === "FILE" ? file : value;

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).not.toBe(0);
        expect(result.out).toEqual([]);
    });
});

describe("nexus stage-steps: usage", () => {
    it("is listed in the executable's usage with everything it accepts (1327:G11)", async () => {
        const help: Run = await run(["--help"]);

        expect(help.out.join("\n")).toContain("nexus stage-steps <stage> <entry-mode>");
    });
});
