/**
 * `nexus record-serves` (epic #1096, story #1203). A fake `gh` stands in for GitHub, so every case
 * also proves the check only reads. Test names carry the record's guarantees as `1096:G<n>`.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type RunResult, type Runner } from "@nexus/workspace/run";
import { runRecordServes } from "./record-serves";

const HERE = "{owner}/{repo}";
const WITH_IDS: string = "#### Acceptance Criteria\n\n- [ ] AC1: first\n- [ ] AC2: second\n";
const WITHOUT_IDS: string = "#### Acceptance Criteria\n\n- [ ] first\n- [ ] second\n";
const EPIC: string = "# Epic\n\n### Story #1203: One\n\n### Story #1204: Two\n";

let dirs: string[] = [];
afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

function record(guarantees: string[], commitment = "- **Epic commitment affected:** none"): string {
    return [
        "# Decision Record: X",
        "",
        "## Guarantees",
        "",
        "### Group",
        "",
        ...guarantees.map((g: string, i: number) => `- G${i + 1}. ${g}`),
        "",
        "## Design rationale and mechanism",
        "",
        "### Decisions and reasons",
        "",
        "#### D1 — A decision",
        "",
        "- **Decision:** a thing.",
        commitment,
        "",
    ].join("\n");
}

function workdir(files: Record<string, string>): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "record-serves-"));
    dirs.push(dir);
    fs.writeFileSync(path.join(dir, "epic.md"), EPIC);
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    return dir;
}

function fakeGh(bodies: Record<number, string>): { run: Runner; calls: string[][] } {
    const calls: string[][] = [];
    const run: Runner = (cmd: string, args: string[]): RunResult => {
        calls.push([cmd, ...args]);
        const n: number = Number(args[1].split("/").pop());
        if (bodies[n] === undefined) return { status: 1, stdout: "", stderr: "gh: Not Found (HTTP 404)" };
        return { status: 0, stdout: JSON.stringify({ body: bodies[n] }), stderr: "" };
    };
    return { run, calls };
}

async function check(dir: string, run: Runner, extra: string[] = []): Promise<{ code: number; out: string; err: string }> {
    const out: string[] = [];
    const err: string[] = [];
    const code: number = await runRecordServes(["--draft", "draft.md", "--epic", "epic.md", ...extra], { cwd: dir, stdout: (s) => out.push(s), stderr: (s) => err.push(s) }, run);
    return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("filing stops on a guarantee that states its criteria wrongly (1096:G2)", () => {
    it("exits 1 and names each guarantee at fault (1096:G2)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. (D1)", "B holds. Serves: 1203:AC9. (D1)", "C holds. Serves: 1203:AC1. (D1)"]) });
        const r = await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run);
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/G1/);
        expect(r.err).toMatch(/G2/);
        expect(r.err).not.toMatch(/G3/);
    });

    it("exits 0 when every statement holds (1096:G2)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC1, 1204:AC2. (D1)", "B holds. Serves: none. (D1)"]) });
        const r = await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run);
        expect(r.code).toBe(0);
    });
});

describe("the check reads the stories as they stand, with the record's own changes applied (1096:G3)", () => {
    const addition: string = '- **Epic commitment affected:** #1203 criterion 3. Old: "". New: "AC3: third". Status: pending.';

    it("accepts a citation to a criterion the record adds (1096:G3)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC3. (D1)"], addition) });
        const r = await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run);
        expect(r.code).toBe(0);
    });

    it("refuses the same citation when the record promises no such change (1096:G3)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC3. (D1)"]) });
        const r = await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run);
        expect(r.code).toBe(1);
    });

    it("stops and names a story it cannot read, and writes nothing (1096:G3)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: none. (D1)"]) });
        const gh = fakeGh({ 1203: WITH_IDS });
        const r = await check(dir, gh.run);
        expect(r.code).toBe(1);
        expect(r.err).toMatch(/1204/);
        expect(gh.calls.every((c: string[]) => c[0] === "gh" && c[1] === "api" && c.length === 3)).toBe(true);
    });
});

describe("a record that serves nothing is fileable, and an epic without IDs needs no statement (1096:G4, 1096:G5)", () => {
    it("passes a record whose guarantees all serve none (1096:G4)", async () => {
        const dir: string = workdir({ "draft.md": record(["A. Serves: none. (D1)", "B. Serves: none. (D1)"]) });
        expect((await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run)).code).toBe(0);
    });

    it("does not apply to an epic whose criteria carry no IDs (1096:G5)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. (D1)"]) });
        const r = await check(dir, fakeGh({ 1203: WITHOUT_IDS, 1204: WITHOUT_IDS }).run);
        expect(r.code).toBe(0);
        expect(JSON.parse(r.out).applies).toBe(false);
    });
});

describe("a revision of a record approved without statements adds none (1096:G6)", () => {
    it("skips the check, reading no story, in either record format (1096:G6)", async () => {
        const approved: string = record(["A holds. (D1)"]);
        const dir: string = workdir({ "draft.md": record(["A holds, reworded. (D1)"]), "approved.md": approved });
        const gh = fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS });
        const r = await check(dir, gh.run, ["--approved", "approved.md"]);
        expect(r.code).toBe(0);
        expect(gh.calls).toHaveLength(0);

        const old: string = workdir({ "draft.md": "# Record\n\n## Constraints & Invariants\n\n1. Holds.\n\n## Key Decisions\n" });
        expect((await check(old, gh.run)).code).toBe(0);
    });

    it("still checks a revision of a record that carries statements (1096:G6)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. (D1)"]), "approved.md": record(["A holds. Serves: none. (D1)"]) });
        const r = await check(dir, fakeGh({ 1203: WITH_IDS, 1204: WITH_IDS }).run, ["--approved", "approved.md"]);
        expect(r.code).toBe(1);
    });
});

describe("the stories are read from the repository they were filed in (#1233)", () => {
    /** A `gh` that holds the stories of one repository on one host, and nothing anywhere else. */
    function ghAt(host: string, repo: string, bodies: Record<number, string>): Runner {
        return (_cmd: string, args: string[]): RunResult => {
            const at: number = args.indexOf("--hostname");
            const asked = `${at === -1 ? "github.com" : args[at + 1]} ${args.find((a: string) => a.startsWith("repos/"))}`;
            const story: string | undefined = Object.keys(bodies).find((n: string) => asked === `${host} repos/${repo}/issues/${n}`);
            if (story === undefined) return { status: 1, stdout: "", stderr: "gh: Not Found (HTTP 404)" };
            return { status: 0, stdout: JSON.stringify({ body: bodies[Number(story)] }), stderr: "" };
        };
    }
    function checkout(settings: string): string {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC1. (D1)"]) });
        fs.mkdirSync(path.join(dir, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(dir, ".nexus", "config", "settings.yml"), settings);
        return dir;
    }
    const BOTH: Record<number, string> = { 1203: WITH_IDS, 1204: WITH_IDS };

    it.each([
        ["a story repository with a host in front", "github:\n  epic-repo: acme/plan\n  story-repo: ghe.corp/acme/stories\n", "ghe.corp", "acme/stories"],
        ["an epic repository with a host in front", "github:\n  epic-repo: ghe.corp/acme/plan\n", "ghe.corp", "acme/plan"],
        ["a story repository written as a URL", "github:\n  story-repo: https://ghe.corp/acme/stories.git\n", "ghe.corp", "acme/stories"],
        ["a plain story repository, ahead of the epic's", "github:\n  epic-repo: acme/plan\n  story-repo: acme/stories\n", "github.com", "acme/stories"],
        ["no declared repository, as the checkout's own", "github: {}\n", "github.com", "{owner}/{repo}"],
    ])("reads %s", async (_case: string, settings: string, host: string, repo: string) => {
        const r = await check(checkout(settings), ghAt(host, repo, BOTH));
        expect(r.err).toBe("");
        expect(r.code).toBe(0);
    });

    it("takes the repository from --root, not from the directory it runs in", async () => {
        const root: string = checkout("github:\n  story-repo: acme/stories\n");
        const elsewhere: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC1. (D1)"]) });
        expect((await check(elsewhere, ghAt("github.com", "acme/stories", BOTH), ["--root", root])).code).toBe(0);
    });

    it("stops on an answer from gh that is not an issue, because unread is not no criteria (1096:G3)", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: none. (D1)"]) });
        for (const stdout of ["", "not json", "null", "[]"]) {
            const r = await check(dir, () => ({ status: 0, stdout, stderr: "" }));
            expect(r.code).toBe(1);
            expect(r.err).toMatch(/story-unreadable/);
        }
    });

    it("reads a story filed with an empty body as one with no criteria", async () => {
        const dir: string = workdir({ "draft.md": record(["A holds. Serves: 1203:AC1. (D1)"]) });
        const r = await check(dir, (_cmd: string, args: string[]) => ({ status: 0, stdout: JSON.stringify({ body: args[1].endsWith("/1204") ? null : WITH_IDS }), stderr: "" }));
        expect(r.code).toBe(0);
    });
});

describe("usage errors", () => {
    it("exits 2 with no draft", async () => {
        const dir: string = workdir({});
        const err: string[] = [];
        expect(await runRecordServes([], { cwd: dir, stdout: () => undefined, stderr: (s) => err.push(s) })).toBe(2);
    });
});
