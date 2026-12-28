/**
 * Story #1311 — `nexus epic-file` files an approved draft as an epic issue and one issue per story.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { runCreateEpic } from "@nexus/delivery-config/epic-filer/run";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { describe, expect, it } from "vitest";
import { type Created, type DraftStory, FAIL, OK, type Outcome, type Platform, REPO, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";

/** A small seeded generator, so a failing property case can be replayed from its seed. */
function chooser(seed: number): (limit: number) => number {
    let state: number = seed * 2654435761 + 1;
    return (limit: number): number => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return Math.floor((state / 2147483648) * limit);
    };
}

const CHAIN: DraftStory[] = [{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"] }, { title: "Gamma" }];

/** Stories in a random order whose ordering rows name only blockers, with no cycle. */
function randomStories(seed: number): DraftStory[] {
    const pick = chooser(seed);
    const count: number = 1 + pick(12);
    const ranked: string[] = Array.from({ length: count }, (_: unknown, i: number) => `Story ${String.fromCharCode(65 + i)}`);
    const stories: DraftStory[] = ranked.map((title: string, i: number) => ({ title, blockedBy: ranked.slice(0, i).filter(() => pick(4) === 0) }));
    for (let i = stories.length - 1; i > 0; i--) {
        const j: number = pick(i + 1);
        [stories[i], stories[j]] = [stories[j], stories[i]];
    }
    return stories;
}

/** The order the stage walks the ordering block in: the first unplaced story whose blockers are placed. */
function walk(stories: DraftStory[]): string[] {
    const placed: string[] = [];
    while (placed.length < stories.length) {
        const next = stories.find((s: DraftStory) => !placed.includes(s.title) && (s.blockedBy ?? []).every((b: string) => placed.includes(b)));
        placed.push((next as DraftStory).title);
    }
    return placed;
}

const titles = (gh: Platform): string[] => gh.created.map((c: Created) => c.title);
const numberOf = (gh: Platform, title: string): string => (gh.created.find((c: Created) => c.title === title) as Created).number;
const blockedByCalls = (gh: Platform): string[] =>
    gh.calls
        .filter((a: string[]) => a.includes("POST") && a.some((v: string) => v.endsWith("/dependencies/blocked_by")))
        .map((a: string[]) => `${/issues\/(\d+)/.exec(a[3])?.[1]}<-${a[a.length - 1].replace("issue_id=900", "")}`);

describe("filing an approved draft", () => {
    it("creates the epic and one child issue per story (1309:G1)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Demo epic", "Alpha", "Beta", "Gamma"]);
        const linked: number = gh.calls.filter((a: string[]) => a.some((v: string) => v.includes("addSubIssue"))).length;
        expect(linked).toBe(3);
        expect(result.completion).toBe("complete");
    });

    it("fills in the named stub's own issue and creates no epic issue (1309:G1)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha" }]));
        const gh: Platform = platform();
        const { result } = file(run, gh, ["--draft", run.draft, "--promote", "#42"]);
        expect(titles(gh)).toEqual(["Alpha"]);
        const edit: string[] = gh.calls.find((a: string[]) => a[0] === "issue" && a[1] === "edit" && a.includes("--remove-label")) as string[];
        expect(edit[2]).toBe("42");
        expect(edit[edit.indexOf("--remove-label") + 1]).toBe("needs-refinement");
        expect(gh.bodies["42"]).toContain("A demo.");
        expect(result.epic?.issue).toBe("#42");
    });

    it("creates stories after what they wait on and records blockers by number (1309:G2)", () => {
        const run: Run = checkout(draftText([{ title: "Beta", blockedBy: ["Alpha"] }, { title: "Alpha" }, { title: "Gamma" }]));
        const gh: Platform = platform();
        file(run, gh);
        expect(titles(gh)).toEqual(["Demo epic", "Alpha", "Beta", "Gamma"]);
        expect(blockedByCalls(gh)).toEqual([`${numberOf(gh, "Beta")}<-${numberOf(gh, "Alpha")}`]);
    });

    it("property: any draft is created in the ordering block's order, however many stories (1309:G2)", () => {
        for (let seed = 1; seed <= 40; seed++) {
            const stories: DraftStory[] = randomStories(seed);
            const gh: Platform = platform();
            const { result } = file(checkout(draftText(stories)), gh);
            expect(titles(gh).slice(1), `seed ${seed}`).toEqual(walk(stories));
            const wanted: string[] = stories.flatMap((s: DraftStory) => (s.blockedBy ?? []).map((b: string) => `${numberOf(gh, s.title)}<-${numberOf(gh, b)}`));
            expect([...blockedByCalls(gh)].sort(), `seed ${seed}`).toEqual(wanted.sort());
            expect(result.completion, `seed ${seed}`).toBe("complete");
        }
    });

    it("creates no story that waits on one whose create failed (1309:G2)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const gh: Platform = platform((args: string[]) => (args[1] === "create" && args.includes("Alpha") ? FAIL("no permission") : undefined));
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(titles(gh)).not.toContain("Beta");
        expect(result.completion).toBe("incomplete");
        expect(result.ended).toBe("failed");
        expect(result.remaining.join("\n")).toContain("Alpha");
        expect(result.remaining.join("\n")).toContain("Beta");
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("files no provenance label, ordering block or batch reference (1309:G3)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"], notes: "Extends STORY-01." }], { description: "Built by STORY-02 `[inferred]`." }));
        const gh: Platform = platform();
        file(run, gh);
        const bodies: string = Object.values(gh.bodies).join("\n");
        expect(bodies).not.toMatch(/\[inferred\]|\[asked:|Implementation Order|blocked by:|STORY-\d/);
        expect(gh.bodies[numberOf(gh, "Beta")]).toContain(`Extends #${numberOf(gh, "Alpha")}.`);
        expect(gh.bodies[numberOf(gh, "Demo epic")]).toContain(`Built by #${numberOf(gh, "Beta")}`);
    });

    it("property: whatever labels and blockers a draft carries, no filed body keeps them (1309:G3)", () => {
        for (let seed = 1; seed <= 25; seed++) {
            const stories: DraftStory[] = randomStories(seed);
            const gh: Platform = platform();
            file(checkout(draftText(stories)), gh);
            expect(Object.values(gh.bodies).join("\n"), `seed ${seed}`).not.toMatch(/\[inferred\]|\[asked:|Implementation Order|blocked by:/);
        }
    });

    it("refuses a reference no story of the batch has, with nothing written (1309:G3, 1309:G14)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha", notes: "See STORY-09." }]));
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: expect.any(Number), reason: expect.stringContaining("STORY-09") })]);
    });

    it("makes the same creates in the same order as the stage's own steps (1309:G4)", () => {
        const stories: DraftStory[] = [{ title: "Beta", blockedBy: ["Alpha"] }, { title: "Alpha" }, { title: "Gamma" }];
        const command: Platform = platform();
        file(checkout(draftText(stories)), command);

        const stage: Platform = platform();
        const run: Run = checkout(draftText(stories));
        const quiet = { cwd: run.root, stdout: () => undefined, stderr: () => undefined };
        const epicFile: string = path.join(run.runDir, "epic.filing.md");
        fs.copyFileSync(run.draft, epicFile);
        runCreateEpic([epicFile], quiet, stage.env.epic);
        walk(stories).forEach((title: string, i: number) => {
            fs.writeFileSync(path.join(run.runDir, `STORY-100.0${i + 1}.md`), `---\nref: "STORY-100.0${i + 1}"\ntitle: "${title}"\nparent: "#100"\n---\n\nBody.\n`);
        });
        runCreateStory([run.runDir], quiet, stage.env.filer);

        const shape = (gh: Platform): unknown[] => gh.created.map((c: Created) => [c.title, c.labels]);
        expect(shape(command)).toEqual(shape(stage));
    });
});

describe("story labels", () => {
    const inputs = (labels: Record<string, string[]>): Record<string, string> => ({ "epic-file.inputs.json": JSON.stringify({ labels }) });
    const declared: Record<string, string> = { ".nexus/config/issue-labels.yaml": "labels:\n    - name: testing\n      color: \"fbca04\"\n" };
    const repoLabels = (names: string[]) => (args: string[]) => (args[0] === "api" && args.includes("--paginate") ? OK(`${names.join("\n")}\n`) : undefined);

    it("files each story with exactly the caller's labels beside the story marker (1309:G5)", () => {
        const run: Run = checkout(draftText(CHAIN), { run: inputs({ Alpha: ["testing", "area"] }), files: declared });
        const gh: Platform = platform(repoLabels(["area"]));
        file(run, gh);
        expect(gh.created.slice(1).map((c: Created) => c.labels)).toEqual([["story", "testing", "area"], ["story"], ["story"]]);
    });

    it.each([
        ["a title that is no story", { Delta: ["testing"] }],
        ["the unplanned label", { Alpha: ["needs-refinement"] }],
        ["a label nobody declares or has", { Alpha: ["invented"] }],
    ])("refuses %s before any write (1309:G5)", (_: string, labels: Record<string, string[]>) => {
        const gh: Platform = platform(repoLabels(["needs-refinement", "area"]));
        const { code, result } = file(checkout(draftText(CHAIN), { run: inputs(labels), files: declared }), gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toHaveLength(1);
    });

    it("refuses an undeclared label when the repository's labels cannot be read (1309:G5)", () => {
        const gh: Platform = platform((args: string[]) => (args[0] === "api" && args.includes("--paginate") ? FAIL() : undefined));
        file(checkout(draftText(CHAIN), { run: inputs({ Alpha: ["area"] }) }), gh);
        expect(gh.writes()).toEqual([]);
    });

    it("property: a label is accepted exactly when it is declared or in the repository (1309:G5)", () => {
        const pool: string[] = ["testing", "area", "Testing", "AREA", "other", "needs-refinement"];
        for (let seed = 1; seed <= 30; seed++) {
            const pick = chooser(seed);
            const labels: string[] = [...new Set(Array.from({ length: 1 + pick(2) }, () => pool[pick(pool.length)]))];
            const gh: Platform = platform(repoLabels(["area", "needs-refinement"]));
            const { result } = file(checkout(draftText(CHAIN), { run: inputs({ Alpha: labels }), files: declared }), gh);
            const legal: boolean = labels.every((label: string) => ["testing", "area"].includes(label.toLowerCase()));
            expect(result.ended === "filed", `seed ${seed}: ${labels.join(",")}`).toBe(legal);
        }
    });
});

describe("the result", () => {
    it("names the epic, the stories, the sequence and the completion state (1309:G6)", () => {
        const gh: Platform = platform();
        const { result } = file(checkout(draftText(CHAIN)), gh);
        expect(result.epic).toEqual({ issue: "#100", created: "this-call" });
        expect(result.stories).toEqual([
            { title: "Alpha", issue: "#101", created: "this-call" },
            { title: "Beta", issue: "#102", created: "this-call" },
            { title: "Gamma", issue: "#103", created: "this-call" },
        ]);
        expect(result.sequence).toEqual([
            { issue: "#101", blockedBy: [] },
            { issue: "#102", blockedBy: ["#101"] },
            { issue: "#103", blockedBy: [] },
        ]);
        expect(result.completion).toBe("complete");
    });

    it("names the asked-for stories left out as a step that remains (1309:G7)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Later", unticked: true }, { title: "Maybe", unticked: true, inferred: true }]), {
            run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) },
        });
        const gh: Platform = platform((args: string[]) => (args[1] === "create" && args.includes("Demo epic — deferred scope") ? FAIL() : undefined));
        const { result } = file(run, gh);
        expect(titles(gh)).toEqual(["Demo epic", "Alpha"]);
        expect(result.leftOut).toEqual(["Later", "Maybe"]);
        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toContain("Later");
        expect(result.remaining.join("\n")).not.toContain("Maybe");
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("is incomplete while a story could not be linked under the epic (1309:G1, 1309:G7)", () => {
        const gh: Platform = platform((args: string[]) => (args.some((v: string) => v.includes("addSubIssue")) ? FAIL("denied") : undefined));
        const { result } = file(checkout(draftText([{ title: "Alpha" }])), gh);
        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toContain("#101");
    });

    it("is written out before the run folder is removed (1309:G13)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { standingAtResult } = file(run, platform());
        expect(standingAtResult).toBe(true);
        expect(fs.existsSync(run.runDir)).toBe(false);
    });

    it("keeps the run folder after a failed create (1309:G13)", () => {
        const run: Run = checkout(draftText(CHAIN));
        file(run, platform((args: string[]) => (args[1] === "create" ? FAIL() : undefined)));
        expect(fs.existsSync(run.runDir)).toBe(true);
    });
});

describe("refusing before the first write", () => {
    it("names the body and the line of a failed check (1309:G14)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha", notes: "Fill {{slot}} in." }]));
        const gh: Platform = platform();
        const { result } = file(run, gh);
        expect(gh.writes()).toEqual([]);
        expect(result.ended).toBe("refused");
        expect(result.refusals).toContainEqual(expect.objectContaining({ body: "Alpha", line: expect.any(Number) }));
    });

    it.each(["STORY-1", "story-1", "`STORY-1`"])("names the line that holds the unknown reference %s, not one that holds its number (1309:G14)", (reference: string) => {
        const notes = `First, 1 of 10.\n\nSee STORY-01.\n\nThen ${reference}.`;
        const gh: Platform = platform();
        const { result } = file(checkout(draftText([{ title: "Alpha", notes }])), gh);
        expect(gh.writes()).toEqual([]);
        // The body opens at the size line: criteria heading 3, criterion 5, notes heading 7, notes 9.
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: 13 })]);
    });

    it("property: an unknown reference is reported on the line that holds it, wherever that is (1309:G14)", () => {
        for (let seed = 1; seed <= 30; seed++) {
            const pick = chooser(seed);
            const lines: string[] = Array.from({ length: 2 + pick(8) }, () => ["Part 7 of 77.", "See STORY-01.", "Prose.", "AC7 holds."][pick(4)]);
            const at: number = pick(lines.length);
            lines[at] = "Waits on STORY-7.";
            const { result } = file(checkout(draftText([{ title: "Alpha", notes: lines.join("\n") }])), platform());
            expect(result.refusals.map((r) => r.line), `seed ${seed}`).toEqual([9 + at]);
        }
    });

    it("files a story whole when a code block in it holds a line like a heading (1309:G1, 1309:G14)", () => {
        const notes = "Run:\n\n```sh\n# install\npnpm i\n### Usage\n```\n\nThe end of Alpha.";
        const gh: Platform = platform();
        const { code } = file(checkout(draftText([{ title: "Alpha", notes }, { title: "Beta" }])), gh);
        expect(code).toBe(0);
        expect(gh.bodies[numberOf(gh, "Alpha")]).toContain(notes);
        expect(gh.bodies[numberOf(gh, "Beta")]).toContain("Beta works");
    });

    it("keeps every story apart when a code block is never closed (1309:G1)", () => {
        const gh: Platform = platform();
        file(checkout(draftText([{ title: "Alpha", notes: "```sh\npnpm i" }, { title: "Beta", notes: "```sh\nls\n```" }])), gh);
        expect(gh.bodies[numberOf(gh, "Alpha")]).not.toContain("Beta");
        expect(gh.bodies[numberOf(gh, "Beta")]).toContain("Beta works");
    });

    it.each([
        ["a heading of level 3", "Text.\n\n### Usage\n\nMore."],
        ["a heading of level 1", "Text.\n\n# Usage\n\nMore."],
        ["a code line the epic filer ends the stories at", "Text.\n\n```sh\n## Usage\n```"],
    ])("refuses a story that holds %s, naming its line (1309:G14)", (_: string, notes: string) => {
        const gh: Platform = platform();
        const { code, result } = file(checkout(draftText([{ title: "Alpha", notes }, { title: "Beta" }])), gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: notes.includes("```") ? 12 : 11 })]);
    });

    it("refuses a criterion that got no ID because it follows a code block (1309:G14)", () => {
        const criteria: string[] = ["- [ ] Alpha works `[asked: \"do it\"]`", "", "```sh", "# install", "```", "", "- [ ] Alpha also logs `[inferred]`"];
        const gh: Platform = platform();
        const { result } = file(checkout(draftText([{ title: "Alpha", criteria }])), gh);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: 11 })]);
    });

    it("property: a criterion without an ID anywhere in the draft writes nothing (1309:G14)", () => {
        for (let seed = 1; seed <= 15; seed++) {
            const stories: DraftStory[] = randomStories(seed);
            const bad: DraftStory = stories[chooser(seed + 100)(stories.length)];
            bad.criteria = ["- [ ] Fine", "- A bullet that is no criterion line"];
            const gh: Platform = platform();
            const { result } = file(checkout(draftText(stories)), gh);
            expect(gh.writes(), `seed ${seed}`).toEqual([]);
            expect(result.refusals.map((r) => r.body), `seed ${seed}`).toEqual([bad.title]);
        }
    });

    it.each([
        ["a colon", "#### Acceptance Criteria:"],
        ["a trailing comment", "#### Acceptance Criteria <!-- one per line -->"],
        ["bold text for a heading", "**Acceptance Criteria**"],
    ])("refuses criteria that got no ID because their heading has %s (1309:G14)", (_: string, heading: string) => {
        const run: Run = checkout(draftText([{ title: "Alpha" }]).replace("#### Acceptance Criteria", heading));
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: 5 })]);
    });

    it.each([
        ["no criterion at all", { criteria: ["None yet."] }],
        ["an indented checkbox line", { criteria: ["- [ ] Fine", "  - [ ] Nested"] }],
        ["a checkbox line under its notes", { notes: "- [ ] Also this" }],
    ])("refuses a story with %s, naming the body and the line (1309:G14)", (_: string, story: Partial<DraftStory>) => {
        const gh: Platform = platform();
        const { result } = file(checkout(draftText([{ title: "Alpha", ...story }, { title: "Beta" }])), gh);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "Alpha", line: expect.any(Number) })]);
    });

    it("files a story whose code block shows a checkbox line (1309:G14)", () => {
        const { code } = file(checkout(draftText([{ title: "Alpha", notes: "```md\n- [ ] sample\n```" }])), platform());
        expect(code).toBe(0);
    });

    it("names a value the caller did not supply (1309:G15)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const gh: Platform = platform();
        const { code, result } = file(run, gh, []);
        expect(code).toBe(2);
        expect(result.toSupply).toEqual(["--draft"]);
        const untitled: Outcome = file(checkout(draftText(CHAIN, { frontmatter: { epic: '""' } })), gh);
        expect(untitled.result.toSupply.join("\n")).toContain("epic");
        expect(gh.writes()).toEqual([]);
    });

    it("creates no epic issue for a draft that already records one (1309:G9)", () => {
        const gh: Platform = platform();
        file(checkout(draftText(CHAIN, { frontmatter: { link: '"#5"' } })), gh);
        expect(titles(gh)).not.toContain("Demo epic");
    });

    it("leaves a folder outside the planning run folders alone", () => {
        const run: Run = checkout(draftText(CHAIN), { files: { "docs/epic.md": draftText(CHAIN) } });
        const gh: Platform = platform();
        const { code } = file(run, gh, ["--draft", "docs/epic.md"]);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(fs.existsSync(path.join(run.root, "docs", "epic.md"))).toBe(true);
    });

    it("sends no text of the run's source file to GitHub (1309:G34)", () => {
        const gh: Platform = platform();
        file(checkout(draftText(CHAIN), { run: { "source.md": "PASTED-SECRET\n" } }), gh);
        expect(JSON.stringify([gh.calls, gh.bodies])).not.toContain("PASTED-SECRET");
    });
});

describe("epic and story repositories", () => {
    it("refuses two repositories, names both and edits nothing (1309:G37)", () => {
        const run: Run = checkout(draftText(CHAIN), { github: { "story-repo": "acme/other" } });
        const gh: Platform = platform();
        const { result } = file(run, gh);
        expect(gh.writes()).toEqual([]);
        expect(fs.readFileSync(run.draft, "utf8")).toBe(draftText(CHAIN));
        expect(fs.readdirSync(run.runDir)).toEqual(["epic.md"]);
        const reason: string = result.refusals.map((r) => r.reason).join("\n");
        expect(reason).toContain(REPO);
        expect(reason).toContain("acme/other");
    });

    it("refuses a repository it cannot resolve (1309:G37)", () => {
        const gh: Platform = platform((args: string[]) => (args[0] === "repo" ? FAIL() : undefined));
        const { result } = file(checkout(draftText(CHAIN), { github: { "epic-repo": "", "story-repo": "acme/other" } }), gh);
        expect(gh.writes()).toEqual([]);
        expect(result.ended).toBe("refused");
    });

    it("property: settings that lead to one repository are never refused (1309:G37)", () => {
        const spellings: string[] = ["", REPO, REPO.toUpperCase()];
        for (const epicRepo of spellings) {
            for (const storyRepo of spellings) {
                const { result } = file(checkout(draftText(CHAIN), { github: { "epic-repo": epicRepo, "story-repo": storyRepo } }), platform());
                expect(result.ended, `${epicRepo} / ${storyRepo}`).toBe("filed");
            }
        }
    });
});

describe("classifying by issue type", () => {
    const types = (names: string[]) => (args: string[]) =>
        args.some((v: string) => v.includes("issueTypes(")) ? OK(JSON.stringify({ data: { repository: { issueTypes: { nodes: names.map((name: string) => ({ name, id: `T_${name}` })) } } } })) : undefined;
    const settings: Record<string, string> = { classification: "types", "epic-type": "Epic", "story-type": "Story" };

    it("warns, naming the setting, and stays complete when GitHub has no such type (1309:G36)", () => {
        const { result } = file(checkout(draftText(CHAIN), { github: settings }), platform(types(["Story"])));
        expect(result.completion).toBe("complete");
        expect(result.warnings.join("\n")).toContain("github.epic-type");
        expect(result.warnings.join("\n")).not.toContain("github.story-type");
    });

    it("warns and stays complete when no type is declared (1309:G36)", () => {
        const { result } = file(checkout(draftText(CHAIN), { github: { classification: "types" } }), platform(types([])));
        expect(result.completion).toBe("complete");
        expect(result.warnings.join("\n")).toContain("github.story-type");
    });

    it("is incomplete when GitHub does not answer (1309:G36)", () => {
        const gh: Platform = platform((args: string[]) => (args.some((v: string) => v.includes("issueTypes(")) ? FAIL() : undefined));
        const { result } = file(checkout(draftText(CHAIN), { github: settings }), gh);
        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toContain("type");
    });
});
