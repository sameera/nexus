/**
 * `nexus epic-file` — file an approved epic draft as an epic issue and one issue per story (epic
 * #1309, story #1311; decision record #1395).
 *
 * The command composes the epic filer and the story filer and rebuilds neither. Everything that can
 * be checked by reading is checked before the first GitHub write. One structured result goes to
 * standard output; the filers' progress goes to the error stream.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { resolveEpicConfig, type EpicConfig } from "@nexus/delivery-config/epic-filer/configure";
import { parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { defaultEpicEnvironment, type EpicEnvironment } from "@nexus/delivery-config/epic-filer/environment";
import { withIssuesRepo, withLink } from "@nexus/delivery-config/epic-filer/link";
import { runCreateEpic } from "@nexus/delivery-config/epic-filer/run";
import { resolveOwnerRepo, type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { resolveFeatureMode } from "@nexus/delivery-config/issue-kind";
import { layersAt, resolveKeyFromLayers, type RootLayers } from "@nexus/delivery-config/resolve";
import { resolveFilerConfig } from "@nexus/delivery-config/story-filer/configure";
import { defaultEnvironment, type FilerEnvironment } from "@nexus/delivery-config/story-filer/environment";
import { normalizeRef } from "@nexus/delivery-config/story-filer/frontmatter";
import { ledgerPathFor, loadLedger, type Ledger } from "@nexus/delivery-config/story-filer/ledger";
import { parseFilerArgs } from "@nexus/delivery-config/story-filer/args";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { type ToolkitIo } from "@nexus/delivery-config/io";
import { PLANNING_NAMESPACE, removePlanningDir } from "@nexus/epic-resolve/planning-dir";
import { prepareDraft, storyGroups, type PreparedDraft, type PreparedStory, type Refusal } from "./epic-file-draft.js";

export const EPIC_FILE_USAGE: string = [
    "  nexus epic-file --draft <epic.md> [--promote <issue>] [--select <numbers>] [--stop-before-filing]",
    "      File the approved draft in its planning run folder: the epic, then one issue per story of the",
    "      ticked set in the order of the draft's ordering block. --promote fills in the named stub's own",
    "      issue as the epic. Story labels come from epic-file.inputs.json in the run folder. Prints one",
    "      JSON result, and removes the run folder when the filing is complete. A non-empty --select and",
    "      --stop-before-filing are not supported yet and file nothing.",
].join("\n");

/** The caller's file, which the command reads and never writes. */
export const INPUTS_FILE = "epic-file.inputs.json";
/** The command's own record of the run. */
export const RECORD_FILE = "epic-filing.json";

export interface FiledIssue {
    issue: string;
    created: "this-call" | "earlier";
}

export interface EpicFileResult {
    completion: "complete" | "incomplete";
    ended: "filed" | "refused" | "failed";
    failedStep: string | null;
    epic: FiledIssue | null;
    stories: (FiledIssue & { title: string })[];
    sequence: { issue: string; blockedBy: string[] }[];
    leftOut: string[];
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
        epic: null,
        stories: [],
        sequence: [],
        leftOut: [],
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
    /** What the filers have written, so a warning of theirs reaches the result. */
    said: string[];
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

function readLabels(runDir: string): Record<string, string[]> | string {
    const file: string = path.join(runDir, INPUTS_FILE);
    if (!fs.existsSync(file)) return {};
    try {
        const labels: unknown = (JSON.parse(fs.readFileSync(file, "utf8")) as { labels?: unknown }).labels ?? {};
        const lists: unknown[] = Object.values(labels as Record<string, unknown>);
        if (!lists.every((list: unknown) => Array.isArray(list) && list.every((name: unknown) => typeof name === "string"))) {
            return `${INPUTS_FILE}: 'labels' must map each story title to a list of label names`;
        }
        return labels as Record<string, string[]>;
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

/**
 * When the repository classifies by issue type, warn about a type that is not declared or that GitHub
 * says does not exist. A read without an answer leaves the marker as a step that remains (G36).
 */
function checkTypes(run: Run, frontmatter: Record<string, string>): void {
    const epic: EpicConfig = resolveEpicConfig(run.layers, frontmatter);
    if (epic.classification !== "types") return;
    const storyType: string | null = resolveFilerConfig(run.layers, storyArgs()).classificationType;
    const wanted: [string, string | null, string][] = [
        ["the epic", epic.issueType, (frontmatter["type"] ?? "") !== "" ? "the draft's type" : "github.epic-type"],
        ["the stories", storyType, "github.story-type"],
    ];
    const read: RunResult = run.gh([
        "api", "graphql",
        "-f", "query=query($owner:String!,$repo:String!){repository(owner:$owner,name:$repo){issueTypes(first:50){nodes{name}}}}",
        "-f", `owner=${run.repo.owner}`,
        "-f", `repo=${run.repo.name}`,
    ]);
    let types: string[] | null = null;
    try {
        const repo = (JSON.parse(read.stdout) as { data?: { repository?: { issueTypes?: { nodes?: { name: string }[] } | null } } }).data?.repository;
        if (read.status === 0 && repo) types = (repo.issueTypes?.nodes ?? []).map((node: { name: string }) => node.name.toLowerCase());
    } catch {
        types = null;
    }
    for (const [what, type, setting] of wanted) {
        if (type === null) run.result.warnings.push(`${setting} declares no issue type, so ${what} carry no type`);
        else if (types === null) run.result.remaining.push(`confirm the issue type '${type}' on ${what}: GitHub did not answer`);
        else if (!types.includes(type.toLowerCase())) run.result.warnings.push(`${setting} names issue type '${type}', which the repository does not have, so ${what} carry no type`);
    }
}

/** The story filer's defaults, for reading its configuration as it will. */
function storyArgs(): Parameters<typeof resolveFilerConfig>[1] {
    const parsed = parseFilerArgs(["stories"]);
    if (parsed.kind !== "ok") throw new Error("the story filer refused its own default arguments");
    return parsed.args;
}

/** What surrounds the issues and this command does not do yet, so the filing is not complete without it. */
function surroundingSteps(run: Run, prepared: PreparedDraft, frontmatter: Record<string, string>): string[] {
    const steps: string[] = [];
    if (fs.existsSync(path.join(run.runDir, "assets.json"))) steps.push("attach the assets declared in assets.json");
    const inputs: string = path.join(run.runDir, INPUTS_FILE);
    if (fs.existsSync(inputs) && (JSON.parse(fs.readFileSync(inputs, "utf8")) as { decisions?: string }).decisions) {
        steps.push("post the decisions comment on the epic");
    }
    if (resolveFeatureMode(run.root) === "docs" && frontmatter["feature_path"]) steps.push(`write the feature navigation under ${frontmatter["feature_path"]}`);
    if (prepared.askedLeftOut.length > 0) steps.push(`file the deferral stub for: ${prepared.askedLeftOut.join("; ")}`);
    return steps;
}

/** File the prepared draft. Returns the step that failed, or null when every issue exists. */
function fileIssues(run: Run, args: Args, content: string, prepared: PreparedDraft, labels: Record<string, string[]>): string | null {
    const { result } = run;
    const filing: string = path.join(run.runDir, "epic.filing.md");
    fs.writeFileSync(filing, prepared.filing);
    fs.writeFileSync(
        path.join(run.runDir, RECORD_FILE),
        JSON.stringify({ filed: prepared.stories.map((story: PreparedStory) => story.title), leftOut: prepared.leftOut, promote: args.promote }, null, 2),
    );

    const promote: string[] = args.promote === null ? [] : ["--promote", args.promote];
    const code: number = runCreateEpic([filing, "--root", run.root, ...promote], run.child, run.env.epic);
    const link: string = parseDraft(fs.readFileSync(filing, "utf8")).frontmatter["link"] ?? "";
    const epic: string = link.replace(/^#/, "");
    if (code !== 0 || epic === "") return "epic";
    result.epic = { issue: `#${epic}`, created: "this-call" };
    // At once, so a later run of anything sees the epic on the approved draft.
    const linked: string = withLink(content, epic).content ?? content;
    const home: string | null = resolveKeyFromLayers(run.layers, "epic-repo") || null;
    fs.writeFileSync(run.draft, withIssuesRepo(linked, home).content ?? linked);

    let numbers: Map<PreparedStory, string> = new Map();
    let complete = true;
    for (const group of storyGroups(prepared.stories)) {
        // Without a parent or blockers these calls only create; their report is judged by the ledger.
        fileStories(run, group, labels, null);
        numbers = filedNumbers(run, prepared.stories);
        complete = group.every((story: PreparedStory) => numbers.has(story));
        if (!complete) break;
    }

    let wired = 0;
    const before: number = run.said.length;
    if (complete) wired = fileStories(run, prepared.stories, labels, epic);

    for (const story of prepared.stories) {
        const number: string | undefined = numbers.get(story);
        if (number === undefined) {
            result.remaining.push(`create the story issue: ${story.title}`);
            continue;
        }
        result.stories.push({ title: story.title, issue: `#${number}`, created: "this-call" });
        result.sequence.push({
            issue: `#${number}`,
            blockedBy: story.blockedBy.map((blocker: PreparedStory) => `#${numbers.get(blocker)}`),
        });
    }
    if (!complete) {
        result.remaining.push(`link the stories under #${epic} and record their blockers`);
        return "stories";
    }

    // The filer only warns when a parent link fails, and still reports success.
    let processing = "";
    for (const line of run.said.slice(before)) {
        const resumed: RegExpExecArray | null = /already created as #(\d+)/.exec(line);
        if (resumed !== null) processing = resumed[1];
        if (line.includes("Failed to create sub-issue relationship")) result.remaining.push(`link #${processing} under #${epic}`);
    }
    if (wired !== 0) {
        result.remaining.push("record the blockers and resolve the references between the stories");
        return "story links";
    }
    return null;
}

/** Everything from the draft's path to the last issue, filling `result` as it goes. */
function epicFile(args: Args & { draft: string }, io: ToolkitIo, env: EpicFileEnvironment, result: EpicFileResult): Run | null {
    const refuse = (...refusals: Refusal[]): null => {
        result.refusals.push(...refusals);
        return null;
    };
    const draft: string = path.resolve(io.cwd, args.draft);
    if (!fs.existsSync(draft)) return refuse({ reason: `no draft at ${args.draft}` });
    const runDir: string = path.dirname(fs.realpathSync(draft));
    const root: string = path.resolve(runDir, "..", "..", "..", "..");
    if (path.join(root, PLANNING_NAMESPACE, path.basename(runDir)) !== runDir) {
        return refuse({ reason: `the draft must be directly inside a planning run folder (${PLANNING_NAMESPACE}/<run>/)` });
    }

    const layers: RootLayers = layersAt(root);
    const gh: GhRunner = env.filer.runnerFor(root);
    const repo = oneRepository(layers, gh);
    if (typeof repo === "string") return refuse({ reason: repo });

    if (args.select !== "") return refuse({ reason: "--select is not supported yet; run without it to file the ticked set" });
    if (args.stop) return refuse({ reason: "--stop-before-filing is not supported yet" });

    const content: string = fs.readFileSync(draft, "utf8");
    const { frontmatter } = parseDraft(content);
    if ((frontmatter["link"] ?? "") !== "") {
        return refuse({ reason: `the draft already records epic ${frontmatter["link"]}; finishing an earlier run is not supported yet` });
    }
    if ((frontmatter["epic"] ?? "") === "") {
        result.toSupply.push("the 'epic' title in the draft's frontmatter");
        return null;
    }
    if (resolveFeatureMode(root) !== "docs" && (frontmatter["feature"] ?? "") !== "" && (frontmatter["feature_issue"] ?? "") === "") {
        return refuse({ reason: "the draft names a feature but no feature_issue, and filing a feature issue is not supported yet" });
    }

    const prepared: PreparedDraft = prepareDraft(content);
    result.leftOut = prepared.leftOut;
    const labels = readLabels(runDir);
    if (typeof labels === "string") return refuse({ reason: labels });

    const said: string[] = [];
    const child = (line: string): void => {
        said.push(line);
        io.stderr(line);
    };
    const run: Run = { root, runDir, draft, layers, gh, repo, env, child: { cwd: root, stdout: child, stderr: child }, said, result };

    const refusals: Refusal[] = [...prepared.refusals, ...labelRefusals(run, labels, prepared.stories.map((s: PreparedStory) => s.title).concat(prepared.leftOut))];
    if (refusals.length > 0) return refuse(...refusals);

    const failed: string | null = fileIssues(run, args, content, prepared, labels);
    result.warnings.push(...said.filter((line: string) => /warning|⚠️|Error|Failed|Seeded/i.test(line)).map((line: string) => line.trim()));
    if (failed !== null) {
        result.ended = "failed";
        result.failedStep = failed;
        if (result.epic === null) result.remaining.push("create the epic issue and its stories");
        return run;
    }
    result.ended = "filed";
    checkTypes(run, frontmatter);
    result.remaining.push(...surroundingSteps(run, prepared, frontmatter));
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
