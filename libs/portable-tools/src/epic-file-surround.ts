/**
 * The filing work that surrounds the issues `nexus epic-file` files (decision record #1395, D9 and
 * D10): the feature issue, the decisions comment and, where features are recorded in the
 * docs tree, the feature's README and the features index. Each step has its own test for done, so a
 * repeat does only what is missing.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { type IssueAt, linkToFeature, missingFromFeature, parseIssueAt } from "@nexus/delivery-config/feature-link";
import { ensureLabel, setIssueType, type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { isDeclaredFeature } from "@nexus/delivery-config/issue-kind";
import { Platform } from "@nexus/delivery-config/story-filer/platform";
import { throwingRunner } from "@nexus/delivery-config/epic-filer/platform";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { type ToolkitIo } from "@nexus/delivery-config/io";
import { type Runner } from "@nexus/workspace/run";
import { type EpicFileEnvironment } from "./epic-file.js";
import { readIssue, readTypes, type IssueRead, type Target } from "./epic-file-github.js";
import { type FilingRecord, type NewFeature, type SeenFeature } from "./epic-file-record.js";
import { isOneLineOfProse } from "./epic-file-stub.js";
import { GhReader } from "./feature-issue-cli.js";
import {
    type FeatureLookup,
    type FeatureSetting,
    describeLookup,
    featureClassification,
    lookupFeature,
    readLedgerNumber,
    renderFeatureWorkItem,
    resolveFeatureSetting,
} from "./feature-issue.js";

/** The marker the decisions comment on an epic carries. */
export const DECISIONS_MARKER = "<!-- nexus:discovery-gists -->";

export interface SurroundTarget extends Target {
    runDir: string;
    env: EpicFileEnvironment;
    child: ToolkitIo;
}

const slugOf = (target: Target): string => `${target.repo.owner}/${target.repo.name}`;

const featureDir = (runDir: string): string => path.join(runDir, "feature");

export function ledgerNumber(runDir: string, featurePath: string): number | null {
    return readLedgerNumber(path.join(featureDir(runDir), ".nxs-created.json"), featurePath);
}

export function reader(target: Target): GhReader {
    const runner: Runner = (_command: string, args: string[]) => target.gh(args);
    return new GhReader(runner, target.root, slugOf(target));
}

export interface FeaturePlan {
    /** The feature issue this run files, or null. */
    owed: NewFeature | null;
    /** The reused feature issue's reference, as the draft will name it. */
    reused: string | null;
    refusal: string | null;
    missing: string[];
}

/**
 * Decide, by reading only, which feature issue the epic names. The run's own ledger is not judged
 * here, since its marker is settled after the lookup would refuse it (G35).
 */
export function planFeature(target: SurroundTarget, frontmatter: Record<string, string>, statement: string): FeaturePlan {
    const plan: FeaturePlan = { owed: null, reused: null, refusal: null, missing: [] };
    const setting: FeatureSetting = resolveFeatureSetting(target.root);
    const name: string = (frontmatter["feature"] ?? "").trim();
    const featurePath: string = (frontmatter["feature_path"] ?? "").trim();
    const declared: string = (frontmatter["feature_issue"] ?? "").trim();
    if (setting.state === "off" || `${name}${featurePath}${declared}` === "") return plan;
    if (setting.state !== "on") return { ...plan, refusal: setting.message };

    if (featurePath !== "" && ledgerNumber(target.runDir, featurePath) !== null) return { ...plan, owed: { name, path: featurePath, statement } };
    const named: number | null = /^#?[1-9]\d*$/.test(declared) ? Number(declared.replace("#", "")) : null;
    // A feature issue in another repository is the epic filer's to check.
    if (declared !== "" && named === null) return { ...plan, reused: declared };
    if (declared === "" && (name === "" || featurePath === "")) {
        return { ...plan, missing: ["the 'feature' name and the 'feature_path' in the draft's frontmatter"] };
    }

    const gh: GhReader = reader(target);
    const lookup: FeatureLookup = lookupFeature({
        setting,
        featurePath,
        ledgerNumber: null,
        namedNumber: named,
        readIssue: (number: number) => gh.read(number),
        listIssues: () => gh.list(setting),
        hasIssueType: (type: string) => gh.hasIssueType(type),
    });
    if (gh.failure !== null) return { ...plan, refusal: `the feature lookup got no answer: ${gh.failure}` };
    if (lookup.outcome === "reuse") return { ...plan, reused: `#${lookup.issue}` };
    if (lookup.outcome !== "file-new") return { ...plan, refusal: describeLookup(lookup, featurePath) };
    if (name.includes("---")) return { ...plan, refusal: `the feature name '${name}' holds '---', which a work item cannot carry` };
    // Owed although the line is missing, so a stop can still name the step.
    if (statement === "") return { ...plan, owed: { name, path: featurePath, statement }, missing: ["'statement', the feature's one line, in the inputs file"] };
    if (!isOneLineOfProse(statement)) {
        return { ...plan, refusal: "'statement' must be one line of prose, with no list mark, drafting mark or story reference" };
    }
    return { ...plan, owed: { name, path: featurePath, statement } };
}

/** Whether the feature issue reads as one, after setting its marker when it is missing. */
function ensureFeatureMarker(target: Target, number: string): boolean {
    const setting: FeatureSetting = resolveFeatureSetting(target.root);
    if (setting.state !== "on") return false;
    const marked = (): boolean => {
        const issue: IssueRead | null = readIssue(target, number);
        return issue !== null && isDeclaredFeature(setting.markers, { labels: issue.labels, issueType: issue.type });
    };
    if (marked()) return true;
    if (featureClassification(setting) === "types") {
        const type: string | undefined = readTypes(target)?.get(setting.type.toLowerCase());
        const platform: Platform = new Platform(throwingRunner(target.gh), slugOf(target));
        const node: string | null = platform.issueNodeId(number).value;
        if (type === undefined || node === null || node === "") return false;
        setIssueType(node, type, target.gh);
    } else {
        ensureLabel(setting.label, target.gh, slugOf(target), "5319E7");
        target.gh(["issue", "edit", number, "--add-label", setting.label, "-R", slugOf(target)]);
    }
    return marked();
}

export interface FeatureFiling {
    /** The number, or null when no feature issue could be filed. */
    number: string | null;
    created: boolean;
    marked: boolean;
    closed: boolean;
}

/** File the run's own feature issue when it does not exist, set its marker, and close it. */
export function fileFeature(target: SurroundTarget, feature: NewFeature, mayCreate: boolean): FeatureFiling {
    let number: number | null = ledgerNumber(target.runDir, feature.path);
    let created = false;
    const setting: FeatureSetting = resolveFeatureSetting(target.root);
    if (number === null && mayCreate && setting.state === "on") {
        const folder: string = featureDir(target.runDir);
        fs.mkdirSync(folder, { recursive: true });
        const item = renderFeatureWorkItem(feature.name, feature.statement, feature.path);
        fs.writeFileSync(path.join(folder, item.fileName), item.content);
        const marker: [string, string][] = [
            ["--classification", featureClassification(setting)],
            ["--classification-label", setting.label],
            ["--classification-type", setting.type],
        ];
        runCreateStory(
            [folder, "--root", target.root, "--keep-manifest", "--issues-repo", slugOf(target), ...marker.filter(([, value]) => value !== "").flat()],
            target.child,
            target.env.filer,
        );
        number = ledgerNumber(target.runDir, feature.path);
        created = number !== null;
    }
    if (number === null) return { number: null, created, marked: false, closed: false };
    const marked: boolean = ensureFeatureMarker(target, String(number));
    return { number: String(number), created, marked, closed: marked && reader(target).close(number) };
}

/** GitHub's answers with every repository name in lower case, since a setting may spell it in another case. */
const caseless = (gh: GhRunner): GhRunner => (args: string[]): RunResult => {
    const answer: RunResult = gh(args);
    return { ...answer, stdout: answer.stdout.replace(/"nameWithOwner":\s*"[^"]*"/g, (name: string) => name.replace(/"[^"]*"$/, (value: string) => value.toLowerCase())) };
};

const lowerCased = (at: IssueAt): IssueAt => ({ ...at, owner: at.owner.toLowerCase(), name: at.name.toLowerCase() });

/** Confirm the feature issue lists the epic, adding the link when it is missing. */
export function confirmFeatureLink(target: Target, reference: string, epic: string, remaining: string[]): void {
    const named: IssueAt | null = parseIssueAt(reference, target.repo);
    if (named === null) return;
    const gh: GhRunner = caseless(target.gh);
    const feature: IssueAt = lowerCased(named);
    const filed: IssueAt = lowerCased({ ...target.repo, number: epic });
    let missing: string[] | null = missingFromFeature(gh, feature, [filed]);
    if (missing !== null && missing.length > 0) {
        linkToFeature(gh, filed, feature);
        missing = missingFromFeature(gh, feature, [filed]);
    }
    if (missing === null) remaining.push(`confirm the feature issue ${reference} lists #${epic}: GitHub did not answer`);
    else if (missing.length > 0) remaining.push(`link #${epic} to the feature issue ${reference}, which does not list it`);
}

/** Post one comment, its text sent through a file so that no length or quoting can spoil it. */
function postComment(target: Target, issue: string, body: string): boolean {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-comment-"));
    try {
        const file: string = path.join(dir, "body.md");
        fs.writeFileSync(file, body);
        return target.gh(["issue", "comment", issue, "--repo", slugOf(target), "--body-file", file]).status === 0;
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/** Post the decisions comment on the epic unless a marked comment is already there. */
export function postDecisions(target: Target, text: string, epic: string, remaining: string[]): void {
    const gh: GhReader = reader(target);
    const comments: { body: string }[] | null = gh.comments(Number(epic));
    if (comments !== null && comments.some((comment) => comment.body.includes(DECISIONS_MARKER))) return;
    const body: string = text.includes(DECISIONS_MARKER) ? text : `${DECISIONS_MARKER}\n\n${text}`;
    if (comments === null || !postComment(target, epic, body)) remaining.push(`post the decisions comment on #${epic}`);
}

/** The README of the feature the draft names, when features are recorded in the docs tree. */
export function navigationReadme(root: string, frontmatter: Record<string, string>): string | null {
    const featurePath: string = (frontmatter["feature_path"] ?? "").trim();
    if (featurePath === "" || resolveFeatureSetting(root).state !== "off") return null;
    return path.join(root, featurePath, "README.md");
}

/** Whether the draft lacks the feature path the navigation needs. The stage names a feature for every epic it files. */
export function lacksFeaturePath(root: string, frontmatter: Record<string, string>): boolean {
    return (frontmatter["feature_path"] ?? "").trim() === "" && resolveFeatureSetting(root).state === "off";
}

/** Whether the draft's feature is new: the answer an earlier call recorded for the same path, or one read now. */
export function seeFeature(root: string, frontmatter: Record<string, string>, earlier: SeenFeature | null): SeenFeature | null {
    const readme: string | null = navigationReadme(root, frontmatter);
    if (readme === null) return null;
    const featurePath: string = frontmatter["feature_path"].trim();
    return earlier?.path === featurePath ? earlier : { path: featurePath, isNew: !fs.existsSync(readme) };
}

/** Whether `file` is inside the checkout, so a feature path cannot lead a write out of it. */
export function insideCheckout(root: string, file: string): boolean {
    return !path.relative(root, file).startsWith("..");
}

function epicAddress(target: Target, epic: string): string | null {
    const viewed: RunResult = target.gh(["issue", "view", epic, "-R", slugOf(target), "--json", "url", "-q", ".url"]);
    if (viewed.status === 0 && viewed.stdout.trim() !== "") return viewed.stdout.trim();
    const repo: RunResult = target.gh(["repo", "view", slugOf(target), "--json", "url", "-q", ".url"]);
    return repo.status === 0 && repo.stdout.trim() !== "" ? `${repo.stdout.trim()}/issues/${epic}` : null;
}

/** The README with the entry at the end of its `## Epics` section, which is added when it has none. */
function withEpicEntry(readme: string, entry: string): string {
    const lines: string[] = readme.replace(/\n+$/, "").split("\n");
    const heading: number = lines.findIndex((line: string) => /^## Epics\s*$/.test(line));
    if (heading === -1) return [...lines, "", "## Epics", "", entry, ""].join("\n");
    const next: number = lines.findIndex((line: string, index: number) => index > heading && /^##? /.test(line));
    let end: number = next === -1 ? lines.length : next;
    while (end > heading + 1 && lines[end - 1].trim() === "") end--;
    const gap: string[] = end === heading + 1 ? [""] : [];
    lines.splice(end, 0, ...gap, entry);
    return `${lines.join("\n")}\n`;
}

/** The index with one row appended to its first table, which is started when it has none. */
function withIndexRow(index: string, row: string): string {
    const lines: string[] = index.replace(/\n+$/, "").split("\n");
    const start: number = lines.findIndex((line: string) => line.startsWith("|"));
    if (start === -1) return [...lines, "", "| Feature | What it covers |", "| --- | --- |", row, ""].join("\n");
    let end: number = start;
    while (end < lines.length && lines[end].startsWith("|")) end++;
    lines.splice(end, 0, row);
    return `${lines.join("\n")}\n`;
}

const entryStart = (title: string, epic: string): string => `- **${title}** — [#${epic}](`;

const indexLink = (readme: string): string => `(${path.basename(path.dirname(readme))}/README.md)`;

const featuresIndex = (readme: string): string => path.join(path.dirname(path.dirname(readme)), "README.md");

/** Whether the checkout still lacks the README entry or the index row this run writes for the epic. */
export function navigationMissing(root: string, record: FilingRecord, epic: string | null): boolean {
    const frontmatter: Record<string, string> = parseDraft(record.filing).frontmatter;
    const readme: string | null = navigationReadme(root, frontmatter);
    if (readme === null) return false;
    const holds = (file: string, text: string): boolean => fs.existsSync(file) && fs.readFileSync(file, "utf8").includes(text);
    if (epic === null || !holds(readme, entryStart(frontmatter["epic"], epic))) return true;
    return record.featureSeen?.isNew === true && !holds(featuresIndex(readme), indexLink(readme));
}

/** Link the epic from the feature's README and, for a new feature, add its row to the index. */
export function writeNavigation(target: Target, record: FilingRecord, epic: string, remaining: string[]): void {
    const frontmatter: Record<string, string> = parseDraft(record.filing).frontmatter;
    const readme: string | null = navigationReadme(target.root, frontmatter);
    if (readme === null) return;
    const url: string | null = epicAddress(target, epic);
    if (url === null) {
        remaining.push(`link #${epic} from the feature's README: GitHub did not give its address`);
        return;
    }
    const name: string = (frontmatter["feature"] ?? "").trim() || path.basename(path.dirname(readme));
    const entry: string = `${entryStart(frontmatter["epic"], epic)}${url})`;
    if (!fs.existsSync(readme)) {
        fs.mkdirSync(path.dirname(readme), { recursive: true });
        fs.writeFileSync(readme, ["---", `feature: ${JSON.stringify(name)}`, "---", "", `# ${name}`, "", record.statement, "", "## Epics", "", entry, ""].join("\n"));
    } else {
        const content: string = fs.readFileSync(readme, "utf8");
        if (!content.includes(`](${url})`)) fs.writeFileSync(readme, withEpicEntry(content, entry));
    }

    if (record.featureSeen?.isNew !== true) return;
    const index: string = featuresIndex(readme);
    const link: string = indexLink(readme);
    const content: string = fs.existsSync(index) ? fs.readFileSync(index, "utf8") : "# Features\n";
    if (!content.includes(link)) fs.writeFileSync(index, withIndexRow(content, `| [${name}]${link} | ${record.statement} |`));
}

