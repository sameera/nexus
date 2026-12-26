/**
 * The `/nxs.epic` stage states the action and the command where the razor applies, and leaves the
 * rule to the razor (epic #1283, story #1303, decision record #1387).
 *
 * A rule may leave the stage only when the razor states it, so each removed rule is checked twice:
 * the step names the razor's section, and that section holds the rule.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { NO_BEHAVIOUR_CHANGE, parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const STAGE: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.epic.md"), "utf8");
const RAZOR: string = fs.readFileSync(path.join(REPO_ROOT, "components", "skills", "nxs-razor", "SKILL.md"), "utf8");
const DESIGN_DOCUMENT: string = path.join(REPO_ROOT, "docs", "design", "epic-stage.md");

/** The commands of each phase at commit a5165739, as `<name> <sorted long flags>`. */
const PINNED_COMMANDS: Record<string, string[]> = JSON.parse(
    fs.readFileSync(path.join(import.meta.dirname, "..", "epic-stage-commands.json"), "utf8"),
);

function flat(text: string): string {
    return text.replace(/\s+/g, " ");
}

/** The stage's text from one marker up to the next; a missing marker fails the test that asked. */
function stagePart(from: string, to: string): string {
    const start: number = STAGE.indexOf(from);
    const end: number = STAGE.indexOf(to, start + from.length);
    expect(start, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(start);
    return flat(STAGE.slice(start, end));
}

/** One numbered section of the razor. */
function razorSection(number: number): string {
    const start: number = RAZOR.search(new RegExp(`^## ${number}\\. `, "m"));
    expect(start, `razor §${number}`).toBeGreaterThan(-1);
    const end: number = RAZOR.indexOf("\n## ", start);
    return flat(RAZOR.slice(start, end === -1 ? undefined : end));
}

/** The five steps where the razor applies: where each stands, what it runs, and the section that owns its rule. */
const STEPS: { step: string; from: string; to: string; action: RegExp; command: RegExp; section: number }[] = [
    {
        step: "materialize the source text",
        from: "**Materialize the run's source text first.**",
        to: "**Then label every story heading",
        action: /write[^.]*verbatim[^.]*\$\{DRAFT_DIR\}\/source\.md/i,
        command: /nexus initiative-context lookup --issue <n> --out/,
        section: 2,
    },
    {
        step: "check the draft",
        from: "## Phase 4b — Epic gate",
        to: "## Phase 5 — Approval digest",
        action: /do not render the Phase 5 digest/,
        command: /Invoke: nxs-epic-gate.*`nexus razor-check`/,
        section: 11,
    },
    {
        step: "render the offer",
        from: "**Then render the checklist**",
        to: "Then ask for the decision",
        action: /Transcribe it; derive nothing/,
        command: /nexus razor-offer --draft "\$\{DRAFT_DIR\}\/epic\.md"/,
        section: 8,
    },
    {
        step: "validate the selected set",
        from: "3. **Re-check closure over the filed set",
        to: "4. **Apply the selection.**",
        action: /returns to the choice/,
        command: /nexus razor-check --draft "\$\{DRAFT_DIR\}\/epic\.md" --filed/,
        section: 11,
    },
    {
        step: "derive the clean body",
        from: "**Derive the filing body first",
        to: "1. **Create (or reuse) the epic issue",
        action: /file nothing/,
        command: /nexus razor-check --draft "\$\{DRAFT_DIR\}\/epic\.md" --derive/,
        section: 4,
    },
];

/** Each rule the stage no longer states: the step that needs it, the section it names, and the rule there. */
const REMOVED_RULES: { rule: string; from: string; to: string; section: number; owner: RegExp }[] = [
    { rule: "what the source text is in each entry mode", from: STEPS[0].from, to: STEPS[0].to, section: 2, owner: /\| intent \|.*\| promotion \|.*\| discovery \|/ },
    { rule: "an attached plan is part of the source text", from: STEPS[0].from, to: STEPS[0].to, section: 2, owner: /then an attached design plan, verbatim, under a heading naming its file/ },
    { rule: "no part of the source text is posted", from: STEPS[0].from, to: STEPS[0].to, section: 2, owner: /no part of it is ever posted to an issue, a comment or a report/ },
    { rule: "every citation check compares against the source file", from: STEPS[0].from, to: STEPS[0].to, section: 2, owner: /compares against \*\*that file and nothing else\*\*/ },
    { rule: "the label vocabulary has two values", from: "**Then label every story heading", to: "**Refer to each asset", section: 1, owner: /vocabulary is two-valued/ },
    { rule: "a story's label decides what is filed by default", from: "**Then label every story heading", to: "**Refer to each asset", section: 1, owner: /label decides what the approval gate files by default/ },
    { rule: "a closure finding names both stories and the draft", from: STEPS[1].from, to: STEPS[1].to, section: 11, owner: /names both stories and the draft it is in/ },
    { rule: "a ticked line is what a plain approval files", from: STEPS[2].from, to: STEPS[2].to, section: 8, owner: /A ticked line is what a plain approval files; an unticked one is offered/ },
    { rule: "a number flips the line it names", from: STEPS[2].from, to: STEPS[2].to, section: 8, owner: /number flips the line it names/ },
    { rule: "one selection covers every group", from: STEPS[2].from, to: STEPS[2].to, section: 8, owner: /One selection covers every group the list holds/ },
    { rule: "the order of the checklist", from: STEPS[2].from, to: STEPS[2].to, section: 8, owner: /the smallest usable version, then the stories it excludes, with the asked-for ones \*\*sorted ahead\*\*/ },
    { rule: "a declined story is treated by its provenance", from: "**Scope the reviewer does not take", to: "### Applying the approved set", section: 8, owner: /treated by where it came from/ },
    { rule: "closure is checked before the graph is edited", from: STEPS[3].from, to: STEPS[3].to, section: 11, owner: /before the draft's graph is edited at all/ },
    { rule: "a derived body with a surviving token files nothing", from: STEPS[4].from, to: STEPS[4].to, section: 4, owner: /surviving token of any of the three kinds fails the run before any issue is created/ },
    { rule: "the ordering block is derived away", from: STEPS[4].from, to: STEPS[4].to, section: 10, owner: /It dies at filing/ },
];

/** Reasons for a razor rule that the listed passages gave. The razor, or the design document, holds them now. */
const REMOVED_REASONS: RegExp[] = [
    /never asked to read planning bookkeeping/,
    /the gate has no other way to see what the lead actually asked for/,
    /a claim the reviewer has to see and be able to reject/,
    /hold two sets in their head/,
    /act of will to acquire/,
    /consumed as a task-list control/,
    /cannot arrive pre-ticked/,
    /its position is the whole of it/,
    /closed by construction/,
    /a set they did not approve/,
    /the clerical pass a model drops one line of/,
];

/** The commands a stretch of instructions runs or names in code, each as `<name> <sorted long flags>`. */
function commandsIn(text: string): string[] {
    const found: Set<string> = new Set();
    const joined: string = text.replace(/\\\n\s*/g, " ");
    for (const match of joined.matchAll(/\bnexus ([a-z][a-z-]*(?: [a-z][a-z-]*){0,2})([^`\n]*)/g)) {
        // Only code names a command: prose about "nexus" the project has no backtick or shell line around it.
        const lineStart: number = joined.lastIndexOf("\n", match.index) + 1;
        const before: string = joined.slice(lineStart, match.index);
        const inSpan: boolean = (before.split("`").length - 1) % 2 === 1;
        const shellLine: boolean = /^\s*(?:[A-Z_]+="\$\()?$/.test(before);
        if (!inSpan && !shellLine) continue;
        const args: string = match[2].split(/\|\||&&|;(?=\s*(?:done|do|fi)\b)|\)"/)[0];
        const flags: string[] = [...new Set([...args.matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((m: RegExpMatchArray) => m[0]))].sort();
        found.add([match[1], ...flags].join(" "));
    }
    return [...found].sort();
}

/** The stage's phases by heading, from Phase 0 on; a heading inside a template is not one. */
function phases(text: string): Record<string, string> {
    const out: Record<string, string> = {};
    let fence = 0;
    let current: string | undefined;
    for (const line of text.split("\n")) {
        const marker: number = /^\s*(`{3,})/.exec(line)?.[1].length ?? 0;
        if (marker > 0) fence = fence === 0 ? marker : marker >= fence ? 0 : fence;
        const heading: string | undefined = fence === 0 ? /^## (Phase \w+|Resolve the feature)/.exec(line)?.[1] : undefined;
        if (heading !== undefined) current = heading;
        else if (fence === 0 && /^##? /.test(line)) current = undefined;
        if (current !== undefined) out[current] = `${out[current] ?? ""}${line}\n`;
    }
    return out;
}

describe("the five steps where the razor applies", () => {
    it.each(STEPS)("$step: gives the action and the command, and names the razor as the owner (1283:G1)", ({ from, to, action, command, section }) => {
        const part: string = stagePart(from, to);
        expect(part).toMatch(action);
        expect(part).toMatch(command);
        expect(part).toContain(`nxs-razor §${section}`);
    });

    it("load the razor before anything is drafted and give way to it on any disagreement (1283:G1)", () => {
        const convention: string = stagePart("## Scope convention — the razor", "## Phase 0");
        expect(convention).toMatch(/load the \*\*`nxs-razor`\*\* skill/);
        expect(convention).toMatch(/the skill wins/);
    });
});

describe("a rule the razor owns", () => {
    it.each(REMOVED_REASONS)("is not explained again in the stage: %s (1283:G2)", (reason: RegExp) => {
        expect(flat(STAGE)).not.toMatch(reason);
    });

    it.each(REMOVED_RULES)("$rule: the step names the section, and the section states the rule (1283:G3)", ({ from, to, section, owner }) => {
        expect(stagePart(from, to)).toContain(`nxs-razor §${section}`);
        expect(razorSection(section)).toMatch(owner);
    });
});

describe("the stage's commands", () => {
    it("are the pinned ones, in the same phase with the same flags (1283:G4)", () => {
        const now: Record<string, string> = phases(STAGE);
        const missing: string[] = Object.entries(PINNED_COMMANDS).flatMap(([phase, commands]: [string, string[]]) => {
            const named: string[] = commandsIn(now[phase] ?? "");
            return commands.filter((command: string) => !named.includes(command)).map((command: string) => `${phase}: nexus ${command}`);
        });
        expect(Object.values(PINNED_COMMANDS).flat().length).toBeGreaterThan(30);
        expect(missing).toEqual([]);
    });
});

describe("a razor command whose output the stage used to describe", () => {
    // The commands of the other steps belong to story #1307, which adds its own cases.
    it.each([
        { result: "the checker's list", step: STEPS[2], handled: /Transcribe it; derive nothing/, described: /each band in the order the/ },
        { result: "a set that is not closed", step: STEPS[3], handled: /non-zero exit \*\*returns to the choice\*\* with the pair it named/, described: /the arm could never fire/ },
        { result: "a body that does not derive clean", step: STEPS[4], handled: /non-zero exit stops the run: \*\*file nothing\*\*, fix the draft, and re-derive/, described: /The assertion covers a surviving template placeholder/ },
    ])("keeps what the stage does with $result and drops the description (1283:G30)", ({ step, handled, described }) => {
        const part: string = stagePart(step.from, step.to);
        expect(part).toMatch(handled);
        expect(part).not.toMatch(described);
    });

    it("keeps all three outcomes of the epic gate apart: blocking, an observation, an open clarification (1283:G30)", () => {
        const gate: string = stagePart(STEPS[1].from, STEPS[1].to);
        expect(gate).toMatch(/blocking razor finding is a high finding: do not render the Phase 5 digest/);
        expect(gate).toMatch(/mechanism observations\*\* do not block[^.]*\. Carry each into the Phase 5 digest/);
        expect(gate).toMatch(/Exception: unresolved `\[NEEDS CLARIFICATION\]` markers/);
    });
});

describe("an instruction that stands inside a historical passage", () => {
    // Story #1306 removes the history around it and adds the check that the history is gone.
    it("stays in the stage: a resumed draft's recorded feature is the default answer (1283:G13)", () => {
        expect(stagePart("## Resolve the feature", "### Feature issue lookup")).toMatch(/resumed draft\*\*.*`feature`.*Offer that feature as the default answer/);
    });
});

describe("a reason no owner gives", () => {
    it("is kept in the design document, under the phase it came from (1283:G14)", () => {
        const kept: string = fs.readFileSync(DESIGN_DOCUMENT, "utf8");
        const under = (heading: string): string => {
            const start: number = kept.indexOf(`\n## ${heading}`);
            expect(start, heading).toBeGreaterThan(-1);
            const end: number = kept.indexOf("\n## ", start + 1);
            return flat(kept.slice(start, end === -1 ? undefined : end));
        };
        expect(under("Phase 4 ")).toMatch(/an item drawn from the plan can be cited as asked/);
        expect(under("Phase 5 ")).toMatch(/asserts a necessity the epic does not have/);
        expect(under("Phase 5 ")).toMatch(/A stale banner asserts a sizing the epic no longer has/);
        expect(under("Phase 6 ")).toMatch(/The two files have different jobs/);
    });
});

describe("the release of these edits", () => {
    it("is one version step whose entry says no stage behaviour changes (1283:G23)", () => {
        const entries: ReleaseEntry[] = parseChangelog(fs.readFileSync(path.join(REPO_ROOT, "CHANGELOG.md"), "utf8"));
        const at: number = entries.findIndex((entry: ReleaseEntry) => entry.version === "1.54.3");
        expect(at).toBeGreaterThan(-1);
        expect(entries[at + 1].version).toBe("1.54.2");
        expect(entries[at].items).toContain(NO_BEHAVIOUR_CHANGE);
    });
});
