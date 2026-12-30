import type { DraftSnapshot } from "./draft-snapshot.js";
import { appendJournal } from "./journal.js";
import type { Decision } from "./permission.js";

/** How a script entry recognises one question: by option labels first, else by a text pattern. */
export interface GateMatcher {
    /** Every listed label must be among the question's option labels. */
    labels?: string[];
    /** A regular expression at least one option label must match, beside every label listed. */
    labelPattern?: string;
    /** A regular expression tested against the question text, used where no labels are fixed. */
    pattern?: string;
    /** No option may carry one of these labels, where the text pattern could also fit another question. */
    withoutLabels?: string[];
}

export interface GateQuestionSpec {
    match: GateMatcher;
    /** The exact option labels the gate must offer, in order. */
    options?: string[];
    /** The answer, by option label, by zero-based position, or as typed text. */
    answer: { label: string } | { position: number } | { text: string };
    /** The stage may leave this question out of the stop; a stop of only such questions need not fire. */
    optional?: boolean;
    /** Entries of the same name are one question: once one is answered, the others are not accepted. */
    once?: string;
}

/** One stop of the stage. A stop can carry several questions, answered by one entry. */
export interface GateStop {
    name: string;
    questions: GateQuestionSpec[];
    /** The stage may ask the stop's questions in any order, each at most once. */
    anyOrder?: boolean;
}

export type GateScript = GateStop[];

export interface AskedQuestion {
    question: string;
    /** The option labels, without a trailing "(Recommended)" mark. */
    options: string[];
    /** The labels exactly as offered, stated only when a mark was taken off one. */
    offered?: string[];
}

/** An option label without the "(Recommended)" mark the question tool tells a model to add to its preferred option. */
export function bareLabel(label: string): string {
    return label.replace(/\s*\(recommended\)\s*$/i, "");
}

export interface Gate {
    /** Answers one question-tool call, or refuses it and interrupts the run. */
    onQuestion: (input: Record<string, unknown>) => Promise<Decision>;
    /** The reasons the gate script fails the trial, once the stage has ended. */
    finish: () => string[];
    /** The questions of each refused call, in the order `finish` lists their reasons. */
    refused: () => AskedQuestion[][];
    /** The questions of each answered call, in order. */
    answered: () => AskedQuestion[][];
}

function readQuestions(input: Record<string, unknown>): AskedQuestion[] {
    const raw: unknown = input.questions;
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw.map((q: unknown): AskedQuestion => {
        const item = q as { question?: unknown; options?: unknown };
        const options: unknown[] = Array.isArray(item.options) ? item.options : [];
        const offered: string[] = options.map((o: unknown) => (typeof o === "string" ? o : String((o as { label?: unknown }).label ?? "")));
        const bare: string[] = offered.map(bareLabel);
        return {
            question: typeof item.question === "string" ? item.question : "",
            options: bare,
            ...(bare.some((label: string, i: number) => label !== offered[i]) ? { offered } : {}),
        };
    });
}

function matches(spec: GateQuestionSpec, asked: AskedQuestion): boolean {
    const { labels, labelPattern, pattern, withoutLabels } = spec.match;
    if (asked.options.some((option: string) => withoutLabels?.includes(option))) {
        return false;
    }
    if (labels !== undefined || labelPattern !== undefined) {
        const offered: boolean = labelPattern === undefined || asked.options.some((option: string) => new RegExp(labelPattern).test(option));
        return offered && (labels ?? []).every((label: string) => asked.options.includes(label));
    }
    if (pattern !== undefined) {
        return new RegExp(pattern, "i").test(asked.question);
    }
    return false;
}

function describeSpec(spec: GateQuestionSpec): string {
    const { labels, labelPattern, pattern } = spec.match;
    const also: string = labelPattern !== undefined ? ` and a label matching /${labelPattern}/` : "";
    return labels !== undefined ? `a question offering ${JSON.stringify(labels)}${also}` : `a question matching /${pattern}/`;
}

function offeredLabel(asked: AskedQuestion, position: number): string | undefined {
    return (asked.offered ?? asked.options)[position];
}

function resolveAnswer(spec: GateQuestionSpec, asked: AskedQuestion): string | undefined {
    if ("text" in spec.answer) {
        return spec.answer.text;
    }
    if ("label" in spec.answer) {
        return offeredLabel(asked, asked.options.indexOf(spec.answer.label));
    }
    return offeredLabel(asked, spec.answer.position);
}

function mayBeLeftOut({ questions }: GateStop): boolean {
    return questions.every((q: GateQuestionSpec) => q.optional === true);
}

function pairInAnyOrder(specs: GateQuestionSpec[], asked: AskedQuestion[]): GateQuestionSpec[] | undefined {
    const left: GateQuestionSpec[] = [...specs];
    const paired: GateQuestionSpec[] = [];
    for (const question of asked) {
        const at: number = left.findIndex((spec: GateQuestionSpec) => matches(spec, question));
        if (at < 0) {
            return undefined;
        }
        paired.push(...left.splice(at, 1));
    }
    return left.every((spec: GateQuestionSpec) => spec.optional === true) ? paired : undefined;
}

/**
 * The script question for each asked one, in the stop's order unless it allows any; only an optional
 * one may be passed over. Undefined when the asked questions do not make up the stop.
 */
function pair({ questions: specs, anyOrder }: GateStop, asked: AskedQuestion[]): GateQuestionSpec[] | undefined {
    if (anyOrder === true) {
        return pairInAnyOrder(specs, asked);
    }
    const paired: GateQuestionSpec[] = [];
    let at = 0;
    for (const spec of specs) {
        if (at < asked.length && matches(spec, asked[at])) {
            paired.push(spec);
            at++;
        } else if (spec.optional !== true) {
            return undefined;
        }
    }
    return at === asked.length ? paired : undefined;
}

/**
 * A gate that answers from the script, in order, and writes each stop to the journal, with the
 * epic drafts as they stood when the question was asked. A stop of only optional questions is passed
 * over when the stage asks a later one instead.
 */
export function createGate(script: GateScript, journalFile: string, snapshot: () => DraftSnapshot[] = () => []): Gate {
    let next = 0;
    const failures: string[] = [];
    const refusals: AskedQuestion[][] = [];
    const answeredCalls: AskedQuestion[][] = [];
    const answeredOnce: Set<string> = new Set();

    /** A script stop without the questions already answered that may be asked only once. */
    function stopAt(at: number): GateStop | undefined {
        const stop: GateStop | undefined = script[at];
        return stop && { ...stop, questions: stop.questions.filter(({ once }: GateQuestionSpec) => once === undefined || !answeredOnce.has(once)) };
    }

    /** Where in the script the asked questions belong: the next stop they make up, else the next one that must fire. */
    function locate(asked: AskedQuestion[]): number {
        const required: number = script.findIndex((s: GateStop, i: number) => i >= next && !mayBeLeftOut(s));
        const last: number = required < 0 ? script.length - 1 : required;
        for (let i = next; i <= last; i++) {
            const stop: GateStop | undefined = stopAt(i);
            if (stop !== undefined && asked.length > 0 && pair(stop, asked) !== undefined) {
                return i;
            }
        }
        return required < 0 ? next : required;
    }

    function refuse(status: string, stop: GateStop | undefined, asked: AskedQuestion[], reason: string): Decision {
        appendJournal(journalFile, { kind: "gate", status, stop: stop?.name ?? null, questions: asked, reason, drafts: snapshot() });
        failures.push(reason);
        refusals.push(asked);
        return { behavior: "deny", message: `The trial script refused this question: ${reason}`, interrupt: true };
    }

    async function onQuestion(input: Record<string, unknown>): Promise<Decision> {
        const asked: AskedQuestion[] = readQuestions(input);
        const at: number = locate(asked);
        const stop: GateStop | undefined = stopAt(at);
        const shown: string = asked.map((q: AskedQuestion) => `"${q.question}"`).join(", ");
        if (stop === undefined) {
            return refuse("unexpected", stop, asked, `the stage asked ${shown} but the script expects no further question`);
        }
        const expected = `the stop "${stop.name}" (${stop.questions.map(describeSpec).join("; ")})`;
        const specs: GateQuestionSpec[] | undefined = pair(stop, asked);
        if (specs === undefined) {
            return refuse("unexpected", stop, asked, `the stage asked ${asked.length} question(s) ${shown} but the script expects ${expected}`);
        }
        for (let i = 0; i < asked.length; i++) {
            const stated: string[] | undefined = specs[i].options;
            if (stated !== undefined && JSON.stringify(stated) !== JSON.stringify(asked[i].options)) {
                return refuse("options-mismatch", stop, asked, `"${asked[i].question}" offered ${JSON.stringify(asked[i].options)} but the script states ${JSON.stringify(stated)}`);
            }
        }
        const answers: Record<string, string> = {};
        const recorded = asked.map((q: AskedQuestion, i: number) => {
            const answer: string | undefined = resolveAnswer(specs[i], q);
            if (answer !== undefined) {
                answers[q.question] = answer;
            }
            return { ...q, answer };
        });
        const unanswerable: AskedQuestion | undefined = asked.find((_q: AskedQuestion, i: number) => recorded[i].answer === undefined);
        if (unanswerable !== undefined) {
            return refuse("options-mismatch", stop, asked, `"${unanswerable.question}" offers no option for the scripted answer in ${expected}`);
        }
        appendJournal(journalFile, { kind: "gate", status: "answered", stop: stop.name, questions: recorded, drafts: snapshot() });
        answeredCalls.push(asked);
        for (const { once } of specs) {
            if (once !== undefined) {
                answeredOnce.add(once);
            }
        }
        next = at + 1;
        return { behavior: "allow", updatedInput: { ...input, answers } };
    }

    function finish(): string[] {
        const reasons: string[] = [...failures];
        for (const stop of script.slice(next).filter((s: GateStop) => !mayBeLeftOut(s))) {
            reasons.push(`the gate "${stop.name}" never fired`);
        }
        return reasons;
    }

    return { onQuestion, finish, refused: () => [...refusals], answered: () => [...answeredCalls] };
}
