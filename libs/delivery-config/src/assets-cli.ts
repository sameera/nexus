/**
 * The `assets` capability — issue assets as GitHub's native issue artifacts, as a command line.
 *
 * A filing stage checks its assets before drafting and attaches them after filing by asking here,
 * never by calling `gh issue artifact` itself, so the reference form stays in one place.
 */

import { cliGhRunner } from "./config-cli.js";
import { type GhRunner } from "./gh.js";
import { type ToolkitIo } from "./io.js";
import { type AddOutcome, addArtifact, type AssetListCheck, artifactsAvailable, attachAssets, type AttachOutcome, checkAssetList } from "./issue-artifacts.js";

const PROGRAM = "nexus assets";

/** The subverbs this capability dispatches; the executable's registry reads the same list. */
export const ASSETS_SUBVERBS: readonly string[] = ["check", "attach", "add"];

export function assetsUsage(): string {
    return [
        `usage: ${PROGRAM} <command> [args...]`,
        "",
        "commands:",
        "  check --asset <path>...   The intake step: every path exists, no two share a file name, each is a",
        "                            file an issue artifact can carry, and gh offers issue artifacts.",
        "                            Prints one JSON object. Creates nothing.",
        "  attach --issue <n> --asset <path>... [--repo <owner/repo>]",
        "                            After filing: create one issue artifact per asset the issue's body",
        "                            references, then edit the body once so each local path becomes the",
        "                            artifact's address. Prints a summary.",
        "  add --issue <n> --file <path> [--repo <owner/repo>]",
        "                            Put one file on the issue as an artifact and print its address as JSON.",
        "                            Leaves the issue body untouched.",
    ].join("\n");
}

function takeOption(args: string[], flag: string): { value: string | null; rest: string[] } {
    const at: number = args.indexOf(flag);
    if (at === -1) return { value: null, rest: args };
    return { value: args[at + 1] ?? "", rest: [...args.slice(0, at), ...args.slice(at + 2)] };
}

function takeAll(args: string[], flag: string): { values: string[]; rest: string[] } {
    const values: string[] = [];
    const rest: string[] = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === flag) {
            if (args[i + 1] !== undefined) values.push(args[++i]);
        } else rest.push(args[i]);
    }
    return { values, rest };
}

function usageError(io: ToolkitIo, message: string): number {
    io.stderr(assetsUsage());
    io.stderr(`${PROGRAM}: ${message}`);
    return 2;
}

/** `assets check --asset <path>...` — the intake step, before the draft is written. */
export function runAssetsCheck(args: string[], io: ToolkitIo, run: GhRunner = cliGhRunner): number {
    const { values: declared, rest } = takeAll(args, "--asset");
    if (rest.length > 0) return usageError(io, `check: unexpected argument '${rest[0]}'`);
    if (declared.length === 0) return usageError(io, "check requires at least one --asset <path>");
    const list: AssetListCheck = checkAssetList(declared, io.cwd);
    if (!list.ok) {
        io.stderr(`assets ${list.problem}: ${list.message}`);
        return 1;
    }
    const available = artifactsAvailable(run);
    if (!available.ok) {
        io.stderr(`assets artifacts-unavailable: ${available.message}`);
        return 1;
    }
    const assets = list.assets.map((asset) => ({ path: asset.declared, filename: asset.filename, kind: asset.kind }));
    io.stdout(JSON.stringify({ state: "available", assets }));
    return 0;
}

/** `assets attach --issue <n> --asset <path>... [--repo <owner/repo>]` — the post-filing step. */
export function runAssetsAttach(args: string[], io: ToolkitIo, run: GhRunner = cliGhRunner): number {
    const { value: issue, rest: afterIssue } = takeOption(args, "--issue");
    const { value: repo, rest: afterRepo } = takeOption(afterIssue, "--repo");
    const { values: declared, rest } = takeAll(afterRepo, "--asset");
    if (rest.length > 0) return usageError(io, `attach: unexpected argument '${rest[0]}'`);
    if (!issue || !/^#?\d+$/.test(issue)) return usageError(io, "attach requires --issue <number>");
    if (declared.length === 0) return usageError(io, "attach requires at least one --asset <path>");
    const list: AssetListCheck = checkAssetList(declared, io.cwd);
    if (!list.ok) {
        io.stderr(`assets ${list.problem}: ${list.message}`);
        return 1;
    }
    const outcome: AttachOutcome = attachAssets({ issue: issue.replace(/^#/, ""), repo: repo || null, assets: list.assets, run });
    if (!outcome.ok) {
        io.stderr(`assets ${outcome.problem}: ${outcome.message}`);
        io.stderr("  the issue body was left as filed; re-run the same command once the cause is fixed — artifacts already created are reused");
        return 1;
    }
    for (const unreferenced of outcome.summary.unreferenced) {
        io.stderr(`assets unreferenced: ${unreferenced} is declared but issue ${outcome.summary.issue} never mentions it — not attached`);
    }
    io.stdout(JSON.stringify(outcome.summary));
    return 0;
}

/** `assets add --issue <n> --file <path> [--repo <owner/repo>]` — one artifact, body untouched. */
export function runAssetsAdd(args: string[], io: ToolkitIo, run: GhRunner = cliGhRunner): number {
    const { value: issue, rest: afterIssue } = takeOption(args, "--issue");
    const { value: repo, rest: afterRepo } = takeOption(afterIssue, "--repo");
    const { value: file, rest } = takeOption(afterRepo, "--file");
    if (rest.length > 0) return usageError(io, `add: unexpected argument '${rest[0]}'`);
    if (!issue || !/^#?\d+$/.test(issue)) return usageError(io, "add requires --issue <number>");
    if (!file) return usageError(io, "add requires --file <path>");
    const list: AssetListCheck = checkAssetList([file], io.cwd);
    if (!list.ok) {
        io.stderr(`assets ${list.problem}: ${list.message}`);
        return 1;
    }
    const outcome: AddOutcome = addArtifact({ issue: issue.replace(/^#/, ""), repo: repo || null, asset: list.assets[0], run });
    if (!outcome.ok) {
        io.stderr(`assets github: ${outcome.message}`);
        return 1;
    }
    io.stdout(JSON.stringify(outcome.artifact));
    return 0;
}

export const ASSETS_COMMANDS: Record<string, (args: string[], io: ToolkitIo, run: GhRunner) => number> = {
    check: runAssetsCheck,
    attach: runAssetsAttach,
    add: runAssetsAdd,
};

export function runAssets(args: string[], io: ToolkitIo, run: GhRunner = cliGhRunner): number {
    if (args.length === 0) return usageError(io, "a command is required");
    if (args[0] === "-h" || args[0] === "--help") {
        io.stdout(assetsUsage());
        return 0;
    }
    const command = ASSETS_COMMANDS[args[0]];
    if (command === undefined) return usageError(io, `unknown command '${args[0]}'`);
    return command(args.slice(1), io, run);
}

