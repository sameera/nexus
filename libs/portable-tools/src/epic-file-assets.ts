/**
 * The declared assets of an epic draft in `nexus epic-file`. Every asset a body names is published
 * into the team's asset store before the first issue is created, so each issue is filed with its
 * final, commit-pinned references. The filing record keeps the bodies as approved, with the local
 * paths, beside what each path was published as; the filed text is made from the two.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { featureFolder, oversize, pinnedUrl, publishAsset, storePath, type PublishedAsset, type PublishResult } from "@nexus/delivery-config/asset-publish";
import { assetReference, isHtmlAsset, unrenderableName, type AssetReference } from "@nexus/delivery-config/asset-reference";
import { bodyReferences, checkAssetList, rewriteAssetPath, type AssetListCheck, type DeclaredAsset } from "@nexus/delivery-config/asset-rewrite";
import { ASSET_RENDERER_KEY, resolveAssetRenderer, resolveAssetSizeCap, resolveAssetStore, type AssetStore } from "@nexus/delivery-config/asset-store";
import { UNSUPPORTED_MESSAGE } from "@nexus/delivery-config/assets-cli";
import { deriveFiledBody, parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { type RunResult } from "@nexus/delivery-config/gh";
import { rewriteStoryRefs } from "@nexus/delivery-config/story-filer/rewrite";
import { survivingTokens } from "@nexus/scope-razor/labels";
import { type Refusal } from "./epic-file-draft.js";
import { type Target } from "./epic-file-github.js";
import { saveRecord, type FilingRecord, type RecordedAsset, type RecordedStory } from "./epic-file-record.js";
import { type SurroundTarget } from "./epic-file-surround.js";

export interface AssetResult {
    path: string;
    issue: string | null;
    url: string | null;
    state: "published" | "filed-earlier" | "not-named" | "pending";
}

const slugOf = (target: Target): string => `${target.repo.owner}/${target.repo.name}`;

/** The assets `assets.json` in the run folder declares, or why they cannot be published. */
export function declaredAssets(root: string, runDir: string): string[] | string {
    const file: string = path.join(runDir, "assets.json");
    if (!fs.existsSync(file)) return [];
    let declared: string[];
    try {
        declared = (JSON.parse(fs.readFileSync(file, "utf8")) as { assets: { path: string }[] }).assets.map((asset) => asset.path);
    } catch {
        return "assets.json cannot be read";
    }
    const list: AssetListCheck = checkAssetList(declared, root);
    return list.ok ? declared : list.message;
}

export const names = (body: string, declared: string): boolean => bodyReferences(body, { declared });

/** Where this checkout publishes, as its settings say. */
interface Destination {
    store: AssetStore;
    sizeCap: number;
    renderer: string | null;
}

/** The destination, why its settings cannot be used, or null when the repository declares no store. */
function destinationOf(root: string): Destination | string | null {
    const renderer = resolveAssetRenderer(root);
    if (renderer.kind === "malformed") return renderer.message;
    const store = resolveAssetStore(root);
    if (store.kind === "malformed") return store.message;
    const cap = resolveAssetSizeCap(root);
    if (cap.kind === "malformed") return cap.message;
    if (store.kind === "unsupported") return null;
    return { store: store.store, sizeCap: cap.bytes, renderer: renderer.kind === "declared" ? renderer.template : null };
}

const folderOf = (filing: string): string => featureFolder(parseDraft(filing).frontmatter["feature_path"] ?? "");

type References = [declared: string, reference: AssetReference][];

const rewriteAll = (text: string, references: References): string =>
    references.reduce((next: string, [declared, reference]) => rewriteAssetPath(next, { declared }, reference), text);

/** The draft to file with its references in place. Its frontmatter is data, so it is never rewritten. */
function rewriteFiling(filing: string, references: References): string {
    const { body } = parseDraft(filing);
    return filing.slice(0, filing.length - body.length) + rewriteAll(body, references);
}

const referencesOf = (record: FilingRecord): References =>
    Object.entries(record.published).map(([declared, asset]: [string, RecordedAsset]) => [declared, asset.reference]);

/** The epic draft as it is filed. */
export const filedDraft = (record: FilingRecord): string => rewriteFiling(record.filing, referencesOf(record));

/** A story's body as it is filed. */
export const filedStoryBody = (record: FilingRecord, body: string): string => rewriteAll(body, referencesOf(record));

export interface AssetCheck {
    refusals: Refusal[];
    missing: string[];
    warnings: string[];
}

/** Everything that would keep an asset from being published or a local path in an issue, found by reading only. */
export function checkAssets(root: string, declared: string[], filing: string, stories: { title: string; body: string }[], refs: Map<string, string>): AssetCheck {
    const check: AssetCheck = { refusals: [], missing: [], warnings: [] };
    if (declared.length === 0) return check;
    const destination: Destination | string | null = destinationOf(root);
    if (typeof destination === "string") return { ...check, refusals: [{ reason: destination }] };

    const bodies: [name: string, text: string, rewritten: (references: References) => string][] = [
        ["epic", deriveFiledBody(filing), (references) => deriveFiledBody(rewriteFiling(filing, references))],
        ...stories.map((story): (typeof bodies)[number] => [story.title, story.body, (references) => rewriteAll(story.body, references)]),
    ];
    if (destination === null) {
        check.warnings.push(UNSUPPORTED_MESSAGE);
        for (const [body, text] of bodies) {
            for (const asset of declared.filter((one: string) => names(text, one))) {
                check.refusals.push({ body, reason: `it names the asset ${asset}, but ${UNSUPPORTED_MESSAGE}; declare one or take the path out` });
            }
        }
        return check;
    }

    const named: string[] = declared.filter((asset: string) => bodies.some(([, text]) => names(text, asset)));
    const folder: string = folderOf(filing);
    if (named.length > 0 && folder === "") check.missing.push("the 'feature_path' in the draft's frontmatter, for the folder the assets are published under");
    const references: References = named.map((asset: string) => {
        const file: string = path.resolve(root, asset);
        const tooLarge: string | null = oversize(asset, fs.statSync(file).size, destination.sizeCap);
        const unrenderable: string | null = unrenderableName(path.basename(file), destination.renderer);
        if (unrenderable !== null) check.refusals.push({ reason: unrenderable });
        if (tooLarge !== null) check.refusals.push({ reason: tooLarge });
        // The address as it will read, but for the commit.
        const commit: string = "0".repeat(40);
        const target: string = storePath(folder, path.basename(file));
        const reference = assetReference({ path: target, commit, url: pinnedUrl(destination.store, commit, target), filename: path.basename(file) }, destination.renderer);
        const [resolved, unresolved] = rewriteStoryRefs(reference.url, refs);
        if (resolved !== reference.url || unresolved.length > 0) {
            check.refusals.push({ reason: `the published address of the asset ${asset} would hold what reads as a reference to a story of this batch; rename the file or the feature folder` });
        }
        return [asset, reference];
    });
    for (const [body, text, rewritten] of bodies) {
        for (const found of survivingTokens(rewritten(references), named).filter((token) => token.kind === "asset-path")) {
            const line: string = text.split("\n")[found.line - 1].trim();
            check.refusals.push({ body, line: found.line, reason: `the line '${line}' would keep the local path of the asset ${found.token}; link the path alone, without a fragment` });
        }
    }
    return check;
}

const digestOf = (file: string): string => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const storeName = (store: AssetStore): string => (store.branch === null ? store.repo : `${store.repo}@${store.branch}`);

/**
 * What an earlier call published that this draft can still use: the same bytes, at the same place in
 * the same store. The reference is made again, so a renderer configured since then counts.
 */
export function stillPublished(root: string, declared: string[], filing: string, earlier: Record<string, RecordedAsset>): Record<string, RecordedAsset> {
    const destination: Destination | string | null = destinationOf(root);
    if (destination === null || typeof destination === "string") return {};
    const kept: Record<string, RecordedAsset> = {};
    for (const asset of declared) {
        const found: RecordedAsset | undefined = earlier[asset];
        const file: string = path.resolve(root, asset);
        if (found === undefined || found.store !== storeName(destination.store) || found.asset.path !== storePath(folderOf(filing), path.basename(file))) continue;
        if (found.sha256 === digestOf(file)) kept[asset] = { ...found, reference: assetReference(found.asset, destination.renderer) };
    }
    return kept;
}

/** Each body as approved, with its issue number once it has one. */
function approvedBodies(record: FilingRecord, epic: string | null, stories: Map<string, string>): [string | null, string][] {
    return [
        [epic, deriveFiledBody(record.filing)],
        ...record.stories.map((story: RecordedStory): [string | null, string] => [stories.get(story.title) ?? null, story.body]),
    ];
}

/** The steps that remain for the assets. An issue that exists before its asset is published may hold any reference. */
export function assetSteps(record: FilingRecord, epic: string | null, stories: Map<string, string>): string[] {
    const bodies = approvedBodies(record, epic, stories);
    const owed: string[] = record.assets.filter((asset: string) => record.published[asset] === undefined);
    const toPublish: string[] = owed.filter((asset: string) => bodies.some(([issue, body]) => issue === null && names(body, asset)));
    const toCheck: string[] = bodies.flatMap(([issue, body]) => (issue !== null && owed.some((asset: string) => names(body, asset)) ? [`#${issue}`] : []));
    return [
        ...(toPublish.length === 0 ? [] : [`publish the declared assets: ${toPublish.join("; ")}`]),
        ...(toCheck.length === 0 ? [] : [`check whether the body of ${toCheck.join(", ")} still names a local asset path`]),
    ];
}

/** Publish `owed` one by one, each recorded at once. Returns why one could not be published, or null. */
function publishOwed(target: SurroundTarget, record: FilingRecord, owed: string[], warnings: string[]): string | null {
    if (owed.length === 0) return null;
    const destination: Destination | string | null = destinationOf(target.root);
    if (destination === null) return UNSUPPORTED_MESSAGE;
    if (typeof destination === "string") return destination;
    const feature: string = folderOf(record.filing);
    if (feature === "") return "the draft names no feature_path, so the assets have no folder in the store";
    const list: AssetListCheck = checkAssetList(owed, target.root);
    if (!list.ok) return list.message;
    for (const { declared, file } of list.assets) {
        const result: PublishResult = publishAsset({ file, feature, store: destination.store, sizeCap: destination.sizeCap, run: target.gh });
        if (!result.ok) return `${declared} was not published: ${result.message}`;
        const asset: PublishedAsset = result.asset;
        record.published[declared] = { store: storeName(destination.store), sha256: digestOf(file), asset, reference: assetReference(asset, destination.renderer) };
        saveRecord(target.runDir, record);
    }
    const pages: string = list.assets.filter((asset: DeclaredAsset) => isHtmlAsset(asset.filename)).map((asset: DeclaredAsset) => asset.filename).join(", ");
    if (pages !== "" && destination.renderer === null) warnings.push(`no ${ASSET_RENDERER_KEY} is configured, so the issues link to the source of: ${pages}`);
    else if (pages !== "") target.child.stderr(`assets renderer: HTML references were built from ${ASSET_RENDERER_KEY} '${destination.renderer}' for: ${pages}`);
    return null;
}

function editBody(target: Target, issue: string, body: string): boolean {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-assets-"));
    try {
        const file: string = path.join(dir, "body.md");
        fs.writeFileSync(file, body);
        return target.gh(["issue", "edit", issue, "--body-file", file, "--repo", slugOf(target)]).status === 0;
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

export interface AssetStep {
    /** Why no issue may be filed yet, or null. */
    problem: string | null;
    /** `<issue>:<path>` of each issue filed before this command published, whose body holds another reference. */
    elsewhere: Set<string>;
}

/**
 * Publish every asset that a body still to be filed names. An issue filed before anything was
 * published, by the stage's own steps or by an earlier release, is read instead: a local path still
 * in it is published and replaced, and any other reference is left as it is.
 */
export function publishAssets(target: SurroundTarget, record: FilingRecord, epic: string | null, stories: Map<string, string>, warnings: string[]): AssetStep {
    const elsewhere: Set<string> = new Set();
    const naming = approvedBodies(record, epic, stories).filter(([, body]) => record.assets.some((asset: string) => names(body, asset)));
    if (naming.length === 0) return { problem: null, elsewhere };
    record.filedBefore ??= [epic, ...stories.values()].filter((issue: string | null) => issue !== null);
    const live: Map<string, string> = new Map();
    for (const [issue] of naming) {
        if (issue === null || !record.filedBefore.includes(issue)) continue;
        const viewed: RunResult = target.gh(["issue", "view", issue, "--json", "body", "--repo", slugOf(target)]);
        if (viewed.status !== 0) return { problem: `the body of #${issue} could not be read, to tell whether it names a local asset path`, elsewhere };
        live.set(issue, (JSON.parse(viewed.stdout) as { body: string }).body);
    }
    const probe: AssetReference = { kind: "file", url: "", markdown: "" };
    const holdsPath = (text: string, declared: string): boolean => rewriteAssetPath(text, { declared }, probe) !== text;
    const toFill: string[] = [...naming.flatMap(([issue, body]) => (issue === null ? [body] : [])), ...live.values()];
    const owed: string[] = record.assets.filter((asset: string) => record.published[asset] === undefined && toFill.some((text: string) => holdsPath(text, asset)));
    const problem: string | null = publishOwed(target, record, owed, warnings);
    if (problem !== null) return { problem, elsewhere };
    for (const [issue, text] of live) {
        const next: string = filedStoryBody(record, text);
        if (next !== text && !editBody(target, issue, next)) return { problem: `the local asset paths in the body of #${issue} could not be replaced`, elsewhere };
        for (const asset of record.assets) {
            const published: RecordedAsset | undefined = record.published[asset];
            if (published === undefined || !next.includes(published.reference.url)) elsewhere.add(`${issue}:${asset}`);
        }
    }
    return { problem: null, elsewhere };
}

/** Say of every declared asset which issues name it and what it was published as. */
export function reportAssets(record: FilingRecord, epic: string | null, stories: Map<string, string>, elsewhere: Set<string>): AssetResult[] {
    const bodies = approvedBodies(record, epic, stories);
    return record.assets.flatMap((asset: string): AssetResult[] => {
        const naming = bodies.filter(([, body]) => names(body, asset));
        if (naming.length === 0) return [{ path: asset, issue: null, url: null, state: "not-named" }];
        return naming.map(([issue]): AssetResult => {
            const at: string | null = issue === null ? null : `#${issue}`;
            if (elsewhere.has(`${issue}:${asset}`)) return { path: asset, issue: at, url: null, state: "filed-earlier" };
            const url: string | null = record.published[asset]?.reference.url ?? null;
            return { path: asset, issue: at, url, state: url === null ? "pending" : "published" };
        });
    });
}
