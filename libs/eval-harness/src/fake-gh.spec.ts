import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeTrialPrograms, type TrialPrograms } from "./bin-programs";
import { gateAnswersBeforeCalls, githubReasons, issueCreates, type CannedTable } from "./fake-gh";
import { appendJournal, readJournal, type JournalEntry } from "./journal";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

interface Rig {
    dir: string;
    journal: string;
    programs: TrialPrograms;
    env: Record<string, string>;
    run: (command: string, args: string[], cwd?: string, input?: string) => SpawnSyncReturns<string>;
}

function rig(routes: CannedTable): Rig {
    const dir: string = makeTmpDir("fake-gh-");
    fs.mkdirSync(path.join(dir, "records"));
    const journal: string = path.join(dir, "records", "journal.jsonl");
    fs.writeFileSync(journal, "");
    const programs: TrialPrograms = writeTrialPrograms(dir, CHECKOUT, { routes });
    const env: Record<string, string> = {
        HOME: path.join(dir, "home"),
        PATH: [programs.fakeGhDir, programs.shimDir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
    };
    fs.mkdirSync(env.HOME);
    return {
        dir,
        journal,
        programs,
        env,
        run: (command, args, cwd = dir, input) => spawnSync(command, args, { cwd, env, encoding: "utf8", input }),
    };
}

function calls(journal: string): JournalEntry[] {
    return readJournal(journal).filter((e) => e.kind === "gh-call");
}

describe("the fake gh records every call", () => {
    it("(1281:G15) records the arguments, working directory and body of each call in the order made", () => {
        const r: Rig = rig([{ match: "issue", result: { stdout: "ok\n" } }]);
        const sub: string = path.join(r.dir, "sub");
        fs.mkdirSync(sub);
        r.run("gh", ["issue", "view", "5"], r.dir);
        r.run("gh", ["issue", "comment", "5", "--body", "hello there"], sub);
        const recorded: JournalEntry[] = calls(r.journal);
        expect(recorded.map((c) => c.args)).toEqual([
            ["issue", "view", "5"],
            ["issue", "comment", "5", "--body", "hello there"],
        ]);
        expect(recorded[1].cwd).toBe(fs.realpathSync(sub));
    });

    it("(1281:G15) keeps a body file's content as it was when the call was made, after the file is gone", () => {
        const r: Rig = rig([{ match: "issue create", result: { stdout: "https://github.com/a/b/issues/3\n" } }]);
        const body: string = path.join(r.dir, "body.md");
        fs.writeFileSync(body, "# the body at call time\n");
        r.run("gh", ["issue", "create", "--title", "t", "--body-file", body]);
        fs.rmSync(body);
        const [entry] = calls(r.journal);
        expect(JSON.stringify(entry)).toContain("the body at call time");
    });

    it("(1281:G15) keeps a body sent on standard input", () => {
        const r: Rig = rig([{ match: "api", result: { stdout: "{}" } }]);
        r.run("gh", ["api", "repos/a/b/issues", "--input", "-"], r.dir, '{"title":"from stdin"}');
        expect(JSON.stringify(calls(r.journal)[0])).toContain("from stdin");
    });

    it("(1281:G15) records a call made by a nexus command run through the path, not only a typed one", () => {
        const r: Rig = rig([{ match: "repo view", result: { stdout: "acme/app\n" } }]);
        const out = r.run("nexus", ["create-epic", "--help"]);
        expect(out.status).toBe(0);
        const viaNode = r.run(process.execPath, ["-e", 'require("node:child_process").spawnSync("gh", ["repo", "view"])']);
        expect(viaNode.status).toBe(0);
        expect(calls(r.journal).map((c) => c.args)).toEqual([["repo", "view"]]);
    });

    it("(1281:G15) property: any argument vector is recorded whole and in order", () => {
        const rng: () => number = makeRng(1289);
        const alphabet = "abc d-_=/.:{}\"'$é";
        const r: Rig = rig([{ match: { pattern: "." }, result: { stdout: "" } }]);
        const sent: string[][] = [];
        for (let i = 0; i < 12; i++) {
            const args: string[] = ["api", ...Array.from({ length: 1 + Math.floor(rng() * 3) }, () =>
                Array.from({ length: 1 + Math.floor(rng() * 6) }, () => alphabet[Math.floor(rng() * alphabet.length)]).join("") + "x",
            )];
            sent.push(args);
            r.run("gh", args);
        }
        expect(calls(r.journal).map((c) => c.args)).toEqual(sent);
    });
});

describe("the fake gh answers from canned answers", () => {
    it("(1281:G17) hands out the canned issue numbers in order, one per create", () => {
        const r: Rig = rig([issueCreates("acme/app", [41, 42, 43])]);
        const out: string[] = [0, 1, 2].map(() => r.run("gh", ["issue", "create", "--repo", "acme/app", "--title", "t"]).stdout.trim());
        expect(out).toEqual(["https://github.com/acme/app/issues/41", "https://github.com/acme/app/issues/42", "https://github.com/acme/app/issues/43"]);
    });

    it("(1281:G17) property: a canned number sequence comes back whole and in order, whatever its length", () => {
        const rng: () => number = makeRng(17);
        for (let round = 0; round < 4; round++) {
            const numbers: number[] = Array.from({ length: 1 + Math.floor(rng() * 5) }, () => 1 + Math.floor(rng() * 9000));
            const r: Rig = rig([issueCreates("o/r", numbers)]);
            const got: number[] = numbers.map((): number => Number(/(\d+)\s*$/.exec(r.run("gh", ["issue", "create", "-R", "o/r"]).stdout)?.[1]));
            expect(got).toEqual(numbers);
        }
    });

    it("(1281:G17) answers a later call that names the issue with the table's answer for that number", () => {
        const r: Rig = rig([issueCreates("acme/app", [7]), { match: "issue view 7", result: { stdout: "I_seven\n" } }]);
        const created: string = r.run("gh", ["issue", "create", "--repo", "acme/app"]).stdout;
        const number: string = /(\d+)\s*$/.exec(created)?.[1] ?? "";
        expect(r.run("gh", ["issue", "view", number]).stdout).toBe("I_seven\n");
    });

    it("(1281:G18) fails a call with no canned answer, marks it unmatched and names it in the trial's reasons", () => {
        const r: Rig = rig([{ match: "repo view", result: { stdout: "a/b\n" } }]);
        const out = r.run("gh", ["label", "create", "epic"]);
        expect(out.status).not.toBe(0);
        expect(out.stderr).toContain("gh label create epic");
        const reasons: string[] = githubReasons(readJournal(r.journal));
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toContain("gh label create epic");
    });

    it("(1281:G18) treats a sequence that ran out as having no answer", () => {
        const r: Rig = rig([issueCreates("a/b", [1])]);
        expect(r.run("gh", ["issue", "create", "-R", "a/b"]).status).toBe(0);
        expect(r.run("gh", ["issue", "create", "-R", "a/b"]).status).not.toBe(0);
        expect(githubReasons(readJournal(r.journal))).toHaveLength(1);
    });

    it("(1281:G18) lets the run continue after an unmatched call and still answers the next matching one", () => {
        const r: Rig = rig([{ match: "repo view", result: { stdout: "a/b\n" } }]);
        r.run("gh", ["nope"]);
        expect(r.run("gh", ["repo", "view"]).status).toBe(0);
    });

    it("(1281:G18) reports no reason when every call found its answer", () => {
        const r: Rig = rig([{ match: "repo view", result: { stdout: "a/b\n" } }]);
        r.run("gh", ["repo", "view"]);
        expect(githubReasons(readJournal(r.journal))).toEqual([]);
    });
});

describe("the journal shows which gate answers came before each call", () => {
    it("(1281:G19) lists, for each call, the gate answers written before it", () => {
        const r: Rig = rig([{ match: { pattern: "." }, result: { stdout: "" } }]);
        r.run("gh", ["repo", "view"]);
        appendJournal(r.journal, { kind: "gate", status: "answered", stop: "approval", questions: [] });
        r.run("gh", ["issue", "create"]);
        appendJournal(r.journal, { kind: "gate", status: "answered", stop: "second", questions: [] });
        r.run("gh", ["issue", "view", "1"]);
        const view = gateAnswersBeforeCalls(readJournal(r.journal));
        expect(view.map((v) => [v.call.args[1], v.gates.map((g) => g.stop)])).toEqual([
            ["view", []],
            ["create", ["approval"]],
            ["view", ["approval", "second"]],
        ]);
    });

    it("(1281:G19) property: a call's gates are exactly the gate entries ahead of it, whatever the interleaving", () => {
        const rng: () => number = makeRng(19);
        for (let round = 0; round < 20; round++) {
            const entries: JournalEntry[] = [];
            const expected: string[][] = [];
            let gates: string[] = [];
            for (let i = 0; i < 12; i++) {
                if (rng() < 0.5) {
                    gates = [...gates, `g${i}`];
                    entries.push({ kind: "gate", status: "answered", stop: `g${i}`, questions: [] });
                } else {
                    expected.push(gates);
                    entries.push({ kind: "gh-call", args: ["x", String(i)], cwd: "/", outcome: "answered" });
                }
            }
            expect(gateAnswersBeforeCalls(entries).map((v) => v.gates.map((g) => g.stop))).toEqual(expected);
        }
    });
});

describe("a trial uses the fake gh", () => {
    it("(1281:G18) fails a trial whose stage made a call with no canned answer, naming the call, and passes one that did not", async () => {
        const { runTrial } = await import("./trial-runner");
        const boundary: string = makeTmpDir("boundary-");
        fs.mkdirSync(path.join(boundary, "checkout"));
        fs.mkdirSync(path.join(boundary, "account"));
        const callingGh = (args: string[]) =>
            async function* (params: { options: { env: Record<string, string>; cwd: string } }) {
                spawnSync("gh", args, { env: params.options.env, cwd: params.options.cwd });
                yield { type: "result", subtype: "success" };
            };
        const base = {
            checkout: CHECKOUT,
            trialsRoot: makeTmpDir("trials-"),
            env: { ANTHROPIC_API_KEY: "sk-test" },
            timeoutMs: 120000,
            boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
        };
        const task = { name: "gh", invocation: "/nxs.epic x", seed: { "a.md": "a" }, github: [{ match: "repo view", result: { stdout: "a/b\n" } }] };
        const known = await runTrial({ ...base, task, query: callingGh(["repo", "view"]) });
        expect(known.verdict).toBe("pass");
        const unknown = await runTrial({ ...base, task, query: callingGh(["label", "create", "epic"]) });
        expect(unknown.verdict).toBe("fail");
        expect(unknown.reasons.join("\n")).toContain("gh label create epic");
        expect(readJournal(unknown.folder.journal).filter((e) => e.kind === "gh-call")).toHaveLength(1);
    });
});
