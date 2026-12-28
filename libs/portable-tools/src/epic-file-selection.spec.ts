/**
 * Story #1315 — the command applies the reviewer's selected numbers to the draft before filing, and
 * can stop before the first GitHub write.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { checklist, type ChecklistItem } from "@nexus/scope-razor/offer";
import { smallestUsableVersion, storyTitles } from "@nexus/scope-razor/ordering";
import { describe, expect, it } from "vitest";
import { type Created, type DraftStory, FAIL, type Outcome, type Platform, type Run, checkout, draftText, file, platform } from "./epic-file-fixtures.js";

/** A small seeded generator, so a failing property case can be replayed from its seed. */
function chooser(seed: number): (limit: number) => number {
    let state: number = seed * 2654435761 + 1;
    return (limit: number): number => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return Math.floor((state / 2147483648) * limit);
    };
}

const INPUTS = { "epic-file.inputs.json": JSON.stringify({ stub: { line: "Users still cannot export.", estimate: "S" } }) };

const offered = (listed: number, overflow: number): string =>
    JSON.stringify({
        listed: Array.from({ length: listed }, (_: unknown, i: number) => ({ page: `page-${i}`, reason: "matched" })),
        overflow: Array.from({ length: overflow }, (_: unknown, i: number) => ({ page: `spare-${i}`, reason: "matched" })),
    });

const concepts = (count: number): string => `[${Array.from({ length: count }, (_: unknown, i: number) => `"page-${i}"`).join(", ")}]`;

/** Alpha is the smallest usable version; Beta waits on it; Gamma is model-added. */
const STORIES: DraftStory[] = [
    { title: "Alpha", criteria: ['- [ ] Alpha works `[asked: "do it"]`', "- [ ] Alpha also logs `[inferred]`"] },
    { title: "Beta", blockedBy: ["Alpha"], unticked: true },
    { title: "Gamma", unticked: true, inferred: true },
];

function prepared(stories: DraftStory[] = STORIES, frontmatter: Record<string, string> = {}, run: Record<string, string> = {}): Run {
    return checkout(draftText(stories, { frontmatter }), { run: { ...INPUTS, ...run } });
}

const read = (run: Run): string => fs.readFileSync(run.draft, "utf8");
const select = (run: Run, gh: Platform, numbers: string, ...more: string[]): Outcome => file(run, gh, ["--draft", run.draft, "--select", numbers, ...more]);
const stop = (run: Run, gh: Platform, ...more: string[]): Outcome => file(run, gh, ["--draft", run.draft, "--stop-before-filing", ...more]);
const items = (run: Run): ChecklistItem[] => checklist(read(run));

/** The number the printed checklist gives the line holding `text`. */
function numberFor(draft: string, text: string): number {
    return (checklist(draft).find((item: ChecklistItem) => item.text === text) as ChecklistItem).number;
}

const stories = (gh: Platform): string[] => gh.created.filter((c: Created) => c.labels.includes("story")).map((c: Created) => c.title);
const reasons = (outcome: Outcome): string => outcome.result.refusals.map((r) => r.reason).join("\n");

/** Random independent or chained stories, some ticked, with model-added criteria and boundaries. */
function randomDraft(seed: number): DraftStory[] {
    const pick = chooser(seed);
    const count: number = 2 + pick(5);
    return Array.from({ length: count }, (_: unknown, i: number) => {
        const title = `Story ${String.fromCharCode(65 + i)}`;
        return {
            title,
            unticked: i > 0 && pick(2) === 0,
            criteria: [`- [ ] ${title} works \`[asked: "do it"]\``, `- [ ] ${title} logs \`[inferred]\``, `- [ ] ${title} retries \`[inferred]\``],
        };
    });
}

/** What a selection should file: the ticked lines with the named ones flipped. */
const flipped = (all: ChecklistItem[], numbers: number[]): ChecklistItem[] => all.filter((item: ChecklistItem) => item.filed !== numbers.includes(item.number));

describe("applying a selection", () => {
    it("files the ticked set for an empty selection (1309:G17)", () => {
        const run: Run = prepared();
        const gh: Platform = platform();
        const { code, result } = select(run, gh, "");
        expect(code).toBe(0);
        expect(stories(gh).filter((t: string) => !t.endsWith("deferred scope"))).toContain("Alpha");
        expect(stories(gh)).not.toContain("Beta");
        expect(result.filedSet).toEqual(["Alpha"]);
        expect(result.leftOut).toEqual(["Beta", "Gamma"]);
    });

    it("flips a story, a criterion, an assumption and a reading-list page by their printed numbers (1309:G17)", () => {
        const run: Run = prepared(STORIES, { concepts: concepts(2) }, { "reading-list.json": offered(2, 1) });
        const draft: string = read(run);
        const boundaries: number = checklist(draft).length;
        const numbers: number[] = [numberFor(draft, "Beta"), numberFor(draft, "Alpha also logs"), numberFor(draft, "Something holds"), boundaries + 2, boundaries + 3];
        const gh: Platform = platform();
        const { result } = select(run, gh, numbers.join(", "));
        expect(result.completion).toBe("complete");
        expect(result.filedSet).toEqual(["Alpha", "Beta"]);
        const epic: string = gh.created[0].body;
        expect(epic).not.toContain("Alpha also logs");
        expect(epic).not.toContain("Something holds");
        expect(epic).toContain('"page-0", "spare-0"');
        expect(epic).not.toContain("page-1");
    });

    it("drops the unticked criterion when another one's text mentions the asked label (1309:G17, 1309:G19)", () => {
        const criteria: string[] = [
            '- [ ] Alpha works `[asked: "do it"]`',
            "- [ ] Alpha prints an [asked: mark `[inferred]`",
            "- [ ] Alpha logs `[inferred]`",
            "- [ ] Alpha retries `[inferred]`",
        ];
        for (const [unticked, kept] of [["Alpha prints an [asked: mark", "Alpha logs"], ["Alpha logs", "Alpha retries"]]) {
            const run: Run = prepared([{ title: "Alpha", criteria }]);
            const gh: Platform = platform();
            expect(select(run, gh, String(numberFor(read(run), unticked))).code).toBe(0);
            const body: string = (gh.created.find((c: Created) => c.title === "Alpha") as Created).body;
            expect(body).not.toContain(unticked);
            expect(body).toContain(kept);
            expect(body).toContain("Alpha works");
        }
    });

    it("matches a title across dash and quote forms, as the printed checklist does (1309:G17, 1309:G19)", () => {
        const draft: string = draftText([{ title: "Alpha \u2014 the \u201cfirst\u201d" }, { title: "Beta", blockedBy: ["Alpha - the \"first\""], unticked: true }]);
        const run: Run = checkout(draft.replace(/^- \*\*Alpha .*?\*\*/m, '- **Alpha - the "first"**'), { run: INPUTS });
        const gh: Platform = platform();
        const { code, result } = select(run, gh, "2");
        expect(result.refusals).toEqual([]);
        expect(code).toBe(0);
        expect(result.filedSet).toEqual(["Alpha \u2014 the \u201cfirst\u201d", "Beta"]);
        expect(result.sequence[1].blockedBy).toEqual([result.sequence[0].issue]);
    });

    it("removes a left-out story whole when its code block holds a line like a heading (1309:G19)", () => {
        const run: Run = prepared([{ title: "Alpha" }, { title: "Beta", unticked: true, notes: "```sh\n# install\n```\n\nThe end of Beta." }]);
        stop(run, platform());
        expect(read(run)).not.toContain("The end of Beta.");
        expect(read(run)).toContain("Something holds");
    });

    it("property: the filed set is the ticked set with exactly the named lines flipped (1309:G17, 1309:G19)", () => {
        for (let seed = 1; seed <= 40; seed++) {
            const pick = chooser(seed * 7 + 3);
            const run: Run = prepared(randomDraft(seed));
            const all: ChecklistItem[] = items(run);
            const numbers: number[] = all.filter(() => pick(3) === 0).map((item: ChecklistItem) => item.number);
            const wanted: ChecklistItem[] = flipped(all, numbers);
            const titles: string[] = wanted.filter((i: ChecklistItem) => i.kind === "story").map((i: ChecklistItem) => i.text);
            if (titles.length === 0) continue;
            stop(run, platform(), "--select", numbers.join(" "));
            const after: string = read(run);
            expect([...storyTitles(after)].sort(), `seed ${seed}`).toEqual([...titles].sort());
            expect([...(smallestUsableVersion(after) ?? [])].sort(), `seed ${seed}`).toEqual([...titles].sort());
            for (const title of all.filter((i: ChecklistItem) => i.kind === "story").map((i: ChecklistItem) => i.text)) {
                expect(after.includes(`- **${title}** — blocked by`), `seed ${seed} ${title}`).toBe(titles.includes(title));
            }
            for (const item of all.filter((i: ChecklistItem) => i.kind === "criterion" || i.kind === "assumption")) {
                const kept: boolean = !numbers.includes(item.number) && (item.parent === undefined || titles.includes(item.parent));
                expect(after.includes(item.text), `seed ${seed} ${item.text}`).toBe(kept);
            }
        }
    });

    it("property: a ticked story is filed, or its title is refused with no write and no edit (1309:G17, 1309:G19)", () => {
        const parts: string[] = ["Export", "; ", "**", " - ", "import", ": ", "\u2014", "`x`"];
        for (let seed = 1; seed <= 40; seed++) {
            const pick = chooser(seed * 13);
            const title = `Beta ${Array.from({ length: 1 + pick(4) }, () => parts[pick(parts.length)]).join("")} end`;
            const run: Run = prepared([{ title: "Alpha" }, { title, unticked: true }]);
            const before: string = read(run);
            const number: number = checklist(before).filter((item: ChecklistItem) => item.kind === "story")[1].number;
            const gh: Platform = platform();
            const { code, result } = select(run, gh, String(number));
            if (code === 0) {
                expect(stories(gh), title).toHaveLength(2);
                continue;
            }
            expect(title).toMatch(/;|\*\*/);
            expect(result.refusals, title).toHaveLength(1);
            expect(result.refusals[0].numbers, title).toEqual([number]);
            expect(gh.writes(), title).toEqual([]);
            expect(read(run), title).toBe(before);
        }
    });

    it.each(["Export; import", "Export **all** data"])("refuses the ticked title '%s', which the version line cannot name (1309:G17)", (title: string) => {
        const gh: Platform = platform();
        const outcome: Outcome = select(prepared([{ title: "Alpha" }, { title, unticked: true }]), gh, "2");
        expect(outcome.code).toBe(1);
        expect(reasons(outcome)).toContain(title);
        expect(gh.writes()).toEqual([]);
    });

    it.each([
        ["an unindented wrapped line", "\nDROPPED text"],
        ["an indented wrapped line", "\n  DROPPED text"],
        ["an indented paragraph after a blank line", "\n\n  DROPPED text"],
        ["a code block with an unindented line", "\n\n  ```sh\nDROPPED\n\n# DROPPED\n  ```\n  DROPPED"],
        ["nested items", "\n  - DROPPED one\n\n    DROPPED two"],
    ])("drops a criterion and a boundary whole, with %s (1309:G19)", (_: string, more: string) => {
        const criteria: string[] = ['- [ ] Alpha works `[asked: "do it"]`', `- [ ] Alpha also logs \`[inferred]\`${more}`, "- [ ] Alpha retries `[inferred]`\nand waits"];
        const run: Run = prepared([{ title: "Alpha", criteria }]);
        fs.writeFileSync(run.draft, read(run).replace("- Something holds `[inferred]`", `- Something holds \`[inferred]\`${more}\n- Another holds \`[inferred]\`\n\nA closing remark.`));
        const numbers: number[] = [numberFor(read(run), "Alpha also logs"), numberFor(read(run), "Something holds")];
        expect(stop(run, platform(), "--select", numbers.join(",")).code).toBe(0);
        const after: string = read(run);
        expect(after).not.toMatch(/DROPPED|also logs|Something holds/);
        for (const kept of ["Alpha works", "Alpha retries `[inferred]`\nand waits", "#### Notes", "Another holds", "A closing remark."]) expect(after).toContain(kept);
    });

    it.each([
        ["an unknown line", "99", [99], "99"],
        ["a set with no story", "1", [1], "no story"],
    ])("refuses %s with no write and no edit (1309:G18)", (_: string, numbers: string, named: number[], said: string) => {
        const run: Run = prepared();
        const before: string = read(run);
        const gh: Platform = platform();
        const outcome: Outcome = select(run, gh, numbers);
        expect(outcome.code).toBe(1);
        expect(gh.writes()).toEqual([]);
        expect(read(run)).toBe(before);
        expect(outcome.result.refusals[0].numbers).toEqual(named);
        expect(reasons(outcome)).toContain(said);
    });

    it("names both stories of a set that is not closed (1309:G18)", () => {
        const run: Run = prepared();
        const before: string = read(run);
        const numbers: number[] = [numberFor(before, "Alpha"), numberFor(before, "Beta")];
        const gh: Platform = platform();
        const outcome: Outcome = select(run, gh, numbers.join(","));
        expect(reasons(outcome)).toMatch(/Beta.*Alpha/);
        expect(outcome.result.refusals[0].numbers).toEqual(numbers);
        expect(gh.writes()).toEqual([]);
        expect(read(run)).toBe(before);
    });

    it("refuses a value that is no number (1309:G18)", () => {
        const gh: Platform = platform();
        const outcome: Outcome = select(prepared(), gh, "two");
        expect(outcome.code).toBe(1);
        expect(reasons(outcome)).toContain("two");
        expect(gh.writes()).toEqual([]);
    });

    it("property: more than seven pages is refused and leaves the draft unchanged (1309:G18)", () => {
        for (let seed = 1; seed <= 15; seed++) {
            const extra: number = 1 + chooser(seed)(4);
            const run: Run = prepared(STORIES, { concepts: concepts(7) }, { "reading-list.json": offered(7, extra) });
            const before: string = read(run);
            const first: number = checklist(before).length + 8;
            const numbers: number[] = Array.from({ length: extra }, (_: unknown, i: number) => first + i);
            const gh: Platform = platform();
            const outcome: Outcome = select(run, gh, numbers.join(","));
            expect(outcome.result.refusals[0].numbers, `seed ${seed}`).toEqual(numbers);
            expect(gh.writes(), `seed ${seed}`).toEqual([]);
            expect(read(run), `seed ${seed}`).toBe(before);
        }
    });

    it("refuses any selection on a draft whose lines are already filed (1309:G18)", () => {
        const run: Run = prepared(STORIES, { link: '"#5"' });
        const before: string = read(run);
        const gh: Platform = platform();
        const outcome: Outcome = select(run, gh, "2");
        expect(outcome.result.refusals[0].numbers).toEqual([2]);
        expect(reasons(outcome)).toContain("filed");
        expect(gh.writes()).toEqual([]);
        expect(read(run)).toBe(before);
    });

    it("leaves a draft alone that needs no edit (1309:G19)", () => {
        const run: Run = prepared([{ title: "Alpha" }]);
        const before: string = read(run);
        stop(run, platform());
        expect(read(run)).toBe(before);
    });
});

describe("the complexity of a changed story set", () => {
    it.each([
        ["lower than the largest filed story", { complexity: "S" }, "M"],
        ["higher with no stated driver", { complexity: "L", complexity_drivers: "[]" }, "S"],
    ])("is refused when %s (1309:G20)", (_: string, frontmatter: Record<string, string>, size: string) => {
        const run: Run = prepared(STORIES, frontmatter);
        fs.writeFileSync(run.draft, read(run).replaceAll("**size:** S", `**size:** ${size}`));
        const gh: Platform = platform();
        const outcome: Outcome = file(run, gh);
        expect(outcome.code).toBe(1);
        expect(outcome.result.toSupply.join("\n")).toContain("complexity");
        expect(gh.writes()).toEqual([]);
    });

    it("is not judged when the story set is as drafted (1309:G20)", () => {
        const run: Run = prepared([{ title: "Alpha" }], { complexity: "L", complexity_drivers: "[]" });
        expect(file(run, platform()).code).toBe(0);
    });

    it("property: a changed set files only when the recorded complexity fits it (1309:G20)", () => {
        const ladder: string[] = ["S", "M", "L", "XL"];
        for (let seed = 1; seed <= 24; seed++) {
            const pick = chooser(seed);
            const recorded: string = ladder[pick(4)];
            const size: string = ladder[pick(2)];
            const driven: boolean = pick(2) === 0;
            const run: Run = prepared(STORIES, { complexity: recorded, complexity_drivers: driven ? "[parts meet]" : "[]" });
            fs.writeFileSync(run.draft, read(run).replaceAll("**size:** S", `**size:** ${size}`));
            const gh: Platform = platform();
            const fits: boolean = recorded === size || (ladder.indexOf(recorded) > ladder.indexOf(size) && driven);
            expect(file(run, gh).code === 0, `seed ${seed}`).toBe(fits);
            expect(gh.writes().length > 0, `seed ${seed}`).toBe(fits);
        }
    });

    it("files once the value is derived again, without applying the selection twice (1309:G20, 1309:G21)", () => {
        const run: Run = prepared(STORIES, { complexity: "L", complexity_drivers: "[]" });
        const beta = String(numberFor(read(run), "Beta"));
        select(run, platform(), beta);
        fs.writeFileSync(run.draft, read(run).replace("complexity: L", "complexity: S"));
        const gh: Platform = platform();
        const { code, result } = select(run, gh, beta);
        expect(code).toBe(0);
        expect(result.selection).toEqual({ numbers: [Number(beta)], applied: "earlier" });
        expect(result.filedSet).toEqual(["Alpha", "Beta"]);
    });
});

describe("a selection given again", () => {
    it("property: the same selection, or none, keeps the first filed set (1309:G21)", () => {
        for (let seed = 1; seed <= 30; seed++) {
            const pick = chooser(seed * 11);
            const run: Run = prepared(randomDraft(seed));
            const numbers: string = items(run)
                .filter((i: ChecklistItem) => i.kind !== "story" && pick(2) === 0)
                .map((i: ChecklistItem) => i.number)
                .join(",");
            const first: Outcome = stop(run, platform(), "--select", numbers);
            const after: string = read(run);
            for (const again of [["--select", numbers], []]) {
                const second: Outcome = stop(run, platform(), ...again);
                expect(second.code, `seed ${seed}`).toBe(0);
                expect(read(run), `seed ${seed}`).toBe(after);
                expect(second.result.filedSet, `seed ${seed}`).toEqual(first.result.filedSet);
                expect(second.result.leftOut, `seed ${seed}`).toEqual(first.result.leftOut);
            }
        }
    });

    it("files the computed set and the deferral of it after a failed run (1309:G21)", () => {
        const run: Run = prepared();
        const beta = String(numberFor(read(run), "Beta"));
        select(run, platform((args: string[]) => (args[1] === "create" ? FAIL("no permission") : undefined)), beta);
        const gh: Platform = platform();
        const { result } = select(run, gh, beta);
        expect(result.completion).toBe("complete");
        expect(stories(gh)).toEqual(expect.arrayContaining(["Alpha", "Beta"]));
        expect(result.leftOut).toEqual(["Gamma"]);
        expect(result.selection?.applied).toBe("earlier");
    });

    it("refuses another selection once one was applied (1309:G21)", () => {
        const run: Run = prepared();
        const beta = String(numberFor(read(run), "Beta"));
        stop(run, platform(), "--select", beta);
        const after: string = read(run);
        const gh: Platform = platform();
        const outcome: Outcome = select(run, gh, "1");
        expect(outcome.code).toBe(1);
        expect(reasons(outcome)).toContain("applied");
        expect(read(run)).toBe(after);
        expect(gh.writes()).toEqual([]);
    });

    it("takes another selection once the draft is put back and nothing is filed (1309:G21)", () => {
        const run: Run = prepared();
        const before: string = read(run);
        stop(run, platform(), "--select", String(numberFor(before, "Beta")));
        fs.writeFileSync(run.draft, before);
        const outcome: Outcome = stop(run, platform(), "--select", String(numberFor(before, "Gamma")));
        expect(outcome.result.filedSet).toEqual(["Alpha", "Gamma"]);
        expect(outcome.result.selection?.applied).toBe("this-call");
    });

    it("keeps the draft as the reviewer read it (1309:G21)", () => {
        const run: Run = prepared();
        const before: string = read(run);
        stop(run, platform());
        const record = JSON.parse(fs.readFileSync(path.join(run.runDir, "epic-filing.json"), "utf8")) as { selection: { before: string } };
        expect(record.selection.before).toBe(before);
    });

    it("applies a selection that was recorded but never reached the draft (1309:G21)", () => {
        const run: Run = prepared();
        const before: string = read(run);
        stop(run, platform(), "--select", String(numberFor(before, "Beta")));
        fs.writeFileSync(run.draft, before);
        expect(stop(run, platform()).result.filedSet).toEqual(["Alpha", "Beta"]);
    });

    it("refuses the same selection after a checklist line was edited, and goes on without one (1309:G21)", () => {
        const run: Run = prepared();
        const beta = String(numberFor(read(run), "Beta"));
        stop(run, platform(), "--select", beta);
        fs.writeFileSync(run.draft, read(run).replace("Something holds", "Something else holds"));
        const refused: Outcome = stop(run, platform(), "--select", beta);
        expect(refused.code).toBe(1);
        const gh: Platform = platform();
        expect(file(run, gh).result.completion).toBe("complete");
        expect(gh.created[0].body).toContain("Something else holds");
    });

    it("files only the ticked stories of a draft the lead edited to choose another set (1309:G19)", () => {
        const run: Run = prepared([{ title: "Alpha" }, { title: "Delta" }]);
        stop(run, platform());
        fs.writeFileSync(run.draft, read(run).replace("Alpha; Delta", "Alpha"));
        const gh: Platform = platform();
        const { result } = file(run, gh);
        expect(result.filedSet).toEqual(["Alpha"]);
        expect(result.leftOut).toEqual(["Delta"]);
        expect(gh.created[0].body).not.toContain("Delta works");
    });

    describe("a story deleted from the edited draft to choose another set", () => {
        /** The draft without the story's section, its ordering row and its name in the smallest usable version. */
        const without = (draft: string, title: string): string =>
            draft
                .replace(new RegExp(`### Story \\d+: ${title} [\\s\\S]*?(?=\\n### |\\n## Assumptions)`), "")
                .replace(new RegExp(`- \\*\\*${title}\\*\\* — .*\\n`), "")
                .replace(`; ${title}`, "");
        const edited = (run: Run, edit: (draft: string) => string): void => fs.writeFileSync(run.draft, edit(read(run)));

        it("is left out, and the stub lists it when it was asked for (1309:G29)", () => {
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta" }, { title: "Extra", inferred: true }]);
            stop(run, platform());
            edited(run, (draft: string) => without(without(draft, "Delta"), "Extra"));
            const gh: Platform = platform();
            const { result } = file(run, gh);
            expect(result.filedSet).toEqual(["Alpha"]);
            expect([...result.leftOut].sort()).toEqual(["Delta", "Extra"]);
            const stub: Created = gh.created.find((c: Created) => c.title.endsWith("deferred scope")) as Created;
            expect(stub.body).toContain("**candidate stories:** Delta\n");
        });

        it("stays left out through further edits, until the draft holds it again (1309:G29)", () => {
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta" }, { title: "Omega" }]);
            stop(run, platform());
            const whole: string = read(run);
            edited(run, (draft: string) => without(draft, "Delta"));
            stop(run, platform());
            edited(run, (draft: string) => without(draft, "Omega"));
            expect([...stop(run, platform()).result.leftOut].sort()).toEqual(["Delta", "Omega"]);
            edited(run, () => without(whole, "Omega"));
            expect(stop(run, platform()).result.leftOut).toEqual(["Omega"]);
        });

        it("makes the recorded complexity one to check again (1309:G20)", () => {
            const many: DraftStory[] = ["Alpha", "Beta", "Gamma", "Delta", "Omega"].map((title: string) => ({ title }));
            const run: Run = prepared(many, { complexity: "L", complexity_drivers: "[]" });
            stop(run, platform());
            edited(run, (draft: string) => ["Beta", "Gamma", "Delta", "Omega"].reduce(without, draft));
            const gh: Platform = platform();
            const { result } = file(run, gh);
            expect(result.toSupply.join("\n")).toContain("complexity");
            expect(gh.writes()).toEqual([]);
        });

        const retitled = (draft: string, title: string): string =>
            draft.replace(`: ${title} \``, `: ${title} two \``).replace(`**${title}**`, `**${title} two**`).replace(`; ${title}`, `; ${title} two`);

        it("is not left out when it was only given another title after its text was edited (1309:G30)", () => {
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta", notes: "One." }]);
            stop(run, platform());
            edited(run, (draft: string) => draft.replace("One.", "Two."));
            stop(run, platform());
            edited(run, (draft: string) => retitled(draft, "Delta"));
            const { result } = file(run, platform());
            expect(result.filedSet).toEqual(["Alpha", "Delta two"]);
            expect(result.leftOut).toEqual([]);
            expect(result.deferralStub).toBeNull();
            expect(result.warnings.join("\n")).not.toContain("Delta");
        });

        it("is warned about beside a new title, and changing the title alone undoes the deferral (1309:G22, 1309:G30)", () => {
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta" }]);
            stop(run, platform());
            edited(run, (draft: string) => retitled(draft, "Delta").replace("Delta works", "Delta runs"));
            const warned: Outcome = stop(run, platform());
            expect(warned.result.leftOut).toEqual(["Delta"]);
            expect(warned.result.warnings.join("\n")).toMatch(/'Delta'.*'Delta two'/);
            edited(run, (draft: string) => draft.replaceAll("Delta two", "Delta"));
            expect(stop(run, platform()).result.leftOut).toEqual([]);
            edited(run, (draft: string) => retitled(draft, "Delta"));
            const { result } = file(run, platform());
            expect(result.filedSet).toEqual(["Alpha", "Delta two"]);
            expect(result.leftOut).toEqual([]);
            expect(result.deferralStub).toBeNull();
        });

        it("is left out although a story with the same text was given another title (1309:G29)", () => {
            const criteria: string[] = ['- [ ] It works `[asked: "do it"]`'];
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta", criteria }, { title: "Omega", criteria }]);
            stop(run, platform());
            edited(run, (draft: string) => without(retitled(draft, "Delta"), "Omega"));
            const { result } = file(run, platform());
            expect(result.filedSet).toEqual(["Alpha", "Delta two"]);
            expect(result.leftOut).toEqual(["Omega"]);
            expect(result.deferralStub).not.toBeNull();
            // Which of the two was retitled cannot be told, so both names are shown.
            expect(result.warnings.join("\n")).toMatch(/'Omega'.*'Delta two'/);
        });

        it("is not left out when it was only given another title (1309:G30)", () => {
            const run: Run = prepared([{ title: "Alpha" }, { title: "Delta" }]);
            stop(run, platform());
            edited(run, (draft: string) => draft.replace(": Delta `", ": Delta two `").replace("**Delta**", "**Delta two**").replace("; Delta", "; Delta two"));
            const gh: Platform = platform();
            const { result } = file(run, gh);
            expect(result.filedSet).toEqual(["Alpha", "Delta two"]);
            expect(result.leftOut).toEqual([]);
            expect(result.deferralStub).toBeNull();
        });
    });

    it("refuses another selection after the first write (1309:G21)", () => {
        const run: Run = prepared();
        select(run, platform((args: string[]) => (args[1] === "create" && args.includes("Alpha") ? FAIL() : undefined)), "");
        const gh: Platform = platform();
        const outcome: Outcome = select(run, gh, "2");
        expect(outcome.code).toBe(1);
        expect(gh.writes()).toEqual([]);
    });
});

describe("the stop before filing", () => {
    it("writes nothing and names the filed set, the rest and the steps that remain (1309:G22)", () => {
        const run: Run = prepared();
        const gh: Platform = platform();
        const { code, result } = stop(run, gh);
        expect(code).toBe(0);
        expect(gh.writes()).toEqual([]);
        expect(result.ended).toBe("stopped");
        expect(result.completion).toBe("incomplete");
        expect(result.filedSet).toEqual(["Alpha"]);
        expect(result.leftOut).toEqual(["Beta", "Gamma"]);
        expect(result.remaining.join("\n")).toMatch(/epic[\s\S]*Alpha[\s\S]*deferral stub/);
        expect(fs.existsSync(run.runDir)).toBe(true);
    });

    it("names a missing value and a complexity to derive again, and still stops (1309:G22)", () => {
        const run: Run = checkout(draftText(STORIES, { frontmatter: { complexity: "L", complexity_drivers: "[]" } }));
        const gh: Platform = platform();
        const { code, result } = stop(run, gh);
        expect(code).toBe(0);
        expect(result.ended).toBe("stopped");
        expect(result.toSupply.join("\n")).toContain("stub.line");
        expect(result.toSupply.join("\n")).toContain("complexity");
        expect(result.filedSet).toEqual(["Alpha"]);
        expect(gh.writes()).toEqual([]);
    });

    it("only reports what remains on a partly filed run (1309:G22)", () => {
        const run: Run = prepared([{ title: "Alpha" }, { title: "Beta" }]);
        const first: Platform = platform((args: string[]) => (args[1] === "create" && args.includes("Beta") ? FAIL() : undefined));
        file(run, first);
        const gh: Platform = platform();
        const { code, result } = stop(run, gh);
        expect(code).toBe(0);
        expect(gh.writes()).toEqual([]);
        expect(result.epic?.created).toBe("earlier");
        expect(result.stories.map((s) => s.title)).toEqual(["Alpha"]);
        expect(result.filedSet).toEqual(["Alpha", "Beta"]);
        expect(result.remaining.join("\n")).toContain("Beta");
    });

    it("names linking the stories and recording their blockers until that was done (1309:G22)", () => {
        const run: Run = prepared([{ title: "Alpha" }, { title: "Beta", blockedBy: ["Alpha"] }]);
        let broken = "dependencies/blocked_by";
        const gh: Platform = platform((args: string[]) => (broken !== "" && args.join(" ").includes(broken) ? FAIL("down") : undefined));
        expect(file(run, gh).result.stories).toHaveLength(2);
        const before: number = gh.writes().length;
        const steps = (): string => stop(run, gh).result.remaining.join("\n");
        expect(steps()).toMatch(/blockers/);
        expect(gh.writes()).toHaveLength(before);
        broken = "addSubIssue";
        gh.issues["102"].parent = null;
        file(run, gh);
        expect(steps()).toMatch(/link the stories/);
        broken = "sub_issues?";
        file(run, gh);
        broken = "";
        expect(steps()).not.toMatch(/blockers/);
    });

    it.each([
        ["marked", ["feature"], false],
        ["not marked", [], true],
    ])("names closing the open feature issue of a partly filed run, %s (1309:G22, 1309:G24)", (_: string, labels: string[], marking: boolean) => {
        const run: Run = checkout(draftText([{ title: "Alpha" }], { frontmatter: { feature: '"Onboarding"', feature_path: "docs/features/onboarding" } }), {
            github: { features: "labels", "feature-label": "feature" },
            run: { "epic-file.inputs.json": JSON.stringify({ statement: "New users reach a first result." }) },
        });
        const gh: Platform = platform((args: string[]) => (args.includes("PATCH") ? FAIL("down") : undefined));
        file(run, gh);
        gh.issues["100"].labels = labels;
        const before: number = gh.writes().length;
        const open: Outcome = stop(run, gh);
        expect(open.result.remaining.join("\n")).toMatch(/close .*#100/);
        expect(/mark #100/.test(open.result.remaining.join("\n"))).toBe(marking);
        gh.issues["100"].state = "closed";
        expect(stop(run, gh).result.remaining.join("\n")).not.toMatch(/close .*#100/);
        expect(gh.writes()).toHaveLength(before);
    });

    it("is followed by the same call without it, which files (1309:G22)", () => {
        const run: Run = prepared();
        stop(run, platform());
        const gh: Platform = platform();
        expect(file(run, gh).result.completion).toBe("complete");
        expect(stories(gh)).toContain("Alpha");
    });
});
