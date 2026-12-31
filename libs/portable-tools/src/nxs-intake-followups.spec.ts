/**
 * Epic #1192, story #1196: the follow-ups intake files name the feature it settled, and the
 * guarantees of the record that no other story's spec pins by an epic-qualified name.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { readWorkItem } from "../../delivery-config/src/story-filer/frontmatter.js";
import { parseIssueAt } from "../../delivery-config/src/feature-link.js";
import { namedFeatureIssue } from "@nexus/delivery-config/epic-feature";
import { authoredComponentRoot } from "./vendor-components.js";

const SRC_DIR: string = __dirname;

function component(...parts: string[]): string {
    return fs.readFileSync(path.join(authoredComponentRoot(SRC_DIR), ...parts), "utf8");
}

const flatten = (text: string): string => text.replace(/\s+/g, " ");

const INTAKE: string = component("commands", "nxs.intake.md");
const EPIC: string = component("commands", "nxs.epic.md");
const FIX: string = component("commands", "nxs.fix.md");
const DISTILL: string = component("commands", "nxs.distill.md");
const NONEPIC: string = component("skills", "nxs-distill-nonepic-entries", "SKILL.md");

/** The text of Phase 6.5, where intake files its kept follow-ups. */
function phase65(): string {
    const start: number = INTAKE.indexOf("# Phase 6.5");
    const end: number = INTAKE.indexOf("# Phase 7", start);
    return INTAKE.slice(start, end);
}

describe("intake follow-ups name their feature (story #1196, epic #1192)", () => {
    it("names the settled feature in each follow-up the way an epic stub does: the feature path, and the feature issue line (1192:G18)", () => {
        const phase: string = phase65();
        expect(phase).toMatch(/- \*\*feature:\*\* <feature-path>/);
        expect(phase).toMatch(/- \*\*feature issue:\*\* #N/);
        expect(phase).toMatch(/feature_issue: "#N"/);
        // Both stub forms carry the same two Meta lines.
        expect(EPIC).toMatch(/- \*\*feature:\*\* <feature-path>/);
        expect(EPIC).toMatch(/- \*\*feature issue:\*\* #<FEATURE_ISSUE>/);
    });

    it("names the feature issue as a bare #N in both stub lines, never owner/repo#N, as an epic stub does (1192:G18)", () => {
        const phase: string = phase65();
        expect(phase).not.toMatch(/- \*\*feature issue:\*\*[^\n]*owner\/repo#N/);
        expect(phase).not.toMatch(/feature_issue:[^\n]*owner\/repo#N/);
        expect(flatten(phase)).not.toMatch(/The `feature_issue` value is the `feature_issue` Phase 7 writes/);
        expect(flatten(phase)).toMatch(/not `owner\/repo#N`|never `owner\/repo#N`/);
    });

    it("writes a Meta line the stub reader parses back to the feature issue number, exactly as the template shows it (1192:G18)", () => {
        const line: RegExpMatchArray | null = phase65().match(/^[ \t]*(- \*\*feature issue:\*\*[^\n]*)$/m);
        expect(line).not.toBeNull();
        const written: string = line![1].replace("#N", "#42");
        const meta: string = `## Meta\n\n- **feature:** docs/features/x\n${written}\n`;
        expect(namedFeatureIssue(meta)).toBe(42);
    });

    it("writes a frontmatter line the filer reads back to the feature issue, exactly as the template shows it (1192:G18)", () => {
        const line: RegExpMatchArray | null = phase65().match(/^[ \t]*(feature_issue:[^\n]*)$/m);
        expect(line).not.toBeNull();
        const template: string = line![1];
        expect(template).not.toMatch(/#(?!N")/);
        const written: string = template.replace("#N", "#42");
        const item = readWorkItem("STORY-x.md", `---\n${written}\n---\n\n## Meta\n`);
        expect(parseIssueAt(item.featureIssue, { owner: "o", name: "r" })).toEqual({ owner: "o", name: "r", number: "42" });
    });

    it("states that nothing follows the value of the key or of the Meta line (1192:G18)", () => {
        const flat: string = flatten(phase65());
        expect(flat).toMatch(/`feature_issue` key and the `feature issue` Meta line only when/);
        expect(flat).toMatch(/nothing after the value in either/);
    });

    it("writes the feature's recorded path, not its name, and forms a path for a new feature the way epic planning does (1192:G18)", () => {
        const flat: string = flatten(phase65());
        expect(flat).toMatch(/recorded path, not its name|path, not (the|its) name/i);
        expect(flat).toMatch(/matches no existing feature[\s\S]{0,300}<docs-root>\/features\/<slug>/i);
    });

    it("gives every kept follow-up the same feature (1192:G18)", () => {
        expect(flatten(phase65())).toMatch(/every kept follow-up (gets|carries|names) the same feature/i);
    });

    it("writes no feature line and no feature issue line when the lead left the feature empty (1192:G18)", () => {
        const flat: string = flatten(phase65());
        expect(flat).toMatch(/left the feature empty, write no feature line and no feature issue line/i);
    });

    it("never makes the feature issue a parent of a follow-up (1192:G18)", () => {
        expect(flatten(phase65())).toMatch(/never (make|makes) the feature issue a `?parent:?`?|never a `parent:`/i);
    });

    it("leaves planning unchanged: a stub naming its feature is planned under it without asking (1192:G21)", () => {
        // The planning side already reads the feature from the stub's Meta and skips the question.
        expect(EPIC).toMatch(/Read `feature`\/`feature_path` from the body's meta block, and the `feature issue` line/);
        expect(EPIC).toMatch(/\*\*Promotion mode\*\* → already resolved: the `feature_path` recorded in the stub issue's meta block/);
        expect(flatten(phase65())).toMatch(/planning (does not change|reads the feature)/i);
    });
});

describe("guarantees of the record kept from before (epic #1192)", () => {
    it("writes the concept store only through the reviewed distillation pull request, and a feature page line rides that same PR (1192:G22)", () => {
        expect(flatten(DISTILL)).toMatch(/The PR merge is the authoritative write/);
        expect(flatten(NONEPIC)).toMatch(/same branch|distill branch|distillation PR/i);
        expect(DISTILL).toMatch(/Never writes \.nexus\/concepts\/ on main|never write.*concept/i);
    });

    it("shows in the distillation PR description everything the checkpoint shows, including where each change is recorded (1192:G23)", () => {
        const flat: string = flatten(NONEPIC);
        expect(flat).toMatch(/Feature records — where each change is recorded/);
        expect(flat).toMatch(/PR body[\s\S]{0,200}lists[\s\S]{0,200}feature/i);
        expect(flat).toMatch(/PR (body|description)[\s\S]{0,300}(not-recorded|not recorded|unmatched)|(not-recorded|not recorded|unmatched)[\s\S]{0,300}PR (body|description)/i);
    });

    it("keeps /nxs.fix asking for exactly two things, the feature staying optional (1192:G26)", () => {
        const flat: string = flatten(FIX);
        expect(flat).toMatch(/feature the fix belongs to\*\* — \*\*optional\*\*, and it may be left empty/);
        expect(FIX).toMatch(/Then cover exactly \*\*two\*\* things, in one prompt/);
    });
});
