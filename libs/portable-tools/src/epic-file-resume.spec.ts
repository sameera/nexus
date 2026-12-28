/**
 * Story #1312 — a repeat after a partial run files nothing twice, also from a new process.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type Created, type DraftStory, FAIL, OK, type Outcome, type Platform, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";

const CHAIN: DraftStory[] = [{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"] }, { title: "Gamma" }];
const ALL: string[] = ["Demo epic", "Alpha", "Beta", "Gamma"];

const titles = (gh: Platform): string[] => gh.created.map((c: Created) => c.title);
const numberOf = (gh: Platform, title: string): string => (gh.created.find((c: Created) => c.title === title) as Created).number;

/** A platform whose answers can be switched off again, so a later run of it succeeds. */
function faulty(fault: (args: string[]) => boolean): { gh: Platform; heal: () => void } {
    let broken = true;
    const gh: Platform = platform((args: string[]) => (broken && fault(args) ? FAIL("down") : undefined));
    return { gh, heal: (): void => void (broken = false) };
}

const createOf = (title: string) => (args: string[]): boolean => args[1] === "create" && args.includes(title);

/**
 * Run once, ending the process just before platform call `at`: every later call fails, and the run
 * folder is put back to what it held at that moment. Returns false when the run made fewer calls.
 */
function killedAt(run: Run, gh: Platform, at: number, argv?: string[]): boolean {
    const saved: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-killed-"));
    const runner = gh.env.filer.runnerFor(run.root);
    let calls = 0;
    let dead = false;
    const dying = (args: string[]) => {
        if (!dead && calls++ === at) {
            dead = true;
            fs.cpSync(run.runDir, saved, { recursive: true });
        }
        return dead ? FAIL("the process is gone") : runner(args);
    };
    const env = { filer: { ...gh.env.filer, runnerFor: () => dying }, epic: { ...gh.env.epic, runnerFor: () => dying } };
    file(run, { ...gh, env }, argv);
    if (dead) {
        fs.rmSync(run.runDir, { recursive: true, force: true });
        fs.cpSync(saved, run.runDir, { recursive: true });
    }
    return dead;
}

/** A small seeded generator, so a failing property case can be replayed from its seed. */
function chooser(seed: number): (limit: number) => number {
    let state: number = seed * 2654435761 + 1;
    return (limit: number): number => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return Math.floor((state / 2147483648) * limit);
    };
}

describe("repeating a run", () => {
    it("files only the missing stories after a run that stopped partway (1309:G8)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh, heal } = faulty(createOf("Beta"));
        file(run, gh);
        heal();
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect([...titles(gh)].sort()).toEqual([...ALL].sort());
        expect(result.epic?.created).toBe("earlier");
    });

    it("says which issues this call created and which an earlier one did (1309:G7)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh, heal } = faulty(createOf("Beta"));
        const first: Outcome = file(run, gh);
        expect(first.result.remaining.join("\n")).toContain("Beta");
        heal();
        const { result } = file(run, gh);
        expect(Object.fromEntries(result.stories.map((s) => [s.title, s.created]))).toEqual({ Alpha: "earlier", Gamma: "earlier", Beta: "this-call" });
    });

    it("property: a run killed before any platform call is finished with no issue twice (1309:G8)", () => {
        for (const promote of [false, true]) {
            for (let at = 0; ; at++) {
                const run: Run = checkout(draftText(CHAIN));
                const gh: Platform = platform();
                gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
                if (!killedAt(run, gh, at, promote ? ["--draft", run.draft, "--promote", "42"] : undefined)) break;
                // A promotion that had not started is asked for again; a started one needs no flag.
                const started: boolean = fs.existsSync(path.join(run.runDir, "epic-filing.json"));
                const { code, result } = file(run, gh, promote && !started ? ["--draft", run.draft, "--promote", "42"] : undefined);
                const where = `promote ${promote}, killed before call ${at}: ${JSON.stringify(result)}`;
                expect(code, where).toBe(0);
                expect([...titles(gh)].sort(), where).toEqual([...(promote ? ALL.slice(1) : ALL)].sort());
                expect(result.completion, where).toBe("complete");
                expect(fs.existsSync(run.runDir), where).toBe(false);
            }
        }
    });

    it("saves a story's number before it asks for anything else about it (1309:G8)", () => {
        const run: Run = checkout(draftText([{ title: "Alpha" }]));
        const seen: string[] = [];
        const gh: Platform = platform((args: string[]) => {
            if (args[0] === "api" && args[3] === ".id") seen.push(fs.readFileSync(path.join(run.runDir, "stories", ".nxs-created.json"), "utf8"));
            return undefined;
        });
        file(run, gh);
        expect(seen[0]).toContain('"101"');
    });

    it("continues with the recorded epic and asks no question (1309:G9)", () => {
        const run: Run = checkout(draftText(CHAIN, { frontmatter: { link: '"#5"' } }));
        const gh: Platform = platform();
        gh.env.epic.prompt = () => {
            throw new Error("asked a question");
        };
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Alpha", "Beta", "Gamma"]);
        expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
        expect(gh.issues[numberOf(gh, "Alpha")].parent).toBe("5");
    });

    it("files the approved text and labels after a later edit (1309:G10)", () => {
        const inputs = (label: string): string => JSON.stringify({ labels: { Beta: [label] } });
        const run: Run = checkout(draftText(CHAIN), {
            run: { "epic-file.inputs.json": inputs("testing") },
            files: { ".nexus/config/issue-labels.yaml": "labels:\n    - name: testing\n" },
        });
        const { gh, heal } = faulty(createOf("Beta"));
        file(run, gh);
        const edited: string = fs.readFileSync(run.draft, "utf8").replace("- [ ] Beta works", "- [ ] EDITED").replace(/Beta/g, "Delta");
        fs.writeFileSync(run.draft, edited);
        fs.writeFileSync(path.join(run.runDir, "epic-file.inputs.json"), inputs("invented"));
        heal();
        const { code } = file(run, gh);
        expect(code).toBe(0);
        const beta: Created = gh.created.find((c: Created) => c.title === "Beta") as Created;
        expect(beta.labels).toEqual(["story", "testing"]);
        expect(beta.body).not.toContain("EDITED");
    });

    it("re-reads the draft while nothing has been written (1309:G10)", () => {
        const run: Run = checkout(draftText(CHAIN), { run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "The rest is unbuilt.", estimate: "S" } }) } });
        const { gh, heal } = faulty(createOf("Demo epic"));
        file(run, gh);
        fs.writeFileSync(run.draft, draftText([{ title: "Alpha" }]));
        heal();
        file(run, gh);
        // The asked-for stories the edit took out are deferred.
        expect(titles(gh)).toEqual(["Demo epic", "Alpha", "Demo epic — deferred scope"]);
    });
});

/** A run the stage left half filed: the draft records its epic and there is no filing record. */
function stageRun(filed: Record<string, string> | null, children: string[], options: { record?: boolean } = {}): { run: Run; gh: Platform } {
    const ledger: Record<string, unknown> = {};
    Object.entries(filed ?? {}).forEach(([title, number], i: number) => (ledger[`5.0${i + 1}`] = { number, title }));
    const run: Run = checkout(draftText(CHAIN, { frontmatter: { link: '"#5"' } }), {
        run: filed === null ? {} : { ".nxs-created.json": JSON.stringify(ledger) },
    });
    const gh: Platform = platform();
    for (const [title, number] of Object.entries(filed ?? {})) gh.issues[number] = { title, labels: ["story"], type: null, parent: null };
    children.forEach((title: string, i: number) => (gh.issues[String(10 + i)] = { title, labels: [], type: null, parent: "5" }));
    if (options.record) gh.issues["9"] = { title: "Decision Record", labels: ["decision-record"], type: null, parent: "5" };
    return { run, gh };
}

describe("continuing a run the stage left half filed", () => {
    it("reuses the stories the stage's record names and creates the rest (1309:G11)", () => {
        const { run, gh } = stageRun({ Alpha: "7" }, []);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Beta", "Gamma"]);
        expect(result.stories[0]).toEqual({ title: "Alpha", issue: "#7", created: "earlier" });
        expect(gh.issues["7"].parent).toBe("5");
        expect(result.warnings.join("\n")).toContain("left out");
    });

    it("creates no story when the stage's record holds one the draft does not (1309:G11)", () => {
        const { run, gh } = stageRun({ Renamed: "7" }, []);
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(result.completion).toBe("incomplete");
        for (const title of ["Alpha", "Beta", "Gamma"]) expect(result.remaining.join("\n")).toContain(title);
    });

    it("names every step that remains when stories are held, not only those stories (1309:G7, 1309:G11)", () => {
        const { run, gh } = stageRun({ Renamed: "7" }, []);
        fs.writeFileSync(path.join(run.runDir, "epic-file.inputs.json"), JSON.stringify({ decisions: "Chosen." }));
        const { result } = file(run, gh);
        const steps: string = result.remaining.join("\n");
        for (const step of [/Gamma/, /link the stories/, /decisions comment/, /read the filing back/]) expect(steps).toMatch(step);
        expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
    });

    it("creates every story when the record is gone and only the decision record is a child (1309:G11)", () => {
        const { run, gh } = stageRun(null, [], { record: true });
        const { code } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Alpha", "Beta", "Gamma"]);
    });

    it("creates no story after a failed read of the epic's children, and a repeat tries again (1309:G11)", () => {
        const { run, gh } = stageRun(null, []);
        const runner = gh.env.filer.runnerFor(run.root);
        const failing = (args: string[]) => (args.join(" ").includes("sub_issues?") ? { ...OK('{"number": 1'), status: 1 } : runner(args));
        const first: Outcome = file(run, { ...gh, env: { ...gh.env, filer: { ...gh.env.filer, runnerFor: () => failing } } });
        expect(gh.writes()).toEqual([]);
        expect(first.result.remaining.join("\n")).toContain("Gamma");
        expect(file(run, gh).code).toBe(0);
    });

    it("property: without the record, any child that is no decision record stops every create (1309:G11)", () => {
        const pool: string[] = ["Alpha", "Beta", "Gamma", "Unrelated"];
        for (let seed = 1; seed <= 30; seed++) {
            const pick = chooser(seed);
            const children: string[] = pool.filter(() => pick(2) === 0);
            const { run, gh } = stageRun(null, children, { record: pick(2) === 0 });
            const { result } = file(run, gh);
            const where = `seed ${seed}: ${children.join(",")}`;
            expect(titles(gh), where).toEqual(children.length === 0 ? ["Alpha", "Beta", "Gamma"] : []);
            const missing: string[] = children.length === 0 ? [] : pool.slice(0, 3).filter((t: string) => !children.includes(t));
            expect(result.completion, where).toBe(missing.length === 0 ? "complete" : "incomplete");
            for (const title of missing) expect(result.remaining.join("\n"), where).toContain(title);
        }
    });
});

describe("a stopped run the stage then filed from", () => {
    /** A run this command stopped before filing, after which the stage filed the epic #5 and `filed`. */
    function takenOver(filed: Record<string, string>, ledger: boolean, github: Record<string, string> = {}): { run: Run; gh: Platform } {
        const stub = { line: "Later is unbuilt.", estimate: "S" };
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Beta" }, { title: "Later", unticked: true }]), { github, run: { "epic-file.inputs.json": JSON.stringify({ stub }) } });
        file(run, platform(), ["--draft", run.draft, "--stop-before-filing"]);
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("---\n", '---\nlink: "#5"\n'));
        const entries = Object.entries(filed).map(([title, number], i: number) => [`5.0${i + 1}`, { number, title }]);
        if (ledger) fs.writeFileSync(path.join(run.runDir, ".nxs-created.json"), JSON.stringify(Object.fromEntries(entries)));
        const gh: Platform = platform();
        for (const [title, number] of Object.entries(filed)) gh.issues[number] = { title, labels: ["story"], type: null, parent: "5" };
        return { run, gh };
    }

    it.each([
        ["its ledger there", { Alpha: "7" }, true, ["Beta"]],
        ["its ledger gone", { Alpha: "7", Beta: "8" }, false, []],
    ])("is continued with %s, and files no story twice (1309:G8, 1309:G11)", (_: string, filed: Record<string, string>, ledger: boolean, created: string[]) => {
        const { run, gh } = takenOver(filed, ledger);
        for (let call = 0; call < 2; call++) {
            const { code, result } = file(run, gh, ["--draft", run.draft, "--stop-before-filing"]);
            expect(code).toBe(0);
            expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
            expect(result.stories.map((s) => [s.title, s.issue, s.created])).toEqual(Object.entries(filed).map(([title, number]) => [title, `#${number}`, "earlier"]));
            for (const title of Object.keys(filed)) expect(result.remaining.join("\n")).not.toContain(`story issue: ${title}`);
        }
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(created);
        expect(result.deferralStub).toBeNull();
        expect(result.warnings.join("\n")).toContain("left out");
    });

    it("names its filed stories when the repository cannot be told (1309:G7, 1309:G37)", () => {
        const { run } = takenOver({ Alpha: "7" }, true, { "epic-repo": "" });
        const { result } = file(run, platform(() => FAIL("down")));
        expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
        expect(result.stories).toEqual([{ title: "Alpha", issue: "#7", created: "earlier" }]);
        expect(result.remaining.join("\n")).not.toContain("create");
        // This command takes the run over up to a stop, and the stage then files one more.
        const known: Platform = platform((args: string[]) => (args[0] === "repo" ? OK("acme/tracker\n") : undefined));
        expect(file(run, known, ["--draft", run.draft, "--stop-before-filing"]).code).toBe(0);
        const ledger: string = path.join(run.runDir, ".nxs-created.json");
        fs.writeFileSync(ledger, JSON.stringify({ "5.01": { number: "8", title: "Beta" }, "5.02": { number: "7", title: "Alpha" } }));
        expect(file(run, platform(() => FAIL("down"))).result.stories.map((s) => s.issue)).toEqual(["#7", "#8"]);
    });

    it.each([
        ["new epic", []],
        ["promoted stub", ["--promote", "42"]],
    ])("is not taken for one when this command filed the %s, so its selection and stub stay (1309:G8, 1309:G21, 1309:G29)", (_: string, promote: string[]) => {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Beta", unticked: true }, { title: "Later", unticked: true }]), {
            run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) },
        });
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && createOf("Beta")(args) ? FAIL("down") : undefined));
        gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
        file(run, gh, ["--draft", run.draft, "--select", "2", "--stop-before-filing", ...promote]);
        expect(file(run, gh).result.failedStep).toBe("stories");
        broken = false;
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.selection).toEqual({ numbers: [2], applied: "earlier" });
        expect(titles(gh).filter((title: string) => title !== "Demo epic")).toEqual(["Alpha", "Beta", "Demo epic — deferred scope"]);
        expect(result.leftOut).toEqual(["Later"]);
        expect(result.warnings.join("\n")).not.toContain("started by the stage");
    });
});

describe("a stopped run the stage took over, whose selection is on record", () => {
    /** Stopped after `--select 2`; the stage then filed the epic #5 and Alpha as #7. */
    function selected(): { run: Run; gh: Platform; again: string[] } {
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Beta", unticked: true }, { title: "Later", unticked: true }, { title: "Extra", unticked: true, inferred: true }]), {
            run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) },
        });
        const again: string[] = ["--draft", run.draft, "--select", "2"];
        file(run, platform(), [...again, "--stop-before-filing"]);
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("---\n", '---\nlink: "#5"\n'));
        fs.writeFileSync(path.join(run.runDir, ".nxs-created.json"), JSON.stringify({ "5.01": { number: "7", title: "Alpha" } }));
        const gh: Platform = platform();
        gh.issues["7"] = { title: "Alpha", labels: ["story"], type: null, parent: "5" };
        return { run, gh, again };
    }

    it("takes the same selection again and files the set it computed (1315:AC5, 1309:G21)", () => {
        const { run, gh, again } = selected();
        expect(file(run, gh, [...again, "--stop-before-filing"]).code).toBe(0);
        const { code, result } = file(run, gh, again);
        expect(code).toBe(0);
        expect(titles(gh)).toEqual(["Beta"]);
        expect(result.selection).toEqual({ numbers: [2], applied: "earlier" });
        expect(result.filedSet).toEqual(["Alpha", "Beta"]);
    });

    it("refuses another selection, and the same one once a checklist line was edited (1309:G21)", () => {
        const { run, gh, again } = selected();
        const other = file(run, gh, ["--draft", run.draft, "--select", "3"]);
        expect(other.result.refusals).toEqual([expect.objectContaining({ numbers: [3] })]);
        fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replaceAll("Beta", "Delta"));
        const { result } = file(run, gh, again);
        expect(result.refusals).toEqual([expect.objectContaining({ numbers: [2] })]);
        expect(result.selection).toBeNull();
        expect(gh.writes()).toEqual([]);
    });

    it("names what the selection left out, and files no stub for it (1309:G7, 1309:G11)", () => {
        const { run } = selected();
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && createOf("Beta")(args) ? FAIL("down") : undefined));
        for (const last of [false, true]) {
            broken = !last;
            const { result } = file(run, gh);
            expect(result.completion).toBe(last ? "complete" : "incomplete");
            expect(result.leftOut).toEqual(["Later", "Extra"]);
            expect(result.deferralStub).toBeNull();
            const warned: string = result.warnings.filter((line: string) => line.includes("left out")).join("\n");
            expect(warned).toContain("'Later'");
            expect(warned).not.toContain("Extra");
            if (last) expect(result.noStub?.stories).toEqual(["Later"]);
        }
    });

    it("names it too when the call is refused before GitHub is asked (1309:G7)", () => {
        const { run, gh } = selected();
        const { result } = file(run, gh, ["--draft", run.draft, "--bogus"]);
        expect(result.selection).toEqual({ numbers: [2], applied: "earlier" });
        expect(result.leftOut).toEqual(["Later", "Extra"]);
    });
});

describe("a run this command began and the stage filed more of", () => {
    const children = (gh: Platform): number => gh.calls.filter((args: string[]) => args.join(" ").includes("/sub_issues?")).length;
    const FEATURE = { github: { features: "labels", "feature-label": "feature" }, frontmatter: { feature: '"Onb"', feature_path: "docs/features/onb" } };

    /** The create of `broken` failed, after which the stage filed `filed`, and the epic #5 if there was none. */
    function begun(stories: DraftStory[], broken: string, filed: Record<string, string>, ledger: boolean, feature = false): { run: Run; gh: Platform; epic: string } {
        const run: Run = checkout(draftText([...stories, { title: "Later", unticked: true }], feature ? { frontmatter: FEATURE.frontmatter } : {}), {
            github: feature ? FEATURE.github : {},
            run: { "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a result.", stub: { line: "Later is unbuilt.", estimate: "S" } }) },
        });
        const { gh, heal } = faulty(createOf(broken));
        file(run, gh);
        heal();
        const draft: string = fs.readFileSync(run.draft, "utf8");
        const epic: string = /^link: "#(\d+)"/m.exec(draft)?.[1] ?? "5";
        if (epic === "5") fs.writeFileSync(run.draft, draft.replace("---\n", '---\nlink: "#5"\n'));
        // The stage numbers its stories in its own order.
        const entries = Object.entries(filed).map(([title, number], i: number) => [`5.0${i + 1}`, { number, title }]);
        if (ledger) fs.writeFileSync(path.join(run.runDir, ".nxs-created.json"), JSON.stringify(Object.fromEntries(entries)));
        for (const [title, number] of Object.entries(filed)) gh.issues[number] = { title, labels: ["story"], type: null, parent: epic };
        return { run, gh, epic };
    }

    it.each([
        ["the epic is this command's", "Alpha", false, true],
        ["the epic is this command's", "Alpha", false, false],
        ["the epic is the stage's", "Demo epic", true, true],
        ["the epic is the stage's", "Demo epic", true, false],
    ])("files no story twice when %s (create of %s failed, feature %s, ledger %s) (1312:AC1, 1309:G8)", (_: string, broken: string, feature: boolean, ledger: boolean) => {
        const { run, gh, epic } = begun([{ title: "Alpha" }], broken, { Alpha: "70" }, ledger, feature);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(titles(gh)).not.toContain("Alpha");
        expect(result.epic).toEqual({ issue: `#${epic}`, created: "earlier" });
        expect(result.stories).toEqual([{ title: "Alpha", issue: "#70", created: "earlier" }]);
        // The record is this command's own, so what it left out is known.
        expect(result.leftOut).toEqual(["Later"]);
        expect(result.selection).toEqual({ numbers: [], applied: "earlier" });
        expect(titles(gh).at(-1)).toBe("Demo epic — deferred scope");
    });

    it("creates only what neither filed, whatever order the stage numbered its stories in (1309:G8)", () => {
        const { run, gh } = begun(CHAIN, "Alpha", { Gamma: "70", Alpha: "71" }, true);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.stories.map((s) => [s.title, s.created])).toEqual([["Alpha", "earlier"], ["Beta", "this-call"], ["Gamma", "earlier"]]);
        expect(result.stories[0].issue).toBe("#71");
        expect(result.stories[2].issue).toBe("#70");
        expect(children(gh)).toBe(1);
    });

    it.each([
        ["its ledger names a story the draft does not", { Renamed: "70" }, true],
        ["its ledger holds an entry that says nothing", { Alpha: "70" }, true, { "5.09": null }],
    ])("creates nothing when %s, on every repeat (1309:G11)", (_: string, filed: Record<string, string>, ledger: boolean, more: Record<string, null> = {}) => {
        const { run, gh } = begun(CHAIN, "Alpha", filed, ledger);
        const stage: string = path.join(run.runDir, ".nxs-created.json");
        if (ledger) fs.writeFileSync(stage, JSON.stringify({ ...JSON.parse(fs.readFileSync(stage, "utf8")), ...more }));
        const before: number = gh.writes().length;
        for (let call = 0; call < 2; call++) {
            const { code, result } = file(run, gh);
            expect(code).toBe(1);
            expect(result.failedStep).toBe("stories");
            expect(result.stories.map((s) => s.issue)).toContain("#70");
            expect(result.remaining.join("\n")).toMatch(/link or create the story issue: Beta/);
            expect(result.remaining.join("\n")).toMatch(/deferral stub for: Later/);
        }
        expect(gh.writes()).toHaveLength(before);
    });

    it("reuses the stage's story and creates the others once when the stage's ledger is gone (1312:AC1, 1309:G8)", () => {
        const { run, gh } = begun(CHAIN, "Alpha", { Alpha: "70" }, false);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.stories[0]).toEqual({ title: "Alpha", issue: "#70", created: "earlier" });
        for (const title of ["Beta", "Gamma"]) expect(titles(gh).filter((one: string) => one === title)).toHaveLength(1);
    });

    it("finishes by itself after a failed create although the epic has an unrelated child (1312:AC1, 1309:G8)", () => {
        const { run, gh } = begun(CHAIN, "Beta", { "Old chore": "70" }, false);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.stories.map((s) => [s.title, s.created])).toEqual([["Alpha", "earlier"], ["Beta", "this-call"], ["Gamma", "earlier"]]);
        expect(titles(gh).filter((title: string) => title === "Beta")).toHaveLength(1);
    });

    it("finishes by itself after a failed create the stage had no part in, with one read of the children more (1309:G8)", () => {
        const { run, gh } = begun(CHAIN, "Beta", {}, false);
        const before: number = children(gh);
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.stories.map((s) => [s.title, s.created])).toEqual([["Alpha", "earlier"], ["Beta", "this-call"], ["Gamma", "earlier"]]);
        // The other read is the one that confirms the filing.
        expect(children(gh) - before).toBe(2);
    });

    it("reads no children to match on a first filing, or when every story exists (1309:G8)", () => {
        const { gh, heal } = faulty(createOf("Demo epic — deferred scope"));
        const run: Run = checkout(draftText([{ title: "Alpha" }, { title: "Later", unticked: true }]), { run: { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Later is unbuilt.", estimate: "S" } }) } });
        expect(file(run, gh).result.failedStep).toBe("deferral stub");
        expect(children(gh)).toBe(0);
        heal();
        expect(file(run, gh).code).toBe(0);
        expect(children(gh)).toBe(1);
    });

    it("creates nothing while the epic's children cannot be read, and a repeat finishes (1309:G11)", () => {
        const { run, gh } = begun(CHAIN, "Beta", {}, false);
        const before: number = gh.writes().length;
        const runner = gh.env.filer.runnerFor(run.root);
        const failing = (args: string[]) => (args.join(" ").includes("sub_issues?") ? FAIL("down") : runner(args));
        const { code, result } = file(run, { ...gh, env: { ...gh.env, filer: { ...gh.env.filer, runnerFor: () => failing } } });
        expect(code).toBe(1);
        expect(gh.writes()).toHaveLength(before);
        expect(result.stories.map((s) => s.title)).toEqual(["Alpha", "Gamma"].filter((title: string) => titles(gh).includes(title)));
        expect(result.remaining.join("\n")).toMatch(/story issue: Beta/);
        expect(file(run, gh).code).toBe(0);
    });

    it("names the stage's story when no repository can be told, and writes nothing (1309:G7, 1309:G37)", () => {
        const { run, gh } = begun(CHAIN, "Alpha", { Alpha: "70" }, true);
        const settings: string = path.join(run.root, ".nexus", "config", "settings.yml");
        fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(/^ {2}epic-repo:.*\n/m, ""));
        const own: string = path.join(run.runDir, "stories", ".nxs-created.json");
        const held = (): string | null => (fs.existsSync(own) ? fs.readFileSync(own, "utf8") : null);
        const before: string | null = held();
        const { result } = file(run, platform(() => FAIL("down")));
        expect(result.ended).toBe("refused");
        expect(result.stories).toContainEqual({ title: "Alpha", issue: "#70", created: "earlier" });
        expect(result.remaining.join("\n")).not.toContain("story issue: Alpha");
        expect(held()).toBe(before);
        expect(gh.issues["70"].title).toBe("Alpha");
    });
});

describe("an interrupted promotion", () => {
    const argv = (run: Run): string[] => ["--draft", run.draft, "--promote", "42"];

    /** Kill the run at the first call after the stub's body was replaced. */
    function promotedThenKilled(): { run: Run; gh: Platform } {
        for (let at = 0; ; at++) {
            const run: Run = checkout(draftText(CHAIN));
            const gh: Platform = platform();
            gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
            if (!killedAt(run, gh, at, argv(run))) throw new Error("the run never promoted");
            if (gh.bodies["42"] !== undefined && !fs.readFileSync(run.draft, "utf8").includes("link:")) return { run, gh };
        }
    }

    it("takes over the stub that holds the body the run prepared (1309:G12)", () => {
        const { run, gh } = promotedThenKilled();
        // The filer had already written the number on the derived body; take that away too.
        const filing: string = path.join(run.runDir, "epic.filing.md");
        fs.writeFileSync(filing, fs.readFileSync(filing, "utf8").replace(/^link:.*\n/m, ""));
        const { code, result } = file(run, gh);
        expect(code).toBe(0);
        expect(result.epic).toEqual({ issue: "#42", created: "earlier" });
        expect(titles(gh)).toEqual(["Alpha", "Beta", "Gamma"]);
    });

    it("does not take over a stub that holds some other body (1309:G12)", () => {
        const { run, gh } = promotedThenKilled();
        const filing: string = path.join(run.runDir, "epic.filing.md");
        fs.writeFileSync(filing, fs.readFileSync(filing, "utf8").replace(/^link:.*\n/m, ""));
        gh.bodies["42"] = "Someone else's words.";
        const { code } = file(run, gh);
        expect(code).toBe(1);
        expect(titles(gh)).toEqual([]);
    });
});

describe("what an incomplete repeat names", () => {
    const featured = (): Run =>
        checkout(draftText(CHAIN, { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), {
            github: { features: "labels", "feature-label": "feature" },
            run: { "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a first result." }) },
        });

    it("names the feature issue's step when the promoted stub cannot be read (1309:G7)", () => {
        const run: Run = featured();
        let broken = (args: string[]): boolean => args.includes("PATCH") || (args[1] === "edit" && args[2] === "42");
        const gh: Platform = platform((args: string[]) => (broken(args) ? FAIL("down") : undefined));
        gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
        file(run, gh, ["--draft", run.draft, "--promote", "42"]);
        broken = (args: string[]): boolean => args[1] === "view" && args[2] === "42";
        const { code, result } = file(run, gh);
        expect(code).toBe(1);
        expect(result.featureIssue).toEqual({ issue: "#100", created: "earlier" });
        for (const step of [/close .*#100/, /promote #42/, /Gamma/]) expect(result.remaining.join("\n")).toMatch(step);
    });

    it("names recording the blockers when the feature step fails after every story exists (1309:G7)", () => {
        const run: Run = featured();
        let fault = "dependencies/blocked_by";
        const gh: Platform = platform((args: string[]) => (args.join(" ").includes(fault) ? FAIL("down") : undefined));
        expect(file(run, gh).result.stories).toHaveLength(3);
        gh.issues["100"].labels = [];
        fault = "--add-label feature";
        const { result } = file(run, gh);
        expect(result.failedStep).toBe("feature issue");
        for (const step of [/mark #100/, /blockers/]) expect(result.remaining.join("\n")).toMatch(step);
    });

    describe("when the repository cannot be told", () => {
        const promoting = (run: Run): string[] => ["--draft", run.draft, "--promote", "42"];
        /** The run folder's files with their content, and the draft's. */
        const held = (dir: string): Record<string, string> =>
            Object.fromEntries(
                (fs.readdirSync(dir, { recursive: true }) as string[]).filter((name: string) => fs.statSync(path.join(dir, name)).isFile()).map((name: string) => [name, fs.readFileSync(path.join(dir, name), "utf8")]),
            );
        const silent = (): Platform => platform(() => FAIL("gh auth login"));
        const undeclared = (draft: string = draftText(CHAIN), github: Record<string, string> = {}, run: Record<string, string> = {}): Run =>
            checkout(draft, { github: { "epic-repo": "", ...github }, run });

        it.each([[[]], [["--stop-before-filing"]]])("names what is filed and what remains, with no answer from GitHub, given %j (1309:G7, 1309:G37)", (more: string[]) => {
            const run: Run = undeclared(draftText([...CHAIN, { title: "Later", unticked: true }]), {}, {
                "epic-file.inputs.json": JSON.stringify({ decisions: "Chosen.", stub: { line: "Later is unbuilt.", estimate: "S" } }),
            });
            const { gh } = faulty(createOf("Beta"));
            file(run, gh);
            const before: Record<string, string> = held(run.root);
            const down: Platform = silent();
            const { code, result } = file(run, down, ["--draft", run.draft, ...more]);
            expect(code).toBe(1);
            expect(result).toMatchObject({ completion: "incomplete", ended: "refused", epic: { issue: "#100", created: "earlier" }, leftOut: ["Later"] });
            expect(result.refusals.map((r) => r.reason).join("\n")).toContain("could not be resolved");
            expect(result.stories).toEqual(["Alpha", "Gamma"].map((title: string) => ({ title, issue: `#${numberOf(gh, title)}`, created: "earlier" })));
            const steps: string = result.remaining.join("\n");
            for (const step of [/story issue: Beta/, /blockers/, /decisions comment/, /navigation/, /deferral stub/, /read the filing back/]) expect(steps).toMatch(step);
            expect(steps).not.toMatch(/story issue: (Alpha|Gamma)|create the epic/);
            expect(down.writes()).toEqual([]);
            expect(held(run.root)).toEqual(before);
        });

        it("names them too when the settings now lead to two repositories (1309:G7, 1309:G37)", () => {
            const run: Run = checkout(draftText(CHAIN));
            const { gh } = faulty(createOf("Beta"));
            file(run, gh);
            fs.appendFileSync(path.join(run.root, ".nexus", "config", "settings.yml"), "  story-repo: acme/other\n");
            const { result } = file(run, gh);
            expect(result.ended).toBe("refused");
            expect(result.epic).toEqual({ issue: "#100", created: "earlier" });
            expect(result.remaining.join("\n")).toMatch(/story issue: Beta/);
        });

        it("names the feature issue and its steps (1309:G7, 1309:G37)", () => {
            const run: Run = undeclared(draftText(CHAIN, { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), { features: "labels", "feature-label": "feature" }, {
                "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a first result." }),
            });
            const { gh } = faulty((args: string[]) => args.includes("PATCH") || createOf("Demo epic")(args));
            file(run, gh);
            const { result } = file(run, silent());
            expect(result.featureIssue).toEqual({ issue: "#100", created: "earlier" });
            expect(result.epic).toBeNull();
            for (const step of [/close .*#100/, /create the epic/, /story issue: Alpha/]) expect(result.remaining.join("\n")).toMatch(step);
        });

        it("words what only GitHub can tell as a check, and names no step the folder shows as done (1309:G7, 1309:G37)", () => {
            const run: Run = undeclared(draftText([{ title: "Alpha" }], { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), { features: "labels", "feature-label": "feature" }, {
                "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a first result.", decisions: "Chosen." }),
            });
            const { gh } = faulty((args: string[]) => args.join(" ").includes("sub_issues"));
            file(run, gh);
            expect(gh.issues["100"]).toMatchObject({ labels: ["feature"], state: "closed" });
            expect(gh.issues["101"].comments).toHaveLength(1);
            const steps: string[] = file(run, silent()).result.remaining;
            expect(steps.join("\n")).not.toContain("mark");
            for (const step of [/#100/, /decisions comment/]) expect(steps.filter((one: string) => step.test(one))).toEqual([expect.stringMatching(/^check /)]);
        });

        it("names the navigation only until the checkout holds it (1309:G7, 1309:G27, 1309:G37)", () => {
            const run: Run = undeclared(draftText([{ title: "Alpha" }], { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), {}, {
                "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a first result." }),
            });
            file(run, faulty((args: string[]) => args.join(" ").includes("sub_issues")).gh);
            expect(file(run, silent()).result.remaining.join("\n")).not.toContain("navigation");
            const index: string = path.join(run.root, "docs/features/README.md");
            const readme: string = path.join(run.root, "docs/features/onboarding/README.md");
            const row: string = fs.readFileSync(index, "utf8");
            fs.rmSync(index);
            expect(file(run, silent()).result.remaining.join("\n")).toContain("navigation");
            fs.writeFileSync(index, row);
            fs.writeFileSync(readme, "# Onboarding\n");
            expect(file(run, silent()).result.remaining.join("\n")).toContain("navigation");
        });

        it.each([
            ["its ledger", { Alpha: "7" }, ["Alpha"]],
            ["no ledger", null, []],
        ])("names the epic and the stories of a run the stage left half filed with %s (1309:G7, 1309:G11, 1309:G37)", (_: string, ledger: Record<string, string> | null, known: string[]) => {
            const { run } = stageRun(ledger, []);
            const settings: string = path.join(run.root, ".nexus/config/settings.yml");
            fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(/^ {2}epic-repo:.*\n/m, ""));
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("---\n", '---\nfeature_issue: "#3"\ndeferral_link: "#8"\n'));
            const before: Record<string, string> = held(run.root);
            const { code, result } = file(run, silent());
            expect(code).toBe(1);
            expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
            expect(result.stories).toEqual(known.map((title: string) => ({ title, issue: "#7", created: "earlier" })));
            expect(result.featureIssue).toEqual({ issue: "#3", created: "earlier" });
            expect(result.deferralStub).toEqual({ issue: "#8", created: "earlier" });
            expect(result.remaining).toEqual([expect.stringMatching(/finish the filing/)]);
            expect(held(run.root)).toEqual(before);
        });

        it("names the epic a killed run filed but never recorded (1309:G7, 1309:G37)", () => {
            const run: Run = undeclared();
            file(run, faulty(createOf("Alpha")).gh);
            const record: string = path.join(run.runDir, "epic-filing.json");
            fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(fs.readFileSync(record, "utf8")), epic: null }));
            fs.writeFileSync(run.draft, draftText(CHAIN));
            expect(file(run, silent()).result.epic).toEqual({ issue: "#100", created: "earlier" });
        });

        it("says that an interrupted promotion has to be read (1309:G7, 1309:G12, 1309:G37)", () => {
            const run: Run = undeclared();
            const { gh } = faulty((args: string[]) => args[1] === "edit" && args[2] === "42");
            gh.issues["42"] = { title: "Stub", labels: ["needs-refinement"], type: null, parent: null };
            file(run, gh, promoting(run));
            const { result } = file(run, silent());
            for (const step of [/read #42/, /promote #42/, /Gamma/]) expect(result.remaining.join("\n")).toMatch(step);
        });

        it("says when the record of the earlier run cannot be read (1309:G7, 1309:G37)", () => {
            const run: Run = undeclared();
            fs.writeFileSync(path.join(run.runDir, "epic-filing.json"), "{");
            expect(file(run, silent()).result.refusals.map((r) => r.reason).join("\n")).toMatch(/resolved[\s\S]*epic-filing\.json/);
        });

        it("names no step when there is no record (1309:G37)", () => {
            const { result } = file(undeclared(), silent());
            expect(result.epic).toBeNull();
            expect(result.remaining).toEqual([]);
        });
    });

    it.each(["2", "two"])("names what is filed and what remains when '--select %s' is refused on a partly filed run (1309:G7, 1309:G18)", (numbers: string) => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh } = faulty(createOf("Beta"));
        file(run, gh);
        const before: number = gh.writes().length;
        const { code, result } = file(run, gh, ["--draft", run.draft, "--select", numbers]);
        expect(code).toBe(1);
        expect(result.ended).toBe("refused");
        expect(result.epic).toEqual({ issue: "#100", created: "earlier" });
        expect(result.stories.map((s) => s.title)).toEqual(["Alpha", "Gamma"].filter((t: string) => titles(gh).includes(t)));
        for (const step of [/Beta/, /blockers/, /read the filing back/]) expect(result.remaining.join("\n")).toMatch(step);
        expect(gh.writes()).toHaveLength(before);
    });

    it.each([
        ["a selection", (_: Run): string[] => ["--select", "2"]],
        ["a faulty body", (run: Run): string[] => (fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("None.", "{{slot}}")), [])],
    ])("names them too when a run the stage started is refused for %s (1309:G7, 1309:G11)", (_: string, spoil: (run: Run) => string[]) => {
        const { run, gh } = stageRun({ Alpha: "7" }, []);
        const { result } = file(run, gh, ["--draft", run.draft, ...spoil(run)]);
        expect(result.ended).toBe("refused");
        expect(gh.writes()).toEqual([]);
        expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
        expect(result.stories).toEqual([{ title: "Alpha", issue: "#7", created: "earlier" }]);
        for (const step of [/create the story issue: Beta/, /create the story issue: Gamma/, /blockers/]) expect(result.remaining.join("\n")).toMatch(step);
    });

    describe("whatever ends a repeat early (1309:G7)", () => {
        const earlier = (issue: string): object => ({ issue, created: "earlier" });
        /** A run that filed its feature issue, epic, Alpha, Gamma and nothing more. */
        const partly = (): { run: Run; gh: Platform } => {
            const run: Run = featured();
            const { gh } = faulty(createOf("Beta"));
            file(run, gh);
            return { run, gh };
        };

        it.each([
            ["an option it does not know", (run: Run): string[] => ["--draft", run.draft, "--bogus"], 2],
            ["an option without its value", (run: Run): string[] => ["--draft", run.draft, "--select"], 2],
            ["a draft that is gone", (run: Run): string[] => (fs.rmSync(run.draft), ["--draft", run.draft]), 1],
        ])("names every issue already filed, given %s", (_: string, spoil: (run: Run) => string[], exit: number) => {
            const { run, gh } = partly();
            const before: number = gh.writes().length;
            const { code, result } = file(run, gh, spoil(run));
            expect(code).toBe(exit);
            expect(result.featureIssue).toEqual(earlier("#100"));
            expect(result.epic).toEqual(earlier("#101"));
            expect(result.stories.map((s) => s.title)).toEqual(["Alpha", "Gamma"]);
            const steps: string = result.remaining.join("\n");
            expect(steps).toMatch(/story issue: Beta/);
            expect(steps).not.toMatch(/create the (feature|epic)|story issue: (Alpha|Gamma)/);
            expect(gh.writes()).toHaveLength(before);
        });

        it("names the feature issue of a run the stage started when its draft is gone", () => {
            for (const ledger of [true, false]) {
                const { run, gh } = stageRun({ Alpha: "7" }, []);
                const fields = `link: "#5"\nfeature_path: docs/features/onboarding\n${ledger ? "" : 'feature_issue: "#3"\n'}`;
                fs.writeFileSync(path.join(run.runDir, "epic.filing.md"), `---\n${fields}---\n\nBody.\n`);
                if (ledger) {
                    fs.mkdirSync(path.join(run.runDir, "feature"));
                    fs.writeFileSync(path.join(run.runDir, "feature", ".nxs-created.json"), JSON.stringify({ "feature-docs-features-onboarding": { number: "3", title: "Onboarding" } }));
                }
                fs.rmSync(run.draft);
                const { result } = file(run, gh);
                expect(result.epic).toEqual(earlier("#5"));
                expect(result.featureIssue).toEqual(earlier("#3"));
            }
        });

        it.each([
            ["the settings", ".nexus/config/settings.yml", "github:\n  no-such-key: x\n"],
            ["the stage's ledger", ".nexus/tmp/planning/nxs-epic-demo/.nxs-created.json", '{"5.01": null}'],
        ])("gives the result for a wrong option although %s cannot be read", (_: string, name: string, content: string) => {
            const { run, gh } = stageRun({ Alpha: "7" }, []);
            fs.writeFileSync(path.join(run.root, name), content);
            const { code, result } = file(run, gh, ["--draft", run.draft, "--bogus"]);
            expect(code).toBe(2);
            expect(result.ended).toBe("refused");
            expect(result.refusals.map((r) => r.reason).join("\n")).toContain("--bogus");
        });

        it.each([
            ["a wrong option", (run: Run): string[] => ["--draft", run.draft, "--bogus"], /option/],
            ["a missing draft", (run: Run): string[] => (fs.rmSync(run.draft), ["--draft", run.draft]), /draft/],
        ])("says what the remaining step waits for, given %s", (_: string, spoil: (run: Run) => string[], reason: RegExp) => {
            const { run, gh } = stageRun({ Alpha: "7" }, []);
            fs.writeFileSync(path.join(run.runDir, "epic.filing.md"), '---\nlink: "#5"\n---\n\nBody.\n');
            const { result } = file(run, gh, spoil(run));
            expect(result.remaining).toEqual([expect.stringMatching(/finish the filing of #5/)]);
            expect(result.remaining[0]).toMatch(reason);
            expect(result.remaining[0]).not.toContain("repository");
        });

        it("names every issue already filed when the filing record cannot be read", () => {
            const { run, gh } = partly();
            fs.writeFileSync(path.join(run.runDir, "epic-filing.json"), "{");
            for (const answers of [gh, platform(() => FAIL("down"))]) {
                const { code, result } = file(run, answers);
                expect(code).toBe(1);
                expect(result.featureIssue).toEqual(earlier("#100"));
                expect(result.epic).toEqual(earlier("#101"));
                expect(result.stories.map((s) => s.title)).toEqual(["Alpha", "Gamma"]);
                expect(result.remaining).toEqual([expect.stringMatching(/finish the filing of #101/)]);
            }
        });

        it("names the feature issue the stage filed before a refused first call", () => {
            for (const argv of [["--select", "two"], ["--select", "99"], []]) {
                const run: Run = featured();
                fs.mkdirSync(path.join(run.runDir, "feature"));
                fs.writeFileSync(path.join(run.runDir, "feature", ".nxs-created.json"), JSON.stringify({ "feature-docs-features-onboarding": { number: "3", title: "Onboarding" } }));
                fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("None.", "{{slot}}"));
                const { result } = file(run, platform(), ["--draft", run.draft, ...argv]);
                expect(result.ended).toBe("refused");
                expect(result.featureIssue).toEqual(earlier("#3"));
                expect(result.remaining).toEqual([expect.stringMatching(/finish the filing/)]);
            }
        });

        it("names the feature issue and a story the draft no longer titles so, when stories are held", () => {
            const { run, gh } = stageRun({ Alpha: "7", Renamed: "8" }, []);
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("---\n", '---\nfeature_issue: "#3"\n'));
            const { result } = file(run, gh);
            expect(result.failedStep).toBe("stories");
            expect(result.featureIssue).toEqual(earlier("#3"));
            expect(result.stories).toEqual([
                { title: "Alpha", ...earlier("#7") },
                { title: "Renamed", ...earlier("#8") },
            ]);
        });

        it("names a story the draft no longer titles so when the repository cannot be told", () => {
            const { run } = stageRun({ Alpha: "7", Renamed: "8" }, []);
            const settings: string = path.join(run.root, ".nexus/config/settings.yml");
            fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(/^ {2}epic-repo:.*\n/m, ""));
            expect(file(run, platform(() => FAIL("down"))).result.stories.map((s) => s.issue)).toEqual(["#7", "#8"]);
        });

        it("names the stub the stage filed when the create of a missing story fails", () => {
            const { run } = stageRun({ Alpha: "7" }, []);
            fs.writeFileSync(run.draft, fs.readFileSync(run.draft, "utf8").replace("---\n", '---\ndeferral_link: "#8"\n'));
            const { result } = file(run, faulty(createOf("Beta")).gh);
            expect(result.failedStep).toBe("stories");
            expect(result.deferralStub).toEqual(earlier("#8"));
        });
    });

    describe("when a run the stage started is refused for a fault of the whole draft", () => {
        const FAULTS: [string, (draft: string) => string][] = [
            ["an ordering block with no row for a story", (draft: string) => draft.replace(/^- \*\*Beta\*\*.*\n/m, "")],
            ["an ordering block that runs in a circle", (draft: string) => draft.replace("- **Alpha** — blocked by: none", "- **Alpha** — blocked by: Beta")],
            ["two stories with one title", (draft: string) => draft.replace("### Story 3: Gamma", "### Story 3: Beta")],
            ["a title that holds '---'", (draft: string) => draft.replaceAll("Gamma", "Gamma --- more")],
            ["no epic title", (draft: string) => draft.replace(/^epic:.*\n/m, "")],
        ];
        const spoil = (run: Run, fault: (draft: string) => string): void => fs.writeFileSync(run.draft, fault(fs.readFileSync(run.draft, "utf8")));
        const offline = (run: Run): Platform => {
            const settings: string = path.join(run.root, ".nexus/config/settings.yml");
            fs.writeFileSync(settings, fs.readFileSync(settings, "utf8").replace(/^ {2}epic-repo:.*\n/m, ""));
            return platform(() => FAIL("gh auth login"));
        };

        it.each(FAULTS)("names the filed stories and the one step that remains, given %s (1309:G7, 1309:G11)", (_: string, fault: (draft: string) => string) => {
            const { run, gh } = stageRun({ Alpha: "7", Beta: "8" }, []);
            spoil(run, fault);
            const { code, result } = file(run, gh);
            expect(code).toBe(1);
            expect(result).toMatchObject({ completion: "incomplete", ended: "refused", epic: { issue: "#5", created: "earlier" } });
            expect(result.stories).toEqual([
                { title: "Alpha", issue: "#7", created: "earlier" },
                { title: "Beta", issue: "#8", created: "earlier" },
            ]);
            expect(result.remaining).toEqual([expect.stringMatching(/finish the filing.*draft/)]);
            expect(gh.writes()).toEqual([]);
        });

        it.each(FAULTS)("names them too when the repository cannot be told, given %s (1309:G7, 1309:G37)", (_: string, fault: (draft: string) => string) => {
            const { run } = stageRun({ Alpha: "7" }, []);
            spoil(run, fault);
            const { result } = file(run, offline(run));
            expect(result.stories).toEqual([{ title: "Alpha", issue: "#7", created: "earlier" }]);
            expect(result.remaining).toEqual([expect.stringMatching(/finish the filing/)]);
        });

        it("names the feature issue and the stub the draft records (1309:G7)", () => {
            const { run, gh } = stageRun({ Alpha: "7" }, []);
            spoil(run, (draft: string) => FAULTS[0][1](draft).replace("---\n", '---\nfeature_issue: "#3"\ndeferral_link: "#8"\n'));
            const { result } = file(run, gh);
            expect(result.featureIssue).toEqual({ issue: "#3", created: "earlier" });
            expect(result.deferralStub).toEqual({ issue: "#8", created: "earlier" });
        });

        it("names the epic's children that are stories of the draft when the stage's record is gone (1309:G7, 1309:G11)", () => {
            const { run, gh } = stageRun(null, ["Alpha", "Something else"], { record: true });
            spoil(run, FAULTS[0][1]);
            const { result } = file(run, gh);
            expect(result.stories).toEqual([{ title: "Alpha", issue: "#10", created: "earlier" }]);
            expect(gh.writes()).toEqual([]);
        });

        it("property: every issue on the stage's record is named once, in the order it was created (1309:G7)", () => {
            for (let seed = 1; seed <= 25; seed++) {
                const pick = chooser(seed);
                const count: number = 1 + pick(14);
                const { run, gh } = stageRun(null, []);
                const entries: [string, { number: string; title: string }][] = Array.from({ length: count }, (_: unknown, i: number) => [
                    String(i + 1).padStart(2, "0"),
                    { number: String(95 + i), title: `Story of ${i}` },
                ]);
                // A repeat the process did not finish holds a story under two references.
                const twice: [string, { number: string; title: string }][] = entries.filter(() => pick(2) === 0).map(([ref, entry]) => [`5.${ref}`, entry]);
                fs.writeFileSync(path.join(run.runDir, ".nxs-created.json"), JSON.stringify(Object.fromEntries([...twice, ...entries])));
                spoil(run, FAULTS[pick(4)][1]);
                const { result } = file(run, gh);
                expect(result.stories.map((s) => s.issue), `seed ${seed}`).toEqual(entries.map(([, entry]) => `#${entry.number}`));
                expect(result.remaining, `seed ${seed}`).toHaveLength(1);
            }
        });
    });

    it("names the epic when a run the stage started has an unreadable inputs file (1309:G7)", () => {
        const { run, gh } = stageRun({ Alpha: "7" }, []);
        fs.writeFileSync(path.join(run.runDir, "epic-file.inputs.json"), "{");
        const { result } = file(run, gh);
        expect(result.epic).toEqual({ issue: "#5", created: "earlier" });
        expect(result.remaining.join("\n")).toContain("#5");
    });
});

describe("how a run ends", () => {
    it("keeps the run folder and names the steps that remain (1309:G7, 1309:G13)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh } = faulty(createOf("Alpha"));
        const { result } = file(run, gh);
        expect(result.completion).toBe("incomplete");
        expect(result.remaining.join("\n")).toMatch(/Alpha[\s\S]*Beta/);
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("removes the run folder only after a complete result, on a repeat too (1309:G13)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh, heal } = faulty(createOf("Beta"));
        file(run, gh);
        heal();
        const { standingAtResult } = file(run, gh);
        expect(standingAtResult).toBe(true);
        expect(fs.existsSync(run.runDir)).toBe(false);
    });

    it("names the body and the line that failed, with nothing written (1309:G14)", () => {
        const gh: Platform = platform();
        const { result } = file(checkout(draftText([{ title: "Alpha", criteria: ["- no checkbox"] }])), gh);
        expect(gh.writes()).toEqual([]);
        expect(result.refusals).toContainEqual(expect.objectContaining({ body: "Alpha", line: expect.any(Number) }));
    });

    it("refuses a draft deeper than directly inside a run folder (1309:G16)", () => {
        const run: Run = checkout(draftText(CHAIN), { run: { "nested/epic.md": draftText(CHAIN) } });
        const gh: Platform = platform();
        const { code } = file(run, gh, ["--draft", path.join(run.runDir, "nested", "epic.md")]);
        expect(code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(fs.existsSync(run.runDir)).toBe(true);
    });
});

describe("confirming on GitHub", () => {
    const types: Record<string, string> = { classification: "types", "epic-type": "Epic", "story-type": "Story" };
    const typed = (args: string[]) =>
        args.some((v: string) => v.includes("issueTypes("))
            ? OK(JSON.stringify({ data: { repository: { issueTypes: { nodes: ["Epic", "Story"].map((name: string) => ({ name, id: `T_${name}` })) } } } }))
            : undefined;

    it("links a story the first run could not link, on a repeat (1309:G1, 1309:G25)", () => {
        const run: Run = checkout(draftText(CHAIN));
        const { gh, heal } = faulty((args: string[]) => args.some((v: string) => v.includes("addSubIssue")));
        expect(file(run, gh).result.completion).toBe("incomplete");
        heal();
        expect(file(run, gh).result.completion).toBe("complete");
        for (const title of ["Alpha", "Beta", "Gamma"]) expect(gh.issues[numberOf(gh, title)].parent).toBe(numberOf(gh, "Demo epic"));
    });

    it("is incomplete while an issue lacks its type, and a repeat sets it (1309:G25)", () => {
        const run: Run = checkout(draftText(CHAIN), { github: types });
        let broken = true;
        const gh: Platform = platform((args: string[]) => (broken && args.some((v: string) => v.includes("updateIssue")) ? FAIL() : typed(args)));
        const first: Outcome = file(run, gh);
        expect(first.result.completion).toBe("incomplete");
        expect(first.result.remaining.join("\n")).toContain("#100");
        broken = false;
        expect(file(run, gh).result.completion).toBe("complete");
        expect(gh.created.map((c: Created) => gh.issues[c.number].type)).toEqual(["Epic", "Story", "Story", "Story"]);
    });

    it("sets the markers and the design label a killed run never set (1309:G25, 1309:G8)", () => {
        const run: Run = checkout(draftText(CHAIN, { frontmatter: { link: '"#5"' } }));
        const gh: Platform = platform();
        expect(file(run, gh).code).toBe(0);
        expect(gh.issues["5"].labels).toEqual(expect.arrayContaining(["epic", "needs-design"]));
    });

    it("does not put the design label back on an epic that has its record (1309:G25)", () => {
        const { run, gh } = stageRun(null, [], { record: true });
        file(run, gh);
        expect(gh.issues["5"].labels).not.toContain("needs-design");
    });

    it("is incomplete when the children cannot be read back (1309:G25)", () => {
        const gh: Platform = platform((args: string[]) => (args.join(" ").includes("sub_issues?") ? FAIL() : undefined));
        const run: Run = checkout(draftText(CHAIN));
        const { result } = file(run, gh);
        expect(result.completion).toBe("incomplete");
        expect(fs.existsSync(run.runDir)).toBe(true);
    });
});
