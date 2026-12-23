/**
 * Assets as GitHub's native issue artifacts (`gh issue artifact`).
 *
 * Before the draft: every declared path exists, no two share a file name, each is a file an artifact
 * can carry, and the GitHub client offers issue artifacts. After the issue is filed: every asset the
 * issue's body references becomes one artifact on that issue, and each local path in the live body is
 * replaced with the artifact's address. An artifact can only be created on an issue that exists, so
 * this runs after filing and edits the body once.
 *
 * Every asset is created before the body is edited, so a failure leaves the body as it was filed and a
 * re-run reuses the artifacts already made rather than duplicating them. An artifact is reused only
 * when its name and content match the file, so a revised file with the same name gets a new artifact
 * and the earlier one keeps showing what an earlier body linked to.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { escapeRegExp } from "@nexus/workspace/regexp";
import { type GhRunner, type RunResult } from "./gh.js";

/** What an asset becomes: an HTML page, a Markdown document, a link, or a document carrying an image or video. */
export type AssetKind = "html" | "document" | "link" | "image" | "video";

const KINDS: Record<string, AssetKind> = {
    html: "html",
    htm: "html",
    md: "document",
    markdown: "document",
    txt: "document",
    url: "link",
    png: "image",
    jpg: "image",
    jpeg: "image",
    gif: "image",
    svg: "image",
    webp: "image",
    mp4: "video",
    mov: "video",
    webm: "video",
};

/** The artifact kind for a file name, by extension, or null when no artifact can carry it. */
export function assetKind(filename: string): AssetKind | null {
    return KINDS[path.extname(filename).slice(1).toLowerCase()] ?? null;
}

export interface DeclaredAsset {
    /** The path exactly as the lead declared it — the token a body carries and the rewrite matches. */
    declared: string;
    /** The absolute local path. */
    file: string;
    filename: string;
    kind: AssetKind;
}

export type AssetListCheck =
    | { ok: true; assets: DeclaredAsset[] }
    | { ok: false; problem: "missing-asset" | "duplicate-filename" | "unsupported-kind"; message: string };

/** Check the declared list: every path exists, each is a kind an artifact carries, no two share a file name. */
export function checkAssetList(declared: string[], cwd: string): AssetListCheck {
    const assets: DeclaredAsset[] = [];
    const missing: string[] = [];
    const unsupported: string[] = [];
    for (const token of declared) {
        const file: string = path.resolve(cwd, token);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
            missing.push(token);
            continue;
        }
        const filename: string = path.basename(file);
        const kind: AssetKind | null = assetKind(filename);
        if (kind === null) unsupported.push(token);
        else assets.push({ declared: token, file, filename, kind });
    }
    if (missing.length > 0) {
        return { ok: false, problem: "missing-asset", message: `asset path not found: ${missing.join(", ")}` };
    }
    if (unsupported.length > 0) {
        return {
            ok: false,
            problem: "unsupported-kind",
            message:
                `an issue artifact cannot carry: ${unsupported.join(", ")} — ` +
                "use Markdown, text, HTML, a .url shortcut, an image or a video",
        };
    }
    const byName: Map<string, string[]> = new Map();
    for (const asset of assets) byName.set(asset.filename, [...(byName.get(asset.filename) ?? []), asset.declared]);
    const clashes: string[] = [...byName.entries()]
        .filter(([, paths]) => paths.length > 1)
        .map(([name, paths]) => `${name} (${paths.join(", ")})`);
    if (clashes.length > 0) {
        return { ok: false, problem: "duplicate-filename", message: `two assets in one run may not share a file name: ${clashes.join("; ")}` };
    }
    return { ok: true, assets };
}

/**
 * The declared path as a whole token: not preceded or followed by another path character, so
 * `a/flow.png` does not match inside `docs/a/flow.png.bak`.
 */
export function declaredPathPattern(declared: string): RegExp {
    return new RegExp(`(?<![A-Za-z0-9_./~-])${escapeRegExp(declared)}(?!\\.?[A-Za-z0-9_/-])`, "g");
}

export function bodyReferences(body: string, asset: DeclaredAsset): boolean {
    return declaredPathPattern(asset.declared).test(body);
}

/**
 * Replace every occurrence of the asset's path with the artifact's address. An artifact page is not
 * an image source, so an inline image `![alt](path)` becomes the link `[alt](address)`; a bare path
 * becomes a link named after the file.
 */
export function rewriteAssetPath(body: string, asset: DeclaredAsset, url: string): string {
    const title: string = `(\\s+(?:"[^"\\n]*"|'[^'\\n]*'|\\([^)\\n]*\\)))?`;
    // One pass over the original text. Alternatives, in order: a link to the asset (the whole link is
    // consumed, label included), any other link (kept as written), a bare path.
    const pattern = new RegExp(
        `!?(\\[[^\\]\\n]*\\])\\((?:<${escapeRegExp(asset.declared)}>|${escapeRegExp(asset.declared)})${title}\\)` +
            `|!?\\[[^\\]\\n]*\\]\\([^)\\n]*\\)` +
            `|${declaredPathPattern(asset.declared).source}`,
        "g",
    );
    return body.replace(pattern, (match: string, label: string | undefined, linkTitle: string | undefined) => {
        if (label !== undefined) return `${label}(${url}${linkTitle ?? ""})`;
        if (/^!?\[/.test(match)) return match;
        return `[${asset.filename}](${url})`;
    });
}

/** Whether the GitHub client offers issue artifacts. */
export function artifactsAvailable(run: GhRunner): { ok: true } | { ok: false; message: string } {
    const result: RunResult = run(["issue", "artifact", "--help"]);
    if (result.status === 0) return { ok: true };
    return {
        ok: false,
        message: `the GitHub client has no 'gh issue artifact' command — upgrade gh: ${result.stderr.trim()}`,
    };
}

/** The address of an issue artifact, split into its parts. */
export interface ArtifactAddress {
    repo: string;
    issue: number;
    artifact: number;
}

/** Parse `https://github.com/<owner>/<repo>/issues/<n>/artifacts/<k>`, or null for any other address. */
export function parseArtifactUrl(url: string): ArtifactAddress | null {
    const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/issues\/(\d+)\/artifacts\/(\d+)$/.exec(url.trim());
    if (m === null) return null;
    return { repo: `${m[1]}/${m[2]}`, issue: Number(m[3]), artifact: Number(m[4]) };
}

export interface AttachRequest {
    issue: string;
    /** `owner/repo`, or null for the current repository. */
    repo: string | null;
    assets: DeclaredAsset[];
    run: GhRunner;
}

export interface AttachedArtifact {
    declared: string;
    kind: AssetKind;
    name: string;
    url: string;
}

export interface AttachSummary {
    issue: string;
    attached: AttachedArtifact[];
    /** Declared assets the body never mentions — reported, never created. */
    unreferenced: string[];
    /** Whether the issue body was edited. */
    edited: boolean;
}

export type AttachOutcome =
    | { ok: true; summary: AttachSummary }
    | { ok: false; problem: "github"; message: string; summary: AttachSummary };

interface ListedArtifact {
    number: number;
    name: string;
    url: string;
    body: string;
}

function isMedia(asset: DeclaredAsset): boolean {
    return asset.kind === "image" || asset.kind === "video";
}

/**
 * The text a picture's document carries: its file name and content hash. The hash is what lets a
 * re-run recognise the artifact it made, and lets a revised file with the same name get a new one.
 */
function mediaCaption(asset: DeclaredAsset): string {
    const digest: string = createHash("sha256").update(fs.readFileSync(asset.file)).digest("hex");
    return `${asset.filename} · sha256 ${digest}`;
}

/** Whether an existing artifact already holds exactly this asset, so a re-run reuses it. */
function holds(artifact: ListedArtifact, asset: DeclaredAsset): boolean {
    if (artifact.name !== asset.filename) return false;
    if (isMedia(asset)) return artifact.body.startsWith(mediaCaption(asset));
    const content: string = fs.readFileSync(asset.file, "utf8");
    if (asset.kind === "link") {
        const url: string | undefined = /^URL=(.*)$/m.exec(content)?.[1]?.trim();
        return url !== undefined && artifact.body.trim() === url;
    }
    return sameText(artifact.body, content);
}

function sameText(a: string, b: string): boolean {
    const normal = (text: string): string => text.replace(/\r\n/g, "\n").trim();
    return normal(a) === normal(b);
}

function createArgs(issue: string, asset: DeclaredAsset): string[] {
    const base: string[] = ["issue", "artifact", "create", issue];
    if (isMedia(asset)) {
        // An artifact is a document, a page or a link: a picture rides on a document named after it.
        return [...base, "--name", asset.filename, "--body", mediaCaption(asset), "--attach", `${asset.file}#${asset.filename}`];
    }
    // gh refuses a name given both as `<file>#<name>` and by `--name`.
    return [...base, asset.file, "--name", asset.filename];
}

type Gh = (args: string[]) => RunResult;

function repoScoped(run: GhRunner, repo: string | null): Gh {
    const repoArgs: string[] = repo === null ? [] : ["--repo", repo];
    return (args: string[]): RunResult => run([...args, ...repoArgs]);
}

function githubError(result: RunResult, what: string): string {
    return `${what}: ${result.stderr.trim() || result.stdout.trim()}`;
}

/**
 * Make sure each asset exists as an artifact on the issue — reusing one whose name and content
 * already match — and return each asset's artifact, in order. Every create happens before any return.
 */
function ensureArtifacts(gh: Gh, issue: string, assets: DeclaredAsset[]): { ok: true; found: ListedArtifact[] } | { ok: false; message: string } {
    const list = (): ListedArtifact[] | RunResult => {
        const listed: RunResult = gh(["issue", "artifact", "list", issue, "--json", "number,name,url,body"]);
        return listed.status === 0 ? (JSON.parse(listed.stdout) as ListedArtifact[]) : listed;
    };
    const before = list();
    if (!Array.isArray(before)) return { ok: false, message: githubError(before, `cannot list the artifacts of issue ${issue}`) };
    const knownBefore: Set<number> = new Set(before.map((a) => a.number));
    for (const asset of assets) {
        if (before.some((a) => holds(a, asset))) continue;
        const created: RunResult = gh(createArgs(issue, asset));
        if (created.status !== 0) return { ok: false, message: githubError(created, `cannot create an artifact for ${asset.declared} on issue ${issue}`) };
    }
    const after = list();
    if (!Array.isArray(after)) return { ok: false, message: githubError(after, `cannot list the artifacts of issue ${issue}`) };
    const found: ListedArtifact[] = [];
    for (const asset of assets) {
        // The newest artifact holding this content wins.
        // GitHub may list a file-backed page's body in another form than the file; an artifact of that
        // name made by this run is then the one we created.
        const match: ListedArtifact | undefined =
            [...after].reverse().find((a) => holds(a, asset)) ??
            [...after].reverse().find((a) => !knownBefore.has(a.number) && a.name === asset.filename);
        if (match === undefined) return { ok: false, message: `issue ${issue} lists no artifact named ${asset.filename} after creating it` };
        found.push(match);
    }
    return { ok: true, found };
}

/** Create the artifacts the issue's body references, then edit the body once to point at them. */
export function attachAssets(request: AttachRequest): AttachOutcome {
    const gh: Gh = repoScoped(request.run, request.repo);
    const summary: AttachSummary = { issue: request.issue, attached: [], unreferenced: [], edited: false };
    const fail = (message: string): AttachOutcome => ({ ok: false, problem: "github", message, summary });

    const viewed: RunResult = gh(["issue", "view", request.issue, "--json", "body"]);
    if (viewed.status !== 0) return fail(githubError(viewed, `cannot read issue ${request.issue}`));
    const original: string = (JSON.parse(viewed.stdout) as { body: string }).body;

    const referenced: DeclaredAsset[] = [];
    for (const asset of request.assets) {
        if (bodyReferences(original, asset)) referenced.push(asset);
        else summary.unreferenced.push(asset.declared);
    }
    if (referenced.length === 0) return { ok: true, summary };

    const ensured = ensureArtifacts(gh, request.issue, referenced);
    if (!ensured.ok) return fail(ensured.message);

    let next: string = original;
    referenced.forEach((asset, i) => {
        const match: ListedArtifact = ensured.found[i];
        summary.attached.push({ declared: asset.declared, kind: asset.kind, name: match.name, url: match.url });
        next = rewriteAssetPath(next, asset, match.url);
    });

    const scratch: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-assets-"));
    const bodyFile: string = path.join(scratch, "body.md");
    fs.writeFileSync(bodyFile, next);
    const edited: RunResult = gh(["issue", "edit", request.issue, "--body-file", bodyFile]);
    fs.rmSync(scratch, { recursive: true, force: true });
    if (edited.status !== 0) return fail(githubError(edited, `cannot edit the body of issue ${request.issue}`));
    summary.edited = true;
    return { ok: true, summary };
}

export type AddOutcome = { ok: true; artifact: AttachedArtifact } | { ok: false; message: string };

/**
 * Put one file on an issue as an artifact and return its address, leaving the issue body untouched —
 * for a page referenced from a comment, where the body is hashed and must not change.
 */
export function addArtifact(request: { issue: string; repo: string | null; asset: DeclaredAsset; run: GhRunner }): AddOutcome {
    const ensured = ensureArtifacts(repoScoped(request.run, request.repo), request.issue, [request.asset]);
    if (!ensured.ok) return ensured;
    const match: ListedArtifact = ensured.found[0];
    return { ok: true, artifact: { declared: request.asset.declared, kind: request.asset.kind, name: match.name, url: match.url } };
}
