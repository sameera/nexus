/**
 * `nexus review-origin` — says which findings of a review sit on lines that came from another open
 * pull request this one contains, so `/nxs.code-review` can send them to that pull request. It
 * reads GitHub and posts nothing. Where the evidence is missing a finding counts as this pull
 * request's own, which is the stricter result. The fake GitHub holds raw answers, so a wrong field
 * or query in the command gives a wrong answer here too.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type RunResult, type Runner } from "@nexus/workspace/run";
import { DISPATCH_NAMES } from "./nexus-cli.js";
import { runReviewOrigin } from "./review-origin.js";

const REPO = "acme/widgets";
const PR = 30;

interface FakeFile {
    filename: string;
    patch?: string | null;
}

/** A repository as a commit graph. A pull request's head is one commit. */
interface FakeRepo {
    parents: Record<string, string[]>;
    branches: Record<string, string>;
    pulls: Array<{ number: number; head: string; base: string; state?: "open" | "closed" }>;
    /** The files of pull request 30. */
    files: FakeFile[];
    /** `<from>...<to>` → the files between two commits; null: GitHub sends no file list. */
    compareFiles: Record<string, FakeFile[] | null>;
    /** Any read whose path contains this text fails. */
    failing?: string;
}

/** What GitHub documents: commits of a pull request, files of a comparison, and items on one page. */
const COMMIT_CAP = 250;
const FILE_CAP = 300;
const DEFAULT_PAGE = 30;

const ok = (stdout: string): RunResult => ({ status: 0, stdout, stderr: "" });
const fail = (stderr: string): RunResult => ({ status: 1, stdout: "", stderr });

function reachable(repo: FakeRepo, tip: string): Set<string> {
    const seen = new Set<string>();
    const todo: string[] = [tip];
    for (let c = todo.pop(); c !== undefined; c = todo.pop()) {
        if (seen.has(c)) continue;
        seen.add(c);
        todo.push(...(repo.parents[c] ?? []));
    }
    return seen;
}

const only = (a: Set<string>, b: Set<string>): string[] => [...a].filter((c) => !b.has(c));

/** GitHub's answer to one read, in its own field names, or undefined when it has none. */
function answer(repo: FakeRepo, url: URL): unknown {
    const pull = (p: FakeRepo["pulls"][number]): object => {
        const commits: number = only(reachable(repo, p.head), reachable(repo, repo.branches[p.base])).length;
        return { number: p.number, state: p.state ?? "open", commits, head: { sha: p.head, ref: `topic-${p.number}` }, base: { sha: repo.branches[p.base], ref: p.base } };
    };
    const own = repo.pulls.find((p) => p.number === PR);
    const target: string = url.pathname.slice(`/repos/${REPO}/`.length);
    if (target === "pulls") {
        const state: string = url.searchParams.get("state") ?? "open";
        return repo.pulls.filter((p) => state === "all" || (p.state ?? "open") === state).map(pull);
    }
    if (own === undefined) return undefined;
    if (target === `pulls/${PR}`) return pull(own);
    if (target === `pulls/${PR}/files`) return repo.files;
    if (target === `pulls/${PR}/commits`) {
        return only(reachable(repo, own.head), reachable(repo, repo.branches[own.base]))
            .reverse()
            .slice(0, COMMIT_CAP)
            .map((sha) => ({ sha }));
    }
    const range: string[] = target.startsWith("compare/") ? target.slice("compare/".length).split("...").map(decodeURIComponent) : [];
    if (range.length !== 2 || range.some((r) => !(r in repo.parents) && !(r in repo.branches))) return undefined;
    const [from, to] = range.map((r) => reachable(repo, repo.branches[r] ?? r));
    const ahead: number = only(to, from).length;
    const behind: number = only(from, to).length;
    return {
        status: ahead === 0 ? (behind === 0 ? "identical" : "behind") : behind === 0 ? "ahead" : "diverged",
        ahead_by: ahead,
        behind_by: behind,
        files: (repo.compareFiles[range.join("...")] ?? (range.join("...") in repo.compareFiles ? undefined : []))?.slice(0, FILE_CAP),
    };
}

/**
 * A runner that answers `gh api` reads from the repository. It applies the query, the page size and
 * `--paginate` as GitHub and gh do, and refuses a filter other than `.[]`, which it can run.
 */
function fakeGitHub(repo: FakeRepo, calls: string[][] = []): Runner {
    return (cmd: string, args: string[]): RunResult => {
        calls.push(args);
        const [api, ...rest] = args;
        const paged: boolean = rest.includes("--paginate");
        const filter: string | undefined = rest.includes("--jq") ? rest[rest.indexOf("--jq") + 1] : undefined;
        const operands: string[] = rest.filter((a) => !["--paginate", "--jq", filter].includes(a));
        if (cmd !== "gh" || api !== "api" || operands.length !== 1 || (filter !== undefined && filter !== ".[]")) return fail(`unexpected ${cmd} ${args.join(" ")}`);
        const url = new URL(operands[0], "https://api.github.com/");
        if (repo.failing !== undefined && url.pathname.includes(repo.failing)) return fail("HTTP 502: Bad Gateway");
        const value: unknown = answer(repo, url);
        if (value === undefined) return fail("HTTP 404: Not Found");
        if (!Array.isArray(value)) return ok(JSON.stringify(value));
        const items: unknown[] = paged ? value : value.slice(0, Number(url.searchParams.get("per_page") ?? DEFAULT_PAGE));
        return ok(filter === undefined ? JSON.stringify(items) : items.map((v) => JSON.stringify(v)).join("\n"));
    };
}

/** A patch whose head side is lines `from`–`to`, all added. */
const added = (from: number, to: number): string => [`@@ -${from},0 +${from},${to - from + 1} @@`, ...Array.from({ length: to - from + 1 }, (_v, i) => `+line ${from + i}`)].join("\n");

/** #30 is c1…c6 on main; #10 is c1–c2 and #20 is c1–c4. `src/app.ts` lines 1–10 came from #20, and 11–20 from #30. */
function stack(): FakeRepo {
    return {
        parents: { m1: [], c1: ["m1"], c2: ["c1"], c3: ["c2"], c4: ["c3"], c5: ["c4"], c6: ["c5"] },
        branches: { main: "m1" },
        pulls: [
            { number: 30, head: "c6", base: "main" },
            { number: 10, head: "c2", base: "main" },
            { number: 20, head: "c4", base: "main" },
        ],
        files: [
            { filename: "src/app.ts", patch: added(1, 20) },
            { filename: "src/parent-only.ts", patch: added(1, 5) },
        ],
        compareFiles: { "c4...c6": [{ filename: "src/app.ts", patch: added(11, 20) }] },
    };
}

/** The same stack with 300 commits below c1, which is more than GitHub lists. */
function longStack(): FakeRepo {
    const repo = stack();
    const tail: string[] = Array.from({ length: 300 }, (_v, i) => `t${i}`);
    tail.forEach((c, i) => (repo.parents[c] = [i === 0 ? "m1" : tail[i - 1]]));
    repo.parents.c1 = ["t299"];
    return repo;
}

interface Origin {
    command: string;
    pr: number;
    head: string;
    parent: { pr: number; head: string } | null;
    contained: number[];
    findings: Array<{ finding: number; inherited: boolean }>;
}

let dir: string;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "review-origin-"));
});
afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
});

const FINDINGS = [{ path: "src/app.ts", line: 15 }];

function origin(repo: FakeRepo, findings: unknown = { findings: FINDINGS }, args?: string[], run: Runner = fakeGitHub(repo)): { code: number; out: string[]; err: string } {
    fs.writeFileSync(path.join(dir, "findings.json"), typeof findings === "string" ? findings : JSON.stringify(findings));
    const out: string[] = [];
    const err: string[] = [];
    const argv: string[] = args ?? ["--pr", String(PR), "--repo", REPO, "--findings", "findings.json"];
    const code: number = runReviewOrigin(argv, { cwd: dir, stdout: (l) => out.push(l), stderr: (l) => err.push(l) }, run);
    return { code, out, err: err.join("\n") };
}

function found(repo: FakeRepo, findings: Array<{ path: string; line: number }> = FINDINGS): Origin {
    const r = origin(repo, { findings });
    expect(r.code, r.err).toBe(0);
    return JSON.parse(r.out.join("\n")) as Origin;
}

const inherited = (o: Origin): boolean[] => o.findings.map((f) => f.inherited);

describe("nexus review-origin finds the open pull requests this one contains", () => {
    it("lists every contained pull request and takes the nearest as the parent, when all have the same base", () => {
        const o = found(stack());
        expect(o).toMatchObject({ command: "review-origin", pr: 30, head: "c6", parent: { pr: 20, head: "c4" }, contained: [10, 20] });
    });

    it("finds one contained pull request", () => {
        const repo = stack();
        repo.pulls = repo.pulls.filter((p) => p.number !== 20);
        expect(found(repo)).toMatchObject({ parent: { pr: 10, head: "c2" }, contained: [10] });
    });

    it("reports no parent, and every finding as own, when no open pull request is contained", () => {
        const repo = stack();
        repo.parents.x1 = ["m1"];
        repo.pulls = [repo.pulls[0], { number: 40, head: "x1", base: "main" }];
        const o = found(repo, [{ path: "src/app.ts", line: 3 }]);
        expect(o).toMatchObject({ parent: null, contained: [] });
        expect(inherited(o)).toEqual([false]);
    });

    it("does not contain a pull request that has the same head", () => {
        const repo = stack();
        repo.pulls = [repo.pulls[0], { number: 40, head: "c6", base: "main" }];
        expect(found(repo)).toMatchObject({ parent: null, contained: [] });
    });

    it("does not contain a pull request that has a different base branch", () => {
        const repo = stack();
        repo.branches["release/2"] = "m1";
        repo.pulls = [repo.pulls[0], { number: 40, head: "c4", base: "release/2" }];
        expect(found(repo)).toMatchObject({ parent: null, contained: [] });
    });

    it("does not contain a pull request whose newest commits this one does not have", () => {
        const repo = stack();
        repo.parents.c4b = ["c4"];
        repo.pulls = [repo.pulls[0], { number: 20, head: "c4b", base: "main" }];
        expect(found(repo)).toMatchObject({ parent: null, contained: [] });
    });

    it("takes the lower number when two contained pull requests are equally near", () => {
        const repo = stack();
        repo.pulls = [repo.pulls[0], { number: 22, head: "c4", base: "main" }, { number: 21, head: "c4", base: "main" }];
        expect(found(repo)).toMatchObject({ parent: { pr: 21 }, contained: [21, 22] });
    });

    it("does not contain a closed pull request", () => {
        const repo = stack();
        repo.pulls = [repo.pulls[0], repo.pulls[1], { number: 20, head: "c4", base: "main", state: "closed" }];
        expect(found(repo)).toMatchObject({ parent: { pr: 10 }, contained: [10] });
    });

    it("finds a contained pull request past the first page of open ones", () => {
        const repo = stack();
        const others = Array.from({ length: 120 }, (_v, i) => ({ number: 100 + i, head: `x${i}`, base: "main" }));
        for (const o of others) repo.parents[o.head] = ["m1"];
        repo.pulls = [...others, ...repo.pulls];
        expect(found(repo)).toMatchObject({ parent: { pr: 20 }, contained: [10, 20] });
    });

    it("reads the pull request's changed files past the first page", () => {
        const repo = stack();
        repo.files = [...Array.from({ length: 120 }, (_v, i) => ({ filename: `filler/${i}.ts`, patch: added(1, 1) })), ...repo.files];
        expect(inherited(found(repo, [{ path: "src/parent-only.ts", line: 2 }]))).toEqual([true]);
    });

    it("finds the parent of a pull request with more commits than GitHub lists, and no other open pull request", () => {
        const repo = longStack();
        repo.parents.s1 = ["c5"]; // a sibling that shares c5, then has a commit of its own
        repo.pulls.push({ number: 40, head: "s1", base: "main" });
        expect(found(repo)).toMatchObject({ parent: { pr: 20, head: "c4" }, contained: [10, 20] });
    });

    it("does not contain a pull request whose head is already in the base branch, however many commits GitHub lists", () => {
        const short = stack();
        const long = longStack();
        for (const c of Object.keys(long.parents).filter((c) => c.startsWith("t"))) long.parents[`u${c}`] = long.parents[c].map((p) => (p === "m1" ? "c4" : `u${p}`));
        long.parents.c5 = ["ut299"]; // the long history sits above #20's head, so the base can hold c2
        long.compareFiles = {};
        for (const repo of [short, long]) {
            repo.branches = { "release/#2": "c2" };
            repo.pulls = repo.pulls.map((p) => ({ ...p, base: "release/#2" }));
            expect(found(repo)).toMatchObject({ parent: { pr: 20 }, contained: [20] });
        }
    });
});

describe("nexus review-origin says which findings came from the parent", () => {
    it("marks a line the parent brought as inherited, also in a file this pull request changes, and keeps review order", () => {
        const o = found(stack(), [
            { path: "src/app.ts", line: 15 },
            { path: "src/app.ts", line: 3 },
            { path: "src/parent-only.ts", line: 2 },
        ]);
        expect(o.findings).toEqual([
            { finding: 1, inherited: false },
            { finding: 2, inherited: true },
            { finding: 3, inherited: true },
        ]);
    });

    it("counts an unchanged line beside a parent's edit as own, because the parent did not add it", () => {
        const repo = stack();
        repo.files = [{ filename: "src/parent-only.ts", patch: "@@ -1,2 +1,3 @@\n old one\n-old two\n+new two\n old three" }];
        const o = found(repo, [1, 2, 3].map((line) => ({ path: "src/parent-only.ts", line })));
        expect(inherited(o)).toEqual([false, true, false]);
    });

    it("counts a parent's line beside this pull request's own edit as own", () => {
        const repo = stack();
        repo.compareFiles = { "c4...c6": [{ filename: "src/app.ts", patch: "@@ -10,1 +10,2 @@\n line 10\n+line 11" }] };
        const o = found(repo, [9, 10, 11].map((line) => ({ path: "src/app.ts", line })));
        expect(inherited(o)).toEqual([true, false, false]);
    });

    it("counts a finding outside the pull request's changed lines as own, because no contained pull request brought it", () => {
        const o = found(stack(), [
            { path: "src/app.ts", line: 300 },
            { path: "src/untouched.ts", line: 1 },
        ]);
        expect(inherited(o)).toEqual([false, false]);
    });

    it("counts a finding as own when GitHub left out the file's diff, for the pull request or for the comparison", () => {
        const repo = stack();
        repo.files = [{ filename: "src/app.ts" }, { filename: "src/parent-only.ts", patch: added(1, 5) }];
        repo.compareFiles = { "c4...c6": [{ filename: "src/parent-only.ts", patch: null }] };
        const o = found(repo, [
            { path: "src/app.ts", line: 3 },
            { path: "src/parent-only.ts", line: 2 },
        ]);
        expect(inherited(o)).toEqual([false, false]);
    });

    it("counts a finding on a file missing from a comparison that reached GitHub's 300-file limit as own", () => {
        const repo = stack();
        const others: FakeFile[] = Array.from({ length: 299 }, (_v, i) => ({ filename: `gen/${i}.ts`, patch: added(1, 1) }));
        repo.compareFiles["c4...c6"]?.push(...others);
        const o = found(repo, [
            { path: "src/app.ts", line: 3 },
            { path: "src/parent-only.ts", line: 2 },
        ]);
        expect(inherited(o)).toEqual([true, false]);
    });
});

describe("nexus review-origin prints no result when it cannot answer", () => {
    it("exits 1 when a comparison comes back without its file list", () => {
        const repo = stack();
        repo.compareFiles["c4...c6"] = null;
        const r = origin(repo);
        expect(r.code).toBe(1);
        expect(r.out).toEqual([]);
        expect(r.err).toMatch(/read-failed.*file list/);
    });

    it("exits 1 when the head is not the one the caller read, and answers when it is", () => {
        const args: string[] = ["--pr", "30", "--repo", REPO, "--findings", "findings.json", "--head"];
        const moved = origin(stack(), undefined, [...args, "c5"]);
        expect(moved.code).toBe(1);
        expect(moved.out).toEqual([]);
        expect(moved.err).toMatch(/head-moved/);
        expect(origin(stack(), undefined, [...args, "c6"]).code).toBe(0);
    });

    it.each([
        ["the pull request", `pulls/${PR}`],
        ["the open pull requests", `${REPO}/pulls`],
        ["the pull request's commits", "/commits"],
        ["the pull request's changed files", "/files"],
        ["the comparison with a contained head", "compare/c4...c6"],
        ["the comparison with the base branch", "compare/main...c2"],
    ])("exits 1 when it cannot read %s", (_what, failing) => {
        const r = origin({ ...stack(), failing });
        expect(r.code).toBe(1);
        expect(r.out).toEqual([]);
        expect(r.err).toMatch(/read-failed.*HTTP 502/);
    });

    it.each([
        ["a file that is not JSON", "not json"],
        ["no findings list", {}],
        ["an empty findings list", { findings: [] }],
        ["a finding with no line", { findings: [{ path: "src/app.ts" }] }],
        ["a finding that is null", { findings: [null] }],
    ])("exits 1 on %s, reading nothing from GitHub", (_what, findings) => {
        const calls: string[][] = [];
        const r = origin(stack(), findings, undefined, fakeGitHub(stack(), calls));
        expect(r.code).toBe(1);
        expect(r.out).toEqual([]);
        expect(r.err).toMatch(/findings-malformed/);
        expect(calls).toEqual([]);
    });

    it.each([
        ["no arguments", []],
        ["no findings path", ["--pr", "30", "--repo", REPO]],
        ["a pull request that is not a number", ["--pr", "x", "--repo", REPO, "--findings", "findings.json"]],
        ["a head with no value", ["--pr", "30", "--repo", REPO, "--findings", "findings.json", "--head"]],
        ["an argument it does not know", ["--pr", "30", "--repo", REPO, "--findings", "findings.json", "--post"]],
    ])("exits 2 on %s", (_what, args) => {
        const r = origin(stack(), undefined, args);
        expect(r.code).toBe(2);
        expect(r.out).toEqual([]);
        expect(r.err).toMatch(/usage/);
    });
});

describe("nexus review-origin on the command line", () => {
    it("is a name the executable answers to", () => {
        expect(DISPATCH_NAMES).toContain("review-origin");
    });

    it("aims every GitHub read at the repository's host", () => {
        const calls: string[][] = [];
        const github: Runner = fakeGitHub(stack());
        const onHost: Runner = (cmd, args, opts) => {
            calls.push(args);
            return args[1] === "--hostname" && args[2] === "git.example.com" ? github(cmd, ["api", ...args.slice(3)], opts) : fail("wrong host");
        };
        const r = origin(stack(), undefined, ["--pr", "30", "--repo", `git.example.com/${REPO}`, "--findings", "findings.json"], onHost);
        expect(r.code, r.err).toBe(0);
        expect(calls.length).toBeGreaterThan(0);
    });
});
