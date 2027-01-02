/**
 * `nexus stage-steps <stage> <entry-mode>` (epic #1327, stories #1329 and #1331): plain code reads a
 * stage's declaration at the install location and prints the step files a run of that entry mode
 * reads, as the repository's feature flags leave them.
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

type Flag = { add: string } | { drop: string } | { swap: string; with: string };

/** A stage folder under `root`: the declaration, and one step file for each file it names. */
function writeStage(root: string, stage: string, steps: Step[], flags?: Record<string, Flag>): string {
    const folder: string = path.join(root, "skills", stage);
    writeFile(path.join(folder, "steps.json"), JSON.stringify({ steps, flags }));
    const replacements: string[] = Object.values(flags ?? {}).flatMap((flag) => ("with" in flag ? [flag.with] : []));
    for (const file of [...steps.map((step) => step.file), ...replacements]) {
        writeFile(path.join(folder, file), `text of ${file}\n`);
    }
    return folder;
}

/** A repository whose settings give `flags` (`<stage>/<flag>` to value) in the feature-flags section. */
function writeRepo(flags: Record<string, string>, file: string = "settings.yml", repo: string = makeTmpDir("stage-repo-")): string {
    const lines: string[] = Object.entries(flags).map(([key, value]) => `  ${key}: ${value}`);
    writeFile(path.join(repo, ".nexus", "config", file), ["feature-flags:", ...lines, ""].join("\n"));
    return repo;
}

const FLAGGED_STEPS: Step[] = [
    { file: "read-input.md", modes: ["intent", "promotion"] },
    { file: "cold-read.md", modes: ["intent"] },
    { file: "gate.md", modes: ["intent"] },
    { file: "draft.md", modes: ["intent", "promotion"] },
    { file: "file.md", modes: ["intent", "promotion"] },
];

const FLAGS: Record<string, Flag> = {
    "with-cold-read": { add: "cold-read.md" },
    "no-gate": { drop: "gate.md" },
    "new-draft": { swap: "draft.md", with: "draft-v2.md" },
};

/** The intent list of the flagged fixture with the named flags on. */
async function flaggedList(settings: Record<string, string>, mode: string = "intent"): Promise<Run & { files: string[] }> {
    const folder: string = writeStage(useConfigDir(), "nxs.demo", FLAGGED_STEPS, FLAGS);
    const result: Run = await run(["stage-steps", "nxs.demo", mode], writeRepo(settings));
    return { ...result, files: result.out.map((line) => path.relative(folder, line)) };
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

const DECLARED_INTENT: string[] = ["read-input.md", "gate.md", "draft.md", "file.md"];

interface FlagCase {
    steps: Step[];
    flags: Record<string, Flag>;
    on: Set<string>;
    /** The list the declaration and the flags that are on should give. */
    expected: string[];
}

/** A random declaration in which every step is plain, added, dropped or swapped, each flag on or off. */
function randomFlagCase(next: (bound: number) => number): FlagCase {
    const steps: Step[] = [{ file: "first.md", modes: ["intent"] }];
    const flags: Record<string, Flag> = {};
    const on = new Set<string>();
    const expected: string[] = ["first.md"];
    for (let i = 0, count = 1 + next(6); i < count; i++) {
        const file: string = `${next(90) + 10}-${i}.md`;
        steps.push({ file, modes: ["intent"] });
        const kind: number = next(4);
        const flag: string = `flag-${i}`;
        const isOn: boolean = kind !== 0 && next(2) === 1;
        if (kind === 1) flags[flag] = { add: file };
        if (kind === 2) flags[flag] = { drop: file };
        if (kind === 3) flags[flag] = { swap: file, with: `new-${i}.md` };
        if (isOn) on.add(flag);
        if (kind === 0 || (kind === 1 && isOn) || (kind === 2 && !isOn) || (kind === 3 && !isOn)) expected.push(file);
        if (kind === 3 && isOn) expected.push(`new-${i}.md`);
    }
    return { steps, flags, on, expected };
}

describe("nexus stage-steps: feature flags", () => {
    it("adds its step at its place when on, and leaves it out when off (1327:G12, 1327:G13)", async () => {
        const on = await flaggedList({ "nxs.demo/with-cold-read": "on" });
        const off = await flaggedList({ "nxs.demo/with-cold-read": "off" });

        expect(on.files).toEqual(["read-input.md", "cold-read.md", "gate.md", "draft.md", "file.md"]);
        expect(off.files).toEqual(DECLARED_INTENT);
    });

    it("drops its step when on, and lists it when off (1327:G12, 1327:G13)", async () => {
        const on = await flaggedList({ "nxs.demo/no-gate": "on" });
        const off = await flaggedList({ "nxs.demo/no-gate": "off" });

        expect(on.files).toEqual(["read-input.md", "draft.md", "file.md"]);
        expect(off.files).toEqual(DECLARED_INTENT);
    });

    it("puts the replacement at the place and entry modes of the original when on (1327:G12, 1327:G13)", async () => {
        const on = await flaggedList({ "nxs.demo/new-draft": "on" });
        const promotion = await flaggedList({ "nxs.demo/new-draft": "on" }, "promotion");
        const off = await flaggedList({ "nxs.demo/new-draft": "off" });

        expect(on.files).toEqual(["read-input.md", "gate.md", "draft-v2.md", "file.md"]);
        expect(promotion.files).toEqual(["read-input.md", "draft-v2.md", "file.md"]);
        expect(off.files).toEqual(DECLARED_INTENT);
    });

    it("treats every flag as off in a repository that names none (1327:G13)", async () => {
        const folder: string = writeStage(useConfigDir(), "nxs.demo", FLAGGED_STEPS, FLAGS);

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).toBe(0);
        expect(result.out).toEqual(DECLARED_INTENT.map((file) => path.join(folder, file)));
        expect(result.err).toEqual([]);
    });

    it("property: any flags, each on or off, give the declaration's list as the flags that are on change it (1327:G12)", async () => {
        const next = generator(12);
        for (let round = 0; round < 40; round++) {
            const { steps, flags, on, expected } = randomFlagCase(next);
            const folder: string = writeStage(useConfigDir(), "nxs.demo", steps, flags);
            const settings = Object.fromEntries(Object.keys(flags).map((f) => [`nxs.demo/${f}`, on.has(f) ? "on" : "off"]));

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"], writeRepo(settings));

            expect(result.code).toBe(0);
            expect(result.out).toEqual(expected.map((file) => path.join(folder, file)));
        }
    });

    it("property: with every flag off or unnamed, no flag and no file listed only when on is mentioned (1327:G13)", async () => {
        const next = generator(13);
        for (let round = 0; round < 40; round++) {
            const { steps, flags } = randomFlagCase(next);
            const folder: string = writeStage(useConfigDir(), "nxs.demo", steps, flags);
            const named: string[] = Object.keys(flags).filter(() => next(2) === 1);
            const hidden: string[] = Object.values(flags).flatMap((f) => ("add" in f ? [f.add] : "with" in f ? [f.with] : []));

            const result: Run = await run(
                ["stage-steps", "nxs.demo", "intent"],
                writeRepo(Object.fromEntries(named.map((f) => [`nxs.demo/${f}`, "off"]))),
            );

            expect(result.code).toBe(0);
            expect(result.out).toEqual(steps.filter((s) => !hidden.includes(s.file)).map((s) => path.join(folder, s.file)));
            const text: string = [...result.out, ...result.err].join("\n");
            for (const word of [...Object.keys(flags), ...hidden]) {
                expect(text).not.toContain(word);
            }
        }
    });

    it("lets the per-person settings override the committed value", async () => {
        const folder: string = writeStage(useConfigDir(), "nxs.demo", FLAGGED_STEPS, FLAGS);
        const repo: string = writeRepo({ "nxs.demo/no-gate": "off" });
        writeRepo({ "nxs.demo/no-gate": "on" }, "settings.local.yml", repo);

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"], repo);

        expect(result.out).not.toContain(path.join(folder, "gate.md"));
    });

    it("searches for the settings from the directory it is given", async () => {
        const folder: string = writeStage(useConfigDir(), "nxs.demo", FLAGGED_STEPS, FLAGS);
        const repo: string = writeRepo({ "nxs.demo/no-gate": "on" });
        const nested: string = path.join(repo, "deep", "er");
        fs.mkdirSync(nested, { recursive: true });

        const result: Run = await run(["stage-steps", "nxs.demo", "intent", "--dir", nested]);
        const mistyped: Run = await run(["stage-steps", "nxs.demo", "intent", "--dir", path.join(repo, "nope")], repo);

        expect(result.code).toBe(0);
        expect(result.out).not.toContain(path.join(folder, "gate.md"));
        expect(mistyped.code).not.toBe(0);
        expect(mistyped.out).toEqual([]);
    });

    it("ignores a feature flag of another stage", async () => {
        const result = await flaggedList({ "nxs.other/anything": "maybe" });

        expect(result.code).toBe(0);
        expect(result.files).toEqual(DECLARED_INTENT);
    });

    it("property: a flag that names an undeclared step is refused, on or off, and both are named (1327:G14)", async () => {
        const next = generator(14);
        const shapes: ((step: string) => Flag)[] = [
            (step) => ({ add: step }),
            (step) => ({ drop: step }),
            (step) => ({ swap: step, with: "other.md" }),
        ];
        for (let round = 0; round < 30; round++) {
            const step: string = `gone-${next(1000)}.md`;
            const flag: string = `flag-${next(1000)}`;
            writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS, { [flag]: shapes[next(shapes.length)](step) });
            const value: string = next(2) === 1 ? "on" : "off";

            const result: Run = await run(
                ["stage-steps", "nxs.demo", "intent"],
                writeRepo({ [`nxs.demo/${flag}`]: value }),
            );

            expect(result.code).not.toBe(0);
            expect(result.out).toEqual([]);
            expect(result.err.join("\n")).toContain(flag);
            expect(result.err.join("\n")).toContain(step);
        }
    });

    it("property: two flags that govern one step are refused (1327:G15)", async () => {
        const next = generator(15);
        const shapes: Flag[] = [
            { add: "draft.md" },
            { drop: "draft.md" },
            { drop: "./draft.md" },
            { swap: "draft.md", with: "v2.md" },
            { swap: "load-stub.md", with: "draft.md" },
            { swap: "load-stub.md", with: "v2.md" },
        ];
        for (let round = 0; round < 30; round++) {
            // The first two shapes of a pair both touch draft.md, or both swap in the same file.
            const first: Flag = shapes[next(4)];
            const second: Flag = shapes[next(4)];
            writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS, { one: first, two: second });

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

            expect(result.code, JSON.stringify([first, second])).not.toBe(0);
            expect(result.out).toEqual([]);
        }
    });

    it.each<[string, Record<string, Flag>]>([
        ["swaps one replacement in twice", { one: { swap: "draft.md", with: "v2.md" }, two: { swap: "load-stub.md", with: "v2.md" } }],
        ["swaps in a step the stage already lists", { one: { swap: "draft.md", with: "load-stub.md" } }],
        ["swaps in a file outside the stage folder", { one: { swap: "draft.md", with: "../other.md" } }],
        ["states two effects at once", { one: { add: "draft.md", drop: "load-stub.md" } as Flag }],
        ["states no effect", { one: {} as Flag }],
    ])("prints no path when a flag %s", async (_: string, flags: Record<string, Flag>) => {
        const config: string = useConfigDir();
        writeFile(path.join(config, "skills", "nxs.demo", "steps.json"), JSON.stringify({ steps: DEMO_STEPS, flags }));

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expect(result.code).not.toBe(0);
        expect(result.out).toEqual([]);
    });

    it("property: an undeclared flag, or a value other than on or off, is refused and both are named (1327:G16)", async () => {
        const next = generator(16);
        const values: string[] = ["On", "OFF", "true", "yes", "1", '"on"', "'off'", "on # later", ""];
        for (let round = 0; round < 30; round++) {
            const undeclared: boolean = next(2) === 1;
            const flag: string = undeclared ? `typo-${next(1000)}` : "no-gate";
            const value: string = undeclared ? ["on", "off"][next(2)] : values[next(values.length)];

            const result = await flaggedList({ [`nxs.demo/${flag}`]: value });

            expect(result.code, `${flag}: ${value}`).not.toBe(0);
            expect(result.out).toEqual([]);
            expect(result.err.join("\n")).toContain(flag);
            expect(result.err.join("\n")).toContain(`'${value}'`);
        }
    });

    it("property: a flag set only in the hub's settings leaves a member's list unchanged (1327:G17)", async () => {
        const next = generator(17);
        for (let round = 0; round < 10; round++) {
            const folder: string = writeStage(useConfigDir(), "nxs.demo", FLAGGED_STEPS, FLAGS);
            const parent: string = makeTmpDir("stage-workspace-");
            const remote: string = "git@github.com:acme/docs-hub.git";
            const hub: string = path.join(parent, "docs-hub");
            const member: string = path.join(parent, "web-app");
            writeFile(
                path.join(hub, ".nexus", "config", "workspace.yml"),
                `hub:\n  name: docs-hub\n  remote: ${remote}\nmembers:\n  - name: web-app\n    remote: git@github.com:acme/web-app.git\n`,
            );
            writeFile(path.join(member, ".nexus", "config", "hub.yml"), `hub:\n  name: docs-hub\n  remote: ${remote}\n`);
            const set: string[] = Object.keys(FLAGS).filter(() => next(2) === 1);
            writeRepo(Object.fromEntries(["no-gate", ...set].map((f) => [`nxs.demo/${f}`, "on"])), "settings.yml", hub);

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"], member);

            expect(result.code).toBe(0);
            expect(result.out).toEqual(DECLARED_INTENT.map((file) => path.join(folder, file)));
        }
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

        expect(help.out.join("\n")).toContain("nexus stage-steps <stage> <entry-mode> [--dir <startDir>]");
    });
});

describe("nexus stage-steps: refusals", () => {
    /** Every line of the error stream, as a reader of both streams together would see them. */
    function errorLines(result: Run): string[] {
        return result.err.join("\n").split(/\r\n|[\n\r\u2028\u2029]/);
    }

    /** A line a reader of the list could take for one of its paths. */
    const PATH_LINE: RegExp = /^\s*(\/|\.{1,2}\/|~\/|[A-Za-z]:\\)/;

    function expectRefusal(result: Run): void {
        expect(result.code).not.toBe(0);
        expect(result.out).toEqual([]);
        expect(errorLines(result)[0]).toMatch(/^stage-steps: /);
        for (const line of errorLines(result)) {
            expect(line).not.toMatch(PATH_LINE);
        }
    }

    it("property: an unknown stage is named beside every stage there is (1327:G18)", async () => {
        const next = generator(18);
        for (let round = 0; round < 10; round++) {
            const config: string = useConfigDir();
            const stages: string[] = Array.from({ length: 1 + next(3) }, (_, i) => `nxs.stage-${i}-${next(100)}`);
            for (const stage of stages) writeStage(config, stage, DEMO_STEPS);
            const given: string = `nxs.gone-${next(1000)}`;

            const result: Run = await run(["stage-steps", given, "intent"]);

            expectRefusal(result);
            for (const word of [given, ...stages]) {
                expect(result.err.join("\n")).toContain(`'${word}'`);
            }
        }
    });

    it("property: an unknown or missing entry mode is refused, with every accepted mode named (1327:G18)", async () => {
        const next = generator(181);
        for (let round = 0; round < 20; round++) {
            const modes: string[] = Array.from({ length: 1 + next(4) }, (_, i) => `mode-${i}-${next(100)}`);
            writeStage(useConfigDir(), "nxs.demo", modes.map((mode, i) => ({ file: `${i}.md`, modes: [mode] })));
            const given: string | undefined = next(2) === 1 ? `wrong-${next(1000)}` : undefined;

            const result: Run = await run(["stage-steps", "nxs.demo", ...(given === undefined ? [] : [given])]);

            expectRefusal(result);
            for (const word of [given ?? "nxs.demo", ...modes]) {
                expect(result.err.join("\n")).toContain(`'${word}'`);
            }
        }
    });

    it("says that no stage has step files when there is none (1327:G18)", async () => {
        useConfigDir();

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expectRefusal(result);
        expect(result.err.join("\n")).toContain("'nxs.demo'");
        expect(result.err.join("\n")).toContain("none");
    });

    it.each(["settings.yml", "config.yml", "settings.local.yml"])(
        "refuses a %s that exists and cannot be read (1327:G20)",
        async (file: string) => {
            writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS);
            const repo: string = makeTmpDir("stage-repo-");
            // A directory in the file's place cannot be read, whoever runs the specs.
            fs.mkdirSync(path.join(repo, ".nexus", "config", file), { recursive: true });

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"], repo);

            expectRefusal(result);
        },
    );

    it("refuses a settings file that is a pointer to nothing (1327:G20)", async () => {
        writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS);
        const repo: string = makeTmpDir("stage-repo-");
        fs.mkdirSync(path.join(repo, ".nexus", "config"), { recursive: true });
        fs.symlinkSync(path.join(repo, "gone.yml"), path.join(repo, ".nexus", "config", "settings.yml"));

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"], repo);

        expectRefusal(result);
    });

    it("refuses an unreadable declaration (1327:G20)", async () => {
        fs.mkdirSync(path.join(useConfigDir(), "skills", "nxs.demo", "steps.json"), { recursive: true });

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expectRefusal(result);
    });

    it("property: a list that comes out empty is refused (1327:G20)", async () => {
        const next = generator(20);
        for (let round = 0; round < 10; round++) {
            const steps: Step[] = Array.from({ length: 1 + next(4) }, (_, i) => ({ file: `${i}.md`, modes: ["intent"] }));
            const flags: Record<string, Flag> = Object.fromEntries(steps.map((step, i) => [`flag-${i}`, { drop: step.file }]));
            writeStage(useConfigDir(), "nxs.demo", steps, flags);
            const settings = Object.fromEntries(Object.keys(flags).map((flag) => [`nxs.demo/${flag}`, "on"]));

            const result: Run = await run(["stage-steps", "nxs.demo", "intent"], writeRepo(settings));

            expectRefusal(result);
        }
    });

    it.each(["no-gate", "/no-gate"])("refuses the settings entry '%s', which names no stage", async (key: string) => {
        const result = await flaggedList({ [key]: "on" });

        expectRefusal(result);
        expect(result.err.join("\n")).toContain(`'${key}'`);
    });

    it("property: whatever values are given, no line of a refusal begins with a path (1327:G21)", async () => {
        const next = generator(21);
        const parts: string[] = ["\n", "\r", "\u2028", "/etc/passwd", "./a.md", "x", " "];
        const value = (): string => `v${Array.from({ length: 1 + next(5) }, () => parts[next(parts.length)]).join("")}`;
        writeStage(useConfigDir(), "nxs.demo", DEMO_STEPS);
        for (let round = 0; round < 30; round++) {
            const args: string[][] = [
                [value(), "intent"],
                ["nxs.demo", value()],
                ["nxs.demo", "intent", "--dir", value()],
                ["nxs.demo", "intent", `-${value()}`],
                ["nxs.demo", "intent", value()],
                [value()],
                [],
            ];

            const result: Run = await run(["stage-steps", ...args[next(args.length)]]);

            expectRefusal(result);
        }
    });

    it("keeps a refusal on one line when a broken declaration holds path-like lines (1327:G21)", async () => {
        writeFile(path.join(useConfigDir(), "skills", "nxs.demo", "steps.json"), '{"steps":\n/etc/passwd\n}');

        const result: Run = await run(["stage-steps", "nxs.demo", "intent"]);

        expectRefusal(result);
    });
});
