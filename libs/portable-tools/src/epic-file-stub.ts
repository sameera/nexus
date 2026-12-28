/**
 * The deferral stub `nexus epic-file` files for the asked-for stories the reviewer left out
 * (decision record #1395, D11): one unplanned epic in the shape the stage's decomposition gives a
 * stub, filed after every story, and none for a stub whose own deferral counted one story.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { resolveEpicConfig, type EpicConfig } from "@nexus/delivery-config/epic-filer/configure";
import { parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { type RunResult } from "@nexus/delivery-config/gh";
import { resolveKeyFromLayers } from "@nexus/delivery-config/resolve";
import { normalizeRef } from "@nexus/delivery-config/story-filer/frontmatter";
import { ledgerPathFor, loadLedger } from "@nexus/delivery-config/story-filer/ledger";
import { runCreateStory } from "@nexus/delivery-config/story-filer/run";
import { rewriteStoryRefs } from "@nexus/delivery-config/story-filer/rewrite";
import { survivingTokens } from "@nexus/scope-razor/labels";
import { type Target } from "./epic-file-github.js";
import { type SurroundTarget } from "./epic-file-surround.js";

const STUB_REF = "STUB-DEFERRED";

/** What the caller's file says about the stub. */
export interface StubInput {
    line: string;
    estimate: string;
}

/** The stub this run owes, fixed with the rest of the approved content. */
export interface DeferralStub extends StubInput {
    title: string;
    stories: string[];
}

export interface StubCheck {
    missing: string[];
    refusals: string[];
}

/** Whether `text` is one line of prose, with nothing in it that must not reach an issue. */
export function isOneLineOfProse(text: string): boolean {
    return !(
        /[\r\n]/.test(text) ||
        /^([-*+#>|]|\d+\.)\s/.test(text) ||
        survivingTokens(text).length > 0 ||
        rewriteStoryRefs(text, new Map())[1].length > 0
    );
}

/** Every reason the caller's line and estimate cannot make a stub body. */
export function checkStubInput(input: StubInput): StubCheck {
    const check: StubCheck = { missing: [], refusals: [] };
    if (input.line === "") check.missing.push("'stub.line', what the deferred stories leave unbuilt, in the inputs file");
    if (input.estimate === "") check.missing.push("'stub.estimate', S or M, in the inputs file");
    else if (input.estimate !== "S" && input.estimate !== "M") check.refusals.push(`'stub.estimate' must be S or M, not '${input.estimate}'`);
    if (!isOneLineOfProse(input.line)) check.refusals.push("'stub.line' must be one line of prose, with no list mark, drafting mark or story reference");
    return check;
}

/**
 * Whether the deferral the stub `number` came from counted one story, or null when it cannot be read.
 * Read before the promotion replaces the stub's text.
 */
export function deferralFloor(target: Target, number: string): boolean | null {
    const repo = `${target.repo.owner}/${target.repo.name}`;
    const read: RunResult = target.gh(["issue", "view", number, "-R", repo, "--json", "body", "--jq", ".body"]);
    if (read.status !== 0) return null;
    const meta: string = /^## Meta[ \t]*\r?$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(read.stdout)?.[1] ?? "";
    return /^[ \t]*[-*][ \t]+\*\*deferred:\*\*[ \t]*1 story[ \t]*\r?$/m.test(meta);
}

function workItem(target: Target, stub: DeferralStub, filing: string, epic: string): string {
    const frontmatter: Record<string, string> = parseDraft(filing).frontmatter;
    const feature: string = (frontmatter["feature_path"] ?? "").trim();
    const issue: string = (frontmatter["feature_issue"] ?? "").trim();
    const unplanned: string = resolveKeyFromLayers(target.layers, "unplanned-label") ?? "";
    const count: number = stub.stories.length;
    return [
        "---",
        `ref: "${STUB_REF}"`,
        `title: "${stub.title}"`,
        `labels: [${unplanned}]`,
        ...(issue === "" ? [] : [`feature_issue: "${issue}"`]),
        "---",
        "",
        stub.line,
        "",
        "## Meta",
        "",
        ...(feature === "" ? [] : [`- **feature:** ${feature}`]),
        ...(issue === "" ? [] : [`- **feature issue:** ${issue}`]),
        `- **estimate:** ${stub.estimate}`,
        `- **candidate stories:** ${stub.stories.join("; ")}`,
        `- **source:** deferred from #${epic} (${new Date().toISOString().slice(0, 10)})`,
        `- **deferred:** ${count} ${count === 1 ? "story" : "stories"}`,
        "",
    ].join("\n");
}

export interface StubFiling {
    /** The number, or null when the stub could not be filed. */
    number: string | null;
    created: boolean;
}

const stubFolder = (runDir: string): string => path.join(runDir, "stub");

/** The stub's number on its own ledger, which holds it before the draft does, or null. */
export function filedStub(target: Pick<SurroundTarget, "runDir" | "child">): string | null {
    return loadLedger(ledgerPathFor(stubFolder(target.runDir)), target.child)[normalizeRef(STUB_REF)]?.number ?? null;
}

/** File the stub in its own batch, classified as an epic, unless its ledger already holds it. */
export function fileStub(target: SurroundTarget, stub: DeferralStub, filing: string, epic: string): StubFiling {
    const earlier: string | null = filedStub(target);
    if (earlier !== null) return { number: earlier, created: false };

    const folder: string = stubFolder(target.runDir);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `STORY-${STUB_REF}.md`), workItem(target, stub, filing, epic));
    const config: EpicConfig = resolveEpicConfig(target.layers, {});
    const marker: [string, string][] = [
        ["--classification-label", config.epicLabel],
        // Given empty as well: without the option the filer falls back to the story type.
        ["--classification-type", config.issueType ?? ""],
    ];
    runCreateStory(
        [folder, "--root", target.root, "--keep-manifest", "--issues-repo", `${target.repo.owner}/${target.repo.name}`, ...marker.flat()],
        target.child,
        target.env.filer,
    );
    const number: string | null = filedStub(target);
    return { number, created: number !== null };
}
