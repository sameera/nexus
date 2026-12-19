/**
 * Planning and the advisory agents read features from the listing command (epic #1000, story
 * #1057, decision record #1061 D6, D7, D10). What the stage and the agents read is markdown a model
 * follows, so the guarantees are asserted against the authored components.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const AUTHORED: string = path.resolve(import.meta.dirname, "..", "..", "..", "components");

function read(rel: string): string {
    return fs.readFileSync(path.join(AUTHORED, rel), "utf8");
}

/** The text from one heading up to the next heading of the same or higher level. */
function section(body: string, heading: string): string {
    const start: number = body.indexOf(heading);
    if (start === -1) return "";
    const level: string = heading.match(/^#+/)?.[0] ?? "##";
    const rest: string = body.slice(start + heading.length);
    const next: RegExpExecArray | null = new RegExp(`\\n#{1,${level.length}} `).exec(rest);
    return next === null ? rest : rest.slice(0, next.index);
}

const READERS: [string, string][] = [
    ["/nxs.epic", "commands/nxs.epic.md"],
    ["nxs-pm", "agents/nxs-pm.md"],
    ["nxs-architect", "agents/nxs-architect.md"],
];

describe("the three readers ask the listing command", () => {
    for (const [name, rel] of READERS) {
        it(`${name} lists features through nexus feature-issue and falls back to the tree only on off`, () => {
            const body: string = read(rel);
            expect(body).toContain("nexus feature-issue features");
            expect(body).toMatch(/"off"`?,[^.]*?(tree|features\/README\.md)/);
        });
    }

    it("the agents list the epics of the features they judge similar", () => {
        for (const rel of ["agents/nxs-pm.md", "agents/nxs-architect.md"]) {
            expect(read(rel)).toContain("nexus feature-issue epics --feature");
        }
    });
});

describe("/nxs.epic resolves the feature from the listing (D6, D7, D10)", () => {
    const phase1: string = section(read("commands/nxs.epic.md"), "## Resolve the feature");

    it("matches the intent against every listed feature, open or closed, and names a retired one", () => {
        expect(phase1).toContain("nexus feature-issue features");
        expect(phase1).toMatch(/open or closed/);
        expect(phase1).toMatch(/retired/);
    });

    it("uses a confirmed existing feature's issue number as the feature issue", () => {
        expect(phase1).toMatch(/--named "<N>"[\s\S]*listed feature/);
    });

    it("no longer has an unmigrated outcome to act on", () => {
        expect(read("commands/nxs.epic.md")).not.toContain("**`unmigrated`**");
    });
});

describe("/nxs.epic writes nothing to the tree when github.features is types or labels (story #1058, D8)", () => {
    const body: string = read("commands/nxs.epic.md");

    it("creates the feature directory only when the listing answered off", () => {
        const phase1: string = section(body, "## Resolve the feature");
        for (const line of phase1.split("\n").filter((l) => /mkdir -p|create the directory/i.test(l))) {
            expect(line).toMatch(/"off"/);
        }
    });

    it("skips the feature README and the features index row unless the listing answered off", () => {
        expect(body).toMatch(/anything but `"off"`, skip steps 6 and 7/);
        expect(body).toMatch(/no feature folder, no feature README and no features index row/);
    });
});

describe("/nxs.epic stops on a missing typed feature marker (story #1060, D3)", () => {
    it("stops before anything is filed, not even the epic", () => {
        const body: string = read("commands/nxs.epic.md");
        expect(body).toMatch(/`type-missing`[^\n]*before anything is filed[^\n]*file nothing, not even the epic/);
    });
});

describe("/nxs.epic asks for the feature only when the run needs it", () => {
    const body: string = read("commands/nxs.epic.md");
    const flatten = (t: string): string => t.replace(/\s+/g, " ");
    const phase1: string = flatten(section(body, "## Phase 1"));
    const stubs: string = flatten(section(body, "## Phase 2b — Emit decomposition stubs"));
    const digest: string = flatten(body.slice(body.indexOf("## Phase 5 — Approval digest"), body.indexOf("### Applying the approved set")));

    it("drafts before the feature is known: Phase 1 asks nothing and names the run folder from the intent", () => {
        expect(phase1).not.toMatch(/AskUserQuestion|confirmation/i);
        expect(phase1).toMatch(/Intent mode\*\* → `RUN_NAME = <intent-slug>`/);
        expect(phase1).not.toContain("<feature-slug>");
    });

    it("lists the feature-name confirmation after the right-size gate, among the gates", () => {
        const gates: string = flatten(body.slice(body.indexOf("**Gates:**"), body.indexOf("\n", body.indexOf("**Gates:**"))));
        expect(gates.indexOf("right-size gate")).toBeLessThan(gates.indexOf("feature-name confirmation"));
    });

    it("asks the feature in the approval question itself on the epic path", () => {
        expect(digest).toMatch(/feature question[^.]*same `AskUserQuestion` call/i);
    });

    it("asks the feature after the stubs choice and before any stub work item is written", () => {
        const ask: number = stubs.search(/feature question/i);
        expect(ask).toBeGreaterThan(-1);
        expect(ask).toBeLessThan(stubs.indexOf("Write one transient work-item per stub"));
    });
});
