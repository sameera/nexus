/**
 * What the `/nxs.code-review` commands share when they read a pull request: the repository's host
 * and name from `--repo`, the `gh api` call aimed at that host, and the changed lines of each file.
 *
 * "Changed lines" are the head-side lines of the pull request's diff hunks — added lines and the
 * context lines around them — which is where GitHub accepts an inline comment.
 */

import { type Runner } from "@nexus/workspace/run";

export const isPositiveInteger = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
export const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

export type GhRead = { ok: true; stdout: string } | { ok: false; message: string };

export interface ReviewRepo {
    /** `owner/repo`, without the host. */
    slug: string;
    /** Run `gh api` against the repository's host. */
    gh: (...args: string[]) => GhRead;
}

/** The repository `--repo` names, as `owner/repo` or `host/owner/repo`. */
export function reviewRepo(repo: string, cwd: string, run: Runner): ReviewRepo {
    const parts: string[] = repo.trim().split("/");
    const onHost: string[] = parts.length === 3 ? ["--hostname", parts[0]] : [];
    return {
        slug: parts.slice(-2).join("/"),
        gh: (...args) => {
            const r = run("gh", ["api", ...onHost, ...args], { cwd });
            return r.status === 0 ? { ok: true, stdout: r.stdout } : { ok: false, message: (r.stderr || r.stdout).trim() };
        },
    };
}

/** Each line of `gh api --jq` output parsed as one JSON value. */
export function jsonLines<T>(stdout: string): T[] {
    return stdout
        .split("\n")
        .filter((l) => l.trim().length > 0)
        .map((l) => JSON.parse(l) as T);
}

/** A file's head-side lines in a diff. */
export interface DiffLines {
    /** The lines the diff adds. */
    added: Set<number>;
    /** The changed lines: the added lines and the context lines around them. */
    changed: Set<number>;
}

/** The head-side lines of a unified-diff patch's hunks. */
function diffLines(patch: string): DiffLines {
    const lines: DiffLines = { added: new Set<number>(), changed: new Set<number>() };
    let next = 0;
    for (const row of patch.split("\n")) {
        const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(row);
        if (hunk !== null) {
            next = Number(hunk[1]);
            continue;
        }
        if (next === 0 || row.startsWith("-") || row.startsWith("\\")) continue;
        if (row.startsWith("+")) lines.added.add(next);
        lines.changed.add(next);
        next++;
    }
    return lines;
}

/** A file as GitHub's pull-request files and compare endpoints list it. */
export interface DiffFile {
    filename: string;
    patch?: string | null;
}

/** Each file's diff lines. null: GitHub left the file's diff out (too large, or binary), so its lines are unknown. */
export type DiffLinesByFile = Map<string, DiffLines | null>;

export function diffLinesByFile(files: DiffFile[]): DiffLinesByFile {
    return new Map(files.map((f) => [f.filename, f.patch === null || f.patch === undefined ? null : diffLines(f.patch)]));
}

/** The diff lines of every file in a pull request, or the read's failure message. */
export function pullDiffLines(repo: ReviewRepo, pr: number): DiffLinesByFile | string {
    const read = repo.gh("--paginate", `repos/${repo.slug}/pulls/${pr}/files?per_page=100`, "--jq", ".[]");
    return read.ok ? diffLinesByFile(jsonLines<DiffFile>(read.stdout)) : read.message;
}
