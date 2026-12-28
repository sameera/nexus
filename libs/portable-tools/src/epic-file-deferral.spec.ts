/**
 * Story #1314 — the command files the asked-for stories the reviewer left out as one deferral stub,
 * and files none where the floor for a deferral of one applies.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
    type Created,
    type DraftStory,
    FAIL,
    type Outcome,
    type Platform,
    type Run,
    checkout,
    draftText,
    file,
    platform,
} from "./epic-file-fixtures.js";

const LINE = "Users still cannot export a result.";
const TITLE = "Demo epic — deferred scope";

const STORIES: DraftStory[] = [
    { title: "Alpha" },
    { title: "Later", unticked: true },
    { title: "Much later", unticked: true },
    { title: "Maybe", unticked: true, inferred: true },
];

const inputs = (values: object = { stub: { line: LINE, estimate: "S" } }): Record<string, string> => ({
    "epic-file.inputs.json": JSON.stringify(values),
});

const deferring = (stories: DraftStory[] = STORIES, frontmatter: Record<string, string> = {}, values?: object): Run =>
    checkout(draftText(stories, { frontmatter }), { run: inputs(values) });

const titles = (gh: Platform): string[] => gh.created.map((c: Created) => c.title);
const stubs = (gh: Platform): Created[] => gh.created.filter((c: Created) => c.title.endsWith("deferred scope"));
const promoteArgs = (run: Run): string[] => ["--draft", run.draft, "--promote", "42"];

/** A platform holding the stub #42 the epic is planned from. */
function withStub(deferred: string, answers: (args: string[]) => ReturnType<typeof FAIL> | undefined = () => undefined): Platform {
    const gh: Platform = platform(answers);
    gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
    gh.bodies["42"] = `A goal.\n\n## Meta\n\n- **source:** deferred from #7 (2026-01-01)\n- **deferred:** ${deferred}\n`;
    return gh;
}

describe("the deferral stub", () => {
    it("is one unplanned issue with no parent, the epic's number, the titles and no criteria (1309:G29)", () => {
        const run: Run = deferring();
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(stubs(gh)).toHaveLength(1);
        const stub: Created = stubs(gh)[0];
        expect(stub.title).toBe(TITLE);
        expect(stub.labels).toEqual(expect.arrayContaining(["needs-refinement", "epic"]));
        expect(stub.labels).not.toContain("story");
        expect(stub.body).toContain(LINE);
        expect(stub.body).toContain("- **estimate:** S");
        expect(stub.body).toContain("- **candidate stories:** Later; Much later");
        expect(stub.body).toContain("- **source:** deferred from #100 (");
        expect(stub.body).toContain("- **deferred:** 2 stories");
        expect(stub.body).not.toContain("Maybe");
        expect(stub.body).not.toContain("- [ ]");
        expect(gh.issues[stub.number].parent).toBeNull();
        expect(result.deferralStub).toEqual({ issue: `#${stub.number}`, created: "this-call" });
    });

    it("counts one story in the singular (1309:G29)", () => {
        const gh: Platform = platform();
        file(deferring([{ title: "Alpha" }, { title: "Later", unticked: true }]), gh);
        expect(stubs(gh)[0].body).toMatch(/\*\*deferred:\*\* 1 story\s*$/);
    });

    it("writes nothing for an epic title that would cut the stub's frontmatter short (1309:G14, 1309:G29)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Later", unticked: true }], { frontmatter: { epic: '"Demo --- epic"' } }), {
            run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) },
        });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ body: "epic", reason: expect.stringContaining("---") })]);
    });

    it("is created after every story (1309:G4, 1309:G29)", () => {
        const gh: Platform = platform();
        file(deferring([{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"] }, { title: "Later", unticked: true }]), gh);
        expect(titles(gh)).toEqual(["Demo epic", "Alpha", "Beta", TITLE]);
    });

    it("is not filed while a story could not be created (1309:G4)", () => {
        const gh: Platform = platform((args: string[]) => (args[1] === "create" && args.includes("Alpha") ? FAIL() : undefined));
        const { result } = file(deferring(), gh);
        expect(stubs(gh)).toEqual([]);
        expect(result.remaining.join("\n")).toContain("Much later");
    });

    it("property: its titles are exactly the asked-for stories left out, and it has none without one (1309:G29, 1309:G30)", () => {
        for (let mask = 0; mask < 27; mask++) {
            // Each of three stories is filed, left out as asked, or left out as added by the model.
            const kinds: number[] = [0, 1, 2].map((place: number) => Math.floor(mask / 3 ** place) % 3);
            const stories: DraftStory[] = [
                { title: "Alpha" },
                ...kinds.map((kind: number, i: number) => ({ title: `Extra ${i}`, unticked: kind !== 0, inferred: kind === 2 })),
            ];
            const gh: Platform = platform();
            const { code } = file(deferring(stories), gh);
            expect(code, `mask ${mask}`).toBe(0);
            const asked: string[] = stories.filter((s: DraftStory) => s.unticked && !s.inferred).map((s: DraftStory) => s.title);
            const listed: string[] = stubs(gh).map((c: Created) => /\*\*candidate stories:\*\* (.*)$/m.exec(c.body)?.[1] ?? "");
            expect(listed, `mask ${mask}`).toEqual(asked.length === 0 ? [] : [asked.join("; ")]);
        }
    });

    it("is not filed when only stories the model added were left out, and needs no line (1309:G30)", () => {
        const gh: Platform = platform();
        const { code, result } = file(checkout(draftText([{ title: "Alpha" }, { title: "Maybe", unticked: true, inferred: true }])), gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Demo epic", "Alpha"]);
        expect(result.deferralStub).toBeNull();
        expect(result.noStub).toEqual({ reason: "no asked-for story was left out", stories: [] });
    });

    it("names the feature issue the epic names, which lists the stub (1309:G25, 1309:G29)", () => {
        const run: Run = checkout(draftText(STORIES, { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), {
            github: { features: "labels", "feature-label": "feature" },
            run: inputs({ statement: "A first result.", stub: { line: LINE, estimate: "M" } }),
        });
        const gh: Platform = platform();
        const { code } = file(run, gh);
        expect(code).toBe(0);
        const stub: Created = stubs(gh)[0];
        expect(stub.body).toContain("- **feature:** docs/features/onboarding");
        expect(stub.body).toContain("- **feature issue:** #100");
        expect(gh.issues["100"].related).toContain(stub.number);
    });

    it("is incomplete while the feature issue does not list the stub (1309:G25)", () => {
        const run: Run = checkout(draftText(STORIES, { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), {
            github: { features: "labels", "feature-label": "feature" },
            run: inputs({ statement: "A first result.", stub: { line: LINE, estimate: "S" } }),
        });
        let stub = "";
        const gh: Platform = platform((args: string[], made: Created[]) => {
            stub = made.find((c: Created) => c.title === TITLE)?.number ?? "";
            return stub !== "" && args.join(" ").includes("addRelatesTo") && args.includes(`issue=I_${stub}`) ? FAIL("denied") : undefined;
        });
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.remaining.join("\n")).toContain(`#${stubs(gh)[0].number}`);
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("is incomplete while it lacks the marker of its kind (1309:G25)", () => {
        const gh: Platform = platform((args: string[], made: Created[]) => {
            const stub: string | undefined = made.find((c: Created) => c.title === TITLE)?.number;
            if (stub === undefined) return undefined;
            if (args[0] === "api" && args[1] === `repos/acme/tracker/issues/${stub}`) {
                return { status: 0, stdout: JSON.stringify({ number: Number(stub), title: TITLE, labels: [], type: null }), stderr: "" };
            }
            return args[1] === "edit" && args[2] === stub && args.includes("--add-label") ? FAIL("denied") : undefined;
        });
        const { code, result } = file(deferring(), gh);
        expect(code).toBe(1);
        expect(result.remaining.join("\n")).toContain(`#${stubs(gh)[0].number}`);
    });

    it("warns about an undeclared epic type and still completes (1309:G36)", () => {
        const run: Run = checkout(draftText(STORIES), {
            github: { classification: "types", "epic-type": "Epic", "story-type": "Story" },
            run: inputs(),
        });
        const gh: Platform = platform((args: string[]) =>
            args.some((a: string) => a.includes("issueTypes"))
                ? { status: 0, stdout: JSON.stringify({ data: { repository: { issueTypes: { nodes: [] } } } }), stderr: "" }
                : undefined,
        );
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(stubs(gh)).toHaveLength(1);
        expect(result.warnings.join("\n")).toContain("epic-type");
    });

    it("carries no type, not the story type, when only a story type is declared (1309:G36)", () => {
        const run: Run = checkout(draftText(STORIES), { github: { classification: "types", "story-type": "Story" }, run: inputs() });
        const gh: Platform = platform((args: string[]) =>
            args.some((a: string) => a.includes("issueTypes("))
                ? { status: 0, stdout: JSON.stringify({ data: { repository: { issueTypes: { nodes: [{ id: "T_Story", name: "Story" }] } } } }), stderr: "" }
                : undefined,
        );
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(gh.issues[(gh.created.find((c: Created) => c.title === "Alpha") as Created).number].type).toBe("Story");
        expect(gh.issues[stubs(gh)[0].number].type).toBeNull();
        expect(result.warnings.join("\n")).toContain("github.epic-type");
    });

    it("sends nothing of the run's source file (1309:G34)", () => {
        const run: Run = checkout(draftText(STORIES), { run: { ...inputs(), "source.md": "SECRET-PASTE\n" } });
        const gh: Platform = platform();
        file(run, gh);
        expect(JSON.stringify([gh.calls, gh.created])).not.toContain("SECRET-PASTE");
    });
});

describe("a value the stub needs", () => {
    it.each([
        ["no inputs file", {}],
        ["no estimate", { stub: { line: LINE } }],
        ["no line", { stub: { estimate: "S" } }],
    ])("is named with zero writes when there is %s (1309:G15)", (_name: string, values: object) => {
        const gh: Platform = platform();
        const { code, result } = file(deferring(STORIES, {}, values), gh);
        expect(code).toBe(1);
        expect(result.toSupply.join("\n")).toMatch(/stub/);
        expect(gh.writes()).toEqual([]);
    });

    it.each([
        ["an estimate that is neither S nor M", { line: LINE, estimate: "XL" }],
        ["a line that holds a criterion", { line: "- [ ] It exports.", estimate: "S" }],
        ["a line of two lines", { line: "One.\nTwo.", estimate: "S" }],
        ["a line with a drafting mark", { line: "Export {{thing}}.", estimate: "S" }],
        ["a line that names a story of the batch", { line: "Finish STORY-01.", estimate: "S" }],
    ])("is refused with zero writes for %s (1309:G3, 1309:G29)", (_name: string, stub: object) => {
        const gh: Platform = platform();
        const { result } = file(deferring(STORIES, {}, { stub }), gh);
        expect(result.ended).toBe("refused");
        expect(gh.writes()).toEqual([]);
    });
});

describe("the floor for a deferral of one", () => {
    it("files no stub and names the asked-for stories dropped (1309:G31)", () => {
        const run: Run = checkout(draftText(STORIES));
        const gh: Platform = withStub("1 story");
        const { code, result } = file(run, gh, promoteArgs(run));
        expect(code).toBe(0);
        expect(stubs(gh)).toEqual([]);
        expect(result.deferralStub).toBeNull();
        expect(result.noStub?.stories).toEqual(["Later", "Much later"]);
    });

    it("holds on a repeat after the promotion replaced the stub's text (1309:G31)", () => {
        const run: Run = checkout(draftText(STORIES));
        let broken = true;
        const gh: Platform = withStub("1 story", (args: string[]) => (broken && args[1] === "create" && args.includes("Alpha") ? FAIL() : undefined));
        file(run, gh, promoteArgs(run));
        expect(gh.bodies["42"]).not.toContain("deferred:");
        broken = false;
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(stubs(gh)).toEqual([]);
        expect(result.noStub?.stories).toEqual(["Later", "Much later"]);
    });

    it.each(["2 stories", "11 stories"])("does not apply to a deferral of %s (1309:G29, 1309:G31)", (deferred: string) => {
        const run: Run = deferring();
        const gh: Platform = withStub(deferred);
        const { code } = file(run, gh, promoteArgs(run));
        expect(code).toBe(0);
        expect(stubs(gh)).toHaveLength(1);
        expect(stubs(gh)[0].body).toContain("deferred from #42");
    });

    it("writes nothing when the promoted stub cannot be read (1309:G31)", () => {
        const run: Run = deferring();
        const gh: Platform = withStub("1 story", (args: string[]) => (args[1] === "view" && args[2] === "42" && args.includes("body") ? FAIL() : undefined));
        const { code } = file(run, gh, promoteArgs(run));
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
    });
});

describe("a repeat after the stub was created", () => {
    /** A first run that creates the stub and then ends incomplete, on a read-back that gets no answer. */
    function stopped(): { run: Run; gh: Platform; heal: () => void } {
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && args.join(" ").includes("sub_issues?per_page") ? FAIL("down") : undefined));
        return { run: deferring(), gh, heal: (): void => void (broken = false) };
    }

    it("creates no further stub and names the earlier one (1309:G7, 1309:G8, 1309:G29)", () => {
        const { run, gh, heal } = stopped();
        const first: Outcome = file(run, gh);
        expect(first.result.completion).toBe("incomplete");
        const number: string = stubs(gh)[0].number;
        heal();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(stubs(gh)).toHaveLength(1);
        expect(result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
    });

    it("records the number on the draft, and reuses it without the stub's ledger (1309:G8)", () => {
        const { run, gh, heal } = stopped();
        file(run, gh);
        const number: string = stubs(gh)[0].number;
        expect(fs.readFileSync(run.draft, "utf8")).toContain(`deferral_link: "#${number}"`);
        fs.rmSync(path.join(run.runDir, "stub"), { recursive: true });
        heal();
        const { result } = file(run, gh);
        expect(stubs(gh)).toHaveLength(1);
        expect(result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
    });

    describe("when the first run ended before the draft named it", () => {
        /** The stub is in its own ledger, and the draft reads as it did just before the stub's number was written to it. */
        function unnamed(options: { github?: Record<string, string>; frontmatter?: Record<string, string> } = {}): { run: Run; gh: Platform; number: string; fail: (fault: (args: string[]) => boolean) => void } {
            let fault = (args: string[]): boolean => args.join(" ").includes("sub_issues?per_page");
            const gh: Platform = platform((args: string[]) => (fault(args) ? FAIL("down") : undefined));
            const run: Run = checkout(draftText(STORIES, { frontmatter: options.frontmatter }), {
                github: options.github,
                run: inputs({ statement: "New users reach a first result.", stub: { line: LINE, estimate: "S" } }),
            });
            file(run, gh);
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace(/^deferral_link:.*\n/m, ""));
            return { run, gh, number: stubs(gh)[0].number, fail: (next: (args: string[]) => boolean): void => void (fault = next) };
        }
        const reportsIt = (outcome: Outcome, number: string): void => {
            expect(outcome.result.completion).toBe("incomplete");
            expect(outcome.result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
            expect(outcome.result.remaining.join("\n")).not.toContain("file the deferral stub");
        };

        it("is named as filed earlier by the stop before filing (1309:G7, 1309:G22)", () => {
            const { run, gh, number, fail } = unnamed();
            fail(() => false);
            reportsIt(file(run, gh, ["--draft", run.draft, "--stop-before-filing"]), number);
        });

        it("is named as filed earlier when the repository cannot be told (1309:G7, 1309:G37)", () => {
            const { run, gh, number, fail } = unnamed({ github: { "epic-repo": "" } });
            fail(() => true);
            reportsIt(file(run, gh), number);
        });

        it("is named as filed earlier when the feature issue step fails (1309:G7, 1309:G35)", () => {
            const { run, gh, number, fail } = unnamed({
                github: { features: "labels", "feature-label": "feature" },
                frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" },
            });
            gh.issues["100"].labels = [];
            fail((args: string[]) => args.includes("--add-label"));
            const outcome: Outcome = file(run, gh);
            expect(outcome.result.failedStep).toBe("feature issue");
            reportsIt(outcome, number);
        });

        it("is not filed again, and the draft names it once the filing is complete (1309:G8, 1309:G29)", () => {
            const { run, gh, number, fail } = unnamed();
            // Still incomplete, so the draft can be read after the call.
            const { result } = file(run, gh);
            expect(result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
            expect(fs.readFileSync(run.draft, "utf8")).toContain(`deferral_link: "#${number}"`);
            fail(() => false);
            expect(file(run, gh).result.completion).toBe("complete");
            expect(stubs(gh)).toHaveLength(1);
        });
    });

    it("is not complete while the draft cannot name it (1309:G8, 1309:G13)", () => {
        const { run, gh, heal } = stopped();
        file(run, gh);
        const whole: string = fs.readFileSync(run.draft, "utf8").replace(/^deferral_link:.*\n/m, "");
        fs.writeFileSync(run.draft, whole.replace(/^---\n[\s\S]*?\n---\n/, ""));
        heal();
        const { result } = file(run, gh);
        const number: string = stubs(gh)[0].number;
        expect(result.completion).toBe("incomplete");
        expect(result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
        expect(result.remaining).toEqual([expect.stringContaining(`deferral_link: "#${number}"`)]);
        fs.writeFileSync(run.draft, whole);
        expect(file(run, gh).result.completion).toBe("complete");
        expect(stubs(gh)).toHaveLength(1);
    });

    it("is reused and named on the draft when the filing record is gone (1309:G8, 1309:G29)", () => {
        const { run, gh } = stopped();
        file(run, gh);
        const number: string = stubs(gh)[0].number;
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace(/^deferral_link:.*\n/m, ""));
        fs.rmSync(path.join(run.runDir, "epic-filing.json"));
        fs.copyFileSync(path.join(run.runDir, "stories", ".nxs-created.json"), path.join(run.runDir, ".nxs-created.json"));
        const { result } = file(run, gh);
        expect(result.deferralStub).toEqual({ issue: `#${number}`, created: "earlier" });
        expect(result.noStub).toBeNull();
        expect(fs.readFileSync(run.draft, "utf8")).toContain(`deferral_link: "#${number}"`);
    });

    it("files the stub once after its create failed, as approved (1309:G8, 1309:G10, 1309:G13)", () => {
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && args[1] === "create" && args.includes(TITLE) ? FAIL() : undefined));
        const run: Run = deferring();
        const first: Outcome = file(run, gh);
        expect(first.result.failedStep).toBe("deferral stub");
        expect(first.result.remaining.join("\n")).toContain("Later; Much later");
        expect(fs.existsSync(run.runDir)).toBe(true);
        fs.writeFileSync(path.join(run.runDir, "epic-file.inputs.json"), JSON.stringify({ stub: { line: "Edited.", estimate: "M" } }));
        broken = false;
        const { code } = file(run, gh);
        expect(code).toBe(0);
        expect(stubs(gh)).toHaveLength(1);
        expect(stubs(gh)[0].body).toContain(LINE);
    });
});
