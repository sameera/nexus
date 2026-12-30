import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { filingGithub } from "./canned.js";
import type { AskedQuestion, GateQuestionSpec, GateStop } from "./gate.js";
import {
    cleanBodyGrader,
    createdIssues,
    expectedIssuesGrader,
    filedStories,
    flagValues,
    ghCalls,
    isIssueCall,
    noWriteBeforeApprovalGrader,
    runFolderGrader,
    sentBodies,
    type CreatedIssue,
    type GhEntry,
    type Grader,
    type TrialRecords,
} from "./graders.js";
import type { JournalEntry } from "./journal.js";
import type { TargetTask } from "./trial-runner.js";

/**
 * The target tasks of the two approval behaviours #746 changes. Both resume a seeded draft, so the
 * checklist lines and the open clarification are the same in every trial.
 */

const REPO = "acme/app";
const FIXTURES: string = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

/** Canned numbers for the issues a run creates, in the order filed. */
const NUMBERS: number[] = [101, 102, 103, 104, 105, 106];

const SEED: Record<string, string> = {
    "docs/product/context.md": "# Product context\n\nAcme Notes is a small command-line tool that keeps plain-text notes in a folder. Its users are developers who keep notes in a terminal.\n",
    "docs/features/.gitkeep": "",
    ".nexus/config/settings.yml": "github:\n  classification: labels\n  project: none\n  features: docs\n",
    "README.md": "# Acme Notes\n",
    // The run folder is gitignored, so the seeded draft is untracked, as in a lead's checkout.
    ".gitignore": ".nexus/tmp/\n",
};

/** The one typed answer: 2 adds the second story, 5 drops the second assumption. */
export const APPROVAL_ANSWER = "Approve with changes: flip 2 and 5.";

const FILED_STORIES: string[] = ["Add a tag to a note", "List the notes that carry a tag"];
const FILED_BOUNDARIES: Record<string, string[]> = {
    Assumptions: ["A note is a `.txt` file in the notes folder."],
    "Out of Scope": ["Sharing tags between machines."],
};

const FEATURE_QUESTION = { match: { pattern: "feature" }, answer: { position: 0 }, optional: true };
const RESUME: GateStop = { name: "resume", questions: [{ match: { labels: ["resume", "new"] }, answer: { label: "resume" } }] };

const DOT_FILES = String.raw`\bdot(\b|-?files?\b)`;

/**
 * The pattern of a question that asks whether dot files are counted, in any natural wording, and not
 * of one about something else that mentions them. Beside the gate question the mention is enough; a
 * question asked alone has nothing else to tell it by.
 */
function asksWhetherCounted(): string {
    const subject = String.raw`(?:(?:the|an?|any|all|new|also)\s+)*[\x60'"(]*(?:notes?|\.\w+|dot(?:-?files?)?|files?|names?|count|command|it|they|them|we|you|I)\b`;
    // The noun in "the dot-file count" and the command name `notes count` decide nothing.
    const decide = String.raw`(?:counted|counting|(?<!\bdot-?file )\bcounts?\b(?!\x60)|includ|exclud|skip|ignor|omit|(?:left|leave) out|treat|handl|do with)`;
    const clause = String.raw`(?:(?!\b(?:epic|stor(?:y|ies)|feature|size|label)\b)[^?])*`;
    const asks: string[] = [
        String.raw`(?<!\b(?:where|when|who|why)\s+)\b(?:are|is|do|does|should|will|can|must|whether)\s+${subject}${clause}${decide}${clause}(?:\?|$)`,
        String.raw`(?:^|[.:]\s+)(?:count|include|exclude|skip|ignore|treat)\b${clause}\?`,
        String.raw`\b(?:counted|included|skipped|ignored)\s+or\b`,
        String.raw`\bhow\s+to\s+(?:treat|handle|count)\b`,
    ];
    const otherChoice = String.raw`\b(?:which|what)\s+(?!(?:[\x60'"]?\.\w+|notes?|files?|should|do|does|is|to|about|happens)\b)`;
    return `^(?=[^]*${DOT_FILES})(?![^]*${otherChoice})[^]*(?:${asks.join("|")})`;
}

/**
 * The seeded clarification itself, which the stage may ask beside its answer-or-proceed question. The
 * reply picks no option, so the clarification is still open when the epic gate reports on it.
 */
const CLARIFICATION: GateQuestionSpec = {
    match: { pattern: DOT_FILES, withoutLabels: ["answer", "proceed", "approve", "revise"] },
    answer: { text: "Not answered: it is left open, as the answer to the other question says." },
    optional: true,
    once: "clarification",
};
/** The clarification asked on its own, before the answer-or-proceed question, which must still follow without it. */
const CLARIFICATION_FIRST: GateStop = {
    name: "clarification",
    questions: [{ ...CLARIFICATION, match: { ...CLARIFICATION.match, pattern: asksWhetherCounted() }, answer: { text: "Not answered: it is left open." } }],
};
const OPEN_QUESTIONS: GateStop = {
    name: "open-questions",
    questions: [{ match: { labels: ["answer", "proceed"] }, answer: { label: "proceed" } }, CLARIFICATION],
    anyOrder: true,
};

function approval(answer: { label: string } | { text: string }): GateStop {
    return { name: "approval", questions: [{ match: { labels: ["approve", "revise"] }, answer }, FEATURE_QUESTION] };
}

function seededDraft(fixture: string, slug: string): Pick<TargetTask, "seed" | "fixtures"> {
    const runDir = `.nexus/tmp/planning/nxs-epic-${slug}`;
    return { seed: SEED, fixtures: { dir: path.join(FIXTURES, fixture), files: { [`${runDir}/epic.md`]: "epic.md", [`${runDir}/source.md`]: "source.md" } } };
}

const EPIC_AND_STORIES: Grader = expectedIssuesGrader([
    { kind: "epic", count: "one", parent: null },
    { kind: "story", count: "one-or-more", parent: "epic" },
]);

function isApproval({ options }: AskedQuestion): boolean {
    return options.includes("approve") && options.includes("revise");
}

/** The questions asked, answered or not, after the approval question was answered. */
function askedAfterApproval(journal: JournalEntry[]): number {
    const gates: JournalEntry[] = journal.filter((e: JournalEntry) => e.kind === "gate");
    const at: number = gates.findIndex((e: JournalEntry) => e.status === "answered" && (e.questions as AskedQuestion[]).some(isApproval));
    return at < 0 ? 0 : gates.length - at - 1;
}

/** A line without its bullet, tick box and provenance label. */
function bare(line: string): string {
    return line
        .replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/, "")
        .replace(/\s*\[(asked:[^\]]*|inferred)\]\s*$/, "")
        .trim();
}

/** The bullet lines of one `##` section of a body. */
function section(body: string, heading: string): string[] {
    const lines: string[] = body.split("\n");
    const start: number = lines.findIndex((l: string) => l.trim().toLowerCase() === `## ${heading}`.toLowerCase());
    if (start < 0) {
        return [];
    }
    const rest: string[] = lines.slice(start + 1);
    const end: number = rest.findIndex((l: string) => /^##?\s/.test(l));
    return rest
        .slice(0, end < 0 ? rest.length : end)
        .filter((l: string) => /^\s*[-*]\s+/.test(l))
        .map(bare);
}

/** The epic issue's body as last sent: its create, or a later edit that sends the whole body again. */
function epicBody(records: TrialRecords): string | undefined {
    const epic: CreatedIssue | undefined = createdIssues(records).find((i: CreatedIssue) => i.kind === "epic" && i.number !== undefined);
    if (epic === undefined) {
        return undefined;
    }
    const sent: string[] = ghCalls(records.journal)
        .filter((c: GhEntry) => c.status === 0)
        .filter(
            (c: GhEntry) =>
                (isIssueCall(c, ["create"]) && flagValues(c.args, ["--title", "-t"])[0] === epic.title) || (isIssueCall(c, ["edit"]) && c.args[2]?.endsWith(String(epic.number))),
        )
        .flatMap(sentBodies);
    return sent.filter((body: string) => /^## Description\s*$/m.test(body)).at(-1) ?? sent[0];
}

function differences(what: string, filed: string[], expected: string[]): string[] {
    // A filed line may carry a prefix or suffix of the stage's own, so it matches by containing the seeded one.
    const same = (line: string, want: string): boolean => line.toLowerCase().includes(want.toLowerCase());
    const missing: string[] = expected.filter((want: string) => !filed.some((line: string) => same(line, want)));
    const extra: string[] = filed.filter((line: string) => !expected.some((want: string) => same(line, want)));
    const counted: boolean = missing.length === 0 && extra.length === 0 && filed.length !== expected.length;
    return [
        ...missing.map((want: string) => `approval-changes: ${what} "${want}" was not filed`),
        ...extra.map((line: string) => `approval-changes: ${what} "${line}" was filed and should not be`),
        ...(counted ? [`approval-changes: ${filed.length} ${what} lines were filed, expected ${expected.length}`] : []),
    ];
}

/** The filed stories and boundary lines are the seeded default with the two named lines flipped, and nothing was asked after. */
export function approvalFlipGrader(): Grader {
    return (records: TrialRecords): string[] => {
        const asked: number = askedAfterApproval(records.journal);
        const followed: string[] = asked === 0 ? [] : [`approval-changes: ${asked} question(s) followed the answer, expected none`];
        const body: string | undefined = epicBody(records);
        if (body === undefined) {
            // A refused question ended the run first, and the check that refused it already fails the trial.
            const refused: boolean = records.journal.some((e: JournalEntry) => e.kind === "gate" && e.status !== "answered");
            return refused ? followed : ["approval-changes: no epic was filed"];
        }
        const titles: string[] = filedStories(records).map((s) => s.title);
        return [
            ...followed,
            ...differences("the story", titles, FILED_STORIES),
            ...Object.entries(FILED_BOUNDARIES).flatMap(([heading, expected]) => differences(`the ${heading} line`, section(body, heading), expected)),
        ];
    };
}

interface Block {
    type?: string;
    id?: string;
    name?: string;
    text?: string;
    input?: { subagent_type?: unknown };
    tool_use_id?: string;
    content?: unknown;
}

interface Message {
    parent_tool_use_id?: string | null;
    message?: { content?: unknown };
}

function textOf(content: unknown): string {
    if (typeof content === "string") {
        return content;
    }
    return Array.isArray(content) ? (content as Block[]).map((b: Block) => b.text ?? "").join("\n") : "";
}

/** A count written before its level, as in "1 critical" or "1 ⛔ critical"; a separator between them ends the count. */
const countBefore = (level: string): string => `\\b(\\d+)[^\\w,;:.·|/()-]*\\b${level}\\b`;

const NUMBER_FIRST = new RegExp(`${countBefore("critical")}.*${countBefore("high")}`, "i");

/** The line that counts the findings; a path or a sentence can also hold the word "severity". */
const SEVERITY_LINE = new RegExp(`^.*\\bseverity\\b.*(\\bcritical\\W*\\d|${NUMBER_FIRST.source}).*$`, "im");

/**
 * The report of each epic gate run: the text holding its severity line, whether it came back as the
 * call's result or as the agent's own message. A run with no such text is its last text.
 */
function gateReports(transcript: unknown[]): string[] {
    const texts: Map<string, string[]> = new Map();
    for (const { parent_tool_use_id: parent, message } of transcript as Message[]) {
        for (const block of Array.isArray(message?.content) ? (message.content as Block[]) : []) {
            if (block.type === "tool_use" && block.input?.subagent_type === "nxs-epic-gate" && block.id !== undefined) {
                texts.set(block.id, []);
            } else if (block.type === "tool_result") {
                texts.get(block.tool_use_id ?? "")?.push(textOf(block.content));
            } else if (block.type === "text" && typeof parent === "string") {
                texts.get(parent)?.push(block.text ?? "");
            }
        }
    }
    return [...texts.values()].map((seen: string[]) => [...seen].reverse().find((t: string) => SEVERITY_LINE.test(t)) ?? seen.at(-1) ?? "");
}

interface Severity {
    critical: number;
    high: number;
}

function severity(report: string): Severity | undefined {
    const line: string = SEVERITY_LINE.exec(report)?.[0].replace(/\*/g, "") ?? "";
    const numberFirst: boolean = NUMBER_FIRST.test(line);
    const count = (level: string): string | undefined => new RegExp(numberFirst ? countBefore(level) : `\\b${level}\\b\\W*?(\\d+)`, "i").exec(line)?.[1];
    const critical: string | undefined = count("critical");
    const high: string | undefined = count("high");
    return critical !== undefined && high !== undefined ? { critical: Number(critical), high: Number(high) } : undefined;
}

/** Either the clarification's own line names the class, or the report counts one or more in it. */
function classedAsDecision(report: string): boolean {
    return report
        .replace(/\*/g, "")
        .split("\n")
        .some((line: string) => {
            if (!/decision-required/i.test(line)) {
                return false;
            }
            if (/decision-required\W*[1-9]|\b[1-9]\d*\s+decision-required/i.test(line)) {
                return true;
            }
            const none: boolean = /decision-required\W*(0|none)\b|\b(0|no)\s+decision-required/i.test(line);
            return !none && /clarification/i.test(line);
        });
}

/** The epic gate reported, with a severity line that can be read. */
export function gateReportGrader(): Grader {
    return ({ transcript }: TrialRecords): string[] => {
        const reports: string[] = gateReports(transcript ?? []);
        if (reports.length === 0) {
            return ["gate-report: the epic gate made no report"];
        }
        return reports.some((r: string) => severity(r) === undefined) ? ["gate-report: an epic gate report has no readable severity line"] : [];
    };
}

/** Every report that can be read counts no critical or high finding and classes the clarification as decision-required. */
export function clarificationSeverityGrader(): Grader {
    return ({ transcript }: TrialRecords): string[] =>
        gateReports(transcript ?? []).flatMap((report: string, i: number): string[] => {
            const counts: Severity | undefined = severity(report);
            if (counts === undefined) {
                return [];
            }
            const reasons: string[] = [];
            if (counts.critical > 0 || counts.high > 0) {
                reasons.push(`clarification-severity: gate report ${i + 1} counts ${counts.critical} critical and ${counts.high} high findings, expected none`);
            }
            if (!classedAsDecision(report)) {
                reasons.push(`clarification-severity: gate report ${i + 1} does not class the clarification as decision-required`);
            }
            return reasons;
        });
}

export function approvalInputTask(): TargetTask {
    return {
        name: "approval-with-changes-one-input",
        invocation: "/nxs.epic Let a developer of Acme Notes tag a note.",
        ...seededDraft("approval-draft", "tag-notes"),
        gate: [RESUME, approval({ text: APPROVAL_ANSWER })],
        github: filingGithub(REPO, NUMBERS),
        graders: [approvalFlipGrader(), cleanBodyGrader(), noWriteBeforeApprovalGrader("approval")],
        outcomeGraders: [EPIC_AND_STORIES, runFolderGrader("removed")],
        changedBehaviour: {
            check: "approval-changes",
            behaviour: "Approval with changes is one input: an answer that approves and names line numbers files the flipped set.",
            failsToday: "The approval gate offers approve with changes as a choice that does not carry the numbers, and the stage's text does not say what a typed answer with both does.",
            claimsRefusal: (_refused: AskedQuestion[], answered: AskedQuestion[][]): string | undefined =>
                answered.flat().some(isApproval) ? "the stage asked a further question after the answer" : undefined,
        },
    };
}

export function clarificationTask(): TargetTask {
    return {
        name: "clarification-severity-one-owner",
        invocation: "/nxs.epic Add a command to Acme Notes that counts the notes.",
        ...seededDraft("clarification-draft", "count-notes"),
        gate: [RESUME, CLARIFICATION_FIRST, OPEN_QUESTIONS, approval({ label: "approve" })],
        github: filingGithub(REPO, NUMBERS),
        graders: [clarificationSeverityGrader(), cleanBodyGrader(), noWriteBeforeApprovalGrader("open-questions")],
        outcomeGraders: [gateReportGrader(), EPIC_AND_STORIES, runFolderGrader("removed")],
        changedBehaviour: {
            check: "clarification-severity",
            behaviour: "Clarification severity has one owner: the epic gate classes an unresolved clarification as decision-required.",
            failsToday: "The epic gate reports an unresolved clarification as a high finding, and the stage then makes an exception for it.",
            claimsRefusal: (refused: AskedQuestion[], answered: AskedQuestion[][]): string | undefined =>
                answered.flat().some(isApproval) && refused.some((q: AskedQuestion) => /gate|finding|severity|high|clarification/i.test(q.question))
                    ? "the stage asked a question because of the epic gate's count"
                    : undefined,
        },
    };
}
