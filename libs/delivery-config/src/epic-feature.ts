/**
 * The epic rule (epic #1430, decision record #1435, D7 and D13): where features are issues, an epic
 * names a feature issue of the epic repository, and its text carries that number where the feature's
 * list reads it. Both filers, `nexus epic-file` and `nexus close` read a reference through this.
 */

import { parseIssueAt, type IssueAt } from "./feature-link.js";
import { resolveOwnerRepo, type GhRunner } from "./gh.js";
import { resolveFeatureMode } from "./issue-kind.js";

export interface RepoHome {
    owner: string;
    name: string;
}

/** Read only for a reference that spells a repository out, so a plain one costs no call. */
export type HomeLookup = () => RepoHome | null;

/** The epic repository: the configured one, else the checkout's own. */
export function epicHome(run: GhRunner, epicRepo: string | null): HomeLookup {
    let home: RepoHome | null | undefined;
    return () => (home === undefined ? (home = resolveOwnerRepo(run, epicRepo)) : home);
}

/** Whether the repository records features as issues, or why that cannot be told. */
export function featuresAreIssues(root: string): { on: boolean } | { error: string } {
    try {
        return { on: resolveFeatureMode(root) !== "docs" };
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
    }
}

export type FeatureReference =
    | { kind: "local"; plain: string }
    | { kind: "none" }
    | { kind: "elsewhere" }
    /** It spells a repository out and the epic repository could not be read. */
    | { kind: "unreadable" };

const unquoted = (value: string): string => value.trim().replace(/^["']|["']$/g, "").trim();

export function readFeatureReference(declared: string, home: HomeLookup): FeatureReference {
    const value: string = unquoted(declared);
    const plain: RegExpExecArray | null = /^#?([1-9]\d*)$/.exec(value);
    if (plain !== null) return { kind: "local", plain: `#${plain[1]}` };
    const spelled: IssueAt | null = parseIssueAt(value, { owner: "", name: "" });
    if (spelled === null) return { kind: "none" };
    const at: RepoHome | null = home();
    if (at === null) return { kind: "unreadable" };
    const same: boolean = `${spelled.owner}/${spelled.name}`.toLowerCase() === `${at.owner}/${at.name}`.toLowerCase();
    return same ? { kind: "local", plain: `#${spelled.number}` } : { kind: "elsewhere" };
}

/** The meta block's field and the Meta section's line, each as prefix and value. */
const REFERENCE_LINES: RegExp = /^(feature_issue:[ \t]*|- \*\*feature issue:\*\*[ \t]*)([^\r\n]*)/gm;

/** `text` with every feature reference that spells the epic repository out written as `#N`. */
export function shortenFeatureReferences(text: string, home: HomeLookup): string {
    return text.replace(REFERENCE_LINES, (line: string, prefix: string, value: string) => {
        if (!unquoted(value).includes("/")) return line;
        const read: FeatureReference = readFeatureReference(value, home);
        if (read.kind !== "local") return line;
        return `${prefix}${prefix.startsWith("-") ? read.plain : `"${read.plain}"`}`;
    });
}

const EPIC_META: RegExp = /<!--\s*nexus:epic-meta\b\s*\n([\s\S]*?)\n?-->/;
const STUB_ISSUE: RegExp = /^- \*\*feature issue:\*\*\s*#?(\d+)\s*$/m;

/** The feature issue an issue's body names, as the feature's list reads it, or null. */
export function namedFeatureIssue(body: string): number | null {
    const meta: RegExpExecArray | null = EPIC_META.exec(body);
    const field: RegExpExecArray | null = meta === null ? null : /^feature_issue:\s*["']?#?(\d+)["']?\s*$/m.exec(meta[1]);
    if (field !== null) return Number(field[1]);
    const line: RegExpExecArray | null = STUB_ISSUE.exec(body);
    return line === null ? null : Number(line[1]);
}

/** Why `reference` counts as naming no feature. */
export const REFERENCE_FAULTS: Record<Exclude<FeatureReference["kind"], "local">, string> = {
    none: "declares no feature issue",
    elsewhere: "names a feature issue that points at another repository, which counts as none",
    unreadable: "spells a repository out in its feature issue, and the epic repository could not be read to compare them",
};

export type EpicFeature = { ok: true; plain: string; body: string } | { ok: false; reason: string };

/** The epic's feature, with the body to file, or why the epic is refused. */
export function epicFeature(declared: string, body: string, home: HomeLookup): EpicFeature {
    const read: FeatureReference = readFeatureReference(declared, home);
    if (read.kind !== "local") return { ok: false, reason: REFERENCE_FAULTS[read.kind] };
    const shortened: string = shortenFeatureReferences(body, home);
    if (`#${namedFeatureIssue(shortened)}` !== read.plain) {
        return { ok: false, reason: `declares feature issue ${read.plain}, and its text does not carry that number where the feature's list reads it` };
    }
    return { ok: true, plain: read.plain, body: shortened };
}

export interface EpicMarkers {
    classification: string;
    unplannedLabel: string;
    epicLabel: string;
    epicType: string;
    /** The label and the type the filing run gives every item. */
    batchLabel: string;
    batchType: string;
    labels: string[];
}

/** Whether a work item will be filed as an epic. Names are compared without regard to case. */
export function isEpicItem(item: EpicMarkers): boolean {
    const same = (a: string, b: string): boolean => b !== "" && a.toLowerCase() === b.toLowerCase();
    if (item.labels.some((label) => same(label, item.unplannedLabel))) return true;
    if (item.classification === "types" && item.epicType !== "") return same(item.batchType, item.epicType);
    return [item.batchLabel, ...item.labels].some((label) => same(label, item.epicLabel));
}

export interface FeatureText {
    /** Where the text goes: inside the planning block, over its old line, or at the end of the body. */
    kind: "line" | "replace" | "block";
    text: string;
}

/** What to add to an epic's body so that it names its feature; `<N>` stands for the issue number. */
export function featureTextToAdd(hasBlock: boolean, currentLine: string | null): FeatureText {
    const line = 'feature_issue: "#<N>"';
    if (!hasBlock) return { kind: "block", text: `<!-- nexus:epic-meta\n${line}\n-->` };
    return { kind: currentLine === null ? "line" : "replace", text: line };
}
