/**
 * `nexus record-apply` — applies the epic and story changes a drafted decision record promises
 * (epic #1188, story #1189). A stateful fake `gh` stands in for GitHub: it holds each issue's
 * body, takes edits, and records every call, so each case also proves what the command writes.
 *
 * Tests carry the epic-qualified guarantee IDs of record #1191.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type RunResult, type Runner } from "@nexus/workspace/run";
import { runRecordApply } from "./record-apply";

const REPO = "acme/widgets";
const OLD_A = "**Given** any record run, **then** it never edits the epic issue.";
const NEW_A = "**Given** any record run, **then** it never edits the text of the epic issue.";
const OLD_B = "Records already filed are not rewritten.";
const NEW_B = "Records already filed are not rewritten; a revision keeps its format.";

let dirs: string[] = [];
afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs = [];
});

interface Issue {
    body: string;
    author?: string;
    labels?: string[];
    /** The issue's GitHub issue type name. */
    issueType?: string;
}

interface World {
    issues: Record<string, Issue>;
    login: string | null;
    stories: string[];
    /** Keys whose PATCH fails. */
    failEdit: Set<string>;
    /** Keys whose PATCH reports success but stores nothing. */
    dropEdit: Set<string>;
    /** Keys whose read fails. */
    failRead: Set<string>;
    calls: string[][];
    /** Called just before each answer, so a case can change the world between the preview and the apply. */
    onCall?: (args: string[]) => void;
}

function world(partial: Partial<World> & { issues: Record<string, Issue> }): World {
    return { login: "lead", stories: [], failEdit: new Set(), dropEdit: new Set(), failRead: new Set(), calls: [], ...partial };
}

function fakeGh(w: World): Runner {
    return (cmd: string, args: string[]): RunResult => {
        w.calls.push([cmd, ...args]);
        w.onCall?.(args);
        const fail = (stderr: string): RunResult => ({ status: 1, stdout: "", stderr });
        if (args[0] === "repo") return { status: 0, stdout: `${REPO}\n`, stderr: "" };
        if (args[0] === "api" && args[1] === "user") {
            return w.login === null ? fail("gh: not logged in") : { status: 0, stdout: `${w.login}\n`, stderr: "" };
        }
        if (args[0] === "api" && args[1] === "graphql") {
            const nodes = w.stories.map((key: string) => {
                const [repo, n] = key.split("#");
                const issueType: string | undefined = w.issues[key]?.issueType;
                return {
                    number: Number(n),
                    repository: { nameWithOwner: repo },
                    labels: { nodes: (w.issues[key]?.labels ?? []).map((name: string) => ({ name })) },
                    issueType: issueType === undefined ? null : { name: issueType },
                };
            });
            return { status: 0, stdout: JSON.stringify({ data: { repository: { issue: { subIssues: { nodes } } } } }), stderr: "" };
        }
        const patch: boolean = args.includes("PATCH");
        const target: string = args.find((a: string) => a.startsWith("repos/")) ?? "";
        const key: string = target.replace(/^repos\//, "").replace(/\/issues\//, "#");
        if (patch) {
            if (w.failEdit.has(key)) return fail("gh: HTTP 500");
            const field: string = args.find((a: string) => a.startsWith("body=")) ?? "";
            if (!w.dropEdit.has(key)) w.issues[key].body = field.slice("body=".length);
            return { status: 0, stdout: "{}", stderr: "" };
        }
        if (w.failRead.has(key)) return fail("gh: HTTP 502");
        const issue: Issue | undefined = w.issues[key];
        if (issue === undefined) return fail("gh: Not Found (HTTP 404)");
        return { status: 0, stdout: JSON.stringify({ body: issue.body, user: { login: issue.author ?? "lead" } }), stderr: "" };
    };
}

function commitment(ref: string, old: string, neu: string): string {
    return `- **Epic commitment affected:** ${ref}. Old: "${old}". New: "${neu}". Status: pending.`;
}

function draftDir(...lines: string[]): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "record-apply-"));
    dirs.push(dir);
    const entries: string[] = lines.map((l: string, i: number) => [`#### D${i + 1} — A decision`, "", "- **Decision:** a thing.", "- **Why:** a reason.", l, "- **Delivered by:** #1189", ""].join("\n"));
    fs.writeFileSync(
        path.join(dir, "draft.md"),
        ["# Decision Record: X", "", "## Guarantees", "", "- G1. A thing holds. (D1) [inferred]", "", "## Design rationale and mechanism", "", "### Decisions and reasons", "", ...entries].join("\n"),
    );
    return dir;
}

function withSettings(dir: string, github: string): void {
    fs.mkdirSync(path.join(dir, ".nexus", "config"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".nexus", "config", "settings.yml"), `github:\n${github}`);
}

interface Captured {
    code: number;
    out: string;
    err: string;
}

async function run(argv: string[], dir: string, w: World): Promise<Captured> {
    const out: string[] = [];
    const err: string[] = [];
    const code: number = await runRecordApply(argv, { cwd: dir, stdout: (s) => out.push(s), stderr: (s) => err.push(s) }, { run: fakeGh(w), today: () => new Date(2026, 11, 14) });
    return { code, out: out.join("\n"), err: err.join("\n") };
}

interface Preview {
    mode: string;
    offerable: boolean;
    approval: string | null;
    applicable: Array<{ decision: string; issue: number; repo: string; old: string; new: string }>;
    notApplicable: Array<{ decision: string; issue: number; repo: string; reason: string }>;
}
interface Applied {
    mode: string;
    results: Array<{ decision: string; issue: number; repo: string; status: string; reason?: string }>;
}

const PREVIEW = ["--draft", "draft.md", "--epic", "1188"];

async function preview(dir: string, w: World): Promise<Preview> {
    const r: Captured = await run(PREVIEW, dir, w);
    expect(r.code).toBe(0);
    return JSON.parse(r.out) as Preview;
}

async function apply(dir: string, w: World, approval: string | null): Promise<Captured> {
    return run([...PREVIEW, "--apply", approval ?? ""], dir, w);
}

const writes = (w: World): string[][] => w.calls.filter((c: string[]) => c.includes("PATCH"));
const epicKey = `${REPO}#1188`;
const storyKey = `${REPO}#1189`;

function standard(): World {
    return world({
        stories: [storyKey],
        issues: {
            [epicKey]: { body: `# Epic\n\n- [ ] ${OLD_A}\n\nTail.\n` },
            [storyKey]: { body: `## Story\n\n${OLD_B}\n` },
        },
    });
}

function twoChanges(): string {
    return draftDir(commitment("#1188 criterion 1", OLD_A, NEW_A), commitment("#1189 note", OLD_B, NEW_B));
}

describe("the offer preview (1188:G2, 1188:G3, 1188:G11, 1188:G16)", () => {
    it("offers each pending change with its issue and exact wording, and an approval code (1188:G3)", async () => {
        const w = standard();
        const p: Preview = await preview(twoChanges(), w);
        expect(p.offerable).toBe(true);
        expect(p.approval).toMatch(/^[0-9a-f]{16,}$/);
        expect(p.applicable).toEqual([
            expect.objectContaining({ decision: "D1", issue: 1188, repo: REPO, old: OLD_A, new: NEW_A }),
            expect.objectContaining({ decision: "D2", issue: 1189, repo: REPO, old: OLD_B, new: NEW_B }),
        ]);
        expect(writes(w)).toEqual([]);
    });

    it("makes no offer when the runner did not open the epic (1188:G2, 1188:G15)", async () => {
        const w = standard();
        w.issues[epicKey].author = "someone-else";
        const p: Preview = await preview(twoChanges(), w);
        expect(p.offerable).toBe(false);
        expect(p.approval).toBeNull();
        expect(p.applicable).toEqual([]);
    });

    it("compares accounts without regard to letter case (1188:G15)", async () => {
        const w = standard();
        w.issues[epicKey].author = "LEAD";
        expect((await preview(twoChanges(), w)).offerable).toBe(true);
    });

    it("makes no offer when the runner cannot be determined (1188:G2)", async () => {
        const w = standard();
        w.login = null;
        const p: Preview = await preview(twoChanges(), w);
        expect(p.offerable).toBe(false);
        expect(p.applicable).toEqual([]);
    });

    it("makes no offer when no pending change can be applied (1188:G2)", async () => {
        const w = standard();
        w.issues[epicKey].body = "Nothing to find.";
        w.issues[storyKey].body = "Nothing either.";
        const p: Preview = await preview(twoChanges(), w);
        expect(p.offerable).toBe(false);
        expect(p.approval).toBeNull();
        expect(p.notApplicable).toHaveLength(2);
    });

    it("lists a change it cannot apply with the reason, and leaves other changes offerable (1188:G3, 1188:G11)", async () => {
        const w = standard();
        w.issues[storyKey].body = "The old wording is not here.";
        const p: Preview = await preview(twoChanges(), w);
        expect(p.applicable.map((a) => a.decision)).toEqual(["D1"]);
        expect(p.notApplicable).toEqual([expect.objectContaining({ decision: "D2", issue: 1189, reason: expect.stringMatching(/exactly once|not found|not on/i) })]);
    });

    it("never offers a promised addition, which has no old wording (1188:G11)", async () => {
        const w = standard();
        const dir: string = draftDir(commitment("#1189 criterion 5", "", "- [ ] A new criterion."));
        const p: Preview = await preview(dir, w);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable).toEqual([expect.objectContaining({ decision: "D1", reason: expect.stringMatching(/addition/i) })]);
    });

    it("never offers a change to an issue outside the epic and its stories (1188:G16)", async () => {
        const w = standard();
        w.issues[`${REPO}#77`] = { body: OLD_A };
        w.issues[`other/repo#1189`] = { body: OLD_A };
        const dir: string = draftDir(commitment("#77", OLD_A, NEW_A), commitment("other/repo#1189", OLD_A, NEW_A));
        const p: Preview = await preview(dir, w);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable).toHaveLength(2);
        expect(p.notApplicable[0].reason).toMatch(/not this epic or one of its stories/i);
    });

    it("never offers the epic's decision record, even though it is a sub-issue (1188:G16)", async () => {
        const w = standard();
        w.stories.push(`${REPO}#1191`);
        w.issues[`${REPO}#1191`] = { body: OLD_A, labels: ["decision-record"] };
        const p: Preview = await preview(draftDir(commitment("#1191", OLD_A, NEW_A)), w);
        expect(p.offerable).toBe(false);
    });

    it("never offers the decision record when the repository marks records with its own label (1188:G16)", async () => {
        const w = standard();
        w.stories.push(`${REPO}#1191`);
        w.issues[`${REPO}#1191`] = { body: OLD_A, labels: ["adr"] };
        const dir: string = draftDir(commitment("#1191", OLD_A, NEW_A));
        withSettings(dir, "  classification: labels\n  record-label: adr\n");
        const p: Preview = await preview(dir, w);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable).toEqual([expect.objectContaining({ issue: 1191 })]);
    });

    it("never offers the decision record when the repository marks records by issue type (1188:G16)", async () => {
        const w = standard();
        w.stories.push(`${REPO}#1191`);
        w.issues[`${REPO}#1191`] = { body: OLD_A, issueType: "ADR" };
        const dir: string = draftDir(commitment("#1191", OLD_A, NEW_A));
        withSettings(dir, "  classification: types\n  epic-type: Epic\n  story-type: Story\n  record-type: ADR\n");
        const p: Preview = await preview(dir, w);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable).toEqual([expect.objectContaining({ issue: 1191 })]);
    });

    it("still offers a story that carries the built-in record label when the repository declares another (1188:G16)", async () => {
        const w = standard();
        w.issues[storyKey].labels = ["decision-record"];
        const dir: string = draftDir(commitment("#1189", OLD_B, NEW_B));
        withSettings(dir, "  classification: labels\n  record-label: adr\n");
        const p: Preview = await preview(dir, w);
        expect(p.applicable.map((a) => a.issue)).toEqual([1189]);
    });

    it("matches an issue by repository and number together (1188:G16)", async () => {
        const w = standard();
        w.stories = ["elsewhere/repo#1189"];
        w.issues["elsewhere/repo#1189"] = { body: `${OLD_B}\n` };
        const dir: string = draftDir(commitment("elsewhere/repo#1189", OLD_B, NEW_B), commitment("#1189", OLD_B, NEW_B));
        const p: Preview = await preview(dir, w);
        expect(p.applicable.map((a) => `${a.repo}#${a.issue}`)).toEqual(["elsewhere/repo#1189"]);
        expect(p.notApplicable).toEqual([expect.objectContaining({ repo: REPO, issue: 1189 })]);
    });

    it("stops with exit 1 and no offer when an issue it must read cannot be read (1188:G23)", async () => {
        const w = standard();
        w.failRead.add(storyKey);
        const r: Captured = await run(PREVIEW, twoChanges(), w);
        expect(r.code).toBe(1);
        expect(r.err).toContain("1189");
        expect(writes(w)).toEqual([]);
    });

    it("stops with exit 1 on a commitment line it cannot read (1188:G23)", async () => {
        const dir: string = draftDir("- **Epic commitment affected:** nonsense");
        const r: Captured = await run(PREVIEW, dir, standard());
        expect(r.code).toBe(1);
    });
});

describe("applying (1188:G4, 1188:G6, 1188:G7, 1188:G8, 1188:G12, 1188:G14)", () => {
    it("replaces the old wording with the new and leaves the rest of each issue unchanged (1188:G8)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        const r: Captured = await apply(dir, w, p.approval);
        expect(r.code).toBe(0);
        expect(w.issues[epicKey].body).toBe(`# Epic\n\n- [ ] ${NEW_A}\n\nTail.\n`);
        expect(w.issues[storyKey].body).toBe(`## Story\n\n${NEW_B}\n`);
        expect((JSON.parse(r.out) as Applied).results.map((x) => x.status)).toEqual(["applied", "applied"]);
    });

    it("keeps line endings and hidden metadata byte for byte (1188:G8)", async () => {
        const w = standard();
        const body = `<!-- nexus:epic id=1 -->\r\n\r\n- [ ] ${OLD_A}\r\n\r\n\t  trailing  \r\n$& $1 \\n\r\n`;
        w.issues[epicKey].body = body;
        const dir: string = draftDir(commitment("#1188", OLD_A, NEW_A));
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        expect(w.issues[epicKey].body).toBe(body.replace(OLD_A, () => NEW_A));
    });

    it("keeps dollar signs in the new wording literal (1188:G8)", async () => {
        const w = standard();
        const dir: string = draftDir(commitment("#1188", OLD_A, "costs $& and $1 and $$"));
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        expect(w.issues[epicKey].body).toContain("- [ ] costs $& and $1 and $$");
    });

    it("sends all changes to one issue as one edit, on one copy of the text in decision order (1188:G12)", async () => {
        const w = standard();
        w.issues[storyKey].body = `${OLD_B}\n\nSecond: alpha.\n`;
        const dir: string = draftDir(commitment("#1189", OLD_B, NEW_B), commitment("#1189", "Second: alpha.", "Second: beta."));
        const p: Preview = await preview(dir, w);
        expect(p.applicable).toHaveLength(2);
        await apply(dir, w, p.approval);
        expect(writes(w)).toHaveLength(1);
        expect(w.issues[storyKey].body).toBe(`${NEW_B}\n\nSecond: beta.\n`);
    });

    it("tests a later change against the text an earlier change left (1188:G12)", async () => {
        const w = standard();
        w.issues[storyKey].body = "alpha one\n";
        const dir: string = draftDir(commitment("#1189", "alpha one", "beta two"), commitment("#1189", "beta two", "gamma three"));
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        expect(w.issues[storyKey].body).toBe("gamma three\n");
    });

    it("edits only the body: never the title, labels, state or comments (1188:G14)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        const edits: string[][] = writes(w);
        expect(edits).toHaveLength(2);
        for (const call of edits) {
            const fields: string[] = call.filter((a: string, i: number) => call[i - 1] === "-f" || call[i - 1] === "-F" || call[i - 1] === "--raw-field" || call[i - 1] === "--field");
            expect(fields.map((f) => f.split("=")[0])).toEqual(["body"]);
            expect(call.join(" ")).not.toMatch(/comments|labels|state|title/);
        }
    });

    it("writes nothing without the approval code the offer produced (1188:G4, 1188:G6)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        for (const wrong of ["", "deadbeef", "0".repeat(64)]) {
            const r: Captured = await apply(dir, w, wrong);
            expect(r.code).not.toBe(0);
        }
        expect(writes(w)).toEqual([]);
        const noFlag: Captured = await run(PREVIEW, dir, w);
        expect(noFlag.code).toBe(0);
        expect(writes(w)).toEqual([]);
    });

    it("writes nothing when the draft changed since the offer was shown (1188:G6)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        fs.writeFileSync(path.join(dir, "draft.md"), fs.readFileSync(path.join(dir, "draft.md"), "utf8").replace(NEW_A, `${NEW_A} Extra.`));
        const r: Captured = await apply(dir, w, p.approval);
        expect(r.code).not.toBe(0);
        expect(writes(w)).toEqual([]);
    });

    it("writes nothing when the live issues changed so that the offer no longer holds (1188:G6, 1188:G9)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        w.issues[storyKey].body = "Someone rewrote this.";
        const r: Captured = await apply(dir, w, p.approval);
        expect(r.code).not.toBe(0);
        expect(writes(w)).toEqual([]);
    });

    it("writes nothing when the account that opened the epic is no longer the runner (1188:G15)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        w.login = "intruder";
        const r: Captured = await apply(dir, w, p.approval);
        expect(r.code).not.toBe(0);
        expect(writes(w)).toEqual([]);
    });

    it("writes nothing when the runner cannot be confirmed at write time (1188:G15)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        w.login = null;
        expect((await apply(dir, w, p.approval)).code).not.toBe(0);
        expect(writes(w)).toEqual([]);
    });

    it("confirms ownership after its last read and before its first write (1188:G15)", async () => {
        const w = standard();
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        w.calls.length = 0;
        await apply(dir, w, p.approval);
        const firstWrite: number = w.calls.findIndex((c: string[]) => c.includes("PATCH"));
        const lastUserCheck: number = w.calls.map((c: string[]) => c[2] === "user").lastIndexOf(true);
        const lastRead: number = w.calls.map((c: string[], i: number) => (i < firstWrite && c[2]?.startsWith("repos/") === true ? i : -1)).reduce((a: number, b: number) => Math.max(a, b), -1);
        expect(lastUserCheck).toBeGreaterThan(lastRead);
        expect(lastUserCheck).toBeLessThan(firstWrite);
    });
});

describe("what is and is not replaced (1188:G9, 1188:G10, 1188:G11, 1188:G13)", () => {
    async function offered(body: string, old: string = OLD_A, neu: string = NEW_A): Promise<{ p: Preview; w: World }> {
        const w = standard();
        w.issues[epicKey].body = body;
        return { p: await preview(draftDir(commitment("#1188", old, neu)), w), w };
    }

    it("applies when the old wording is on the issue exactly once (1188:G9)", async () => {
        expect((await offered(`x ${OLD_A} y`)).p.offerable).toBe(true);
    });

    it("does not apply when the old wording appears twice exactly (1188:G9)", async () => {
        const { p } = await offered(`${OLD_A}\n${OLD_A}\n`);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable[0].reason).toMatch(/more than once|twice|exactly once/i);
    });

    it("does not apply when a second copy differs only in letter case (1188:G9)", async () => {
        expect((await offered(`${OLD_A}\n${OLD_A.toUpperCase()}\n`)).p.offerable).toBe(false);
    });

    it("does not apply when a second copy differs only in spacing (1188:G9)", async () => {
        expect((await offered(`${OLD_A}\n${OLD_A.replace(/ /g, "  ")}\n`)).p.offerable).toBe(false);
    });

    it("does not apply when the issue carries the old wording only wrapped or recased (1188:G9, 1188:G11)", async () => {
        const wrapped: string = OLD_A.replace(", **then**", ",\n**then**");
        const { p } = await offered(`${wrapped}\n`);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable).toHaveLength(1);
    });

    it("does not apply a change whose new wording is already on the issue (1188:G10)", async () => {
        const { p, w } = await offered(`${NEW_A}\n`, OLD_A, NEW_A);
        expect(p.offerable).toBe(false);
        expect(writes(w)).toEqual([]);
    });

    it("does not apply twice when the new wording contains the old (1188:G10)", async () => {
        const old = "alpha";
        const neu = "alpha beta";
        const w = standard();
        w.issues[epicKey].body = "alpha\n";
        const dir: string = draftDir(commitment("#1188", old, neu));
        const first: Preview = await preview(dir, w);
        await apply(dir, w, first.approval);
        expect(w.issues[epicKey].body).toBe("alpha beta\n");
        const second: Preview = await preview(dir, w);
        expect(second.offerable).toBe(false);
        expect(w.issues[epicKey].body).toBe("alpha beta\n");
    });

    it("refuses an issue whose resulting text would carry a drafting-time mark, and edits nothing (1188:G13)", async () => {
        const w = standard();
        const dir: string = draftDir(commitment("#1188", OLD_A, `${NEW_A} [inferred]`));
        const p: Preview = await preview(dir, w);
        expect(p.offerable).toBe(false);
        expect(p.notApplicable[0].reason).toMatch(/drafting-time/i);
        expect(writes(w)).toEqual([]);
    });

    it("refuses the whole issue when any of its changes leaves a mark, but still edits other issues (1188:G13)", async () => {
        const w = standard();
        const dir: string = draftDir(commitment("#1188", OLD_A, `${NEW_A} [inferred]`), commitment("#1189", OLD_B, NEW_B));
        const p: Preview = await preview(dir, w);
        expect(p.applicable.map((a) => a.issue)).toEqual([1189]);
        await apply(dir, w, p.approval);
        expect(w.issues[epicKey].body).toContain(OLD_A);
        expect(w.issues[storyKey].body).toContain(NEW_B);
    });
});

describe("failure behaviour (1188:G17, 1188:G18)", () => {
    it("names a failed edit and still edits the other issues (1188:G17)", async () => {
        const w = standard();
        w.failEdit.add(epicKey);
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        const r: Captured = await apply(dir, w, p.approval);
        const results = (JSON.parse(r.out) as Applied).results;
        expect(results.find((x) => x.issue === 1188)).toMatchObject({ status: "not-applied", reason: expect.stringContaining("HTTP 500") });
        expect(results.find((x) => x.issue === 1189)?.status).toBe("applied");
        expect(r.err).toContain(`${REPO}#1188`);
        expect(w.issues[epicKey].body).toContain(OLD_A);
        expect(w.issues[storyKey].body).toContain(NEW_B);
    });

    it("does not trust the edit's own report: an edit that did not land reads as not applied (1188:G18)", async () => {
        const w = standard();
        w.dropEdit.add(storyKey);
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        const r: Captured = await apply(dir, w, p.approval);
        expect((JSON.parse(r.out) as Applied).results.find((x) => x.issue === 1189)?.status).toBe("not-applied");
    });
});

describe("the check never edits, and the draft after applying (1188:G7, 1188:G18, 1188:G19, 1188:G20, 1188:G24)", () => {
    it("the amendment check sends no write call and the command's preview sends none (1188:G7)", async () => {
        const w = standard();
        await preview(twoChanges(), w);
        const verbs: string[] = w.calls.flat().filter((a: string) => /^(PATCH|POST|PUT|DELETE)$/.test(a));
        expect(verbs).toEqual([]);
        const source: string = fs.readFileSync(path.join(__dirname, "record-amendments.ts"), "utf8");
        expect(source).not.toMatch(/PATCH|--method|-X\b/);
    });

    it("after applying, the amendment check reads the live issues and reports the changes amended; the issues alone decide (1188:G18, 1188:G19)", async () => {
        const { runRecordAmendments } = await import("./record-amendments");
        const w = standard();
        w.dropEdit.add(storyKey);
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        const out: string[] = [];
        await runRecordAmendments(["--draft", "draft.md"], { cwd: dir, stdout: (s) => out.push(s), stderr: () => undefined }, { run: (cmd, args, o) => fakeGh(w)(cmd, args.map((a) => a.replace("{owner}/{repo}", REPO)), o), today: () => new Date(2026, 11, 14) });
        const statuses = (JSON.parse(out.join("\n")) as { checked: string; amendments: Array<{ decision: string; status: string }> });
        expect(statuses.checked).toBe("2026-12-14");
        expect(statuses.amendments.map((a) => `${a.decision}:${a.status}`)).toEqual(["D1:amended", "D2:pending"]);
    });

    it("a second preview after applying offers only what is still pending, so a pending change has one blocker (1188:G20)", async () => {
        const w = standard();
        w.dropEdit.add(storyKey);
        const dir: string = twoChanges();
        const p: Preview = await preview(dir, w);
        await apply(dir, w, p.approval);
        const again: Preview = await preview(dir, w);
        expect(again.applicable.map((a) => a.decision)).toEqual(["D2"]);
    });
});

describe("usage and the stage text (1188:G19, 1188:G20, 1188:G21, 1188:G22, 1188:G24)", () => {
    const stage: string = fs.readFileSync(path.join(__dirname, "../../../components/commands/nxs.decision-record.md"), "utf8");
    const section: string = stage.slice(stage.indexOf("## Apply the pending changes") === -1 ? stage.length : stage.indexOf("## Apply the pending changes"));

    it("exits 2 on a usage error", async () => {
        const r: Captured = await run(["--epic", "1188"], draftDir(), standard());
        expect(r.code).toBe(2);
        expect((await run(["--draft", "draft.md"], draftDir(), standard())).code).toBe(2);
        expect((await run([...PREVIEW, "--bogus"], draftDir(), standard())).code).toBe(2);
    });

    it("names the apply command and runs the checkpoint again whatever the apply reported (1188:G18)", () => {
        expect(section).toContain("nexus record-apply");
        expect(section).toMatch(/whatever the apply reported|even when .* failed/i);
    });

    it("says a cleared change leaves both its blocker and its 'Resolve before approval' entry (1188:G19)", () => {
        expect(section).toMatch(/BLOCKER/);
        expect(section).toMatch(/Resolve before approval/);
    });

    it("keeps one blocker for a change still pending (1188:G20)", () => {
        expect(section).toMatch(/exactly one blocker|never a second/i);
    });

    it("rebuilds the checklist and refers a typed number only to the list shown last (1188:G21)", () => {
        expect(section).toMatch(/checklist/i);
        expect(section).toMatch(/shown last|latest list/i);
    });

    it("never counts wording applied in the run as evidence the lead asked for it (1188:G22)", () => {
        expect(section).toMatch(/source text/i);
        expect(section).toMatch(/not refreshed|never refresh/i);
    });

    it("lets a run that skips the checkpoint, such as as-built, apply nothing (1188:G24)", () => {
        expect(section).toMatch(/as-built/i);
    });

    it("names the command as the stage's only way to edit epic or story text (1188:G7)", () => {
        expect(stage).not.toContain("The stage never makes the change itself.");
        expect(stage).toMatch(/only through `nexus record-apply`/);
    });
});

describe("property: any text around the old wording survives an apply byte for byte (1188:G8, 1188:G9, 1188:G12)", () => {
    // A small seeded generator: the repository has no property-testing library, so the runner's own
    // loop drives a fixed seed and a failure reproduces.
    function rng(seed: number): () => number {
        let s: number = seed >>> 0;
        return () => {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 0x100000000;
        };
    }
    const ALPHABET: string[] = ["a", "B", " ", "\n", "\r\n", "\t", "$", "&", "\\", "-", "[", "]", "<!--", "-->", "é", "😀", "`", "*"];
    // Wording sits on one line of a commitment, so it carries no line break or comment marker.
    const WORDING: string[] = ALPHABET.filter((c: string) => !/\n|<!--|-->/.test(c));
    function noise(next: () => number, alphabet: string[] = ALPHABET): string {
        const n: number = Math.floor(next() * 12);
        let s = "";
        for (let i = 0; i < n; i++) s += alphabet[Math.floor(next() * alphabet.length)];
        return s;
    }

    it("holds over 150 generated bodies", async () => {
        const next: () => number = rng(1188);
        let applied = 0;
        for (let i = 0; i < 150; i++) {
            const old = `OLD${i}x ${noise(next, WORDING).trim()}`.trim();
            const neu = `NEW${i}y ${noise(next, WORDING).trim()}`.trim();
            const pre: string = noise(next);
            const post: string = noise(next);
            const body = `${pre}${old}${post}`;
            const w = standard();
            w.issues[epicKey].body = body;
            const dir: string = draftDir(commitment("#1188", old, neu));
            const p: Preview = await preview(dir, w);
            if (!p.offerable) {
                // The only reasons to decline are a clash with the matching rules; the body is then untouched.
                expect(writes(w)).toEqual([]);
                continue;
            }
            applied++;
            await apply(dir, w, p.approval);
            expect(w.issues[epicKey].body).toBe(`${pre}${neu}${post}`);
        }
        expect(applied).toBeGreaterThan(50);
    });
});

describe("property: the sub-issue the repository marks as its decision record is never editable (1188:G16)", () => {
    function rng(seed: number): () => number {
        let s: number = seed >>> 0;
        return () => {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 0x100000000;
        };
    }
    const pick = <T>(next: () => number, xs: T[]): T => xs[Math.floor(next() * xs.length)];
    const recase = (next: () => number, s: string): string =>
        [...s].map((ch: string) => (next() < 0.5 ? ch.toUpperCase() : ch.toLowerCase())).join("");

    it("holds over 60 generated classifications and markers", async () => {
        const next: () => number = rng(1191);
        for (let i = 0; i < 60; i++) {
            const mode: string = pick(next, ["labels", "types", "legacy-auto"]);
            const label = `rec-${pick(next, ["adr", "decision", "design"])}${i}`;
            const type = `Rec${pick(next, ["Adr", "Decision", "Design"])}${i}`;
            const byType: boolean = mode === "types" || (mode === "legacy-auto" && next() < 0.5);
            const w = standard();
            w.stories.push(`${REPO}#1191`);
            w.issues[`${REPO}#1191`] = byType
                ? { body: `${OLD_B}\n`, issueType: recase(next, type), labels: ["decision-record"] }
                : { body: `${OLD_B}\n`, labels: [recase(next, label)] };
            const dir: string = draftDir(commitment("#1191", OLD_B, NEW_B), commitment("#1189", OLD_B, NEW_B));
            const types: string = mode === "types" ? "  epic-type: Epic\n  story-type: Story\n" : "";
            withSettings(dir, `  classification: ${mode}\n  record-label: ${label}\n  record-type: ${type}\n${types}`);
            const p: Preview = await preview(dir, w);
            expect(p.applicable.map((a) => a.issue)).toEqual([1189]);
            expect(p.notApplicable.map((d) => d.issue)).toEqual([1191]);
        }
    });
});
