import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKOUT } from "./test-support";

function listedFiles(args: string[]): string[] {
    const run = spawnSync("pnpm", ["exec", "vitest", "list", "--filesOnly", ...args], { cwd: CHECKOUT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    expect(run.status).toBe(0);
    return run.stdout.split("\n").map((l) => l.trim()).filter((l) => l.endsWith(".ts"));
}

describe("test separation", () => {
    it("(1281:G8) the ordinary run collects zero trial files, even with a credential in the environment", () => {
        const evalFiles: string[] = fs.readdirSync(path.join(CHECKOUT, "libs/eval-harness/src")).filter((f) => f.endsWith(".eval.ts"));
        expect(evalFiles.length).toBeGreaterThan(0);
        const collected: string[] = listedFiles([]);
        expect(collected.length).toBeGreaterThan(0);
        expect(collected.filter((f) => f.includes(".eval."))).toEqual([]);
    });

    it("(1281:G8) the eval target collects the trial files and nothing else", () => {
        const collected: string[] = listedFiles(["--config", "libs/eval-harness/vitest.eval.config.mts"]);
        expect(collected.length).toBeGreaterThan(0);
        expect(collected.every((f) => f.endsWith(".eval.ts"))).toBe(true);
    });

    it("(1281:G29) the root run reads each library's standard configuration only", () => {
        const configs: string[] = fs
            .readdirSync(path.join(CHECKOUT, "libs"))
            .flatMap((lib) => fs.readdirSync(path.join(CHECKOUT, "libs", lib)).map((f) => `${lib}/${f}`))
            .filter((f) => /vitest.*config/.test(f) && f.split("/")[1] === "vitest.config.mts");
        expect(configs.length).toBeGreaterThan(0);
        const eval_ = "eval-harness/vitest.eval.config.mts";
        expect(fs.existsSync(path.join(CHECKOUT, "libs", eval_))).toBe(true);
        expect(configs).not.toContain(eval_);
    });
});

describe("existing behaviour the harness relies on", () => {
    it("(1281:G27) components name nexus by its bare name, never by a path", () => {
        const files: string[] = [];
        const walk = (dir: string): void => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const p: string = path.join(dir, e.name);
                if (e.isDirectory()) walk(p);
                else if (e.name.endsWith(".md")) files.push(p);
            }
        };
        walk(path.join(CHECKOUT, "components"));
        expect(files.length).toBeGreaterThan(0);
        const offenders: string[] = files.filter((f) => /[\w.~}-]\/nexus\s+[a-z]|nexus\.mjs/.test(fs.readFileSync(f, "utf8")));
        expect(offenders).toEqual([]);
    });
});
