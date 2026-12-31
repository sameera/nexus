/**
 * `nexus epic-file` — file an approved epic draft as an epic issue and one issue per story (epic
 * #1309, story #1311; decision record #1395).
 *
 * The command composes the epic filer and the story filer and rebuilds neither. Everything that can
 * be checked by reading is checked before the first GitHub write. One structured result goes to
 * standard output; the filers' progress goes to the error stream.
 *
 * Run again on the same run folder, it finishes from what the folder records and files nothing twice
 * (story #1312).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { REFERENCE_FAULTS, epicHome, readFeatureReference, shortenFeatureReferences, type HomeLookup } from "@nexus/delivery-config/epic-feature";
import { resolveFeatureSetting, type FeatureSetting } from "./feature-issue.js";
import { defaultEpicEnvironment, type EpicEnvironment } from "@nexus/delivery-config/epic-filer/environment";
import { withDeferralLink, withFeatureIssue, withIssuesRepo, withLink } from "@nexus/delivery-config/epic-filer/link";
import { runCreateEpic } from "@nexus/delivery-config/epic-filer/run";
import { resolveOwnerRepo, type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { layersAt, resolveKeyFromLayers, type RootLayers } from "@nexus/delivery-config/resolve";
import { defaultEnvironment, type FilerEnvironment } from "@nexus/delivery-config/story-filer/environment";
import { normalizeRef } from "@nexus/delivery-config/story-filer/frontmatter";
import { ledgerPathFor, loadLedger, saveLedger, type Ledger } from "@nexus/delivery-config/story-filer/ledger";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { type ToolkitIo } from "@nexus/delivery-config/io";
import { PLANNING_NAMESPACE, removePlanningDir } from "@nexus/epic-resolve/planning-dir";
import { checkApplied, type RazorFinding } from "@nexus/scope-razor/check";
import { type ChecklistItem } from "@nexus/scope-razor/offer";
import { storyTitles } from "@nexus/scope-razor/ordering";
import { type AssetCheck, type AssetResult, assetSteps, type AssetStep, checkAssets, declaredAssets, filedDraft, filedStoryBody, names, publishAssets, reportAssets, stillPublished } from "./epic-file-assets.js";
import { prepareDraft, storyGroups, type PreparedDraft, type PreparedStory, type Refusal } from "./epic-file-draft.js";
import { confirmOnGitHub } from "./epic-file-github.js";
import { loadRecord, saveRecord, type FilingRecord, type RecordedAsset, type RecordedStory } from "./epic-file-record.js";
import { holdsPreparedBody, matchStageRun, stageIssues, stageLedger, type StageMatch } from "./epic-file-resume.js";
import { checklistLines, parseSelection, planSelection, removedStories, sameSelection, storyItems, type AppliedSelection, type RemovedStories, type SelectionPlan } from "./epic-file-selection.js";
import { checkStubInput, deferralFloor, filedStub, fileStub, type StubFiling, type StubInput } from "./epic-file-stub.js";
import {
    confirmFeatureLink,
    fileFeature,
    type FeaturePlan,
    insideCheckout,
    lacksFeaturePath,
    ledgerNumber,
    navigationMissing,
    navigationReadme,
    planFeature,
    postDecisions,
    seeFeature,
    writeNavigation,
} from "./epic-file-surround.js";
import { featureSteps, issueSteps } from "./epic-file-stop.js";
import { readingListPath, type ReadingList } from "./reading-list.js";

export const EPIC_FILE_USAGE: string = [
    "  nexus epic-file --draft <epic.md> [--promote <issue>] [--select <numbers>] [--stop-before-filing]",
    "      File the approved draft in its planning run folder: the epic, then one issue per story of the",
    "      ticked set in the order of the draft's ordering block. --promote fills in the named stub's own",
    "      issue as the epic. epic-file.inputs.json in the run folder holds the story labels, the new",
    "      feature's one-line statement, the text of the decisions comment and the deferral stub's line",
    "      and estimate. Asked-for stories left out are filed last as one unplanned stub, unless the",
    "      promoted stub's own deferral counted one story. It publishes the assets assets.json",
    "      declares before it creates the first issue, files a feature issue when one is owed, posts the decisions comment and,",
    "      where features are recorded in the docs tree, writes the feature's navigation. Prints one",
    "      JSON result, and removes the run folder when the filing is complete.",
    "      --select takes the numbers the reviewer typed at the razor-offer checklist, separated by",
    "      commas or spaces; the ticked set with those lines flipped is applied to the draft, once.",
    "      --stop-before-filing applies and checks everything, says what remains and writes nothing",
    "      to GitHub.",
    "      Run again on the same folder, it files only what is missing; --draft is all a repeat needs.",
].join("\n");

/** The derived filing draft in the run folder. */
const FILING_FILE = "epic.filing.md";

/** The caller's file, which the command reads and never writes. */
export const INPUTS_FILE = "epic-file.inputs.json";

export interface FiledIssue {
    issue: string;
    created: "this-call" | "earlier";
}

export interface EpicFileResult {
    completion: "complete" | "incomplete";
    ended: "filed" | "stopped" | "refused" | "failed";
    failedStep: string | null;
    featureIssue: FiledIssue | null;
    assets: AssetResult[];
    epic: FiledIssue | null;
    /** The selection in force, and whether this call applied it. */
    selection: { numbers: number[]; applied: "this-call" | "earlier" } | null;
    /** The titles of the stories that are filed, in creation order. */
    filedSet: string[];
    stories: (FiledIssue & { title: string })[];
    sequence: { issue: string; blockedBy: string[] }[];
    leftOut: string[];
    deferralStub: FiledIssue | null;
    /** Why no stub was filed, with the asked-for stories that go unrecorded for that reason. */
    noStub: { reason: string; stories: string[] } | null;
    remaining: string[];
    toSupply: string[];
    refusals: Refusal[];
    warnings: string[];
}

export interface EpicFileEnvironment {
    filer: FilerEnvironment;
    epic: EpicEnvironment;
}

export const defaultEpicFileEnvironment: EpicFileEnvironment = { filer: defaultEnvironment, epic: defaultEpicEnvironment };

interface Args {
    draft: string | null;
    promote: string | null;
    select: string;
    stop: boolean;
    /** The first thing wrong with the arguments, or null. */
    error: string | null;
}

/** Reads on after a wrong argument, so the draft it names can still be told. */
function parseArgs(argv: string[]): Args {
    const args: Args = { draft: null, promote: null, select: "", stop: false, error: null };
    for (let i = 0; i < argv.length; i++) {
        const flag: string = argv[i];
        if (flag === "--stop-before-filing") {
            args.stop = true;
            continue;
        }
        if (flag !== "--draft" && flag !== "--promote" && flag !== "--select") {
            args.error ??= `unrecognized argument '${flag}'`;
            continue;
        }
        const value: string | undefined = argv[++i];
        if (value === undefined) args.error ??= `${flag} expects a value`;
        else if (flag === "--draft") args.draft = value;
        else if (flag === "--promote") args.promote = value.replace(/^#/, "");
        else args.select = value.trim();
    }
    return args;
}

function emptyResult(): EpicFileResult {
    return {
        completion: "incomplete",
        ended: "refused",
        failedStep: null,
        featureIssue: null,
        assets: [],
        epic: null,
        selection: null,
        filedSet: [],
        stories: [],
        sequence: [],
        leftOut: [],
        deferralStub: null,
        noStub: null,
        remaining: [],
        toSupply: [],
        refusals: [],
        warnings: [],
    };
}

/** Everything one run carries between its steps. */
interface Run {
    root: string;
    runDir: string;
    draft: string;
    layers: RootLayers;
    gh: GhRunner;
    repo: { owner: string; name: string };
    env: EpicFileEnvironment;
    /** The io the filers write to: their progress is this command's error stream. */
    child: ToolkitIo;
    result: EpicFileResult;
    /** Every line the filers wrote. */
    said: string[];
    /** No repository could be told, so nothing is asked of GitHub. */
    offline?: boolean;
}

const slug = (repo: { owner: string; name: string }): string => `${repo.owner}/${repo.name}`;

/** The repository `declared` names, or the current one; null when neither can be told. */
function repository(gh: GhRunner, declared: string | null): { owner: string; name: string } | null {
    if (declared !== null && !declared.includes("/")) return null;
    return resolveOwnerRepo(gh, declared);
}

/** For a run that has no repository to ask: every read goes unanswered. */
const noAnswer: GhRunner = () => ({ status: 1, stdout: "", stderr: "" });

/** The one repository epics and stories go to, or the refusal that names why there is none (D14). */
function oneRepository(layers: RootLayers, gh: GhRunner): { owner: string; name: string } | string {
    const declared = (name: string): string | null => resolveKeyFromLayers(layers, name) || null;
    const epic = repository(gh, declared("epic-repo"));
    const story = repository(gh, declared("story-repo"));
    if (epic === null) return `the epic repository (github.epic-repo: ${declared("epic-repo") ?? "the current one"}) could not be resolved`;
    if (story === null) return `the story repository (github.story-repo: ${declared("story-repo") ?? "the current one"}) could not be resolved`;
    if (slug(epic).toLowerCase() !== slug(story).toLowerCase()) {
        return `epics go to ${slug(epic)} and stories to ${slug(story)}; stories cannot be linked to an epic in another repository (#1394)`;
    }
    return epic;
}

interface Inputs {
    labels: Record<string, string[]>;
    statement: string;
    decisions: string | null;
    stub: StubInput;
}

function readInputs(runDir: string): Inputs | string {
    const file: string = path.join(runDir, INPUTS_FILE);
    if (!fs.existsSync(file)) return { labels: {}, statement: "", decisions: null, stub: { line: "", estimate: "" } };
    try {
        const data = JSON.parse(fs.readFileSync(file, "utf8")) as { labels?: unknown; statement?: unknown; decisions?: unknown; stub?: { line?: unknown; estimate?: unknown } | null };
        const labels: unknown = data.labels ?? {};
        const lists: unknown[] = Object.values(labels as Record<string, unknown>);
        if (!lists.every((list: unknown) => Array.isArray(list) && list.every((name: unknown) => typeof name === "string"))) {
            return `${INPUTS_FILE}: 'labels' must map each story title to a list of label names`;
        }
        const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
        return {
            labels: labels as Record<string, string[]>,
            statement: text(data.statement),
            decisions: text(data.decisions) || null,
            stub: { line: text(data.stub?.line), estimate: text(data.stub?.estimate) },
        };
    } catch {
        return `${INPUTS_FILE} cannot be read as JSON`;
    }
}

/** The labels `.nexus/config/issue-labels.yaml` declares, lower-cased. */
function declaredLabels(root: string): Set<string> {
    let text = "";
    try {
        text = fs.readFileSync(path.join(root, ".nexus", "config", "issue-labels.yaml"), "utf8");
    } catch {
        return new Set();
    }
    return new Set([...text.matchAll(/^[ \t]*-[ \t]+name:[ \t]*["']?(.+?)["']?[ \t]*$/gm)].map((found: RegExpMatchArray) => found[1].toLowerCase()));
}

/** Refuse every label entry that must not reach a story (D3). Reads the repository only when it has to. */
function labelRefusals(run: Run, labels: Record<string, string[]>, drafted: string[]): Refusal[] {
    const refusals: Refusal[] = [];
    const declared: Set<string> = declaredLabels(run.root);
    const unplanned: string = (resolveKeyFromLayers(run.layers, "unplanned-label") ?? "").toLowerCase();
    let existing: Set<string> | undefined;
    const inRepository = (label: string): boolean => {
        if (existing === undefined) {
            const read: RunResult = run.gh(["api", "--paginate", `repos/${slug(run.repo)}/labels?per_page=100`, "--jq", ".[].name"]);
            existing = new Set(read.status === 0 ? read.stdout.split("\n").map((name: string) => name.trim().toLowerCase()) : []);
        }
        return existing.has(label);
    };
    for (const [title, names] of Object.entries(labels)) {
        if (!drafted.includes(title)) refusals.push({ reason: `${INPUTS_FILE} gives labels for '${title}', which is no story of the draft` });
        for (const name of names) {
            const label: string = name.toLowerCase();
            if (label === unplanned) refusals.push({ body: title, reason: `'${name}' is the unplanned label` });
            else if (/[,"'\n]|---/.test(name)) refusals.push({ body: title, reason: `a work item cannot carry the label '${name}'` });
            else if (!declared.has(label) && !inRepository(label)) {
                refusals.push({ body: title, reason: `label '${name}' is neither declared in issue-labels.yaml nor in the repository` });
            }
        }
    }
    return refusals;
}

function workItem(story: PreparedStory, labels: string[], parent: string | null): string {
    const lines: string[] = [`ref: "${story.ref}"`, `title: "${story.title}"`];
    if (labels.length > 0) lines.push(`labels: [${labels.join(", ")}]`);
    if (parent !== null) {
        lines.push(`parent: "#${parent}"`);
        if (story.blockedBy.length > 0) lines.push(`blocked_by: [${story.blockedBy.map((blocker: PreparedStory) => blocker.ref).join(", ")}]`);
    }
    return `---\n${lines.join("\n")}\n---\n\n${story.body}\n`;
}

/** Call the story filer over exactly `stories`. The one folder keeps the one ledger across calls. */
function fileStories(run: Run, stories: PreparedStory[], labels: Record<string, string[]>, parent: string | null): number {
    const folder: string = path.join(run.runDir, "stories");
    fs.mkdirSync(folder, { recursive: true });
    for (const name of fs.readdirSync(folder)) if (name.startsWith("STORY-")) fs.rmSync(path.join(folder, name));
    for (const story of stories) fs.writeFileSync(path.join(folder, story.fileName), workItem(story, labels[story.title] ?? [], parent));
    return runCreateStory([folder, "--root", run.root, "--keep-manifest"], run.child, run.env.filer);
}

/** The command's own story ledger. */
const ownLedger = (run: Run): Ledger => loadLedger(ledgerPathFor(path.join(run.runDir, "stories")), run.child);

function saveOwnLedger(run: Run, ledger: Ledger): void {
    const folder: string = path.join(run.runDir, "stories");
    fs.mkdirSync(folder, { recursive: true });
    saveLedger(ledgerPathFor(folder), ledger, run.child);
}

/** The issue number of each story the ledger holds. */
function filedNumbers(stories: PreparedStory[], ledger: Ledger): Map<PreparedStory, string> {
    const numbers: Map<PreparedStory, string> = new Map();
    for (const story of stories) {
        const number: string | undefined = ledger[normalizeRef(story.ref)]?.number;
        if (number !== undefined) numbers.set(story, number);
    }
    return numbers;
}

const titled = (numbers: Map<PreparedStory, string>): Map<string, string> => new Map([...numbers].map(([story, number]: [PreparedStory, string]) => [story.title, number]));

/** The steps that wait for every story to exist. */
function surroundingSteps(run: Run, record: FilingRecord, epic: string | null, filed: Map<string, string>): string[] {
    const steps: string[] = [];
    // The comment is posted only once every story exists, and whether it was is not recorded.
    const mayBePosted: boolean = record.continued || record.stories.every((story: RecordedStory) => filed.has(story.title));
    if (record.decisions !== null) steps.push(mayBePosted ? "check whether to post the decisions comment on the epic" : "post the decisions comment on the epic");
    if (navigationMissing(run.root, record, epic)) steps.push("write the feature navigation");
    return steps;
}

const stubSteps = (record: FilingRecord): string[] =>
    record.stub === null || record.stubBarred === true ? [] : [`file the deferral stub for: ${record.stub.stories.join("; ")}`];

/** The draft's frontmatter or, when there is no draft, that of the content prepared from it. */
function draftFields(run: Run): Record<string, string> {
    const file: string | undefined = [run.draft, path.join(run.runDir, FILING_FILE)].find((one: string) => fs.existsSync(one));
    return file === undefined ? {} : parseDraft(fs.readFileSync(file, "utf8")).frontmatter;
}

/** The stub an earlier call filed: the one the draft names or, before the draft did, the one on the stub's own ledger. */
const recordedStub = (run: Run): string | null => numberOf(draftFields(run)["deferral_link"] ?? "") ?? filedStub(run);

/** Every step after the feature issue that remains, given the numbers of the filed stories by title. */
function outstanding(run: Run, record: FilingRecord, epic: string | null, filed: Map<string, string>, verb = "create"): string[] {
    const stories: string[] = record.stories.filter((story: RecordedStory) => !filed.has(story.title)).map((story: RecordedStory) => `${verb} the story issue: ${story.title}`);
    return issueSteps(record, epic, stories, surroundingSteps(run, record, epic, filed), recordedStub(run) === null ? stubSteps(record) : []);
}

/** Every step that remains, from the assets to the last read, given the numbers of the filed stories by title. */
const stepsLeft = (run: Run, record: FilingRecord, epic: string | null, filed: Map<string, string>, verb = "create"): string[] => [
    ...assetSteps(record, epic, filed),
    ...featureSteps(run, record),
    ...outstanding(run, record, epic, filed, verb),
];

/** Put what earlier calls filed on the result. Returns the stories' numbers by title. */
function reportFiled(run: Run, record: FilingRecord, ledger: Ledger = ownLedger(run)): Map<string, string> {
    const { result } = run;
    const stories: PreparedStory[] = storiesOf(record);
    const numbers: Map<PreparedStory, string> = filedNumbers(stories, ledger);
    if (record.epic !== null) result.epic = { issue: `#${record.epic}`, created: "earlier" };
    for (const story of stories) {
        const number: string | undefined = numbers.get(story);
        if (number === undefined) continue;
        result.stories.push({ title: story.title, issue: `#${number}`, created: "earlier" });
        const blockedBy: string[] = story.blockedBy.flatMap((blocker: PreparedStory) => (numbers.has(blocker) ? [`#${numbers.get(blocker)}`] : []));
        result.sequence.push({ issue: `#${number}`, blockedBy });
    }
    const stub: string | null = recordedStub(run);
    if (stub !== null) result.deferralStub = { issue: `#${stub}`, created: "earlier" };
    return titled(numbers);
}

const homeOf = (run: Run): HomeLookup => epicHome(run.gh, resolveKeyFromLayers(run.layers, "epic-repo") || null);

/** Why the content names no feature issue of the epic repository where it must, or null. */
function featureFault(run: Run, content: string): string | null {
    if (resolveFeatureSetting(run.root).state === "off") return null;
    const read = readFeatureReference(parseDraft(content).frontmatter["feature_issue"] ?? "", homeOf(run));
    return read.kind === "local" ? null : REFERENCE_FAULTS[read.kind];
}

const BARRED = "the epic was filed with no feature issue of the epic repository, so no unplanned epic is filed for what was left out";

/**
 * A run that filed its epic without a feature before the filers refused one finishes without its
 * deferral stub, and names what it leaves unrecorded (decision record #1435, D9).
 */
function barStub(run: Run, record: FilingRecord): void {
    if (record.stub === null || recordedStub(run) !== null || featureFault(run, record.filing) === null) return;
    record.stubBarred = true;
    run.result.noStub = { reason: BARRED, stories: record.stub.stories };
}

/** Why this run files no stub. */
function withoutStub(record: FilingRecord): { reason: string; stories: string[] } {
    if (record.continued && record.askedLeftOut.length > 0) return { reason: "the stage took this run over, so what the selection left out is not deferred", stories: record.askedLeftOut };
    if (record.continued) return { reason: "the stage started this run, so what it left out cannot be known", stories: [] };
    if (record.askedLeftOut.length === 0) return { reason: "no asked-for story was left out", stories: [] };
    return { reason: "the promoted stub's own deferral counted one story", stories: record.askedLeftOut };
}

/**
 * File the deferral stub when one is owed and does not exist, and name it on the draft. A stub the
 * draft already records is reused. Returns false when an owed stub could not be filed.
 */
function stubStep(run: Run, record: FilingRecord, epic: string): boolean {
    const content: string = fs.readFileSync(run.draft, "utf8");
    const recorded: string | null = numberOf(parseDraft(content).frontmatter["deferral_link"] ?? "");
    if (recorded !== null) {
        run.result.deferralStub = { issue: `#${recorded}`, created: "earlier" };
        return true;
    }
    const earlier: string | null = filedStub(run);
    if ((record.stub === null || record.stubBarred === true) && earlier === null) {
        run.result.noStub ??= withoutStub(record);
        return true;
    }
    const filed: StubFiling = record.stub === null ? { number: earlier, created: false } : fileStub(run, record.stub, record.filing, epic);
    if (filed.number === null) return false;
    run.result.deferralStub = { issue: `#${filed.number}`, created: filed.created ? "this-call" : "earlier" };
    const linked: string | null = withDeferralLink(content, filed.number).content;
    if (linked === null) run.result.warnings.push(`the draft's frontmatter cannot be read, so the draft does not name the deferral stub #${filed.number}`);
    else fs.writeFileSync(run.draft, linked);
    return true;
}

/** The recorded stories as they are filed, with each blocker as the story it names. */
function storiesOf(record: FilingRecord): PreparedStory[] {
    const byTitle: Map<string, PreparedStory> = new Map();
    return record.stories.map((recorded: RecordedStory) => {
        const story: PreparedStory = { ...recorded, body: filedStoryBody(record, recorded.body), blockedBy: recorded.blockedBy.map((title: string) => byTitle.get(title) as PreparedStory) };
        byTitle.set(story.title, story);
        return story;
    });
}

const numberOf = (link: string): string | null => /(\d+)$/.exec(link.trim())?.[1] ?? null;

/** The epic number the file's frontmatter records, or null. */
function linkIn(file: string): string | null {
    return fs.existsSync(file) ? numberOf(parseDraft(fs.readFileSync(file, "utf8")).frontmatter["link"] ?? "") : null;
}

/** Copy the epic's number to the approved draft, so a later run of anything sees it there. */
function linkDraft(run: Run, epic: string): void {
    if (linkIn(run.draft) !== null) return;
    const content: string = fs.readFileSync(run.draft, "utf8");
    const linked: string = withLink(content, epic).content ?? content;
    const home: string | null = resolveKeyFromLayers(run.layers, "epic-repo") || null;
    fs.writeFileSync(run.draft, withIssuesRepo(linked, home).content ?? linked);
}

/** Create the epic or promote the stub. Returns its number, or null when that failed. */
function fileEpic(run: Run, record: FilingRecord): string | null {
    const filing: string = path.join(run.runDir, FILING_FILE);
    fs.writeFileSync(filing, filedDraft(record));
    // Before the first write: from here on the recorded content is what gets filed.
    record.written = true;
    saveRecord(run.runDir, record);
    const promote: string[] = record.promote === null ? [] : ["--promote", record.promote];
    runCreateEpic([filing, "--root", run.root, ...promote], run.child, run.env.epic);
    const epic: string | null = linkIn(filing);
    // A filed feature issue is already a write, so the content stays fixed.
    if (epic === null && (record.feature === null || run.result.featureIssue === null)) {
        record.written = false;
        saveRecord(run.runDir, record);
    }
    return epic;
}

/** Name the feature issue on the content to file and on the approved draft. */
function nameFeature(run: Run, record: FilingRecord, reference: string): void {
    record.filing = withFeatureIssue(record.filing, reference).content ?? record.filing;
    const content: string = fs.readFileSync(run.draft, "utf8");
    if ((parseDraft(content).frontmatter["feature_issue"] ?? "") === "") {
        fs.writeFileSync(run.draft, withFeatureIssue(content, reference).content ?? content);
    }
}

/** File, mark and close this run's own feature issue. False when the epic must not be filed yet. */
function featureStep(run: Run, record: FilingRecord): boolean {
    const { result } = run;
    if (record.feature === null) {
        const named: string = parseDraft(record.filing).frontmatter["feature_issue"] ?? "";
        if (named !== "") {
            result.featureIssue = { issue: named, created: "earlier" };
            nameFeature(run, record, named);
        }
        return true;
    }
    // Before the first write: from here on the recorded content is what gets filed.
    record.written = true;
    saveRecord(run.runDir, record);
    const filed = fileFeature(run, record.feature, record.epic === null);
    if (filed.number === null) {
        record.written = record.epic !== null;
        saveRecord(run.runDir, record);
        return false;
    }
    result.featureIssue = { issue: `#${filed.number}`, created: filed.created ? "this-call" : "earlier" };
    if (!filed.marked) return false;
    if (!filed.closed) result.remaining.push(`close the feature issue #${filed.number}`);
    nameFeature(run, record, `#${filed.number}`);
    saveRecord(run.runDir, record);
    return true;
}

/** File what the record holds and does not exist yet. Returns the step that failed, or null. */
function fileIssues(run: Run, record: FilingRecord): string | null {
    const { result } = run;
    const known: string | null = record.epic;
    const before: Map<string, string> = titled(filedNumbers(storiesOf(record), ownLedger(run)));
    const assets: AssetStep = publishAssets(run, record, known, before, result.warnings);
    result.assets = reportAssets(record, known, before, assets.elsewhere);
    if (assets.problem !== null) {
        result.warnings.push(assets.problem);
        result.remaining.push(...stepsLeft(run, record, known, reportFiled(run, record)));
        return "assets";
    }
    const stories: PreparedStory[] = storiesOf(record);
    if (!featureStep(run, record)) {
        result.remaining.push(...stepsLeft(run, record, known, reportFiled(run, record)));
        return "feature issue";
    }
    const epic: string | null = known ?? fileEpic(run, record);
    if (epic === null) {
        result.remaining.push(...outstanding(run, record, null, new Map()));
        return "epic";
    }
    result.epic = { issue: `#${epic}`, created: known === null ? "this-call" : "earlier" };
    record.epic = epic;
    record.written = true;
    saveRecord(run.runDir, record);
    linkDraft(run, epic);

    const earlier: Map<PreparedStory, string> = filedNumbers(stories, ownLedger(run));
    let numbers: Map<PreparedStory, string> = earlier;
    let complete = true;
    for (const group of storyGroups(stories)) {
        if (group.every((story: PreparedStory) => numbers.has(story))) continue;
        // Without a parent or blockers these calls only create; their report is judged by the ledger.
        fileStories(run, group, record.labels, null);
        numbers = filedNumbers(stories, ownLedger(run));
        complete = group.every((story: PreparedStory) => numbers.has(story));
        if (!complete) break;
    }
    const wired: number = complete ? fileStories(run, stories, record.labels, epic) : 0;
    record.linked = complete && wired === 0;
    saveRecord(run.runDir, record);

    for (const story of stories) {
        const number: string | undefined = numbers.get(story);
        if (number === undefined) continue;
        result.stories.push({ title: story.title, issue: `#${number}`, created: earlier.has(story) ? "earlier" : "this-call" });
        result.sequence.push({
            issue: `#${number}`,
            blockedBy: story.blockedBy.map((blocker: PreparedStory) => `#${numbers.get(blocker)}`),
        });
    }
    const byTitle: Map<string, string> = titled(numbers);
    result.assets = reportAssets(record, epic, byTitle, assets.elsewhere);
    if (!complete) {
        result.remaining.push(...outstanding(run, record, epic, byTitle));
        return "stories";
    }

    const frontmatter: Record<string, string> = parseDraft(record.filing).frontmatter;
    if (record.decisions !== null) postDecisions(run, record.decisions, epic, result.remaining);
    writeNavigation(run, record, epic, result.remaining);
    const unwired: string[] = wired === 0 ? [] : ["record the blockers and resolve the references between the stories"];
    if (!stubStep(run, record, epic)) {
        result.remaining.push(...stubSteps(record), ...unwired, "read the filing back from GitHub");
        return "deferral stub";
    }
    const stub: string | null = result.deferralStub === null ? null : numberOf(result.deferralStub.issue);
    if (!confirmOnGitHub(run, frontmatter, epic, [...byTitle.values()], stub, result)) {
        record.linked = false;
        saveRecord(run.runDir, record);
    }
    const feature: string = frontmatter["feature_issue"] ?? "";
    if (feature !== "") {
        for (const number of stub === null ? [epic] : [epic, stub]) confirmFeatureLink(run, feature, number, result.remaining);
    }
    if (wired !== 0) {
        result.remaining.push(...unwired);
        return "story links";
    }
    return null;
}

interface Preparation {
    promote: string | null;
    epic: string | null;
    knownRefs?: string[];
    earlier?: FilingRecord | null;
    selection?: AppliedSelection;
    continued?: boolean;
    /** What an earlier call published. */
    published?: Record<string, RecordedAsset>;
}

/** The recorded complexity must fit a story set the selection changed (G20). */
function complexityToDerive(content: string, titles: string[]): string[] {
    return checkApplied(content, titles)
        .filter((finding: RazorFinding) => finding.rule === "rollup")
        .map((finding: RazorFinding) => `'complexity' in the draft's frontmatter, to derive again: ${finding.where}: ${finding.message}`);
}

/** Whether what was read so far lets the call go on. With the stop, a missing value is only listed. */
const mayGoOn = (result: EpicFileResult, stop: boolean): boolean => result.refusals.length === 0 && (stop || result.toSupply.length === 0);

/**
 * Prepare and check what the draft says now, with every reason it cannot be filed on the result. The
 * record of a draft that cannot be filed only serves to say what remains; null when there is none.
 */
function prepareRecord(run: Run, from: Preparation): FilingRecord | null {
    const { promote, epic, selection } = from;
    const earlier: FilingRecord | null = from.earlier ?? null;
    const continued: boolean = from.continued ?? false;
    const { result } = run;
    const content: string = fs.readFileSync(run.draft, "utf8");
    const { frontmatter } = parseDraft(content);
    if ((frontmatter["epic"] ?? "") === "") {
        result.toSupply.push("the 'epic' title in the draft's frontmatter");
        return null;
    }
    const prepared: PreparedDraft = prepareDraft(content, from.knownRefs);
    const filedSet: string[] = prepared.stories.map((story: PreparedStory) => story.title);
    // An applied selection has removed what it left out from the draft, so that is read from the record.
    const beyond = (recorded: string[], now: string[]): string[] => [...new Set([...recorded.filter((title: string) => !filedSet.includes(title)), ...now])];
    const leftOut: string[] = beyond(selection?.leftOut ?? [], prepared.leftOut);
    const askedLeftOut: string[] = beyond(selection?.askedLeftOut ?? [], prepared.askedLeftOut);
    result.filedSet = filedSet;
    result.leftOut = leftOut;
    const inputs: Inputs | string = readInputs(run.runDir);
    if (typeof inputs === "string") {
        result.refusals.push({ reason: inputs });
        return null;
    }
    const drafted: string[] = filedSet.concat(leftOut);
    const refusals: Refusal[] = [...prepared.refusals, ...labelRefusals(run, inputs.labels, drafted)];
    const assets: string[] | string = declaredAssets(run.root, run.runDir);
    if (typeof assets === "string") refusals.push({ reason: assets });
    else {
        const check: AssetCheck = checkAssets(run.root, assets, prepared.filing, prepared.stories, prepared.refs);
        refusals.push(...check.refusals);
        result.toSupply.push(...check.missing);
        result.warnings.push(...check.warnings);
    }
    const readme: string | null = navigationReadme(run.root, frontmatter);
    if (lacksFeaturePath(run.root, frontmatter)) result.toSupply.push("the 'feature_path' in the draft's frontmatter, for the feature's navigation");
    if (readme !== null && !insideCheckout(run.root, readme)) refusals.push({ reason: "the draft's feature_path leads out of the checkout" });
    else if (readme !== null && !fs.existsSync(readme) && inputs.statement === "") {
        result.toSupply.push("'statement', the feature's one line, in the inputs file");
    }
    // An epic still to be filed names its feature before anything is written (decision record #1435,
    // D8). The approved content holds the reference as `#N`, which a repeat compares with the issue.
    const setting: FeatureSetting = resolveFeatureSetting(run.root);
    const featured: boolean = epic === null && setting.state !== "off";
    if (featured) {
        const field = (name: string): string => (frontmatter[name] ?? "").trim();
        if (setting.state !== "on") refusals.push({ reason: setting.message });
        else if (field("feature_issue") !== "") {
            const fault: string | null = featureFault(run, content);
            if (fault !== null) refusals.push({ body: "epic", reason: `the draft ${fault}: the epic's feature is missing` });
        } else if (field("feature") === "" && field("feature_path") === "") {
            result.toSupply.push("the feature, which is missing: the 'feature' name and the 'feature_path', or the 'feature_issue', in the draft's frontmatter");
        }
        prepared.filing = shortenFeatureReferences(prepared.filing, homeOf(run));
    }
    // Once the epic exists no feature issue is filed, since it would be filed out of order (G4).
    const elsewhere: boolean = featured && (frontmatter["feature_issue"] ?? "").trim() !== "" && featureFault(run, content) !== null;
    const planned: Record<string, string> = featured ? parseDraft(shortenFeatureReferences(content, homeOf(run))).frontmatter : frontmatter;
    const feature: FeaturePlan | null = epic === null && !elsewhere ? planFeature(run, planned, inputs.statement) : null;
    if (feature?.refusal) refusals.push({ reason: feature.refusal });
    result.toSupply.push(...(feature?.missing ?? []));
    // What a run the stage started left out cannot be known, so it owes no stub.
    const deferred: string[] = continued || (frontmatter["deferral_link"] ?? "") !== "" ? [] : askedLeftOut;
    let floor = false;
    if (deferred.length > 0 && promote !== null) {
        const counted: boolean | null = deferralFloor(run, promote);
        if (counted === null) refusals.push({ reason: `#${promote} could not be read, to tell whether its deferral counted one story` });
        floor = counted === true;
    }
    const owed: boolean = deferred.length > 0 && !floor;
    // The stub's title is made from the epic's.
    if ((epic === null || owed) && frontmatter["epic"].includes("---")) {
        refusals.push({ body: "epic", reason: "the epic title holds '---', which a work item cannot carry" });
    }
    if (owed) {
        const check = checkStubInput(inputs.stub);
        result.toSupply.push(...check.missing);
        refusals.push(...check.refusals.map((reason: string) => ({ body: "deferral stub", reason })));
    }
    if (selection?.changed && filedSet.length > 0) result.toSupply.push(...complexityToDerive(content, filedSet));
    // Only the epic and the stories are given asset references, so no other body may name one (G23).
    const others: [string, string][] = [
        ...(owed ? [["deferral stub", [inputs.stub.line, ...deferred].join("\n")] as [string, string]] : []),
        ...(feature?.owed ? [["feature issue", `${feature.owed.name}\n${feature.owed.statement}`] as [string, string]] : []),
    ];
    for (const [body, text] of others) {
        for (const asset of typeof assets === "string" ? [] : assets.filter((one: string) => names(text, one))) {
            refusals.push({ body, reason: `it names the asset ${asset}, which is published only for the epic and the stories; take the path out` });
        }
    }
    result.refusals.push(...refusals);

    const reused: string | null = feature?.reused ?? null;
    return {
        ...(selection === undefined ? {} : { selection }),
        written: false,
        linked: false,
        continued: false,
        epic,
        promote,
        filing: reused === null ? prepared.filing : (withFeatureIssue(prepared.filing, reused).content ?? prepared.filing),
        stories: prepared.stories.map((story: PreparedStory) => ({ ...story, blockedBy: story.blockedBy.map((blocker: PreparedStory) => blocker.title) })),
        labels: inputs.labels,
        decisions: inputs.decisions,
        feature: feature?.owed ?? null,
        featureSeen: seeFeature(run.root, frontmatter, earlier?.featureSeen ?? null),
        statement: inputs.statement,
        assets: typeof assets === "string" ? [] : assets,
        published: typeof assets === "string" ? {} : stillPublished(run.root, assets, prepared.filing, from.published ?? {}),
        leftOut,
        askedLeftOut,
        stub: owed ? { ...inputs.stub, title: `${frontmatter["epic"]} — deferred scope`, stories: deferred } : null,
        floor,
    };
}

/** The pages `razor-offer` listed beside the draft, or null when it offered none. */
function offeredPages(draft: string): ReadingList | null {
    try {
        return JSON.parse(fs.readFileSync(readingListPath(draft), "utf8")) as ReadingList;
    } catch {
        return null;
    }
}

/** A record that holds only a selection, saved before the draft is edited. */
function selectionRecord(run: Run, applied: AppliedSelection, promote: string | null, draft: string, published: Record<string, RecordedAsset>): FilingRecord {
    return {
        selection: applied,
        written: false,
        linked: false,
        continued: false,
        epic: null,
        promote,
        filing: "",
        stories: [],
        labels: {},
        decisions: null,
        feature: null,
        featureSeen: seeFeature(run.root, parseDraft(draft).frontmatter, null),
        statement: "",
        assets: [],
        published,
        leftOut: applied.leftOut,
        askedLeftOut: applied.askedLeftOut,
        stub: null,
        floor: false,
    };
}

/** Replaced atomically, so a stop never leaves half a draft. */
function replaceDraft(run: Run, content: string): void {
    fs.writeFileSync(`${run.draft}.tmp`, content);
    fs.renameSync(`${run.draft}.tmp`, run.draft);
}

const titles = (items: ChecklistItem[]): string[] => items.map((item: ChecklistItem) => item.text);

/**
 * The lead chose another set by editing the draft, so its ticked set is applied to it, leaving it
 * with the filed stories only. A story the lead deleted is left out like one they unticked. The
 * reading list stays as the draft now has it.
 */
function applyByHand(run: Run, content: string, earlier: AppliedSelection, promote: string | null, published: Record<string, RecordedAsset>): AppliedSelection | null {
    const plan: SelectionPlan = planSelection(content, null, []);
    if ("refusals" in plan) {
        run.result.refusals.push(...plan.refusals);
        return null;
    }
    const { removed, lookalikes }: RemovedStories = removedStories(earlier.after, content);
    // A story an earlier edit took out may be back.
    const held: string[] = titles(storyItems(content));
    const stillOut = (recorded: string[]): string[] => recorded.filter((title: string) => !held.includes(title));
    const askedFor: ChecklistItem[] = removed.filter((item: ChecklistItem) => item.provenance === "asked");
    if (askedFor.length > 0 && lookalikes.length > 0) {
        const quoted = (names: string[]): string => names.map((name: string) => `'${name}'`).join(", ");
        run.result.warnings.push(
            `${quoted(titles(askedFor))} left the draft and counts as left out, while ${quoted(lookalikes)} is new in it. If a story was only given another title, ` +
                "put its old title back, run with --stop-before-filing, and then change the title alone",
        );
    }
    const applied: AppliedSelection = {
        ...earlier,
        after: plan.applied.after,
        lines: plan.applied.lines,
        changed: earlier.changed || plan.applied.changed || removed.length > 0,
        leftOut: [...new Set([...stillOut(earlier.leftOut), ...plan.applied.leftOut, ...titles(removed)])],
        askedLeftOut: [...new Set([...stillOut(earlier.askedLeftOut), ...plan.applied.askedLeftOut, ...titles(askedFor)])],
    };
    saveRecord(run.runDir, selectionRecord(run, applied, promote, content, published));
    if (plan.draft !== content) replaceDraft(run, plan.draft);
    return applied;
}

const LINE_EDITED = "a checklist line was edited after the selection was applied, so the numbers may name other lines; run again without --select";

/**
 * Apply the selection to a draft nothing was filed from, unless it already was. Returns the selection
 * in force, or null, with the reason on the result, when this one cannot be taken.
 */
function selectionStep(run: Run, loaded: FilingRecord | null, given: number[], promote: string | null): AppliedSelection | null {
    const { result } = run;
    const content: string = fs.readFileSync(run.draft, "utf8");
    const earlier: AppliedSelection | undefined = loaded?.selection;
    const published: Record<string, RecordedAsset> = loaded?.published ?? {};
    const repeated: boolean = earlier !== undefined && (given.length === 0 || sameSelection(given, earlier.numbers));
    const refuse = (reason: string): null => {
        result.refusals.push({ reason, numbers: given });
        return null;
    };

    if (earlier !== undefined && content !== earlier.before) {
        if (!repeated) {
            return refuse(`the selection '${earlier.numbers.join(", ")}' was already applied; edit the draft, or put back the copy in the filing record, to choose another`);
        }
        if (given.length > 0 && checklistLines(content) !== earlier.lines) {
            return refuse(LINE_EDITED);
        }
        result.selection = { numbers: earlier.numbers, applied: "earlier" };
        if (checklistLines(content) !== earlier.lines) return applyByHand(run, content, earlier, promote, published);
        // Kept as it reads now, so a later edit is compared with this text.
        const current: AppliedSelection = { ...earlier, after: content };
        if (content !== earlier.after) saveRecord(run.runDir, { ...(loaded as FilingRecord), selection: current });
        return current;
    }

    const numbers: number[] = earlier !== undefined && given.length === 0 ? earlier.numbers : given;
    const plan: SelectionPlan = planSelection(content, offeredPages(run.draft), numbers);
    if ("refusals" in plan) {
        result.refusals.push(...plan.refusals);
        return null;
    }
    // Recorded first, so a stop before the draft is edited applies the same selection.
    saveRecord(run.runDir, selectionRecord(run, plan.applied, promote, content, published));
    if (plan.draft !== content) replaceDraft(run, plan.draft);
    const noop: boolean = plan.draft === content && repeated;
    result.selection = { numbers, applied: noop ? "earlier" : "this-call" };
    return plan.applied;
}

/** Say what is filed and which steps remain, for a call that files nothing more. */
function reportState(run: Run, record: FilingRecord): void {
    const filed: Map<string, string> = reportFiled(run, record);
    const named: string = parseDraft(record.filing).frontmatter["feature_issue"] ?? "";
    if (record.feature === null && named !== "") run.result.featureIssue = { issue: named, created: "earlier" };
    run.result.remaining.push(...stepsLeft(run, record, record.epic, filed));
}

/** The epic an earlier call filed, wherever its number was saved. */
const knownEpic = (run: Run, record: FilingRecord | null): string | null => record?.epic ?? linkIn(run.draft) ?? linkIn(path.join(run.runDir, FILING_FILE));

/** Say what the run folder records of a run whose promoted stub cannot be read. */
function reportUnreadPromotion(run: Run, record: FilingRecord, stub: string): void {
    run.result.remaining.push(`read #${stub}, to tell whether it was promoted`);
    reportRecorded(run, record);
}

/** Say what the record holds and what is filed of it. */
function reportRecorded(run: Run, record: FilingRecord): void {
    run.result.filedSet = record.stories.map((story: RecordedStory) => story.title);
    run.result.leftOut = record.leftOut;
    reportState(run, record);
}

interface Recorded {
    /** The filing record in force, or why it cannot be used. */
    loaded: FilingRecord | null | string;
    /** The selection of a record that is set aside. */
    aside: AppliedSelection | undefined;
    /** What a record that is set aside says was published, which stays in the store. */
    published?: Record<string, RecordedAsset>;
}

/**
 * What the run folder records. The command records that it writes before it files the epic, so an
 * epic beside a record that says nothing was written is the stage's: the record is set aside but for
 * its selection and what it published, and the run is continued as one the stage started.
 */
function readRecord(run: Run): Recorded {
    const loaded: FilingRecord | null | string = loadRecord(run.runDir);
    if (loaded === null || typeof loaded === "string" || loaded.written || knownEpic(run, null) === null) return { loaded, aside: undefined };
    return { loaded: null, aside: loaded.selection, published: loaded.published };
}

/** Say what is filed of a run and what remains, the stage's stories in `match` included. */
function reportMatched(run: Run, record: FilingRecord, match: StageMatch): void {
    const { result } = run;
    const filed: Map<string, string> = reportFiled(run, record, match.seed);
    // An issue on the stage's ledger that no story of the record matches is filed all the same.
    const ledger: Ledger | null = stageLedger(run.runDir);
    for (const { title, number } of ledger === null ? [] : stageIssues(run, ledger, record.epic, [])) {
        if (![...filed.values()].includes(number)) result.stories.push({ title, issue: `#${number}`, created: "earlier" });
    }
    result.remaining.push(...stepsLeft(run, record, record.epic, filed, match.held.length > 0 ? "link or create" : "create"));
}

/**
 * The stories the stage filed after this command had begun to write, beside the command's own. Null
 * when no story is missing, or there is no epic yet they could be under.
 */
function matchMissing(run: Run, record: FilingRecord): StageMatch | null {
    const own: Ledger = ownLedger(run);
    if (record.epic === null || filedNumbers(storiesOf(record), own).size === record.stories.length) return null;
    // The recorded references are fixed, so the stage's, which may name other stories, are kept apart.
    const ledger: Ledger | null = stageLedger(run.runDir);
    const apart: Ledger | null = ledger === null ? null : Object.fromEntries(Object.entries(ledger).map(([ref, entry]) => [`stage-${ref}`, entry]));
    const { seed, held } = matchStageRun(run, apart, record.epic, record.stories, own);
    return { seed: Object.fromEntries(Object.entries(seed).filter(([ref]) => !ref.startsWith("stage-"))), held };
}

/**
 * The same for a run without prepared content, which the stage may have left half filed. Its steps
 * cannot be told one by one before what `until` names is mended.
 */
function reportStageRun(run: Run, until: string): void {
    const { result } = run;
    const epic: string | null = knownEpic(run, null);
    // The command's own ledger holds the stories too, once it took over the run.
    const own: Ledger | null = stageLedger(path.join(run.runDir, "stories"));
    const stage: Ledger | null = stageLedger(run.runDir);
    // Both may use one reference for different stories, so the command's are kept apart.
    const taken: Ledger = Object.fromEntries(Object.entries(own ?? {}).map(([ref, entry]) => [`own-${ref}`, entry]));
    const ledger: Ledger | null = own === null && stage === null ? null : { ...stage, ...taken };
    if (epic === null && ledger === null) return;
    const content: string = fs.existsSync(run.draft) ? fs.readFileSync(run.draft, "utf8") : "";
    if (epic !== null) result.epic = { issue: `#${epic}`, created: "earlier" };
    const filed = stageIssues(run, ledger, epic, storyTitles(content));
    const order: string[] = prepareDraft(content).stories.map((story: PreparedStory) => story.title);
    // One the draft no longer titles so, or cannot be read for, is named after the others.
    const named = [...order.flatMap((title: string) => filed.filter((issue) => issue.title === title)), ...filed.filter((issue) => !order.includes(issue.title))];
    for (const { title, number } of named) result.stories.push({ title, issue: `#${number}`, created: "earlier" });
    result.remaining.push(`finish the filing${epic === null ? "" : ` of #${epic}`}, whose steps can be told once ${until}`);
}

/** Refuse a filing record that cannot be read, naming what the ledgers and the draft still hold. */
function reportUnreadRecord(run: Run, reason: string): void {
    run.result.refusals.push({ reason });
    reportStageRun(run, "the filing record can be read");
}

/**
 * Whatever ended the call, name the feature issue and the stub an earlier call filed, and a step to
 * finish what a refusal left without any.
 */
function nameEarlier(run: Run, refused: boolean): void {
    const { result } = run;
    const fields: Record<string, string> = draftFields(run);
    const feature: number | null = ledgerNumber(run.runDir, (fields["feature_path"] ?? "").trim());
    const named: string = knownEpic(run, null) === null ? "" : (fields["feature_issue"] ?? "");
    if (feature !== null) result.featureIssue ??= { issue: `#${feature}`, created: "earlier" };
    else if (named !== "") result.featureIssue ??= { issue: named, created: "earlier" };
    const stub: string | null = recordedStub(run);
    if (stub !== null) result.deferralStub ??= { issue: `#${stub}`, created: "earlier" };
    if (refused && result.remaining.length === 0 && result.featureIssue !== null) {
        result.remaining.push("finish the filing, whose steps can be told once what is refused or missing is mended");
    }
}

/** Say what an earlier call filed and what remains, from the run folder alone. Writes nothing. */
function reportFromFolder(run: Run, until: string): void {
    const { loaded, aside }: Recorded = readRecord(run);
    if (typeof loaded === "string") {
        reportUnreadRecord(run, loaded);
        return;
    }
    if (loaded === null || loaded.filing === "") {
        reportStageRun(run, until);
        if (aside !== undefined) {
            run.result.selection = { numbers: aside.numbers, applied: "earlier" };
            run.result.leftOut = aside.leftOut.filter((title: string) => !run.result.stories.some((story) => story.title === title));
        }
        return;
    }
    if (loaded.selection !== undefined) run.result.selection = { numbers: loaded.selection.numbers, applied: "earlier" };
    const epic: string | null = knownEpic(run, loaded);
    const record: FilingRecord = { ...loaded, epic };
    // Without the stage's ledger the match would have to ask GitHub.
    const match: StageMatch | null = stageLedger(run.runDir) === null ? null : matchMissing(run, record);
    if (epic === null && loaded.promote !== null) reportUnreadPromotion(run, loaded, loaded.promote);
    else if (match === null) reportRecorded(run, record);
    else {
        run.result.filedSet = record.stories.map((story: RecordedStory) => story.title);
        run.result.leftOut = record.leftOut;
        reportMatched(run, record, match);
    }
}

/**
 * The record to file from: the one an earlier run fixed, or one prepared now. Returns null, with the
 * reasons on the result, when nothing may be written.
 */
function recordFor(run: Run, promote: string | null, selected: number[] | string, stop: boolean): FilingRecord | null {
    const { result } = run;
    const given: number[] = typeof selected === "string" ? [] : selected;
    if (typeof selected === "string") result.refusals.push({ reason: selected });
    const { loaded, aside, published }: Recorded = readRecord(run);
    if (typeof loaded === "string") {
        reportUnreadRecord(run, loaded);
        return null;
    }
    let epic: string | null = knownEpic(run, loaded);

    // A promotion may have happened although the run stopped before it saved the number.
    if (epic === null && loaded !== null && loaded.promote !== null && loaded.filing !== "") {
        const holds: boolean | null = holdsPreparedBody(run, loaded.promote, filedDraft(loaded));
        if (holds === null) {
            result.ended = "failed";
            result.failedStep = "epic";
            reportUnreadPromotion(run, loaded, loaded.promote);
            return null;
        }
        if (holds) epic = loaded.promote;
    }

    // Content that names no feature and has no epic yet is read from the draft again, and refused (D9).
    const reread: boolean = epic === null && loaded !== null && loaded.filing !== "" && loaded.feature === null && featureFault(run, loaded.filing) !== null;
    const fixed: boolean = loaded !== null && !reread && (loaded.written || (epic !== null && loaded.filing !== ""));
    if (fixed || epic !== null) {
        const applied: AppliedSelection | undefined = loaded?.selection ?? aside;
        // The draft of a run the stage took over is read again, so its lines must be the selected ones.
        const edited: boolean = aside !== undefined && checklistLines(fs.readFileSync(run.draft, "utf8")) !== aside.lines;
        if (given.length > 0 && !(applied !== undefined && sameSelection(given, applied.numbers))) {
            const reason: string =
                applied === undefined
                    ? "the lines of this draft are already filed, so no selection can change them"
                    : `the selection '${applied.numbers.join(", ")}' was applied and filing has begun, so no other can be`;
            result.refusals.push({ reason, numbers: given });
        } else if (given.length > 0 && edited) {
            result.refusals.push({ reason: LINE_EDITED, numbers: given });
        }
        if (applied !== undefined && !edited) result.selection = { numbers: applied.numbers, applied: "earlier" };
    }
    if (loaded !== null && fixed) {
        result.filedSet = loaded.stories.map((story: RecordedStory) => story.title);
        result.leftOut = loaded.leftOut;
        const record: FilingRecord = { ...loaded, epic };
        if (epic !== null) barStub(run, record);
        const goesOn: boolean = mayGoOn(result, stop);
        const match: StageMatch | null = matchMissing(run, record);
        if (match !== null && match.held.length > 0) {
            if (goesOn) {
                result.ended = "failed";
                result.failedStep = "stories";
            }
            // Not saved, so a repeat matches again.
            reportMatched(run, record, match);
            return null;
        }
        if (match !== null) saveOwnLedger(run, match.seed);
        if (goesOn) return record;
        reportState(run, record);
        return null;
    }
    const stubToPromote: string | null = promote ?? loaded?.promote ?? null;
    if (epic === null) {
        if (!mayGoOn(result, stop)) return null;
        const selection: AppliedSelection | null = selectionStep(run, loaded, given, stubToPromote);
        if (selection === null) return null;
        // Read again: a feature's answer to "is it new" was recorded with the selection.
        const earlier = loadRecord(run.runDir) as FilingRecord;
        const fresh: FilingRecord | null = prepareRecord(run, { promote: stubToPromote, epic, earlier, selection, published: earlier.published });
        return mayGoOn(result, stop) ? fresh : null;
    }

    // An epic is recorded and there is no filing record in force: the stage left this run half filed.
    const ledger: Ledger | null = stageLedger(run.runDir);
    const record: FilingRecord | null = prepareRecord(run, { promote: null, epic, knownRefs: Object.keys(ledger ?? {}), continued: true, published, ...(aside === undefined ? {} : { selection: { ...aside, changed: false } }) });
    const goesOn: boolean = mayGoOn(result, stop);
    // A draft with a fault as a whole yields no story, so no step can be told from it.
    if (record === null || record.stories.length === 0) {
        reportStageRun(run, "the faults of the draft and the inputs file are mended");
        return null;
    }
    const match: StageMatch = matchStageRun(run, ledger, epic, record.stories);
    if (!goesOn || match.held.length > 0) {
        // Nothing is recorded, so a repeat matches again after the lead linked or renamed an issue.
        if (goesOn) {
            result.ended = "failed";
            result.failedStep = "stories";
        }
        reportMatched(run, record, match);
        return null;
    }
    saveOwnLedger(run, match.seed);
    // Without a recorded selection, what was left out before the stage filed cannot be known.
    return { ...record, continued: true, askedLeftOut: aside === undefined ? [] : record.askedLeftOut };
}

/** End the call before the next GitHub write, saying what is filed and what remains (D6). */
function stopHere(run: Run, record: FilingRecord): void {
    run.result.ended = "stopped";
    // A run the stage started is matched again by the next call, so it is not recorded.
    if (!record.written && !record.continued) saveRecord(run.runDir, record);
    reportState(run, record);
}

/** The run of the folder that `given` lies in, which asks nothing of GitHub yet, or why there is none. */
function openRun(given: string, io: ToolkitIo, env: EpicFileEnvironment, result: EpicFileResult): Run | string {
    const draft: string = path.resolve(io.cwd, given);
    const found: boolean = fs.existsSync(draft);
    if (!found && !fs.existsSync(path.dirname(draft))) return `no draft at ${given}`;
    const runDir: string = found ? path.dirname(fs.realpathSync(draft)) : fs.realpathSync(path.dirname(draft));
    const root: string = path.resolve(runDir, "..", "..", "..", "..");
    if (path.join(root, PLANNING_NAMESPACE, path.basename(runDir)) !== runDir) {
        return found ? `the draft must be directly inside a planning run folder (${PLANNING_NAMESPACE}/<run>/)` : `no draft at ${given}`;
    }
    const said: string[] = [];
    const child = (line: string): void => {
        said.push(line);
        io.stderr(line);
    };
    const filers: ToolkitIo = { cwd: root, stdout: child, stderr: child };
    return { root, runDir, draft, layers: layersAt(root), gh: noAnswer, repo: { owner: "", name: "" }, env, child: filers, result, said, offline: true };
}

/** Everything from the draft's path to the last issue, filling `result` as it goes. */
function epicFile(args: Args & { draft: string }, io: ToolkitIo, env: EpicFileEnvironment, result: EpicFileResult): Run | null {
    const folder: Run | string = openRun(args.draft, io, env, result);
    if (typeof folder === "string") {
        result.refusals.push({ reason: folder });
        return null;
    }
    const refuse = (until: string, reason?: string): null => {
        if (reason !== undefined) result.refusals.push({ reason });
        reportFromFolder(folder, until);
        nameEarlier(folder, true);
        return null;
    };
    if (!fs.existsSync(folder.draft)) return refuse("the draft is back", `no draft at ${args.draft}`);
    if (args.error !== null) return refuse("the options are right");

    const gh: GhRunner = env.filer.runnerFor(folder.root);
    const repo = oneRepository(folder.layers, gh);
    if (typeof repo === "string") return refuse("the repository can be resolved", repo);
    const run: Run = { ...folder, gh, repo, offline: false };
    const ended: Run | null = fileRun(run, args);
    nameEarlier(run, ended === null);
    return ended;
}

/** File what the run still owes, or stop before it. Null when it was refused. */
function fileRun(run: Run, args: Args): Run | null {
    const { result, said } = run;
    const selected: number[] | string = parseSelection(args.select);
    const record: FilingRecord | null = recordFor(run, args.promote, selected, args.stop);
    if (record === null) return null;
    if (record.continued) {
        const deferred: string = recordedStub(run) === null ? record.askedLeftOut.map((title: string) => `'${title}'`).join(", ") : "";
        result.warnings.push(
            deferred === ""
                ? "this run was started by the stage, so the stories it left out cannot be known"
                : `the stage took this run over, so no deferral stub is filed for the asked-for stories the selection left out: ${deferred}. File them yourself if they are still wanted`,
        );
    }

    if (args.stop) {
        stopHere(run, record);
        return run;
    }
    const failed: string | null = fileIssues(run, record);
    result.warnings.push(...said.filter((line: string) => /warning|⚠️|Error|Failed|Seeded/i.test(line)).map((line: string) => line.trim()));
    if (failed !== null) {
        result.ended = "failed";
        result.failedStep = failed;
        return run;
    }
    result.ended = "filed";
    result.completion = result.remaining.length === 0 ? "complete" : "incomplete";
    return run;
}

export function runEpicFile(argv: string[], io: ToolkitIo, env: EpicFileEnvironment = defaultEpicFileEnvironment): number {
    const result: EpicFileResult = emptyResult();
    const report = (): void => io.stdout(JSON.stringify(result, null, 2));
    const args: Args = parseArgs(argv);
    if (args.error !== null || args.draft === null) io.stderr(EPIC_FILE_USAGE);
    if (args.error !== null) result.refusals.push({ reason: args.error });
    else if (args.draft === null) result.toSupply.push("--draft");
    if (args.draft === null) {
        report();
        return 2;
    }
    let run: Run | null = null;
    try {
        run = epicFile({ ...args, draft: args.draft }, io, env, result);
    } catch (error) {
        // A wrong option is answered with the result, whatever the run folder holds.
        if (args.error === null) throw error;
        result.warnings.push(`the run folder could not be read whole, so what is filed may be named only in part: ${String(error)}`);
    }
    // The result is written out before the folder that holds the run's state goes (G13).
    report();
    if (args.error !== null) return 2;
    if (result.ended === "stopped") return 0;
    if (result.completion !== "complete" || run === null) return 1;
    removePlanningDir(run.root, path.basename(run.runDir));
    return 0;
}
