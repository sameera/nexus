/**
 * `nexus implement` reads the HLD page behind a link on the decision record: a file in the asset
 * store at its pinned commit, or an issue artifact that releases 1.29 to 1.63 posted.
 */

import { describe, expect, it } from "vitest";
import { parsePinnedUrl } from "@nexus/delivery-config/asset-publish";
import { parseArtifactUrl } from "@nexus/delivery-config/issue-artifacts";
import { type Runner } from "@nexus/workspace/run";
import { implementEpicDeps } from "./implement.js";

const SHA = "a".repeat(40);

/** The page reader over a GitHub that answers every call the same way, and the calls it got. */
function reader(answer: { status: number; stdout: string; stderr: string }): { read: ReturnType<typeof implementEpicDeps>["readPage"]; calls: string[][] } {
    const calls: string[][] = [];
    const run: Runner = (command, args) => {
        calls.push([command, ...args]);
        return answer;
    };
    return { read: implementEpicDeps(run).readPage, calls };
}

const page = (url: string) => {
    const address = parsePinnedUrl(url) ?? parseArtifactUrl(url);
    if (address === null) throw new Error(`no page address: ${url}`);
    return address;
};
const STORED = `https://github.com/acme/assets/blob/${SHA}/features/count%20notes/hld.md`;
const ARTIFACT = "https://github.com/acme/app/issues/9/artifacts/2";

describe("reading an HLD page", () => {
    it("reads a stored page raw at the commit its link names, under the lead's own login", () => {
        const { read, calls } = reader({ status: 0, stdout: "# HLD\n", stderr: "" });
        expect(read("/repo", page(STORED))).toEqual({ ok: true, value: "# HLD\n" });
        expect(calls).toEqual([["gh", "api", "-H", "Accept: application/vnd.github.raw", `repos/acme/assets/contents/features/count%20notes/hld.md?ref=${SHA}`]]);
    });

    it("reads a page that was posted as an issue artifact", () => {
        const { read, calls } = reader({ status: 0, stdout: "# HLD\n", stderr: "" });
        expect(read("/repo", page(ARTIFACT)).ok).toBe(true);
        expect(calls[0].slice(0, 4)).toEqual(["gh", "issue", "artifact", "view"]);
    });

    it.each([STORED, ARTIFACT])("gives GitHub's reason when %s cannot be read", (url: string) => {
        const { read } = reader({ status: 1, stdout: "", stderr: "HTTP 404: Not Found" });
        expect(JSON.stringify(read("/repo", page(url)))).toContain("404");
    });
});
