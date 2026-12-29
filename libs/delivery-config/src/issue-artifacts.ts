/**
 * The address of an HLD page that was posted on a decision record as a GitHub issue artifact.
 * `/nxs.hld` did that from release 1.29 until the asset store came back. Nothing creates an artifact
 * any more; `nexus implement` still reads the pages already filed.
 */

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
