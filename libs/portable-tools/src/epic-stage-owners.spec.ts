/**
 * The `/nxs.epic` stage states the action and the command where the razor or the asset contract
 * applies, and leaves the rule to that owner (epic #1283, stories #1303 and #1304, decision record #1387).
 * Its two planning invariants stand in one block that the phases refer to (story #1305). Its history
 * stands in a design document that no run reads (story #1306). What a command does is the executable's
 * own usage to say, and the stage says what to do with each result (story #1307).
 *
 * A rule may leave the stage only when its owner states it, so each removed rule is checked twice:
 * the step names the owner, and the owner holds the rule.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { VERB_USAGES } from "./nexus-cli";
import { NO_BEHAVIOUR_CHANGE, parseChangelog, type ReleaseEntry } from "./release-notes";

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const STAGE: string = fs.readFileSync(path.join(REPO_ROOT, "components", "commands", "nxs.epic.md"), "utf8");
const RAZOR: string = fs.readFileSync(path.join(REPO_ROOT, "components", "skills", "nxs-razor", "SKILL.md"), "utf8");
const ASSET_CONTRACT: string = fs.readFileSync(path.join(REPO_ROOT, "components", "skills", "nxs-assets", "SKILL.md"), "utf8");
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
        from: "### Applying the approved set",
        to: "## Phase 7",
        action: /returns to the approval choice/,
        command: /nexus epic-file --draft "\$\{DRAFT_DIR\}\/epic\.md" --stop-before-filing \\\s*\[--select/,
        section: 11,
    },
    {
        step: "derive the clean body",
        from: "## Phase 6 — File the epic",
        to: "4. **Read the epic title",
        action: /\*\*file nothing\*\*/,
        command: /nexus epic-file --draft "\$\{DRAFT_DIR\}\/epic\.md" --stop-before-filing/,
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

/** Where the stage reaches a point of the asset lifecycle that the asset contract states. */
const ASSET_STEPS: Record<"check" | "draft" | "disclose" | "file" | "rewrite", { from: string; to: string }> = {
    check: { from: "**Assets intake (when", to: "**Plan intake (when" },
    draft: { from: "**Refer to each asset", to: "\n\n" },
    disclose: { from: "<when ASSETS is set", to: "\n\n" },
    file: { from: "**Assets (when `ASSETS` is set).**", to: "\n\n" },
    rewrite: { from: "**Assets (when `ASSETS` is set).**", to: "\n\n" },
};

/** The six points of the asset lifecycle: which of the two files states each, and the words that state it. */
const ASSET_LIFECYCLE: { point: string; owner: "stage" | "contract"; states: RegExp; restates: RegExp }[] = [
    { point: "check", owner: "contract", states: /every path exists, no two share a file name, the store # resolves and its visibility is read once/, restates: /missing-asset|duplicate-filename|malformed-store|store-unreadable|sharing a file name/ },
    { point: "persist resume state", owner: "stage", states: /write the JSON the intake step printed[^.]*to `\$\{DRAFT_DIR\}\/assets\.json`/, restates: /assets\.json|resumed run/ },
    { point: "disclose at approval", owner: "contract", states: /names the store, its visibility and the `renderer` the intake answer carried, so the lead reads \*\*before approving\*\*/, restates: /informed consent/ },
    { point: "rewrite", owner: "contract", states: /publish every asset a body references, in declared # order, and replace each local path with the reference its reader renders/, restates: /one commit per file|no clone|replaces each path with|never duplicated/ },
    { point: "assert", owner: "contract", states: /razor-check --assert-clean --asset-path/, restates: /--asset-path/ },
    { point: "report", owner: "stage", states: /\*\*Assets\*\*, when `--assets` was passed: each published file with its pinned reference and the issue it landed in; any declared file that no body mentioned/, restates: /completion report/ },
];

/** Each asset rule the stage no longer states: the step that needs it, and the rule in the asset contract. */
const REMOVED_ASSET_RULES: { rule: string; step: keyof typeof ASSET_STEPS; owner: RegExp }[] = [
    { rule: "what a failed check names", step: "check", owner: /`assets malformed-store:`.*`assets missing-asset:` \/ `assets duplicate-filename:`.*`assets store-unreadable:`/ },
    { rule: "the check publishes nothing", step: "check", owner: /Publishes nothing/ },
    { rule: "a declared path is matched exactly", step: "draft", owner: /matched \*\*exactly and as a whole token\*\*/ },
    { rule: "a link to a part of an asset is not replaced", step: "draft", owner: /Link the path alone: a path followed by a fragment or a query/ },
    { rule: "every asset is published before the first issue", step: "file", owner: /Every asset is published before the first issue is created or edited/ },
    { rule: "the filing command publishes, rewrites and asserts for this stage", step: "file", owner: /For `\/nxs\.epic`, `nexus epic-file` does the same work itself, so that stage calls neither/ },
    { rule: "a filed reference names a commit", step: "rewrite", owner: /The reference names the \*\*commit\*\* the publish created, never a branch/ },
    { rule: "a repeated filing publishes only what is missing or edited", step: "rewrite", owner: /a repeated call publishes only what is missing or edited/ },
];

/** The block that states the two planning invariants, and the words a phase refers to it by. */
const INVARIANTS_HEADING = "## Planning invariants";
const INVARIANTS_REFERENCE = "(Planning invariants)";

function invariantsBlock(): string {
    return stagePart(INVARIANTS_HEADING, "\n## ");
}

/** Words that state an invariant: no-commit, or nothing written to GitHub before a choice. */
const INVARIANT_WORDS: RegExp =
    /commit(?:s|ted|ting)? \**nothing|nothing (?:is |was |has been )?\**committed|not\** committed|never committed|no-commit|no committed|\.nexus\/queue|queue entry|written to the repository|nothing (?:is |was |has been )?(?:created|filed|written)(?! twice)|creates? nothing|files? \**nothing(?! twice)|without an explicit|create any issue/i;

/** The statements that stay outside the block, each because it acts at a stop, is told to the lead, or is another rule. */
const KEPT_STATEMENTS: { why: string; text: RegExp }[] = [
    { why: "a stop that files nothing", text: /\*\*file nothing\*\*|^File nothing\.|stop, file nothing|\*\*file nothing, not even the epic\*\*|\*\*File nothing\.\*\*|file nothing and report its `line`|stops the run with nothing filed/ },
    { why: "a gate that waits for a choice", text: /\*\*Do NOT proceed without an explicit choice\.\*\*|Nothing is created on GitHub before it, and no context is kept anywhere before it|\*\*Do NOT render the approval prompt or create any issue while|\*\*Do NOT create any issue without an explicit approval\*\*/ },
    { why: "an option or a line shown to the lead", text: /^\| \*\*discover\*\* \|.*Nothing is filed|Where the full context is kept|^Nothing is written to the repository\.$|that nothing was committed|ask the lead to commit nothing|\*\*Nothing committed to `\.nexus\/queue\/`\*\*/ },
    { why: "the stop of the stubs path", text: /Do \*\*not\*\* create a queue entry/ },
    { why: "the stop when a context part is not posted", text: /Write nothing to the repository: no folder, nothing for the lead to commit/ },
    { why: "what the story filer does when a label is missing", text: /the filer reports the gap and creates nothing/ },
    { why: "a feature that needs no folder", text: /Otherwise create nothing: `<feature-path>` is only the feature's recorded name/ },
    { why: "a batch the filer refuses", text: /is refused with nothing (?:created|written)/ },
    { why: "the rule against linking to a queue file", text: /`\.nexus\/queue\/…`, a close-time buffer/ },
];

/** A passage of history: the words that must be gone from the stage, and the words the design document keeps, under the heading it came from. */
const HISTORY: { passage: string; heading: string; gone: RegExp; kept: RegExp }[] = [
    { passage: "the queue entry once created at planning", heading: "What this command does (read once)", gone: /no longer created here/, kept: /The queue entry is no longer created here\./ },
    { passage: "the backlog file the feature folder once held", heading: "What this command does (read once)", gone: /holds no backlog file|re-triage queue/, kept: /It holds no backlog file: deferred scope is an open issue.*no re-triage queue at all/ },
    { passage: "stubs as the old answer to a foggy intent", heading: "What this command does (read once)", gone: /referred to discovery, not answered with stubs/, kept: /referred to discovery, not answered with stubs/ },
    { passage: "the right-size gate that was kept", heading: "What this command does (read once)", gone: /right-sizing gate is kept/, kept: /The right-sizing gate is kept\./ },
    { passage: "one stub contract instead of a third copy", heading: "What this command does (read once)", gone: /third copy of the stub contract/, kept: /true by construction rather than by a third copy of the stub contract/ },
    { passage: "the price of a stub that keeps its number", heading: "What this command does (read once)", gone: /accepted price/, kept: /the accepted price of a stub keeping its issue number through promotion/ },
    { passage: "a draft from an older version", heading: "Resolve the feature", gone: /older version of this command/, kept: /a draft written by an older version of this command/ },
    { passage: "why a gist is written twice", heading: "Phase 2b — Emit decomposition stubs (oversized path)", gone: /two copies do different jobs|duplication cannot drift|from an archive into an input/, kept: /two copies do different jobs.*duplication cannot drift.*from an archive into an input.*finds it by that marker/ },
    { passage: "the metric behind the queue folder rule", heading: "Phase 4 — Write the draft to the run folder (commit nothing)", gone: /Success Metric 1/, kept: /Success Metric 1/ },
    { passage: "the metric behind the reused issue number", heading: "Phase 6 — File the epic and story issues (on approve)", gone: /Success Metric \/ AC/, kept: /Success Metric \/ AC: a re-run reuses the recorded number/ },
    { passage: "the comparison with the earlier epic document", heading: "Epic document structure", gone: /pre-refactor/, kept: /vs\. the pre-refactor epic/ },
    { passage: "the parts the earlier document had", heading: "Epic document structure", gone: /three-scenario|System B|speculative generation/, kept: /No three-scenario timeline table and no complexity appendix.*No glossary\..*No Business Value section/ },
    { passage: "the personas table the earlier document had", heading: "Epic document structure", gone: /Personas are deviations-only/, kept: /Personas are deviations-only/ },
    { passage: "why draft stories are numbered by position", heading: "Epic document structure", gone: /pre-filing artifact/, kept: /pre-filing artifact of this draft.*Nothing downstream ever refers to a filed story by position/ },
    { passage: "why references stay bare", heading: "Epic document structure", gone: /break the parse contract/, kept: /would break the parse contract/ },
];

/** The second-level headings of a document outside its fenced blocks. */
function headings(text: string): string[] {
    const out: string[] = [];
    let fence = 0;
    for (const line of text.split("\n")) {
        const marker: number = /^\s*(`{3,})/.exec(line)?.[1].length ?? 0;
        if (marker > 0) fence = fence === 0 ? marker : marker >= fence ? 0 : fence;
        const heading: string | undefined = fence === 0 ? /^##? (.+)$/.exec(line)?.[1] : undefined;
        if (heading !== undefined) out.push(heading);
    }
    return out;
}

/** What the design document keeps under one heading, which must be there. */
function keptUnder(heading: string): string {
    const kept: string = fs.readFileSync(DESIGN_DOCUMENT, "utf8");
    const start: number = kept.indexOf(`\n## ${heading}`);
    expect(start, heading).toBeGreaterThan(-1);
    const end: number = kept.indexOf("\n## ", start + 1);
    return flat(kept.slice(start, end === -1 ? undefined : end));
}

/** The stage outside the block, one sentence, table row or list line per entry. */
function sentencesOutsideInvariants(): string[] {
    const start: number = STAGE.indexOf(INVARIANTS_HEADING);
    expect(start, INVARIANTS_HEADING).toBeGreaterThan(-1);
    const rest: string = STAGE.slice(0, start) + STAGE.slice(STAGE.indexOf("\n## ", start));
    return rest
        .split("\n")
        .filter((line: string) => !line.startsWith("## "))
        .flatMap((line: string) => (line.startsWith("|") ? [line] : line.split(/(?<=\.\**\)?) (?=\S)/)))
        .map((sentence: string) => sentence.trim());
}

/** The six mandatory stops: where each is marked, the phase it stands in, and the options it gives. */
const MANDATORY_STOPS: { stop: string; phase: string; mark: string; from: string; to: string; options: string[] }[] = [
    { stop: "the right-size gate", phase: "Phase 2", mark: "## Phase 2 — Right-size gate (MANDATORY STOP)", from: "**L (soft gate", to: "## Phase 2b", options: ["proceed", "split-initiative", "split-flat", "stubs-initiative", "stubs-flat", "full"] },
    { stop: "the sharpness gate", phase: "Phase 2", mark: "**Sharpness gate (MANDATORY STOP).**", from: "**Sharpness gate", to: "### Sizing rubric", options: ["discover", "override"] },
    { stop: "the L row of the sizing table", phase: "Phase 2", mark: "then **MANDATORY STOP**: proceed only on explicit confirmation", from: "**L (soft gate", to: "**XL / XXL (exceeds", options: ["proceed", "split-initiative", "split-flat"] },
    { stop: "the XL and XXL row of the sizing table", phase: "Phase 2", mark: "then **MANDATORY STOP** for a choice", from: "**XL / XXL (exceeds", to: "### The proposed objective", options: ["stubs-initiative", "stubs-flat", "full"] },
    { stop: "the approval digest", phase: "Phase 5", mark: "## Phase 5 — Approval digest (MANDATORY STOP)", from: "Three options, each shown as its", to: "**The feature question", options: ["approve", "approve with changes", "revise"] },
    { stop: "the open-questions gate", phase: "Phase 5", mark: "**Open questions gate (MANDATORY STOP).**", from: "**Open questions gate", to: "Only one of these two selections", options: ["answer", "proceed"] },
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

describe("the asset lifecycle", () => {
    it.each(ASSET_LIFECYCLE)("$point: is stated by the $owner and not by the other file (1283:G7)", ({ owner, states, restates }) => {
        const [stated, other]: [string, string] = owner === "stage" ? [STAGE, ASSET_CONTRACT] : [ASSET_CONTRACT, STAGE];
        expect(flat(stated)).toMatch(states);
        expect(flat(other)).not.toMatch(states);
        expect(flat(other)).not.toMatch(restates);
    });

    it.each([
        { step: "check", action: /nexus assets check --asset <path> \[--asset <path> \.\.\.\].*stop before drafting and report the diagnostic verbatim.*record `ASSETS`/ },
        { step: "draft", action: /Put the reference in the section it illustrates/ },
        { step: "disclose", action: /\*\*Assets:\*\* <n> file\(s\) → `<ASSET_STORE>`/ },
        { step: "file", action: /keep(?:s)? each declared path/i },
        { step: "rewrite", action: /publishes each named asset before it creates the first issue and files every body with its pinned references/ },
    ] as { step: keyof typeof ASSET_STEPS; action: RegExp }[])("$step: the stage gives the action and names the asset contract (1283:G8)", ({ step, action }) => {
        const part: string = stagePart(ASSET_STEPS[step].from, ASSET_STEPS[step].to);
        expect(part).toMatch(action);
        expect(part).toContain("nxs-assets");
    });

    it.each([
        /issue artifact/,
        /Nothing is published while drafting/,
        /never pruned|never deleted from/,
        /file-contents endpoint/,
        /it never selects how an asset is referenced/,
        /tokens the draft carries and the filing step matches/,
    ])("is not explained in the stage: %s (1283:G8)", (explanation: RegExp) => {
        expect(flat(STAGE)).not.toMatch(explanation);
    });

    it.each(REMOVED_ASSET_RULES)("$rule: the step names the asset contract, and the contract states the rule (1283:G3)", ({ step, owner }) => {
        expect(stagePart(ASSET_STEPS[step].from, ASSET_STEPS[step].to)).toContain("nxs-assets");
        expect(flat(ASSET_CONTRACT)).toMatch(owner);
    });

    it("recovers a resumed draft's assets from the stored check result and never from its prose (1283:G33)", () => {
        const resume: string = stagePart("**Recovering asset state on resume.**", "\n2. ");
        expect(resume).toMatch(/Look for `assets\.json` in the draft's folder/);
        expect(resume).toMatch(/\*\*Present\*\* → load \*\*`nxs-assets`\*\*, then re-run the intake step with the `path` of every entry in its `assets` list, in order/);
        expect(resume).toMatch(/non-zero exit stops the run.*`unsupported` sets `ASSETS = none`, `declared` sets the four values/);
        expect(resume).toMatch(/\*\*Absent\*\* →.*Set `ASSETS = none`/);
        expect(resume).toMatch(/Never derive the declared list from the draft's prose/);
        expect(stagePart("- `revise` → stop.", "\n\n")).toMatch(/Leave `\$\{DRAFT_DIR\}\/assets\.json` beside the draft/);
    });

    it("files without the assets, and says so once, where no store is declared", () => {
        expect(stagePart(ASSET_STEPS.check.from, ASSET_STEPS.check.to)).toMatch(/"state": "unsupported".*say once on the console.*Set `ASSETS = none` and draft with no reference to the files/);
    });

    it("names each file, the store and who can see it at approval, before the first create call (1283:G34)", () => {
        const line: number = STAGE.indexOf("**Assets:** <n> file(s) → `<ASSET_STORE>` (<public | private>) — <file names, comma-separated>");
        expect(STAGE).toContain("The store is public and the issues repository is private: these files will be world-readable while the issues are not.");
        expect(STAGE).toContain("HTML pages are linked as source, because no `asset-renderer` is configured.");
        expect(line).toBeGreaterThan(STAGE.indexOf("## Phase 5"));
        expect(line).toBeLessThan(STAGE.indexOf("## Phase 6"));
        expect(STAGE.indexOf("nexus epic-file --draft")).toBeGreaterThan(STAGE.indexOf("## Phase 6"));
    });
});

describe("the planning invariants", () => {
    it("stand in one block before the first phase, which states both rules (1283:G10)", () => {
        expect(STAGE.split(`\n${INVARIANTS_HEADING}\n`)).toHaveLength(2);
        expect(STAGE.indexOf(INVARIANTS_HEADING)).toBeLessThan(STAGE.indexOf("\n## Phase 0"));
        const block: string = invariantsBlock();
        expect(block).toMatch(/Planning commits nothing/);
        expect(block).toMatch(/Nothing is written to GitHub before the lead's explicit choice at a gate/);
    });

    it.each([
        { fact: "the issues are the source of truth", states: /GitHub issues are the source of truth/ },
        { fact: "the draft lives only in the run folder", states: /draft lives only in the run folder/ },
        { fact: "the queue entry is created at close", states: /queue entry is created at close/ },
        { fact: "the initiative's context stays on its issue", states: /planning context[^.]*on the initiative issue/ },
    ])("carry what the removed statements said: $fact (1283:G10)", ({ states }) => {
        expect(invariantsBlock()).toMatch(states);
    });

    it("are stated nowhere else, except at a stop, in a line for the lead, or as another rule (1283:G11)", () => {
        const statements: string[] = sentencesOutsideInvariants().filter((sentence: string) => INVARIANT_WORDS.test(sentence));
        const restated: string[] = statements.filter((sentence: string) => !sentence.includes(INVARIANTS_REFERENCE) && !KEPT_STATEMENTS.some(({ text }) => text.test(sentence)));
        expect(statements.length).toBeGreaterThan(10);
        expect(restated).toEqual([]);
    });

    it.each(KEPT_STATEMENTS)("leave $why where it acts (1283:G11)", ({ text }) => {
        expect(sentencesOutsideInvariants().some((sentence: string) => text.test(sentence))).toBe(true);
    });

    it.each([
        { step: "the sharpness gate", from: "- **override** → continue", to: "### Sizing rubric" },
        { step: "the stubs filing", from: "## Phase 2b", to: "**In intent mode, ask the feature question first.**" },
        { step: "the draft", from: "## Phase 4 —", to: "## Phase 4b" },
        { step: "the filing call that files the deferral stub", from: "5. **Make the filing call", to: "```bash" },
    ])("are referred to by name at $step (1283:G11)", ({ from, to }) => {
        expect(stagePart(from, to)).toContain(INVARIANTS_REFERENCE);
    });
});

describe("the mandatory stops", () => {
    it.each(MANDATORY_STOPS)("$stop: is still mandatory, in $phase with the same options (1283:G12)", ({ phase, mark, from, to, options }) => {
        expect(phases(STAGE)[phase]).toContain(mark);
        const gate: string = stagePart(from, to);
        const offered: string[] = [...gate.matchAll(/(?:\| |- ")\*\*([a-z][a-z -]*)\*\*/g)].map((m: RegExpMatchArray) => m[1]);
        expect(offered).toEqual(options);
    });

    it("are six marks and no more (1283:G12)", () => {
        expect(STAGE.match(/MANDATORY STOP/g)).toHaveLength(MANDATORY_STOPS.length);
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
    it.each([
        { result: "the checker's list", step: STEPS[2], handled: /Transcribe it; derive nothing/, described: /each band in the order the/ },
        { result: "a set that is not closed", step: STEPS[3], handled: /refused selection\*\* returns to the approval choice.*both stories of a set that is not closed/, described: /the arm could never fire/ },
        { result: "a body that does not derive clean", step: STEPS[4], handled: /`refusals`: mend what changes no approved text[^.]*\. Otherwise \*\*file nothing\*\* and report each reason/, described: /The assertion covers a surviving template placeholder/ },
    ])("keeps what the stage does with $result and drops the description (1283:G30)", ({ step, handled, described }) => {
        const part: string = stagePart(step.from, step.to);
        expect(part).toMatch(handled);
        expect(part).not.toMatch(described);
    });

    it("keeps all three outcomes of the epic gate apart: blocking, an observation, an open clarification (1283:G30)", () => {
        const gate: string = stagePart(STEPS[1].from, STEPS[1].to);
        expect(gate).toMatch(/blocking razor finding is a high finding: do not render the Phase 5 digest/);
        expect(gate).toMatch(/mechanism observations\*\* do not block[^.]*\. Carry each into the Phase 5 digest/);
        expect(gate).toMatch(/Decision-required item\*\* → take it to the \*\*Phase 5 open-questions gate\*\*/);
    });
});

/** Each passage that repeated a command's usage: where it stood, what a run still does there, and the usage that says the rest. */
const USAGE_RESTATED: { passage: string; from: string; to: string; handled: RegExp[]; described: RegExp; usage: RegExp }[] = [
    {
        passage: "the plan check",
        from: "**Plan intake",
        to: "Read the plan in full",
        handled: [/Non-zero exit → stop before drafting and report the diagnostic verbatim/, /record `PLAN`.*`PLAN_NAME`.*`PLAN_KEPT_AS`/],
        described: /missing-plan|empty-plan/,
        usage: /a missing or empty plan exits 1 as missing-plan or empty-plan, naming the file/,
    },
    {
        passage: "the context lookup and the restamp",
        from: "**Promotion under an initiative also reads",
        to: "Under an initiative, the initiative's body",
        handled: [
            /`context-changed` → ask the lead to accept or restore/,
            /When `baseline` is `not-found`, say that/,
            /non-zero restamp exit stops the run the same way/,
            /Any other non-zero exit → stop before drafting/,
            /`no-initiative`/,
            /`body-only`/,
            /`context`\*\*: say whether/,
        ],
        described: /comments-unreadable|context-missing|an editor without write access/,
        usage: /exits 1 \(context-missing, context-changed, comments-unreadable, legacy-folder\).*Refuses \(exit 1\) an editor without write access/,
    },
    {
        passage: "the run folder",
        from: "**Establish the run folder",
        to: "## Resolve the feature",
        handled: [/Capture the `path` it prints as \*\*`RUN_DIR`\*\*/],
        described: /It creates \(or, on a resume, reuses\)/,
        usage: /Create \(or reuse\) the run's planning folder and print \{ path \}/,
    },
    {
        passage: "the feature listing",
        from: "**List the features first.**",
        to: "1. **Promotion mode**",
        handled: [/On `"off"`/, /On any other answer/, /non-zero exit stops the run with nothing filed: report its stderr line/],
        described: /each with `number`, `name`/,
        usage: /List every feature issue, open and closed.*features: \[\{ number, name, state, featurePath, statement, retired \}\]/,
    },
    {
        passage: "the feature issue lookup",
        from: "### Feature issue lookup",
        to: "**The feature batch.**",
        handled: [/\*\*`off`\*\*/, /`type-missing`\*\* \(exit 1\)/, /\*\*`file-new`\*\*/, /\*\*`reuse`\*\*/, /non-zero exit stops the run: report the stderr line and \*\*file nothing\*\*/],
        described: /`not-a-feature`|It read nothing from GitHub/,
        usage: /ambiguous, not-a-feature or an unreadable listing exits 1, naming why/,
    },
    {
        passage: "closing the feature issue",
        from: "Then close it, before the epic",
        to: "**Naming the feature issue.**",
        handled: [/If it exits non-zero, still file the epic and stubs, then report the run incomplete/, /never close or reopen a feature issue this run did not file/],
        described: /is repeat-safe/,
        usage: /Close the feature issue the run's own ledger records for <path>, if it is still open\. Repeat-safe/,
    },
    {
        passage: "rendering and posting the initiative's context",
        from: "**Render the body with its context.**",
        to: "**Then name the initiative as each stub's parent.**",
        handled: [/Use `rendered\/body\.md` as the work item's body/, /With none.*there is nothing to post/, /If it exits non-zero, stop and report the run incomplete, naming the part/, /render again with `--headroom <characters>` larger than before/, /keep the new `parts` and `where`/],
        described: /sits collapsed in the body|skips a part already there/,
        usage: /The context stays in the body, collapsed, when it fits; otherwise it is split into numbered parts.*A part already on the issue is skipped/,
    },
    {
        passage: "the reading list",
        from: "**Propose the reading list**",
        to: "## Phase 4b",
        handled: [/An empty store or no match leaves `concepts: \[\]`; that is not an error/, /Never write page text onto the draft or any issue/],
        described: /as whole phrases|one step away/,
        usage: /active pages' titles and aliases as whole phrases, add the pages they name one step away, cap the list at seven \(direct matches first/,
    },
    {
        passage: "applying the reading list",
        from: "### Applying the approved set",
        to: "## Phase 6",
        handled: [/refused selection\*\* returns to the approval choice/, /Create no issue/],
        described: /It refuses a page that was not offered/,
        usage: /refuses a page that was not offered and any set larger than seven/,
    },
    {
        passage: "the checker's second run",
        from: "2. **Re-run the gate**",
        to: "## Phase 6",
        handled: [/Re-run the gate/],
        described: /It checks closure again/,
        usage: /the set is closed under its blockers.*the complexity rollup and the design warrant describe the stories actually filed/,
    },
];

describe("a passage that repeated a command's usage", () => {
    it.each(USAGE_RESTATED)("keeps what the stage does with each result, and the usage says the rest: $passage (1283:G30)", ({ from, to, handled, described, usage }) => {
        const part: string = stagePart(from, to);
        for (const action of handled) expect(part).toMatch(action);
        expect(part).not.toMatch(described);
        expect(flat(VERB_USAGES.join("\n"))).toMatch(usage);
    });
});

describe("the history of the stage", () => {
    it.each(HISTORY)("is gone from the instructions: $passage (1283:G13)", ({ gone }) => {
        expect(flat(STAGE)).not.toMatch(gone);
    });

    it.each(HISTORY)("is kept in the design document under the heading it came from: $passage (1283:G14)", ({ heading, kept }) => {
        expect(headings(STAGE)).toContain(heading);
        expect(keptUnder(`${heading}\n`)).toMatch(kept);
    });

    it("stands under the stage's own headings, in the stage's order (1283:G14)", () => {
        const stage: string[] = headings(STAGE);
        const document: string[] = headings(fs.readFileSync(DESIGN_DOCUMENT, "utf8")).slice(1);
        expect(document.length).toBeGreaterThan(5);
        expect(document).toEqual(stage.filter((heading: string) => document.includes(heading)));
    });
});

describe("an instruction that stood inside a historical passage", () => {
    it("stays in the stage: a resumed draft's recorded feature is the default answer (1283:G13, 1283:G32)", () => {
        expect(stagePart("## Resolve the feature", "### Feature issue lookup")).toMatch(/resumed draft\*\*.*`feature` and `feature_path`.*Offer that feature as the default answer/);
    });

    it.each([
        { instruction: "a filed epic's number is reused", from: "5. **Make the filing call", to: "## Phase 7", text: /repeat the same call: it files only what is missing/ },
        { instruction: "the same gist is posted under its marker", from: "5. **Post the marked gist comment", to: "\n6. ", text: /the same text already in the body, unedited.*under the marker, and post it.*nexus:discovery-gists/ },
        { instruction: "a query for planned work excludes the stubs", from: "- **A stub is an epic issue", to: "\n\n", text: /carries that negation; ask for it \(`nexus config backlog-query --form exclude`\)/ },
        { instruction: "a foggy intent stops and is sent to discovery", from: "# What this command does", to: "## Planning invariants", text: /stops there and recommends `\/nxs\.discover`, with an explicit override/ },
        { instruction: "the epic gets none of the dropped sections", from: "## Epic document structure", to: "## Guidelines", text: /Add no timeline table, complexity appendix, glossary or Business Value section/ },
        { instruction: "references stay bare and are qualified elsewhere", from: "## Epic document structure", to: "## Guidelines", text: /all stay bare in every materialized epic.*qualifies it \*there\*, per the \*\*`nxs-issue-reference`\*\* skill, never inside `epic\.md` itself/ },
    ])("stays in the stage: $instruction (1283:G13)", ({ from, to, text }) => {
        expect(stagePart(from, to)).toMatch(text);
    });
});

describe("the design document", () => {
    it("is named by no shipped component (1283:G15)", () => {
        const components: string = path.join(REPO_ROOT, "components");
        const files: string[] = fs.readdirSync(components, { recursive: true, encoding: "utf8" }).filter((file: string) => fs.statSync(path.join(components, file)).isFile());
        expect(files).toContain(path.join("commands", "nxs.epic.md"));
        expect(files.filter((file: string) => /epic-stage(?:\.md)?\b/.test(fs.readFileSync(path.join(components, file), "utf8")))).toEqual([]);
    });

    it("is named by the contributor guide (1283:G15)", () => {
        expect(fs.readFileSync(path.join(REPO_ROOT, "CONTRIBUTING.md"), "utf8")).toContain("docs/design/epic-stage.md");
        expect(fs.existsSync(DESIGN_DOCUMENT)).toBe(true);
    });
});

describe("a reason no owner gives", () => {
    it("is kept in the design document, under the phase it came from (1283:G14)", () => {
        expect(keptUnder("Phase 0 ")).toMatch(/would file the draft's local paths into the issues/);
        expect(keptUnder("Phase 0 ")).toMatch(/The intake file is the record of what the lead declared/);
        expect(keptUnder("Phase 0 ")).toMatch(/There is no committed queue entry to resume/);
        expect(keptUnder("Phase 4 ")).toMatch(/Success Metric 1/);
        expect(keptUnder("Phase 5 ")).toMatch(/there is nothing to clean up/);
        expect(keptUnder("Phase 4 ")).toMatch(/The frontmatter is embedded onto the epic issue as its meta block/);
        expect(keptUnder("Phase 4 ")).toMatch(/a revise at the gate costs nothing/);
        expect(keptUnder("Phase 4 ")).toMatch(/an item drawn from the plan can be cited as asked/);
        expect(keptUnder("Phase 5 ")).toMatch(/asserts a necessity the epic does not have/);
        expect(keptUnder("Phase 5 ")).toMatch(/A stale banner asserts a sizing the epic no longer has/);
        expect(keptUnder("Phase 6 ")).toMatch(/The two files have different jobs/);
    });
});

describe("the ordinary test run", () => {
    it("collects no trial: every project takes spec files only, and the trials are in eval files (1283:G36)", async () => {
        const root: { default: { test: { projects: string[] } } } = await import(path.join(REPO_ROOT, "vitest.config.mts"));
        expect(root.default.test.projects).toEqual(["libs/*/vitest.config.mts"]);
        const configs: string[] = fs.readdirSync(path.join(REPO_ROOT, "libs")).map((lib: string) => path.join(REPO_ROOT, "libs", lib, "vitest.config.mts")).filter((file: string) => fs.existsSync(file));
        expect(configs.length).toBeGreaterThan(5);
        for (const file of configs) {
            const project: { default: { test: { include: string[] } } } = await import(file);
            for (const pattern of project.default.test.include) expect(pattern, file).toMatch(/\.\{test,spec\}\.\{[a-z,]+\}$/);
        }
        const harness: string[] = fs.readdirSync(path.join(REPO_ROOT, "libs", "eval-harness", "src"));
        expect(harness.filter((file: string) => /\.eval\.ts$/.test(file)).length).toBeGreaterThan(0);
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
