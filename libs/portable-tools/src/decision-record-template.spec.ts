/**
 * The approval-first decision record (epic #787, story #788).
 *
 * The record stage fills a template and follows its own instructions; neither is visible in a
 * type. What a lead meets is the drafted record's shape, so the shape is asserted here where it is
 * set: the section order of the template the stage fills (G1), the fields every decision entry
 * carries (G3), the tiers the stage applies (G4), and the old-format template a revision of an
 * old-format record is still drafted from (D11).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { RELEASE_TEMPLATES } from "./template-lookup";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const MASTER_DIR: string = path.join(REPO_ROOT, "common", "templates");
const NEW_TEMPLATE = "decision-record-template.md";
const OLD_TEMPLATE = "decision-record-template-v1.md";

function read(file: string): string {
    return fs.readFileSync(file, "utf8");
}

function component(rel: string): string {
    return read(path.join(REPO_ROOT, "components", rel));
}

/** The template's own headings of one level, with guidance comments removed first. */
function headings(template: string, level: "##" | "###" | "####"): string[] {
    const visible: string = template.replace(/<!--[\s\S]*?-->/g, "");
    const pattern = new RegExp(`^${level} (.+)$`, "gm");
    return [...visible.matchAll(pattern)].map((match: RegExpMatchArray) => match[1].trim());
}

/** The body of one `##` section, up to the next `##` heading. */
function section(template: string, name: string): string {
    const start: number = template.indexOf(`\n## ${name}\n`);
    expect(start, `section ${name}`).toBeGreaterThanOrEqual(0);
    const rest: string = template.slice(start + 1);
    const next: number = rest.indexOf("\n## ", 1);
    return next === -1 ? rest : rest.slice(0, next);
}

const TEMPLATES: [string, string][] = [
    ["the master", path.join(MASTER_DIR, NEW_TEMPLATE)],
];

describe.each(TEMPLATES)("%s of the record template (D1)", (_label: string, file: string) => {
    const template: string = read(file);

    it("orders the sections approval contract first and explanation last (G1)", () => {
        expect(headings(template, "##")).toEqual([
            "How it works",
            "Approval brief",
            "Guarantees",
            "Risks and dependencies",
            "Concept-store changes",
            "Design rationale and mechanism",
        ]);
    });

    it("puts the Mechanism, with its Terms, before the Decisions and reasons in the appendix", () => {
        const appendix: string = section(template, "Design rationale and mechanism");
        expect(headings(appendix, "###")).toEqual(["Mechanism", "Decisions and reasons"]);
        expect(appendix.indexOf("**Terms**")).toBeLessThan(appendix.indexOf("### Decisions and reasons"));
    });

    it("carries none of the old sections the new ones replace", () => {
        for (const old of ["Summary", "Chosen Approach", "Key Decisions", "Constraints & Invariants", "Open Clarifications"]) {
            expect(headings(template, "##")).not.toContain(old);
        }
    });

    it("groups the Approval brief by what the approver has to do", () => {
        const brief: string = section(template, "Approval brief");
        for (const group of ["Resolve before approval", "Choices with trade-offs", "Before implementation", "Delivered by another epic", "Committed follow-up"]) {
            expect(brief, group).toContain(`**${group}**`);
        }
        expect(brief).toMatch(/Revision delta/);
    });

    it("gives a guarantee that only preserves today's behaviour a group of its own", () => {
        expect(headings(section(template, "Guarantees"), "###")).toContain("Existing behaviour to preserve");
    });

    it("gives every decision entry the fields a reviewer checks it by (G3)", () => {
        const decisions: string = section(template, "Design rationale and mechanism");
        for (const field of ["Decision", "Why", "Trade-off", "Epic commitment affected", "Delivered by", "Guarantees"]) {
            expect(decisions, field).toMatch(new RegExp(`^- \\*\\*${field}:\\*\\*`, "m"));
        }
        expect(decisions).toMatch(/Refuted viable alternative/);
    });

    it("has the drafter write an empty field as `none`, so an omission cannot pass for an absence", () => {
        expect(template).toMatch(/`none`/);
    });

    it("states the length of How it works as a guideline that caps nothing (G2)", () => {
        expect(section(template, "How it works")).toMatch(/guideline, not a limit/i);
    });
});

describe("where the brief lists an ADDRESS risk another epic delivers (epic #934, story #935)", () => {
    const stage: string = component("commands/nxs.decision-record.md").replace(/\s+/g, " ");

    function rule(text: string, group: string): string {
        const match: RegExpMatchArray | null = text.match(new RegExp(`\\*\\*${group}:\\*\\* (.+?)(?= - \\*\\*|$)`));
        expect(match, group).not.toBeNull();
        return (match as RegExpMatchArray)[1];
    }

    it.each([["the stage", stage], ...TEMPLATES.map(([label, file]: [string, string]) => [label, read(file).replace(/\s+/g, " ")])])(
        "in %s, keeps Before implementation to work this epic's team must do before its first story",
        (_label: string, text: string) => {
            expect(text).toMatch(/Before implementation:?(\*\*)? every ADDRESS risk whose mitigation is a plan this epic's team has not yet made and must make before its first story/);
        },
    );

    it("lists an accepted outside-epic dependency with who delivers it, apart from Before implementation", () => {
        const outside: string = rule(stage, "Delivered by another epic");
        expect(outside).toMatch(/another epic delivers/);
        expect(outside).toMatch(/owner accepts/);
        expect(outside).toMatch(/who delivers it/);
    });

    it("sends an outside-epic dependency whose gap the owner has not accepted to Resolve before approval", () => {
        expect(rule(stage, "Resolve before approval")).toMatch(/another epic delivers[^.]*does not say the owner accepts/);
    });

    it("lists each ADDRESS risk in exactly one group", () => {
        expect(stage).toMatch(/Every ADDRESS risk appears in the brief exactly once/);
    });

    it.each(TEMPLATES)("in %s, offers only a story of this epic or existing behaviour as the deliverer under Committed follow-up", (_label: string, file: string) => {
        const followUp: string = section(read(file), "Approval brief").split("**Committed follow-up**")[1] ?? "";
        expect(followUp).toMatch(/Delivered by \{\{STORY \| existing behaviour\}\}/);
    });

    it("has the architect say, in the risk's own text, who delivers the mitigation and whether the owner accepts the gap", () => {
        expect(stage).toMatch(/RISKS[^]*?another epic[^]*?owner accepts the gap/);
    });
});

describe("a revision re-groups an approved record's risks (epic #934, story #936)", () => {
    const stage: string = component("commands/nxs.decision-record.md").replace(/\s+/g, " ");

    it("rebuilds the approval brief of a revised record under the current grouping rules", () => {
        expect(stage).toMatch(/A `--revise` run rebuilds the Approval brief under the rules above/);
        expect(stage).toMatch(/listed under "Before implementation" moves to "Delivered by another epic"/);
    });

    it("lets a lead revise only to correct where risks are listed, carrying every decision forward unchanged", () => {
        expect(stage).toMatch(/A revision that only re-groups risks/);
        expect(stage).toMatch(/carries every decision, guarantee and risk forward unchanged/);
    });

    it("marks no decision changed or withdrawn when a revision only moves a risk between groups", () => {
        expect(stage).toMatch(/Moving a risk between groups changes no decision/);
        expect(stage).toMatch(/Revision delta[^.]*names no decision as changed or withdrawn/);
    });

    it.each(TEMPLATES)("in %s, keeps a moved risk out of the decisions the Revision delta names", (_label: string, file: string) => {
        expect(read(file).replace(/\s+/g, " ")).toMatch(/Revision delta: changed and withdrawn decision IDs\. A risk moved between groups is not a changed decision\./);
    });
});

describe("the old-format record template (D11)", () => {
    it("ships beside the new one, so a revision of an old-format record has its template", () => {
        expect(RELEASE_TEMPLATES).toContain(NEW_TEMPLATE);
        expect(RELEASE_TEMPLATES).toContain(OLD_TEMPLATE);
    });

    it.each([
        ["the master", path.join(MASTER_DIR, OLD_TEMPLATE)],
    ])("keeps the old sections in %s", (_label: string, file: string) => {
        const sections: string[] = headings(read(file), "##");
        expect(sections).toContain("Key Decisions");
        expect(sections).toContain("Constraints & Invariants");
        expect(sections).not.toContain("Guarantees");
    });

    it("is what the stage drafts a revision of a record approved in the old format from", () => {
        const stage: string = component("commands/nxs.decision-record.md").replace(/\s+/g, " ");
        expect(stage).toContain(`nexus template-path ${OLD_TEMPLATE}`);
        expect(stage).toMatch(/approved in the old format/i);
    });
});

describe("the record stage drafts the approval-first record", () => {
    const stage: string = component("commands/nxs.decision-record.md");
    const flat: string = stage.replace(/\s+/g, " ");

    function tierRow(sizes: RegExp): string {
        const row: string | undefined = stage.split("\n").find((line: string) => sizes.test(line));
        expect(row, String(sizes)).toBeDefined();
        return row as string;
    }

    it("requires How it works, Guarantees and the decisions for a small or medium epic (D2, G4)", () => {
        const row: string = tierRow(/^\s*\| \*\*S\*\* or \*\*M\*\* \|/);
        for (const required of ["How it works", "Guarantees", "Decisions and reasons"]) {
            expect(row, required).toContain(required);
        }
        expect(row).not.toMatch(/Key Decisions|Constraints & Invariants/);
    });

    it("requires every section of a large epic, Concept-store changes included (G12)", () => {
        const row: string = tierRow(/^\s*\| \*\*L\*\* or \*\*XL\*\* \|/);
        expect(row).not.toMatch(/except/);
        expect(row).toMatch(/states why/);
    });

    it("keeps Concept-store changes in every record at every size, opening with the pages-read sentence (D6, G12)", () => {
        expect(flat).toMatch(/Concept-store changes is present in every new-format record at every size/);
        expect(flat).toMatch(/pages-read sentence/);
        const template: string = read(path.join(MASTER_DIR, NEW_TEMPLATE));
        expect(template).toMatch(/Concept-store changes[^\n]*always present/);
        expect(template).not.toMatch(/Omit when empty/);
    });

    it("hands the architect the whole text of each listed page and continues past a missing one (D5, G10, G11)", () => {
        expect(flat).toMatch(/nexus reading-list --check/);
        expect(flat).toMatch(/READING_LIST_PAGES/);
        expect(flat).toMatch(/whole/);
        expect(flat).toMatch(/missing[\s\S]{0,200}continues without it/);
        expect(flat).toMatch(/no `concepts:` field[\s\S]{0,120}empty list/);
    });

    it("states a design change to a listed page as a quoted, decision-cited change checked before filing (D8, G14, G15)", () => {
        expect(flat).toMatch(/becomes "<replacing statement>" \(D<n>\)/);
        expect(flat).toMatch(/nexus record-concept-check/);
        expect(flat).toMatch(/non-zero exit stops the run: file nothing/);
    });

    it("makes the reversal a trade-off so the change reaches the approval brief (D9, G16)", () => {
        expect(flat).toMatch(/must state, as its Trade-off, the recorded reasoning the change reverses/);
        expect(flat).toMatch(/`none` there is refused/);
    });

    it("closes a section with no change with the plain no-change sentence (G17)", () => {
        expect(flat).toMatch(/plain line "No concept-store change\."/);
    });

    it("has a guarantee that keeps a listed invariant name its page and the invariant number before the decision citation (D7, G13)", () => {
        expect(flat).toMatch(/names\s+that page and the invariant's number inside its sentence/);
        expect(flat).toMatch(/closing decision citation last/);
    });

    it("never tiers out the Approval brief (G4)", () => {
        expect(flat).toMatch(/Approval brief appears at every size/i);
    });

    it("writes How it works and the Approval brief itself, from the architect's decisions", () => {
        expect(flat).toMatch(/The architect does not write the brief/);
    });

    it("lists a trade-off once, under Resolve before approval when its decision is there (G5)", () => {
        expect(flat).toMatch(/every decision with a trade-off appears (in the brief )?exactly once/i);
        expect(flat).toMatch(/not repeated under "Choices with trade-offs"/);
    });

    it("labels every guarantee and every risk in the razor's two-valued form", () => {
        expect(flat).toMatch(/Label every guarantee and every risk/);
    });

    it("checks story coverage against the decisions and guarantees", () => {
        expect(flat).toMatch(/addressed by a decision or a guarantee/);
    });
});

describe("the architect in decision-record mode (D1)", () => {
    const architect: string = component("agents/nxs-architect.md");

    it("is asked for each field a decision entry carries", () => {
        for (const field of ["Trade-off", "Epic commitment affected", "Delivered by", "Guarantees"]) {
            expect(architect, field).toContain(`**${field}**`);
        }
    });

    it("groups its guarantees by what a reviewer checks", () => {
        expect(architect).toMatch(/Existing behaviour to preserve/);
    });

    it("no longer returns the sections the stage now writes itself", () => {
        expect(headings(architect, "###")).not.toContain("Summary");
        expect(headings(architect, "###")).not.toContain("Chosen Approach");
    });
});

/** The body of one `##` phase of the stage, up to the next `##` heading. */
function phase(stage: string, name: string): string {
    const start: number = stage.indexOf(`\n## ${name}`);
    expect(start, `phase ${name}`).toBeGreaterThanOrEqual(0);
    const rest: string = stage.slice(start + 1);
    const next: number = rest.indexOf("\n## ", 1);
    return (next === -1 ? rest : rest.slice(0, next)).replace(/\s+/g, " ");
}

describe("the serves check reads the stories from the repository of the checkout the stage runs on (#1233)", () => {
    it("passes the resolved root on every run of the check", () => {
        const runs: string[] = component("commands/nxs.decision-record.md").split("\n").filter((l: string) => l.startsWith("nexus record-serves "));
        expect(runs.length).toBeGreaterThan(0);
        for (const run of runs) expect(run).toContain('--root "<root>"');
    });
});

describe("the checkpoint checks promised epic and story changes against the live issues (story #791, D8, D10)", () => {
    const stage: string = component("commands/nxs.decision-record.md");
    const checkpoint: string = phase(stage, "Phase 3.5");
    const flat: string = stage.replace(/\s+/g, " ");

    it("runs the amendment check on the labelled draft before it renders the cut list (G15)", () => {
        const check: number = checkpoint.indexOf('nexus record-amendments --draft "<scratch>/record-body.labelled.md"');
        expect(check).toBeGreaterThanOrEqual(0);
        expect(check).toBeLessThan(checkpoint.indexOf("nexus razor-offer"));
        expect(check).toBeLessThan(checkpoint.indexOf("render the cut list"));
    });

    it("stops the run, filing nothing, when the check cannot read an issue", () => {
        expect(checkpoint).toMatch(/A non-zero exit stops the run: file nothing\.\*\* Either an issue could not be read/);
    });

    it("writes an amended change's status with the date it was checked (G15)", () => {
        expect(checkpoint).toContain("`amended (verified <checked>)`");
    });

    it("keeps a pending change pending, adds a model-added BLOCKER naming the wording to apply and what the issue says today, and lists it first (G16)", () => {
        expect(checkpoint).toMatch(/Status stays `pending`\. Add a \*\*BLOCKER\*\* risk/);
        expect(checkpoint).toMatch(/labelled `\[inferred\]`/);
        expect(checkpoint).toMatch(/Apply this exact wording: "<new>"\. <saysToday>/);
        expect(checkpoint).toMatch(/list the change \*\*first\*\* under "Resolve before approval"/);
        expect(checkpoint).toMatch(/Checked <checked>: <saysToday>/);
    });

    it("leaves an unresolved change as written, for the cross-reference check", () => {
        expect(checkpoint).toMatch(/\*\*`unresolved`\*\* → leave the line as written/);
    });

    it("the amendment check never makes the change; only the apply command does (D10, reversed by epic #1188 D2)", () => {
        expect(checkpoint).toMatch(/only through `nexus record-apply`/);
        expect(checkpoint).toMatch(/The amendment check above never edits/);
    });

    it("states that epic and story text is edited only through the apply command, and that moving the epic's labels is its other write (G17, G25)", () => {
        expect(flat).toMatch(/edits the text of the epic issue or of a story issue only through `nexus record-apply`/);
        expect(flat).toMatch(/Its other write to the epic issue is moving the epic's labels/);
        expect(flat).toMatch(/It touches a story issue only through `nexus record-apply`\./);
    });

    it("edits no issue body but the record's, and changes only labels on the epic", () => {
        const edits: string[] = [...stage.matchAll(/gh issue edit (\S+)[^\n]*/g)].map((m: RegExpMatchArray) => m[0]);
        expect(edits.length).toBeGreaterThan(0);
        for (const edit of edits) {
            if (edit.startsWith("gh issue edit <epic-issue>")) {
                expect(edit, edit).not.toMatch(/--body|--title/);
                expect(edit, edit).toMatch(/-label/);
            } else {
                expect(edit, edit).toMatch(/^gh issue edit (<record>|\$RECORD) /);
            }
        }
    });

    it("records a design split as an Epic commitment affected, never as an edit to the story", () => {
        expect(flat).not.toMatch(/split is an edit to/);
        expect(flat).not.toMatch(/as an edit to that story/);
        expect(component("agents/nxs-architect.md").replace(/\s+/g, " ")).not.toMatch(/as an edit to that story/);
    });
});
