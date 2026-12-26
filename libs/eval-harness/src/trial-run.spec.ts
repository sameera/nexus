import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runTrial, type QueryFn, type TrialOptions, type TrialResult, type TrialTask } from "./trial-runner";
import type { BoundaryRoots } from "./boundary";
import { readJournal } from "./journal";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

const OAUTH_ENV = { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat-test" };
const API_KEY_ENV = { ANTHROPIC_API_KEY: "sk-test-key" };

function filesUnder(dir: string): string[] {
    return fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f: string) => path.basename(f));
}

const idleQuery: QueryFn = async function* () {
    yield { type: "system", subtype: "init", model: "model-from-init" };
    yield { type: "result", subtype: "success" };
};

function options(overrides: Partial<TrialOptions> = {}): TrialOptions {
    const boundary: string = makeTmpDir("boundary-");
    fs.mkdirSync(path.join(boundary, "checkout"));
    fs.writeFileSync(path.join(boundary, "checkout", "a.txt"), "a");
    fs.mkdirSync(path.join(boundary, "account"));
    return {
        task: { name: "demo", invocation: "/nxs.epic add a thing", seed: { "docs/product/context.md": "# ctx\n" } },
        checkout: CHECKOUT,
        trialsRoot: makeTmpDir("trials-"),
        env: OAUTH_ENV,
        query: idleQuery,
        timeoutMs: 120000,
        boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
        ...overrides,
    };
}

describe("a trial's folder and isolation", () => {
    it("(1281:G1) gives every trial its own folder with its own repository, home, config, transcript and journal", async () => {
        const opts: TrialOptions = options();
        const results: TrialResult[] = [];
        for (let i = 0; i < 3; i++) {
            results.push(await runTrial(opts));
        }
        const folders: string[] = results.map((r) => r.folder.dir);
        expect(new Set(folders).size).toBe(3);
        const owned: string[] = results.flatMap((r) => [r.folder.repo, r.folder.home, r.folder.config, r.folder.transcript, r.folder.journal]);
        expect(new Set(owned).size).toBe(owned.length);
        for (const r of results) {
            for (const p of [r.folder.repo, r.folder.home, r.folder.config, r.folder.transcript, r.folder.journal]) {
                expect(p.startsWith(r.folder.dir + path.sep)).toBe(true);
                expect(fs.existsSync(p)).toBe(true);
            }
        }
    });

    it("(1281:G1) property: folders made for any task name are unique, inside the root and never reused", async () => {
        const rng: () => number = makeRng(1281);
        const alphabet = "abc /\\.._-:é\n*?";
        const root: string = makeTmpDir("prop-root-");
        const { createTrialFolder } = await import("./trial-folder");
        const seen = new Set<string>();
        for (let i = 0; i < 40; i++) {
            let name = "";
            for (let n = Math.floor(rng() * 12); n > 0; n--) {
                name += alphabet[Math.floor(rng() * alphabet.length)];
            }
            const folder = createTrialFolder({ root, taskName: name });
            expect(path.dirname(folder.dir)).toBe(root);
            expect(seen.has(folder.dir)).toBe(false);
            seen.add(folder.dir);
        }
    });

    it("(1281:G2) a second trial finds no file, planning run folder or setting the first wrote", async () => {
        const writer: QueryFn = async function* ({ options: o }) {
            fs.mkdirSync(path.join(o.cwd, ".nexus/tmp/planning/run-1"), { recursive: true });
            fs.writeFileSync(path.join(o.cwd, ".nexus/tmp/planning/run-1/epic.md"), "draft");
            fs.writeFileSync(path.join(o.cwd, "left-behind.txt"), "x");
            fs.mkdirSync(path.join(o.env.HOME as string, ".config"), { recursive: true });
            fs.writeFileSync(path.join(o.env.HOME as string, ".config/setting"), "x");
            fs.writeFileSync(path.join(o.env.CLAUDE_CONFIG_DIR as string, "settings.json"), "{}");
            yield { type: "result", subtype: "success" };
        };
        const base: TrialOptions = options();
        const first: TrialResult = await runTrial({ ...base, query: writer });
        const second: TrialResult = await runTrial({ ...base, query: idleQuery });

        expect(fs.existsSync(path.join(second.folder.repo, "left-behind.txt"))).toBe(false);
        expect(fs.existsSync(path.join(second.folder.repo, ".nexus/tmp"))).toBe(false);
        expect(fs.readdirSync(second.folder.home)).toEqual([]);
        expect(fs.existsSync(path.join(second.folder.config, "settings.json"))).toBe(false);
        expect(second.folder.dir).not.toBe(first.folder.dir);
        expect(fs.existsSync(path.join(first.folder.repo, "left-behind.txt"))).toBe(true);
    });

    it("(1281:G3) keeps transcript, repository, journal and result readable after a pass and after a failure", async () => {
        const crashing: QueryFn = async function* () {
            yield { type: "assistant", text: "partial" };
            throw new Error("stage blew up");
        };
        for (const query of [idleQuery, crashing]) {
            const result: TrialResult = await runTrial({ ...options(), query });
            const lines: string[] = fs.readFileSync(result.folder.transcript, "utf8").trim().split("\n");
            expect(lines.length).toBeGreaterThan(0);
            expect(() => lines.map((l) => JSON.parse(l))).not.toThrow();
            expect(fs.existsSync(path.join(result.folder.repo, "docs/product/context.md"))).toBe(true);
            expect(() => readJournal(result.folder.journal)).not.toThrow();
            expect(JSON.parse(fs.readFileSync(result.folder.result, "utf8")).verdict).toBe(result.verdict);
        }
    });

    it("(1281:G3) the transcript keeps every message of the run, in order", async () => {
        const rng: () => number = makeRng(7);
        const count: number = 5 + Math.floor(rng() * 20);
        const messages = Array.from({ length: count }, (_, i) => ({ type: "assistant", n: i, text: "m".repeat(Math.floor(rng() * 50)) }));
        const talkative: QueryFn = async function* () {
            yield* messages;
        };
        const result: TrialResult = await runTrial({ ...options(), query: talkative });
        const kept = fs.readFileSync(result.folder.transcript, "utf8").trim().split("\n").map((l) => JSON.parse(l));
        expect(kept).toEqual(messages);
    });
});

describe("a trial's environment", () => {
    it("(1281:G6) passes the one credential and nothing from the maintainer's session", async () => {
        let seen: Record<string, string> = {};
        const spy: QueryFn = async function* ({ options: o }) {
            seen = o.env;
            yield { type: "result", subtype: "success" };
        };
        const hostile: Record<string, string> = {
            ...API_KEY_ENV,
            GITHUB_TOKEN: "ghp_x",
            GH_TOKEN: "ghp_y",
            GH_CONFIG_DIR: "/home/me/.config/gh",
            CLAUDE_CODE_OAUTH_TOKEN: "oauth",
            ANTHROPIC_AUTH_TOKEN: "auth",
            HOME: "/home/maintainer",
            PATH: "/usr/local/bin:/usr/bin",
            CLAUDE_CONFIG_DIR: "/home/maintainer/.claude",
            XDG_CONFIG_HOME: "/home/maintainer/.config",
            SOME_RANDOM_VAR: "1",
        };
        const result: TrialResult = await runTrial({ ...options(), env: hostile, query: spy });
        expect(seen.CLAUDE_CODE_OAUTH_TOKEN).toBe("oauth");
        expect(seen.HOME).toBe(result.folder.home);
        expect(seen.CLAUDE_CONFIG_DIR).toBe(result.folder.config);
        for (const leaked of ["GITHUB_TOKEN", "GH_TOKEN", "GH_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "XDG_CONFIG_HOME", "SOME_RANDOM_VAR"]) {
            expect(seen).not.toHaveProperty(leaked);
        }
        const values: string[] = Object.values(seen);
        expect(values.some((v) => v.includes("/home/maintainer"))).toBe(false);
        const entries: string[] = seen.PATH.split(path.delimiter);
        expect(fs.existsSync(path.join(entries[0], "gh"))).toBe(true);
        expect(path.relative(result.folder.dir, entries[0])).not.toMatch(/^\.\.|fake|stand-?in/);
        expect(entries[1]).toBe(path.join(result.folder.dir, "bin", "shim"));
    });

    it("(1281:G6) runs on the subscription token, or on an API key when only that is set, and passes exactly one", async () => {
        const seenEnv = async (env: Record<string, string>): Promise<Record<string, string>> => {
            let seen: Record<string, string> = {};
            const spy: QueryFn = async function* ({ options: o }) {
                seen = o.env;
                yield { type: "result", subtype: "success" };
            };
            await runTrial({ ...options(), env, query: spy });
            return seen;
        };
        const subscription: Record<string, string> = await seenEnv(OAUTH_ENV);
        expect(subscription.CLAUDE_CODE_OAUTH_TOKEN).toBe("sk-ant-oat-test");
        expect(subscription).not.toHaveProperty("ANTHROPIC_API_KEY");

        const keyOnly: Record<string, string> = await seenEnv({ ...API_KEY_ENV, CLAUDE_CODE_OAUTH_TOKEN: " " });
        expect(keyOnly.ANTHROPIC_API_KEY).toBe("sk-test-key");
        expect(keyOnly).not.toHaveProperty("CLAUDE_CODE_OAUTH_TOKEN");

        const both: Record<string, string> = await seenEnv({ ...API_KEY_ENV, ...OAUTH_ENV });
        expect(both.CLAUDE_CODE_OAUTH_TOKEN).toBe("sk-ant-oat-test");
        expect(both).not.toHaveProperty("ANTHROPIC_API_KEY");
    });

    it("(1281:G6) never copies the maintainer's login file into the trial", async () => {
        const maintainerHome: string = makeTmpDir("maintainer-home-");
        fs.mkdirSync(path.join(maintainerHome, ".claude"));
        fs.writeFileSync(path.join(maintainerHome, ".claude", ".credentials.json"), "{\"claudeAiOauth\":{}}");
        const result: TrialResult = await runTrial({ ...options(), env: { ...OAUTH_ENV, HOME: maintainerHome, CLAUDE_CONFIG_DIR: path.join(maintainerHome, ".claude") } });
        expect(filesUnder(result.folder.dir)).not.toContain(".credentials.json");
    });

    it("(1281:G6) property: no extra variable ever reaches the trial", async () => {
        const rng: () => number = makeRng(31);
        for (let i = 0; i < 3; i++) {
            const extra: Record<string, string> = {};
            for (let n = 0; n < 10; n++) {
                extra[`VAR_${Math.floor(rng() * 1e6)}`] = `v${n}`;
            }
            let seen: Record<string, string> = {};
            const spy: QueryFn = async function* ({ options: o }) {
                seen = o.env;
                yield { type: "result", subtype: "success" };
            };
            await runTrial({ ...options(), env: { ...OAUTH_ENV, ...extra }, query: spy });
            expect(Object.keys(seen).filter((k) => k.startsWith("VAR_"))).toEqual([]);
        }
    });

    it("(1281:G5) the trial runs the checkout's own nexus, and its components are pointers into the checkout", async () => {
        const result: TrialResult = await runTrial(options());
        const shim: string = path.join(result.folder.dir, "bin", "shim", "nexus");
        const run = spawnSync(shim, ["version"], {
            cwd: result.folder.repo,
            env: { HOME: result.folder.home, CLAUDE_CONFIG_DIR: result.folder.config, PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin` },
            encoding: "utf8",
        });
        expect(run.status).toBe(0);
        const read = JSON.parse(run.stdout);
        expect(fs.realpathSync(read.installLocation.path)).toBe(fs.realpathSync(result.folder.config));
        expect(read.installLocation.content).toBe("checkout-pointer");
        expect(fs.realpathSync(read.installLocation.checkout)).toBe(fs.realpathSync(path.join(CHECKOUT, "components")));

        const throughPointer: string = path.join(result.folder.config, "commands", "nxs.epic.md");
        expect(fs.realpathSync(throughPointer)).toBe(fs.realpathSync(path.join(CHECKOUT, "components/commands/nxs.epic.md")));
        expect(fs.readFileSync(throughPointer, "utf8")).toBe(fs.readFileSync(path.join(CHECKOUT, "components/commands/nxs.epic.md"), "utf8"));
    });

    it("(1281:G28) install-from-checkout writes only into the configuration directory the environment names", async () => {
        const result: TrialResult = await runTrial(options());
        expect(fs.lstatSync(path.join(result.folder.config, "commands", "nxs.epic.md")).isSymbolicLink()).toBe(true);
        expect(fs.readdirSync(result.folder.home)).toEqual([]);
    });
});

describe("starting a trial", () => {
    it("(1281:G9) refuses to start without a credential, names both accepted variables, and creates no folder", async () => {
        const opts: TrialOptions = options({ env: { ANTHROPIC_AUTH_TOKEN: "other", PATH: "/usr/bin" } });
        const refusal: Promise<TrialResult> = runTrial(opts);
        await expect(refusal).rejects.toThrow(/CLAUDE_CODE_OAUTH_TOKEN/);
        await expect(refusal).rejects.toThrow(/ANTHROPIC_API_KEY/);
        expect(fs.readdirSync(opts.trialsRoot as string)).toEqual([]);
    });

    it("(1281:G9) an empty credential counts as missing", async () => {
        await expect(runTrial(options({ env: { CLAUDE_CODE_OAUTH_TOKEN: "", ANTHROPIC_API_KEY: "" } }))).rejects.toThrow(/CLAUDE_CODE_OAUTH_TOKEN/);
    });

    it("(1281:G31) the result names the model the trial ran on", async () => {
        const named: TrialResult = await runTrial({ ...options(), model: "claude-opus-5-5" });
        expect(named.model).toBe("claude-opus-5-5");
        expect(JSON.parse(fs.readFileSync(named.folder.result, "utf8")).model).toBe("claude-opus-5-5");

        const defaulted: TrialResult = await runTrial(options());
        expect(defaulted.model).toBe("model-from-init");
    });

    it("a failed run reports a named reason and keeps going to the end records", async () => {
        // eslint-disable-next-line require-yield
        const crashing: QueryFn = async function* () {
            throw new Error("stage blew up");
        };
        const result: TrialResult = await runTrial({ ...options(), query: crashing });
        expect(result.verdict).toBe("error");
        expect(result.reasons.join("\n")).toContain("stage blew up");
    });
});

describe("the maintainer's checkout and account", () => {
    it("(1281:G4) a trial that leaves them alone passes", async () => {
        const result: TrialResult = await runTrial(options());
        expect(result.verdict).toBe("pass");
        expect(result.reasons).toEqual([]);
    });

    it("(1281:G4) a trial that changes the checkout or the account settings fails and names the change", async () => {
        const opts: TrialOptions = options();
        const boundary: BoundaryRoots = opts.boundary as BoundaryRoots;
        const meddling: QueryFn = async function* () {
            fs.writeFileSync(path.join(boundary.checkout, "a.txt"), "changed");
            fs.writeFileSync(path.join(boundary.checkout, "new.txt"), "new");
            fs.writeFileSync(path.join(boundary.account, "settings.json"), "{}");
            yield { type: "result", subtype: "success" };
        };
        const result: TrialResult = await runTrial({ ...opts, query: meddling });
        expect(result.verdict).toBe("fail");
        const text: string = result.reasons.join("\n");
        expect(text).toContain("a.txt");
        expect(text).toContain("new.txt");
        expect(text).toContain("settings.json");
    });
});

/** A directory beside a task's definition holding the given files. */
function fixtureDir(files: Record<string, string | Buffer>): string {
    const dir: string = makeTmpDir("definition-");
    for (const [rel, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.writeFileSync(path.join(dir, rel), content);
    }
    return dir;
}

/** Every file of a scratch repository outside `.git`, by relative path, with its bytes. */
function repoSnapshot(repo: string): Record<string, string> {
    const snapshot: Record<string, string> = {};
    for (const rel of fs.readdirSync(repo, { recursive: true, encoding: "utf8" }).sort()) {
        if (rel.split(path.sep)[0] !== ".git" && fs.statSync(path.join(repo, rel)).isFile()) {
            snapshot[rel] = fs.readFileSync(path.join(repo, rel)).toString("base64");
        }
    }
    return snapshot;
}

function committed(repo: string): string[] {
    const run = spawnSync("git", ["ls-tree", "-r", "--name-only", "HEAD"], { cwd: repo, encoding: "utf8" });
    return run.stdout.split("\n").filter((l) => l !== "").sort();
}

/** A stage that records what the scratch repository holds at its first step. */
function firstStepSpy(): { query: QueryFn; seen: Array<Record<string, string>> } {
    const seen: Array<Record<string, string>> = [];
    const query: QueryFn = async function* ({ options: o }) {
        seen.push(repoSnapshot(o.cwd));
        yield { type: "result", subtype: "success" };
    };
    return { query, seen };
}

function seededTask(fixtures: TrialTask["fixtures"], seed: Record<string, string> = {}): TrialTask {
    return { name: "seeded", invocation: "/nxs.epic --resume", seed, fixtures };
}

const b64 = (content: string | Buffer): string => Buffer.from(content).toString("base64");

describe("a task's seed files", () => {
    it("(1291:G1) every named seed file is in place, unchanged and committed, before the stage's first step", async () => {
        const binary: Buffer = Buffer.from([0, 255, 13, 10, 0, 137, 80]);
        const dir: string = fixtureDir({ "discovery/discovery.md": "# Found\r\n", "asset.png": binary });
        const spy = firstStepSpy();
        const result: TrialResult = await runTrial({
            ...options(),
            query: spy.query,
            task: seededTask({ dir, files: { ".nexus/discovery/d1/discovery.md": "discovery/discovery.md", "mock.png": "asset.png" } }),
        });

        expect(result.reasons).toEqual([]);
        expect(spy.seen).toEqual([{ ".nexus/discovery/d1/discovery.md": b64("# Found\r\n"), "mock.png": b64(binary) }]);
        expect(committed(result.folder.repo)).toEqual([".nexus/discovery/d1/discovery.md", "mock.png"]);
    });

    it("(1291:G1) a seed file under an ignored path is in place and stays untracked", async () => {
        const dir: string = fixtureDir({ "epic.md": "draft" });
        const spy = firstStepSpy();
        const result: TrialResult = await runTrial({
            ...options(),
            query: spy.query,
            task: seededTask({ dir, files: { ".nexus/tmp/planning/run-1/epic.md": "epic.md" } }, { ".gitignore": ".nexus/tmp/\n" }),
        });

        expect(spy.seen[0][".nexus/tmp/planning/run-1/epic.md"]).toBe(b64("draft"));
        expect(committed(result.folder.repo)).toEqual([".gitignore"]);
    });

    it("(1291:G1) property: any set of named seed files arrives byte for byte at its named place", async () => {
        const rng: () => number = makeRng(1293);
        const sources: Record<string, Buffer> = {};
        const files: Record<string, string> = {};
        const expected: Record<string, string> = {};
        for (let i = 0; i < 30; i++) {
            const content: Buffer = Buffer.from(Array.from({ length: Math.floor(rng() * 200) }, () => Math.floor(rng() * 256)));
            const folders: string = "d/".repeat(Math.floor(rng() * 4));
            const target = `t${i % 3}/${folders}file ${i}é`;
            sources[`s${i % 4}/source-${i}`] = content;
            files[target] = `s${i % 4}/source-${i}`;
            expected[target] = b64(content);
        }
        const spy = firstStepSpy();
        await runTrial({ ...options(), query: spy.query, task: seededTask({ dir: fixtureDir(sources), files }) });

        expect(spy.seen[0]).toEqual(expected);
    });

    it("(1291:G2) a task that names no seed files starts with only what it seeds inline", async () => {
        const seed: Record<string, string> = { "docs/product/context.md": "# ctx\n", "README.md": "# r\n" };
        for (const fixtures of [undefined, { dir: fixtureDir({ "unnamed.md": "not asked for" }), files: {} }]) {
            const spy = firstStepSpy();
            const result: TrialResult = await runTrial({ ...options(), query: spy.query, task: seededTask(fixtures, seed) });

            expect(spy.seen).toEqual([{ "README.md": b64("# r\n"), "docs/product/context.md": b64("# ctx\n") }]);
            expect(committed(result.folder.repo)).toEqual(["README.md", "docs/product/context.md"]);
        }
    });

    it("(1291:G2) property: for any inline seed, the repository holds exactly that seed", async () => {
        const rng: () => number = makeRng(12);
        for (let i = 0; i < 3; i++) {
            const seed: Record<string, string> = {};
            for (let n = Math.floor(rng() * 5); n >= 0; n--) {
                seed[`p${Math.floor(rng() * 3)}/f${n}.md`] = `body ${rng()}`;
            }
            const spy = firstStepSpy();
            await runTrial({ ...options(), query: spy.query, task: seededTask(undefined, seed) });

            expect(spy.seen[0]).toEqual(Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, b64(v)])));
        }
    });

    it("(1291:G3, 1291:G24) a later trial finds none of an earlier trial's seed files, and the earlier folder is kept", async () => {
        const dir: string = fixtureDir({ "epic.md": "draft" });
        const base: TrialOptions = options();
        const first: TrialResult = await runTrial({ ...base, task: seededTask({ dir, files: { "drafts/epic.md": "epic.md" } }) });
        const spy = firstStepSpy();
        const second: TrialResult = await runTrial({ ...base, query: spy.query, task: seededTask(undefined) });

        expect(spy.seen).toEqual([{}]);
        expect(second.folder.dir).not.toBe(first.folder.dir);
        expect(fs.readFileSync(path.join(first.folder.repo, "drafts/epic.md"), "utf8")).toBe("draft");
        expect(fs.readFileSync(path.join(dir, "epic.md"), "utf8")).toBe("draft");
    });

    it("(1291:G3) property: no seed file is placed outside the trial's own scratch repository", async () => {
        const outside: string = path.join(makeTmpDir("outside-"), "escaped.txt");
        const dir: string = fixtureDir({ "a.md": "a" });
        for (const target of [outside, "../escaped.txt", "a/../../escaped.txt", "..", ""]) {
            const spy = firstStepSpy();
            const result: TrialResult = await runTrial({ ...options(), query: spy.query, task: seededTask({ dir, files: { [target]: "a.md" } }) });

            expect(result.verdict).toBe("fail");
            expect(spy.seen).toEqual([]);
            expect(fs.existsSync(path.join(result.folder.dir, "escaped.txt"))).toBe(false);
        }
        expect(fs.existsSync(outside)).toBe(false);
    });

    it("(1291:G4) a seed file the definition does not hold fails the trial before the stage runs, naming it", async () => {
        const dir: string = fixtureDir({ "present.md": "here", "folder/inner.md": "x" });
        const spy = firstStepSpy();
        const result: TrialResult = await runTrial({
            ...options(),
            query: spy.query,
            task: seededTask({ dir, files: { "a.md": "present.md", "b.md": "absent.md", "c.md": "folder" } }),
        });

        expect(result.verdict).toBe("fail");
        expect(spy.seen).toEqual([]);
        expect(result.reasons.join("\n")).toContain("absent.md");
        expect(result.reasons.join("\n")).toContain("folder");
        expect(result.reasons.join("\n")).not.toContain("present.md");
        expect(JSON.parse(fs.readFileSync(result.folder.result, "utf8"))).toMatchObject({ verdict: "fail", reasons: result.reasons });
    });

    it("(1291:G4) property: any source outside the definition is refused by name", async () => {
        const rng: () => number = makeRng(4);
        const beside: string = fixtureDir({ "def/held.md": "held", "secret.md": "not the definition's" });
        const dir: string = path.join(beside, "def");
        const sources: string[] = ["../secret.md", path.join(beside, "secret.md"), `gone-${Math.floor(rng() * 1e6)}.md`, `held.md/${Math.floor(rng() * 1e6)}`];
        for (const source of sources) {
            const spy = firstStepSpy();
            const result: TrialResult = await runTrial({ ...options(), query: spy.query, task: seededTask({ dir, files: { "in.md": source } }) });

            expect(result.verdict).toBe("fail");
            expect(spy.seen).toEqual([]);
            expect(result.reasons.join("\n")).toContain(source);
        }
    });
});
