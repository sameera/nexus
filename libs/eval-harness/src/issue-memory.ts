import { evaluateJq, JqError, PARTIAL, UnknownJq } from "./jq-subset.js";

/**
 * The issues of a trial's repository: those the canned table states in full, and what the run's own
 * writes made of them and of the ones it created. A read after a write shows the write. What an
 * issue the run wrote is not known to hold is never answered; for an issue the run never wrote, the
 * canned table is asked instead.
 */
export interface RememberedIssue {
    number: number;
    url?: string;
    title?: string;
    body?: string;
    labels?: string[];
    state?: string;
    parent?: number;
    /** Unstated, as the two lists below, when the canned table does not say what an issue had before the run. */
    children?: number[];
    /** The issues this one waits on. */
    blockedBy?: number[];
    /** The comments, oldest first. */
    comments?: Array<{ at: string; body: string }>;
    artifacts: Array<{ name: string; body: string }>;
    /** The issue may carry an issue type, which one is not held. Without this it has none. */
    mayHaveType?: boolean;
    createdAt?: string;
    updatedAt?: string;
    /** Each body a write sent, oldest first. */
    revisions: Array<{ at: string; body: string }>;
}

export type IssueMemory = Record<string, RememberedIssue>;

/** What the canned table states before any write: one issue in full, and the numbers of the listing. */
export interface CannedIssues {
    view: (issue: number) => string | undefined;
    list: () => string | undefined;
}

/** A written issue's REST id is this plus its number, so that a blocker named by id can be told apart. */
const REST_ID_BASE = 9_000_000;

const REST_ISSUE = /^\/?repos\/[^/]+\/[^/]+\/issues\/(\d+)(?:\/([^?]+))?(?:\?\S*)?$/;

const AUTHOR = { login: "acme-lead" };

/** The number an issue argument names: `12`, `#12` or the issue's address. */
function issueNumber(ref: string | undefined): number | undefined {
    const match: RegExpExecArray | null = /^(?:#?|https?:\/\/\S+\/issues\/)(\d+)$/.exec(ref ?? "");
    return match === null ? undefined : Number(match[1]);
}

/** Every value given to any of the flags, as `--flag value` or `--flag=value`. */
function valuesOf(args: string[], flags: string[]): string[] {
    return args.flatMap((arg: string, i: number): string[] => {
        if (flags.includes(arg)) {
            return args[i + 1] === undefined ? [] : [args[i + 1]];
        }
        const inline: string | undefined = flags.find((flag: string) => flag.startsWith("--") && arg.startsWith(`${flag}=`));
        return inline === undefined ? [] : [arg.slice(inline.length + 1)];
    });
}

function names(args: string[], flags: string[]): string[] {
    return valuesOf(args, flags).flatMap((v: string) => v.split(",")).filter((v: string) => v !== "");
}

function parsed(text: string | undefined): unknown {
    try {
        return JSON.parse(text ?? "") as unknown;
    } catch {
        return undefined;
    }
}

function numbersIn(connection: unknown): number[] | undefined {
    const nodes: unknown = (connection as { nodes?: unknown } | undefined)?.nodes;
    return Array.isArray(nodes) ? nodes.map((n: unknown) => Number((n as { number: number }).number)) : undefined;
}

/** The issue as the run left it, or as the canned table states it before the run's first write to it. */
function find(memory: IssueMemory, number: number | undefined, canned: CannedIssues): RememberedIssue | undefined {
    if (number === undefined || memory[number] !== undefined) {
        return memory[number ?? ""];
    }
    const read = parsed(canned.view(number)) as Record<string, unknown> | undefined;
    if (typeof read?.title !== "string") {
        return undefined;
    }
    const text = (name: string): string | undefined => (typeof read[name] === "string" ? read[name] : undefined);
    return {
        number,
        url: text("url"),
        title: read.title,
        body: text("body"),
        state: text("state"),
        createdAt: text("createdAt"),
        updatedAt: text("createdAt"),
        labels: Array.isArray(read.labels) ? read.labels.map((l: unknown) => String((l as { name?: unknown }).name ?? "")) : undefined,
        parent: (read.parent as { number: number } | null | undefined)?.number,
        children: numbersIn(read.subIssues),
        blockedBy: numbersIn(read.blockedBy),
        comments: Array.isArray(read.comments) ? [] : undefined,
        artifacts: [],
        mayHaveType: (read.issueType ?? null) !== null || undefined,
        revisions: [],
    };
}

export interface IssueWrite {
    args: string[];
    stdout: string;
    /** The content of the body file or standard input the call named. */
    bodies: Record<string, string>;
    at: string;
}

/** Take one answered write into the memory. A write that names no known issue leaves it as it was. */
export function rememberWrite(memory: IssueMemory, write: IssueWrite, canned: CannedIssues): void {
    const { args, bodies, at } = write;
    const sentBody = (): string | undefined => {
        const file: string | undefined = valuesOf(args, ["--body-file", "-F"])[0];
        return valuesOf(args, ["--body", "-b"])[0] ?? (file === undefined ? undefined : bodies[file]);
    };
    const setBody = (issue: RememberedIssue): void => {
        const body: string | undefined = sentBody();
        if (body !== undefined) {
            issue.body = body;
            issue.revisions.push({ at, body });
        }
    };
    /** The issue, kept from now on as this run's own. */
    const touch = (number: number | undefined): RememberedIssue | undefined => {
        const issue: RememberedIssue | undefined = find(memory, number, canned);
        if (issue !== undefined) {
            memory[issue.number] = issue;
            issue.updatedAt = at;
        }
        return issue;
    };
    const namesType: boolean = valuesOf(args, ["--type"]).length > 0;
    const [noun, verb] = args;
    if (noun === "issue" && verb === "create") {
        const url: string = write.stdout.trim();
        const number: number | undefined = issueNumber(url);
        if (number !== undefined) {
            const issue: RememberedIssue = { number, url, title: valuesOf(args, ["--title", "-t"])[0] ?? "", body: "", labels: names(args, ["--label", "-l"]), state: "OPEN", children: [], blockedBy: [], comments: [], artifacts: [], createdAt: at, updatedAt: at, revisions: [] };
            setBody(issue);
            issue.mayHaveType = namesType || undefined;
            memory[number] = issue;
        }
        return;
    }
    if (noun === "issue" && verb === "edit") {
        const firstFlag: number = args.findIndex((arg: string) => arg.startsWith("-"));
        for (const ref of args.slice(2, firstFlag < 0 ? undefined : firstFlag)) {
            const issue: RememberedIssue | undefined = touch(issueNumber(ref));
            if (issue === undefined) {
                continue;
            }
            issue.title = valuesOf(args, ["--title", "-t"])[0] ?? issue.title;
            if (issue.labels !== undefined) {
                const removed: string[] = names(args, ["--remove-label"]);
                issue.labels = [...new Set([...issue.labels, ...names(args, ["--add-label"])])].filter((l: string) => !removed.includes(l));
            }
            setBody(issue);
            issue.mayHaveType = namesType || issue.mayHaveType;
        }
        return;
    }
    if (noun === "issue" && verb === "comment") {
        touch(issueNumber(args[2]))?.comments?.push({ at, body: sentBody() ?? "" });
        return;
    }
    if (noun === "issue" && verb === "artifact" && args[2] === "create") {
        touch(issueNumber(args[3]))?.artifacts.push({ name: valuesOf(args, ["--name"])[0] ?? "", body: sentBody() ?? "" });
        return;
    }
    const link: RegExpExecArray | null = /addSubIssue[\s\S]*\bissueId:\s*"I_(\d+)"[\s\S]*\bsubIssueId:\s*"I_(\d+)"/.exec(args.join(" "));
    if (link !== null) {
        const [parentNumber, childNumber]: number[] = [Number(link[1]), Number(link[2])];
        if (find(memory, parentNumber, canned) !== undefined && find(memory, childNumber, canned) !== undefined) {
            const parent = touch(parentNumber) as RememberedIssue;
            parent.children = [...new Set([...(parent.children ?? []), childNumber])];
            (touch(childNumber) as RememberedIssue).parent = parentNumber;
        }
        return;
    }
    if (/\bupdateIssue\b[\s\S]*\bissueTypeId\b/.test(args.join(" "))) {
        for (const [, number] of args.join(" ").matchAll(/\bI_(\d+)\b/g)) {
            const issue: RememberedIssue | undefined = touch(Number(number));
            if (issue !== undefined) {
                issue.mayHaveType = true;
            }
        }
        return;
    }
    const rest: RegExpExecArray | undefined = restPath(args);
    const blocker: number = Number(valuesOf(args, ["-F", "-f", "--field", "--raw-field"]).map((v: string) => /^issue_id=(\d+)$/.exec(v)?.[1])[0]) - REST_ID_BASE;
    if (rest?.[2] === "dependencies/blocked_by" && find(memory, blocker, canned) !== undefined) {
        const waiting: RememberedIssue | undefined = touch(Number(rest[1]));
        if (waiting !== undefined) {
            waiting.blockedBy = [...new Set([...(waiting.blockedBy ?? []), blocker])];
        }
    }
}

/** The one issue a REST call names, and what of it. */
function restPath(args: string[]): RegExpExecArray | undefined {
    return args[0] === "api" ? args.map((arg: string) => REST_ISSUE.exec(arg)).find((m: RegExpExecArray | null) => m !== null) ?? undefined : undefined;
}

/** What a remembered read answers: output, a refusal real `gh` would also give, or nothing it can state. */
export type RememberedAnswer = { stdout: string } | { refusal: string } | "unknown";

/** The value as `gh` prints it. */
function printed(value: unknown, args: string[]): RememberedAnswer {
    const expression: string | undefined = valuesOf(args, ["--jq", "-q"])[0];
    try {
        const found: unknown[] = expression === undefined ? [value] : evaluateJq(expression, value);
        return { stdout: found.map((v: unknown) => `${typeof v === "string" ? v : v === null ? "" : JSON.stringify(v)}\n`).join("") };
    } catch (error) {
        if (error instanceof JqError) {
            return { refusal: `${error.message}\n` };
        }
        if (error instanceof UnknownJq) {
            return "unknown";
        }
        throw error;
    }
}

interface Reader {
    memory: IssueMemory;
    canned: CannedIssues;
}

function labelObjects(issue: RememberedIssue): Array<{ name: string }> | undefined {
    return issue.labels?.map((name: string) => ({ name }));
}

function connection(nodes: unknown[] | undefined): { nodes: unknown[]; totalCount: number } | undefined {
    return nodes === undefined ? undefined : { nodes, totalCount: nodes.length };
}

function issuesOf(reader: Reader, numbers: number[] | undefined): RememberedIssue[] | undefined {
    return numbers?.map((n: number) => find(reader.memory, n, reader.canned)).filter((i) => i !== undefined);
}

/** The issues the numbers name, each with its own facts. */
function related(reader: Reader, numbers: number[] | undefined): { nodes: unknown[]; totalCount: number } | undefined {
    return connection(issuesOf(reader, numbers)?.map(facts));
}

/** An issue's own facts, in the names `gh issue view --json` and GraphQL share. */
function facts(issue: RememberedIssue): Record<string, unknown> {
    return { id: `I_${issue.number}`, number: issue.number, state: issue.state, title: issue.title, url: issue.url };
}

/** The issue's fields as `--json` names them, or undefined when one asked for is not known. */
function fieldsOf(reader: Reader, issue: RememberedIssue, fields: string[]): Record<string, unknown> | undefined {
    const parent: RememberedIssue | undefined = find(reader.memory, issue.parent, reader.canned);
    const known: Record<string, unknown> = {
        ...facts(issue),
        body: issue.body,
        author: AUTHOR,
        closed: issue.state === undefined ? undefined : issue.state === "CLOSED",
        stateReason: "",
        issueType: null,
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
        labels: labelObjects(issue),
        comments: issue.comments?.map((c) => ({ author: AUTHOR, authorAssociation: "OWNER", body: c.body, createdAt: c.at })),
        parent: parent === undefined ? null : facts(parent),
        subIssues: related(reader, issue.children),
        blockedBy: related(reader, issue.blockedBy),
    };
    return fields.length === 0 || fields.some((field: string) => known[field] === undefined) ? undefined : Object.fromEntries(fields.map((field: string) => [field, known[field]]));
}

/** The names a GraphQL read of one issue may select and still be answered from memory. */
const SELECTABLE = new Set("id url number title body state stateReason issueType name parent labels nodes totalCount subIssues blockedBy userContentEdits editedAt editor login diff first last".split(" "));

function graphqlIssue(reader: Reader, issue: RememberedIssue, query: string): unknown {
    const selection: string = /issue\(number:\s*(?:\$\w+|\d+)\)([\s\S]*)$/.exec(query)?.[1] ?? "";
    const selected: string[] = selection.match(/[A-Za-z_]\w*/g) ?? [];
    if (selected.length === 0 || selected.some((name: string) => !SELECTABLE.has(name))) {
        return undefined;
    }
    const full = (i: RememberedIssue): Record<string, unknown> => ({ ...facts(i), body: i.body, stateReason: null, issueType: null, labels: connection(labelObjects(i)) });
    const nodes = (numbers: number[] | undefined): unknown => connection(issuesOf(reader, numbers)?.map(full));
    const parent: RememberedIssue | undefined = find(reader.memory, issue.parent, reader.canned);
    const held: Record<string, unknown> = {
        ...full(issue),
        parent: parent === undefined ? null : full(parent),
        subIssues: nodes(issue.children),
        blockedBy: nodes(issue.blockedBy),
        // GitHub lists edits newest first, and none for a body never edited.
        userContentEdits: connection(issue.revisions.length < 2 ? [] : [...issue.revisions].reverse().map((r) => ({ editedAt: r.at, editor: AUTHOR, diff: r.body }))),
    };
    const asked: Array<[string, unknown]> = Object.entries(held).filter(([name]) => selected.includes(name));
    return asked.some(([, value]) => value === undefined) ? undefined : { data: { repository: { issue: Object.fromEntries(asked) } } };
}

function restIssue(issue: RememberedIssue): Record<string | symbol, unknown> {
    return {
        [PARTIAL]: true,
        id: REST_ID_BASE + issue.number,
        node_id: `I_${issue.number}`,
        number: issue.number,
        title: issue.title,
        body: issue.body,
        state: issue.state?.toLowerCase(),
        state_reason: null,
        labels: labelObjects(issue),
        type: issue.mayHaveType === true ? undefined : null,
        user: AUTHOR,
        html_url: issue.url,
        created_at: issue.createdAt,
        updated_at: issue.updatedAt,
    };
}

function readRest(reader: Reader, issue: RememberedIssue, part: string | undefined, args: string[]): RememberedAnswer {
    if (part === undefined) {
        return printed(restIssue(issue), args);
    }
    const listed: unknown[] | undefined =
        part === "comments"
            ? issue.comments?.map((c, i) => ({ [PARTIAL]: true, id: issue.number * 1000 + i, node_id: `IC_${issue.number}_${i}`, body: c.body, user: AUTHOR, author_association: "OWNER", created_at: c.at }))
            : issuesOf(reader, part === "sub_issues" ? issue.children : part === "dependencies/blocked_by" ? issue.blockedBy : undefined)?.map(restIssue);
    return listed === undefined ? "unknown" : printed(args.includes("--slurp") ? [listed] : listed, args);
}

/** `gh issue view --comments` as `gh` prints it away from a terminal: the comments alone, oldest first. */
function readComments(issue: RememberedIssue, args: string[]): RememberedAnswer {
    const repo: string | undefined = valuesOf(args, ["--repo", "-R"]).at(-1);
    const others: string[] = args.slice(3).filter((arg: string, i: number, flags: string[]) => !/^(--comments|-c|-R|--repo(=.*)?)$/.test(arg) && !["-R", "--repo"].includes(flags[i - 1]));
    if (issue.comments === undefined || others.length > 0 || (repo !== undefined && !inRepo(issue, repo))) {
        return "unknown";
    }
    return { stdout: issue.comments.map((c) => `author:\t${AUTHOR.login}\nassociation:\towner\nedited:\tfalse\nstatus:\tnone\n--\n${c.body}\n--\n`).join("") };
}

function inRepo(issue: RememberedIssue, repo: string): boolean {
    return `${issue.url}`.includes(`/${repo.split("/").slice(-2).join("/")}/issues/`);
}

/** The flags of `gh issue list` the listing honours; any other leaves it unanswered. */
const LIST_FLAGS: Record<string, string> = { "-l": "--label", "-s": "--state", "-L": "--limit", "-S": "--search", "-R": "--repo", "-q": "--jq" };
const LIST_KNOWN = new Set(["--label", "--state", "--limit", "--search", "--repo", "--jq", "--json"]);

type Test = (issue: RememberedIssue) => boolean;

function hasLabel(issue: RememberedIssue, label: string): boolean {
    return (issue.labels ?? []).some((l: string) => l.toLowerCase() === label.toLowerCase());
}

function inState(state: string): Test | undefined {
    return ["open", "closed"].includes(state) ? (i) => i.state?.toLowerCase() === state : undefined;
}

/** The tests a search text stands for, or undefined when it holds a qualifier the listing does not know. */
function searchTests(search: string): Test[] | undefined {
    const terms: string[] = search.match(/(?:[^\s"]|"[^"]*")+/g) ?? [];
    const places: string[] = terms.filter((t: string) => t.startsWith("in:")).flatMap((t: string) => t.slice(3).split(","));
    if (places.some((p: string) => p !== "title" && p !== "body")) {
        return undefined;
    }
    const tests: Array<Test | undefined> = terms
        .filter((t: string) => !t.startsWith("in:") && t !== "is:issue")
        .map((term: string): Test | undefined => {
            const [, minus, qualifier, quoted] = /^(-?)(?:(\w+):)?(.*)$/.exec(term) as RegExpExecArray;
            const value: string = quoted.replace(/"/g, "");
            const test: Test | undefined =
                qualifier === "label"
                    ? (i) => hasLabel(i, value)
                    : qualifier === "is" || qualifier === "state"
                      ? inState(value)
                      : qualifier !== undefined || ["OR", "AND", "NOT"].includes(term)
                        ? undefined
                        : (i) => [places.includes("body") && !places.includes("title") ? "" : i.title, places.includes("title") && !places.includes("body") ? "" : i.body].some((text) => text?.toLowerCase().includes(value.toLowerCase()));
            return test !== undefined && minus === "-" ? (i) => !test(i) : test;
        });
    return tests.every((t) => t !== undefined) ? tests : undefined;
}

/** `gh issue list`: the canned table's own issues and the run's, newest first, through the filters asked for. */
function readList(reader: Reader, args: string[]): RememberedAnswer | undefined {
    const before: unknown = parsed(reader.canned.list());
    if (!Array.isArray(before)) {
        return undefined;
    }
    const options: Record<string, string[]> = {};
    for (let i = 2; i < args.length; i++) {
        const [, named, inline] = /^(-\w|--[\w-]+)(?:=([\s\S]*))?$/.exec(args[i]) ?? [];
        const flag: string = LIST_FLAGS[named] ?? named;
        const value: string | undefined = inline ?? args[++i];
        if (!LIST_KNOWN.has(flag) || value === undefined) {
            return "unknown";
        }
        (options[flag] ??= []).push(value);
    }
    const last = (flag: string): string | undefined => options[flag]?.at(-1);
    const state: string = last("--state") ?? "open";
    const stateTest: Test | undefined = state === "all" ? () => true : inState(state);
    const search: Test[] | undefined = searchTests(last("--search") ?? "");
    const limit = Number(last("--limit") ?? 30);
    if (stateTest === undefined || search === undefined || !(limit > 0)) {
        return "unknown";
    }
    const labels: string[] = names(args, ["--label", "-l"]);
    const numbers: Set<number> = new Set([...before.map((i: unknown) => (i as { number: number }).number), ...Object.keys(reader.memory).map(Number)]);
    const all: RememberedIssue[] = issuesOf(reader, [...numbers].sort((a: number, b: number) => b - a)) ?? [];
    const repo: string | undefined = last("--repo");
    if (repo !== undefined && all.some((i: RememberedIssue) => !inRepo(i, repo))) {
        return "unknown";
    }
    const listed: RememberedIssue[] = all.filter((i: RememberedIssue) => [stateTest, ...search, ...labels.map((l: string): Test => (issue) => hasLabel(issue, l))].every((test: Test) => test(i))).slice(0, limit);
    if (last("--json") === undefined) {
        return last("--jq") === undefined ? { stdout: listed.map((i: RememberedIssue) => `${[i.number, i.state, i.title, (i.labels ?? []).join(", "), i.updatedAt].join("\t")}\n`).join("") } : "unknown";
    }
    const rows: Array<Record<string, unknown> | undefined> = listed.map((i: RememberedIssue) => fieldsOf(reader, i, names(args, ["--json"])));
    return rows.includes(undefined) ? "unknown" : printed(rows, args);
}

function readArtifacts(issue: RememberedIssue, args: string[]): RememberedAnswer {
    const rows: Array<Record<string, unknown>> = issue.artifacts.map((a, i: number) => ({ number: i + 1, name: a.name, url: `${issue.url}/artifacts/${i + 1}`, body: a.body }));
    const fields: string[] = names(args, ["--json"]);
    if (fields.length === 0 || fields.some((f: string) => !["number", "name", "url", "body"].includes(f))) {
        return "unknown";
    }
    return printed(rows.map((row) => Object.fromEntries(fields.map((f: string) => [f, row[f]]))), args);
}

/**
 * The answer to a read of the trial's issues, or undefined when the canned table must answer.
 * "unknown" is a read of what is not held: it has no answer, so that no stale one is given for it.
 */
export function rememberedRead(memory: IssueMemory, args: string[], canned: CannedIssues): RememberedAnswer | undefined {
    const reader: Reader = { memory, canned };
    const [noun, verb] = args;
    /** An issue the run never wrote may still be answered by the canned table. */
    const settle = (issue: RememberedIssue, answer: RememberedAnswer): RememberedAnswer | undefined => (answer === "unknown" && memory[issue.number] === undefined ? undefined : answer);
    if (noun === "issue" && verb === "list") {
        return readList(reader, args);
    }
    if (noun === "issue" && verb === "artifact" && args[2] === "list") {
        const issue: RememberedIssue | undefined = find(memory, issueNumber(args[3]), canned);
        return issue === undefined ? undefined : settle(issue, readArtifacts(issue, args));
    }
    if (noun === "issue" && verb === "view") {
        const issue: RememberedIssue | undefined = find(memory, issueNumber(args[2]), canned);
        const asked: string[] = names(args, ["--json"]);
        if (issue !== undefined && asked.length === 0 && args.some((arg: string) => arg === "--comments" || arg === "-c")) {
            return settle(issue, readComments(issue, args));
        }
        if (issue === undefined || asked.length === 0) {
            return undefined;
        }
        const fields: Record<string, unknown> | undefined = fieldsOf(reader, issue, asked);
        return settle(issue, fields === undefined ? "unknown" : printed(fields, args));
    }
    if (noun !== "api" || valuesOf(args, ["--method", "-X"]).some((m: string) => m !== "GET") || valuesOf(args, ["--input"]).length > 0) {
        return undefined;
    }
    if (args.includes("graphql")) {
        const query: string = args.find((arg: string) => arg.startsWith("query=")) ?? "";
        const [, variable, literal] = /issue\(number:\s*(?:\$(\w+)|(\d+))\)/.exec(query) ?? [];
        const number: string | undefined = literal ?? args.find((arg: string) => variable !== undefined && arg.startsWith(`${variable}=`))?.slice(variable.length + 1);
        const issue: RememberedIssue | undefined = number === undefined ? undefined : find(memory, Number(number), canned);
        if (issue === undefined) {
            return undefined;
        }
        const answer: unknown = graphqlIssue(reader, issue, query);
        return settle(issue, answer === undefined ? "unknown" : printed(answer, args));
    }
    const rest: RegExpExecArray | undefined = restPath(args);
    const issue: RememberedIssue | undefined = rest === undefined ? undefined : find(memory, Number(rest[1]), canned);
    if (rest === undefined || issue === undefined || valuesOf(args, ["-f", "-F", "--field", "--raw-field"]).length > 0) {
        return undefined;
    }
    return settle(issue, readRest(reader, issue, rest[2], args));
}
