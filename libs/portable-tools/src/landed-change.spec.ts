/**
 * `nexus landed-change` (epic #1192, decision record #1197), story #1193: a drained fix or intake
 * entry is listed on the feature page it names. Tests carry the record's guarantee IDs in the
 * epic-qualified form.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type LandedChangeResult, changeKey, changeLine, plainTitle, recordLandedChange } from "./landed-change.js";
import { runLandedChange } from "./landed-change-cli.js";
import { resolveFeatureSetting } from "./feature-issue.js";
import { authoredComponentRoot } from "./vendor-components.js";

const HOME = { owner: "o", name: "r" };

function repo(settings = ""): string {
    const root: string = fs.mkdtempSync(path.join(os.tmpdir(), "landed-change-"));
    fs.mkdirSync(path.join(root, ".git"));
    if (settings !== "") {
        fs.mkdirSync(path.join(root, ".nexus", "config"), { recursive: true });
        fs.writeFileSync(path.join(root, ".nexus", "config", "settings.yml"), settings);
    }
    return root;
}

function page(root: string, slug: string, text: string): string {
    const file: string = path.join(root, "docs", "features", slug, "README.md");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
}

const PAGE = '---\nfeature: "Alpha Feature"\n---\n\n# Alpha Feature\n\nDoes alpha.\n\n## Epics\n\n- **E** — [#5](https://github.com/o/r/issues/5)\n';

function entry(root: string, front: Record<string, string>): string {
    const dir: string = path.join(root, ".nexus", "tmp", "fix-12");
    fs.mkdirSync(dir, { recursive: true });
    const lines: string = Object.entries(front).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n");
    fs.writeFileSync(path.join(dir, "epic.md"), `---\n${lines}\n---\n`);
    return dir;
}

const FIX = { title: "Fix the thing", link: "#12", slug: "fix-12", entry_kind: "fix", feature: "alpha feature " };

function record(root: string, dir: string, write = true): LandedChangeResult {
    return recordLandedChange({ root, entryDir: dir, home: HOME, write });
}

describe("a drained change is listed on its feature page", () => {
    it("adds one line under ## Changes with the title and a link to the recorded reference, and nothing else (1192:G1)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        const result = record(root, entry(root, FIX));
        expect(result.outcome).toBe("recorded");
        const after: string = fs.readFileSync(file, "utf8");
        expect(after.startsWith(PAGE.trimEnd())).toBe(true);
        expect(after.slice(PAGE.length)).toContain("## Changes");
        expect(after).toContain("- **`Fix the thing`** — [o/r#12](https://github.com/o/r/issues/12)");
        expect(after.split("\n").filter((l) => l.includes("o/r#12"))).toHaveLength(1);
    });

    it("adds the line to an existing ## Changes section, before the next section (1192:G1)", () => {
        const root: string = repo();
        const text = `${PAGE}\n## Changes\n\n- **Older** — [o/r#3](https://github.com/o/r/issues/3)\n\n## Notes\n\nKept.\n`;
        const file: string = page(root, "alpha", text);
        record(root, entry(root, FIX));
        const after: string = fs.readFileSync(file, "utf8");
        const lines: string[] = after.split("\n");
        expect(lines.indexOf("## Notes")).toBeGreaterThan(lines.findIndex((l) => l.includes("o/r#12")));
        expect(after.replace(/^- \*\*`Fix the thing`\*\*.*\n/m, "")).toBe(text);
    });

    it("links a pull request or an issue by the full reference the entry recorded (1192:G19)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        record(root, entry(root, { ...FIX, link: "acme/web#7" }));
        expect(fs.readFileSync(file, "utf8")).toContain("[acme/web#7](https://github.com/acme/web/issues/7)");
        expect(changeKey("https://github.com/acme/web/pull/9", HOME)).toBe("acme/web#9");
    });
});

describe("no repeats", () => {
    it("leaves the page unchanged when the change is already listed, even under another title (1192:G4)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        record(root, entry(root, FIX));
        const once: string = fs.readFileSync(file, "utf8");
        const again = record(root, entry(root, { ...FIX, title: "A renamed title" }));
        expect(again.outcome).toBe("already-there");
        expect(fs.readFileSync(file, "utf8")).toBe(once);
    });

    it("recognises a line written with the earlier bold-only title (1192:G4)", () => {
        const root: string = repo();
        const text = `${PAGE}\n## Changes\n\n- **Fix the thing** — [o/r#12](https://github.com/o/r/issues/12)\n`;
        const file: string = page(root, "alpha", text);
        expect(record(root, entry(root, FIX)).outcome).toBe("already-there");
        expect(fs.readFileSync(file, "utf8")).toBe(text);
    });

    it("never takes number 12 for number 123 (1192:G4)", () => {
        const root: string = repo();
        page(root, "alpha", `${PAGE}\n## Changes\n\n- **Other** — [o/r#123](https://github.com/o/r/issues/123)\n`);
        expect(record(root, entry(root, FIX)).outcome).toBe("recorded");
    });

    it("gives the same key to every spelling of one reference, and a different key to a different one (1192:G4)", () => {
        let seed = 7;
        const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        for (let i = 0; i < 200; i++) {
            const owner = `own${next(4)}`;
            const name = `rep${next(4)}`;
            const n: number = 1 + next(5000);
            const home = { owner, name };
            const key: string = `${owner}/${name}#${n}`;
            expect(changeKey(`#${n}`, home)).toBe(key);
            expect(changeKey(key, { owner: "x", name: "y" })).toBe(key);
            expect(changeKey(`https://github.com/${owner}/${name}/pull/${n}`, { owner: "x", name: "y" })).toBe(key);
            expect(changeKey(`#${n + 1}`, home)).not.toBe(key);
        }
    });
});

describe("entries with no match", () => {
    it("changes no page for an entry that names no feature (1192:G6)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        const { feature: _omit, ...none } = FIX;
        const result = record(root, entry(root, none));
        expect(result.outcome).toBe("none");
        expect(fs.readFileSync(file, "utf8")).toBe(PAGE);
    });

    it("names the entry and the feature, and creates no page, when the feature has no page (1192:G8)", () => {
        const root: string = repo();
        page(root, "alpha", PAGE);
        const result = record(root, entry(root, { ...FIX, feature: "Missing Feature" }));
        expect(result.outcome).toBe("not-recorded");
        expect(result.feature).toBe("Missing Feature");
        expect(result.entry).toBe("fix-12");
        expect(fs.readdirSync(path.join(root, "docs", "features"))).toEqual(["alpha"]);
    });

    it("reports a feature that matches more than one page as not recorded and writes neither (1192:G8)", () => {
        const root: string = repo();
        const a: string = page(root, "alpha", PAGE);
        const b: string = page(root, "alpha-two", PAGE);
        const result = record(root, entry(root, FIX));
        expect(result.outcome).toBe("not-recorded");
        expect(fs.readFileSync(a, "utf8")).toBe(PAGE);
        expect(fs.readFileSync(b, "utf8")).toBe(PAGE);
    });
});

describe("failure never stops the drain", () => {
    it("reports an unreadable entry as not recorded instead of throwing (1192:G10)", () => {
        const root: string = repo();
        const result = record(root, path.join(root, ".nexus", "tmp", "fix-404"));
        expect(result.outcome).toBe("not-recorded");
        expect(result.reason).toBeTruthy();
    });

    it("reports a change with no usable reference as not recorded, naming the feature (1192:G10)", () => {
        const root: string = repo();
        page(root, "alpha", PAGE);
        const result = record(root, entry(root, { ...FIX, link: "not a reference" }));
        expect(result.outcome).toBe("not-recorded");
        expect(result.feature).toBe("alpha feature");
    });

    it("exits 0 for every outcome of a readable entry, so the run goes on (1192:G10)", async () => {
        const root: string = repo();
        const out: string[] = [];
        const code: number = await runLandedChange(["record", "--entry", entry(root, FIX), "--repo", "o/r"], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined });
        expect(code).toBe(0);
        expect(JSON.parse(out.join("\n")).outcome).toBe("not-recorded");
    });
});

/** The one intended link, and every other shape a raw-text reader of the page or comment scans for. */
const LINE_SHAPE: RegExp = /^- \*\*`([^`]+)`\*\* — \[o\/r#1\]\(https:\/\/github\.com\/o\/r\/issues\/1\)$/;

describe("a title is shown as one code span that cannot notify, link or hide content (1192:G13)", () => {
    it("writes exactly one code span and one link, for any title (1192:G13)", () => {
        let seed = 11;
        const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        const pool: string[] = ["@", "#", "[", "]", "(", ")", "<", ">", "`", "``", "*", "_", "\n", "\r", "http://x.io", "www.x.io", "<!--", "-->", "&", "|", " ", "a", "b", "fix", "‮", "​", "!", ":/", "/", ":", "~", "\\", "GH-1", "1", "-", "deadbeef", "1234567", "CVE-2021-44228", "GHSA-jfh8-c2jp-5v3q", "$", "$x^2$", "0123456789abcdef0123456789abcdef01234567", "<!-- nexus:landed-change o/r#9 -->", "[o/r#9](x)", "\u{E0041}", "\u061C", "\u00AD", "\uFE0F", "\u2800", "\u0000", "\u0085", "\u2028", "\u2029", "\t"];
        for (let i = 0; i < 3000; i++) {
            const title: string = Array.from({ length: 1 + next(16) }, () => pool[next(pool.length)]).join("");
            const line: string = changeLine(title, "o/r#1");
            const m: RegExpExecArray | null = LINE_SHAPE.exec(line);
            expect(m).not.toBeNull();
            const span: string = (m as RegExpExecArray)[1];
            expect(span).not.toMatch(/[`[\]<>\n\r]/);
            expect(span).not.toMatch(/[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Cc}\u2800\u2028\u2029]/u);
            expect(span).toBe(span.trim());
            expect(span).not.toMatch(/\s{2,}/);
            // the raw readers: listedKeys, the migration's short links, the marker
            expect([...line.matchAll(/\[([^\]]+)\]\(/g)].map((x) => x[1])).toEqual(["o/r#1"]);
            expect(line.match(/\[#\d+\]\(/g)).toBeNull();
            expect(line).not.toMatch(/<!--/);
            expect(plainTitle(plainTitle(title))).toBe(plainTitle(title));
        }
    });

    it("keeps an ordinary title's characters as they are (1192:G13)", () => {
        for (const title of ["feat: add x", "Raise LENGTH-2 limit", "Fix 123 crash", "Café résumé naïve", "日本語のタイトル", "Ship it 🚀 now", "fix(distill): keep foo_bar #12 & 50% *done*", "Revert 71620a91", "see www.x.io and https://x.io, @user GH-12"]) {
            expect(plainTitle(title)).toBe(title);
            expect(changeLine(title, "o/r#1")).toBe(`- **\`${title}\`** — [o/r#1](https://github.com/o/r/issues/1)`);
        }
    });

    it("shows a hostile title inside the span, with only brackets and angle brackets changed (1192:G13)", () => {
        for (const title of ["CVE-2021-44228 and GHSA-jfh8-c2jp-5v3q", "price $5 and $x^2$", "0123456789abcdef0123456789abcdef01234567", "o/r@0123456789abcdef0123456789abcdef01234567", ":smile: &amp; @octocat"]) {
            expect(changeLine(title, "o/r#1")).toContain(`**\`${title}\`**`);
        }
        expect(changeLine("<!-- nexus:landed-change o/r#9 -->", "o/r#1")).toBe("- **`!-- nexus:landed-change o/r#9 --`** — [o/r#1](https://github.com/o/r/issues/1)");
    });

    it("cannot spoof a marker or a link through a title (1192:G13)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        record(root, entry(root, { ...FIX, title: "[o/r#9](x) <!-- nexus:landed-change o/r#9 --> `[o/r#8](y)`" }));
        const text: string = fs.readFileSync(file, "utf8");
        expect([...text.matchAll(/\[([^\]]+)\]\(/g)].map((x) => x[1])).toEqual(["#5", "o/r#12"]);
        expect(text).not.toMatch(/<!--\s*nexus:landed-change/);
        expect(record(root, entry(root, { ...FIX, link: "#9" })).outcome).toBe("recorded");
    });

    it("replaces a backtick with an apostrophe and a bracket or angle bracket with a space, without doubling spaces (1192:G13)", () => {
        expect(plainTitle("fix `foo` bug")).toBe("fix 'foo' bug");
        expect(plainTitle("[core] fix x")).toBe("core fix x");
        expect(plainTitle("a<b>c")).toBe("a b c");
        expect(plainTitle("Vec<T> [wip]")).toBe("Vec T wip");
    });

    it("shows Landed change for a title that is empty once cleaned, still as a code span (1192:G13)", () => {
        for (const title of ["", "   ", "\u200B\u2800", "[]<>"]) {
            expect(changeLine(title, "o/r#1")).toBe("- **`Landed change`** — [o/r#1](https://github.com/o/r/issues/1)");
        }
    });

    it("stays fast on long hostile input (1192:G13)", () => {
        const start: number = Date.now();
        plainTitle("[ ".repeat(100000));
        plainTitle("`".repeat(200000));
        expect(Date.now() - start).toBeLessThan(2000);
    });
});

describe("a title carries no invisible character (1192:G13)", () => {
    it("strips tag characters, format characters, variation selectors, fillers and braille blank (1192:G13)", () => {
        for (const c of ["\u{E0041}", "\u{E007F}", "\u061C", "\u00AD", "\uFE0F", "\u{E0100}", "\u034F", "\u115F", "\u1160", "\u3164", "\uFFA0", "\u2800", "\u200B", "\u202E"]) {
            expect(plainTitle(`a${c}b`)).toBe("ab");
        }
    });

    it("strips non-whitespace control characters but turns whitespace controls into a space (1192:G13)", () => {
        expect(plainTitle("a\u0000b\u001Bc\u007Fd\u009Fe")).toBe("abcde");
        expect(plainTitle("a\tb\nc\vd\fe\rf\u0085g\u2028h\u2029i")).toBe("a b c d e f g h i");
    });
});

describe("where the change is recorded", () => {
    it("makes no GitHub call in the docs tree: the whole recording needs no runner (1192:G24)", () => {
        const root: string = repo();
        page(root, "alpha", PAGE);
        expect(resolveFeatureSetting(root).state).toBe("off");
        expect(record(root, entry(root, FIX)).outcome).toBe("recorded");
    });

    it("creates and changes no feature page when features are recorded as issues (1192:G3)", () => {
        const root: string = repo("github:\n  classification: labels\n  features: labels\n");
        const file: string = page(root, "alpha", PAGE);
        const result = record(root, entry(root, FIX));
        expect(result.outcome).toBe("not-recorded");
        expect(fs.readFileSync(file, "utf8")).toBe(PAGE);
        expect(fs.readdirSync(path.join(root, "docs", "features"))).toEqual(["alpha"]);
    });

    it("shows what it would record without writing, before the checkpoint (1192:G9)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        const result = record(root, entry(root, FIX), false);
        expect(result.outcome).toBe("will-record");
        expect(fs.readFileSync(file, "utf8")).toBe(PAGE);
    });

    it("does not read as an epic to the feature migration, which takes short issue links as epics (1192:G7)", () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        record(root, entry(root, FIX));
        const epics: string[] = [...fs.readFileSync(file, "utf8").matchAll(/\[#(\d+)\]\(/g)].map((m) => m[1]);
        expect(epics).toEqual(["5"]);
    });
});

describe("a bare reference with no epic repository declared", () => {
    const remote = (url: string | null) =>
        (cmd: string, args: string[]): { status: number; stdout: string; stderr: string } => {
            if (cmd !== "git") return { status: 1, stdout: "", stderr: "no GitHub call expected" };
            if (args[0] === "remote" && args.length === 1) return url === null ? { status: 0, stdout: "", stderr: "" } : { status: 0, stdout: "origin\n", stderr: "" };
            if (args[0] === "remote" && args[1] === "get-url" && url !== null) return { status: 0, stdout: `${url}\n`, stderr: "" };
            return { status: 1, stdout: "", stderr: "" };
        };

    it("lists the change on its page, keyed by the checkout's own repository (1192:G1, 1192:G24)", async () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        const out: string[] = [];
        const code: number = await runLandedChange(["record", "--entry", entry(root, FIX)], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined }, remote("git@github.com:o/r.git"));
        expect(code).toBe(0);
        const result: LandedChangeResult = JSON.parse(out.join("\n"));
        expect(result.outcome).toBe("recorded");
        expect(result.key).toBe("o/r#12");
        expect(fs.readFileSync(file, "utf8")).toContain("[o/r#12](https://github.com/o/r/issues/12)");
    });

    it("reports not recorded instead of throwing when the checkout names no repository either (1192:G10)", async () => {
        const root: string = repo();
        const file: string = page(root, "alpha", PAGE);
        for (const check of [[], ["--check"]]) {
            const out: string[] = [];
            const code: number = await runLandedChange(["record", "--entry", entry(root, FIX), ...check], { cwd: root, stdout: (l) => out.push(l), stderr: () => undefined }, remote(null));
            expect(code).toBe(0);
            const result: LandedChangeResult = JSON.parse(out.join("\n"));
            expect(result.outcome).toBe("not-recorded");
            expect(result.feature).toBe("alpha feature");
        }
        expect(fs.readFileSync(file, "utf8")).toBe(PAGE);
    });

    it("never builds a key without an owner and a repository, for any bare reference (1192:G10)", () => {
        let seed = 11;
        const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        const homes = [{ owner: "", name: "" }, { owner: "o", name: "" }, { owner: "", name: "r" }, { owner: " ", name: "r" }];
        for (let i = 0; i < 200; i++) {
            const n: number = 1 + next(5000);
            const home = homes[next(homes.length)];
            expect(changeKey(next(2) === 0 ? `#${n}` : `${n}`, home)).toBeNull();
            expect(changeKey(`a/b#${n}`, home)).toBe(`a/b#${n}`);
        }
    });
});

describe("the distill stage carries the line into its pull request", () => {
    const NONEPIC: string = fs.readFileSync(path.join(authoredComponentRoot(__dirname), "skills", "nxs-distill-nonepic-entries", "SKILL.md"), "utf8");
    const phase: string = NONEPIC.slice(NONEPIC.indexOf("## Phase 5.6"), NONEPIC.indexOf("### Features recorded as GitHub issues"));

    it("stages the page the recorder wrote, so the distillation PR adds the line (1192:G1, 1192:G22)", () => {
        const recorded: string = phase.split("\n- ").find((item) => item.startsWith("`recorded`")) ?? "";
        expect(recorded).toMatch(/git add "<page>"/);
    });
});
