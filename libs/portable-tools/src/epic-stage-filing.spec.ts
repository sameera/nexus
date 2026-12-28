/**
 * The `/nxs.epic` stage files an approved draft through `nexus epic-file` (epic #1310, story #1317,
 * decision record #1399). The stage keeps the judgment and the command does the filing, so each
 * guarantee is pinned twice where it can be: on what the instructions tell the run to do, and on what
 * the command does when it is run that way.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { declaredFlags } from "./component-flags";
import { type DraftStory, FAIL, OK, type Outcome, type Platform, REPO, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";
import { DISPATCH_NAMES, VERB_USAGES } from "./nexus-cli";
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

const PHASE_6: string = part("## Phase 6 — File the epic", "## Phase 7 — Report completion");
const APPLYING: string = part("### Applying the approved set", "## Phase 6 — File the epic");
const REPORT: string = flat(part("## Phase 7 — Report completion", "## Epic document structure"));

/** The `nexus epic-file` calls of Phase 6, each as its one joined command line. */
const CALLS: string[] = [...PHASE_6.replace(/\\\n\s*/g, " ").matchAll(/^\s*(nexus epic-file .*)$/gm)].map((found: RegExpMatchArray) => found[1]);
const CHECKING: string = CALLS.find((call: string) => call.includes("--stop-before-filing")) ?? "";
const FILING: string = CALLS.find((call: string) => !call.includes("--stop-before-filing")) ?? "";

const STORIES: DraftStory[] = [{ title: "First" }, { title: "Second", blockedBy: ["First"] }, { title: "Later", unticked: true }];
const INPUTS = "epic-file.inputs.json";
const STUB: Record<string, unknown> = { stub: { line: "Later is unbuilt.", estimate: "S" } };
const inputs = (value: Record<string, unknown>): Record<string, string> => ({ [INPUTS]: JSON.stringify(value) });

/** Run the call the stage names, with the stop it names or without. */
function call(run: Run, gh: Platform, checking: boolean): Outcome {
    const line: string = checking ? CHECKING : FILING;
    return file(run, gh, ["--draft", run.draft, ...(line.includes("--stop-before-filing") ? ["--stop-before-filing"] : [])]);
}

const titles = (gh: Platform): string[] => gh.created.map((made) => made.title);

describe("the stage's two calls", () => {
    it("are a checking call and then a filing call, and neither names a number (1310:G1, 1310:G2)", () => {
        expect(CALLS).toHaveLength(2);
        expect(PHASE_6.indexOf("--stop-before-filing")).toBeLessThan(PHASE_6.lastIndexOf('nexus epic-file --draft "${DRAFT_DIR}/epic.md"'));
        expect(CALLS.join(" ")).not.toContain("--select");
        expect(flat(PHASE_6)).toMatch(/\*\*Make the checking call\*\*, always/);
    });

    it("property: for any ordering, one filing call creates the epic, each story after its blockers, then the stub (1310:G1)", { timeout: 60000 }, () => {
        let seed = 7;
        const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
        for (let round = 0; round < 12; round++) {
            const stories: DraftStory[] = [];
            const count: number = 1 + Math.floor(random() * 4);
            for (let i = 0; i < count; i++) stories.push({ title: `Story number ${i}`, blockedBy: stories.filter(() => random() < 0.4).map((story) => story.title) });
            // The ordering block may list the rows in any order.
            const shuffled: DraftStory[] = [...stories].sort(() => random() - 0.5);
            const run: Run = checkout(draftText([...shuffled, { title: "Later", unticked: true }]), { run: inputs(STUB) });
            const gh: Platform = platform();

            const outcome: Outcome = call(run, gh, false);

            expect(outcome.result.completion, JSON.stringify(outcome.result)).toBe("complete");
            const made: string[] = titles(gh);
            expect(made).toHaveLength(count + 2);
            expect(made[0]).toBe("Demo epic");
            expect(made[made.length - 1]).toBe("Demo epic — deferred scope");
            for (const story of stories) {
                for (const blocker of story.blockedBy ?? []) expect(made.indexOf(blocker)).toBeLessThan(made.indexOf(story.title));
            }
        }
    });

    it("leave GitHub untouched until the filing call, which the lead's approval precedes (1310:G2, 1310:G11)", () => {
        const run: Run = checkout(draftText(STORIES), { run: inputs(STUB) });
        const gh: Platform = platform();

        const checked: Outcome = call(run, gh, true);

        expect(checked.result.ended).toBe("stopped");
        expect(gh.writes()).toEqual([]);
        expect(checked.result.filedSet).toEqual(["First", "Second"]);
        expect(checked.result.leftOut).toEqual(["Later"]);
        expect(STAGE.indexOf(CHECKING.slice(0, 16), STAGE.indexOf("## Phase 6"))).toBeGreaterThan(STAGE.indexOf("**Do NOT create any issue without an explicit approval**"));
        expect(call(run, gh, false).result.completion).toBe("complete");
        expect(titles(gh)).toEqual(["Demo epic", "First", "Second", "Demo epic — deferred scope"]);
    });

    it("derive the complexity and run the epic gate on a changed story set before the first create (1310:G3)", () => {
        const between: string = flat(PHASE_6.slice(PHASE_6.indexOf("--stop-before-filing"), PHASE_6.lastIndexOf("nexus epic-file --draft")));
        expect(between).toMatch(/names left-out stories.*steps 5 and 6 of "Applying the approved set"/);
        expect(flat(APPLYING)).toMatch(/complexity` rollup.*re-run the gate/i);

        const large: DraftStory[] = [{ title: "First" }, { title: "Later", unticked: true }];
        const run: Run = checkout(draftText(large, { frontmatter: { complexity: "XL", complexity_drivers: "[]" } }), { run: inputs(STUB) });
        const gh: Platform = platform();

        expect(call(run, gh, true).result.toSupply.join(" ")).toContain("complexity");
        call(run, gh, false);
        expect(gh.writes()).toEqual([]);
    });

    it("file nothing when the command's filed set is not the approved one (1310:G4)", () => {
        expect(flat(PHASE_6)).toMatch(/`filedSet`[^.]*stories the lead approved.*\*\*file nothing\*\* and say so/);
    });
});

describe("what the stage supplies", () => {
    it("is the labels, the feature's line, the stub's line and estimate and the decisions text (1310:G5)", () => {
        const file_: string = /```json\n([\s\S]*?)```/.exec(PHASE_6)?.[1] ?? "";
        expect(PHASE_6).toContain(`\${DRAFT_DIR}/${INPUTS}`);
        expect(Object.keys(JSON.parse(file_) as object)).toEqual(["labels", "statement", "decisions", "stub"]);
        expect(Object.keys((JSON.parse(file_) as { stub: object }).stub)).toEqual(["line", "estimate"]);
    });

    it("is all a filing needs: the command does the rest (1310:G5)", () => {
        const run: Run = checkout(draftText(STORIES), { run: inputs({ ...STUB, labels: { First: ["chore"] } }), files: { ".nexus/config/issue-labels.yaml": "labels:\n  - name: chore\n" } });
        const gh: Platform = platform();

        const outcome: Outcome = call(run, gh, false);

        expect(outcome.result.completion).toBe("complete");
        expect(gh.created.find((made) => made.title === "First")?.labels).toContain("chore");
        expect(gh.created[gh.created.length - 1]?.body).toContain("Later is unbuilt.");
    });

    it("is the only way the stage touches an issue while filing (1310:G6)", () => {
        expect(flat(PHASE_6)).toMatch(/creates, edits, comments on or closes no issue by any other means/);
        expect(PHASE_6).not.toMatch(/\bgh issue (?:create|edit|comment|close)\b/);
        expect(PHASE_6).not.toMatch(/nexus (?:create-epic|create-story|assets attach)\b/);
    });
});

describe("the reviewer's selection, until the numbers are passed on", () => {
    it("deletes no story, and names the filed ones in the smallest usable version line (1310:G8)", () => {
        expect(flat(APPLYING)).toMatch(/Delete no `### Story` section/);
        expect(flat(APPLYING)).not.toMatch(/Delete the `### Story` section/);
        expect(flat(APPLYING)).toMatch(/`## Smallest Usable Version` line[^.]*filed/);
    });

    it("keeps the reading list the reviewer approved through both calls (1310:G8)", () => {
        const offered: string = JSON.stringify({ listed: [{ page: "first-page", reason: "matched" }], overflow: [] });
        const draft: string = draftText(STORIES, { frontmatter: { concepts: "[]" } });
        const run: Run = checkout(draft, { run: { ...inputs(STUB), "reading-list.json": offered } });
        const removal: string = /^\s*rm -f "\$\{DRAFT_DIR\}\/(reading-list\.json)"$/m.exec(PHASE_6)?.[1] ?? "";
        expect(removal).not.toBe("");
        fs.rmSync(path.join(run.runDir, removal), { force: true });

        call(run, platform(), true);

        expect(fs.readFileSync(run.draft, "utf8")).toContain("concepts: []");
    });
});

describe("separate repositories for epics and stories", () => {
    it("file nothing, name both and keep the run folder (1310:G12, 1310:G6)", () => {
        const run: Run = checkout(draftText(STORIES), { github: { "story-repo": "acme/code" }, run: inputs(STUB) });
        const gh: Platform = platform((args) => (args[0] === "repo" && args[1] === "view" ? OK(`${args[2]?.includes("/") ? args[2] : REPO}\n`) : undefined));

        const outcome: Outcome = call(run, gh, true);

        const reasons: string = outcome.result.refusals.map((refusal) => refusal.reason).join(" ");
        expect(reasons).toContain(REPO);
        expect(reasons).toContain("acme/code");
        expect(reasons).toContain("#1394");
        expect(gh.writes()).toEqual([]);
        expect(fs.existsSync(run.runDir)).toBe(true);
        expect(flat(PHASE_6)).toMatch(/#1394.*both repositories.*\*\*file nothing\*\*.*keep the run folder/);
    });
});

describe("the completion report", () => {
    it.each(["epic", "stories", "sequence", "deferralStub", "noStub", "assets", "remaining"])("takes `%s` from the command's result (1310:G13)", (field: string) => {
        expect(REPORT).toContain(`\`${field}\``);
    });

    it("gets from the result every issue the filing made (1310:G13)", () => {
        const run: Run = checkout(draftText(STORIES), { run: inputs(STUB) });

        const { result }: Outcome = call(run, platform(), false);

        expect(result.epic?.issue).toBe("#100");
        expect(result.stories.map((story) => story.issue)).toEqual(["#101", "#102"]);
        expect(result.sequence).toEqual([{ issue: "#101", blockedBy: [] }, { issue: "#102", blockedBy: ["#101"] }]);
        expect(result.deferralStub?.issue).toBe("#103");
    });

    it("says an incomplete filing is incomplete, names what remains and keeps the run folder (1310:G14)", () => {
        expect(REPORT).toMatch(/`completion` is `incomplete`.*filing is incomplete.*each `remaining` step/);
        const run: Run = checkout(draftText(STORIES), { run: inputs(STUB) });
        const gh: Platform = platform((args) => (args[0] === "issue" && args[1] === "create" && args.includes("Second") ? FAIL() : undefined));

        const { result }: Outcome = call(run, gh, false);

        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join(" ")).toContain("Second");
        expect(fs.existsSync(run.runDir)).toBe(true);
    });
});

describe("discovery mode", () => {
    it("has the command post the decisions comment, which stands on the epic once (1310:G24)", () => {
        expect(flat(PHASE_6)).toMatch(/`decisions`[^.]*discovery mode only.*<!-- nexus:discovery-gists -->/);
        const decisions = "## Decisions this goal hangs on\n\n### A ticket\n\n<!-- nexus:discovery-gists -->";
        const run: Run = checkout(draftText(STORIES), { run: inputs({ ...STUB, decisions }) });
        const gh: Platform = platform();

        call(run, gh, true);
        call(run, gh, false);

        const posted: string[] = (gh.issues["100"]?.comments ?? []).filter((body: string) => body.includes("nexus:discovery-gists"));
        expect(posted).toHaveLength(1);
        expect(posted[0]).toContain("### A ticket");
    });
});

describe("the two sections this epic replaces", () => {
    it.each([
        /nexus create-epic/,
        /nexus create-story/,
        /nexus assets attach/,
        /nexus razor-check --draft "[^"]*" --(?:derive|assert)/,
        /nexus planning-dir remove/,
        /nxs-created\.json/,
        /STORY-<EPIC>/,
        /README\.md/,
        /gh issue (?:view|comment|create)/,
        /deferral_link/,
    ])("leave the deterministic step %s to the command in Phase 6 (1310:G25)", (step: RegExp) => {
        expect(PHASE_6).not.toMatch(step);
    });

    it("are together smaller than the bytes they held before (1310:G25)", () => {
        expect(Buffer.byteLength(PHASE_6) + Buffer.byteLength(APPLYING)).toBeLessThan(23657);
    });

    it.each([
        /would file an ordering nobody approved/,
        /the one leak the derived body exists to prevent/,
        /Clean-by-copying/,
        /a second name that silently shifts/,
        /regenerating it later is cheaper/,
        /the tail of an initiative recedes indefinitely/,
        /builds a URL into the wrong repository/,
    ])("keep the reason %s in the design document under the Phase 6 heading only (1310:G26)", (reason: RegExp) => {
        const document: string = read("docs/design/epic-stage.md");
        const start: number = document.indexOf("\n## Phase 6 ");
        expect(flat(document.slice(start, document.indexOf("\n## ", start + 1)))).toMatch(reason);
        expect(flat(STAGE)).not.toMatch(reason);
        expect(STAGE).not.toContain("epic-stage.md");
    });

    it("name only options the command accepts (1310:G27)", () => {
        const accepted: ReadonlySet<string> = declaredFlags(DISPATCH_NAMES, VERB_USAGES).get("epic-file") ?? new Set();
        const named: string[] = CALLS.join(" ").match(/--[a-z][a-z-]*/g) ?? [];
        expect(named.length).toBeGreaterThan(0);
        for (const flag of named) expect(accepted).toContain(flag);
    });
});

describe("the release", () => {
    it("is a higher minor version whose entry names the epic stage and the refused setup (1310:G37)", () => {
        const entries: ReleaseEntry[] = parseChangelog(read("CHANGELOG.md"));
        const entry: ReleaseEntry | undefined = entries.find((one: ReleaseEntry) => one.version === "1.60.0");
        const items: string = flat(JSON.stringify(entry?.items ?? []));
        expect(items).toContain("/nxs.epic");
        expect(items).toMatch(/nexus epic-file/);
        expect(items).toMatch(/#1394/);
        expect((JSON.parse(read("package.json")) as { version: string }).version).toBe("1.60.0");
    });
});
