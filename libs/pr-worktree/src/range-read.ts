/**
 * Read a merged PR's trunk-permanent range without touching the worktree lifecycle.
 *
 * The close flow gets its range as a side effect of checking out a worktree, because close
 * needs the worktree anyway. The fix lane needs only the range: it commits nothing, so a
 * worktree would be a checkout created and destroyed for one JSON object. This read reuses
 * the same role gate, the same PR lookup and the same merge-safe derivation — a second range
 * derivation is exactly the subtle rule that would end up wrong in one of its two copies.
 *
 * The derivation runs in the checkout itself rather than a worktree. Both share one object
 * store, so the fetched PR head that disambiguates a squash from a rebase is reachable either
 * way; only the working tree differs, and the derivation reads no working tree.
 *
 * The landed-change lanes run from the hub, and in a workspace almost every pull request they
 * record lives in a member. So the reference may name a declared member, as `owner/repo#N` or a
 * pull-request URL: the member checkout is resolved from the hub's manifest, exactly as the
 * analyze mode and `stories` resolve it, and the whole read is rooted there. A reference naming
 * the checkout's own repository reads as a bare number. The role gate still runs first, so the
 * read refuses inside a member checkout whatever the reference names.
 */

import { canonicalRemote } from "@nexus/workspace/canonical-remote";
import { type PrWorktreeDiagnostic } from "./diagnostic.js";
import { resolveRole } from "./identity.js";
import { parsePrReference, prRepoOnForge, resolveAnalyzeTarget } from "./member-target.js";
import { resolvePr } from "./pr.js";
import { deriveRange, type Range } from "./range.js";
import { type Runner, git } from "./run.js";

export interface RepoRange extends Range {
    /** Normalized host/owner/repo identity, as the close record's `range:` carries it. */
    repo: string;
}

export type ReadRangeResult =
    /**
     * `checkout` is the checkout the range was read in — a member's, when the reference named one.
     * Its commits live only there, so a caller's trunk check and diff must run there too.
     */
    | { ok: true; range: RepoRange; checkout: string }
    | { ok: false; error: PrWorktreeDiagnostic };

/**
 * Fetch the PR head into the shared object store so the range derivation can verify against it.
 * Best-effort by contract: a deleted branch leaves it undefined, and the derivation then refuses
 * the ambiguous case rather than guessing.
 *
 * The ref is fetched from the canonical remote — `upstream` when declared, else `origin` — the
 * same remote `openAnalyzeWorktree` uses. In a fork checkout `origin` has no `pull/<N>/head` at
 * all, so reading it there would silently downgrade every range to the ambiguous case.
 */
export function fetchPrHead(run: Runner, repoRoot: string, prNumber: number): string | undefined {
    const remote = canonicalRemote(run, repoRoot);
    const fetched = run("git", ["fetch", remote, `pull/${prNumber}/head`], { cwd: repoRoot });
    if (fetched.status !== 0) return undefined;
    return git(run, repoRoot, "rev-parse", "--verify", "FETCH_HEAD") ?? undefined;
}

export function readRange(run: Runner, startDir: string, prRef: number | string): ReadRangeResult {
    const role = resolveRole(startDir, run);
    if (!role.ok) return { ok: false, error: role.error };

    const ref = parsePrReference(String(prRef));
    if (ref === null) {
        return {
            ok: false,
            error: {
                problem: "malformed-pr-reference",
                message: `'${prRef}' is not a recognized PR reference; expected a bare number, 'owner/repo#N', or a pull-request URL.`,
            },
        };
    }

    let { repoRoot, repoIdentity } = role.resolved;
    const own = repoIdentity.toLowerCase();
    if (ref.repo !== null && prRepoOnForge(ref, own)?.toLowerCase() !== own) {
        const target = resolveAnalyzeTarget(startDir, run, String(prRef));
        if (!target.ok) return { ok: false, error: target.error };
        ({ repoRoot, repoIdentity } = target.target);
    }

    const pr = resolvePr(run, repoRoot, ref.number, { requireMerged: true });
    if (!pr.ok) return { ok: false, error: pr.error };

    const prHead: string | undefined = fetchPrHead(run, repoRoot, ref.number);
    const derived = deriveRange(run, repoRoot, pr.pr, { verifyAgainstPrHead: prHead });
    if (!derived.ok) return { ok: false, error: derived.error };

    return { ok: true, range: { repo: repoIdentity, base: derived.range.base, head: derived.range.head }, checkout: repoRoot };
}
