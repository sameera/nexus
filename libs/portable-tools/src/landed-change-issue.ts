/**
 * `nexus landed-change post` — the feature-issue surface of the feature recorder (epic #1192,
 * decision record #1197, D1–D5). With features as GitHub issues, a drained fix or intake change is
 * shown as one comment on its feature issue. The issue's text and state are never touched, and the
 * comment is posted only when the caller says the distillation PR is open.
 *
 * Every failure is an outcome, not an exception, so a feature that cannot be found or updated never
 * stops a drain.
 */

import * as path from "node:path";
import { type Runner, defaultRunner } from "@nexus/workspace/run";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { isDeclaredFeature } from "@nexus/delivery-config/issue-kind";
import { GhReader, type RestIssue, featureFilter } from "./feature-issue-cli.js";
import { parseFeaturePath, resolveFeatureSetting } from "./feature-issue.js";
import { type HomeRepo, type LandedChangeResult, changeKey, changeLine, readFrontmatter } from "./landed-change.js";
import * as fs from "node:fs";

export interface PostInput {
    root: string;
    /** The entry folder, or its `epic.md`. */
    entryDir: string;
    home: HomeRepo;
    /** False looks everything up and posts nothing. */
    write: boolean;
    run?: Runner;
}

const TRUSTED: readonly string[] = ["OWNER", "MEMBER", "COLLABORATOR"];
const MARKER: RegExp = /<!--\s*nexus:landed-change\s+(\S+)\s*-->/g;

/**
 * The change comment: a hidden marker carrying the change key, then the same content a change line
 * on a feature page has, then a sentence saying no epic was planned for it.
 */
export function changeComment(title: string, key: string): string {
    const line: string = changeLine(title, key);
    return [`<!-- nexus:landed-change ${key.toLowerCase()} -->`, line.replace(/^- /, ""), "", "This change landed without a planned epic."].join("\n");
}

function shownKeys(comments: { body: string; association: string }[]): Set<string> {
    const keys: Set<string> = new Set();
    for (const c of comments) {
        if (!TRUSTED.includes(c.association)) continue;
        for (const m of c.body.matchAll(MARKER)) keys.add(m[1].toLowerCase());
    }
    return keys;
}

function fail(entry: string, reason: string, extra: Partial<LandedChangeResult> = {}): LandedChangeResult {
    return { outcome: "not-recorded", entry, reason, ...extra };
}

/** The number a `feature_issue` value names in the epic repository, or null for another repository. */
function namedNumber(value: string, epicRepo: string): number | null {
    const text: string = value.trim();
    const local: RegExpExecArray | null = /^#?([1-9]\d*)$/.exec(text);
    if (local !== null) return Number(local[1]);
    const cross: RegExpExecArray | null = /^([^/\s#]+\/[^/\s#]+)#([1-9]\d*)$/.exec(text);
    return cross !== null && cross[1].toLowerCase() === epicRepo.toLowerCase() ? Number(cross[2]) : null;
}

/** Show one drained entry's change on its feature issue. Never throws: a failure is an outcome. */
export function postLandedChange(input: PostInput): LandedChangeResult {
    const dir: string = input.entryDir.endsWith(".md") ? path.dirname(input.entryDir) : input.entryDir;
    const entry: string = path.basename(dir);
    let fields: Map<string, string>;
    try {
        fields = readFrontmatter(fs.readFileSync(path.join(dir, "epic.md"), "utf8"));
    } catch {
        return fail(entry, "the entry could not be read");
    }
    const feature: string = (fields.get("feature") ?? "").trim();
    if (feature === "") return { outcome: "none", entry };
    const named: Partial<LandedChangeResult> = { feature };

    const setting = resolveFeatureSetting(input.root);
    if (setting.state === "no-type" || setting.state === "unknown-mode") return fail(entry, setting.message, named);
    if (setting.state === "off") return fail(entry, "features are kept in the docs tree; no feature issue is written", named);

    const key: string | null = changeKey(fields.get("link") ?? "", input.home);
    if (key === null) return fail(entry, "the entry's reference names no issue or pull request in a known repository", named);
    const withKey = { ...named, key };

    const gh = new GhReader(input.run ?? defaultRunner, input.root, resolvePublishingKey(input.root, "epic-repo"));
    const listed: RestIssue[] | null = gh.listRaw(featureFilter(setting));
    if (listed === null) return fail(entry, `the feature listing could not be read: ${gh.failure ?? "no answer"}`, withKey);
    const features: RestIssue[] = listed.filter(
        (i) => isDeclaredFeature(setting.markers, { labels: i.labels.map((l) => (typeof l === "string" ? l : l.name)), issueType: i.type?.name ?? null }) && parseFeaturePath(i.body ?? "") !== null,
    );

    const number: number | null = namedNumber(fields.get("feature_issue") ?? "", gh.repo);
    const wanted: string = feature.toLowerCase();
    const byNumber: RestIssue | undefined = number === null ? undefined : features.find((i) => i.number === number);
    const byName: RestIssue[] = features.filter((i) => (i.title ?? "").trim().toLowerCase() === wanted);
    if (byNumber === undefined && byName.length === 0) return fail(entry, `no listed feature issue is named "${feature}"`, withKey);
    if (byNumber === undefined && byName.length > 1) return fail(entry, `more than one feature issue is named "${feature}"`, withKey);
    const target: number = (byNumber ?? byName[0]).number;
    const found = { ...withKey, issue: target };

    const comments = gh.comments(target);
    if (comments === null) return fail(entry, `the comments on #${target} could not all be read: ${gh.failure ?? "no answer"}`, found);
    if (shownKeys(comments).has(key.toLowerCase())) return { outcome: "already-there", entry, ...found };
    if (!input.write) return { outcome: "will-record", entry, ...found };
    if (!gh.postComment(target, changeComment(fields.get("title") ?? fields.get("epic") ?? "", key))) {
        return fail(entry, `the comment on #${target} could not be posted: ${gh.failure ?? "no answer"}`, found);
    }
    return { outcome: "recorded", entry, ...found };
}
