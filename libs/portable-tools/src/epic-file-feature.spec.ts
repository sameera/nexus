/** `nexus epic-file` where features are issues (epic #1430, decision record #1435, D8 and D9). */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { FAIL, checkout, draftText, file, platform, type DraftStory, type Platform, type Run } from "./epic-file-fixtures.js";
import { authoredComponentRoot } from "./vendor-components.js";

const ISSUES = { features: "labels", "feature-label": "feature" };
const STORIES: DraftStory[] = [{ title: "Alpha" }, { title: "Later", unticked: true }];
const stubInput: Record<string, string> = { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) };

const featureless = (frontmatter: Record<string, string> = {}): Run =>
    checkout(draftText([{ title: "Alpha" }], { frontmatter: { feature_path: "", ...frontmatter } }), { github: ISSUES });

describe("epic-file — a draft that names no feature", () => {
    it.each([[[]], [["--stop-before-filing"]]])("lists the missing feature and writes nothing with %j (1430:G18, 1430:G19)", (more: string[]) => {
        const run: Run = featureless();
        const gh: Platform = platform();
        const { result } = file(run, gh, ["--draft", run.draft, ...more]);
        expect(result.toSupply.join("\n")).toContain("feature, which is missing");
        expect(gh.writes()).toEqual([]);
    });

    it("is refused when its feature is in another repository, also with a name and path (1430:G19, 1430:G35)", () => {
        const run: Run = featureless({ feature: "Onboarding", feature_path: "docs/features/onboarding", feature_issue: '"other/place#7"' });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(JSON.stringify(result.refusals)).toContain("another repository");
        expect(gh.writes()).toEqual([]);
    });
});

describe("epic-file — a run that filed its epic before a feature was required", () => {
    it("completes without the unplanned epic and names the left-out stories and the reason (1430:G20)", () => {
        const run: Run = checkout(draftText(STORIES), { run: stubInput });
        const broken: Platform = platform((args: string[]) => (args.join(" ").includes("deferred scope") && args[1] === "create" ? FAIL("HTTP 502") : undefined));
        expect(file(run, broken).code).toBe(1);

        fs.appendFileSync(path.join(run.root, ".nexus", "config", "settings.yml"), "\n  features: labels\n  feature-label: feature\n");
        const gh: Platform = platform();
        gh.issues = broken.issues;
        gh.bodies = broken.bodies;
        const { result } = file(run, gh);
        expect(gh.created).toEqual([]);
        expect(result.noStub?.stories).toEqual(["Later"]);
        expect(result.noStub?.reason).toContain("no feature issue");
        expect(result.remaining.join("\n")).not.toContain("deferral stub");
    });
});

describe("stage text", () => {
    const root: string = authoredComponentRoot(__dirname);
    const read = (...parts: string[]): string => fs.readFileSync(path.join(root, ...parts), "utf8").replace(/\s+/g, " ");

    it("epic asks for a feature when the promoted stub or the discovery names none (1430:G21)", () => {
        expect(read("commands", "nxs.epic.md")).toMatch(/promoted stub or (the|a) discovery (that )?names no feature/i);
    });

    it("decision review files every epic through a filing command (1430:G24)", () => {
        const skill: string = read("skills", "nxs.decision-review", "SKILL.md");
        expect(skill).toContain("nexus create-story");
        expect(skill).toContain("nexus create-epic");
        expect(skill).toMatch(/never .{0,60}`gh issue create`/i);
    });
});
