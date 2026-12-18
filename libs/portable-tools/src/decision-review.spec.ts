/**
 * `nexus decision-review prepare` — the deterministic start of `/nxs.decision-review`.
 *
 * Given the epic's issue number or its decision record's, it resolves the epic and the record,
 * refuses what the review cannot run on (no number, no record, a withdrawn record), says whose
 * record it is and what the outcome will be, and writes the sources the model must read to files:
 * the record's body and comments, the epic's and its stories' comments, the parent initiative and
 * its other children, and every issue the record cites. It judges nothing and summarises nothing:
 * each file holds the issue's own text.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type RunResult, type Runner } from "@nexus/workspace/run";
import { DISPATCH_NAMES } from "./nexus-cli.js";
import { runDecisionReview } from "./decision-review.js";

interface FakeComment {
    login: string;
    body: string;
    createdAt?: string;
}

interface FakeIssue {
    number: number;
    title: string;
    body: string;
    repo?: string;
    state?: "open" | "closed";
    stateReason?: string | null;
    labels?: string[];
    author?: string;
    comments?: FakeComment[];
    parent?: number;
    children?: number[];
    /** Present for a pull request: when it merged, or null while it is open. */
    mergedAt?: string | null;
}

interface FakeGitHub {
    issues: FakeIssue[];
    login: string;
    unreadable?: Set<string>;
    loginFails?: boolean;
    calls: string[][];
}

const REPO = "acme/app";
const ok = (stdout: string): RunResult => ({ status: 0, stdout, stderr: "" });
const fail = (stderr: string): RunResult => ({ status: 1, stdout: "", stderr });

/** A runner that answers the reads the resolver and the gather step make, from an in-memory issue graph. */
function fakeGitHub(gh: FakeGitHub): Runner {
    const key = (repo: string, n: number): string => `${repo}#${n}`;
    const byKey = new Map(gh.issues.map((i) => [key(i.repo ?? REPO, i.number), i]));
    const find = (repo: string, n: number): FakeIssue | undefined => (gh.unreadable?.has(key(repo, n)) ? undefined : byKey.get(key(repo, n)));
    const num = (args: string[]): number => Number((args.find((a) => a.startsWith("num=")) ?? "num=0").slice(4));

    return (cmd: string, args: string[]): RunResult => {
        gh.calls.push([cmd, ...args]);
        if (cmd !== "gh") return fail(`unexpected command ${cmd}`);
        if (args[0] === "repo" && args[1] === "view") return ok(`${REPO}\n`);
        if (args[0] === "issue" && args[1] === "view") {
            const issue = find(REPO, Number(args[2]));
            if (issue === undefined) return fail(`Could not resolve to an issue (not found): #${args[2]}`);
            return ok(
                JSON.stringify({
                    number: issue.number,
                    title: issue.title,
                    body: issue.body,
                    state: (issue.state ?? "open").toUpperCase(),
                    stateReason: issue.stateReason ?? "",
                    labels: (issue.labels ?? []).map((name) => ({ name })),
                }),
            );
        }
        if (args[0] === "api" && args[1] === "graphql") {
            const query: string = args[args.indexOf("-f") + 1];
            const issue = find(REPO, num(args));
            if (query.includes("parent{number} issueType{name}")) {
                if (issue === undefined) return ok(JSON.stringify({ data: { repository: { issue: null } } }));
                return ok(
                    JSON.stringify({
                        data: {
                            repository: {
                                issue: {
                                    parent: issue.parent === undefined ? null : { number: issue.parent },
                                    issueType: null,
                                    state: (issue.state ?? "open").toUpperCase(),
                                    stateReason: issue.stateReason ?? "",
                                    labels: { nodes: (issue.labels ?? []).map((name) => ({ name })) },
                                },
                            },
                        },
                    }),
                );
            }
            if (query.includes("parent{number}")) return ok(issue?.parent === undefined ? "" : `${issue.parent}\n`);
            if (query.includes("issueType{name}")) return ok("");
            return ok((issue?.children ?? []).map((n) => `${n}\n`).join(""));
        }
        if (args[0] === "api" && args[1] === "user") return gh.loginFails === true ? fail("HTTP 401: Bad credentials") : ok(`${gh.login}\n`);
        if (args[0] === "api") {
            const target: string = args.find((a) => a.startsWith("repos/")) ?? "";
            if (target.includes("/dependencies/blocked_by")) return ok("");
            const m = /^repos\/([^/]+\/[^/]+)\/issues\/(\d+)(\/comments)?/.exec(target);
            if (m === null) return fail(`unexpected gh api call ${args.join(" ")}`);
            const issue = find(m[1], Number(m[2]));
            if (issue === undefined) return fail("gh: Not Found (HTTP 404)");
            if (m[3] !== undefined) {
                return ok((issue.comments ?? []).map((c) => JSON.stringify({ login: c.login, createdAt: c.createdAt ?? "2026-12-01T10:00:00Z", body: c.body })).join("\n"));
            }
            return ok(
                JSON.stringify({
                    number: issue.number,
                    title: issue.title,
                    body: issue.body,
                    state: issue.state ?? "open",
                    state_reason: issue.stateReason ?? null,
                    user: { login: issue.author ?? "engineer" },
                    html_url: `https://github.com/${m[1]}/issues/${issue.number}`,
                    ...(issue.mergedAt === undefined ? {} : { pull_request: { merged_at: issue.mergedAt } }),
                }),
            );
        }
        return fail(`unexpected gh call ${args.join(" ")}`);
    };
}

const RECORD_BODY = [
    "# Decision record",
    "",
    "D1: reuse the importer from #900.",
    "G2: a condition of release, carried by acme/lib#12.",
    "See https://github.com/acme/app/pull/950 and the stub #680, and story #675.",
    "Nothing here about #NEW-thing.",
].join("\n");

/** Initiative #600 parents epic #674 and stub #680; the epic has stories #675, #676 and record #693. */
function graph(overrides: Partial<Record<number, Partial<FakeIssue>>> = {}): FakeIssue[] {
    const base: FakeIssue[] = [
        { number: 600, title: "Imports initiative", body: "Execution order: #674, then #680.", labels: ["initiative"], children: [674, 680], comments: [{ login: "lead", body: "We turned down streaming imports." }] },
        { number: 674, title: "Bulk import", body: "# Epic: Bulk import\n\n## Description\n\nImport rows.", parent: 600, children: [675, 676, 693], comments: [{ login: "lead", body: "Trim the retry limits; they are invented." }] },
        { number: 675, title: "Upload a file", body: "**As a** user **I want** to upload.", parent: 674, comments: [{ login: "pm", body: "Story note: CSV only." }] },
        { number: 676, title: "See errors", body: "**As a** user **I want** errors.", parent: 674 },
        { number: 693, title: "Decision record: bulk import", body: RECORD_BODY, parent: 674, labels: ["decision-record"], author: "engineer", comments: [{ login: "engineer", body: "Revised D1 after review." }] },
        { number: 680, title: "Stub: scheduled imports", body: "Deferred: scheduled imports.", parent: 600, labels: ["epic"] },
        { number: 900, title: "Importer record", body: "The importer is internal only." },
        { number: 12, repo: "acme/lib", title: "Release checklist", body: "Nothing about imports." },
        { number: 950, title: "Add retry limits", body: "PR body", mergedAt: null },
    ];
    return base.map((i) => ({ ...i, ...(overrides[i.number] ?? {}) }));
}

let root: string;
let out: string[];
let err: string[];
let gh: FakeGitHub;

beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "decision-review-")));
    // A repository of its own, so the workspace walk stops here and reads it as a single repo.
    execFileSync("git", ["init", "-q"], { cwd: root });
    out = [];
    err = [];
    gh = { issues: graph(), login: "lead", calls: [] };
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

async function prepare(...args: string[]): Promise<number> {
    return runDecisionReview(["prepare", ...args], { cwd: root, stdout: (l) => out.push(l), stderr: (l) => err.push(l) }, fakeGitHub(gh));
}

interface Context {
    epic: number;
    record: number;
    targetRoot: string;
    issuesRepo: string | null;
    epicPath: string;
    dir: string;
    recordState: string;
    recordApproved: boolean;
    recordAuthor: string;
    lead: string;
    leadsOwnRecord: boolean;
    outcome: string;
    files: Record<string, string | null>;
    initiative: { number: number; title: string } | null;
    siblings: Array<{ number: number; title: string; state: string }>;
    cited: Array<{ ref: string; title: string; state: string; kind: string; merged: boolean | null; file: string }>;
    unreadable: Array<{ ref: string; reason: string }>;
    checkouts: Array<{ name: string | null; path: string; present: boolean }>;
}

function context(): Context {
    expect(out).toHaveLength(1);
    return JSON.parse(out[0]) as Context;
}

const read = (file: string): string => fs.readFileSync(file, "utf8");

describe("nexus decision-review prepare takes the epic's or the record's issue number, and nothing else", () => {
    it.each(["", "owner/repo#674", "https://github.com/acme/app/pull/950", "docs/epic.md", "674 675", "abc"])(
        "refuses %j and asks for the issue number, reading nothing",
        async (arg: string) => {
            const code: number = await prepare(...arg.split(" ").filter((a) => a !== ""));
            expect(code).toBe(2);
            expect(err.join("\n")).toMatch(/epic's or its decision record's issue number/);
            expect(gh.calls).toHaveLength(0);
        },
    );

    it("accepts the number with a leading #", async () => {
        expect(await prepare("#674")).toBe(0);
        expect(context().epic).toBe(674);
    });

    it("answers anything but prepare with its usage", async () => {
        expect(await runDecisionReview(["gather", "674"], { cwd: root, stdout: (l) => out.push(l), stderr: (l) => err.push(l) }, fakeGitHub(gh))).toBe(2);
        expect(err.join("\n")).toMatch(/nexus decision-review prepare <N>/);
    });

    it("is a dispatch name the skill may write", () => {
        expect(DISPATCH_NAMES).toContain("decision-review prepare");
    });
});

describe("nexus decision-review prepare resolves the epic and its record from either number", () => {
    it("given the epic, materializes it and names its record", async () => {
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.epic).toBe(674);
        expect(c.record).toBe(693);
        expect(c.targetRoot).toBe(root);
        expect(read(c.epicPath)).toContain("Upload a file");
    });

    it("given the record, resolves its parent epic", async () => {
        expect(await prepare("693")).toBe(0);
        const c: Context = context();
        expect(c.epic).toBe(674);
        expect(c.record).toBe(693);
        expect(read(c.epicPath)).toContain("See errors");
    });

    it("refuses a story's number: it is under an epic but is not its record", async () => {
        expect(await prepare("675")).toBe(1);
        expect(err.join("\n")).toMatch(/#675/);
        expect(err.join("\n")).toMatch(/not .*decision record/);
        expect(out).toHaveLength(0);
    });

    it("refuses an epic with no record and names the stage that writes one", async () => {
        gh.issues = graph({ 674: { children: [675, 676] } });
        expect(await prepare("674")).toBe(1);
        expect(err.join("\n")).toMatch(/\/nxs\.decision-record 674/);
        expect(out).toHaveLength(0);
    });

    it("reports the resolver's diagnostic when the epic cannot be read", async () => {
        expect(await prepare("999")).toBe(1);
        expect(err.join("\n")).toMatch(/epic-not-found|not found/);
    });
});

describe("nexus decision-review prepare says what the outcome of the review will be", () => {
    it("someone else's open record gets a review comment", async () => {
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.recordState).toBe("open");
        expect(c.recordApproved).toBe(false);
        expect(c.recordAuthor).toBe("engineer");
        expect(c.lead).toBe("lead");
        expect(c.leadsOwnRecord).toBe(false);
        expect(c.outcome).toBe("review-comment");
    });

    it("the lead's own record gets a --revise run", async () => {
        gh.issues = graph({ 693: { author: "lead" } });
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.leadsOwnRecord).toBe(true);
        expect(c.outcome).toBe("revise-run");
    });

    it("an approved record is reported as approved", async () => {
        gh.issues = graph({ 693: { state: "closed", stateReason: "completed" } });
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.recordState).toBe("closed");
        expect(c.recordApproved).toBe(true);
    });

    it("refuses a withdrawn record, closed as not planned", async () => {
        gh.issues = graph({ 693: { state: "closed", stateReason: "not_planned" } });
        expect(await prepare("674")).toBe(1);
        expect(err.join("\n")).toMatch(/withdrawn/);
        expect(out).toHaveLength(0);
    });
});

describe("nexus decision-review prepare writes the sources to files, in their own words", () => {
    it("writes the record's body and its comments", async () => {
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.dir.startsWith(path.join(root, ".nexus", "tmp", "decision-review"))).toBe(true);
        expect(read(c.files.recordBody as string)).toBe(RECORD_BODY);
        expect(read(c.files.recordComments as string)).toContain("Revised D1 after review.");
    });

    it("writes the epic's and every story's comments, where the lead's decisions are", async () => {
        expect(await prepare("674")).toBe(0);
        const comments: string = read(context().files.epicComments as string);
        expect(comments).toContain("Trim the retry limits; they are invented.");
        expect(comments).toContain("Story note: CSV only.");
        expect(comments).toContain("#675");
    });

    it("writes the parent initiative, its comments, and the epic's siblings", async () => {
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.initiative).toEqual({ number: 600, title: "Imports initiative" });
        expect(c.siblings.map((s) => s.number)).toEqual([680]);
        const initiative: string = read(c.files.initiative as string);
        expect(initiative).toContain("Execution order: #674, then #680.");
        expect(initiative).toContain("We turned down streaming imports.");
        expect(initiative).toContain("Deferred: scheduled imports.");
    });

    it("keeps an open sibling's comments beside it and moves a closed sibling's to their own file", async () => {
        gh.issues = [
            ...graph({ 600: { children: [674, 680, 610] }, 680: { comments: [{ login: "lead", body: "Deferred until Q3." }] } }),
            { number: 610, title: "Exports", body: "Export rows.", parent: 600, state: "closed", stateReason: "completed", comments: [{ login: "lead", body: "Close record: long." }] },
        ];
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        const initiative: string = read(c.files.initiative as string);
        expect(initiative).toContain("Deferred until Q3.");
        expect(initiative).toContain("Export rows.");
        expect(initiative).not.toContain("Close record: long.");
        expect(read(c.files.closedSiblingComments as string)).toContain("Close record: long.");
    });

    it("has no initiative file when the epic has no parent", async () => {
        gh.issues = graph({ 674: { parent: undefined } });
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.initiative).toBeNull();
        expect(c.files.initiative).toBeNull();
        expect(c.files.closedSiblingComments).toBeNull();
        expect(c.siblings).toEqual([]);
    });

    it("fetches every issue and pull request the record cites, in any repository", async () => {
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        const refs: string[] = c.cited.map((x) => x.ref);
        expect(refs).toEqual(expect.arrayContaining(["acme/app#900", "acme/lib#12", "acme/app#950"]));
        const importer = c.cited.find((x) => x.ref === "acme/app#900");
        expect(read(importer?.file as string)).toContain("The importer is internal only.");
        const pr = c.cited.find((x) => x.ref === "acme/app#950");
        expect(pr?.kind).toBe("pull-request");
        expect(pr?.merged).toBe(false);
        expect(read(c.cited.find((x) => x.ref === "acme/lib#12")?.file as string)).toContain("Nothing about imports.");
    });

    it("does not fetch again what is already written: the epic, its record, its stories and its siblings", async () => {
        expect(await prepare("674")).toBe(0);
        const refs: string[] = context().cited.map((x) => x.ref);
        for (const covered of ["acme/app#674", "acme/app#693", "acme/app#675", "acme/app#680"]) {
            expect(refs).not.toContain(covered);
        }
    });

    it("says whether a cited pull request merged", async () => {
        gh.issues = graph({ 950: { mergedAt: "2026-12-02T09:00:00Z", state: "closed" } });
        expect(await prepare("674")).toBe(0);
        const pr = context().cited.find((x) => x.ref === "acme/app#950");
        expect(pr?.merged).toBe(true);
        expect(pr?.state).toBe("merged");
    });

    it("stops, writing nothing, when a source the review depends on cannot be read", async () => {
        gh.unreadable = new Set(["acme/app#676"]);
        expect(await prepare("674")).toBe(1);
        expect(err.join("\n")).toMatch(/#676/);
        expect(out).toHaveLength(0);
        expect(fs.existsSync(path.join(root, ".nexus", "tmp", "decision-review"))).toBe(false);
    });

    it("stops when the signed-in login cannot be read, since it decides the outcome", async () => {
        gh.loginFails = true;
        expect(await prepare("674")).toBe(1);
        expect(err.join("\n")).toMatch(/login/);
    });

    it("names a cited issue it cannot read instead of failing the run", async () => {
        gh.unreadable = new Set(["acme/lib#12"]);
        expect(await prepare("674")).toBe(0);
        const c: Context = context();
        expect(c.unreadable.map((u) => u.ref)).toEqual(["acme/lib#12"]);
        expect(c.cited.map((x) => x.ref)).not.toContain("acme/lib#12");
    });

    it("leaves no file from an earlier run of the same record", async () => {
        expect(await prepare("674")).toBe(0);
        const stale: string = path.join(context().dir, "stale.md");
        fs.writeFileSync(stale, "old");
        out = [];
        expect(await prepare("674")).toBe(0);
        expect(fs.existsSync(stale)).toBe(false);
    });

    it("names the checkouts where the code is", async () => {
        expect(await prepare("674")).toBe(0);
        expect(context().checkouts).toEqual([{ name: null, path: root, present: true }]);
    });
});
