/**
 * Cross-repository issue references (concept "Provenance Reference"), wired into the four lanes
 * that write an epic, record, story or stub number into a surface that can be read outside the
 * repository it was filed into: /nxs.epic, /nxs.decision-record, /nxs.analyze and close (which
 * applies the rule in code, in `nexus close`, since story #869).
 * Pins that each lane loads the shared `nxs-issue-reference` skill rather than restating the
 * qualification rule, and pins the two `-R`/`$REPO_ARG` gaps this change closes alongside it.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { checkout, draftText, FAIL, file, OK, platform, type Platform, REPO, type Run } from "./epic-file-fixtures.js";
import { authoredComponentRoot } from "./vendor-components.js";

const SRC_DIR: string = __dirname;

function body(name: string): string {
    return fs.readFileSync(path.join(authoredComponentRoot(SRC_DIR), "commands", name), "utf8");
}

function skill(name: string): string {
    return fs.readFileSync(path.join(authoredComponentRoot(SRC_DIR), "skills", name, "SKILL.md"), "utf8");
}

const ANALYZE: string = body("nxs.analyze.md");
const CLOSE: string = body("nxs.close.md");
const EPIC: string = body("nxs.epic.md");
const RECORD: string = body("nxs.decision-record.md");
const SKILL: string = skill("nxs-issue-reference");

describe("nxs-issue-reference — the shared skill exists and states the rule once", () => {
    it("declares the frontmatter a skill needs", () => {
        expect(SKILL).toMatch(/^---\nname: nxs-issue-reference\n/);
        expect(SKILL).toContain("description:");
    });

    it("states the qualify-only-across-a-boundary rule and the three contexts", () => {
        expect(SKILL).toMatch(/qualify a reference only when its repository is known and differs/i);
        expect(SKILL).toMatch(/GitHub surface/);
        expect(SKILL).toMatch(/Local file/);
        expect(SKILL).toMatch(/Terminal report/);
    });

    it("states both corollaries that a model could otherwise over-apply the rule against", () => {
        expect(SKILL).toMatch(/close comment posted on the epic issue itself stays bare/i);
        expect(SKILL).toMatch(/story headings all stay bare/i);
    });
});

describe("/nxs.analyze loads the shared skill and qualifies references on the PR-review surface", () => {
    it("loads nxs-issue-reference rather than restating the rule", () => {
        expect(ANALYZE).toContain("nxs-issue-reference");
        expect(ANALYZE).toMatch(/load the \*\*`nxs-issue-reference`\*\* skill/i);
    });

    it("resolves STORY_REPO alongside ISSUES_REPO in Phase 0.5", () => {
        expect(ANALYZE).toContain('STORY_REPO="$(nexus config resolve story-repo --root "<root>")"');
    });

    it("carries a repo-aware placeholder for every reference in the summary and receipt templates", () => {
        expect(ANALYZE).toContain("epic <epic-ref>");
        expect(ANALYZE).toContain("record <record-ref>");
        expect(ANALYZE).toContain("STORY <story-ref> <title>");
    });

    it("stamps issues_repo beside repo in the PR-review machine block, on every publish (epic #751)", () => {
        expect(ANALYZE).toMatch(/issues_repo: <ISSUES_REPO>[^\n]*where epic\/record\/stories live/);
        expect(ANALYZE).toMatch(/ALWAYS written, never omitted/);
    });

    it("no longer carries the omit-when-equal rule the cross-matching verdict was written under", () => {
        expect(ANALYZE).not.toMatch(/OMIT.*whenever it equals `repo`/s);
    });

    it("hands the drafted body to the pre-publish check before either publish path", () => {
        expect(ANALYZE).toContain('nexus verdict-check --body "<run>/analyze-review.md" --dir "$wtPath"');
        const checkAt = ANALYZE.indexOf("nexus verdict-check");
        expect(checkAt).toBeGreaterThan(-1);
        expect(checkAt).toBeLessThan(ANALYZE.indexOf("gh pr review <N> -R <repoIdentity> --approve"));
        expect(checkAt).toBeLessThan(ANALYZE.indexOf("gh pr comment <N> -R <repoIdentity>"));
    });

    it("carries -R <repoIdentity> on every gh pr review / gh pr comment call (the secondary bug)", () => {
        expect(ANALYZE).toContain('gh pr review <N> -R <repoIdentity> --approve --body-file "<run>/analyze-review.md"');
        expect(ANALYZE).toContain('gh pr review <N> -R <repoIdentity> --request-changes --body-file "<run>/analyze-review.md"');
        expect(ANALYZE).toContain('gh pr comment <N> -R <repoIdentity> --body-file "<run>/analyze-review.md"');
    });
});

describe("/nxs.close writes no reference itself: nexus close applies the rule in code (story #869)", () => {
    // The surfaces close writes are rendered by `nexus close` now. Pinned on the code in
    // libs/epic-verdicts/src/close-command.spec.ts: issues_repo and qualified story numbers in the
    // close record ("writes issues_repo and qualifies the story numbers ..."), issues_repo in the
    // comment's machine block with the comment's own epic number bare ("stamps issues_repo in the
    // close comment's machine block ..."), and qualified references in its stops and report.
    it("relays to nexus close and writes no epic, record or story reference of its own", () => {
        expect(CLOSE).toContain("nexus close $ARGUMENTS");
        expect(CLOSE).not.toMatch(/gh (issue|pr|api)\b/);
    });
});

describe("/nxs.epic keeps the materialized epic.md's own references bare and fixes two missing $REPO_ARG calls", () => {
    it("writes issues_repo beside link at filing time", () => {
        // The stage files through the command, which writes both onto the draft. A failed story
        // keeps the run folder, so the draft is still there to read.
        const run: Run = checkout(draftText([{ title: "Only" }]));
        file(run, platform((args) => (args[0] === "issue" && args[1] === "create" && args.includes("Only") ? FAIL() : undefined)));
        expect(EPIC).toContain("nexus epic-file");
        expect(fs.readFileSync(run.draft, "utf8")).toMatch(new RegExp(`^issues_repo: "${REPO}"$`, "m"));
    });

    it("states that the story headings and sequence table stay bare, and points at the shared skill", () => {
        expect(EPIC).toMatch(/story headings, the sequence table, `link` and `record` all stay bare/i);
        expect(EPIC).toContain("nxs-issue-reference");
    });

    it("carries $REPO_ARG on the re-decomposition comment and close (previously missing)", () => {
        expect(EPIC).toContain('gh issue comment <n> $REPO_ARG --body "Larger than one epic on planning');
        expect(EPIC).toContain('gh issue close <n> $REPO_ARG --reason "not planned"');
    });

    it("never builds the feature-nav issue URL from a bare gh repo view (the current-repo fallback bug)", () => {
        expect(EPIC).not.toMatch(/gh repo view --json url -q \.url`\) \+ `\/issues\/<EPIC>/);
        expect(EPIC).toContain("nexus epic-file");

        // The command writes the link now. When the epic's own address cannot be read, it asks for the
        // address of the epic's repository by name, which is not the checkout's repository here.
        const other = "acme/planning";
        const run: Run = checkout(draftText([{ title: "Only" }]), { github: { "epic-repo": other, "story-repo": other } });
        const gh: Platform = platform((args) => {
            if (args[0] === "issue" && args[1] === "view" && args.includes("url")) return FAIL();
            if (args[0] === "repo" && args[1] === "view" && args.includes("url")) return OK(`https://github.com/${args.includes(other) ? other : REPO}\n`);
            return undefined;
        });
        file(run, gh);
        expect(gh.calls.filter((args) => args[0] === "repo" && args[1] === "view" && args.includes("url"))).toEqual([["repo", "view", other, "--json", "url", "-q", ".url"]]);
        expect(fs.readFileSync(path.join(run.root, "docs/features/demo/README.md"), "utf8")).toContain(`(https://github.com/${other}/issues/${gh.created[0].number})`);
    });
});

describe("/nxs.decision-record loads the shared skill rather than restating the rule", () => {
    it("loads nxs-issue-reference", () => {
        expect(RECORD).toContain("nxs-issue-reference");
        expect(RECORD).toMatch(/load the \*\*`nxs-issue-reference`\*\* skill/i);
    });

    // The stage used to write one local artifact carrying story numbers — the workbook sources file
    // it pinned from at approval — and that file had to declare which repository those numbers lived
    // in. Pinning is the teaching stage's step now (epic #677), and this stage writes no local
    // artifact naming a story, so there is nothing left here for the declaration to sit on.
    it("writes no local artifact carrying a story number, so it declares no repository for one", () => {
        expect(RECORD).not.toContain("issues_repo: <ISSUES_REPO>");
    });
});
