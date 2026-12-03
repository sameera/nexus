/**
 * The origin record (epic #1111, story #1115): each ticket records which resolutions made its
 * question statable, and a fog entry may name the ticket it hangs off. /nxs.discover writes both;
 * the graph command reads them.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { checkDraft } from "@nexus/scope-razor/check";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const DISCOVER: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.discover.md"), "utf8");

function phase(heading: string): string {
    const start: number = DISCOVER.indexOf(heading);
    expect(start, `${heading} is missing`).toBeGreaterThan(-1);
    const next: number = DISCOVER.indexOf("\n## ", start + heading.length);
    return DISCOVER.slice(start, next < 0 ? undefined : next).replace(/\s+/g, " ");
}

describe("the origin record /nxs.discover writes", () => {
    it("writes every ticket at start with no origin (1111:G14)", () => {
        expect(phase("## Phase 5")).toMatch(/`origin: none`/);
    });

    it("has each graduated ticket name the resolution that made it statable and any other it needed (1111:G15)", () => {
        const graduate: string = phase("## Phase R4");
        expect(graduate).toMatch(/`origin`/);
        expect(graduate).toMatch(/the ticket just resolved/);
        expect(graduate).toMatch(/any other resolution/);
    });

    it("has a new fog entry that hangs off a ticket name that ticket (1111:G15)", () => {
        expect(phase("## Phase R4")).toMatch(/\{off: ticket-<nn>-<ticket-slug>\.md\}/);
    });

    it("keeps the origin field in the ticket shape, in the same list form as blocked_by (1111:G15, 1111:G35)", () => {
        const shape: string = DISCOVER.slice(DISCOVER.indexOf("## A decision ticket"));
        expect(shape).toMatch(/origin: \[ticket-<nn>-<ticket-slug>\.md, \.\.\.\] \| none/);
        expect(shape).toMatch(/missing .*origin.* reads as none|older .*no .*origin/i);
    });
});

describe("a fog entry carrying both a provenance label and its ticket name", () => {
    const source = "The lead wants teams to share one discovery across two clones without a server.";
    const doc = (entry: string): string =>
        ["# Discovery: Thing", "", "## Not yet specified", "", `- ${entry}`, "", "## Out of scope", "", "- [inferred] Billing", ""].join("\n");

    it("passes the draft checker with the name after the label and the text (1111:G15)", () => {
        const findings = checkDraft(doc('[asked: "teams to share one discovery"] How sharing works across clones {off: ticket-02-sharing.md}'), source);
        expect(findings.filter((f) => f.severity === "blocking")).toEqual([]);
    });

    it("still has its quoted fragment checked against the source, so a bad citation is caught", () => {
        const findings = checkDraft(doc('[asked: "teams to share one database"] How sharing works {off: ticket-02-sharing.md}'), source);
        expect(findings.some((f) => f.rule === "citation")).toBe(true);
    });
});
