/**
 * Epic #1430, story #1432: where features are issues, each intake follow-up names its own feature.
 *
 * The stage is a command body, so most of these pin the rules it states. The rules that rest on the
 * filer are driven through the filer itself, the way the stage calls it.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { type RunResult } from "../../delivery-config/src/gh.js";
import { FAIL, OK, checkoutWith, filingPlatform, recordingIo, scratch, writeItem } from "../../delivery-config/src/story-filer/fixtures.js";
import { runCreateStory } from "../../delivery-config/src/story-filer/run.js";
import { authoredComponentRoot } from "./vendor-components.js";

const SRC_DIR: string = __dirname;

const INTAKE: string = fs.readFileSync(path.join(authoredComponentRoot(SRC_DIR), "commands", "nxs.intake.md"), "utf8");

const flatten = (text: string): string => text.replace(/\s+/g, " ");

/** The text from one top-level heading up to the next one named. */
function section(from: string, to: string): string {
    const start: number = INTAKE.indexOf(`\n# ${from}`);
    const end: number = INTAKE.indexOf(`\n# ${to}`, start + 1);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    return flatten(INTAKE.slice(start, end));
}

const saved = (): string => section("Phase 2.5", "Phase 3");
const reading = (): string => section("Phase 4 ", "Phase 4.5");
const featurePhase = (): string => section("Phase 4.5", "Phase 5 ");
const gate = (): string => section("Phase 6 ", "Phase 6.5");
const filing = (): string => section("Phase 6.5", "Phase 7");
const entry = (): string => section("Phase 7", "Phase 8");
const report = (): string => flatten(INTAKE.slice(INTAKE.indexOf("\n# Phase 8")));

const EPICS = "acme/tracker";
const STORIES = "acme/specs";

function workspace(): string {
    return checkoutWith({ classification: "labels", "story-repo": STORIES, "epic-repo": EPICS, project: "none", features: "labels" });
}

function followUp(ref: string, feature: number): string {
    return `---\nref: ${ref}\ntitle: "Goal ${ref}"\nblocked_by: none\nlabels: [unplanned]\nfeature_issue: "#${feature}"\n---\n\nA goal.\n\n## Meta\n\n- **feature issue:** #${feature}\n`;
}

interface Graph {
    labels: Record<string, string[]>;
    related: Record<string, number[]>;
    failLinks: boolean;
}

function graph(labels: Record<string, string[]> = { "5": ["feature"], "7": ["feature"] }): Graph {
    return { labels, related: {}, failLinks: false };
}

function answers(g: Graph): (args: string[]) => RunResult | undefined {
    return (args: string[]): RunResult | undefined => {
        if (args[0] !== "api" || args[1] !== "graphql") return undefined;
        const value = (name: string): string => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
        if (value("query").startsWith("mutation")) {
            if (g.failLinks) return FAIL("HTTP 502");
            const [from, to] = [value("issue").slice(3), value("related").slice(3)];
            (g.related[to] ??= []).push(Number(from));
            return OK("{}");
        }
        if (!value("query").includes("relatesTo")) return undefined;
        const n: string = value("num");
        const issue = {
            id: `ID_${n}`,
            issueType: null,
            labels: { nodes: (g.labels[n] ?? []).map((name) => ({ name })) },
            relatesTo: { nodes: [] },
        };
        return OK(JSON.stringify({ data: { repository: { issue } } }));
    };
}

/** File the follow-up batch with the flags Phase 6.5 gives where features are issues. */
function fileBatch(root: string, platform: ReturnType<typeof filingPlatform>): { code: number; output: string } {
    const io = recordingIo(root);
    const code: number = runCreateStory([scratch(root), "--issues-repo", EPICS, "--keep-manifest", "--classification-label", "epic"], io, platform.env);
    return { code, output: io.all() };
}

const creates = (platform: ReturnType<typeof filingPlatform>): string[][] => platform.calls.filter((c) => c[0] === "issue" && c[1] === "create");

describe("what intake files where features are issues (story #1432)", () => {
    it("gives each kept follow-up its own feature, starting from the change's own, and files it as an unplanned epic (1430:G1)", () => {
        expect(gate()).toMatch(/each (line|follow-up) starts under the \*\*starting feature\*\*/i);
        expect(gate()).toMatch(/lines the lead has not set follow it/i);
        expect(filing()).toMatch(/each filed follow-up names its own feature/i);
        expect(filing()).toMatch(/unplanned epic/i);
    });

    it("links two follow-ups that name different features each to its own (1430:G1)", () => {
        const root: string = workspace();
        writeItem(root, "STORY-STUB-01.md", followUp("STUB-01", 5));
        writeItem(root, "STORY-STUB-02.md", followUp("STUB-02", 7));
        const g: Graph = graph();

        expect(fileBatch(root, filingPlatform(answers(g))).code).toBe(0);
        expect(g.related).toEqual({ "5": [100], "7": [101] });
    });

    it("files a new feature's issue, and closes it, before any follow-up that names it (1430:G2)", () => {
        const phase: string = filing();
        const workItem: number = phase.indexOf("nexus feature-issue work-item");
        const close: number = phase.indexOf("nexus feature-issue close");
        const batch: number = phase.indexOf('nexus create-story "<saved>/follow-ups"');
        expect(workItem).toBeGreaterThan(-1);
        expect(close).toBeGreaterThan(workItem);
        expect(batch).toBeGreaterThan(close);
    });

    it("does not file a follow-up with no feature, and names it in the final report but not in the record (1430:G4)", () => {
        expect(gate()).toMatch(/with no feature (shows|is shown) as not filed/i);
        expect(filing()).toMatch(/not filed gets no work item/i);
        expect(report()).toMatch(/not filed/i);
        expect(report()).toMatch(/not in the (close )?record/i);
    });

    it("shows every follow-up as not filed when the features cannot be listed (1430:G4)", () => {
        expect(gate()).toMatch(/cannot be listed, every follow-up shows as not filed/i);
    });

    it("sends every issue it files to the repository that holds the epics, falling back to the checkout's own (1430:G15)", () => {
        const phase: string = filing();
        expect(phase).toContain('EPIC_REPO="$(nexus config resolve epic-repo)"');
        expect(phase).toContain('EPIC_REPO="${EPIC_REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"');
        const commands: string[] = phase.split("nexus create-story ").slice(1).filter((c) => c.startsWith('"<saved>'));
        expect(commands).toHaveLength(2);
        for (const command of commands) expect(command.slice(0, command.indexOf("```"))).toContain('--issues-repo "$EPIC_REPO"');
    });

    it("files into the epic repository when the workspace keeps stories elsewhere (1430:G15)", () => {
        const root: string = workspace();
        writeItem(root, "STORY-STUB-01.md", followUp("STUB-01", 5));
        const platform = filingPlatform(answers(graph()));

        expect(fileBatch(root, platform).code).toBe(0);
        expect(creates(platform)).toHaveLength(1);
        expect(creates(platform)[0]).toContain(EPICS);
        expect(creates(platform)[0]).not.toContain(STORIES);
    });
});

describe("the intake gate and new features (story #1432)", () => {
    it("files nothing after a change until the gate was shown again and approved (1430:G7)", () => {
        expect(gate()).toMatch(/after any change[^.]*(follow-up|feature it follows)[^.]*shown again/i);
        expect(gate()).toMatch(/approval covers only what was last shown/i);
    });

    it("takes a new feature's name only from the lead and shows its one-line statement before approval (1430:G9)", () => {
        expect(gate()).toMatch(/only the lead names a new feature/i);
        expect(gate()).toMatch(/one-line statement/i);
        expect(gate()).toContain("nexus feature-issue lookup");
    });

    it("files one feature issue per feature path, and none when an issue already records it, also on a repeat (1430:G10)", () => {
        expect(gate()).toMatch(/share one feature issue/i);
        expect(filing()).toContain('--ledger "<saved>/feature-<slug>/.nxs-created.json"');
        expect(filing()).toMatch(/`reuse`[^.]*file none/i);
    });
});

describe("failure and repeat of an intake (story #1432)", () => {
    it("saves the approved follow-ups before the first GitHub write (1430:G12)", () => {
        expect(filing()).toMatch(/before the first GitHub write/i);
        expect(filing().search(/before the first GitHub write/i)).toBeLessThan(filing().indexOf("nexus feature-issue work-item"));
        expect(saved()).toContain(".nexus/tmp/saved-intake/");
    });

    it("drafts nothing on a repeat whose body and range are unchanged, and locks what was filed (1430:G12, 1430:G13)", () => {
        expect(saved()).toMatch(/both match[^.]*draft nothing/i);
        expect(saved()).toMatch(/locked/i);
    });

    it("files nothing a second time when the same batch is run again (1430:G13)", () => {
        const root: string = workspace();
        writeItem(root, "STORY-STUB-01.md", followUp("STUB-01", 5));
        expect(fileBatch(root, filingPlatform(answers(graph()))).code).toBe(0);

        const repeat = filingPlatform(answers(graph()));
        expect(fileBatch(root, repeat).code).toBe(0);
        expect(creates(repeat)).toHaveLength(0);
    });

    it("writes no entry until every follow-up approved for filing has an issue number (1430:G14)", () => {
        expect(filing()).toMatch(/every follow-up approved for filing has an issue number/i);
        expect(filing()).toMatch(/write no entry/i);
        expect(entry()).toMatch(/remove the saved intake/i);
    });

    it("drafts and asks again when the body or range changed, keeping filed follow-ups locked (1430:G34)", () => {
        expect(saved()).toMatch(/either differs[^.]*say so/i);
        expect(saved()).toMatch(/draft the record again/i);
        expect(gate()).toMatch(/fingerprint again/i);
        expect(gate()).toMatch(/nothing (more )?(is )?filed/i);
    });

    it("takes the fingerprint before it reads the body the record is drafted from (1430:G36)", () => {
        const phase: string = reading();
        expect(phase.indexOf("nexus record-digest")).toBeGreaterThan(-1);
        expect(phase.indexOf("nexus record-digest")).toBeLessThan(phase.indexOf("gh pr view"));
    });

    it("writes that same fingerprint into the entry, also from saved content (1430:G36)", () => {
        expect(entry()).toMatch(/where features are issues[^.]*draft fingerprint/i);
        expect(entry()).toMatch(/from saved content/i);
    });
});

describe("behaviour kept from before (epic #1430)", () => {
    it("never blocks approval on an empty feature for the change, and records it with none (1430:G27)", () => {
        expect(gate()).toMatch(/empty (answer|feature)[^.]*never blocks approval/i);
        expect(gate()).toMatch(/recorded with no feature/i);
    });

    it("leaves docs-tree follow-ups as they were, all under the change's feature (1430:G29)", () => {
        expect(filing()).toMatch(/in a docs-tree repository every kept follow-up gets the same feature/i);
        expect(filing()).toContain('nexus create-story "<scratch-folder>"');
    });

    it("lets pull request text only select among existing features (1430:G30)", () => {
        expect(featurePhase()).toMatch(/pull request can only select among existing features/i);
        expect(gate()).toMatch(/never name (a|one) (new feature )?from the pull request/i);
    });

    it("writes nothing to GitHub or disk before the lead approves (1430:G31)", () => {
        expect(gate()).toMatch(/nothing above has been written yet/i);
        expect(gate()).not.toContain("nexus create-story");
        expect(gate()).not.toContain("feature-issue work-item");
        expect(saved()).toMatch(/read-only/i);
    });

    it("refuses, creating nothing, a follow-up naming an issue that is not a feature (1430:G32)", () => {
        const root: string = workspace();
        writeItem(root, "STORY-STUB-01.md", followUp("STUB-01", 6));
        const platform = filingPlatform(answers(graph({ "6": ["epic"] })));

        const filed = fileBatch(root, platform);
        expect(filed.code).toBe(1);
        expect(filed.output).toMatch(/#6/);
        expect(creates(platform)).toHaveLength(0);
    });

    it("warns on a failed related link without failing the filing (1430:G33)", () => {
        const root: string = workspace();
        writeItem(root, "STORY-STUB-01.md", followUp("STUB-01", 5));
        const g: Graph = graph();
        g.failLinks = true;

        const filed = fileBatch(root, filingPlatform(answers(g)));
        expect(filed.code).toBe(0);
        expect(filed.output).toMatch(/warning.*#5/i);
        expect(filing()).toMatch(/failed related link[^.]*does not stop/i);
    });
});
