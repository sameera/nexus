import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createGate, type GateScript } from "./gate";
import { readJournal } from "./journal";
import { cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";
import { runTrial, type QueryFn, type TrialOptions } from "./trial-runner";
import * as fs from "node:fs";
import { CHECKOUT } from "./test-support";

afterEach(cleanTmpDirs);

function ask(question: string, labels: string[]): Record<string, unknown> {
    return { question, header: "h", multiSelect: false, options: labels.map((label: string) => ({ label, description: "d" })) };
}

function stopInput(...questions: Record<string, unknown>[]): Record<string, unknown> {
    return { questions };
}

function newGate(script: GateScript) {
    const journal: string = path.join(makeTmpDir("gate-"), "journal.jsonl");
    return { journal, gate: createGate(script, journal) };
}

const APPROVAL: GateScript = [
    {
        name: "approval",
        questions: [
            { match: { labels: ["Approve", "Revise"] }, options: ["Approve", "Revise", "Stop"], answer: { label: "Approve" } },
            { match: { pattern: "feature" }, answer: { position: 0 } },
        ],
    },
    { name: "wrap-up", questions: [{ match: { labels: ["Done"] }, answer: { label: "Done" } }] },
];

describe("gate answers", () => {
    it("(1281:G10) answers every question of one stop from one script entry and lets the stage continue", async () => {
        const { gate } = newGate(APPROVAL);
        const input = stopInput(ask("Approve this epic?", ["Approve", "Revise", "Stop"]), ask("Which feature?", ["Epic Stage", "New feature"]));
        const decision = await gate.onQuestion(input);
        expect(decision.behavior).toBe("allow");
        const answers = (decision as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers;
        expect(answers).toEqual({ "Approve this epic?": "Approve", "Which feature?": "Epic Stage" });
        const second = await gate.onQuestion(stopInput(ask("All set?", ["Done"])));
        expect(second.behavior).toBe("allow");
        expect(gate.finish()).toEqual([]);
    });

    it("(1281:G10) property: asking the scripted stops in order is always answered with the scripted answers", async () => {
        const rng: () => number = makeRng(1288);
        for (let round = 0; round < 40; round++) {
            const stops: number = 1 + Math.floor(rng() * 4);
            const script: GateScript = [];
            const inputs: Record<string, unknown>[] = [];
            const expected: string[][] = [];
            for (let s = 0; s < stops; s++) {
                const count: number = 1 + Math.floor(rng() * 3);
                const questions = [];
                const asked = [];
                const want: string[] = [];
                for (let q = 0; q < count; q++) {
                    const labels: string[] = [`L${s}-${q}-a`, `L${s}-${q}-b`, `L${s}-${q}-c`];
                    const pick: number = Math.floor(rng() * 3);
                    const byLabel: boolean = rng() < 0.5;
                    questions.push({ match: { labels: [labels[0]] }, answer: byLabel ? { label: labels[pick] } : { position: pick } });
                    asked.push(ask(`Q ${s}-${q}`, labels));
                    want.push(labels[pick]);
                }
                script.push({ name: `stop-${s}`, questions });
                inputs.push(stopInput(...asked));
                expected.push(want);
            }
            const { gate } = newGate(script);
            for (let s = 0; s < stops; s++) {
                const d = await gate.onQuestion(inputs[s]);
                expect(d.behavior).toBe("allow");
                const answers = (d as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers;
                expect(Object.values(answers)).toEqual(expected[s]);
            }
            expect(gate.finish()).toEqual([]);
        }
    });
});

describe("a question the script does not expect", () => {
    it("(1281:G11) refuses it, interrupts the run and names the question asked and the question expected", async () => {
        const { gate } = newGate(APPROVAL);
        const decision = await gate.onQuestion(stopInput(ask("Pick a size?", ["Small", "Large"])));
        expect(decision.behavior).toBe("deny");
        expect(decision).toMatchObject({ interrupt: true });
        const reasons: string[] = gate.finish();
        expect(reasons.join("\n")).toContain("Pick a size?");
        expect(reasons.join("\n")).toContain("approval");
    });

    it("(1281:G11) refuses a question asked after the script is used up, and a stop with the wrong number of questions", async () => {
        const { gate } = newGate([{ name: "only", questions: [{ match: { labels: ["Done"] }, answer: { label: "Done" } }] }]);
        const wrongCount = await gate.onQuestion(stopInput(ask("A?", ["Done"]), ask("B?", ["Done"])));
        expect(wrongCount.behavior).toBe("deny");
        const { gate: spent } = newGate([]);
        const late = await spent.onQuestion(stopInput(ask("Late?", ["Done"])));
        expect(late).toMatchObject({ behavior: "deny", interrupt: true });
        expect(spent.finish().join("\n")).toContain("Late?");
    });

    it("(1281:G12) fails the trial when the options differ from the options the script states", async () => {
        const { gate } = newGate(APPROVAL);
        const decision = await gate.onQuestion(stopInput(ask("Approve this epic?", ["Approve", "Revise"]), ask("Which feature?", ["X"])));
        expect(decision).toMatchObject({ behavior: "deny", interrupt: true });
        const reasons: string = gate.finish().join("\n");
        expect(reasons).toContain("Approve");
        expect(reasons).toContain("Stop");
    });

    it("(1281:G12) property: a stated option list passes exactly when the offered labels equal it", async () => {
        const rng: () => number = makeRng(12);
        const pool: string[] = ["A", "B", "C", "D"];
        for (let i = 0; i < 60; i++) {
            const stated: string[] = pool.filter(() => rng() < 0.6).concat("A").filter((v, idx, arr) => arr.indexOf(v) === idx);
            const offered: string[] = pool.filter(() => rng() < 0.6).concat("A").filter((v, idx, arr) => arr.indexOf(v) === idx);
            const { gate } = newGate([{ name: "g", questions: [{ match: { labels: ["A"] }, options: stated, answer: { label: "A" } }] }]);
            const d = await gate.onQuestion(stopInput(ask("Q?", offered)));
            expect(d.behavior).toBe(JSON.stringify(stated) === JSON.stringify(offered) ? "allow" : "deny");
        }
    });
});

describe("a gate the stage never asks", () => {
    it("(1281:G13) fails the trial and names every script entry still unanswered when the stage ends", async () => {
        const { gate } = newGate(APPROVAL);
        await gate.onQuestion(stopInput(ask("Approve this epic?", ["Approve", "Revise", "Stop"]), ask("Which feature?", ["E"])));
        const reasons: string[] = gate.finish();
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toContain("wrap-up");
    });

    it("(1281:G13) property: the unanswered entries are exactly the stops not yet asked", async () => {
        for (let asked = 0; asked <= 4; asked++) {
            const script: GateScript = Array.from({ length: 4 }, (_, i) => ({ name: `s${i}`, questions: [{ match: { labels: [`x${i}`] }, answer: { label: `x${i}` } }] }));
            const { gate } = newGate(script);
            for (let i = 0; i < asked; i++) {
                await gate.onQuestion(stopInput(ask("Q", [`x${i}`])));
            }
            const named: string = gate.finish().join("\n");
            for (let i = 0; i < 4; i++) {
                expect(named.includes(`s${i}`)).toBe(i >= asked);
            }
        }
    });
});

describe("the gate record", () => {
    it("(1281:G14) lists every question asked, the options offered and the answer given, in the order asked, including the one that failed", async () => {
        const { gate, journal } = newGate(APPROVAL);
        await gate.onQuestion(stopInput(ask("Approve this epic?", ["Approve", "Revise", "Stop"]), ask("Which feature?", ["Epic Stage", "New"])));
        await gate.onQuestion(stopInput(ask("Surprise?", ["Yes", "No"])));
        const gates = readJournal(journal).filter((e) => e.kind === "gate") as unknown as {
            status: string;
            questions: { question: string; options: string[]; answer?: string }[];
        }[];
        expect(gates.map((g) => g.status)).toEqual(["answered", "unexpected"]);
        expect(gates[0].questions).toEqual([
            { question: "Approve this epic?", options: ["Approve", "Revise", "Stop"], answer: "Approve" },
            { question: "Which feature?", options: ["Epic Stage", "New"], answer: "Epic Stage" },
        ]);
        expect(gates[1].questions[0]).toMatchObject({ question: "Surprise?", options: ["Yes", "No"] });
    });

    it("(1281:G14) property: the record keeps the order the questions were asked, mixed with other entries", async () => {
        const rng: () => number = makeRng(14);
        const script: GateScript = Array.from({ length: 6 }, (_, i) => ({ name: `s${i}`, questions: [{ match: { labels: [`o${i}`] }, answer: { label: `o${i}` } }] }));
        const { gate, journal } = newGate(script);
        for (let i = 0; i < 6; i++) {
            await gate.onQuestion(stopInput(ask(`Q${i}`, [`o${i}`])));
            if (rng() < 0.5) {
                fs.appendFileSync(journal, JSON.stringify({ kind: "call", n: i }) + "\n");
            }
        }
        const order: string[] = (readJournal(journal).filter((e) => e.kind === "gate") as unknown as { questions: { question: string }[] }[]).map((g) => g.questions[0].question);
        expect(order).toEqual(["Q0", "Q1", "Q2", "Q3", "Q4", "Q5"]);
    });
});

describe("a trial with a gate script", () => {
    function trialOptions(query: QueryFn, script: GateScript): TrialOptions {
        const boundary: string = makeTmpDir("boundary-");
        fs.mkdirSync(path.join(boundary, "checkout"));
        fs.mkdirSync(path.join(boundary, "account"));
        return {
            task: { name: "gated", invocation: "/nxs.epic x", seed: { "a.md": "a" }, gate: script },
            checkout: CHECKOUT,
            trialsRoot: makeTmpDir("trials-"),
            env: { ANTHROPIC_API_KEY: "sk-test" },
            query,
            timeoutMs: 120000,
            boundary: { checkout: path.join(boundary, "checkout"), account: path.join(boundary, "account") },
        };
    }

    it("(1281:G10) passes when the stage asks the scripted stops, and the answers reach the stage", async () => {
        let received: unknown;
        const query: QueryFn = ({ options }) =>
            (async function* () {
                received = await options.canUseTool("AskUserQuestion", stopInput(ask("Done?", ["Done"])));
                yield { type: "result", subtype: "success" };
            })();
        const result = await runTrial(trialOptions(query, [{ name: "end", questions: [{ match: { labels: ["Done"] }, answer: { label: "Done" } }] }]));
        expect(result.verdict).toBe("pass");
        expect((received as { behavior: string }).behavior).toBe("allow");
        expect(readJournal(result.folder.journal).filter((e) => e.kind === "gate")).toHaveLength(1);
    });

    it("(1281:G11) fails the trial on an unexpected question, and (1281:G13) on a stop that never fired", async () => {
        const surprise: QueryFn = ({ options }) =>
            (async function* () {
                await options.canUseTool("AskUserQuestion", stopInput(ask("Surprise?", ["Yes", "No"])));
                yield { type: "result", subtype: "success" };
            })();
        const script: GateScript = [{ name: "end", questions: [{ match: { labels: ["Done"] }, answer: { label: "Done" } }] }];
        const failed = await runTrial(trialOptions(surprise, script));
        expect(failed.verdict).toBe("fail");
        expect(failed.reasons.join("\n")).toContain("Surprise?");

        const silent: QueryFn = async function* () {
            yield { type: "result", subtype: "success" };
        };
        const missed = await runTrial(trialOptions(silent, script));
        expect(missed.verdict).toBe("fail");
        expect(missed.reasons.join("\n")).toContain("end");
    });
});

const TYPED: GateScript = [{ name: "approval", questions: [{ match: { labels: ["approve", "revise"] }, answer: { text: "approve with changes 3" } }] }];

describe("a typed answer", () => {
    it("(1291:G25) reaches the stage as the answer to the question it matched, and the gate record holds it", async () => {
        const { gate, journal } = newGate(TYPED);
        const decision = await gate.onQuestion(stopInput(ask("File this epic?", ["approve", "approve with changes", "revise"])));
        expect(decision).toMatchObject({ behavior: "allow", updatedInput: { answers: { "File this epic?": "approve with changes 3" } } });
        expect(readJournal(journal)).toMatchObject([{ kind: "gate", status: "answered", questions: [{ question: "File this epic?", answer: "approve with changes 3" }] }]);
        expect(gate.finish()).toEqual([]);
    });

    it("(1291:G25) property: any text is received and recorded exactly as scripted", async () => {
        const rng: () => number = makeRng(1296);
        const alphabet = "approve revise 0123456789,\"'\n-é";
        for (let round = 0; round < 60; round++) {
            const text: string = Array.from({ length: 1 + Math.floor(rng() * 24) }, () => alphabet[Math.floor(rng() * alphabet.length)]).join("");
            const { gate, journal } = newGate([{ name: "numbers", questions: [{ match: { pattern: "numbers" }, answer: { text } }] }]);
            const decision = await gate.onQuestion(stopInput(ask("Which numbers?", [])));
            expect((decision as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers).toEqual({ "Which numbers?": text });
            expect(readJournal(journal)).toMatchObject([{ questions: [{ answer: text }] }]);
        }
    });

    it("(1291:G26) property: a question that does not match the next entry still interrupts the run", async () => {
        const rng: () => number = makeRng(26);
        const offered: string[] = ["approve", "revise", "discover", "override", "resume"];
        for (let round = 0; round < 40; round++) {
            const labels: string[] = offered.filter(() => rng() < 0.5);
            const { gate } = newGate(TYPED);
            const decision = await gate.onQuestion(stopInput(ask("Which?", labels)));
            const matching: boolean = labels.includes("approve") && labels.includes("revise");
            expect(decision.behavior).toBe(matching ? "allow" : "deny");
            if (!matching) {
                expect(decision).toMatchObject({ interrupt: true });
                expect(gate.finish().length).toBeGreaterThan(0);
            }
        }
    });
});

const AGAIN: GateScript = [
    {
        name: "approval-again",
        questions: [
            { match: { labels: ["revise"] }, answer: { label: "revise" } },
            { match: { pattern: "feature" }, answer: { position: 0 }, optional: true },
        ],
    },
];

describe("a question the stage may leave out", () => {
    it("(1291:G17) is answered when asked, and the stop is met without it", async () => {
        for (const questions of [[ask("How to resolve?", ["drop 3", "revise"])], [ask("How to resolve?", ["approve", "revise"]), ask("Which feature?", ["Notes"])]]) {
            const { gate } = newGate(AGAIN);
            const decision = await gate.onQuestion(stopInput(...questions));
            expect(decision.behavior).toBe("allow");
            expect(Object.keys((decision as unknown as { updatedInput: { answers: Record<string, string> } }).updatedInput.answers)).toHaveLength(questions.length);
            expect(gate.finish()).toEqual([]);
        }
    });

    it("(1291:G26) property: any other question beside the required one still interrupts the run", async () => {
        const rng: () => number = makeRng(2617);
        const pool: Record<string, unknown>[] = [ask("How to resolve?", ["revise"]), ask("Which feature?", ["Notes"]), ask("Delete everything?", ["yes"])];
        for (let round = 0; round < 60; round++) {
            const picked: number[] = Array.from({ length: Math.floor(rng() * 4) }, () => Math.floor(rng() * pool.length));
            const { gate } = newGate(AGAIN);
            const decision = await gate.onQuestion(stopInput(...picked.map((i: number) => pool[i])));
            const expected: boolean = picked.join() === "0" || picked.join() === "0,1";
            expect(decision.behavior).toBe(expected ? "allow" : "deny");
        }
    });
});

describe("a stop the stage may leave out", () => {
    const SCRIPT: GateScript = [
        { name: "early", questions: [{ match: { pattern: "early" }, answer: { position: 0 }, optional: true }] },
        { name: "required", questions: [{ match: { labels: ["go"] }, answer: { label: "go" } }] },
    ];

    it("is passed over when the stage asks the next one, and is not accepted afterwards", async () => {
        const { gate, journal } = newGate(SCRIPT);
        expect(await gate.onQuestion(stopInput(ask("Go?", ["go"])))).toMatchObject({ behavior: "allow" });
        expect(readJournal(journal)).toMatchObject([{ status: "answered", stop: "required" }]);
        expect(gate.finish()).toEqual([]);
        expect(await gate.onQuestion(stopInput(ask("An early one?", ["x"])))).toMatchObject({ behavior: "deny" });
    });

    it("does not stand in for the required stop, which is the one a refusal names", async () => {
        const { gate } = newGate(SCRIPT);
        expect(await gate.onQuestion(stopInput(ask("An early one?", ["x"])))).toMatchObject({ behavior: "allow" });
        expect(gate.finish().join("\n")).toContain('"required" never fired');
        const { gate: other, journal } = newGate(SCRIPT);
        expect(await other.onQuestion(stopInput(ask("Surprise?", ["x"])))).toMatchObject({ behavior: "deny", interrupt: true });
        expect(readJournal(journal)).toMatchObject([{ status: "unexpected", stop: "required" }]);
    });
});

describe("an option label marked as recommended", () => {
    const SCRIPT: GateScript = [{ name: "resume", questions: [{ match: { labels: ["resume", "new"] }, options: ["new", "resume"], answer: { label: "resume" } }] }];

    it("counts as the bare label, and the answer is the label the stage offered", async () => {
        const { gate } = newGate(SCRIPT);
        const decision = await gate.onQuestion(stopInput(ask("Resume?", ["new", "resume (Recommended)"])));
        expect(decision).toMatchObject({ behavior: "allow", updatedInput: { answers: { "Resume?": "resume (Recommended)" } } });
        expect(gate.finish()).toEqual([]);
    });

    it("is matched when the mark is on an option the script does not pick", async () => {
        const { gate } = newGate(SCRIPT);
        const decision = await gate.onQuestion(stopInput(ask("Resume?", ["new (Recommended)", "resume"])));
        expect(decision).toMatchObject({ behavior: "allow", updatedInput: { answers: { "Resume?": "resume" } } });
    });

    it("does not make any other wording of the label match", async () => {
        const { gate } = newGate(SCRIPT);
        const decision = await gate.onQuestion(stopInput(ask("Resume?", ["new", "resume the draft"])));
        expect(decision.behavior).toBe("deny");
    });
});
