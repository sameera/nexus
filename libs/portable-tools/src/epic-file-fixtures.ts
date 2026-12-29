/**
 * The scaffolding the `nexus epic-file` specs share: a scratch checkout with a planning run folder,
 * a fake platform client both filers and the command answer from, and the draft builder.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { type GhRunner, type RunResult } from "@nexus/delivery-config/gh";
import { type EpicFileEnvironment, type EpicFileResult, runEpicFile } from "./epic-file.js";

export const OK = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
export const FAIL = (stderr = "boom"): RunResult => ({ status: 1, stdout: "", stderr });

export const REPO = "acme/tracker";

/** The asset store the specs declare. */
export const STORE = "acme/assets";

/** The commit of the `n`th write to the store. */
export const commit = (n: number): string => String(n).padStart(40, "0");

export interface Created {
    number: string;
    title: string;
    labels: string[];
    body: string;
}

export interface Issue {
    title: string;
    labels: string[];
    type: string | null;
    parent: string | null;
    state?: "open" | "closed";
    comments?: string[];
    related?: string[];
}

export interface Platform {
    env: EpicFileEnvironment;
    calls: string[][];
    created: Created[];
    bodies: Record<string, string>;
    /** The labels, issue type and parent the platform holds for each issue. */
    issues: Record<string, Issue>;
    /** Each write to the asset store, in order: the file's path there and its content. */
    published: { path: string; content: string }[];
    /** Every call that changes something on the platform. */
    writes: () => string[][];
}

function isWrite(args: string[]): boolean {
    if (args[0] === "issue") return args[1] === "create" || args[1] === "edit" || args[1] === "comment" || args[1] === "close";
    if (args[0] === "label") return args[1] === "create";
    if (args[0] !== "api") return false;
    return args.includes("--method") || args.includes("-X") || args.some((arg: string) => arg.startsWith("query=") && arg.includes("mutation"));
}

export function platform(answers: (args: string[], made: Created[]) => RunResult | undefined = () => undefined): Platform {
    const calls: string[][] = [];
    const created: Created[] = [];
    const bodies: Record<string, string> = {};
    const issues: Record<string, Issue> = {};
    const published: { path: string; content: string }[] = [];
    let next = 100;
    const issue = (number: string): Issue => (issues[number] ??= { title: "", labels: [], type: null, parent: null });
    const shown = (number: string): string => {
        const { title, labels, type } = issue(number);
        return JSON.stringify({ number: Number(number), title, labels, type });
    };
    const flagged = (args: string[], flag: string): string[] => args.filter((_: string, i: number) => args[i - 1] === flag);
    const bodyFrom = (args: string[]): string => fs.readFileSync(args[args.indexOf("--body-file") + 1], "utf8");
    const numberIn = (args: string[]): string => args.slice(2).find((arg: string) => /^\d+$/.test(arg)) ?? "";
    const field = (args: string[], name: string): string => (args.find((arg: string) => arg.startsWith(`${name}=`)) ?? "").slice(name.length + 1);
    const rest = (number: string): object => {
        const { title, labels, type, state } = issue(number);
        return {
            number: Number(number),
            title,
            state: state ?? "open",
            body: bodies[number] ?? "",
            labels: labels.map((name: string) => ({ name })),
            type: type === null ? null : { name: type },
        };
    };
    /** The calls the work around the issues makes: features, relations, comments and the asset store. */
    const surrounding = (args: string[]): RunResult | undefined => {
        const line: string = args.join(" ");
        const inStore: string | undefined = args.find((arg: string) => arg.startsWith(`repos/${STORE}/contents/`));
        if (inStore !== undefined) {
            const at: string = inStore.slice(`repos/${STORE}/contents/`.length).replace(/\?.*$/, "");
            if (!args.includes("PUT")) return published.some((one) => one.path === at) ? OK("blob\n") : FAIL("HTTP 404");
            const sent = JSON.parse(fs.readFileSync(args[args.indexOf("--input") + 1], "utf8")) as { content: string };
            published.push({ path: at, content: Buffer.from(sent.content, "base64").toString() });
            return OK(JSON.stringify({ commit: { sha: commit(published.length) } }));
        }
        if (args[0] === "issue" && args[1] === "comment") {
            (issue(args[2]).comments ??= []).push(bodyFrom(args));
            return OK("");
        }
        if (args[0] === "issue" && args[1] === "view" && args.includes("url")) return OK(`https://github.com/${REPO}/issues/${numberIn(args)}\n`);
        if (args[0] === "issue" && args[1] === "view" && args.includes("body") && !args.includes("--jq")) {
            return OK(JSON.stringify({ body: bodies[numberIn(args)] ?? "" }));
        }
        if (args[0] !== "api") return undefined;
        if (line.includes("addRelatesTo")) {
            (issue(field(args, "related").slice(2)).related ??= []).push(field(args, "issue").slice(2));
            return OK("{}");
        }
        if (line.includes("relatesTo(")) {
            const number: string = field(args, "num");
            const { labels, type, related } = issue(number);
            const nodes = (related ?? []).map((other: string) => ({ number: Number(other), repository: { nameWithOwner: REPO } }));
            const found = { id: `I_${number}`, issueType: type === null ? null : { name: type }, labels: { nodes: labels.map((name: string) => ({ name })) }, relatesTo: { nodes } };
            return OK(JSON.stringify({ data: { repository: { issue: found } } }));
        }
        const commented: RegExpExecArray | null = /issues\/(\d+)\/comments/.exec(line);
        if (commented !== null) {
            const held: string[] = (issue(commented[1]).comments ??= []);
            return OK(JSON.stringify([held.map((body: string) => ({ body, author_association: "OWNER" }))]));
        }
        if (args.includes("PATCH")) {
            issue(/issues\/(\d+)/.exec(line)?.[1] ?? "").state = "closed";
            return OK("{}");
        }
        const listing: string | undefined = args.find((arg: string) => arg.includes("/issues?state=all"));
        if (listing !== undefined) {
            const label: string = /labels=([^&]+)/.exec(listing)?.[1] ?? "";
            return OK(JSON.stringify([Object.keys(issues).filter((number: string) => issues[number].labels.includes(label)).map(rest)]));
        }
        const whole: RegExpExecArray | null = /^repos\/[^ ]+\/issues\/(\d+)$/.exec(args[1] ?? "");
        if (args.length === 2 && whole !== null) return OK(JSON.stringify(rest(whole[1])));
        return undefined;
    };
    const answer = (args: string[]): RunResult => {
        const around: RunResult | undefined = surrounding(args);
        if (around !== undefined) return around;
        if (args[0] === "repo" && args[1] === "view") return OK(`${REPO}\n`);
        if (args[0] === "issue" && args[1] === "create") {
            const number = String(next++);
            const labels: string[] = args.filter((_: string, i: number) => args[i - 1] === "--label");
            bodies[number] = bodyFrom(args);
            created.push({ number, title: args[args.indexOf("--title") + 1], labels, body: bodies[number] });
            issues[number] = { title: args[args.indexOf("--title") + 1], labels: [...labels], type: null, parent: null };
            return OK(`https://github.com/${REPO}/issues/${number}\n`);
        }
        if (args[0] === "issue" && args[1] === "edit") {
            const edited: Issue = issue(numberIn(args));
            if (args.includes("--body-file")) bodies[numberIn(args)] = bodyFrom(args);
            if (args.includes("--title")) edited.title = flagged(args, "--title")[0];
            edited.labels = [...edited.labels.filter((label: string) => !flagged(args, "--remove-label").includes(label)), ...flagged(args, "--add-label")];
            return OK("");
        }
        if (args[0] === "issue" && args[1] === "view") {
            if (args.includes("number,title,labels")) return OK(JSON.stringify({ labels: (issues[numberIn(args)]?.labels ?? ["needs-refinement"]).map((name: string) => ({ name })) }));
            if (args.includes("body")) return OK(bodies[numberIn(args)] ?? "");
            return OK(`I_${numberIn(args)}\n`);
        }
        const link = /issueId: "I_(\d+)",\s*subIssueId: "I_(\d+)"/.exec(args.join(" "));
        if (link !== null) issue(link[2]).parent = link[1];
        const typed: string | undefined = args.find((arg: string) => arg.startsWith("typeId=T_"));
        if (typed !== undefined) issue((args.find((arg: string) => arg.startsWith("issueId=I_")) as string).slice("issueId=I_".length)).type = typed.slice("typeId=T_".length);
        const listed = /issues\/(\d+)\/sub_issues/.exec(args.join(" "));
        if (args[0] === "api" && listed !== null) {
            return OK(Object.keys(issues).filter((number: string) => issues[number].parent === listed[1]).map((number: string) => `${shown(number)}\n`).join(""));
        }
        const read = /^repos\/[^ ]+\/issues\/(\d+)$/.exec(args[1] ?? "");
        if (args[0] === "api" && read !== null && args[2] === "--jq") return OK(`${shown(read[1])}\n`);
        if (args[0] === "api" && args[3] === ".id") return OK(`900${/issues\/(\d+)/.exec(args[1])?.[1]}\n`);
        return OK("");
    };
    const run: GhRunner = (args: string[]): RunResult => {
        calls.push(args);
        return answers(args, created) ?? answer(args);
    };
    return {
        calls,
        created,
        bodies,
        issues,
        published,
        writes: () => calls.filter(isWrite),
        env: {
            filer: { runnerFor: () => run, sleep: () => undefined, random: () => 0 },
            epic: {
                runnerFor: () => run,
                gitFor: () => () => OK("true\n"),
                hasGh: () => true,
                interactive: () => false,
                isTerminal: () => false,
                prompt: () => null,
            },
        },
    };
}

export interface DraftStory {
    title: string;
    blockedBy?: string[];
    /** Extra prose under the story's Notes. */
    notes?: string;
    /** The acceptance criteria lines, as written. */
    criteria?: string[];
    /** Outside the smallest usable version. */
    unticked?: boolean;
    inferred?: boolean;
}

export interface DraftOptions {
    frontmatter?: Record<string, string>;
    description?: string;
}

export function draftText(stories: DraftStory[], options: DraftOptions = {}): string {
    const fields: Record<string, string> = { epic: '"Demo epic"', complexity: "M", complexity_drivers: "[several parts that meet]", feature_path: "docs/features/demo", ...options.frontmatter };
    const label = (story: DraftStory): string => (story.inferred ? "`[inferred]`" : '`[asked: "do it"]`');
    return [
        "---",
        ...Object.entries(fields).map(([key, value]: [string, string]) => `${key}: ${value}`),
        "---",
        "",
        "# Epic: Demo epic",
        "",
        "## Description",
        "",
        options.description ?? "A demo.",
        "",
        "## Implementation Order",
        "",
        ...stories.map((story: DraftStory) => `- **${story.title}** — blocked by: ${story.blockedBy?.join("; ") || "none"}`),
        "",
        "## Smallest Usable Version",
        "",
        stories.filter((story: DraftStory) => !story.unticked).map((story: DraftStory) => story.title).join("; "),
        "",
        "## User Stories",
        "",
        ...stories.flatMap((story: DraftStory, index: number) => [
            `### Story ${index + 1}: ${story.title} ${label(story)}`,
            "",
            "- **size:** S",
            "",
            "#### Acceptance Criteria",
            "",
            ...(story.criteria ?? [`- [ ] ${story.title} works \`[asked: "do it"]\``]),
            "",
            "#### Notes",
            "",
            story.notes ?? "None.",
            "",
        ]),
        "## Assumptions",
        "",
        "- Something holds `[inferred]`",
        "",
    ].join("\n");
}

export interface Run {
    root: string;
    runDir: string;
    draft: string;
}

export interface CheckoutOptions {
    github?: Record<string, string>;
    /** Files relative to the run folder. */
    run?: Record<string, string>;
    /** Files relative to the checkout root. */
    files?: Record<string, string>;
}

export function checkout(draft: string, options: CheckoutOptions = {}): Run {
    const root: string = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-epic-file-")));
    const github: Record<string, string> = {
        classification: "labels",
        "epic-label": "epic",
        "story-label": "story",
        "epic-repo": REPO,
        project: "none",
        ...options.github,
    };
    const runDir: string = path.join(root, ".nexus", "tmp", "planning", "nxs-epic-demo");
    const files: Record<string, string> = {
        ".nexus/config/settings.yml": ["github:", ...Object.entries(github).filter(([, v]) => v !== "").map(([k, v]) => `  ${k}: ${v}`), ""].join("\n"),
        "docs/features/demo/README.md": "# Demo\n",
        ...options.files,
    };
    for (const [name, content] of Object.entries({ "epic.md": draft, ...options.run })) {
        files[path.join(".nexus", "tmp", "planning", "nxs-epic-demo", name)] = content;
    }
    for (const [relative, content] of Object.entries(files)) {
        const file: string = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }
    return { root, runDir, draft: path.join(runDir, "epic.md") };
}

export interface Outcome {
    code: number;
    result: EpicFileResult;
    /** Whether the run folder still stood when the result was written out. */
    standingAtResult: boolean;
}

export function file(run: Run, gh: Platform, argv?: string[]): Outcome {
    const out: string[] = [];
    let standingAtResult = false;
    const code: number = runEpicFile(
        argv ?? ["--draft", run.draft],
        {
            cwd: run.root,
            stdout: (line: string) => {
                standingAtResult = fs.existsSync(run.runDir);
                out.push(line);
            },
            stderr: () => undefined,
        },
        gh.env,
    );
    return { code, result: JSON.parse(out.join("\n")) as EpicFileResult, standingAtResult };
}
