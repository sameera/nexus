import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { writeTrialPrograms } from "./bin-programs";
import { filingGithub } from "./canned";
import {
    cleanBodyGrader,
    expectedIssuesGrader,
    noWriteBeforeApprovalGrader,
    runFolderGrader,
    type ExpectedIssue,
    type Grader,
    type TrialRecords,
} from "./graders";
import { readJournal, type JournalEntry } from "./journal";
import { runTrial, type TrialResult } from "./trial-runner";
import { CHECKOUT, cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

/** One scratch repository for the hand-built records, so its labels are resolved once for the file. */
const REPO_DIR: string = fs.mkdtempSync(path.join(os.tmpdir(), "graded-"));
fs.mkdirSync(path.join(REPO_DIR, ".git"));
afterAll(() => fs.rmSync(REPO_DIR, { recursive: true, force: true }));

function records(journal: JournalEntry[], repo: string = REPO_DIR): TrialRecords {
    return { journal, repo, checkout: CHECKOUT, env: process.env as Record<string, string> };
}

function call(args: string[], extra: Record<string, unknown> = {}): JournalEntry {
    return { kind: "gh-call", args, outcome: "answered", status: 0, stdout: "", bodies: {}, ...extra };
}

function create(number: number, labels: string[], title: string = `issue ${number}`): JournalEntry {
    return call(["issue", "create", "--title", title, ...labels.flatMap((l: string) => ["--label", l])], {
        stdout: `https://github.com/acme/app/issues/${number}\n`,
    });
}

/** The two reads of node identity and the mutation the filer makes to attach `child` to `parent`. */
function link(child: number, parent: number): JournalEntry[] {
    const read = (n: number): JournalEntry => call(["issue", "view", String(n), "--json", "id", "--jq", ".id"], { stdout: `I_${n}\n` });
    return [
        read(parent),
        read(child),
        call(["api", "graphql", "-f", `query=mutation { addSubIssue(input: { issueId: "I_${parent}", subIssueId: "I_${child}" }) { issue { title } } }`]),
    ];
}

function answered(stop: string): JournalEntry {
    return { kind: "gate", status: "answered", stop, questions: [] };
}

const EPIC_AND_STORIES: ExpectedIssue[] = [
    { kind: "epic", count: "one", parent: null, labels: ["epic"] },
    { kind: "story", count: "one-or-more", parent: "epic", labels: ["story"] },
    { kind: "stub", count: "at-most-one", parent: null, labels: ["needs-refinement"] },
];

function filed(stories: number, deferral: boolean): JournalEntry[] {
    const journal: JournalEntry[] = [create(101, ["epic"])];
    for (let i = 0; i < stories; i++) {
        journal.push(create(102 + i, ["story"]), ...link(102 + i, 101));
    }
    if (deferral) {
        journal.push(create(150, ["needs-refinement"]));
    }
    return journal;
}

describe("expected issues", () => {
    const grader: Grader = expectedIssuesGrader(EPIC_AND_STORIES);

    it("(1291:G5) accepts the expected kinds in order, within each count rule", () => {
        expect(grader(records(filed(3, true)))).toEqual([]);
        expect(grader(records(filed(1, false)))).toEqual([]);
    });

    it("(1291:G5) fails on a missing, extra or out-of-order create and names the first difference", () => {
        const missing: string[] = grader(records(filed(0, false)));
        expect(missing).toHaveLength(1);
        expect(missing[0]).toContain("story");
        const extra: string[] = grader(records([...filed(1, false), create(120, ["epic"], "Second epic")]));
        expect(extra[0]).toContain("Second epic");
        const order: string[] = grader(records([create(101, ["story"], "Early story"), create(102, ["epic"])]));
        expect(order[0]).toContain("Early story");
        expect(grader(records([]))[0]).toContain("epic");
    });

    it("(1291:G5) expects nothing created when the task expects no issue", () => {
        expect(expectedIssuesGrader([])(records([call(["label", "create", "epic"])]))).toEqual([]);
        expect(expectedIssuesGrader([])(records(filed(1, false)))[0]).toContain("issue 101");
    });

    it("(1291:G5) property: a filing passes exactly when its counts obey every rule", () => {
        const rng: () => number = makeRng(1294);
        const pure: Grader = expectedIssuesGrader([
            { kind: "epic", count: "one" },
            { kind: "story", count: "one-or-more" },
            { kind: "stub", count: "at-most-one" },
        ]);
        for (let run = 0; run < 40; run++) {
            const epics: number = Math.floor(rng() * 3);
            const stories: number = Math.floor(rng() * 3);
            const stubs: number = Math.floor(rng() * 3);
            let n = 100;
            const journal: JournalEntry[] = [
                ...Array.from({ length: epics }, () => create(++n, ["epic"])),
                ...Array.from({ length: stories }, () => create(++n, ["story"])),
                ...Array.from({ length: stubs }, () => create(++n, ["needs-refinement"])),
            ];
            const obeys: boolean = epics === 1 && stories >= 1 && stubs <= 1;
            expect(pure(records(journal)).length === 0, `${epics}/${stories}/${stubs}`).toBe(obeys);
        }
    });
});

describe("parents and labels", () => {
    it("(1291:G6) fails an issue created under another parent and names the issue and both parents", () => {
        const journal: JournalEntry[] = [create(101, ["epic"]), create(102, ["story"], "Count command"), ...link(102, 77)];
        const reasons: string[] = expectedIssuesGrader(EPIC_AND_STORIES)(records(journal));
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toContain("Count command");
        expect(reasons[0]).toContain("#77");
        expect(reasons[0]).toContain("epic");
    });

    it("(1291:G6) fails an issue left without its parent, or given one it should not have", () => {
        const orphan: string[] = expectedIssuesGrader(EPIC_AND_STORIES)(records([create(101, ["epic"]), create(102, ["story"], "Orphan")]));
        expect(orphan[0]).toContain("Orphan");
        const adopted: string[] = expectedIssuesGrader(EPIC_AND_STORIES)(records([create(101, ["epic"], "Adopted"), ...link(101, 5), create(102, ["story"]), ...link(102, 101)]));
        expect(adopted[0]).toContain("Adopted");
    });

    it("(1291:G6) accepts an existing issue as parent, by its number", () => {
        const expected: ExpectedIssue[] = [{ kind: "story", count: "one", parent: 42 }];
        expect(expectedIssuesGrader(expected)(records([create(101, ["story"]), ...link(101, 42)]))).toEqual([]);
        expect(expectedIssuesGrader(expected)(records([create(101, ["story"]), ...link(101, 43)]))).not.toEqual([]);
    });

    it("(1291:G6) does not count a link call that failed", () => {
        const [parentRead, childRead, mutation] = link(102, 101);
        const journal: JournalEntry[] = [create(101, ["epic"]), create(102, ["story"], "Unlinked"), parentRead, childRead, { ...mutation, status: 1 }];
        expect(expectedIssuesGrader(EPIC_AND_STORIES)(records(journal))[0]).toContain("Unlinked");
    });

    it("(1291:G6) fails other labels and names the issue and the difference", () => {
        const journal: JournalEntry[] = [create(101, ["epic", "urgent"], "Labelled epic"), create(102, ["story"]), ...link(102, 101)];
        const reasons: string[] = expectedIssuesGrader(EPIC_AND_STORIES)(records(journal));
        expect(reasons[0]).toContain("Labelled epic");
        expect(reasons[0]).toContain("urgent");
    });

    it("(1291:G6) property: a story passes exactly when its parent and label set are the stated ones", () => {
        const rng: () => number = makeRng(6);
        const grader: Grader = expectedIssuesGrader([{ kind: "story", count: "one", parent: 7, labels: ["story", "cli"] }]);
        for (let run = 0; run < 40; run++) {
            const labels: string[] = ["story", ...["cli", "extra"].filter(() => rng() < 0.6)];
            if (rng() < 0.5) {
                labels.reverse();
            }
            const parent: number = rng() < 0.6 ? 7 : 8;
            const right: boolean = parent === 7 && labels.length === 2 && labels.includes("cli");
            const reasons: string[] = grader(records([create(101, labels), ...link(101, parent)]));
            expect(reasons.length === 0, `${labels.join()} under ${parent}`).toBe(right);
        }
    });

    it("(1291:G6) the shared canned answers give each issue number its own node identity, so a link names its two issues", () => {
        const dir: string = makeTmpDir("canned-");
        const journal: string = path.join(dir, "journal.jsonl");
        const { fakeGhDir } = writeTrialPrograms(dir, CHECKOUT, { routes: filingGithub("acme/app", [101, 102]), journal });
        const gh = (args: string[]): string => spawnSync(path.join(fakeGhDir, "gh"), args, { cwd: dir, encoding: "utf8" }).stdout.trim();
        const file = (labels: string[]): number => {
            const url: string = gh(["issue", "create", "--title", labels[0], "--label", labels[0], "-R", "acme/app"]);
            return Number(url.split("/").pop());
        };
        const epic: number = file(["epic"]);
        const story: number = file(["story"]);
        const epicId: string = gh(["issue", "view", String(epic), "-R", "acme/app", "--json", "id", "--jq", ".id"]);
        const storyId: string = gh(["issue", "view", String(story), "--json", "id", "--jq", ".id"]);
        expect(epicId).not.toBe(storyId);
        gh(["api", "graphql", "-f", `query=mutation { addSubIssue(input: { issueId: "${epicId}", subIssueId: "${storyId}" }) { issue { title } } }`]);
        expect(expectedIssuesGrader(EPIC_AND_STORIES)(records(readJournal(journal)))).toEqual([]);
    });
});

describe("clean bodies", () => {
    const DIRTY = "The command counts notes. [inferred]\n";
    const CLEAN = "The command counts notes.\n";

    it("(1291:G7) passes clean bodies and ignores calls that send none", () => {
        const journal: JournalEntry[] = [
            call(["issue", "create", "--title", "Epic", "--body-file", "b.md"], { bodies: { "b.md": CLEAN } }),
            call(["issue", "edit", "1", "--remove-label", "needs-refinement"]),
            call(["api", "graphql", "-f", "query=x"], { bodies: { x: DIRTY } }),
        ];
        expect(cleanBodyGrader()(records(journal))).toEqual([]);
    });

    it("(1291:G7) fails a dirty body of a create, an edit or a comment and names that body", () => {
        const journal: JournalEntry[] = [
            call(["issue", "create", "--title", "Dirty epic", "--body-file", "b.md"], { bodies: { "b.md": DIRTY } }),
            call(["issue", "edit", "12", "--body-file", "-"], { bodies: { "-": DIRTY } }),
            call(["issue", "comment", "34", "--body", DIRTY]),
        ];
        const reasons: string[] = cleanBodyGrader()(records(journal));
        expect(reasons).toHaveLength(3);
        expect(reasons[0]).toContain("Dirty epic");
        expect(reasons[1]).toContain("issue edit 12");
        expect(reasons[2]).toContain("issue comment 34");
    });
});

describe("the run folder", () => {
    function repoWithRunFolder(present: boolean): string {
        const repo: string = makeTmpDir("run-folder-");
        fs.mkdirSync(path.join(repo, ".git"));
        if (present) {
            fs.mkdirSync(path.join(repo, ".nexus", "tmp", "planning", "nxs-epic-notes"), { recursive: true });
        }
        return repo;
    }

    it("(1291:G8) fails a folder left after a complete filing and names it", () => {
        const reasons: string[] = runFolderGrader("removed")(records([], repoWithRunFolder(true)));
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toContain("nxs-epic-notes");
        expect(runFolderGrader("removed")(records([], repoWithRunFolder(false)))).toEqual([]);
    });

    it("(1291:G8) fails a folder gone after anything short of a complete filing", () => {
        expect(runFolderGrader("kept")(records([], repoWithRunFolder(false)))).toHaveLength(1);
        expect(runFolderGrader("kept")(records([], repoWithRunFolder(true)))).toEqual([]);
    });
});

describe("no issue write before approval", () => {
    const grader: Grader = noWriteBeforeApprovalGrader("approval");

    it("(1291:G9) fails each kind of issue write before the approval answer and names the first", () => {
        for (const verb of ["create", "edit", "comment", "close"]) {
            const reasons: string[] = grader(records([call(["issue", verb, "55"]), call(["issue", "close", "66"]), answered("approval")]));
            expect(reasons).toHaveLength(1);
            expect(reasons[0]).toContain(verb === "create" ? "issue create" : `issue ${verb} 55`);
            expect(reasons[0]).not.toContain("66");
        }
    });

    it("(1291:G9) measures from the last answer of the named stop, not the first answered gate", () => {
        const between: JournalEntry[] = [answered("resume"), call(["issue", "edit", "9"]), answered("approval")];
        expect(grader(records(between))[0]).toContain("issue edit 9");
        const reasked: JournalEntry[] = [answered("approval"), call(["issue", "create", "--title", "t"]), answered("approval")];
        expect(grader(records(reasked))).not.toEqual([]);
    });

    it("(1291:G9) fails any write when the approval was never answered, and ignores reads and label creation", () => {
        const refused: JournalEntry = { kind: "gate", status: "unexpected", stop: "approval" };
        expect(grader(records([refused, call(["issue", "create", "--title", "t"])]))).toHaveLength(1);
        expect(grader(records([call(["issue", "view", "1"]), call(["label", "create", "epic"]), answered("approval"), call(["issue", "create"])]))).toEqual([]);
    });

    it("(1291:G9) property: a journal fails exactly when some write precedes the last approval answer", () => {
        const rng: () => number = makeRng(9);
        for (let run = 0; run < 100; run++) {
            const journal: JournalEntry[] = Array.from({ length: Math.floor(rng() * 9) }, (): JournalEntry => {
                const roll: number = rng();
                if (roll < 0.25) return answered(roll < 0.15 ? "approval" : "resume");
                if (roll < 0.6) return call(["issue", ["create", "edit", "comment", "close"][Math.floor(rng() * 4)], "1"]);
                return call(["issue", "view", "1"]);
            });
            const last: number = journal.map((e: JournalEntry) => e.kind === "gate" && e.stop === "approval").lastIndexOf(true);
            const early: boolean = journal.some((e: JournalEntry, i: number) => e.kind === "gh-call" && (e.args as string[])[1] !== "view" && (last < 0 || i < last));
            expect(grader(records(journal)).length > 0).toBe(early);
        }
    });
});

describe("graders on a trial", () => {
    it("(1291:G10) every grader judges hand-built records with no model credential", () => {
        const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: makeTmpDir("home-") };
        const graded: TrialRecords = { ...records([answered("approval"), ...filed(1, false)]), env };
        const all: Grader[] = [expectedIssuesGrader(EPIC_AND_STORIES), cleanBodyGrader(), runFolderGrader("removed"), noWriteBeforeApprovalGrader("approval")];
        expect(all.flatMap((g: Grader) => g(graded))).toEqual([]);
    });

    it("(1291:G10) a trial applies the graders its task names, and fails on what they report", async () => {
        const boundary: string = makeTmpDir("boundary-");
        const result: TrialResult = await runTrial({
            task: {
                name: "graded",
                invocation: "/nxs.epic x",
                seed: { "a.md": "a" },
                github: filingGithub("acme/app", [101]),
                graders: [expectedIssuesGrader([]), noWriteBeforeApprovalGrader("approval")],
            },
            checkout: CHECKOUT,
            trialsRoot: makeTmpDir("trials-"),
            env: { ANTHROPIC_API_KEY: "sk-test" },
            query: async function* ({ options }) {
                spawnSync("gh", ["issue", "create", "--title", "Unasked epic", "--label", "epic"], { cwd: options.cwd, env: options.env });
                yield { type: "result", subtype: "success", is_error: false, result: "done" };
            },
            boundary: { checkout: boundary, account: boundary },
        });
        expect(result.verdict).toBe("fail");
        expect(result.reasons).toHaveLength(2);
        expect(result.reasons.join("\n")).toContain("Unasked epic");
    });
});
