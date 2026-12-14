/**
 * `nexus landed-change post` (epic #1192, decision record #1197), story #1194: with features as GitHub
 * issues, a drained fix or intake change is shown as one comment on its feature issue. Tests carry the
 * record's guarantee IDs in the epic-qualified form. GitHub is a fake runner that keeps issues and
 * comments in memory.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { Runner, RunResult } from "@nexus/workspace/run";
import { renderFeatureMeta } from "./feature-issue.js";
import { type LandedChangeResult, changeKey } from "./landed-change.js";
import { changeComment, postLandedChange } from "./landed-change-issue.js";
import { runLandedChange } from "./landed-change-cli.js";

const HOME = { owner: "o", name: "r" };
const SETTINGS = "github:\n  classification: labels\n  features: labels\n  epic-repo: o/r\n";

interface FakeComment {
    body: string;
    author_association: string;
}

interface FakeIssue {
    number: number;
    title: string;
    state: "open" | "closed";
    body: string;
    labels: string[];
    comments: FakeComment[];
}

class FakeGitHub {
    issues: FakeIssue[] = [];
    calls: string[][] = [];
    failListing = false;
    failComments = false;
    failPost = false;
    /** The checkout's own remote, which a git call reads; null for a checkout with none. */
    remoteUrl: string | null = null;

    feature(number: number, title: string, state: "open" | "closed" = "closed", labels: string[] = ["feature"]): FakeIssue {
        const issue: FakeIssue = { number, title, state, body: `One line.\n\n${renderFeatureMeta(`docs/features/${title.toLowerCase().replace(/\s+/g, "-")}`)}`, labels, comments: [] };
        this.issues.push(issue);
        return issue;
    }

    get posted(): string[][] {
        return this.calls.filter((c) => c.includes("POST"));
    }

    get writes(): string[][] {
        return this.calls.filter((c) => c.includes("-X"));
    }

    readonly run: Runner = (cmd, args): RunResult => {
        if (cmd === "git") {
            if (args[0] === "remote" && args.length === 1) return { status: 0, stdout: this.remoteUrl === null ? "" : "origin\n", stderr: "" };
            if (args[0] === "remote" && args[1] === "get-url" && this.remoteUrl !== null) return { status: 0, stdout: `${this.remoteUrl}\n`, stderr: "" };
            return { status: 1, stdout: "", stderr: "" };
        }
        this.calls.push(args);
        // `gh api` fills `{owner}/{repo}` from the checkout, which is o/r here.
        const path0: string = (args.find((a) => a.startsWith("repos/")) ?? "").replace("repos/{owner}/{repo}/", "repos/o/r/");
        const ok = (value: unknown): RunResult => ({ status: 0, stdout: JSON.stringify(value), stderr: "" });
        const fail: RunResult = { status: 1, stdout: "", stderr: "boom" };
        const comments = /^repos\/o\/r\/issues\/(\d+)\/comments/.exec(path0);
        if (comments !== null) {
            const issue = this.issues.find((i) => i.number === Number(comments[1]));
            if (args.includes("POST")) {
                if (this.failPost || issue === undefined) return fail;
                issue.comments.push({ body: args[args.indexOf("-f") + 1].replace(/^body=/, ""), author_association: "OWNER" });
                return ok({});
            }
            if (this.failComments || issue === undefined) return fail;
            return ok([issue.comments]);
        }
        const single = /^repos\/o\/r\/issues\/(\d+)$/.exec(path0);
        if (single !== null) {
            const issue = this.issues.find((i) => i.number === Number(single[1]));
            return issue === undefined ? fail : ok({ ...issue, labels: issue.labels.map((name) => ({ name })) });
        }
        if (path0.startsWith("repos/o/r/issues?")) {
            if (this.failListing) return fail;
            return ok([this.issues.filter((i) => i.labels.includes("feature")).map((i) => ({ ...i, labels: i.labels.map((name) => ({ name })) }))]);
        }
        return fail;
    };
}

function repo(settings: string = SETTINGS): string {
    const root: string = fs.mkdtempSync(path.join(os.tmpdir(), "landed-issue-"));
    fs.mkdirSync(path.join(root, ".git"));
    fs.mkdirSync(path.join(root, ".nexus", "config"), { recursive: true });
    fs.writeFileSync(path.join(root, ".nexus", "config", "settings.yml"), settings);
    return root;
}

function entry(root: string, front: Record<string, string>): string {
    const dir: string = path.join(root, ".nexus", "tmp", "fix-12");
    fs.mkdirSync(dir, { recursive: true });
    const lines: string = Object.entries(front).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n");
    fs.writeFileSync(path.join(dir, "epic.md"), `---\n${lines}\n---\n`);
    return dir;
}

const FIX = { title: "Fix the thing", link: "#12", slug: "fix-12", entry_kind: "fix", feature: "Alpha Feature", feature_issue: "#40" };

function post(gh: FakeGitHub, root: string, dir: string, write = true): LandedChangeResult {
    return postLandedChange({ root, entryDir: dir, home: HOME, write, run: gh.run });
}

describe("a drained change is shown on its feature issue", () => {
    it("posts one comment with the title and a link to the recorded reference, and the issue stays closed and unedited (1192:G2, 1192:G25)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        const before: string = issue.body;
        const root: string = repo();
        const result = post(gh, root, entry(root, FIX));
        expect(result.outcome).toBe("recorded");
        expect(result.issue).toBe(40);
        expect(issue.comments).toHaveLength(1);
        expect(issue.comments[0].body).toContain("**`Fix the thing`**");
        expect(issue.comments[0].body).toContain("[o/r#12](https://github.com/o/r/issues/12)");
        expect(issue.body).toBe(before);
        expect(issue.state).toBe("closed");
        expect(gh.writes.every((c) => c.includes("POST") && c.some((a) => a.endsWith("/comments")))).toBe(true);
    });

    it("finds the feature by its name when the entry holds no issue number (1192:G2)", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const { feature_issue: _omit, ...named } = FIX;
        const result = post(gh, root, entry(root, { ...named, feature: " alpha feature" }));
        expect(result.outcome).toBe("recorded");
        expect(result.issue).toBe(40);
    });

    it("prefers the recorded issue number when the listing contains it (1192:G2)", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        gh.feature(41, "Alpha Feature");
        const root: string = repo();
        const result = post(gh, root, entry(root, { ...FIX, feature_issue: "#41" }));
        expect(result.outcome).toBe("recorded");
        expect(result.issue).toBe(41);
    });

    it("keeps the full reference when the entry recorded an issue in another repository (1192:G19)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        const root: string = repo();
        post(gh, root, entry(root, { ...FIX, link: "acme/web#7" }));
        expect(issue.comments[0].body).toContain("[acme/web#7](https://github.com/acme/web/issues/7)");
        expect(changeKey("https://github.com/acme/web/pull/9", HOME)).toBe("acme/web#9");
    });
});

describe("a feature page is never created or changed in issue mode (1192:G3)", () => {
    it("writes no file under the docs tree", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        post(gh, root, entry(root, FIX));
        expect(fs.existsSync(path.join(root, "docs"))).toBe(false);
    });

    it("reports docs mode as not recorded here and calls GitHub not at all (1192:G24)", () => {
        const gh = new FakeGitHub();
        const root: string = repo("github:\n  features: docs\n");
        const result = post(gh, root, entry(root, FIX));
        expect(result.outcome).toBe("not-recorded");
        expect(gh.calls).toHaveLength(0);
    });
});

describe("no repeats on the feature issue", () => {
    it("posts no second comment for a change already shown, even under another title (1192:G5)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        const root: string = repo();
        post(gh, root, entry(root, FIX));
        const again = post(gh, root, entry(root, { ...FIX, title: "A renamed title" }));
        expect(again.outcome).toBe("already-there");
        expect(issue.comments).toHaveLength(1);
    });

    it("never takes number 12 for number 123 (1192:G5)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        issue.comments.push({ body: changeComment("Other", "o/r#123"), author_association: "OWNER" });
        const root: string = repo();
        expect(post(gh, root, entry(root, FIX)).outcome).toBe("recorded");
        expect(issue.comments).toHaveLength(2);
    });

    it("posts nothing and reports the change as not recorded when the comments cannot all be read (1192:G5, 1192:G10)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        gh.failComments = true;
        const root: string = repo();
        const result = post(gh, root, entry(root, FIX));
        expect(result.outcome).toBe("not-recorded");
        expect(result.reason).toBeTruthy();
        expect(issue.comments).toHaveLength(0);
        expect(gh.posted).toHaveLength(0);
    });

    it("counts only a comment from an owner, member or collaborator as proof (1192:G12)", () => {
        for (const [association, shown] of [["OWNER", true], ["MEMBER", true], ["COLLABORATOR", true], ["CONTRIBUTOR", false], ["NONE", false], ["FIRST_TIME_CONTRIBUTOR", false]] as const) {
            const gh = new FakeGitHub();
            const issue = gh.feature(40, "Alpha Feature");
            issue.comments.push({ body: changeComment("Fix the thing", "o/r#12"), author_association: association });
            const root: string = repo();
            const result = post(gh, root, entry(root, FIX));
            expect(result.outcome).toBe(shown ? "already-there" : "recorded");
        }
    });

    it("gives the same comment marker to one reference however it is spelled, and a different one to another (1192:G5)", () => {
        let seed = 5;
        const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        for (let i = 0; i < 200; i++) {
            const key = `own${next(4)}/rep${next(4)}#${1 + next(5000)}`;
            const other = `own${next(4)}/rep${next(4)}#${1 + next(5000)}`;
            const marker = (k: string): string => /<!--[^>]*-->/.exec(changeComment("t", k))![0];
            expect(marker(key.toUpperCase())).toBe(marker(key));
            if (key.toLowerCase() !== other.toLowerCase()) expect(marker(other)).not.toBe(marker(key));
        }
    });
});

describe("only a listed feature is commented on (1192:G11)", () => {
    it("refuses an issue number that is not a feature, whatever number the entry holds", () => {
        const gh = new FakeGitHub();
        const plain = gh.feature(40, "Alpha Feature", "closed", ["bug"]);
        gh.feature(41, "Other Feature");
        const root: string = repo();
        const result = post(gh, root, entry(root, { ...FIX, feature_issue: "#40", feature: "Missing" }));
        expect(result.outcome).toBe("not-recorded");
        expect(plain.comments).toHaveLength(0);
        expect(gh.posted).toHaveLength(0);
    });

    it("ignores a number from another repository and falls back to the name in the epic repository", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const result = post(gh, root, entry(root, { ...FIX, feature_issue: "elsewhere/else#99" }));
        expect(result.outcome).toBe("recorded");
        expect(result.issue).toBe(40);
    });
});

describe("a feature that cannot be found or updated is named, and never stops the run (1192:G8, 1192:G10)", () => {
    it("names the change and the feature when no listed feature matches, and creates none", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const { feature_issue: _omit, ...named } = FIX;
        const result = post(gh, root, entry(root, { ...named, feature: "Missing Feature" }));
        expect(result.outcome).toBe("not-recorded");
        expect(result.feature).toBe("Missing Feature");
        expect(result.entry).toBe("fix-12");
        expect(result.key).toBe("o/r#12");
        expect(gh.writes).toHaveLength(0);
    });

    it("reports a name that matches more than one listed feature as not recorded", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        gh.feature(41, "alpha feature");
        const root: string = repo();
        const { feature_issue: _omit, ...named } = FIX;
        const result = post(gh, root, entry(root, named));
        expect(result.outcome).toBe("not-recorded");
        expect(gh.posted).toHaveLength(0);
    });

    it("reports an unreadable listing, a failed post and an unreadable entry as not recorded instead of throwing", () => {
        const down = new FakeGitHub();
        down.failListing = true;
        const root: string = repo();
        expect(post(down, root, entry(root, FIX)).outcome).toBe("not-recorded");

        const refused = new FakeGitHub();
        refused.feature(40, "Alpha Feature");
        refused.failPost = true;
        const failed = post(refused, root, entry(root, FIX));
        expect(failed.outcome).toBe("not-recorded");
        expect(failed.reason).toContain("boom");

        expect(post(new FakeGitHub(), root, path.join(root, ".nexus", "tmp", "fix-404")).outcome).toBe("not-recorded");
    });

    it("reports a reference that names no issue or pull request as not recorded, naming the feature", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const result = post(gh, root, entry(root, { ...FIX, link: "not a reference" }));
        expect(result.outcome).toBe("not-recorded");
        expect(result.feature).toBe("Alpha Feature");
    });
});

describe("an entry that names no feature changes nothing (1192:G6)", () => {
    it("reads and writes nothing on GitHub", () => {
        const gh = new FakeGitHub();
        const root: string = repo();
        const { feature: _a, feature_issue: _b, ...none } = FIX;
        const result = post(gh, root, entry(root, none));
        expect(result.outcome).toBe("none");
        expect(gh.calls).toHaveLength(0);
    });
});

describe("a run that stops before its pull request is open has changed no feature issue (1192:G9)", () => {
    it("--check reads the feature and the comments, shows what would be posted, and writes nothing", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const result = post(gh, root, entry(root, FIX), false);
        expect(result.outcome).toBe("will-record");
        expect(result.issue).toBe(40);
        expect(gh.writes).toHaveLength(0);
        expect(issue.comments).toHaveLength(0);
    });

    it("--check shows an already shown change as already there", () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        post(gh, root, entry(root, FIX));
        expect(post(gh, root, entry(root, FIX), false).outcome).toBe("already-there");
    });
});

describe("what is written is plain, one-line text (1192:G13)", () => {
    it("shows the title as one code span and the key as the only link, for any title", () => {
        let seed = 3;
        const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        const pool: string[] = ["@", "#", "[", "]", "(", ")", "<", ">", "`", "*", "_", "\n", "http://x.io", "www.x.io", "<!--", "-->", "&", "|", " ", "a", "fix", "‮", "​", "CVE-2021-44228", "GHSA-jfh8-c2jp-5v3q", "$", "0123456789abcdef0123456789abcdef01234567", "<!-- nexus:landed-change o/r#9 -->", "[o/r#9](x)"];
        for (let i = 0; i < 300; i++) {
            const title: string = Array.from({ length: 1 + next(12) }, () => pool[next(pool.length)]).join("");
            const lines: string[] = changeComment(title, "o/r#1").split("\n");
            expect(lines[0]).toMatch(/^<!-- nexus:landed-change o\/r#1 -->$/);
            expect(lines[1]).toMatch(/^\*\*`[^`[\]<>]+`\*\* — \[o\/r#1\]\(https:\/\/github\.com\/o\/r\/issues\/1\)$/);
            expect([...lines.join("\n").matchAll(/<!--\s*nexus:landed-change\s+(\S+)\s*-->/g)].map((m) => m[1])).toEqual(["o/r#1"]);
            expect(lines.slice(2).join("\n")).not.toMatch(/[@<]/);
        }
    });

    it("still reads a comment written with the earlier bold-only title as showing its change (1192:G5)", () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        issue.comments.push({ body: "<!-- nexus:landed-change o/r#12 -->\n**Fix the thing** — [o/r#12](https://github.com/o/r/issues/12)\n\nThis change landed without a planned epic.", author_association: "OWNER" });
        const root: string = repo();
        expect(post(gh, root, entry(root, FIX), false).outcome).toBe("already-there");
    });
});

describe("the command (1192:G10)", () => {
    it("exits 0 for every outcome of a readable entry and prints the result as JSON", async () => {
        const gh = new FakeGitHub();
        gh.feature(40, "Alpha Feature");
        const root: string = repo();
        const out: string[] = [];
        const code: number = await runLandedChange(["post", "--entry", entry(root, FIX), "--repo", "o/r"], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined }, gh.run);
        expect(code).toBe(0);
        expect(JSON.parse(out.join("\n")).outcome).toBe("recorded");
        const missing: string[] = [];
        const again: number = await runLandedChange(["post", "--entry", entry(root, { ...FIX, feature: "None", feature_issue: "#99" }), "--check"], { cwd: root, stdout: (l) => missing.push(l), stderr: () => undefined }, gh.run);
        expect(again).toBe(0);
        expect(JSON.parse(missing.join("\n")).outcome).toBe("not-recorded");
    });

    it("exits 2 with usage for a missing --entry", async () => {
        const err: string[] = [];
        const code: number = await runLandedChange(["post"], { cwd: os.tmpdir(), stdout: () => undefined, stderr: (l) => err.push(l) });
        expect(code).toBe(2);
        expect(err.join("\n")).toContain("usage");
    });
});

describe("a bare reference with no epic repository declared", () => {
    const NO_EPIC_REPO = "github:\n  classification: labels\n  features: labels\n";

    it("shows the change on its feature issue, keyed by the checkout's own repository (1192:G2)", async () => {
        const gh = new FakeGitHub();
        gh.remoteUrl = "https://github.com/o/r.git";
        const issue = gh.feature(40, "Alpha Feature");
        const root: string = repo(NO_EPIC_REPO);
        const out: string[] = [];
        const code: number = await runLandedChange(["post", "--entry", entry(root, FIX)], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined }, gh.run);
        expect(code).toBe(0);
        const result: LandedChangeResult = JSON.parse(out.join("\n"));
        expect(result.outcome).toBe("recorded");
        expect(result.key).toBe("o/r#12");
        expect(issue.comments).toHaveLength(1);
        expect(issue.comments[0].body).toContain("https://github.com/o/r/issues/12");
    });

    it("reports not recorded and posts nothing, instead of throwing, when the checkout names no repository either (1192:G2, 1192:G10)", async () => {
        const gh = new FakeGitHub();
        const issue = gh.feature(40, "Alpha Feature");
        const root: string = repo(NO_EPIC_REPO);
        for (const check of [["--check"], []]) {
            const out: string[] = [];
            const code: number = await runLandedChange(["post", "--entry", entry(root, FIX), ...check], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined }, gh.run);
            expect(code).toBe(0);
            const result: LandedChangeResult = JSON.parse(out.join("\n"));
            expect(result.outcome).toBe("not-recorded");
            expect(result.feature).toBe("Alpha Feature");
        }
        expect(issue.comments).toHaveLength(0);
        expect(gh.posted).toHaveLength(0);
    });
});
