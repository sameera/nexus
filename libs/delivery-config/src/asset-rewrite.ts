/**
 * The two steps a filing stage runs around its approval gate (epic #594, story #598; decision
 * record #600).
 *
 * Before the draft: the asset list is checked — every path exists, no two share a file name — the
 * store is resolved and its visibility read once. After approval, on the derived filing body: every
 * asset a body references is published, in the order the lead declared them, and each local path is
 * replaced with the reference its reader can render. A declared file no body mentions is reported
 * and not written, because the store is never pruned. The publish is the first side effect after the
 * gate, and every asset is published before the first body is rewritten, so a permission failure
 * costs orphan files and no half-rewritten body.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { escapeRegExp } from "@nexus/workspace/regexp";
import { publishAsset, type PublishedAsset, type PublishResult } from "./asset-publish.js";
import { type AssetKind, type AssetReference, assetKind, assetReference } from "./asset-reference.js";
import { type AssetStore } from "./asset-store.js";
import { type GhRunner } from "./gh.js";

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
    | { ok: false; problem: "missing-asset" | "duplicate-filename"; message: string };

/** Check the declared list: every path exists, and no two assets share a file name (invariant 11). */
export function checkAssetList(declared: string[], cwd: string): AssetListCheck {
    const assets: DeclaredAsset[] = [];
    const missing: string[] = [];
    for (const token of declared) {
        const file: string = path.resolve(cwd, token);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
            missing.push(token);
            continue;
        }
        const filename: string = path.basename(file);
        assets.push({ declared: token, file, filename, kind: assetKind(filename) });
    }
    if (missing.length > 0) {
        return { ok: false, problem: "missing-asset", message: `asset path not found: ${missing.join(", ")}` };
    }
    const byName: Map<string, string[]> = new Map();
    for (const asset of assets) byName.set(asset.filename, [...(byName.get(asset.filename) ?? []), asset.declared]);
    const clashes: string[] = [...byName.entries()]
        .filter(([, paths]) => paths.length > 1)
        .map(([name, paths]) => `${name} (${paths.join(", ")})`);
    if (clashes.length > 0) {
        return {
            ok: false,
            problem: "duplicate-filename",
            message: `two assets in one run may not share a file name: ${clashes.join("; ")}`,
        };
    }
    return { ok: true, assets };
}


/**
 * The declared path as a whole token: not preceded or followed by another path character, so
 * `assets/flow.png` does not match inside `features/issue-assets/flow.png` — which is exactly what
 * the published address of that very asset looks like. A dot that ends a sentence is not part of the
 * path. The razor's survivor check keeps the same boundary.
 */
export function declaredPathPattern(declared: string): RegExp {
    return new RegExp(`(?<![A-Za-z0-9_./~-])${escapeRegExp(declared)}(?!\\.?[A-Za-z0-9_/-])`, "g");
}

/** Whether `body` refers to the asset by its declared path, matched exactly and as a whole token. */
export function bodyReferences(body: string, asset: Pick<DeclaredAsset, "declared">): boolean {
    return declaredPathPattern(asset.declared).test(body);
}

/**
 * Replace every occurrence of the asset's declared path in `body` with its published reference.
 *
 * A path that is the target of a Markdown image or link keeps its own alt text or link text, and its
 * title, and gets the type-decided address; only a picture stays an inline image, because no other
 * file is an image source. Inside an HTML tag, and as the target of a reference definition, a path
 * becomes the plain address, because Markdown does not work there. A path standing bare in prose
 * becomes the whole reference. The body is read in one pass, so the label of a link and the target
 * of another link are left as written.
 */
export function rewriteAssetPath(body: string, asset: Pick<DeclaredAsset, "declared">, reference: AssetReference): string {
    const path: string = escapeRegExp(asset.declared);
    const target = `(?:<${path}>|${path})(?<title%>\\s+(?:"[^"\\n]*"|'[^'\\n]*'|\\([^)\\n]*\\)))?`;
    const pattern = new RegExp(
        [
            // A link or an image whose target is the asset.
            `(?<bang>!?)(?<label>\\[[^\\[\\]\\n]*\\])\\(${target.replace("%", "1")}\\)`,
            // Any other link, and the outer target of a link around an image.
            `!?\\[[^\\[\\]\\n]*\\]\\([^)\\n]*\\)`,
            `(?<outer>(?<=\\])\\(${target.replace("%", "2")}\\))`,
            `(?<=\\])\\([^)\\n]*\\)`,
            // A link through a reference definition: its label must keep matching the definition.
            `!?\\[[^\\[\\]\\n]*\\]\\[[^\\[\\]\\n]*\\]`,
            `(?<definition>(?<=(?:^|\\n)[ \\t>]*)\\[(?!\\^)[^\\[\\]\\n]+\\]:[ \\t]*)(?:<${path}>|${path}(?!\\.?[A-Za-z0-9_/-]))`,
            `(?<tag><[A-Za-z][A-Za-z0-9-]*\\s[^<>]*>)`,
            `(?<bare>${declaredPathPattern(asset.declared).source})`,
        ].join("|"),
        "g",
    );
    return body.replace(pattern, (match: string, ...rest: unknown[]): string => {
        const found = rest[rest.length - 1] as Record<string, string | undefined>;
        const destination = (title: string | undefined): string => `(${reference.url}${title ?? ""})`;
        if (found["label"] !== undefined) return `${reference.kind === "image" ? found["bang"] : ""}${found["label"]}${destination(found["title1"])}`;
        if (found["definition"] !== undefined) return `${found["definition"]}${reference.url}`;
        if (found["tag"] !== undefined) return match.replace(declaredPathPattern(asset.declared), () => reference.url);
        if (found["outer"] !== undefined) return destination(found["title2"]);
        return found["bare"] === undefined ? match : reference.markdown;
    });
}

export interface RewriteRequest {
    /** The derived filing bodies to rewrite, as file paths. */
    bodies: string[];
    assets: DeclaredAsset[];
    feature: string;
    store: AssetStore;
    sizeCap: number;
    /** The configured HTML renderer template, or null when the team configured none (epic #613). */
    renderer: string | null;
    run: GhRunner;
}

export interface PublishedReference {
    declared: string;
    kind: AssetKind;
    path: string;
    commit: string;
    url: string;
}

export interface RewriteSummary {
    published: PublishedReference[];
    /** Declared assets no body mentions — reported, never written. */
    unreferenced: string[];
    /** The body files whose text changed. */
    rewritten: string[];
}

export type RewriteOutcome =
    | { ok: true; summary: RewriteSummary }
    | { ok: false; problem: "unreadable-body" | "publish"; message: string; summary: RewriteSummary };

/** Publish every referenced asset, then rewrite the bodies. Publishes nothing a body does not mention. */
export function publishAndRewrite(request: RewriteRequest): RewriteOutcome {
    const summary: RewriteSummary = { published: [], unreferenced: [], rewritten: [] };
    const texts: Map<string, string> = new Map();
    for (const body of request.bodies) {
        try {
            texts.set(body, fs.readFileSync(body, "utf8"));
        } catch {
            return { ok: false, problem: "unreadable-body", message: `cannot read body ${body}`, summary };
        }
    }
    const referenced: DeclaredAsset[] = [];
    for (const asset of request.assets) {
        if ([...texts.values()].some((text) => bodyReferences(text, asset))) referenced.push(asset);
        else summary.unreferenced.push(asset.declared);
    }

    const references: Map<string, AssetReference> = new Map();
    for (const asset of referenced) {
        const result: PublishResult = publishAsset({
            file: asset.file,
            feature: request.feature,
            store: request.store,
            sizeCap: request.sizeCap,
            run: request.run,
        });
        if (!result.ok) return { ok: false, problem: "publish", message: result.message, summary };
        const published: PublishedAsset = result.asset;
        const reference: AssetReference = assetReference(published, request.renderer);
        references.set(asset.declared, reference);
        summary.published.push({
            declared: asset.declared,
            kind: reference.kind,
            path: published.path,
            commit: published.commit,
            url: reference.url,
        });
    }

    for (const [body, original] of texts) {
        let next: string = original;
        for (const asset of referenced) next = rewriteAssetPath(next, asset, references.get(asset.declared) as AssetReference);
        if (next === original) continue;
        fs.writeFileSync(body, next);
        summary.rewritten.push(body);
    }
    return { ok: true, summary };
}
