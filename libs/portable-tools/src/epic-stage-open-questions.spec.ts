/**
 * What an unresolved clarification means to `/nxs.epic` (epic #1285, story #1324, decision record
 * #1411): the epic gate alone classes it, as decision-required, and the stage acts on the report as
 * given.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (file: string): string => fs.readFileSync(path.join(REPO_ROOT, file), "utf8");
const flat = (text: string): string => text.replace(/\s+/g, " ");
const STAGE: string = read("components/commands/nxs.epic.md");
const AGENT: string = read("components/agents/nxs-epic-gate.md");

/** A text from one marker up to the next; a missing marker fails the test that asked. */
function between(text: string, from: string, to: string): string {
    const start: number = text.indexOf(from);
    const end: number = text.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return text.slice(start, end);
}

const GATE_STEP = (): string => flat(between(STAGE, "## Phase 4b — Epic gate", "## Phase 5 — "));
const QUESTIONS_GATE = (): string => flat(between(STAGE, "**Open questions gate (MANDATORY STOP).**", "Then render the digest:"));
const CONSISTENCY = (): string => flat(between(AGENT, "### 3. Epic internal consistency", "### 4. The razor"));
const REPORT = (): string => between(AGENT, "## Report (inline", "## Constraints");

/** A sentence that tells the stage to treat an open question other than as the report classes it. */
function makesException(text: string): boolean {
    return flat(text)
        .split(/(?<=[.:])\s+/)
        .some(
            (sentence: string) =>
                /\bexception\b/i.test(sentence) ||
                (/clarification|open question|decision-required/i.test(sentence) &&
                    /(?:do|must)\s+\*{0,2}not\*{0,2}\s+treat|not\s+(?:as\s+)?(?:a\s+)?blocking|(?:ignore|disregard|downgrade)\b/i.test(sentence)),
        );
}

describe("the epic gate classes an open question", () => {
    it("names the question and classes it as decision-required, outside the four severities (1285:G13)", () => {
        const rule: string = CONSISTENCY();
        expect(rule).toMatch(/\[NEEDS CLARIFICATION\][^.]*\*\*decision-required\*\*/);
        expect(rule).toMatch(/names? the (?:open )?question/i);
        expect(rule).not.toMatch(/\[NEEDS CLARIFICATION\]`? marker is a \*\*finding/);
        expect(flat(REPORT())).toMatch(/Open clarifications remaining:[^:]*decision-required/);
    });

    it("counts it beside the severities and outside the total of findings (1285:G13)", () => {
        expect(REPORT()).toMatch(/^Severity: .*critical <C>.*high <H>.*medium <M>.*low <L> · decision-required <D>$/m);
        expect(flat(AGENT)).toMatch(/decision-required[^.]*not (?:counted )?in the (?:total of findings|findings total)/i);
    });

    it("tells a reader of the gate alone what decision-required asks of them (1285:G13)", () => {
        expect(flat(REPORT())).toMatch(/decision-required[^.]*answer or accept[^.]*before the stories are filed/i);
    });

    it("still counts every other high finding as high (1285:G15)", () => {
        expect(flat(AGENT)).toMatch(/Missing → \*\*finding \(high\)\*\*/);
        expect(CONSISTENCY()).toMatch(/every other finding keeps its severity/i);
        expect(GATE_STEP()).toMatch(/critical or high finding[^.]*do \*\*not\*\* render the approval/i);
    });

    it("keeps the two checks of story quality byte for byte (1285:G17)", () => {
        const rubric: string = between(AGENT, "### 1. Acceptance-criteria quality", "### 3. Epic internal consistency");
        expect(crypto.createHash("sha256").update(rubric).digest("hex")).toBe("5ae64bc75c3eebec3fca87b9da00ba1ef2e2d38a4927cabfdbed381f3a8628bc");
    });
});

describe("one rule for the report", () => {
    it("acts on every finding as the report classes it, with no exception (1285:G14)", () => {
        const step: string = GATE_STEP();
        expect(step).toMatch(/as the report classes it/i);
        expect(step).toMatch(/critical or high finding/i);
        expect(step).toMatch(/decision-required item[^.]*open-questions gate/i);
        expect(makesException(step)).toBe(false);
    });

    it("property: no wording that excepts an open question can come back (1285:G14, 1285:G24)", () => {
        for (const marker of ["clarification", "open question", "decision-required"]) {
            for (const form of [
                (m: string) => `**Exception: unresolved ${m} markers.** Carry on.`,
                (m: string) => `Do **not** treat a ${m} finding as a blocking one.`,
                (m: string) => `A ${m} high finding is not blocking.`,
                (m: string) => `Ignore the ${m} finding here.`,
                (m: string) => `Downgrade any ${m} finding before the digest.`,
            ]) {
                expect(makesException(form(marker)), form(marker)).toBe(true);
            }
        }
        expect(makesException(GATE_STEP())).toBe(false);
    });
});

describe("the open-questions gate", () => {
    it("asks about each question once in a session, also when the gate reports it after the approval (1285:G16)", () => {
        const gate: string = QUESTIONS_GATE();
        expect(gate).toMatch(/each question once in a session, whichever report names it/i);
        expect(gate).toMatch(/chose to proceed[^.]*not asked again[^.]*after the approval/i);
    });

    it("still offers answer or proceed, and only those (1285:G32)", () => {
        const options: string[] = [...between(STAGE, "**Open questions gate (MANDATORY STOP).**", "Then render the digest:").matchAll(/^\| \*\*(\w+)\*\*/gm)].map((match: RegExpMatchArray) => match[1]);
        expect(options).toEqual(["answer", "proceed"]);
        expect(QUESTIONS_GATE()).toMatch(/epic gate reports a decision-required item/i);
        expect(QUESTIONS_GATE()).toMatch(/offers exactly the options \*\*answer\*\* and \*\*proceed\*\*/i);
    });

    it("creates no issue before that answer and the approval (1285:G31)", () => {
        expect(QUESTIONS_GATE()).toContain("**Do NOT render the approval prompt or create any issue while a `[NEEDS CLARIFICATION]` marker remains AND the user has not explicitly chosen `proceed`.**");
        expect(flat(STAGE)).toContain("**Do NOT create any issue without an explicit approval**");
    });
});

describe("the instructions and their records", () => {
    it("keeps the reason the lead decides an open question in the design document, under the gate's heading (1285:G22)", () => {
        const heading = "## Phase 4b — Epic gate (nxs-epic-gate)";
        expect(STAGE).toContain(`${heading}\n`);
        expect(flat(between(read("docs/design/epic-stage.md"), `${heading}\n`, "## Phase 5 — "))).toContain(
            "Their disposition belongs to the user at the **Phase 5 open-questions gate** (`answer` vs. `proceed` with them embedded), not to this gate.",
        );
    });

    it("still stops the digest on a blocking razor finding (1285:G23)", () => {
        expect(GATE_STEP()).toContain("**A blocking razor finding is a high finding: do not render the Phase 5 digest.**");
    });

    it("names the epic stage and the decision-required class in the minor release's entry (1285:G30)", () => {
        const entry: ReleaseEntry | undefined = parseChangelog(read("CHANGELOG.md")).find((e: ReleaseEntry) => e.version === "2.1.0");
        const text: string = flat(JSON.stringify(entry));
        expect(text).toMatch(/`epic`[^"]*decision-required/i);
    });
});
