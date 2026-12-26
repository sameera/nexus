import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

/** What a suite run ran on: the commit, and a digest of the uncommitted changes (null when clean). */
export interface CheckoutState {
    commit: string;
    uncommitted: string | null;
}

function git(cwd: string, args: string[]): string {
    const run = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    if (run.status !== 0) {
        throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`);
    }
    return run.stdout;
}

export function checkoutState(checkout: string): CheckoutState {
    const commit: string = git(checkout, ["rev-parse", "HEAD"]).trim();
    const status: string = git(checkout, ["status", "--porcelain", "-z", "--untracked-files=all"]);
    if (status === "") {
        return { commit, uncommitted: null };
    }
    const hash = createHash("sha256").update(status).update(git(checkout, ["diff", "HEAD", "--binary"]));
    for (const file of git(checkout, ["ls-files", "--others", "--exclude-standard", "-z"]).split("\0")) {
        const full: string = path.join(checkout, file);
        if (file !== "" && fs.statSync(full, { throwIfNoEntry: false })?.isFile() === true) {
            hash.update(file).update(fs.readFileSync(full));
        }
    }
    return { commit, uncommitted: hash.digest("hex") };
}
