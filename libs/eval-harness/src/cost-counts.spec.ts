import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readCounts } from "./counts";
import { readFilesRead, type FileRead, type FilesReadInput } from "./files-read";
import { streams, surroundings, plainTask, usage } from "./suite-test-support";
import { CHECKOUT, cleanTmpDirs, makeRng } from "./test-support";
import { runTrial, type QueryFn, type TrialResult } from "./trial-runner";

afterEach(cleanTmpDirs);

const turn = (id: string, parent: string | null = null, content: unknown[] = []): unknown => ({ type: "assistant", parent_tool_use_id: parent, message: { id, content } });
const result = (modelUsage: unknown): unknown => ({ type: "result", subtype: "success", is_error: false, result: "done", modelUsage });

describe("a trial's tokens and turns", () => {
    it("(1292:G14) totals every model the run used, cache reads included, with the four parts beside it", async () => {
        const trial: TrialResult = await runTrial({
            ...surroundings(streams(turn("a"), turn("a"), turn("b"), turn("c", "toolu_1"), result({ main: usage(10, 20, 300, 4), agent: usage(1, 2, 3, 4) }))),
            task: plainTask("t"),
        });
        expect(trial.counts.tokens).toEqual({ input: 11, output: 22, cacheRead: 303, cacheWrite: 8, total: 344 });
        expect(trial.counts.turns).toBe(2);
        expect(trial.counts.subagentTurns).toBe(1);
        expect(JSON.parse(fs.readFileSync(trial.folder.result, "utf8")).counts.tokens.total).toBe(344);
    });

    it("(1292:G14) asks for the subagents' whole conversation, and counts no token from outside the run's result", async () => {
        let forwarded: boolean | undefined;
        const spy: QueryFn = async function* ({ options }) {
            forwarded = options.forwardSubagentText;
            yield result({ main: usage(1, 1) });
        };
        const trial: TrialResult = await runTrial({ ...surroundings(spy), task: plainTask("t") });
        expect(forwarded).toBe(true);
        expect(trial.counts.tokens?.total).toBe(2);
    });

    it("(1292:G14) property: the total is the sum of every part of every model", () => {
        const rng: () => number = makeRng(129214);
        const n = (): number => Math.floor(rng() * 100000) + 1;
        for (let i = 0; i < 100; i++) {
            const models: Record<string, Record<string, number>> = {};
            let total = 0;
            for (let m = Math.floor(rng() * 4); m >= 0; m--) {
                const parts: number[] = [n(), n(), n(), n()];
                models[`m${m}`] = usage(parts[0], parts[1], parts[2], parts[3]);
                total += parts.reduce((a, b) => a + b, 0);
            }
            expect(readCounts([result({ stale: usage(9, 9) }), result(models)]).tokens?.total).toBe(total);
        }
    });

    it("(1292:G15) reports a count that cannot be read as not available, never as zero", async () => {
        const trial: TrialResult = await runTrial({ ...surroundings(streams({ type: "system", subtype: "init" })), task: plainTask("t") });
        expect(trial.counts).toEqual({ tokens: null, turns: null, subagentTurns: null });
    });

    it("(1292:G15) property: with no readable usage or turn, no count is ever zero", () => {
        const unreadable: unknown[] = [undefined, {}, { m: {} }, { m: usage(0, 0) }, { m: { inputTokens: "3" } }, "nope", null];
        for (const modelUsage of unreadable) {
            const counts = readCounts([result(modelUsage)]);
            expect(counts.tokens).toBeNull();
            expect(counts.turns).toBeNull();
        }
    });
});

const call = (id: string, name: string, input: Record<string, unknown>, parent: string | null = null): unknown => turn(`m-${id}`, parent, [{ type: "tool_use", id, name, input }]);
const toolError = (id: string): unknown => ({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: true }] } });

/** A trial folder's three roots, as the list names files against them. */
function places(root = "/trials/one"): Omit<FilesReadInput, "messages"> {
    return { invocation: "/nxs.epic add a thing", repo: `${root}/repo`, config: `${root}/config`, home: `${root}/home`, checkout: CHECKOUT };
}

const names = (messages: unknown[], at = places()): string[] => (readFilesRead({ ...at, messages: [turn("start"), ...messages] }) ?? []).map((f: FileRead) => f.name);

describe("the files a trial read", () => {
    it("(1292:G16) holds the stage file, skills, agents, read files and printed files, in order of first reading", () => {
        const at = places();
        const files = readFilesRead({
            ...at,
            messages: [
                call("1", "Skill", { skill: "nxs-razor" }),
                call("2", "Read", { file_path: `${at.repo}/docs/product/context.md` }),
                call("3", "Agent", { subagent_type: "nxs-epic-gate" }),
                call("4", "Read", { file_path: "a.md" }, "3"),
                call("5", "Bash", { command: `cat ${at.config}/skills/nxs-assets/SKILL.md && head -n 5 README.md | grep x` }),
                call("6", "Read", { file_path: `${at.repo}/docs/product/context.md` }),
                call("7", "Read", { file_path: `${at.repo}/missing.md` }),
                toolError("7"),
            ],
        }) as FileRead[];
        expect(files.map((f) => f.name)).toEqual([
            "commands/nxs.epic.md",
            "skills/nxs-razor/SKILL.md",
            "docs/product/context.md",
            "agents/nxs-epic-gate.md",
            "a.md",
            "skills/nxs-assets/SKILL.md",
            "README.md",
        ]);
        expect(files.map((f) => f.how)).toEqual(["stage", "skill", "read", "agent", "read", "shell", "shell"]);
        expect(files.filter((f) => f.subagent).map((f) => f.name)).toEqual(["a.md"]);
    });

    it("(1292:G16) property: every file read by any route is listed once, in the order first read", () => {
        const rng: () => number = makeRng(129216);
        const at = places();
        const routes: Array<(id: string, file: string) => unknown> = [
            (id, file) => call(id, "Read", { file_path: `${at.repo}/${file}` }),
            (id, file) => call(id, "Bash", { command: `cat ${file}` }),
            (id, file) => call(id, "Read", { file_path: file }, "agent-1"),
        ];
        for (let i = 0; i < 100; i++) {
            const files: string[] = Array.from({ length: 1 + Math.floor(rng() * 12) }, () => `f${Math.floor(rng() * 6)}.md`);
            const messages: unknown[] = files.map((file, n) => routes[Math.floor(rng() * routes.length)](`${n}`, file));
            expect(names(messages, at)).toEqual(["commands/nxs.epic.md", ...new Set(files)]);
        }
    });

    it("(1292:G16) reads only what a recognised command printed", () => {
        expect(names([call("1", "Bash", { command: "sed -n '1,20p' notes.md; cat > out.md <<'EOF'\ncat not-read.md\nEOF\nls dir; echo cat x.md; cat a.md > b.md; wc -l c.md" })])).toEqual(["commands/nxs.epic.md", "notes.md"]);
        expect(names([call("1", "Bash", { command: 'cd docs && tail -n 3 "my file.md"; less < other.md' })])).toEqual(["commands/nxs.epic.md", "docs/my file.md", "docs/other.md"]);
    });

    it("(1292:G16) is part of the trial's result", async () => {
        const trial: TrialResult = await runTrial({ ...surroundings(streams(turn("a"), call("1", "Skill", { skill: "nxs-razor" }), result({ m: usage(1, 1) }))), task: plainTask("t") });
        expect(trial.filesRead?.map((f) => f.name)).toEqual(["commands/nxs.epic.md", "skills/nxs-razor/SKILL.md"]);
    });

    it("(1292:G15) reports the list as not available when the stage said nothing", () => {
        expect(readFilesRead({ ...places(), messages: [] })).toBeNull();
    });

    it("(1292:G17) names a file the same however it was reached", () => {
        const at = places();
        const ways: string[] = [`${at.config}/commands/nxs.epic.md`, path.join(CHECKOUT, "components/commands/nxs.epic.md")];
        for (const file_path of ways) {
            expect(names([call("1", "Read", { file_path })])).toEqual(["commands/nxs.epic.md"]);
        }
    });

    it("(1292:G17) property: any two trial folders give the same names for the same files", () => {
        const rng: () => number = makeRng(129217);
        const segment = (): string => `s${Math.floor(rng() * 1000)}`;
        for (let i = 0; i < 100; i++) {
            const rel = `${segment()}/${segment()}.md`;
            const lists: string[][] = [places(`/t/${segment()}-a`), places(`/u/${segment()}-b`)].map((at) =>
                names(
                    [
                        call("1", "Read", { file_path: `${at.repo}/${rel}` }),
                        call("2", "Read", { file_path: `${at.config}/skills/${rel}` }),
                        call("3", "Bash", { command: `cat ${at.home}/${rel}` }),
                    ],
                    at,
                ),
            );
            expect(lists[0]).toEqual(lists[1]);
            expect(lists[0]).toEqual(["commands/nxs.epic.md", rel, `skills/${rel}`, `~/${rel}`]);
        }
    });
});
