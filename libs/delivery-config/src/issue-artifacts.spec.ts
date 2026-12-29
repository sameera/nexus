/**
 * The HLD pages filed as GitHub issue artifacts, from release 1.29 until the asset store came back,
 * stay readable: `nexus implement` recognises their addresses.
 */

import { describe, expect, it } from "vitest";
import { parseArtifactUrl } from "./issue-artifacts";

describe("reading an artifact address", () => {
    it("takes the repository, issue and artifact number from an artifact address", () => {
        expect(parseArtifactUrl("https://github.com/acme/app/issues/42/artifacts/3")).toEqual({ repo: "acme/app", issue: 42, artifact: 3 });
    });

    it.each([
        ["an issue", "https://github.com/acme/app/issues/42"],
        ["another host", "https://example.com/acme/app/issues/42/artifacts/3"],
        ["a store address", `https://github.com/acme/assets/blob/${"c".repeat(40)}/features/f/hld.md`],
    ])("refuses %s", (_: string, url: string) => {
        expect(parseArtifactUrl(url)).toBeNull();
    });
});
