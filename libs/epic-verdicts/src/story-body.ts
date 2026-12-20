/**
 * The one read of a story issue's body, and the repository it is read from (issue #1233).
 *
 * Stories are filed into `story-repo`, which may be another repository than the epic's, and either
 * may be written with a host in front, as a URL or with a trailing `.git`. The filing check of a
 * decision record, the verdict step and the check before a verdict is published all judge criterion
 * citations against the live stories, so they read through here: two reads that resolved the
 * repository differently would judge one citation against two issues, or find only one of them.
 */

import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { type Runner } from "@nexus/workspace/run";
import { issuesRepoPath, onIssuesHost } from "./verdict-repos.js";

/**
 * The repository the checkout at `cwd` files its stories into: `story-repo`, else `epic-repo`. Null
 * when neither is declared, and the stories are then in the checkout's own repository.
 */
export function storyRepoAt(cwd: string): string | null {
    return resolvePublishingKey(cwd, "story-repo").trim() || resolvePublishingKey(cwd, "epic-repo").trim() || null;
}

export type StoryBodyRead = { ok: true; body: string } | { ok: false; reason: string };

/**
 * Read one story's body in `storyRepo`, on the host its written form states, or in the checkout's
 * own repository when it is null. An answer that is not an issue is not read, because unread is not
 * "no criteria"; an issue filed with no body reads as an empty one. Reads only.
 */
export function readStoryBody(run: Runner, cwd: string, storyRepo: string | null, story: number): StoryBodyRead {
    const gh: Runner = storyRepo === null ? run : onIssuesHost(run, storyRepo);
    const r = gh("gh", ["api", `repos/${storyRepo === null ? "{owner}/{repo}" : issuesRepoPath(storyRepo)}/issues/${story}`], { cwd });
    if (r.status !== 0) return { ok: false, reason: r.stderr.trim() || "gh gave no reason" };
    let issue: unknown;
    try {
        issue = JSON.parse(r.stdout);
    } catch {
        issue = null;
    }
    if (issue === null || typeof issue !== "object" || Array.isArray(issue)) return { ok: false, reason: "no usable answer from gh" };
    const body: unknown = (issue as Record<string, unknown>)["body"];
    return { ok: true, body: typeof body === "string" ? body : "" };
}
