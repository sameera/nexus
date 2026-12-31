import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type RunResult } from "../gh";
import { OK, checkoutWith, filingPlatform, recordingIo, scratch, writeItem } from "./fixtures";
import { runCreateStory } from "./run";

const REPO = "acme/tracker";

const repo = (github: Record<string, string> = {}): string => checkoutWith({ classification: "labels", "story-repo": REPO, "epic-repo": REPO, project: "none", features: "labels", ...github });

const item = (ref: string, labels: string, extra = "", body = "A goal.\n"): string => `---\nref: ${ref}\ntitle: "Item ${ref}"\nlabels: [${labels}]\n${extra}---\n\n${body}`;

const named = (ref: string): string => item(ref, "needs-refinement", 'feature_issue: "#5"\n', "A goal.\n\n## Meta\n\n- **feature issue:** #5\n");

const bodies: string[] = [];
const answers = (args: string[]): RunResult | undefined => {
    if (args[0] === "issue" && args[1] === "create") bodies.push(fs.readFileSync(args[args.indexOf("--body-file") + 1], "utf8"));
    if (args[0] === "api" && args[1] === "graphql" && args.some((a) => a.includes("relatesTo"))) {
        const n: string = args.find((a) => a.startsWith("num="))?.slice(4) ?? "";
        return OK(JSON.stringify({ data: { repository: { issue: { id: `ID_${n}`, issueType: null, labels: { nodes: n === "5" ? [{ name: "feature" }] : [] }, relatesTo: { nodes: [] } } } } }));
    }
    return undefined;
};

function file(root: string, items: string[], argv: string[] = []) {
    fs.rmSync(scratch(root), { recursive: true, force: true });
    fs.mkdirSync(scratch(root));
    items.forEach((content, i) => writeItem(root, `STORY-${i}.md`, content));
    bodies.length = 0;
    const gh = filingPlatform(answers);
    const io = recordingIo(root);
    const code: number = runCreateStory([scratch(root), ...argv], io, gh.env);
    return { code, io, calls: gh.calls };
}

describe("create-story — an epic names its feature", () => {
    it("refuses the whole batch, naming every such item and writing nothing (1430:G16)", () => {
        const run = file(repo(), [named("A"), item("B", "needs-refinement"), item("C", "needs-refinement", 'feature_issue: "#5"\n')]);
        expect(run.code).toBe(1);
        expect(run.io.all()).toContain("STORY-1.md");
        expect(run.io.all()).toContain("STORY-2.md");
        expect(run.io.all()).not.toContain("STORY-0.md");
        expect(run.calls).toEqual([]);
    });

    it("treats the unplanned label as an epic where issues are typed, whatever its case (1430:G17)", () => {
        const run = file(repo({ classification: "types", "epic-type": "Epic", "story-type": "Story" }), [item("A", "Needs-Refinement")]);
        expect(run.code).toBe(1);
        expect(run.calls).toEqual([]);
    });

    it("shortens a reference that spells the epic repository out, and refuses another (1430:G35)", () => {
        const spelled = item("A", "needs-refinement", `feature_issue: "${REPO}#5"\n`, `## Meta\n\n- **feature issue:** ${REPO}#5\n`);
        expect(file(repo(), [spelled]).code).toBe(0);
        expect(bodies[0]).toContain("- **feature issue:** #5");
        const other = file(repo(), [spelled.replaceAll(REPO, "other/place")]);
        expect(other.code).toBe(1);
        expect(other.io.all()).toContain("another repository");
    });

    it("files stories and other items that name no feature, reading nothing for them (1430:G25)", () => {
        const run = file(repo(), [item("A", "story"), item("B", "task"), item("C", "initiative"), item("D", "feature")]);
        expect(run.code).toBe(0);
        expect(run.calls.some((c) => c.join(" ").includes("graphql"))).toBe(false);
    });

    it("files an epic that names no feature as before where features live in the docs tree (1430:G26)", () => {
        expect(file(repo({ features: "docs" }), [item("A", "needs-refinement")]).code).toBe(0);
    });

    it("refuses a named issue that does not read as a feature, creating nothing (1430:G32)", () => {
        const run = file(repo(), [named("A").replaceAll("#5", "#6")]);
        expect(run.code).toBe(1);
        expect(run.calls.some((c) => c[0] === "issue" && c[1] === "create")).toBe(false);
    });

    it("warns on a failed related link and still files (1430:G33)", () => {
        const root: string = repo();
        writeItem(root, "STORY-0.md", named("A"));
        const gh = filingPlatform((args) => (args.some((a) => a.startsWith("query=mutation")) ? { status: 1, stdout: "", stderr: "HTTP 502" } : answers(args)));
        const io = recordingIo(root);
        expect(runCreateStory([scratch(root)], io, gh.env)).toBe(0);
        expect(io.all()).toMatch(/could not link/);
        expect(fs.existsSync(path.join(scratch(root), "STORY-0.md"))).toBe(true);
    });
});
