/**
 * What `nexus epic-file` reads back from GitHub before it reports complete, and the links and kind
 * markers it sets when they are missing (decision record #1395, D9).
 */

import { resolveEpicConfig, type EpicConfig } from "@nexus/delivery-config/epic-filer/configure";
import { designDecision } from "@nexus/delivery-config/epic-filer/design";
import { throwingRunner } from "@nexus/delivery-config/epic-filer/platform";
import { ensureLabel, setIssueType, type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { resolveRecordClassification } from "@nexus/delivery-config/issue-kind";
import { type RootLayers } from "@nexus/delivery-config/resolve";
import { parseFilerArgs } from "@nexus/delivery-config/story-filer/args";
import { resolveFilerConfig, type FilerConfig } from "@nexus/delivery-config/story-filer/configure";
import { Platform } from "@nexus/delivery-config/story-filer/platform";

export interface Target {
    root: string;
    layers: RootLayers;
    gh: GhRunner;
    repo: { owner: string; name: string };
}

export interface Findings {
    remaining: string[];
    warnings: string[];
}

export interface IssueRead {
    number: string;
    title: string;
    labels: string[];
    type: string | null;
}

const slugOf = (target: Target): string => `${target.repo.owner}/${target.repo.name}`;

const ISSUE_JQ = "{number, title, labels: [.labels[].name], type: (.type.name // null)} | @json";

/** The issues a read answered with, one a line, or null when it failed or a line is not whole. */
function issuesIn(read: RunResult): IssueRead[] | null {
    if (read.status !== 0) return null;
    try {
        return read.stdout
            .split("\n")
            .filter((line: string) => line.trim() !== "")
            .map((line: string) => {
                const issue = JSON.parse(line) as IssueRead;
                return { ...issue, number: String(issue.number) };
            });
    } catch {
        return null;
    }
}

/** Every child of the epic, or null when the whole list could not be read. */
export function readChildren(target: Target, epic: string): IssueRead[] | null {
    return issuesIn(target.gh(["api", "--paginate", `repos/${slugOf(target)}/issues/${epic}/sub_issues?per_page=100`, "--jq", `.[] | ${ISSUE_JQ}`]));
}

export function readIssue(target: Target, number: string): IssueRead | null {
    return issuesIn(target.gh(["api", `repos/${slugOf(target)}/issues/${number}`, "--jq", ISSUE_JQ]))?.[0] ?? null;
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function isDecisionRecord(target: Target, issue: IssueRead): boolean {
    const resolved = resolveRecordClassification(target.root);
    if (!resolved.ok) return false;
    const { recordLabel, recordType } = resolved.classification;
    return issue.labels.some((label: string) => same(label, recordLabel)) || (issue.type !== null && same(issue.type, recordType));
}

function storyConfig(layers: RootLayers): FilerConfig {
    const parsed = parseFilerArgs(["stories"]);
    if (parsed.kind !== "ok") throw new Error("the story filer refused its own default arguments");
    return resolveFilerConfig(layers, parsed.args);
}

/** The repository's issue types by lower-cased name, or null when GitHub did not answer. */
export function readTypes(target: Target): Map<string, string> | null {
    const read: RunResult = target.gh([
        "api", "graphql",
        "-f", "query=query($owner:String!,$repo:String!){repository(owner:$owner,name:$repo){issueTypes(first:50){nodes{id name}}}}",
        "-f", `owner=${target.repo.owner}`,
        "-f", `repo=${target.repo.name}`,
    ]);
    try {
        const repo = (JSON.parse(read.stdout) as { data?: { repository?: { issueTypes?: { nodes?: { id: string; name: string }[] } | null } } }).data?.repository;
        if (read.status !== 0 || !repo) return null;
        return new Map((repo.issueTypes?.nodes ?? []).map((node: { id: string; name: string }) => [node.name.toLowerCase(), node.id]));
    } catch {
        return null;
    }
}

/**
 * When the repository classifies by issue type, warn about a type that is not declared or that GitHub
 * says does not exist. A read without an answer leaves the marker as a step that remains (G36).
 */
function checkTypes(target: Target, frontmatter: Record<string, string>, stub: string | null, findings: Findings): Map<string, string> | null {
    const epic: EpicConfig = resolveEpicConfig(target.layers, frontmatter);
    if (epic.classification !== "types") return null;
    const storyType: string | null = storyConfig(target.layers).classificationType;
    const wanted: [string, string | null, string][] = [
        ["the epic", epic.issueType, (frontmatter["type"] ?? "") !== "" ? "the draft's type" : "github.epic-type"],
        ["the stories", storyType, "github.story-type"],
    ];
    if (stub !== null) wanted.push(["the deferral stub", resolveEpicConfig(target.layers, {}).issueType, "github.epic-type"]);
    const types: Map<string, string> | null = readTypes(target);
    for (const [what, type, setting] of wanted) {
        if (type === null) findings.warnings.push(`${setting} declares no issue type, so ${what} carry no type`);
        else if (types === null) findings.remaining.push(`confirm the issue type '${type}' on ${what}: GitHub did not answer`);
        else if (!types.has(type.toLowerCase())) findings.warnings.push(`${setting} names issue type '${type}', which the repository does not have, so ${what} carry no type`);
    }
    return types;
}

/** The marker of one kind: the label, and the types that count, the one to set first. */
interface Kind {
    label: string;
    types: (string | null)[];
}

function addLabel(target: Target, number: string, label: string, color: string): boolean {
    ensureLabel(label, target.gh, slugOf(target), color);
    return target.gh(["issue", "edit", number, "--add-label", label, "-R", slugOf(target)]).status === 0;
}

function ensureMarker(
    target: Target,
    platform: Platform,
    issue: IssueRead,
    kind: Kind,
    mode: string,
    types: Map<string, string> | null,
    findings: Findings,
): void {
    const typed: boolean = issue.type !== null && kind.types.some((type: string | null) => type !== null && same(type, issue.type as string));
    const labelled: boolean = issue.labels.some((label: string) => same(label, kind.label));
    if (mode !== "types") {
        if (labelled || (mode !== "labels" && typed)) return;
        if (!addLabel(target, issue.number, kind.label, "5319E7")) findings.remaining.push(`add the label '${kind.label}' to #${issue.number}`);
        return;
    }
    if (typed) return;
    const id: string | undefined = kind.types.map((type: string | null) => types?.get((type ?? "").toLowerCase())).find((found) => found !== undefined);
    // No declared type exists: the warning, or the unanswered read, already says so.
    if (id === undefined) return;
    const node: string | null = platform.issueNodeId(issue.number).value;
    if (node === null || node === "" || !setIssueType(node, id, target.gh)) findings.remaining.push(`set the issue type on #${issue.number}`);
}

/** Read the filed issues back, set what is missing, and name what still is. False when a story is known not to be linked. */
export function confirmOnGitHub(
    target: Target,
    frontmatter: Record<string, string>,
    epic: string,
    stories: string[],
    stub: string | null,
    findings: Findings,
): boolean {
    let linked = true;
    const types: Map<string, string> | null = checkTypes(target, frontmatter, stub, findings);
    const platform: Platform = new Platform(throwingRunner(target.gh), slugOf(target));
    const epicConfig: EpicConfig = resolveEpicConfig(target.layers, frontmatter);
    const story: FilerConfig = storyConfig(target.layers);
    const storyKind: Kind = { label: story.classificationLabel, types: [story.classificationType] };
    const epicKind: Kind = { label: epicConfig.epicLabel, types: [resolveEpicConfig(target.layers, {}).issueType, epicConfig.issueType] };

    const children: IssueRead[] | null = readChildren(target, epic);
    if (children === null) findings.remaining.push(`confirm the stories are children of #${epic}: GitHub did not answer`);
    for (const number of stories) {
        const child: IssueRead | undefined = children?.find((issue: IssueRead) => issue.number === number);
        if (child === undefined && children !== null && platform.assignParent(number, epic).value !== true) {
            findings.remaining.push(`link #${number} under #${epic}`);
            linked = false;
        }
        const issue: IssueRead | null = child ?? readIssue(target, number);
        if (issue === null) findings.remaining.push(`confirm the kind of #${number}: GitHub did not answer`);
        else ensureMarker(target, platform, { ...issue, number }, storyKind, epicConfig.classification, types, findings);
    }

    if (stub !== null) {
        const issue: IssueRead | null = readIssue(target, stub);
        // A stub is an unplanned epic, filed under the declared type.
        const stubKind: Kind = { label: epicConfig.epicLabel, types: [resolveEpicConfig(target.layers, {}).issueType] };
        if (issue === null) findings.remaining.push(`confirm the kind of #${stub}: GitHub did not answer`);
        else ensureMarker(target, platform, { ...issue, number: stub }, stubKind, epicConfig.classification, types, findings);
    }

    const filed: IssueRead | null = readIssue(target, epic);
    if (filed === null) {
        findings.remaining.push(`confirm the kind of #${epic}: GitHub did not answer`);
        return linked;
    }
    ensureMarker(target, platform, { ...filed, number: epic }, epicKind, epicConfig.classification, types, findings);
    // An epic that has its record has moved past the design label.
    const designed: boolean = children?.some((issue: IssueRead) => isDecisionRecord(target, issue)) ?? true;
    const needs: string = epicConfig.needsDesignLabel;
    if (designDecision(frontmatter["complexity"]).needed && !designed && !filed.labels.some((label: string) => same(label, needs))) {
        if (!addLabel(target, epic, needs, "D4C5F9")) findings.remaining.push(`add the label '${needs}' to #${epic}`);
    }
    return linked;
}
