import { describe, expect, it, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { filingGithub } from "./canned";
import { promotionGrader, promotionTask } from "./entry-mode-tasks";
import { assetsTask } from "./filing-path-tasks";
import { CANNED_NUMBERS, FIRST_TASK_GITHUB } from "./first-task";
import { answerCall, githubReasons, type CannedTable, type FakeGhConfig, type GhAnswer } from "./fake-gh";
import { readJournal, type JournalEntry } from "./journal";
import { cleanTmpDirs, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

const REPO = "acme/app";
const CHILDREN_QUERY = "query=query($owner:String!,$repo:String!,$num:Int!){repository(owner:$owner,name:$repo){issue(number:$num){subIssues(first:100){nodes{number title state}}}}}";
const FACTS_QUERY = "query=query($num:Int!){repository(owner:\"acme\",name:\"app\"){issue(number:$num){parent{number} issueType{name} state stateReason labels(first:100){nodes{name}}}}}";

interface Rig {
    gh: (...args: string[]) => GhAnswer;
    file: (content: string) => string;
    reasons: () => string[];
}

/** Each call reads and writes the state file afresh, as each `gh` process of a trial does. */
function rig(routes: CannedTable = filingGithub(REPO, [101, 102, 103])): Rig {
    const dir: string = makeTmpDir("issue-memory-");
    const config: FakeGhConfig = { journal: path.join(dir, "journal.jsonl"), state: path.join(dir, "state.json"), routes };
    fs.writeFileSync(config.journal, "");
    let files = 0;
    return {
        gh: (...args) => answerCall(config, { args, cwd: dir }),
        file: (content) => {
            const file: string = path.join(dir, `body-${files++}.md`);
            fs.writeFileSync(file, content);
            return file;
        },
        reasons: () => githubReasons(readJournal(config.journal)),
    };
}

function link(parent: number, child: number): string[] {
    return ["api", "graphql", "-f", `query=mutation { addSubIssue(input: { issueId: "I_${parent}", subIssueId: "I_${child}" }) { issue { title } } }`];
}

describe("a read after a write shows the write", () => {
    it("shows a created issue as it was filed, by number and by address", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "Count notes", "--body-file", r.file("The filed body"), "--label", "epic", "--label", "needs-refinement");
        expect(r.gh("issue", "view", "101", "--json", "body", "--jq", ".body").stdout).toBe("The filed body\n");
        expect(JSON.parse(r.gh("issue", "view", `https://github.com/${REPO}/issues/101`, "-R", REPO, "--json", "number,title,body,labels,state").stdout)).toEqual({
            number: 101,
            title: "Count notes",
            body: "The filed body",
            labels: [{ name: "epic" }, { name: "needs-refinement" }],
            state: "OPEN",
        });
        expect(JSON.parse(r.gh("api", `repos/${REPO}/issues/101`).stdout)).toMatchObject({ number: 101, title: "Count notes", body: "The filed body" });
        expect(r.gh("api", "repos/{owner}/{repo}/issues/101", "-q", ".id").stdout).toMatch(/^\d+\n$/);
    });

    it("shows an edit of an issue that was there before the run, and keeps what the edit did not touch", () => {
        const before = { number: 1199, title: "The stub", body: "stub body", state: "OPEN", labels: [{ name: "epic" }, { name: "needs-refinement" }] };
        const r: Rig = rig([{ match: { pattern: "^issue view 1199 --json (number|title)" }, result: { stdout: JSON.stringify(before) } }, ...filingGithub(REPO, [1401])]);
        expect(JSON.parse(r.gh("issue", "view", "1199", "--json", "number,title,body,labels,state").stdout)).toEqual(before);
        r.gh("issue", "edit", "1199", "--body-file", r.file("the epic body"), "--remove-label", "needs-refinement", "--add-label", "epic");
        expect(JSON.parse(r.gh("issue", "view", "1199", "--json", "number,title,body,labels,state").stdout)).toEqual({ ...before, body: "the epic body", labels: [{ name: "epic" }] });
        const facts = JSON.parse(r.gh("api", "graphql", "-f", FACTS_QUERY, "-F", "num=1199").stdout);
        expect(facts.data.repository.issue).toMatchObject({ parent: null, issueType: null, state: "OPEN", stateReason: null, labels: { nodes: [{ name: "epic" }] } });
    });

    it("lists the children a run linked, and no others, each naming its parent", () => {
        const r: Rig = rig();
        for (const title of ["Epic", "Story A", "Story B"]) {
            r.gh("issue", "create", "--title", title, "--body", "b", "--label", "story");
        }
        const children = (): string => r.gh("api", `repos/${REPO}/issues/101/sub_issues`, "--paginate", "--jq", ".[].number").stdout;
        expect(children()).toBe("");
        r.gh(...link(101, 103));
        r.gh(...link(101, 102));
        r.gh(...link(101, 102));
        expect(children()).toBe("103\n102\n");
        expect(r.gh("api", "graphql", "-f", CHILDREN_QUERY, "-F", "num=101", "--jq", ".data.repository.issue.subIssues.nodes[].number").stdout).toBe("103\n102\n");
        const facts = JSON.parse(r.gh("api", "graphql", "-f", FACTS_QUERY, "-F", "num=102").stdout);
        expect(facts.data.repository.issue.parent).toMatchObject({ number: 101 });
    });

    it("answers a blocker link in the first task's own table too", () => {
        const r: Rig = rig(FIRST_TASK_GITHUB);
        const link = `repos/{owner}/{repo}/issues/${CANNED_NUMBERS[1]}/dependencies/blocked_by`;
        expect(r.gh("api", "--method", "POST", link, "-F", "issue_id=1").status).toBe(0);
        expect(r.reasons()).toEqual([]);
    });

    it("shows an issue's blockers once the run has linked them, by number and by id, and none before", () => {
        const r: Rig = rig();
        for (const title of ["Epic", "Story A", "Story B"]) {
            r.gh("issue", "create", "--title", title, "--body", "b");
        }
        const id = (issue: number): string => r.gh("api", `repos/{owner}/{repo}/issues/${issue}`, "-q", ".id").stdout.trim();
        const blockers = (issue: number, field: string): string => r.gh("api", `repos/${REPO}/issues/${issue}/dependencies/blocked_by`, "--jq", `.[].${field}`).stdout;
        expect(new Set([101, 102, 103].map(id)).size).toBe(3);
        expect(blockers(103, "id")).toBe("");
        expect(r.gh("api", "--method", "POST", "repos/{owner}/{repo}/issues/103/dependencies/blocked_by", "-F", `issue_id=${id(102)}`).status).toBe(0);
        expect(blockers(103, "id")).toBe(`${id(102)}\n`);
        expect(blockers(103, "number")).toBe("102\n");
        expect(blockers(102, "number")).toBe("");
        expect(r.reasons()).toEqual([]);
    });

    it("shows the comments a run posted, alone or beside other fields, and none before", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "t", "--body", "b");
        const count = (...jq: string[]): string => r.gh("issue", "view", "101", "--json", "body,comments", ...jq).stdout;
        expect(count("--jq", ".comments | length")).toBe("0\n");
        r.gh("issue", "comment", "101", "--body-file", r.file("the decisions"));
        r.gh("issue", "comment", `https://github.com/${REPO}/issues/101`, "--body", "a second");
        expect(count("-q", ".comments|length")).toBe("2\n");
        expect(count("--jq", ".comments[].body")).toBe("the decisions\na second\n");
        expect(JSON.parse(r.gh("issue", "view", "101", "--json", "title,body,labels,comments").stdout)).toMatchObject({ title: "t", comments: [{ body: "the decisions" }, { body: "a second" }] });
        expect(r.reasons()).toEqual([]);
    });

    it("answers the edit-history read, with no edit for a body never edited", () => {
        const r: Rig = rig();
        const history = (): Array<{ diff: string }> => {
            const query = 'query=query{repository(owner:"acme",name:"app"){issue(number:101){body userContentEdits(first:10){nodes{editedAt editor{login} diff}}}}}';
            return JSON.parse(r.gh("api", "graphql", "-f", query).stdout).data.repository.issue.userContentEdits.nodes;
        };
        r.gh("issue", "create", "--title", "t", "--body", "first");
        expect(history()).toEqual([]);
        r.gh("issue", "edit", "101", "--body", "second");
        expect(history().map((e) => e.diff)).toEqual(["second", "first"]);
        expect(r.reasons()).toEqual([]);
    });
});

describe("the issue list after the run has filed", () => {
    function filed(routes?: CannedTable): Rig {
        const r: Rig = rig(routes);
        r.gh("issue", "create", "--title", "Count notes", "--body", "Counts the notes folder.", "--label", "epic");
        r.gh("issue", "create", "--title", "Print the count", "--body", "Story one.", "--label", "story");
        r.gh("issue", "create", "--title", "Watch the folder", "--body", "Later.", "--label", "epic", "--label", "needs-refinement");
        return r;
    }
    const numbers = (r: Rig, ...filters: string[]): number[] =>
        (JSON.parse(r.gh("issue", "list", ...filters, "--json", "number").stdout) as Array<{ number: number }>).map((i) => i.number);

    it("is empty before the first create, then holds what was filed, newest first", () => {
        const r: Rig = rig();
        expect(r.gh("issue", "list", "--json", "number").stdout).toBe("[]\n");
        expect(r.gh("issue", "list")).toMatchObject({ status: 0, stdout: "" });
        const after: Rig = filed();
        expect(JSON.parse(after.gh("issue", "list", "--state", "all", "--limit", "2", "--json", "number,title,state,labels").stdout)).toEqual([
            { number: 103, title: "Watch the folder", state: "OPEN", labels: [{ name: "epic" }, { name: "needs-refinement" }] },
            { number: 102, title: "Print the count", state: "OPEN", labels: [{ name: "story" }] },
        ]);
    });

    it("honours the label, state and search filters", () => {
        const r: Rig = filed();
        expect(numbers(r, "--label", "epic")).toEqual([103, 101]);
        expect(numbers(r, "-l", "epic,needs-refinement")).toEqual([103]);
        expect(numbers(r, "--label", "epic", "--label", "story")).toEqual([]);
        expect(numbers(r, "-R", REPO, "--state", "open")).toEqual([103, 102, 101]);
        expect(numbers(r, "--state", "closed")).toEqual([]);
        expect(numbers(r, "--search", "count in:title")).toEqual([102, 101]);
        expect(numbers(r, "--search", '"notes folder"')).toEqual([101]);
        expect(numbers(r, "-S", "is:open label:epic -label:needs-refinement")).toEqual([101]);
        expect(r.reasons()).toEqual([]);
    });

    it("prints the plain listing the backlog query asks for", () => {
        const r: Rig = filed();
        const line: string = r.gh("issue", "list", "--repo", REPO, "--state", "open", "--label", "needs-refinement").stdout;
        expect(line).toMatch(/^103\tOPEN\tWatch the folder\tepic, needs-refinement\t\d{4}-\S+Z\n$/);
    });

    it("is answered in the first task's own table too", () => {
        const r: Rig = filed(FIRST_TASK_GITHUB);
        expect(numbers(r, "--state", "all")).toHaveLength(3);
        expect(r.reasons()).toEqual([]);
    });

    it("shows the issue that was there before the run, as it was and then as the run left it", () => {
        const r: Rig = rig(promotionTask().github);
        const listed = (): unknown => JSON.parse(r.gh("issue", "list", "--label", "epic", "--json", "number,labels").stdout);
        expect(listed()).toEqual([{ number: 1199, labels: [{ name: "epic" }, { name: "needs-refinement" }] }]);
        r.gh("issue", "edit", "1199", "--remove-label", "needs-refinement", "--body", "the epic");
        expect(listed()).toEqual([{ number: 1199, labels: [{ name: "epic" }] }]);
    });

    it("fails and names a listing by a filter it cannot apply, or of another repository", () => {
        const r: Rig = filed();
        for (const args of [["--milestone", "v1"], ["--search", "involves:someone"], ["-R", "other/repo"], ["--json", "number,milestone"]]) {
            expect(r.gh("issue", "list", ...args).status, args.join(" ")).not.toBe(0);
        }
        expect(r.reasons()).toHaveLength(4);
    });
});

describe("a --jq expression", () => {
    function filed(): Rig {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "Count notes", "--body", "b", "--label", "epic", "--label", "cli");
        r.gh("issue", "create", "--title", "Story", "--body", "b", "--label", "story");
        return r;
    }
    const list = (r: Rig, jq: string): GhAnswer => r.gh("issue", "list", "--json", "number,title,labels", "--jq", jq);

    it.each([
        ['.[]|"\\(.number) \\(.title) \\([.labels[].name])"', '102 Story ["story"]\n101 Count notes ["epic","cli"]\n'],
        ['.[]|"\\(.number) \\(.title[0:5]) \\([.labels[].name]|join(","))"', "102 Story story\n101 Count epic,cli\n"],
        ['[.[].number]|join(",")', "102,101\n"],
        ["length", "2\n"],
        ['.[] | select(.title == "Story") | .number', "102\n"],
        ['.[] | select(.title | startswith("Count")) | {number, t: .title}', '{"number":101,"t":"Count notes"}\n'],
        ['[.[] | select(any(.labels[]; .name == "epic"))] | length', "1\n"],
        ['.[] | select(.labels | map(.name) | index("epic")) | .number', "101\n"],
        ['.[] | [.number, .title] | @tsv', "102\tStory\n101\tCount notes\n"],
        [".[0].number, .[-1].number", "102\n101\n"],
        ["sort_by(.number) | .[].number", "101\n102\n"],
        [".[0].milestone", "\n"],
        ['.[5].title // "none"', "none\n"],
    ])("%s prints what gh prints", (jq, out) => {
        expect(list(filed(), jq)).toMatchObject({ status: 0, stdout: out });
    });

    it("that real gh would refuse is refused, without a missing answer", () => {
        const r: Rig = filed();
        expect(list(r, ".title").status).not.toBe(0);
        expect(r.reasons()).toEqual([]);
    });

    it("that the stand-in cannot evaluate has no answer and is named", () => {
        const r: Rig = filed();
        expect(list(r, "reduce .[] as $i (0; . + 1)").status).not.toBe(0);
        expect(r.reasons()).toHaveLength(1);
    });
});

describe("a read the stage's commands make in another form", () => {
    function filed(): Rig {
        const r: Rig = rig();
        for (const title of ["Epic", "Story A", "Story B"]) {
            r.gh("issue", "create", "--title", title, "--body", "b", "--label", "story");
        }
        return r;
    }

    it("shows the comments over REST, in pages when asked, by an author who speaks for the repository", () => {
        const r: Rig = filed();
        r.gh("issue", "comment", "101", "--body", "part 1");
        const [page] = JSON.parse(r.gh("api", `repos/${REPO}/issues/101/comments`, "--paginate", "--slurp").stdout);
        expect(page).toEqual([expect.objectContaining({ body: "part 1", author_association: "OWNER" })]);
        expect(r.gh("api", "--paginate", `repos/${REPO}/issues/101/comments?per_page=100`, "--jq", ".[].body").stdout).toBe("part 1\n");
    });

    it("shows parent, children and blockers as issue view fields", () => {
        const r: Rig = filed();
        r.gh(...link(101, 102));
        r.gh(...link(101, 103));
        r.gh("api", "-X", "POST", "repos/{owner}/{repo}/issues/103/dependencies/blocked_by", "-F", "issue_id=9000102");
        expect(r.gh("issue", "view", "101", "--json", "subIssues", "-q", ".subIssues.nodes[].number").stdout).toBe("102\n103\n");
        const story = JSON.parse(r.gh("issue", "view", "103", "--json", "parent,blockedBy").stdout);
        expect(story).toMatchObject({ parent: { number: 101 }, blockedBy: { totalCount: 1, nodes: [{ number: 102 }] } });
        const query = "query=query($n:Int!){repository(owner:\"acme\",name:\"app\"){issue(number:$n){subIssues(first:50){totalCount nodes{number}}}}}";
        expect(JSON.parse(r.gh("api", "graphql", "-f", query, "-F", "n=101").stdout).data.repository.issue.subIssues.totalCount).toBe(2);
        expect(r.reasons()).toEqual([]);
    });

    it("applies one edit to every issue it names", () => {
        const r: Rig = filed();
        r.gh("issue", "edit", "102", "103", "--add-label", "cli");
        for (const n of ["102", "103"]) {
            expect(r.gh("issue", "view", n, "--json", "labels", "--jq", "[.labels[].name]|join(\",\")").stdout).toBe("story,cli\n");
        }
    });

    it("shows a promoted stub without children, blockers or comments until the run makes them", () => {
        const r: Rig = rig(promotionTask().github);
        const rest = (what: string): string => r.gh("api", `repos/${REPO}/issues/1199/${what}`, "--jq", ".[].number").stdout;
        expect([rest("sub_issues"), rest("dependencies/blocked_by")]).toEqual(["", ""]);
        expect(r.gh("issue", "view", "1199", "--json", "comments", "--jq", ".comments[].body").stdout).toBe("");
        expect(JSON.parse(r.gh("issue", "view", "1199", "--json", "url,title,labels").stdout)).toMatchObject({ url: `https://github.com/${REPO}/issues/1199`, labels: [{ name: "epic" }, { name: "needs-refinement" }] });
        r.gh("issue", "comment", "1199", "--body", "gist");
        expect(r.gh("issue", "view", "1199", "--json", "comments", "--jq", ".comments|length").stdout).toBe("1\n");
        expect(r.reasons()).toEqual([]);
    });

    it("prints the repository's fields as asked", () => {
        const r: Rig = rig();
        expect(JSON.parse(r.gh("repo", "view", "--json", "nameWithOwner").stdout)).toEqual({ nameWithOwner: REPO });
        expect(JSON.parse(r.gh("repo", "view", "--json", "nameWithOwner,url").stdout)).toEqual({ nameWithOwner: REPO, url: `https://github.com/${REPO}` });
        expect(r.gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").stdout).toBe(`${REPO}\n`);
    });
});

describe("a read of the issues repository's visibility", () => {
    const TABLES: Array<[string, CannedTable]> = [
        ["the assets task", assetsTask().github ?? []],
        ["the promotion task", promotionTask().github ?? []],
        ["the first task", FIRST_TASK_GITHUB],
        ["the shared filing table", filingGithub(REPO, [101])],
    ];

    it.each(TABLES)("says private in every form, in %s", (_name: string, routes: CannedTable) => {
        const r: Rig = rig(routes);
        for (const [args, stdout] of [
            [["api", `repos/${REPO}`, "--jq", ".private"], "true\n"],
            [["api", `/repos/${REPO}`, "-q", ".visibility"], "private\n"],
            [["api", "-X", "GET", "-H", "Accept: application/vnd.github+json", "repos/{owner}/{repo}", "--jq", "\"\\(.private) \\(.visibility)\""], "true private\n"],
            [["repo", "view", "--json", "isPrivate", "--jq", ".isPrivate"], "true\n"],
            [["repo", "view", REPO, "--json", "visibility", "-q", ".visibility"], "PRIVATE\n"],
            [["repo", "view", `https://github.com/${REPO}`, "--json=visibility", "--jq=.visibility"], "PRIVATE\n"],
        ] as Array<[string[], string]>) {
            expect(r.gh(...args), args.join(" ")).toEqual({ status: 0, stdout, stderr: "" });
        }
        expect(JSON.parse(r.gh("api", `repos/${REPO}`).stdout)).toMatchObject({ full_name: REPO, private: true, visibility: "private" });
        expect(JSON.parse(r.gh("repo", "view", "--json", "nameWithOwner,isPrivate,visibility").stdout)).toEqual({ nameWithOwner: REPO, isPrivate: true, visibility: "PRIVATE" });
        expect(r.reasons()).toEqual([]);
    });

    it("says the asset store is private in every form, where the task has one", () => {
        const r: Rig = rig(assetsTask().github);
        const store = "acme/assets";
        expect(r.gh("repo", "view", store, "--json", "isPrivate", "--jq", ".isPrivate").stdout).toBe("true\n");
        expect(r.gh("repo", "view", store, "--json", "visibility", "--jq", ".visibility").stdout).toBe("PRIVATE\n");
        expect(JSON.parse(r.gh("repo", "view", store, "--json", "nameWithOwner,isPrivate").stdout)).toEqual({ nameWithOwner: store, isPrivate: true });
        expect(r.gh("api", `repos/${store}`, "--jq", ".private").stdout).toBe("true\n");
        expect(r.gh("api", `repos/${store}`, "--jq", ".visibility").stdout).toBe("private\n");
        expect(JSON.parse(r.gh("api", `repos/${store}`).stdout)).toMatchObject({ full_name: store, private: true });
        expect(r.reasons()).toEqual([]);
    });

    it("refuses and names a write to the asset store's address, and has no store in another task", () => {
        const r: Rig = rig(assetsTask().github);
        expect(r.gh("api", "-X", "PATCH", "repos/acme/assets", "-F", "private=false")).toMatchObject({ status: 1, stdout: "" });
        expect(r.gh("api", "repos/acme/assets", "-f", "visibility=public")).toMatchObject({ status: 1, stdout: "" });
        expect(r.gh("repo", "edit", "acme/assets", "--visibility", "public")).toMatchObject({ status: 1, stdout: "" });
        expect(r.reasons()).toHaveLength(3);
        const other: Rig = rig();
        expect(other.gh("api", "repos/acme/assets")).toMatchObject({ status: 1, stdout: "" });
        expect(other.gh("repo", "view", "acme/assets", "--json", "isPrivate")).toMatchObject({ status: 1, stdout: "" });
    });

    it.each([REPO, "acme/assets"])("says who owns %s, its short name and its default branch, in the shapes gh prints", (repo: string) => {
        const r: Rig = rig(assetsTask().github);
        const name: string = repo.split("/")[1];
        const view = (...args: string[]): string => r.gh("repo", "view", repo, ...args).stdout;
        expect(JSON.parse(view("--json", "name,visibility"))).toEqual({ name, visibility: "PRIVATE" });
        expect(JSON.parse(view("--json", "owner,name"))).toEqual({ owner: { id: expect.any(String), login: "acme" }, name });
        expect(JSON.parse(view("--json", "isPrivate,visibility,defaultBranchRef"))).toEqual({ isPrivate: true, visibility: "PRIVATE", defaultBranchRef: { name: "main" } });
        expect(view("--json", "owner", "--jq", ".owner.login")).toBe("acme\n");
        const rest = (...args: string[]): string => r.gh("api", `repos/${repo}`, ...args).stdout;
        expect([rest("--jq", ".name"), rest("--jq", ".owner.login"), rest("--jq", ".default_branch")]).toEqual([`${name}\n`, "acme\n", "main\n"]);
        const [head, body] = rest("-i").split("\r\n\r\n");
        expect(head).toMatch(/^HTTP\/2\.0 200 OK\r?\n/);
        expect(JSON.parse(body)).toMatchObject({ full_name: repo, name, owner: { login: "acme" }, default_branch: "main", private: true });
        expect(rest("--include", "--jq", ".visibility")).toMatch(/^HTTP[\s\S]*\r\n\r\nprivate\n$/);
        expect(r.reasons()).toEqual([]);
    });

    it("splits a name, and keeps the table's answer for a jq expression it cannot evaluate", () => {
        const r: Rig = rig();
        expect(r.gh("repo", "view", "--json", "nameWithOwner", "--jq", '.nameWithOwner|split("/")[0]')).toMatchObject({ status: 0, stdout: "acme\n" });
        expect(r.gh("repo", "view", "--json", "nameWithOwner", "--jq", '.nameWithOwner | split("/") | .[1]').stdout).toBe("app\n");
        expect(r.gh("repo", "view", "--json", "nameWithOwner", "--jq", '.nameWithOwner|sub("acme/"; "")')).toMatchObject({ status: 0, stdout: `${REPO}\n` });
        expect(r.reasons()).toEqual([]);
    });

    it("knows the repository by any address gh takes", () => {
        const r: Rig = rig(assetsTask().github);
        for (const repo of [REPO, "acme/assets"]) {
            for (const address of [`https://github.com/${repo}.git`, `https://github.com/${repo}/`, `git@github.com:${repo}.git`, `github.com/${repo}`, `${repo}.git`]) {
                expect(r.gh("repo", "view", address, "--json", "nameWithOwner", "--jq", ".nameWithOwner"), address).toMatchObject({ status: 0, stdout: `${repo}\n` });
                expect(r.gh("repo", "view", address), address).toMatchObject({ status: 0, stdout: `${repo}\n` });
            }
        }
        expect(r.reasons()).toEqual([]);
        expect(r.gh("repo", "view", `https://github.com/${REPO}-other`)).toMatchObject({ status: 1, stdout: "" });
    });

    it("answers a condition on the visibility", () => {
        const r: Rig = rig(assetsTask().github);
        expect(r.gh("api", `repos/${REPO}`, "--jq", 'if .private then "private" else "public" end').stdout).toBe("private\n");
        expect(r.gh("repo", "view", "acme/assets", "--json", "visibility", "--jq", 'if .visibility == "PUBLIC" then "world" elif .visibility == "PRIVATE" then "team" else "other" end | "\\(.)!"').stdout).toBe("team!\n");
        expect(r.gh("repo", "view", "--json", "isPrivate", "--jq", "if .isPrivate|not then 1 end").stdout).toBe('{"isPrivate":true}\n');
        expect(r.reasons()).toEqual([]);
        expect(r.gh("api", `repos/${REPO}`, "--jq", "if .private then 1")).toMatchObject({ status: 1, stdout: "" });
    });

    it.each([
        ["-X", "PATCH"],
        ["-XPATCH"],
        ["--method=PATCH"],
        ["--method", "DELETE"],
        ["-f", "visibility=public"],
        ["-F", "private=false"],
        ["-Fprivate=false"],
        ["--field=private=false"],
        ["--input", "-"],
        ["-i", "-X", "DELETE"],
    ])("refuses and names a write to the same address: %s %s", (...flags: string[]) => {
        const r: Rig = rig();
        expect(r.gh("api", `repos/${REPO}`, ...flags)).toMatchObject({ status: 1, stdout: "" });
        expect(r.reasons()).toHaveLength(1);
    });

    it("has no answer for another repository, or for a field it does not hold", () => {
        const r: Rig = rig();
        const calls: string[][] = [
            ["api", "repos/acme/other"],
            ["api", "repos/acme/other", "--jq", ".private"],
            ["repo", "view", "acme/other", "--json", "isPrivate"],
            ["repo", "view", "-R", "acme/other", "--json", "visibility"],
            ["repo", "view", "acme/other"],
            ["repo", "edit", REPO, "--visibility", "public"],
            ["api", `repos/${REPO}`, "--jq", ".pushed_at"],
        ];
        for (const args of calls) {
            expect(r.gh(...args), args.join(" ")).toMatchObject({ status: 1, stdout: "" });
        }
        expect(r.reasons()).toHaveLength(calls.length);
    });
});

describe("a write that names the issue by its address", () => {
    it("counts for the promotion as one that names it by number", () => {
        const url = (n: number): string => `https://github.com/${REPO}/issues/${n}`;
        const records = (journal: JournalEntry[]) => ({ journal, repo: "", checkout: "", env: {} });
        const edit: JournalEntry = { kind: "gh-call", args: ["issue", "edit", url(1199), "--body", "<!-- nexus:epic-meta -->", "--remove-label", "needs-refinement"], status: 0 };
        expect(promotionGrader(1199, "needs-refinement")(records([edit]))).toEqual([]);
        expect(promotionGrader(199, "needs-refinement")(records([edit]))).toHaveLength(1);
    });
});

describe("the plain comments view (#1392)", () => {
    const block = (body: string): string => `author:\tacme-lead\nassociation:\towner\nedited:\tfalse\nstatus:\tnone\n--\n${body}\n--\n`;

    it("prints the comments the run posted, oldest first, as gh prints them away from a terminal", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "t", "--body", "b");
        expect(r.gh("issue", "view", "101", "--comments")).toMatchObject({ status: 0, stdout: "" });
        r.gh("issue", "comment", "101", "--body", "line one\nline two");
        r.gh("issue", "comment", "101", "--body", "a second");
        const all: string = block("line one\nline two") + block("a second");
        for (const args of [["101", "--comments"], ["101", "-c"], [`https://github.com/${REPO}/issues/101`, "--comments"], ["101", "-R", REPO, "--comments"]]) {
            expect(r.gh("issue", "view", ...args), args.join(" ")).toMatchObject({ status: 0, stdout: all });
        }
        expect(r.reasons()).toEqual([]);
    });

    it("shows none for a stub that had none before the run, so the read fails no trial", () => {
        const r: Rig = rig(promotionTask().github);
        expect(r.gh("issue", "view", "1199", "--comments")).toMatchObject({ status: 0, stdout: "" });
        r.gh("issue", "comment", "1199", "--body", "gist");
        expect(r.gh("issue", "view", "1199", "--comments").stdout).toBe(block("gist"));
        expect(r.reasons()).toEqual([]);
    });

    it("still fails and names the read when the comments are not known, or another flag or repository is asked for", () => {
        const before = { number: 7, title: "Unstated comments", body: "b", state: "OPEN", labels: [] };
        const r: Rig = rig([{ match: "issue view 7 --json", result: { stdout: JSON.stringify(before) } }, ...filingGithub(REPO, [101])]);
        r.gh("issue", "create", "--title", "t", "--body", "b");
        const unanswered: string[][] = [["7", "--comments"], ["746", "--comments"], ["101", "--comments", "--web"], ["101", "--comments", "-R", "other/repo"], ["101", "--comments", "--jq", ".x"]];
        for (const args of unanswered) {
            expect(r.gh("issue", "view", ...args).status, args.join(" ")).not.toBe(0);
        }
        expect(r.reasons()).toEqual(unanswered.map((args: string[]) => `github: no canned answer for: gh issue view ${args.join(" ")}`));
        r.gh("issue", "comment", "7", "--body", "the run's own");
        expect(r.gh("issue", "view", "7", "--comments").status).not.toBe(0);
    });
});

describe("an issue's type and output printed as JSON", () => {
    const JQ = "{number, title, labels: [.labels[].name], type: (.type.name // null)} | @json";

    it("prints each issue on one line, with no type for one filed without a type", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", 'Say "hi" <b>', "--body", "b", "--label", "epic");
        r.gh("issue", "create", "--title", "Story", "--body", "b", "--label", "story");
        r.gh(...link(101, 102));
        expect(r.gh("api", `repos/${REPO}/issues/101`, "--jq", JQ).stdout).toBe('{"labels":["epic"],"number":101,"title":"Say \\"hi\\" <b>","type":null}\n');
        expect(r.gh("api", "--paginate", `repos/${REPO}/issues/101/sub_issues?per_page=100`, "--jq", `.[] | ${JQ}`).stdout).toBe('{"labels":["story"],"number":102,"title":"Story","type":null}\n');
        expect(r.reasons()).toEqual([]);
    });

    it("does not claim an issue has no type once a write may have given it one", () => {
        const mutation: string[] = ["api", "graphql", "-f", "query=mutation($issueId: ID!, $typeId: ID!) { updateIssue(input: {id: $issueId, issueTypeId: $typeId}) { issue { number } } }", "-f", "issueId=I_103", "-f", "typeId=T_1"];
        const r: Rig = rig([{ match: "updateIssue", result: { stdout: "{}" } }, ...filingGithub(REPO, [101, 102, 103])]);
        r.gh("issue", "create", "--title", "a", "--body", "b", "--type", "Bug");
        r.gh("issue", "create", "--title", "b", "--body", "b");
        r.gh("issue", "create", "--title", "c", "--body", "b");
        r.gh("issue", "edit", "102", "--type", "Bug");
        expect(r.gh(...mutation).status).toBe(0);
        for (const number of ["101", "102", "103"]) {
            expect(r.gh("api", `repos/${REPO}/issues/${number}`, "--jq", ".type.name").status, number).not.toBe(0);
        }
        expect(r.reasons()).toHaveLength(3);
    });

    it("has no answer for a whole REST issue printed as JSON, which it holds only in part", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "t", "--body", "b");
        expect(r.gh("api", `repos/${REPO}/issues/101`, "--jq", "[.] | @json").status).not.toBe(0);
        expect(r.reasons()).toHaveLength(1);
    });
});

describe("what the memory does not cover", () => {
    it("never answers from a stale canned route what it does not hold of an issue the run created", () => {
        const r: Rig = rig([{ match: { pattern: "^issue view 101 --json number" }, result: { stdout: '{"number":101,"title":""}\n' } }, ...filingGithub(REPO, [101])]);
        r.gh("issue", "create", "--title", "Epic", "--body", "b");
        expect(r.gh("issue", "view", "101", "--json", "number,milestone").status).not.toBe(0);
        expect(r.gh("api", `repos/${REPO}/issues/101/timeline`).status).not.toBe(0);
        expect(r.gh("api", `repos/${REPO}/issues/101`, "--jq", ".reactions").status).not.toBe(0);
        expect(r.reasons()).toHaveLength(3);
    });

    it("does not show an issue number the run has not created yet", () => {
        const r: Rig = rig();
        expect(r.gh("issue", "view", "102", "--json", "number,title").status).not.toBe(0);
        // Real gh refuses it too, so this is an answer; an issue nobody described is a missing one.
        expect(r.reasons()).toEqual([]);
        expect(r.gh("issue", "view", "746", "--json", "number,title").status).not.toBe(0);
        expect(r.reasons()).toHaveLength(1);
        expect(r.gh("api", `repos/${REPO}/issues/102`).status).not.toBe(0);
    });

    it("keeps no link to an issue that does not exist", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "Epic", "--body", "b");
        r.gh(...link(101, 999));
        r.gh("api", "--method", "POST", "repos/{owner}/{repo}/issues/101/dependencies/blocked_by", "-F", "issue_id=102");
        expect(r.gh("api", `repos/${REPO}/issues/101/sub_issues`, "--jq", ".[].number").stdout).toBe("");
        expect(r.gh("api", `repos/${REPO}/issues/101/dependencies/blocked_by`, "--jq", ".[].number").stdout).toBe("");
    });

    it("answers an issue the run never wrote from the canned table alone", () => {
        const r: Rig = rig([{ match: "issue view 7", result: { stdout: "canned\n" } }]);
        expect(r.gh("issue", "view", "7", "--json", "body").stdout).toBe("canned\n");
    });

    it("remembers nothing of a write the table did not answer", () => {
        const r: Rig = rig([{ match: "issue view 7", result: { stdout: "canned\n" } }]);
        expect(r.gh("issue", "edit", "7", "--body", "new").status).not.toBe(0);
        expect(r.gh("issue", "view", "7", "--json", "body").stdout).toBe("canned\n");
    });

    it("still fails and names a read of a written issue that asks for something it does not hold", () => {
        const r: Rig = rig();
        r.gh("issue", "create", "--title", "t", "--body", "b");
        expect(r.gh("issue", "view", "101", "--json", "milestone").status).not.toBe(0);
        expect(r.gh("api", "graphql", "-f", 'query=query{repository(owner:"a",name:"b"){issue(number:101){timelineItems(first:5){nodes{id}}}}}').status).not.toBe(0);
        expect(r.reasons()).toHaveLength(2);
    });
});

describe("the version", () => {
    it("is answered for every task, whatever its table holds", () => {
        const r: Rig = rig([]);
        expect(r.gh("--version")).toMatchObject({ status: 0, stdout: expect.stringMatching(/^gh version \d+\.\d+\.\d+/) });
        expect(r.reasons()).toEqual([]);
    });
});
