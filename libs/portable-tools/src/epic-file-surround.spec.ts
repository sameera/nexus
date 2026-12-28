/**
 * Story #1313 — the command attaches assets, confirms the feature link and writes navigation where
 * features are recorded in the docs tree.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
    type CheckoutOptions,
    type Created,
    type DraftStory,
    FAIL,
    type Outcome,
    type Platform,
    REPO,
    type Run,
    checkout,
    draftText,
    file,
    platform,
} from "./epic-file-fixtures.js";

const PATH = "docs/features/onboarding";
const STATEMENT = "New users reach a first result.";
const MARKER = "<!-- nexus:discovery-gists -->";
const STORIES: DraftStory[] = [{ title: "Alpha", notes: "See mocks/flow.md for the flow." }, { title: "Beta" }];

const inputs = (values: object): Record<string, string> => ({ "epic-file.inputs.json": JSON.stringify(values) });

const featureDraft = (stories: DraftStory[] = STORIES, extra: Record<string, string> = {}): string =>
    draftText(stories, { frontmatter: { feature: '"Onboarding"', feature_path: PATH, ...extra } });

/** A checkout that records features as issues. */
function asIssues(options: CheckoutOptions = {}, extra: Record<string, string> = {}): Run {
    return checkout(featureDraft(STORIES, extra), {
        github: { features: "labels", "feature-label": "feature" },
        run: inputs({ statement: STATEMENT }),
        ...options,
    });
}

const assetList = (...paths: string[]): string =>
    JSON.stringify({ state: "available", assets: paths.map((p: string) => ({ path: p, filename: path.basename(p), kind: "document" })) });

const withAssets = (options: CheckoutOptions = {}): Run =>
    checkout(draftText(STORIES, { description: "A demo of the flow in mocks/flow.md." }), {
        run: { "assets.json": assetList("mocks/flow.md", "mocks/unused.md") },
        files: { "mocks/flow.md": "# Flow\n", "mocks/unused.md": "# Unused\n" },
        ...options,
    });

const titled = (gh: Platform, title: string): Created => gh.created.find((c: Created) => c.title === title) as Created;
const titles = (gh: Platform): string[] => gh.created.map((c: Created) => c.title);
const read = (run: Run, relative: string): string => fs.readFileSync(path.join(run.root, relative), "utf8");
const count = (text: string, part: string): number => text.split(part).length - 1;

/** Every file of the checkout outside the run folder, with its content. */
function outside(run: Run, dir: string = run.root): Record<string, string> {
    const found: Record<string, string> = {};
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full: string = path.join(dir, entry.name);
        if (full === path.join(run.root, ".nexus", "tmp")) continue;
        if (entry.isDirectory()) Object.assign(found, outside(run, full));
        else found[path.relative(run.root, full)] = fs.readFileSync(full, "utf8");
    }
    return found;
}

/** A platform whose fault can be switched off, so a later run of it succeeds. */
function faulty(fault: (args: string[]) => boolean): { gh: Platform; heal: () => void } {
    let broken = true;
    const gh: Platform = platform((args: string[]) => (broken && fault(args) ? FAIL("down") : undefined));
    return { gh, heal: (): void => void (broken = false) };
}

describe("assets", () => {
    it("attaches each asset to the issues that name it and lists the ones no body names (1309:G23)", () => {
        const run: Run = withAssets();
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        const alpha: string = titled(gh, "Alpha").number;
        const epic: string = titled(gh, "Demo epic").number;
        for (const number of [epic, alpha]) {
            expect(gh.bodies[number]).not.toContain("mocks/flow.md");
            expect(gh.bodies[number]).toContain(`/issues/${number}/artifacts/1`);
        }
        expect(gh.bodies[titled(gh, "Beta").number]).not.toContain("artifacts");
        expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: `#${alpha}`, url: `https://github.com/${REPO}/issues/${alpha}/artifacts/1`, state: "attached" });
        expect(result.assets).toContainEqual({ path: "mocks/unused.md", issue: null, url: null, state: "not-named" });
        const lastCreate: number = gh.calls.map((args) => args[1] === "create" && args[0] === "issue").lastIndexOf(true);
        expect(gh.calls.findIndex((args) => args[1] === "artifact" && args[2] === "create")).toBeGreaterThan(lastCreate);
    });

    it("keeps reporting the unnamed asset on a repeat and attaches nothing twice (1309:G23)", () => {
        const run: Run = withAssets();
        let broken = true;
        let beta = "";
        const gh: Platform = platform((args: string[]) => {
            if (args[1] === "create" && args.includes("Beta") && args[0] === "issue") beta = "asked";
            return broken && args[1] === "artifact" && args[2] === "create" && beta !== "" && args[3] !== "100" ? FAIL("down") : undefined;
        });
        const first: Outcome = file(run, gh);
        expect(first.result.completion).toBe("incomplete");
        expect(first.result.remaining.join("\n")).toContain("mocks/flow.md");
        broken = false;
        const { result } = file(run, gh);
        expect(result.completion).toBe("complete");
        expect(gh.issues["100"].artifacts).toHaveLength(1);
        expect(result.assets.map((asset) => asset.state)).toContain("not-named");
    });

    it("property: every declared asset is attached where it is named, or listed as not named (1309:G23)", () => {
        const names: string[] = ["a.md", "b.md", "c.md"];
        for (let mask = 0; mask < 8; mask++) {
            const named: string[] = names.filter((_: string, i: number) => mask & (1 << i));
            const run: Run = checkout(draftText([{ title: "Alpha" }], { description: `Uses ${named.join(" and ") || "nothing"} here.` }), {
                run: { "assets.json": assetList(...names) },
                files: Object.fromEntries(names.map((name: string) => [name, `${name}\n`])),
            });
            const { code, result } = file(run, platform());
            expect(code, `mask ${mask}`).toBe(0);
            const stateOf = (name: string): string[] => result.assets.filter((asset) => asset.path === name).map((asset) => asset.state);
            for (const name of names) expect(stateOf(name), `mask ${mask}, ${name}`).toEqual([named.includes(name) ? "attached" : "not-named"]);
        }
    });

    it.each(["mocks/story-01/flow.png", "mocks/STORY-01/flow.png"])("writes nothing when a named asset's path %s reads as a batch reference (1309:G23)", (asset: string) => {
        const run: Run = checkout(draftText([{ title: "Alpha", notes: `See ${asset}.` }]), { run: { "assets.json": assetList(asset) }, files: { [asset]: "png" } });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals.map((r) => r.reason).join("\n")).toContain(asset);
    });

    it("does not call an asset attached because its path is gone from the issue (1309:G23)", () => {
        const run: Run = withAssets();
        const gh: Platform = platform((args: string[]) => {
            if (args[1] === "artifact" && args[2] === "list") gh.bodies["100"] = "Rewritten by hand.";
            if (args[0] === "issue" && args[1] === "view" && args[2] === "100" && args.includes("body")) gh.bodies["100"] = "Rewritten by hand.";
            return undefined;
        });
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: "#100", url: null, state: "pending" });
        expect(result.remaining.join("\n")).toMatch(/mocks\/flow\.md to #100/);
    });

    it.each([
        ["a fragment", "[flow](mocks/flow.md#login)"],
        ["a fragment on an image", "![flow](mocks/flow.md#login)"],
        ["a query", "[flow](mocks/flow.md?plain=1)"],
        ["the path as the label of another link", "[mocks/flow.md](https://example.test/flow)"],
    ])("writes nothing when a body links the asset with %s, which no attach replaces (1309:G14, 1309:G23)", (_: string, link: string) => {
        for (const [body, plain] of [["Alpha", "See mocks/flow.md for"], ["epic", "the flow in mocks/flow.md."]]) {
            const run: Run = withAssets();
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace(plain, plain.replace("mocks/flow.md", link)));
            const gh: Platform = platform();
            const { code, result } = file(run, gh);
            expect(code, body).toBe(1);
            expect(gh.writes(), body).toEqual([]);
            expect(result.refusals, body).toEqual([expect.objectContaining({ body, line: expect.any(Number), reason: expect.stringContaining(link) })]);
        }
    });

    it("files every form of naming an asset that the attach replaces (1309:G23)", () => {
        const forms: string[] = ["mocks/flow.md", "[flow](mocks/flow.md)", "![flow](mocks/flow.md)", '[flow](mocks/flow.md "The flow")', "[flow](<mocks/flow.md>)", "`mocks/flow.md`", "mocks/flow.md#login"];
        for (const form of forms) {
            const run: Run = withAssets();
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("See mocks/flow.md for", `See ${form} and [other](https://example.test/#login) for`));
            expect(file(run, platform()).code, form).toBe(0);
        }
    });

    it("stays open while the issue still links the local path, and a repeat finishes once it does not (1309:G23)", () => {
        const run: Run = withAssets();
        // Somebody edits the issue before the attach reads it.
        const gh: Platform = platform((args: string[], made: Created[]) => {
            const alpha: Created | undefined = made.find((c: Created) => c.title === "Alpha");
            if (alpha !== undefined && args[1] === "view" && args[2] === alpha.number) {
                gh.bodies[alpha.number] = gh.bodies[alpha.number].replace("See mocks/flow.md for", "See [flow](mocks/flow.md#login) for");
            }
            return undefined;
        });
        const { code, result } = file(run, gh);
        const alpha: string = titled(gh, "Alpha").number;
        expect(code).toBe(1);
        expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: `#${alpha}`, url: null, state: "pending" });
        expect(result.remaining.join("\n")).toMatch(new RegExp(`mocks/flow\\.md .*#${alpha}`));
        gh.bodies[alpha] = gh.bodies[alpha].replace("mocks/flow.md#login", `https://github.com/${REPO}/issues/${alpha}/artifacts/1`);
        expect(file(run, gh).code).toBe(0);
        expect(gh.issues[alpha].artifacts).toHaveLength(1);
    });

    it("is attached when only the label of the link to it still reads as the path (1309:G23)", () => {
        const run: Run = withAssets();
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("See mocks/flow.md for", "See [mocks/flow.md](mocks/flow.md) for"));
        expect(file(run, platform()).code).toBe(0);
    });

    it("is pending when the body cannot be read after the attach (1309:G23)", () => {
        let edited = false;
        const gh: Platform = platform((args: string[]) => {
            if (args[1] === "edit" && args[2] === "100" && args.includes("--body-file")) edited = true;
            return edited && args[1] === "view" && args[2] === "100" && args.includes("body") ? FAIL("down") : undefined;
        });
        const { result } = file(withAssets(), gh);
        expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: "#100", url: null, state: "pending" });
    });

    it.each([
        ["the deferral stub's line", { stub: { line: "The flow in mocks/flow.md is unbuilt.", estimate: "S" }, statement: STATEMENT }],
        ["the feature's statement", { stub: { line: "Unbuilt.", estimate: "S" }, statement: "Users see mocks/flow.md." }],
    ])("writes nothing when %s names a declared asset (1309:G23)", (_: string, values: object) => {
        const run: Run = checkout(featureDraft([{ title: "Alpha" }, { title: "Later", unticked: true }]), {
            github: { features: "labels", "feature-label": "feature" },
            run: { ...inputs(values), "assets.json": assetList("mocks/flow.md") },
            files: { "mocks/flow.md": "# Flow\n" },
        });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toEqual([expect.objectContaining({ reason: expect.stringContaining("mocks/flow.md") })]);
    });

    it("reports an attach that was never recorded as made earlier (1309:G23)", () => {
        const run: Run = withAssets();
        const { gh, heal } = faulty((args) => args.join(" ").includes("sub_issues"));
        file(run, gh);
        const record: string = path.join(run.runDir, "epic-filing.json");
        fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(fs.readFileSync(record, "utf8")), attached: {} }));
        heal();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.assets.filter((asset) => asset.path === "mocks/flow.md").map((asset) => asset.state)).toEqual(["attached-earlier", "attached-earlier"]);
        expect(gh.issues["100"].artifacts).toHaveLength(1);
    });

    it("writes nothing when a declared asset is missing", () => {
        const run: Run = withAssets({ files: {} });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.ended).toBe("refused");
        expect(result.refusals.map((r) => r.reason).join("\n")).toContain("mocks/flow.md");
        expect(gh.writes()).toEqual([]);
    });
});

describe("the feature issue", () => {
    it("creates and closes it before the epic, which names it (1309:G4, 1309:G24)", () => {
        const run: Run = asIssues();
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Onboarding", "Demo epic", "Alpha", "Beta"]);
        const feature: Created = gh.created[0];
        expect(feature.body).toContain(STATEMENT);
        expect(feature.labels).toContain("feature");
        const closed: number = gh.calls.findIndex((args) => args.includes("PATCH"));
        const epicCreate: number = gh.calls.findIndex((args) => args[1] === "create" && args.includes("Demo epic"));
        expect(closed).toBeGreaterThan(-1);
        expect(closed).toBeLessThan(epicCreate);
        expect(titled(gh, "Demo epic").body).toContain(`#${feature.number}`);
        expect(result.featureIssue).toEqual({ issue: `#${feature.number}`, created: "this-call" });
        expect(gh.issues[feature.number].related).toContain(titled(gh, "Demo epic").number);
    });

    it("goes on when the close fails and is complete only after a repeat closes it (1309:G24)", () => {
        const run: Run = asIssues();
        const { gh, heal } = faulty((args) => args.includes("PATCH"));
        const first: Outcome = file(run, gh);
        expect(first.result.completion).toBe("incomplete");
        expect(first.result.remaining.join("\n")).toContain("#100");
        expect(titles(gh)).toContain("Beta");
        heal();
        const { code } = file(run, gh);
        expect(code).toBe(0);
        expect(gh.issues["100"].state).toBe("closed");
        expect(titles(gh)).toHaveLength(4);
    });

    it("creates no epic until the feature issue carries its marker, and a repeat sets it (1309:G35)", () => {
        const run: Run = asIssues();
        let broken = true;
        const gh: Platform = platform((args: string[]) => {
            if (broken && args[0] === "issue" && args[1] === "edit" && args.includes("feature")) return FAIL("down");
            return undefined;
        });
        const stripping: Platform = platform((args: string[]) => {
            if (args[0] === "issue" && args[1] === "create" && broken) {
                const answered = gh.env.filer.runnerFor(run.root)(args);
                gh.issues["100"].labels = [];
                return answered;
            }
            return gh.env.filer.runnerFor(run.root)(args);
        });
        const first: Outcome = file(run, stripping);
        expect(first.result.failedStep).toBe("feature issue");
        expect(titles(gh)).toEqual(["Onboarding"]);
        broken = false;
        const { code } = file(run, stripping);
        expect(code).toBe(0);
        expect(gh.issues["100"].labels).toContain("feature");
        expect(titles(gh)).toEqual(["Onboarding", "Demo epic", "Alpha", "Beta"]);
    });

    it("names every step that remains when the marker cannot be read on a repeat that has its epic (1309:G7, 1309:G35)", () => {
        const run: Run = checkout(featureDraft([...STORIES, { title: "Later", unticked: true }]), {
            github: { features: "labels", "feature-label": "feature" },
            run: {
                ...inputs({ statement: STATEMENT, decisions: "Chosen.", stub: { line: "Later is unbuilt.", estimate: "S" } }),
                "assets.json": assetList("mocks/flow.md"),
            },
            files: { "mocks/flow.md": "# Flow\n" },
        });
        let fault: (args: string[]) => boolean = (args) => args[1] === "create" && args.includes("Beta");
        const gh: Platform = platform((args: string[]) => (fault(args) ? FAIL("down") : undefined));
        file(run, gh);
        fault = (args) => args[0] === "api" && args[1] === `repos/${REPO}/issues/100`;
        const { result } = file(run, gh);
        expect(result.failedStep).toBe("feature issue");
        expect(result.epic).toEqual({ issue: `#${titled(gh, "Demo epic").number}`, created: "earlier" });
        expect(result.stories.map((s) => s.title)).toEqual(["Alpha"]);
        const steps: string = result.remaining.join("\n");
        for (const step of [/mark #100/, /close .*#100/, /story issue: Beta/, /assets/, /decisions comment/, /deferral stub/]) expect(steps).toMatch(step);
        expect(steps).not.toMatch(/story issue: Alpha|create the epic/);
    });

    it.each([
        ["a provenance label", "Users reach a result `[inferred]`"],
        ["a drafting mark", "Users reach {{result}}."],
        ["a batch reference", "Users reach what STORY-01 builds."],
        ["more than one line", "Users reach a result.\n\n- [ ] And more."],
    ])("writes nothing when the statement holds %s (1309:G3, 1309:G14)", (_: string, statement: string) => {
        const gh: Platform = platform();
        const { code, result } = file(asIssues({ run: inputs({ statement }) }), gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals.map((r) => r.reason).join("\n")).toContain("statement");
    });

    it("writes nothing for a feature name that would cut the work item's frontmatter short (1309:G14)", () => {
        const gh: Platform = platform();
        const { code, result } = file(asIssues({}, { feature: '"Onboarding --- first run"' }), gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals.map((r) => r.reason).join("\n")).toMatch(/feature name.*---/);
    });

    it("does not judge the name of a feature issue it reuses (1309:G33)", () => {
        const gh: Platform = platform();
        gh.issues["7"] = { title: "Onboarding", labels: ["feature"], type: null, parent: null, state: "open" };
        expect(file(asIssues({}, { feature: '"Onboarding --- first run"', feature_issue: '"#7"' }), gh).code).toBe(0);
    });

    it("is incomplete and keeps the run folder while the feature issue does not list the epic (1309:G25)", () => {
        const run: Run = asIssues();
        const { gh, heal } = faulty((args) => args.join(" ").includes("addRelatesTo"));
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toContain(`#${titled(gh, "Demo epic").number}`);
        expect(fs.existsSync(run.runDir)).toBe(true);
        heal();
        expect(file(run, gh).code).toBe(0);
    });

    it("completes when epic-repo is spelled in another letter case than GitHub's name (1309:G25)", () => {
        const run: Run = asIssues({ github: { features: "labels", "feature-label": "feature", "epic-repo": REPO.toUpperCase() } });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(result.remaining).toEqual([]);
        expect(code).toBe(0);
    });

    it("still names an epic the feature issue does not list when the case differs (1309:G25)", () => {
        const run: Run = asIssues({ github: { features: "labels", "feature-label": "feature", "epic-repo": REPO.toUpperCase() } });
        const { gh } = faulty((args) => args.join(" ").includes("addRelatesTo"));
        expect(file(run, gh).result.remaining.join("\n")).toContain(`link #${titled(gh, "Demo epic").number} to the feature issue`);
    });

    it("leaves a reused feature issue open or closed as it was (1309:G33)", () => {
        for (const state of ["open", "closed"] as const) {
            const run: Run = asIssues({}, { feature_issue: '"#7"' });
            const gh: Platform = platform();
            gh.issues["7"] = { title: "Onboarding", labels: ["feature"], type: null, parent: null, state };
            const { code, result } = file(run, gh);
            expect(code).toBe(0);
            expect(titles(gh)).toEqual(["Demo epic", "Alpha", "Beta"]);
            expect(gh.issues["7"].state).toBe(state);
            expect(result.featureIssue).toEqual({ issue: "#7", created: "earlier" });
        }
    });

    it("names a missing statement and writes nothing (1309:G15)", () => {
        const run: Run = asIssues({ run: {} });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.toSupply.join("\n")).toContain("statement");
        expect(gh.writes()).toEqual([]);
    });

    it("writes no feature folder, README or index row where features are issues (1309:G28)", () => {
        const run: Run = asIssues();
        const before = outside(run);
        const { code } = file(run, platform());
        expect(code).toBe(0);
        const after = outside(run);
        delete after[".nexus/config/settings.yml"];
        delete before[".nexus/config/settings.yml"];
        expect(after).toEqual(before);
    });
});

describe("the decisions comment", () => {
    const run = (): Run => checkout(draftText(STORIES), { run: inputs({ decisions: "We chose A because B." }) });

    it("stands once on the epic as the marked comment, however often the command runs (1309:G26)", () => {
        const checkoutRun: Run = run();
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && args.join(" ").includes("sub_issues") ? FAIL("down") : undefined));
        expect(file(checkoutRun, gh).code).toBe(1);
        broken = false;
        expect(file(checkoutRun, gh).code).toBe(0);
        expect(gh.issues["100"].comments).toEqual([`${MARKER}\n\nWe chose A because B.`]);
    });

    it("is posted on the epic in the declared repository, with its text sent as a file", () => {
        const decisions = `We chose "A" over B.\n\n${"A long reason with $HOME and `code`.\n".repeat(5000)}End.`;
        const gh: Platform = platform();
        const github: Record<string, string> = { "epic-repo": "acme/planning", "story-repo": "acme/planning" };
        expect(file(checkout(draftText(STORIES), { github, run: inputs({ decisions }) }), gh).code).toBe(0);
        expect(gh.issues["100"].comments).toEqual([`${MARKER}\n\n${decisions}`]);
        const posts: string[][] = gh.calls.filter((args) => args[0] === "issue" && args[1] === "comment");
        expect(posts).toEqual([["issue", "comment", "100", "--repo", "acme/planning", "--body-file", expect.any(String)]]);
        expect(fs.existsSync(posts[0][6])).toBe(false);
    });

    it("stays a step that remains when GitHub refuses it", () => {
        const { gh } = faulty((args) => args[0] === "issue" && args[1] === "comment");
        const { code, result } = file(run(), gh);
        expect(code).toBe(1);
        expect(result.remaining).toEqual([expect.stringContaining("post the decisions comment on #100")]);
    });

    it("posts nothing while the comments cannot be read (1309:G26)", () => {
        const { gh } = faulty((args) => args.join(" ").includes("/comments"));
        const { result } = file(run(), gh);
        expect(result.completion).toBe("incomplete");
        expect(gh.writes().filter((args) => args.join(" ").includes("/comments") || args[1] === "comment")).toEqual([]);
    });
});

describe("docs-tree navigation", () => {
    const INDEX = "# Features\n\n| Feature | What it covers |\n| --- | --- |\n| [Other](other/README.md) | Other things. |\n\nAfter.\n";

    it("links the epic by its address and adds one index row for a new feature (1309:G27)", () => {
        const run: Run = checkout(featureDraft(), { run: inputs({ statement: STATEMENT }), files: { "docs/features/README.md": INDEX } });
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && args.join(" ").includes("sub_issues") ? FAIL("down") : undefined));
        file(run, gh);
        broken = false;
        expect(file(run, gh).code).toBe(0);
        const readme: string = read(run, `${PATH}/README.md`);
        expect(count(readme, `(https://github.com/${REPO}/issues/100)`)).toBe(1);
        expect(readme).toContain(STATEMENT);
        const index: string = read(run, "docs/features/README.md");
        expect(count(index, "(onboarding/README.md)")).toBe(1);
        expect(index).toContain("(other/README.md)");
    });

    it.each([
        ["names a feature without its path", { feature_path: "" }],
        ["names no feature", { feature: "", feature_path: "" }],
    ])("writes nothing and names the feature_path when the draft %s (1309:G15, 1309:G27)", (_: string, fields: Record<string, string>) => {
        const run: Run = checkout(featureDraft(STORIES, fields), { run: inputs({ statement: STATEMENT }) });
        const gh: Platform = platform();
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.toSupply.join("\n")).toContain("feature_path");
    });

    it("asks for no feature_path where features are issues and the draft names none (1309:G28)", () => {
        const run: Run = checkout(draftText(STORIES, { frontmatter: { feature_path: "" } }), { github: { features: "labels", "feature-label": "feature" } });
        const { code, result } = file(run, platform());
        expect(code).toBe(0);
        expect(result.toSupply).toEqual([]);
    });

    it.each([
        ["added after a stop", "", ["--stop-before-filing"]],
        ["added after a refused call", "", []],
        ["corrected after a stop", "docs/features/other", ["--stop-before-filing"]],
    ])("adds the index row of a new feature whose path was %s (1309:G27)", (_: string, first: string, more: string[]) => {
        const files: Record<string, string> = { "docs/features/README.md": INDEX, "docs/features/other/README.md": "# Other\n" };
        const run: Run = checkout(featureDraft(STORIES, { feature_path: first }), { run: inputs({ statement: STATEMENT }), files });
        file(run, platform(), ["--draft", run.draft, ...more]);
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace(`feature_path: ${first}\n`, `feature_path: ${PATH}\n`));
        expect(file(run, platform()).code).toBe(0);
        expect(count(read(run, "docs/features/README.md"), "(onboarding/README.md)")).toBe(1);
        expect(read(run, `${PATH}/README.md`)).toContain(STATEMENT);
    });

    it("appends to an existing README and leaves the index alone (1309:G27)", () => {
        const readme = "# Onboarding\n\nKept.\n\n## Epics\n\n- **Old** — [#1](https://example.test/1)\n";
        const run: Run = checkout(featureDraft(), { files: { [`${PATH}/README.md`]: readme, "docs/features/README.md": INDEX } });
        expect(file(run, platform()).code).toBe(0);
        const after: string = read(run, `${PATH}/README.md`);
        expect(after.startsWith(readme)).toBe(true);
        expect(after).toContain(`[#100](https://github.com/${REPO}/issues/100)`);
        expect(read(run, "docs/features/README.md")).toBe(INDEX);
    });

    it("property: any existing README keeps its lines and gains the epic link once (1309:G27)", () => {
        const pieces: string[] = ["# Title", "", "## Epics", "## Notes", "- an entry", "prose"];
        for (let seed = 1; seed <= 40; seed++) {
            let state: number = seed * 2654435761 + 1;
            const next = (limit: number): number => {
                state = (state * 1103515245 + 12345) % 2147483648;
                return Math.floor((state / 2147483648) * limit);
            };
            const lines: string[] = Array.from({ length: 1 + next(8) }, () => pieces[next(pieces.length)]);
            const run: Run = checkout(featureDraft([{ title: "Alpha" }]), { files: { [`${PATH}/README.md`]: `${lines.join("\n")}\n` } });
            expect(file(run, platform()).code, `seed ${seed}`).toBe(0);
            const after: string[] = read(run, `${PATH}/README.md`).split("\n");
            let at = 0;
            for (const line of after) if (line === lines[at]) at++;
            expect(at, `seed ${seed}`).toBe(lines.length);
            expect(count(after.join("\n"), "issues/100)"), `seed ${seed}`).toBe(1);
        }
    });

    it("sends nothing of the run's source file to GitHub (1309:G34)", () => {
        const run: Run = asIssues({ run: { ...inputs({ statement: STATEMENT, decisions: "Chosen." }), "source.md": "PRIVATE-SOURCE-TEXT\n" } });
        const gh: Platform = platform();
        file(run, gh);
        const sent: string = JSON.stringify([gh.calls, gh.bodies, gh.issues]);
        expect(sent).not.toContain("PRIVATE-SOURCE-TEXT");
    });
});
