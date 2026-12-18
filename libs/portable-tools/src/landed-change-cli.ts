/**
 * `nexus landed-change` — the readable face of the feature recorder (epic #1192, decision record
 * #1197, D2). `/nxs.distill` calls it once per drained fix or intake entry: with `--check` before
 * its checkpoint, to show where each change will be recorded, then without it, on the distill
 * branch. Every outcome of a readable entry exits 0, so a feature that cannot be matched never
 * stops a drain.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { type Runner, defaultRunner } from "@nexus/workspace/run";
import { canonicalRepoRef } from "@nexus/workspace/canonical-remote";
import { type HomeRepo, recordLandedChange } from "./landed-change.js";
import { postLandedChange } from "./landed-change-issue.js";

export const LANDED_CHANGE_SUBVERBS: readonly string[] = ["record", "post"];

export const LANDED_CHANGE_USAGE: string = [
    "  nexus landed-change record --entry <entry-dir|epic.md> [--repo <owner/name>] [--check]",
    "      Record one drained fix or intake change on the feature page its entry names. Adds one",
    "      line under `## Changes` with the change's title and a link to the reference the entry",
    "      recorded, unless that reference is already listed there. Prints { outcome, entry,",
    "      feature, page, key, line, reason }: outcome is none (the entry names no feature),",
    "      will-record (--check), recorded, already-there or not-recorded (no page matches, more",
    "      than one does, or features are issues). A page is never created. --repo is the",
    "      repository a bare #<n> reference belongs to; it defaults to the epic repository, then to the checkout's own remote.",
    "      Exits 0 for every outcome of a readable entry, 2 for a usage error.",
    "  nexus landed-change post --entry <entry-dir|epic.md> [--repo <owner/name>] [--check]",
    "      With features as GitHub issues, show one drained change on the feature issue its entry",
    "      names, as one comment with the change's title and a link to the reference the entry",
    "      recorded. The issue's text and state are never changed, and a feature that is not a",
    "      listed feature of the epic repository is never commented on. Call it once the",
    "      distillation PR is open; --check looks everything up and posts nothing. Safe to repeat:",
    "      a change already shown is not posted again, and nothing is posted when the issue's",
    "      comments cannot all be read. Prints { outcome, entry, feature, issue, key, reason }:",
    "      outcome is none, will-record (--check), recorded, already-there or not-recorded.",
    "      Exits 0 for every outcome of a readable entry, 2 for a usage error.",
].join("\n");

interface LandedChangeIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

function checkoutRoot(cwd: string): string {
    for (let dir: string = path.resolve(cwd); ; dir = path.dirname(dir)) {
        if (fs.existsSync(path.join(dir, ".git"))) return dir;
        if (path.dirname(dir) === dir) return path.resolve(cwd);
    }
}

function homeRepo(declared: string): HomeRepo {
    const parts: string[] = declared.trim().replace(/\.git$/, "").split("/").filter((p) => p !== "");
    return parts.length >= 2 ? { owner: parts[parts.length - 2], name: parts[parts.length - 1] } : { owner: "", name: "" };
}

/**
 * The repository a bare `#<n>` belongs to: `--repo`, else the declared epic repository, else the
 * checkout's own remote, read from git so the docs tree still makes no GitHub call. Empty when none
 * names one, which makes a bare reference not recorded rather than a broken link.
 */
function resolveHome(root: string, flag: string | undefined, run: Runner): HomeRepo {
    const declared: string = flag ?? resolvePublishingKey(root, "epic-repo");
    if (declared.trim() !== "") return homeRepo(declared);
    return homeRepo(canonicalRepoRef(run, root) ?? "");
}

export function runLandedChange(argv: string[], io: LandedChangeIo, run: Runner = defaultRunner): Promise<number> {
    const usage = (): Promise<number> => {
        io.stderr(`usage:\n${LANDED_CHANGE_USAGE}`);
        return Promise.resolve(2);
    };
    if (argv[0] !== "record" && argv[0] !== "post") return usage();
    const flags: Map<string, string> = new Map();
    for (let i = 1; i < argv.length; i++) {
        if (argv[i] === "--check") {
            flags.set("check", "true");
            continue;
        }
        const value: string | undefined = argv[i + 1];
        if (!argv[i].startsWith("--") || value === undefined || value === "") return usage();
        flags.set(argv[i].slice(2), value);
        i += 1;
    }
    const entry: string | undefined = flags.get("entry");
    if (entry === undefined) return usage();
    const root: string = checkoutRoot(io.cwd);
    const home: HomeRepo = resolveHome(root, flags.get("repo"), run);
    const input = { root, entryDir: path.resolve(io.cwd, entry), home, write: flags.get("check") === undefined };
    const result = argv[0] === "post" ? postLandedChange({ ...input, run }) : recordLandedChange(input);
    io.stdout(JSON.stringify(result));
    return Promise.resolve(0);
}
