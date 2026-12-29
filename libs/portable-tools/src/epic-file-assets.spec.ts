/**
 * `nexus epic-file` publishes the declared assets into the team's asset store before the first issue
 * is created, files every body with its final pinned references, and on a repeat neither loses an
 * asset nor publishes one again.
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
    STORE,
    checkout,
    commit,
    draftText,
    file,
    platform,
} from "./epic-file-fixtures.js";

const RENDERER = "https://preview.example.com/?url={url}";
const STORIES: DraftStory[] = [{ title: "Alpha", notes: "See mocks/flow.md for the flow." }, { title: "Beta" }];
const FLOW = (n = 1): string => `https://github.com/${STORE}/blob/${commit(n)}/features/demo/flow.md`;

const assetList = (...paths: string[]): string => JSON.stringify({ state: "declared", assets: paths.map((p: string) => ({ path: p })) });

/** A checkout with a store, whose epic and first story name `mocks/flow.md`. */
const withAssets = ({ github, ...options }: CheckoutOptions = {}): Run =>
    checkout(draftText(STORIES, { description: "A demo of the flow in mocks/flow.md." }), {
        github: { "asset-store": STORE, ...github },
        run: { "assets.json": assetList("mocks/flow.md", "mocks/unused.md") },
        files: { "mocks/flow.md": "# Flow\n", "mocks/unused.md": "# Unused\n" },
        ...options,
    });

/** A checkout whose one story holds `notes`, with every named file declared. */
const naming = (notes: string, files: string[], github: Record<string, string> = {}): Run =>
    checkout(draftText([{ title: "Alpha", notes }]), {
        github: { "asset-store": STORE, ...github },
        run: { "assets.json": assetList(...files) },
        files: Object.fromEntries(files.map((name: string) => [name, `${name}\n`])),
    });

const titled = (gh: Platform, title: string): Created => gh.created.find((c: Created) => c.title === title) as Created;
const reasons = (outcome: Outcome): string => outcome.result.refusals.map((refusal) => refusal.reason).join("\n");
const edit = (run: Run, from: string, to: string): void => fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace(from, to));
const states = (outcome: Outcome, asset = "mocks/flow.md"): string[] => outcome.result.assets.filter((one) => one.path === asset).map((one) => one.state);
const isPut = (args: string[]): boolean => args.includes("PUT");
const createsIssue = (args: string[], title: string): boolean => args[0] === "issue" && args[1] === "create" && args.includes(title);

const recordFile = (run: Run): string => path.join(run.runDir, "epic-filing.json");
const editRecord = (run: Run, change: (record: Record<string, unknown>) => void): void => {
    const record = JSON.parse(fs.readFileSync(recordFile(run), "utf8")) as Record<string, unknown>;
    change(record);
    fs.writeFileSync(recordFile(run), JSON.stringify(record));
};

/** A platform whose fault can be changed between calls. */
function faulty(first: (args: string[]) => boolean): { gh: Platform; fail: (next: (args: string[]) => boolean) => void } {
    let fault = first;
    return { gh: platform((args: string[]) => (fault(args) ? FAIL("down") : undefined)), fail: (next) => void (fault = next) };
}
const nothing = (): boolean => false;

describe("publishing before the first issue", () => {
    it("publishes each named asset once and files every body with its pinned reference", () => {
        const gh: Platform = platform();
        const outcome: Outcome = file(withAssets(), gh);

        expect(outcome.code).toBe(0);
        expect(gh.published).toEqual([{ path: "features/demo/flow.md", content: "# Flow\n" }]);
        // The bodies are created right, not repaired later.
        for (const title of ["Demo epic", "Alpha"]) {
            expect(titled(gh, title).body).toContain(`[flow.md](${FLOW()})`);
            expect(titled(gh, title).body).not.toContain("mocks/flow.md");
        }
        expect(titled(gh, "Beta").body).not.toContain(STORE);
        expect(gh.calls.findIndex(isPut)).toBeLessThan(gh.calls.findIndex((args) => args[0] === "issue" && args[1] === "create"));
    });

    it("says of each asset where it is and which declared file no body names", () => {
        const gh: Platform = platform();
        const { result } = file(withAssets(), gh);
        for (const title of ["Demo epic", "Alpha"]) {
            expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: `#${titled(gh, title).number}`, url: FLOW(), state: "published" });
        }
        expect(result.assets).toContainEqual({ path: "mocks/unused.md", issue: null, url: null, state: "not-named" });
    });

    it("comes before the feature issue too", () => {
        const run: Run = checkout(draftText(STORIES, { frontmatter: { feature: '"Demo"' } }), {
            github: { "asset-store": STORE, features: "labels", "feature-label": "feature" },
            run: { "assets.json": assetList("mocks/flow.md"), "epic-file.inputs.json": JSON.stringify({ statement: "A demo." }) },
            files: { "mocks/flow.md": "# Flow\n" },
        });
        const gh: Platform = platform();
        expect(file(run, gh).code).toBe(0);
        expect(gh.created[0].title).toBe("Demo");
        expect(gh.calls.findIndex(isPut)).toBeLessThan(gh.calls.findIndex((args) => createsIssue(args, "Demo")));
    });

    it("shows a picture inline, links a page through the renderer and any other file at its commit", () => {
        const gh: Platform = platform();
        const run: Run = naming("![the flow](a/flow.png), [the mockup](a/mock.html) and a/notes.txt", ["a/flow.png", "a/mock.html", "a/notes.txt"], { "asset-renderer": `"${RENDERER}"` });
        const { result } = file(run, gh);
        const at = (n: number, name: string): string => `https://github.com/${STORE}/blob/${commit(n)}/features/demo/${name}`;
        expect(gh.created[1].body).toContain(`![the flow](${at(1, "flow.png")}?raw=true), [the mockup](https://preview.example.com/?url=${at(2, "mock.html")}) and [notes.txt](${at(3, "notes.txt")})`);
        expect(result.warnings.join("\n")).not.toContain("asset-renderer");
    });

    it("puts the plain address where the body holds HTML or a reference definition", () => {
        const gh: Platform = platform();
        const run: Run = naming('<img src="a/flow.png" width="400"> and [the page][m] end.\n\n[m]: a/mock.html', ["a/flow.png", "a/mock.html"], { "asset-renderer": `"${RENDERER}"` });
        expect(file(run, gh).code).toBe(0);
        const at = (n: number, name: string): string => `https://github.com/${STORE}/blob/${commit(n)}/features/demo/${name}`;
        expect(gh.created[1].body).toContain(`<img src="${at(1, "flow.png")}?raw=true" width="400"> and [the page][m] end.`);
        expect(gh.created[1].body).toContain(`[m]: https://preview.example.com/?url=${at(2, "mock.html")}`);
    });

    it("files a link whose text is its own path, where the renderer's address goes on after the file", () => {
        const gh: Platform = platform();
        expect(file(naming("[mock.html](mock.html)", ["mock.html"], { "asset-renderer": '"https://preview.example.com/{url}/view"' }), gh).code).toBe(0);
        expect(gh.created[1].body).toContain("/features/demo/mock.html/view)");
    });

    it("says that a page is linked to its source when no renderer is configured", () => {
        const { code, result } = file(naming("[the mockup](a/mock.html)", ["a/mock.html"]), platform());
        expect(code).toBe(0);
        expect(result.warnings.join("\n")).toMatch(/no asset-renderer is configured.*mock\.html/);
    });

    it("writes to the declared branch, under a folder named after the feature", () => {
        const run: Run = withAssets({ github: { "asset-store": `${STORE}@media` } });
        edit(run, "feature_path: docs/features/demo", "feature_path: docs/features/Demo_Area");
        fs.mkdirSync(path.join(run.root, "docs/features/Demo_Area"), { recursive: true });
        fs.writeFileSync(path.join(run.root, "docs/features/Demo_Area/README.md"), "# Demo\n");
        const branches: string[] = [];
        const gh: Platform = platform((args: string[]) => {
            if (isPut(args)) branches.push((JSON.parse(fs.readFileSync(args[args.indexOf("--input") + 1], "utf8")) as { branch: string }).branch);
            return undefined;
        });
        expect(file(run, gh).code).toBe(0);
        expect(branches).toEqual(["media"]);
        expect(gh.published[0].path).toBe("features/demo-area/flow.md");
    });

    it("property: every declared asset is published where it is named, or listed as not named", () => {
        const all: string[] = ["a.md", "b.md", "c.md"];
        for (let mask = 0; mask < 8; mask++) {
            const named: string[] = all.filter((_: string, i: number) => mask & (1 << i));
            const gh: Platform = platform();
            const outcome: Outcome = file(naming(`Uses ${named.join(" and ") || "nothing"} here.`, all), gh);
            expect(outcome.code, `mask ${mask}`).toBe(0);
            for (const name of all) expect(states(outcome, name), `mask ${mask}, ${name}`).toEqual([named.includes(name) ? "published" : "not-named"]);
            expect(gh.published.map((one) => path.basename(one.path)), `mask ${mask}`).toEqual(named);
        }
    });

    it.each(["mocks/flow.md", "[flow](mocks/flow.md)", "![flow](mocks/flow.md)", '[flow](mocks/flow.md "The flow")', "[flow](<mocks/flow.md>)", "`mocks/flow.md`", "mocks/flow.md#login", "[mocks/flow.md](mocks/flow.md)", "[![shot](https://example.test/s.png)](mocks/flow.md)"])(
        "files the form %s with the published address",
        (form: string) => {
            const run: Run = withAssets();
            edit(run, "See mocks/flow.md for", `See ${form} and [other](https://example.test/#login) for`);
            const gh: Platform = platform();
            expect(file(run, gh).code).toBe(0);
            expect(titled(gh, "Alpha").body).toContain(`(${FLOW()}`);
        },
    );
});

describe("what is refused before anything is written", () => {
    const refused = (run: Run, pattern: RegExp): Outcome => {
        const gh: Platform = platform();
        const outcome: Outcome = file(run, gh);
        expect(outcome.code).toBe(1);
        expect(outcome.result.ended).toBe("refused");
        expect(gh.writes()).toEqual([]);
        expect(reasons(outcome)).toMatch(pattern);
        return outcome;
    };

    it.each([
        ["a fragment", "[flow](mocks/flow.md#login)"],
        ["a fragment on an image", "![flow](mocks/flow.md#login)"],
        ["a query", "[flow](mocks/flow.md?plain=1)"],
        ["the path as the label of another link", "[mocks/flow.md](https://example.test/flow)"],
    ])("a link that would keep the local path: %s (1309:G14)", (_: string, link: string) => {
        for (const [body, plain] of [["Alpha", "See mocks/flow.md for"], ["epic", "the flow in mocks/flow.md."]]) {
            const run: Run = withAssets();
            edit(run, plain, plain.replace("mocks/flow.md", link));
            const { result } = refused(run, /would keep the local path of the asset mocks\/flow\.md/);
            expect(result.refusals, body).toEqual([expect.objectContaining({ body, line: expect.any(Number), reason: expect.stringContaining(link) })]);
        }
    });

    it("a path in the draft's frontmatter, which the epic carries as data", () => {
        const run: Run = withAssets();
        edit(run, "[several parts that meet]", "[mocks/flow.md]");
        refused(run, /complexity_drivers/);
    });

    it("a published address that reads as a batch reference", () => {
        for (const folder of ["story-01", "story-09"]) {
            const run: Run = withAssets({ files: { "mocks/flow.md": "# Flow\n", "mocks/unused.md": "", [`docs/features/${folder}/README.md`]: "# Demo\n" } });
            edit(run, "docs/features/demo", `docs/features/${folder}`);
            refused(run, /published address of the asset mocks\/flow\.md/);
        }
    });

    it("a declared file that is missing, and a list that cannot be read", () => {
        refused(withAssets({ files: {} }), /mocks\/flow\.md/);
        refused(withAssets({ run: { "assets.json": "{" } }), /assets\.json/);
    });

    it("a reference link that uses the path as its label", () => {
        refused(naming("![x][a/flow.png]\n\n[a/flow.png]: a/flow.png", ["a/flow.png"]), /would keep the local path of the asset a\/flow\.png/);
    });

    it("a page whose name no rendered address can carry, where a renderer is configured", () => {
        refused(naming("[m](a/mock#1.html)", ["a/mock#1.html"], { "asset-renderer": `"${RENDERER}"` }), /mock#1\.html/);
        expect(file(naming("[m](a/mock#1.html)", ["a/mock#1.html"]), platform()).code).toBe(0);
    });

    it("a file over the size cap", () => {
        refused(withAssets({ github: { "asset-size-cap": "3" } }), /mocks\/flow\.md is 7 bytes.*3 bytes/);
    });

    it.each([
        ["asset-store", "nope"],
        ["asset-size-cap", "lots"],
        ["asset-renderer", "https://preview.example.com/"],
    ])("a malformed %s", (key: string, value: string) => {
        refused(withAssets({ github: { [key]: value } }), new RegExp(`${key} '${value}'`));
    });

    it("a body that names an asset where no store is declared", () => {
        const { result } = refused(withAssets({ github: { "asset-store": "" } }), /no asset-store is declared/);
        expect(result.refusals.map((refusal) => refusal.body)).toEqual(["epic", "Alpha"]);
    });

    it.each([
        ["the deferral stub's line", { stub: { line: "The flow in mocks/flow.md is unbuilt.", estimate: "S" }, statement: "Users see it." }],
        ["the feature's statement", { stub: { line: "Unbuilt.", estimate: "S" }, statement: "Users see mocks/flow.md." }],
    ])("an asset named by %s", (_: string, values: object) => {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Later", unticked: true }], { frontmatter: { feature: '"Demo"' } }), {
            github: { "asset-store": STORE, features: "labels", "feature-label": "feature" },
            run: { "epic-file.inputs.json": JSON.stringify(values), "assets.json": assetList("mocks/flow.md") },
            files: { "mocks/flow.md": "# Flow\n" },
        });
        refused(run, /it names the asset mocks\/flow\.md/);
    });

    it("asks for the feature path when a feature issue is named without one", () => {
        const run: Run = withAssets({ github: { features: "labels", "feature-label": "feature" } });
        edit(run, "feature_path: docs/features/demo", 'feature_issue: "other/repo#7"');
        const gh: Platform = platform();
        const { result } = file(run, gh);
        expect(result.toSupply.join("\n")).toMatch(/feature_path.*assets are published/);
        expect(gh.writes()).toEqual([]);
    });

    it("nothing, when no store is declared and no body names the file, which the result says once", () => {
        const { code, result } = file(checkout(draftText([{ title: "Alpha" }]), { run: { "assets.json": assetList("a.md") }, files: { "a.md": "a" } }), platform());
        expect(code).toBe(0);
        expect(result.warnings.filter((line: string) => line.includes("no asset-store is declared"))).toHaveLength(1);
    });
});

describe("a filing that stops partway", () => {
    it("only names the step when it stops before filing", () => {
        const run: Run = withAssets();
        const gh: Platform = platform();
        const { result } = file(run, gh, ["--draft", run.draft, "--stop-before-filing"]);
        expect(gh.writes()).toEqual([]);
        expect(result.remaining[0]).toBe("publish the declared assets: mocks/flow.md");
    });

    it("creates no issue when a publish fails, gives GitHub's reason, and a repeat publishes only the rest", () => {
        const run: Run = naming("a.md then b.md", ["a.md", "b.md"]);
        let puts = 0;
        const { gh, fail } = faulty((args) => isPut(args) && ++puts === 2);
        const first: Outcome = file(run, gh);
        expect(first.result).toMatchObject({ ended: "failed", failedStep: "assets", completion: "incomplete", epic: null });
        expect(gh.created).toEqual([]);
        expect(first.result.warnings.join("\n")).toMatch(/b\.md was not published.*down/);
        expect(first.result.remaining.slice(0, 2)).toEqual(["publish the declared assets: b.md", "create the epic issue"]);
        expect([...states(first, "a.md"), ...states(first, "b.md")]).toEqual(["published", "pending"]);

        fail(nothing);
        expect(file(run, gh).code).toBe(0);
        expect(gh.published.map((one) => one.path)).toEqual(["features/demo/a.md", "features/demo/b.md"]);
        expect(titled(gh, "Alpha").body).toContain(commit(1));
        expect(titled(gh, "Alpha").body).toContain(commit(2));
    });

    it("keeps what it published while the content is free for correction, and publishes an edited file again", () => {
        const run: Run = withAssets();
        const { gh, fail } = faulty((args) => createsIssue(args, "Demo epic"));
        expect(file(run, gh).result.failedStep).toBe("epic");
        // The lead corrects other text: the same bytes are not published again.
        edit(run, "A demo of", "One demo of");
        expect(file(run, gh).result.failedStep).toBe("epic");
        expect(gh.published).toHaveLength(1);
        // The lead corrects the file itself.
        fs.writeFileSync(path.join(run.root, "mocks/flow.md"), "# Better flow\n");
        fail(nothing);
        expect(file(run, gh).code).toBe(0);
        expect(gh.published.map((one) => one.content)).toEqual(["# Flow\n", "# Better flow\n"]);
        expect(titled(gh, "Demo epic").body).toContain(FLOW(2));
    });

    it("uses a renderer configured before the first issue exists, and publishes again when the store changes", () => {
        const run: Run = naming("[m](mock.html)", ["mock.html"]);
        const { gh, fail } = faulty((args) => createsIssue(args, "Demo epic"));
        file(run, gh);
        const settings: string = path.join(run.root, ".nexus/config/settings.yml");
        fs.appendFileSync(settings, `  asset-renderer: "${RENDERER}"\n`);
        file(run, gh);
        expect(gh.published).toHaveLength(1);
        fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(`asset-store: ${STORE}`, `asset-store: ${STORE}@media`));
        fail(nothing);
        expect(file(run, gh).code).toBe(0);
        expect(gh.published).toHaveLength(2);
        expect(titled(gh, "Alpha").body).toContain(`(https://preview.example.com/?url=https://github.com/${STORE}/blob/${commit(2)}`);
    });

    it("files a local folder that reads as a batch reference, since only the published address is filed", () => {
        const gh: Platform = platform();
        expect(file(naming("See mocks/story-01/flow.md.", ["mocks/story-01/flow.md"]), gh).code).toBe(0);
        expect(titled(gh, "Alpha").body).toContain(`See [flow.md](${FLOW()}).`);
    });

    it("files the rest from the record once an issue exists, even without the local file", () => {
        const run: Run = withAssets();
        edit(run, "#### Notes\n\nNone.", "#### Notes\n\nAlso mocks/flow.md.");
        const { gh, fail } = faulty((args) => createsIssue(args, "Beta"));
        const first: Outcome = file(run, gh);
        expect(first.result.failedStep).toBe("stories");
        expect(first.result.assets).toContainEqual({ path: "mocks/flow.md", issue: null, url: FLOW(), state: "published" });
        fs.rmSync(path.join(run.root, "mocks"), { recursive: true });
        fail(nothing);
        const second: Outcome = file(run, gh);
        expect(second.code).toBe(0);
        expect(gh.published).toHaveLength(1);
        expect(titled(gh, "Beta").body).toContain(FLOW());
        expect(states(second)).toEqual(["published", "published", "published"]);
    });

    it("recognises an interrupted promotion by the body it filed, with its references", () => {
        const run: Run = withAssets();
        const { gh, fail } = faulty((args) => createsIssue(args, "Alpha"));
        gh.bodies["40"] = "A stub.";
        file(run, gh, ["--draft", run.draft, "--promote", "40"]);
        expect(gh.bodies["40"]).toContain(FLOW());
        // The run stopped before it saved the number.
        editRecord(run, (record) => void (record["epic"] = null));
        for (const name of ["epic.md", "epic.filing.md"]) {
            const at: string = path.join(run.runDir, name);
            fs.writeFileSync(at, fs.readFileSync(at, "utf8").replace(/^link:.*$/m, "link:"));
        }
        fail(nothing);
        const { result } = file(run, gh);
        expect(result.epic).toEqual({ issue: "#40", created: "earlier" });
        expect(gh.published).toHaveLength(1);
    });
});

describe("issues that were filed before anything was published", () => {
    /** The epic is filed with its local path and the stories are not, as an earlier release leaves it. */
    function halfFiled(): { run: Run; gh: Platform; fail: (next: (args: string[]) => boolean) => void } {
        const run: Run = withAssets();
        const { gh, fail } = faulty((args) => createsIssue(args, "Alpha"));
        file(run, gh);
        gh.published.length = 0;
        gh.bodies["100"] = gh.bodies["100"].replace(`[flow.md](${FLOW()})`, "mocks/flow.md");
        editRecord(run, (record) => {
            delete record["published"];
            delete record["filedBefore"];
            record["attached"] = {};
        });
        fail(nothing);
        return { run, gh, fail };
    }

    it("are given the pinned reference in place of a local path", () => {
        const { run, gh } = halfFiled();
        const checking: Outcome = file(run, gh, ["--draft", run.draft, "--stop-before-filing"]);
        expect(checking.result.remaining.slice(0, 2)).toEqual(["publish the declared assets: mocks/flow.md", "check whether the body of #100 still names a local asset path"]);
        const outcome: Outcome = file(run, gh);
        expect(outcome.code).toBe(0);
        expect(gh.published).toHaveLength(1);
        expect(gh.bodies["100"]).toContain(`[flow.md](${FLOW()})`);
        expect(gh.bodies["100"]).not.toContain("mocks/flow.md");
        expect(states(outcome)).toEqual(["published", "published"]);
    });

    it.each([
        ["read", (args: string[]) => args[1] === "view" && args[2] === "100" && args.includes("body")],
        ["edited", (args: string[]) => args[1] === "edit" && args[2] === "100" && args.includes("--body-file")],
    ])("hold the filing back while a body cannot be %s, and a repeat publishes nothing twice", (_: string, fault: (args: string[]) => boolean) => {
        const { run, gh, fail } = halfFiled();
        fail(fault);
        const { result } = file(run, gh);
        expect(result.failedStep).toBe("assets");
        expect(result.epic).toEqual({ issue: "#100", created: "earlier" });
        expect(result.warnings.join("\n")).toContain("#100");
        fail(nothing);
        expect(file(run, gh).code).toBe(0);
        expect(gh.published).toHaveLength(1);
        expect(gh.bodies["100"]).toContain(FLOW());
    });

    it("are mended inside HTML without breaking the tag", () => {
        const { run, gh } = halfFiled();
        gh.bodies["100"] = gh.bodies["100"].replace("mocks/flow.md", '<a href="mocks/flow.md">the flow</a>');
        expect(file(run, gh).code).toBe(0);
        expect(gh.bodies["100"]).toContain(`<a href="${FLOW()}">the flow</a>`);
    });

    it("keep any other reference they hold, which is not called published", () => {
        const { run, gh } = halfFiled();
        const artifact = `https://github.com/${REPO}/issues/100/artifacts/1`;
        gh.bodies["100"] = gh.bodies["100"].replace("mocks/flow.md", `[flow.md](${artifact})`);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(gh.bodies["100"]).toContain(artifact);
        expect(result.assets).toContainEqual({ path: "mocks/flow.md", issue: "#100", url: null, state: "filed-earlier" });
        expect(titled(gh, "Alpha").body).toContain(FLOW());
    });

    it.each([
        ["no store is declared", (run: Run) => run, "  asset-store: acme/assets\n", "", /no asset-store is declared/],
        ["the store is malformed", (run: Run) => run, "asset-store: acme/assets", "asset-store: nope", /asset-store 'nope'/],
        ["the file is gone", (run: Run) => (fs.rmSync(path.join(run.root, "mocks"), { recursive: true }), run), "", "", /asset path not found/],
        ["the draft names no feature path", (run: Run) => (editRecord(run, (record) => void (record["filing"] = String(record["filing"]).replace(/^feature_path:.*\n/m, ""))), run), "", "", /no feature_path/],
    ])("cannot be finished while %s", (_: string, change: (run: Run) => Run, from: string, to: string, reason: RegExp) => {
        const { run, gh } = halfFiled();
        change(run);
        const settings: string = path.join(run.root, ".nexus/config/settings.yml");
        fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(from, to));
        const before: number = gh.created.length;
        const { result } = file(run, gh);
        expect(result.failedStep).toBe("assets");
        expect(result.warnings.join("\n")).toMatch(reason);
        expect(gh.created).toHaveLength(before);
    });

    it("are continued for a run the stage started, whose published asset survives a second repeat", () => {
        const run: Run = withAssets();
        const { gh, fail } = faulty((args) => args[1] === "edit" && args[2] === "50");
        gh.issues["50"] = { title: "Demo epic", labels: ["epic"], type: null, parent: null };
        gh.bodies["50"] = "A demo of the flow in mocks/flow.md.";
        edit(run, "epic: \"Demo epic\"", "epic: \"Demo epic\"\nlink: \"#50\"");
        expect(file(run, gh).result.failedStep).toBe("assets");
        fail(nothing);
        const outcome: Outcome = file(run, gh);
        expect(outcome.code).toBe(0);
        expect(gh.published).toHaveLength(1);
        expect(gh.bodies["50"]).toContain(FLOW());
    });
});
