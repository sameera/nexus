/**
 * What `/nxs.epic` did before it filed through `nexus epic-file`, and still does (epic #1310,
 * decision record #1399, "Existing behaviour to preserve"). The command does the filing, so each
 * guarantee about an issue is pinned on what the command does when it is run.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type Created, type DraftStory, FAIL, type Outcome, type Platform, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const STAGE: string = fs.readFileSync(path.join(REPO_ROOT, "components/commands/nxs.epic.md"), "utf8");

const promoting = (run: Run): string[] => ["--draft", run.draft, "--promote", "42"];
const inputs = (): Record<string, string> => ({ "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) });
const titles = (gh: Platform): string[] => gh.created.map((made: Created) => made.title);

/** A platform holding the stub #42 an epic is planned from. */
function withStub(meta: string = "", fails: (args: string[]) => boolean = () => false): Platform {
    const gh: Platform = platform((args: string[]) => (fails(args) ? FAIL() : undefined));
    gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
    gh.bodies["42"] = `A goal.\n${meta}`;
    return gh;
}

describe("a promotion", () => {
    it.each(["no story fails", "a story fails and the run is repeated"])("fills in the stub's own issue and creates no second epic when %s (1310:G39)", (how: string) => {
        let broken: boolean = how !== "no story fails";
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Beta" }]));
        const gh: Platform = withStub("", (args: string[]) => broken && args[1] === "create" && args.includes("Beta"));
        file(run, gh, promoting(run));
        if (broken) {
            broken = false;
            file(run, gh);
        }
        expect(titles(gh)).toEqual(["Alpha", "Beta"]);
        expect(gh.bodies["42"]).toContain("A demo.");
        expect(gh.issues["42"].labels).toContain("epic");
        expect(gh.issues["42"].labels).not.toContain("needs-refinement");
    });
});

describe("a run planned from a deferral of one story", () => {
    it("property: files no further deferral stub, whichever stories are left out (1310:G40)", () => {
        const meta = "\n## Meta\n\n- **source:** deferred from #7 (2026-01-01)\n- **deferred:** 1 story\n";
        for (let mask = 0; mask < 8; mask++) {
            const stories: DraftStory[] = [{ title: "Alpha" }, ...[0, 1, 2].map((place: number) => ({ title: `Extra ${place}`, unticked: (mask & (1 << place)) !== 0 }))];
            const run: Run = checkout(draftText(stories), { run: inputs() });
            const gh: Platform = withStub(meta);
            const { code } = file(run, gh, promoting(run));
            expect(code, `mask ${mask}`).toBe(0);
            expect(titles(gh), `mask ${mask}`).toEqual(stories.filter((story: DraftStory) => !story.unticked).map((story: DraftStory) => story.title));
        }
    });
});

describe("the needs-design label", () => {
    it.each([
        ["S", false],
        ["M", true],
        ["L", true],
        ["XL", true],
    ])("property: an epic of complexity %s carries it: %s (1310:G41)", (complexity: string, carries: boolean) => {
        const run: Run = checkout(draftText([{ title: "Alpha" }], { frontmatter: { complexity } }));
        const gh: Platform = platform();
        const { code, result }: Outcome = file(run, gh);
        expect(code).toBe(0);
        const epic: string = (result.epic?.issue as string).slice(1);
        expect(gh.issues[epic].labels.includes("needs-design")).toBe(carries);
    });
});

describe("the run's source file", () => {
    it.each([
        ["a plain filing", false, false],
        ["a promotion", true, false],
        ["a repeat after a failed create", false, true],
        ["a repeated promotion", true, true],
    ])("property: none of its text reaches GitHub in %s with a deferral (1310:G42)", (_: string, promotes: boolean, fails: boolean) => {
        const secrets: string[] = ["SECRET-PASTE", "a customer's name: Zed Quux", "```\nTOKEN-9f3a\n```"];
        const stories: DraftStory[] = [{ title: "Alpha" }, { title: "Later", unticked: true }, { title: "Much later", unticked: true }];
        const run: Run = checkout(draftText(stories), { run: { ...inputs(), "source.md": `${secrets.join("\n\n")}\n`, "stub-source.md": "STUB-SECRET\n" } });
        let broken: boolean = fails;
        const gh: Platform = withStub("", (args: string[]) => broken && args[1] === "create" && args.includes("Alpha"));
        let outcome: Outcome = file(run, gh, promotes ? promoting(run) : undefined);
        if (broken) {
            broken = false;
            outcome = file(run, gh);
        }
        expect(outcome.code).toBe(0);
        const sent: string = JSON.stringify([gh.calls, gh.created, gh.bodies, gh.issues]);
        for (const text of ["SECRET-PASTE", "Zed Quux", "TOKEN-9f3a", "STUB-SECRET"]) expect(sent).not.toContain(text);
    });
});

describe("the oversized path", () => {
    const OVERSIZED: string = STAGE.slice(STAGE.indexOf("## Phase 2b —"), STAGE.indexOf("## Phase 3 —"));

    it("still files its initiative and stubs through the batch filer, not through nexus epic-file (1310:G43)", () => {
        expect(OVERSIZED).toContain('nexus create-story "${RUN_DIR}"');
        expect(OVERSIZED).toContain('nexus create-story "${RUN_DIR}/initiative"');
        expect(OVERSIZED).not.toContain("nexus epic-file");
    });
});
