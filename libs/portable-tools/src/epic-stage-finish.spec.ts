/**
 * The `/nxs.epic` stage offers to finish a partly filed run in a new session (epic #1310, story
 * #1319, decision record #1399). The offer is stated in the instructions and the finishing is the
 * command's, so each guarantee is pinned on what the run is told to do and, where the command carries
 * it, on what the command does when it is run that way.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type Created, type DraftStory, FAIL, type Outcome, type Platform, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";
import { parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (relative: string): string => fs.readFileSync(path.join(REPO_ROOT, relative), "utf8");
const STAGE: string = read("components/commands/nxs.epic.md");

const flat = (text: string): string => text.replace(/\s+/g, " ");

function part(from: string, to: string): string {
    const start: number = STAGE.indexOf(from);
    const end: number = STAGE.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return STAGE.slice(start, end);
}

const START: string = flat(part("1. **Resume check.**", "**Recovering asset state on resume.**"));
const FINISHING: string = flat(part("### Finishing a partly filed run", "## Phase 1 — Establish the run folder"));
const FOLDER: string = flat(part("## Phase 1 — Establish the run folder", "## Resolve the feature"));
const REPORT: string = flat(part("## Phase 7 — Report completion", "## Epic document structure"));

const STORIES: DraftStory[] = [{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"] }, { title: "Gamma" }];
const ALL: string[] = ["Demo epic", "Alpha", "Beta", "Gamma"];

const titles = (gh: Platform): string[] => gh.created.map((made: Created) => made.title);

/** The checking call the stage makes at the start of a session: the draft and no numbers. */
const check = (run: Run, gh: Platform): Outcome => file(run, gh, ["--draft", run.draft, "--stop-before-filing"]);

/** The three things that make a folder a partly filed run, as the stage reads them. */
function signs(run: Run): boolean[] {
    const linked = (name: string): boolean => {
        const found: string = path.join(run.runDir, name);
        return fs.existsSync(found) && /^link:/m.test(fs.readFileSync(found, "utf8"));
    };
    const record: string = path.join(run.runDir, "epic-filing.json");
    const written: boolean = fs.existsSync(record) && (JSON.parse(fs.readFileSync(record, "utf8")) as { written: boolean }).written;
    return [linked("epic.md"), linked("epic.filing.md"), written];
}

/** Every file of the run folder, by its path inside it. */
function contents(run: Run): Record<string, string> {
    const names: string[] = fs.readdirSync(run.runDir, { recursive: true }) as string[];
    return Object.fromEntries(names.filter((name: string) => fs.statSync(path.join(run.runDir, name)).isFile()).map((name: string) => [name, fs.readFileSync(path.join(run.runDir, name), "utf8")]));
}

/** The draft, the approved text and the issue numbers the folder records. An empty ledger records none. */
function recorded(run: Run): Record<string, string> {
    return Object.fromEntries(Object.entries(contents(run)).filter(([name, text]) => !(name.endsWith(".nxs-created.json") && text.trim() === "{}") && !name.includes("STORY-")));
}

/** A run whose first session stopped when the create of `title` failed, on a platform that works again. */
function stoppedAt(title: string, promote?: string): { run: Run; gh: Platform; first: Outcome } {
    let broken = true;
    const run: Run = checkout(draftText(STORIES));
    const gh: Platform = platform((args: string[]) => (broken && args[1] === "create" && args.includes(title) ? FAIL() : undefined));
    if (promote !== undefined) gh.issues[promote] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
    const first: Outcome = file(run, gh, ["--draft", run.draft, ...(promote === undefined ? [] : ["--promote", promote])]);
    broken = false;
    return { run, gh, first };
}

/** A run the stage as it was left half filed: epic #5 and its first story, with no filing record. */
function olderRun(inputs: Record<string, unknown> = {}): { run: Run; gh: Platform } {
    const run: Run = checkout(draftText(STORIES, { frontmatter: { link: '"#5"' } }), {
        run: { ".nxs-created.json": JSON.stringify({ "5.01": { number: "90", title: "Alpha" } }), "epic-file.inputs.json": JSON.stringify(inputs) },
        files: { ".nexus/config/issue-labels.yaml": "labels:\n  - name: chore\n" },
    });
    const gh: Platform = platform();
    gh.issues["5"] = { title: "Demo epic", labels: ["epic"], type: null, parent: null };
    gh.issues["90"] = { title: "Alpha", labels: ["story"], type: null, parent: "5" };
    return { run, gh };
}

/** End the first session just before platform call `at`. Returns false when it made fewer calls. */
function killedAt(run: Run, gh: Platform, at: number): boolean {
    const saved: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-finish-"));
    const runner = gh.env.filer.runnerFor(run.root);
    let calls = 0;
    let dead = false;
    const dying = (args: string[]) => {
        if (!dead && calls++ === at) {
            dead = true;
            fs.cpSync(run.runDir, saved, { recursive: true });
        }
        return dead ? FAIL("the process is gone") : runner(args);
    };
    file(run, { ...gh, env: { filer: { ...gh.env.filer, runnerFor: () => dying }, epic: { ...gh.env.epic, runnerFor: () => dying } } });
    if (dead) {
        fs.rmSync(run.runDir, { recursive: true, force: true });
        fs.cpSync(saved, run.runDir, { recursive: true });
    }
    return dead;
}

describe("the start of a session", () => {
    it("names each partly filed run, its epic and what remains, and asks before it creates anything (1310:G15)", () => {
        expect(START).toMatch(/before anything is created/);
        expect(START).toMatch(/nexus epic-file --stop-before-filing --draft "<path>\/epic\.md"/);
        expect(START).toMatch(/its epic issue.*`remaining` step/);
        expect(START).toMatch(/\*\*one question\*\*/);
        expect(START).toMatch(/only partly filed runs \| `finish`, `new`/);
        expect(START).toMatch(/only unfiled drafts \| `resume`, `new`/);
        expect(START).toMatch(/both \| `finish`, `resume`, `new`/);
        expect(START).toMatch(/list every run above the question/);

        const { run, gh } = stoppedAt("Beta");
        const before: number = gh.writes().length;
        const { result }: Outcome = check(run, gh);

        expect(result.epic?.issue).toBe("#100");
        expect(result.remaining.join("\n")).toContain("Beta");
        expect(gh.writes()).toHaveLength(before);
    });

    it("property: after a stop before any platform call, a folder that wrote to GitHub shows a sign of it (1310:G16)", { timeout: 60000 }, () => {
        expect(START).toMatch(/the draft's frontmatter has a `link`/);
        expect(START).toMatch(/`epic\.filing\.md` records a `link` the draft does not have/);
        expect(START).toMatch(/`epic-filing\.json` says `"written": true`/);
        for (let at = 0; ; at++) {
            const run: Run = checkout(draftText(STORIES));
            const gh: Platform = platform();
            if (!killedAt(run, gh, at)) break;
            if (gh.writes().length > 0) expect(signs(run), `killed before call ${at}`).toContain(true);
        }
    });

    it("offers the finish, not a second approval, to a run stopped before its epic number was saved (1310:G16)", () => {
        const { run, gh } = stoppedAt("Demo epic");
        const record: string = path.join(run.runDir, "epic-filing.json");
        fs.writeFileSync(record, JSON.stringify({ ...(JSON.parse(fs.readFileSync(record, "utf8")) as object), written: true }));

        expect(signs(run)).toEqual([false, false, true]);
        expect(check(run, gh).result.remaining.join("\n")).toContain("epic");
    });

    it("looks for the run of a typed number before it judges the unplanned label (1310:G19)", () => {
        expect(START).toMatch(/before step 3 judges the unplanned label/);
        expect(START).toMatch(/matches when its epic is that issue, or the `promote` of its `epic-filing\.json` is/);
        expect(START).toMatch(/`new`[^.]*already promoted[^.]*already planned/);

        const { run, gh } = stoppedAt("Beta", "42");
        expect(gh.issues["42"].labels).not.toContain("needs-refinement");
        const record = JSON.parse(fs.readFileSync(path.join(run.runDir, "epic-filing.json"), "utf8")) as { promote: string };

        expect(record.promote).toBe("42");
        expect(check(run, gh).result.epic?.issue).toBe("#42");
        expect(file(run, gh).result.completion).toBe("complete");
        expect(titles(gh)).not.toContain("Demo epic");
    });

    it("changes no unfiled draft before the lead answers (1310:G20)", () => {
        expect(START).toMatch(/Never make it on an unfiled draft/);
        expect(START).toMatch(/Change nothing else in any run folder before the lead answers/);
    });

    it("keeps the offer to resume an unfiled draft, which still leads to the digest (1310:G38)", () => {
        expect(START).toMatch(/`resume` → set `RUN_DIR`.*skip to Phase 5/);
        expect(START).toMatch(/`--resume` skips the question only when exactly one run can be continued and it is an unfiled draft/);
    });
});

describe("the answer new", () => {
    it("gives the new run a folder that no listed run holds, partly filed or unfiled (1310:G21, 1310:G22)", () => {
        expect(FOLDER).toMatch(/a run listed in Phase 0, partly filed or an unfiled draft, holds `nxs-epic-\$\{RUN_NAME\}`.*add `-2`.*not in use/);
        expect(FOLDER).toMatch(/A new run never uses the folder of a listed run/);
    });

    it("property: however far the first session got, looking changes no draft, approved text or issue number (1310:G22)", { timeout: 60000 }, () => {
        expect(START).toMatch(/Leave each listed folder as it is/);
        for (const title of ALL) {
            const { run, gh } = stoppedAt(title);
            if (!signs(run).includes(true)) continue;
            const before: Record<string, string> = recorded(run);

            check(run, gh);
            check(run, gh);

            expect(recorded(run), title).toEqual(before);
        }
    });

    it("leaves an older-stage run's draft and recorded numbers as they were, and it can still be finished (1310:G22)", () => {
        const { run, gh } = olderRun();
        const before: Record<string, string> = contents(run);

        check(run, gh);

        const after: Record<string, string> = contents(run);
        for (const name of Object.keys(before)) expect(after[name], name).toBe(before[name]);
        expect(file(run, gh).result.completion).toBe("complete");
    });
});

describe("the answer finish", () => {
    it("is the consent to write, so nothing is written before it and no approval is asked after it (1310:G11, 1310:G17)", () => {
        expect(FINISHING).toMatch(/`finish` is the lead's consent/);
        expect(FINISHING).toMatch(/Ask no approval question/);
        expect(flat(part("## Phase 6 — File the epic", "## Phase 7 — Report completion"))).toMatch(/In a finished run, the answer `finish` stands for it/);
    });

    it("property: after a stop before any platform call, finishing creates each missing issue once (1310:G17)", { timeout: 60000 }, () => {
        for (let at = 0; ; at++) {
            const run: Run = checkout(draftText(STORIES));
            const gh: Platform = platform();
            if (!killedAt(run, gh, at)) break;
            if (!signs(run).includes(true)) continue;

            check(run, gh);
            const { result }: Outcome = file(run, gh);

            expect(result.completion, `killed before call ${at}: ${JSON.stringify(result)}`).toBe("complete");
            expect([...titles(gh)].sort()).toEqual([...ALL].sort());
            expect(fs.existsSync(run.runDir)).toBe(false);
        }
    });

    it("says which issues this session filed and which an earlier one filed (1310:G18)", () => {
        expect(REPORT).toMatch(/finishing a run.*this session filed it \(`created` is `this-call`\).*earlier one filed it \(`earlier`\)/);

        const { run, gh } = stoppedAt("Beta");
        check(run, gh);
        const { result }: Outcome = file(run, gh);

        expect(result.epic?.created).toBe("earlier");
        expect(Object.fromEntries(result.stories.map((story) => [story.title, story.created]))).toEqual({ Alpha: "earlier", Gamma: "earlier", Beta: "this-call" });
    });

    it("reports the finished run from the command's result (1310:G13)", () => {
        expect(FINISHING).toMatch(/Phase 6 steps 4 and 5, then Phase 7/);

        const { run, gh } = stoppedAt("Beta");
        const { result }: Outcome = file(run, gh);

        expect(result.stories.map((story) => story.title).sort()).toEqual(["Alpha", "Beta", "Gamma"]);
        expect(result.sequence).toHaveLength(3);
    });

    it("keeps the run folder of a finish that stops again, and names what remains (1310:G14)", () => {
        const run: Run = checkout(draftText(STORIES));
        const gh: Platform = platform((args: string[]) => (args[1] === "create" && args.includes("Beta") ? FAIL() : undefined));
        file(run, gh);

        const { result }: Outcome = file(run, gh);

        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toContain("Beta");
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("files a missing story of an older-stage run with the labels the stage wrote for it (1310:G23)", () => {
        expect(FINISHING).toMatch(/`labels` for each story without an issue/);
        expect(FINISHING).toMatch(/`decisions`.*`gist-epic\.md`.*`source\.md`/);
        const { run, gh } = olderRun({ labels: { Beta: ["chore"] } });

        const { result }: Outcome = file(run, gh);

        expect(result.completion, JSON.stringify(result)).toBe("complete");
        expect(titles(gh)).toEqual(["Beta", "Gamma"]);
        expect(gh.created.find((made: Created) => made.title === "Beta")?.labels).toContain("chore");
    });
});

describe("the release", () => {
    it("says a partly filed run can now be finished (1310:G37)", () => {
        const entry: ReleaseEntry | undefined = parseChangelog(read("CHANGELOG.md")).find((one: ReleaseEntry) => one.version === "1.60.0");
        expect(flat(JSON.stringify(entry?.items ?? []))).toMatch(/offers to finish/);
    });
});
