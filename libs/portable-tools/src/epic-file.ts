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
import { defaultEpicEnvironment, type EpicEnvironment } from "@nexus/delivery-config/epic-filer/environment";
import { withDeferralLink, withFeatureIssue, withIssuesRepo, withLink } from "@nexus/delivery-config/epic-filer/link";
import { runCreateEpic } from "@nexus/delivery-config/epic-filer/run";
import { resolveOwnerRepo, type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { layersAt, resolveKeyFromLayers, type RootLayers } from "@nexus/delivery-config/resolve";
import { defaultEnvironment, type FilerEnvironment } from "@nexus/delivery-config/story-filer/environment";
import { normalizeRef } from "@nexus/delivery-config/story-filer/frontmatter";
import { ledgerPathFor, loadLedger, saveLedger, type Ledger } from "@nexus/delivery-config/story-filer/ledger";
import { artifactsAvailable } from "@nexus/delivery-config/issue-artifacts";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { type ToolkitIo } from "@nexus/delivery-config/io";
import { PLANNING_NAMESPACE, removePlanningDir } from "@nexus/epic-resolve/planning-dir";
import { prepareDraft, storyGroups, type PreparedDraft, type PreparedStory, type Refusal } from "./epic-file-draft.js";
import { confirmOnGitHub } from "./epic-file-github.js";
import { loadRecord, saveRecord, type FilingRecord, type RecordedStory } from "./epic-file-record.js";
import { holdsPreparedBody, matchStageRun, stageLedger, type StageMatch } from "./epic-file-resume.js";
import { checkStubInput, deferralFloor, fileStub, type StubFiling, type StubInput } from "./epic-file-stub.js";
import {
    type AssetResult,
    attachRecordedAssets,
    confirmFeatureLink,
    declaredAssets,
    fileFeature,
    type FeaturePlan,
    insideCheckout,
    navigationReadme,
    planFeature,
    postDecisions,
    writeNavigation,
} from "./epic-file-surround.js";

export const EPIC_FILE_USAGE: string = [
    "  nexus epic-file --draft <epic.md> [--promote <issue>] [--select <numbers>] [--stop-before-filing]",
    "      File the approved draft in its planning run folder: the epic, then one issue per story of the",
    "      ticked set in the order of the draft's ordering block. --promote fills in the named stub's own",
    "      issue as the epic. epic-file.inputs.json in the run folder holds the story labels, the new",
    "      feature's one-line statement, the text of the decisions comment and the deferral stub's line",
    "      and estimate. Asked-for stories left out are filed last as one unplanned stub, unless the",
    "      promoted stub's own deferral counted one story. It files a feature issue",
    "      when one is owed, attaches the assets assets.json declares, posts the decisions comment and,",
    "      where features are recorded in the docs tree, writes the feature's navigation. Prints one",
    "      JSON result, and removes the run folder when the filing is complete. A non-empty --select and",
    "      --stop-before-filing are not supported yet and file nothing.",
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
    ended: "filed" | "refused" | "failed";
    failedStep: string | null;
    featureIssue: FiledIssue | null;
    assets: AssetResult[];
    epic: FiledIssue | null;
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
}

function parseArgs(argv: string[]): Args | string {
    const args: Args = { draft: null, promote: null, select: "", stop: false };
    for (let i = 0; i < argv.length; i++) {
        const flag: string = argv[i];
        if (flag === "--stop-before-filing") {
            args.stop = true;
            continue;
        }
        if (flag !== "--draft" && flag !== "--promote" && flag !== "--select") return `unrecognized argument '${flag}'`;
        const value: string | undefined = argv[++i];
        if (value === undefined) return `${flag} expects a value`;
        if (flag === "--draft") args.draft = value;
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
}

const slug = (repo: { owner: string; name: string }): string => `${repo.owner}/${repo.name}`;

/** The repository `declared` names, or the current one; null when neither can be told. */
function repository(gh: GhRunner, declared: string | null): { owner: string; name: string } | null {
    if (declared !== null && !declared.includes("/")) return null;
    return resolveOwnerRepo(gh, declared);
}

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

/** The issue number of each story the ledger holds. */
function filedNumbers(run: Run, stories: PreparedStory[]): Map<PreparedStory, string> {
    const ledger: Ledger = loadLedger(ledgerPathFor(path.join(run.runDir, "stories")), run.child);
    const numbers: Map<PreparedStory, string> = new Map();
    for (const story of stories) {
        const number: string | undefined = ledger[normalizeRef(story.ref)]?.number;
        if (number !== undefined) numbers.set(story, number);
    }
    return numbers;
}

/** The steps that wait for every story to exist. */
function surroundingSteps(run: Run, record: FilingRecord): string[] {
    const steps: string[] = [];
    if (record.assets.length > 0) steps.push("attach the declared assets");
    if (record.decisions !== null) steps.push("post the decisions comment on the epic");
    if (navigationReadme(run.root, parseDraft(record.filing).frontmatter) !== null) steps.push("write the feature navigation");
    return steps;
}

const stubSteps = (record: FilingRecord): string[] =>
    record.stub === null ? [] : [`file the deferral stub for: ${record.stub.stories.join("; ")}`];

/** Why this run files no stub. */
function withoutStub(record: FilingRecord): { reason: string; stories: string[] } {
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
    if (record.stub === null) {
        run.result.noStub = withoutStub(record);
        return true;
    }
    const filed: StubFiling = fileStub(run, record.stub, record.filing, epic);
    if (filed.number === null) return false;
    run.result.deferralStub = { issue: `#${filed.number}`, created: filed.created ? "this-call" : "earlier" };
    fs.writeFileSync(run.draft, withDeferralLink(content, filed.number).content ?? content);
    return true;
}

/** The recorded stories with each blocker as the story it names. */
function storiesOf(record: FilingRecord): PreparedStory[] {
    const byTitle: Map<string, PreparedStory> = new Map();
    return record.stories.map((recorded: RecordedStory) => {
        const story: PreparedStory = { ...recorded, blockedBy: recorded.blockedBy.map((title: string) => byTitle.get(title) as PreparedStory) };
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
    fs.writeFileSync(filing, record.filing);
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
        result.remaining.push(`create the feature issue: ${record.feature.name}`);
        return false;
    }
    result.featureIssue = { issue: `#${filed.number}`, created: filed.created ? "this-call" : "earlier" };
    if (!filed.marked) {
        result.remaining.push(`mark #${filed.number} as a feature issue`);
        return false;
    }
    if (!filed.closed) result.remaining.push(`close the feature issue #${filed.number}`);
    nameFeature(run, record, `#${filed.number}`);
    saveRecord(run.runDir, record);
    return true;
}

/** File what the record holds and does not exist yet. Returns the step that failed, or null. */
function fileIssues(run: Run, record: FilingRecord): string | null {
    const { result } = run;
    const stories: PreparedStory[] = storiesOf(record);
    const known: string | null = record.epic;
    if (!featureStep(run, record)) {
        if (known === null) result.remaining.push("create the epic issue and its stories", ...surroundingSteps(run, record), ...stubSteps(record));
        return "feature issue";
    }
    const epic: string | null = known ?? fileEpic(run, record);
    if (epic === null) {
        result.remaining.push("create the epic issue and its stories", ...surroundingSteps(run, record), ...stubSteps(record));
        return "epic";
    }
    result.epic = { issue: `#${epic}`, created: known === null ? "this-call" : "earlier" };
    record.epic = epic;
    record.written = true;
    saveRecord(run.runDir, record);
    linkDraft(run, epic);

    const earlier: Map<PreparedStory, string> = filedNumbers(run, stories);
    let numbers: Map<PreparedStory, string> = earlier;
    let complete = true;
    for (const group of storyGroups(stories)) {
        if (group.every((story: PreparedStory) => numbers.has(story))) continue;
        // Without a parent or blockers these calls only create; their report is judged by the ledger.
        fileStories(run, group, record.labels, null);
        numbers = filedNumbers(run, stories);
        complete = group.every((story: PreparedStory) => numbers.has(story));
        if (!complete) break;
    }
    const wired: number = complete ? fileStories(run, stories, record.labels, epic) : 0;

    for (const story of stories) {
        const number: string | undefined = numbers.get(story);
        if (number === undefined) {
            result.remaining.push(`create the story issue: ${story.title}`);
            continue;
        }
        result.stories.push({ title: story.title, issue: `#${number}`, created: earlier.has(story) ? "earlier" : "this-call" });
        result.sequence.push({
            issue: `#${number}`,
            blockedBy: story.blockedBy.map((blocker: PreparedStory) => `#${numbers.get(blocker)}`),
        });
    }
    if (!complete) {
        result.remaining.push(`link the stories under #${epic} and record their blockers`, ...surroundingSteps(run, record), ...stubSteps(record));
        return "stories";
    }

    const frontmatter: Record<string, string> = parseDraft(record.filing).frontmatter;
    const byTitle: Map<string, string> = new Map(stories.map((story: PreparedStory) => [story.title, numbers.get(story) as string]));
    attachRecordedAssets(run, record, epic, byTitle, result.assets, result.remaining);
    if (record.decisions !== null) postDecisions(run, record.decisions, epic, result.remaining);
    writeNavigation(run, record, epic, result.remaining);
    const unwired: string[] = wired === 0 ? [] : ["record the blockers and resolve the references between the stories"];
    if (!stubStep(run, record, epic)) {
        result.remaining.push(...stubSteps(record), ...unwired, "read the filing back from GitHub");
        return "deferral stub";
    }
    const stub: string | null = result.deferralStub === null ? null : numberOf(result.deferralStub.issue);
    confirmOnGitHub(run, frontmatter, epic, [...byTitle.values()], stub, result);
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

/** Prepare and check what the draft says now. Returns null, with the reasons on the result, when it cannot be filed. */
function prepareRecord(
    run: Run,
    promote: string | null,
    epic: string | null,
    knownRefs: string[],
    earlier: FilingRecord | null = null,
    continued = false,
): FilingRecord | null {
    const { result } = run;
    const content: string = fs.readFileSync(run.draft, "utf8");
    const { frontmatter } = parseDraft(content);
    if ((frontmatter["epic"] ?? "") === "") {
        result.toSupply.push("the 'epic' title in the draft's frontmatter");
        return null;
    }
    const prepared: PreparedDraft = prepareDraft(content, knownRefs);
    result.leftOut = prepared.leftOut;
    const inputs: Inputs | string = readInputs(run.runDir);
    if (typeof inputs === "string") {
        result.refusals.push({ reason: inputs });
        return null;
    }
    const drafted: string[] = prepared.stories.map((story: PreparedStory) => story.title).concat(prepared.leftOut);
    const refusals: Refusal[] = [...prepared.refusals, ...labelRefusals(run, inputs.labels, drafted)];
    const assets: string[] | string = declaredAssets(run.root, run.runDir);
    if (typeof assets === "string") refusals.push({ reason: assets });
    else if (assets.length > 0) {
        const available = artifactsAvailable(run.gh);
        if (!available.ok) refusals.push({ reason: available.message });
    }
    const readme: string | null = navigationReadme(run.root, frontmatter);
    const featureIsNew: boolean = earlier?.featureIsNew ?? (readme !== null && !fs.existsSync(readme));
    if (readme !== null && !insideCheckout(run.root, readme)) refusals.push({ reason: "the draft's feature_path leads out of the checkout" });
    else if (readme !== null && !fs.existsSync(readme) && inputs.statement === "") {
        result.toSupply.push("'statement', the feature's one line, in the inputs file");
    }
    // Once the epic exists no feature issue is filed, since it would be filed out of order (G4).
    const feature: FeaturePlan | null = epic === null ? planFeature(run, frontmatter, inputs.statement) : null;
    if (feature?.refusal) refusals.push({ reason: feature.refusal });
    result.toSupply.push(...(feature?.missing ?? []));
    // What a run the stage started left out cannot be known, so it owes no stub.
    const deferred: string[] = continued || (frontmatter["deferral_link"] ?? "") !== "" ? [] : prepared.askedLeftOut;
    let floor = false;
    if (deferred.length > 0 && promote !== null) {
        const counted: boolean | null = deferralFloor(run, promote);
        if (counted === null) refusals.push({ reason: `#${promote} could not be read, to tell whether its deferral counted one story` });
        floor = counted === true;
    }
    const owed: boolean = deferred.length > 0 && !floor;
    if (owed) {
        const check = checkStubInput(inputs.stub);
        result.toSupply.push(...check.missing);
        refusals.push(...check.refusals.map((reason: string) => ({ body: "deferral stub", reason })));
    }
    if (refusals.length > 0 || result.toSupply.length > 0) {
        result.refusals.push(...refusals);
        return null;
    }

    const reused: string | null = feature?.reused ?? null;
    return {
        written: false,
        continued: false,
        epic,
        promote,
        filing: reused === null ? prepared.filing : (withFeatureIssue(prepared.filing, reused).content ?? prepared.filing),
        stories: prepared.stories.map((story: PreparedStory) => ({ ...story, blockedBy: story.blockedBy.map((blocker: PreparedStory) => blocker.title) })),
        labels: inputs.labels,
        decisions: inputs.decisions,
        feature: feature?.owed ?? null,
        featureIsNew,
        statement: inputs.statement,
        assets: assets as string[],
        attached: {},
        leftOut: prepared.leftOut,
        askedLeftOut: prepared.askedLeftOut,
        stub: owed ? { ...inputs.stub, title: `${frontmatter["epic"]} — deferred scope`, stories: deferred } : null,
        floor,
    };
}

/**
 * The record to file from: the one an earlier run fixed, or one prepared now. Returns null, with the
 * reasons on the result, when nothing may be written.
 */
function recordFor(run: Run, promote: string | null): FilingRecord | null {
    const { result } = run;
    const loaded: FilingRecord | null | string = loadRecord(run.runDir);
    if (typeof loaded === "string") {
        result.refusals.push({ reason: loaded });
        return null;
    }
    const filing: string = path.join(run.runDir, FILING_FILE);
    let epic: string | null = loaded?.epic ?? linkIn(run.draft) ?? linkIn(filing);

    // A promotion may have happened although the run stopped before it saved the number.
    if (epic === null && loaded !== null && loaded.promote !== null) {
        const holds: boolean | null = holdsPreparedBody(run, loaded.promote, loaded.filing);
        if (holds === null) {
            result.ended = "failed";
            result.failedStep = "epic";
            result.remaining.push(`read #${loaded.promote}, to tell whether it was promoted`);
            return null;
        }
        if (holds) epic = loaded.promote;
    }

    if (loaded !== null && (loaded.written || epic !== null)) {
        result.leftOut = loaded.leftOut;
        return { ...loaded, epic };
    }
    if (loaded !== null || epic === null) return prepareRecord(run, promote ?? loaded?.promote ?? null, epic, [], loaded);

    // The draft records an epic and there is no filing record: the stage left this run half filed.
    const ledger: Ledger | null = stageLedger(run.runDir);
    const record: FilingRecord | null = prepareRecord(run, null, epic, Object.keys(ledger ?? {}), null, true);
    if (record === null) return null;
    const match: StageMatch = matchStageRun(run, ledger, epic, record.stories);
    if (match.held.length > 0) {
        // Nothing is recorded, so a repeat matches again after the lead linked or renamed an issue.
        result.ended = "failed";
        result.failedStep = "stories";
        result.epic = { issue: `#${epic}`, created: "earlier" };
        for (const story of record.stories) {
            const number: string | undefined = match.seed[story.ref.slice("STORY-".length)]?.number;
            if (number !== undefined) result.stories.push({ title: story.title, issue: `#${number}`, created: "earlier" });
        }
        result.remaining.push(...match.held.map((title: string) => `link or create the story issue: ${title}`));
        return null;
    }
    const folder: string = path.join(run.runDir, "stories");
    fs.mkdirSync(folder, { recursive: true });
    saveLedger(ledgerPathFor(folder), match.seed, run.child);
    return { ...record, continued: true, askedLeftOut: [] };
}

/** Everything from the draft's path to the last issue, filling `result` as it goes. */
function epicFile(args: Args & { draft: string }, io: ToolkitIo, env: EpicFileEnvironment, result: EpicFileResult): Run | null {
    const refuse = (reason: string): null => {
        result.refusals.push({ reason });
        return null;
    };
    const draft: string = path.resolve(io.cwd, args.draft);
    if (!fs.existsSync(draft)) return refuse(`no draft at ${args.draft}`);
    const runDir: string = path.dirname(fs.realpathSync(draft));
    const root: string = path.resolve(runDir, "..", "..", "..", "..");
    if (path.join(root, PLANNING_NAMESPACE, path.basename(runDir)) !== runDir) {
        return refuse(`the draft must be directly inside a planning run folder (${PLANNING_NAMESPACE}/<run>/)`);
    }

    const layers: RootLayers = layersAt(root);
    const gh: GhRunner = env.filer.runnerFor(root);
    const repo = oneRepository(layers, gh);
    if (typeof repo === "string") return refuse(repo);

    if (args.select !== "") return refuse("--select is not supported yet; run without it to file the ticked set");
    if (args.stop) return refuse("--stop-before-filing is not supported yet");

    const said: string[] = [];
    const child = (line: string): void => {
        said.push(line);
        io.stderr(line);
    };
    const run: Run = { root, runDir, draft, layers, gh, repo, env, child: { cwd: root, stdout: child, stderr: child }, result };

    const record: FilingRecord | null = recordFor(run, args.promote);
    if (record === null) return null;
    if (record.continued) result.warnings.push("this run was started by the stage, so the stories it left out cannot be known");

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
    const args: Args | string = parseArgs(argv);
    if (typeof args === "string" || args.draft === null) {
        if (typeof args === "string") result.refusals.push({ reason: args });
        else result.toSupply.push("--draft");
        io.stderr(EPIC_FILE_USAGE);
        report();
        return 2;
    }
    const run: Run | null = epicFile({ ...args, draft: args.draft }, io, env, result);
    // The result is written out before the folder that holds the run's state goes (G13).
    report();
    if (result.completion !== "complete" || run === null) return 1;
    removePlanningDir(run.root, path.basename(run.runDir));
    return 0;
}
