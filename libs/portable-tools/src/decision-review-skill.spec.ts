/**
 * `/nxs.decision-review` reviews one epic's decision record with the lead, one decision at a time.
 *
 * The epic, its stories and the lead's own decisions are the authority; the record is checked
 * against them for drift (an item the lead turned down coming back), over-specification (a
 * mechanism no criterion asks for), guarantees no criterion backs, ownership calls, obligations
 * handed to issues that do not carry them, designs around capabilities no user can reach, and
 * choices the lead never weighed. Each open choice is put to the lead in plain prose, one per
 * message, with a concrete case and a recommendation. Nothing is written until the lead approves
 * the drafted outcome: the issue changes first, then the review comment on the record. The record's
 * body is never edited by this skill.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { authoredComponentRoot } from "./vendor-components.js";

const ROOT: string = authoredComponentRoot(__dirname);
const SKILL_PATH: string = path.join(ROOT, "skills", "nxs.decision-review", "SKILL.md");
const SKILL: string = fs.existsSync(SKILL_PATH) ? fs.readFileSync(SKILL_PATH, "utf8") : "";

const FRONTMATTER: string = SKILL.slice(0, SKILL.indexOf("\n---", 3));
const BODY: string = SKILL.slice(FRONTMATTER.length);

/** One `# ` or `## ` section's body, up to the next heading of that level or higher, with line wraps folded to spaces. */
function section(heading: string): string {
    const start: number = BODY.indexOf(heading);
    expect(start, `missing section ${heading}`).toBeGreaterThan(-1);
    const level: string = heading.slice(0, heading.indexOf(" ") + 1);
    const rest: string = BODY.slice(start + heading.length);
    const next: RegExpMatchArray | null = rest.match(new RegExp(`\\n#{1,${level.length - 1}} `));
    return (next === null ? rest : rest.slice(0, next.index)).replace(/\s+/g, " ");
}

describe("/nxs.decision-review ships as a Nexus skill under its own name", () => {
    it("is authored at skills/nxs.decision-review with a name and a description", () => {
        expect(fs.existsSync(SKILL_PATH)).toBe(true);
        expect(FRONTMATTER).toMatch(/^name: nxs\.decision-review$/m);
        expect(FRONTMATTER).toMatch(/^description: .+$/m);
    });

    it("says what it does and when to use it within the skill description limit", () => {
        const description: string = (FRONTMATTER.match(/^description: (.+)$/m) ?? ["", ""])[1];
        expect(description.length).toBeLessThanOrEqual(1024);
        expect(description).toMatch(/Use when/);
    });

    it("runs only when the lead invokes it, and hints at its argument", () => {
        expect(FRONTMATTER).toMatch(/^disable-model-invocation: true$/m);
        expect(FRONTMATTER).toMatch(/^argument-hint: .+$/m);
    });

    it("takes the epic's issue number or its record's, and nothing else", () => {
        const input: string = section("# User Input");
        expect(input).toMatch(/epic's issue number or its decision record's/);
        expect(input).toMatch(/bare number only/);
        expect(section("# Usage")).toMatch(/\/nxs\.decision-review 693/);
    });

    it("loads the run discipline and the issue-reference rule", () => {
        expect(BODY).toMatch(/Load the `nxs-run-discipline` skill/);
        expect(BODY).toMatch(/`nxs-issue-reference` skill/);
    });
});

describe("/nxs.decision-review writes nothing before the lead approves the draft", () => {
    const scope: string = section("# Scope");

    it("reads only until the draft gate", () => {
        expect(scope).toMatch(/Nothing is written to GitHub before the draft gate/);
    });

    it("never edits the record's body and never opens or closes the record", () => {
        expect(scope).toMatch(/never edits the record's body/);
        expect(scope).toMatch(/never reopens or closes the record/);
    });
});

describe("/nxs.decision-review starts with nexus decision-review prepare and refuses what it refuses", () => {
    const resolve: string = section("# Phase 0 — Resolve the epic, the record and the sources");

    it("resolves the epic, the record and the sources with one command, its argument quoted", () => {
        expect(resolve).toMatch(/nexus decision-review prepare '\$ARGUMENTS'/);
    });

    it("asks for the issue number on exit 2 and stops on exit 1 with the command's message", () => {
        expect(resolve).toMatch(/Exit 2:.*Ask the lead/);
        expect(resolve).toMatch(/Exit 1:.*verbatim and stop/);
        expect(resolve).toMatch(/\/nxs\.decision-record N/);
    });

    it("tells apart a record the lead wrote from one someone else wrote", () => {
        expect(resolve).toMatch(/`review-comment`/);
        expect(resolve).toMatch(/`revise-run`/);
    });

    it("takes the issues repository from the command, not from configuration", () => {
        expect(resolve).toMatch(/from `issuesRepo`, never again from configuration/);
    });
});

describe("/nxs.decision-review reads the issues as the authority, not the record", () => {
    const sources: string = section("# Phase 1 — Read the sources, in order of authority");

    it("puts the lead's decisions and the issues above the record", () => {
        expect(sources.indexOf("lead's decisions")).toBeLessThan(sources.indexOf("The decision record"));
        expect(sources.indexOf("The epic and its stories")).toBeLessThan(sources.indexOf("The decision record"));
    });

    it("asks the lead for decisions made outside GitHub instead of guessing them", () => {
        expect(sources).toMatch(/ask the lead/i);
    });

    it("reads every issue the record cites, so a claim about another issue is checked", () => {
        expect(sources).toMatch(/every issue the record cites/i);
        expect(sources).toMatch(/`cited`/);
    });

    it("reads the sources the command wrote, whole, and treats an unreadable one as unconfirmed", () => {
        expect(sources).toMatch(/before judging anything, whole/);
        expect(sources).toMatch(/`unreadable` entry is unconfirmed/);
    });
});

describe("/nxs.decision-review checks the record for drift and over-specification", () => {
    const checks: string = section("# Phase 2 — Dissect the record");

    it.each([
        ["drift", /comes? back/],
        ["over-specification", /no criterion, metric or story asks for/],
        ["unbacked guarantees", /no acceptance criterion behind it/],
        ["ownership calls", /assigns? work to another epic or team/],
        ["obligations handed to issues", /does the cited issue say it/],
        ["phantom capabilities", /no user can reach/],
        ["concept reversals", /reverses? a rule on a concept page/],
        ["inconsistent defaults", /behaves? differently from the same thing elsewhere/],
        ["permanent costs", /forever/],
        ["customer failure modes", /partly written/],
        ["blockers on other records", /override/],
        ["sizing", /size/],
    ])("checks %s", (_name: string, pattern: RegExp) => {
        expect(checks).toMatch(pattern);
    });

    it("verifies a finding against the source before raising it", () => {
        expect(checks).toMatch(/Verify every finding/);
    });
});

describe("/nxs.decision-review walks the open choices with the lead one at a time", () => {
    const walk: string = section("# Phase 4 — Walk the choices, one per message (MANDATORY STOPS)");

    it("asks one choice per message, in plain prose, not through a choice widget", () => {
        expect(walk).toMatch(/one choice per message/);
        expect(walk).toMatch(/not `AskUserQuestion`/);
    });

    it("gives a concrete case, options and a recommendation", () => {
        expect(walk).toMatch(/concrete case/);
        expect(walk).toMatch(/\(Recommended\)|recommendation/);
    });

    it("records the lead's answer as given and states its reading when the answer reshapes an option", () => {
        expect(walk).toMatch(/states how it read the answer/);
    });

    it("answers a question or a challenged premise before asking again", () => {
        expect(walk).toMatch(/challenges a premise/);
        expect(walk).toMatch(/exact lines/);
    });
});

describe("/nxs.decision-review drafts the outcome issues-first and gates it", () => {
    const draft: string = section("# Phase 5 — Draft the outcome");
    const gate: string = section("# Phase 6 — Draft gate (MANDATORY STOP)");
    const apply: string = section("# Phase 7 — Apply");

    it("changes the issues before the record, because the issues are the source of truth", () => {
        expect(draft).toMatch(/issue changes come first/);
    });

    it("drafts a review comment for someone else's record and a revise run for the lead's own", () => {
        expect(draft).toMatch(/review comment/);
        expect(draft).toMatch(/\/nxs\.decision-record <EPIC> --revise/);
    });

    it("shows the whole draft and the numbered list of writes before any write", () => {
        expect(gate).toMatch(/whole comment/);
        expect(gate).toMatch(/numbered list of every write/);
    });

    it("applies the issue changes, reads them back, then posts the comment with the real numbers", () => {
        expect(apply.indexOf("Issue changes")).toBeLessThan(apply.indexOf("Post the review comment"));
        expect(apply).toMatch(/Read each issue back/);
        expect(apply).toMatch(/placeholder/);
        expect(apply).toMatch(/grep -n '#NEW-'/);
    });
});
