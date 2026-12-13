/**
 * `nexus landed-change` — records a drained fix or intake change on the feature it names (epic #1192,
 * decision record #1197, D1, D2, D4). One deterministic step finds the feature, checks whether the
 * change is already shown and writes the line, so "never twice" and "only on a real feature" are
 * rules a test holds, not instructions a model follows.
 *
 * This module holds the docs-tree surface: a change line under `## Changes` on the feature page.
 * With features as GitHub issues it writes no page. Finding a feature in the docs tree makes no
 * GitHub call.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { localDocsRoot } from "@nexus/workspace/resolve";
import { resolveFeatureSetting } from "./feature-issue.js";

/** The repository a bare `#<n>` reference resolves against. */
export interface HomeRepo {
    owner: string;
    name: string;
}

export type LandedChangeOutcome = "none" | "will-record" | "recorded" | "already-there" | "not-recorded";

export interface LandedChangeResult {
    outcome: LandedChangeOutcome;
    /** The entry's folder name. */
    entry: string;
    /** The feature the entry names, as the entry wrote it, trimmed. */
    feature?: string;
    /** The feature page, repo-relative, when one matched. */
    page?: string;
    /** The feature issue a change comment goes to, in issue mode. */
    issue?: number;
    /** The change key, `owner/repo#n`. */
    key?: string;
    /** The line written, or the line that would be written. */
    line?: string;
    reason?: string;
}

export interface RecordInput {
    root: string;
    /** The entry folder, or its `epic.md`. */
    entryDir: string;
    home: HomeRepo;
    /** False prints what would be recorded and writes nothing. */
    write: boolean;
}

/**
 * The change key: the recorded reference written in full as `owner/repo#n`. Null when the reference
 * names no issue or pull request, or is a bare number with no home repository to resolve it against. Accepts `#n`, `n`, `owner/repo#n` and issue or pull request URLs.
 */
export function changeKey(reference: string, home: HomeRepo): string | null {
    const value: string = reference.trim();
    const url: RegExpExecArray | null = /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/(?:issues|pull)\/(\d+)\/?$/.exec(value);
    if (url !== null) return `${url[1]}/${url[2]}#${url[3]}`;
    const cross: RegExpExecArray | null = /^([^/\s#]+)\/([^/\s#]+)#(\d+)$/.exec(value);
    if (cross !== null) return `${cross[1]}/${cross[2]}#${cross[3]}`;
    const local: RegExpExecArray | null = /^#?([1-9]\d*)$/.exec(value);
    if (local === null || home.owner.trim() === "" || home.name.trim() === "") return null;
    return `${home.owner}/${home.name}#${local[1]}`;
}

export function keyUrl(key: string): string {
    const m = /^(.+)\/(.+)#(\d+)$/.exec(key) as RegExpExecArray;
    return `https://github.com/${m[1]}/${m[2]}/issues/${m[3]}`;
}

/**
 * A title as one line of plain text that cannot notify a person, add a link or hide content: no
 * mention, no issue autolink, no commit link, no markdown or HTML structure, no invisible or
 * direction-changing character, and no URL.
 *
 * A whole-word run of seven or more hex digits is broken into groups of at most six separated by a
 * space, because GitHub links such a run in a comment when a commit matches it.
 */
export function plainTitle(title: string): string {
    // Strip first, so nothing stripped later can join two halves of a match: every format,
    // default-ignorable and control character (whitespace controls become a space below, so they
    // still separate words), plus the braille blank. Every later step only inserts or substitutes
    // spaces, and a space is in no pattern, so a replacement cannot create a new match, and the
    // hex-run break, whitespace collapse and trim cannot either. A hex run holds no `G`, `H` or `w`,
    // and a space inside it only touches hex digits, so it cannot form or hide `GH-<digit>`,
    // `www.` or `://`.
    return title
        .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]|(?![\t-\r\u0085])\p{Cc}/gu, "")
        .replace(/[@#[\]()<>`*_|!&\\~]/g, "")
        .replace(/:\/\/|www\.|\bGH-(?=\d)/gi, (m: string): string => (/^gh-/i.test(m) ? `${m.slice(0, 2)} ` : " "))
        .replace(/\b[0-9a-f]{7,}\b/gi, (run: string): string => run.match(/.{1,6}/g)!.join(" "))
        .replace(/[\s\u0085]+/g, " ")
        .trim();
}

/** The change line: the title in bold, then a link whose text is the change key. */
export function changeLine(title: string, key: string): string {
    const plain: string = plainTitle(title);
    return `- **${plain === "" ? "Landed change" : plain}** — [${key}](${keyUrl(key)})`;
}

function unquote(value: string): string {
    const v: string = value.trim();
    if (v.startsWith('"')) {
        try {
            return String(JSON.parse(v));
        } catch {
            /* fall through to the stripped form */
        }
    }
    return v.replace(/^["']|["']$/g, "");
}

export function readFrontmatter(text: string): Map<string, string> {
    const fields: Map<string, string> = new Map();
    const block: RegExpExecArray | null = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (block === null) return fields;
    for (const line of block[1].split(/\r?\n/)) {
        const kv: RegExpExecArray | null = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
        if (kv !== null) fields.set(kv[1], unquote(kv[2]));
    }
    return fields;
}

const normalise = (name: string): string => name.trim().toLowerCase();

interface FeaturePage {
    file: string;
    name: string;
}

function featurePages(root: string): FeaturePage[] {
    const resolved = localDocsRoot(root);
    const dir: string = path.join(root, resolved.ok ? resolved.docsRoot : "docs", "features");
    if (!fs.existsSync(dir)) return [];
    const pages: FeaturePage[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const file: string = path.join(dir, e.name, "README.md");
        if (!e.isDirectory() || !fs.existsSync(file)) continue;
        const text: string = fs.readFileSync(file, "utf8");
        const named: string | undefined = readFrontmatter(text).get("feature");
        const heading: RegExpExecArray | null = /^#\s+(.+)$/m.exec(text);
        pages.push({ file, name: named ?? (heading !== null ? heading[1].trim() : e.name) });
    }
    return pages;
}

/** The change keys a page's `## Changes` section already lists, lower-cased. */
function listedKeys(section: string): Set<string> {
    return new Set([...section.matchAll(/\[([^\]]+)\]\(/g)].map((m) => m[1].trim().toLowerCase()));
}

function changesSection(text: string): { start: number; end: number } | null {
    const heading: RegExpExecArray | null = /^## Changes[ \t]*$/m.exec(text);
    if (heading === null) return null;
    const start: number = heading.index + heading[0].length;
    const next: RegExpExecArray | null = /^## /m.exec(text.slice(start));
    return { start, end: next === null ? text.length : start + next.index };
}

/** The page text with `line` added under `## Changes`; the rest of the page is untouched. */
function withLine(text: string, line: string): string {
    const section = changesSection(text);
    if (section === null) return `${text.replace(/\n*$/, "")}\n\n## Changes\n\n${line}\n`;
    const body: string = text.slice(section.start, section.end);
    const kept: string = body.replace(/\s+$/, "");
    const gap: string = kept.trim() === "" ? "\n\n" : "\n";
    const rest: string = text.slice(section.start + kept.length);
    return `${text.slice(0, section.start)}${kept}${gap}${line}${rest.startsWith("\n") ? "" : "\n"}${rest}`;
}

function fail(entry: string, reason: string, extra: Partial<LandedChangeResult> = {}): LandedChangeResult {
    return { outcome: "not-recorded", entry, reason, ...extra };
}

/** Record one drained entry's change on its feature page. Never throws: a failure is an outcome. */
export function recordLandedChange(input: RecordInput): LandedChangeResult {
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
    if (setting.state === "on") {
        return fail(entry, "features are recorded as GitHub issues; no feature page is written", named);
    }

    const key: string | null = changeKey(fields.get("link") ?? "", input.home);
    if (key === null) return fail(entry, "the entry's reference names no issue or pull request in a known repository", named);
    const line: string = changeLine(fields.get("title") ?? fields.get("epic") ?? "", key);

    const matches: FeaturePage[] = featurePages(input.root).filter((p) => normalise(p.name) === normalise(feature));
    if (matches.length === 0) return fail(entry, `no feature page is named "${feature}"`, { ...named, key });
    if (matches.length > 1) return fail(entry, `more than one feature page is named "${feature}"`, { ...named, key });

    const target: FeaturePage = matches[0];
    const rel: string = path.relative(input.root, target.file);
    const found = { ...named, key, line, page: rel };
    let text: string;
    try {
        text = fs.readFileSync(target.file, "utf8");
    } catch {
        return fail(entry, `${rel} could not be read`, found);
    }
    const section = changesSection(text);
    if (section !== null && listedKeys(text.slice(section.start, section.end)).has(key.toLowerCase())) {
        return { outcome: "already-there", entry, ...found };
    }
    if (!input.write) return { outcome: "will-record", entry, ...found };
    try {
        fs.writeFileSync(target.file, withLine(text, line));
    } catch {
        return fail(entry, `${rel} could not be written`, found);
    }
    return { outcome: "recorded", entry, ...found };
}
