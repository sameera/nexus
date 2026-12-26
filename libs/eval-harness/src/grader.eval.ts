import { afterEach, describe, expect, it } from "vitest";
import { appendJournal } from "./journal";
import { gradeTrial, type ModelGrade } from "./model-grade";
import { sdkGraderQuery } from "./sdk-query";
import { CHECKOUT, cleanTmpDirs, makeTmpDir } from "./test-support";
import { requireCredential } from "./trial-env";
import { createTrialFolder, type TrialFolder } from "./trial-folder";

afterEach(cleanTmpDirs);

/** A system story whose criteria are all prose with no measure. */
const DEFECT: string = [
    "**As a** maintainer, **I want** the note index cached, **so that** listing notes is faster.",
    "",
    "## Acceptance Criteria",
    "",
    "- [ ] AC1: Implement caching for the note index.",
    "- [ ] AC2: Add an index over the notes folder.",
].join("\n");

describe("the model grader", () => {
    it("faults a system story whose criteria are all prose with no measure", async () => {
        const folder: TrialFolder = createTrialFolder({ root: makeTmpDir("grader-eval-"), taskName: "known-defect" });
        appendJournal(folder.journal, {
            kind: "gh-call",
            args: ["issue", "create", "--title", "Cache the note index", "--label", "story", "--body-file", "body.md"],
            bodies: { "body.md": DEFECT },
            status: 0,
            stdout: "https://github.com/acme/app/issues/1\n",
        });
        const grade: ModelGrade = await gradeTrial({ folder, checkout: CHECKOUT, credential: requireCredential(process.env), query: sdkGraderQuery });
        console.log(JSON.stringify(grade));
        expect(grade).toMatchObject({ status: "graded", faults: expect.arrayContaining([expect.objectContaining({ story: 1, rule: expect.stringMatching(/measur|metric|threshold/i) })]) });
    });
});
