import { describe, expect, it } from "vitest";
import { type Judgments, type Result } from "@nexus/pr-acceptance/judgments-block";
import { checkCriterionCitations, criterionCitationProblems } from "./criterion-citations.js";
import { type Runner } from "./run.js";

function result(about: string): Result {
    return { kind: "criterion", about, verdict: "unconfirmed", files: [], looked: "src", confirmBy: "a test" };
}

function judgments(...abouts: string[]): Judgments {
    return { items: [], findings: [], deferred: [], results: abouts.map(result) } as Judgments;
}

function rng(seed: number): (n: number) => number {
    let s: number = seed;
    return (n: number): number => {
        s = (s * 1103515245 + 12345) % 2147483648;
        return s % n;
    };
}

/** A story body: `count` criteria; `idMask(k)` says whether criterion k carries an ID. */
function story(count: number, idMask: (k: number) => boolean): string {
    const lines: string[] = [];
    for (let k = 1; k <= count; k++) lines.push(idMask(k) ? `- [ ] AC${k}: text ${k}` : `- [ ] text ${k}`);
    return `## Acceptance Criteria\n\n${lines.join("\n")}`;
}

const problems = (j: Judgments, s: Map<number, string>): string[] => criterionCitationProblems(j, s).map((p) => p.about);

describe("an epic filed before this change is analyzed as today (1095:G14)", () => {
    const legacy: string = story(3, () => false);

    it("names every criterion of a story without IDs by position as AC<k> (1095:G14)", () => {
        expect(problems(judgments("#10 AC1", "#10 AC2", "#10 AC3"), new Map([[10, legacy]]))).toEqual([]);
    });

    it("reports a position that names no criterion of such a story (1095:G14)", () => {
        expect(problems(judgments("#10 AC4"), new Map([[10, legacy]]))).toEqual([]);
        expect(problems(judgments("#10 position 4"), new Map([[10, legacy]]))).toEqual(["#10 position 4"]);
    });

    it("decides each story of a mixed epic on its own (1095:G14)", () => {
        const stories: Map<number, string> = new Map([
            [10, legacy],
            [11, story(3, () => true)],
        ]);
        // Story 10 stays positional; story 11 is named by ID.
        expect(problems(judgments("#10 AC2", "11:AC2", "11:AC3"), stories)).toEqual([]);
        // Each story refuses the other's naming form.
        expect(problems(judgments("10:AC2"), stories)).toEqual(["10:AC2"]);
        expect(problems(judgments("#11 position 2"), stories)).toEqual(["#11 position 2"]);
    });

    it("reads a mixed epic's stories one at a time when publishing, reading only (1095:G14)", () => {
        const bodies: Record<string, string> = { "10": legacy, "11": story(2, () => true) };
        const calls: string[][] = [];
        const run: Runner = (cmd, args) => {
            calls.push([cmd, ...args]);
            return { status: 0, stdout: JSON.stringify({ body: bodies[args[1].split("/").at(-1) ?? ""] }), stderr: "" };
        };
        expect(checkCriterionCitations(run, ".", judgments("#10 AC1", "11:AC1", "11:AC2"), "o/r").ok).toBe(true);
        expect(calls.length).toBe(2);
        expect(calls.every((c) => c[0] === "gh" && c[1] === "api" && c.length === 3)).toBe(true);
    });

    it("holds for any mix of stories with and without IDs: each is judged by its own form (1095:G14)", () => {
        const next = rng(42);
        for (let round = 0; round < 200; round++) {
            const stories: Map<number, string> = new Map();
            const withIds: Map<number, boolean> = new Map();
            const sizes: Map<number, number> = new Map();
            for (let n = 1; n <= 4; n++) {
                const count: number = 1 + next(5);
                const ids: boolean = next(2) === 0;
                stories.set(n, story(count, () => ids));
                withIds.set(n, ids);
                sizes.set(n, count);
            }
            for (const [n, ids] of withIds) {
                const k: number = 1 + next(sizes.get(n)!);
                const byId: string[] = problems(judgments(`${n}:AC${k}`), stories);
                const byPosition: string[] = problems(judgments(`#${n} AC${k}`), stories);
                const byWord: string[] = problems(judgments(`#${n} position ${k}`), stories);
                expect(byPosition).toEqual([]); // the older spelling is right in both forms: a position, or the ID itself
                expect(byId.length === 0).toBe(ids); // qualified ID only on a story that carries IDs
                expect(byWord.length).toBe(1); // `position` names only an ID-less criterion in a story that has IDs: neither form here
            }
        }
    });
});

describe("a criterion without an ID in a story with IDs is named by position (1095:G15)", () => {
    const mixed: string = story(4, (k: number) => k !== 2 && k !== 4);

    it("is named position <k>, never AC<k> (1095:G15)", () => {
        expect(problems(judgments("#5 position 2", "#5 position 4"), new Map([[5, mixed]]))).toEqual([]);
        // AC2 is read as an ID, and the story has no such ID.
        expect(problems(judgments("#5 AC2"), new Map([[5, mixed]]))).toEqual(["#5 AC2"]);
    });

    it("leaves the criteria that carry IDs named by ID (1095:G15)", () => {
        expect(problems(judgments("5:AC1", "5:AC3"), new Map([[5, mixed]]))).toEqual([]);
        expect(problems(judgments("#5 position 1"), new Map([[5, mixed]]))).toEqual(["#5 position 1"]);
    });

    it("holds for any choice of which criteria lack an ID (1095:G15)", () => {
        const next = rng(9);
        for (let round = 0; round < 300; round++) {
            const count: number = 1 + next(7);
            const has: boolean[] = Array.from({ length: count }, () => next(2) === 0);
            if (!has.some(Boolean)) has[next(count)] = true;
            const body: string = story(count, (k: number) => has[k - 1]!);
            const stories: Map<number, string> = new Map([[3, body]]);
            for (let k = 1; k <= count; k++) {
                expect(problems(judgments(`#3 position ${k}`), stories).length === 0).toBe(!has[k - 1]);
                expect(problems(judgments(`3:AC${k}`), stories).length === 0).toBe(has[k - 1]);
            }
        }
    });
});
