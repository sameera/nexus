/**
 * Assets ride GitHub's native issue artifacts. The intake check stops before drafting on a path that
 * cannot become an artifact; after filing, `attach` creates one artifact per referenced asset on the
 * issue, swaps each local path in the live body for the artifact's address, and leaves no local path
 * behind.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { runAssets } from "./assets-cli";
import { type GhRunner, type RunResult } from "./gh";
import { bodyReferences, type DeclaredAsset, parseArtifactUrl, rewriteAssetPath } from "./issue-artifacts";
import { type ToolkitIo } from "./io";

function recordingIo(cwd: string): ToolkitIo & { out: string[]; err: string[] } {
    const out: string[] = [];
    const err: string[] = [];
    return { cwd, stdout: (line) => out.push(line), stderr: (line) => err.push(line), out, err };
}

function workspace(files: Record<string, string>): string {
    const root: string = fs.mkdtempSync(path.join(os.tmpdir(), "issue-artifacts-"));
    for (const [rel, body] of Object.entries(files)) {
        const file: string = path.join(root, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, body);
    }
    return root;
}

interface Artifact {
    number: number;
    name: string;
    url: string;
    body: string;
}

/** Split `<file>#<name>` the way gh does: an existing path wins, then the longest prefix that exists. */
function splitFileArg(arg: string): { file: string; name: string } {
    if (fs.existsSync(arg)) return { file: arg, name: "" };
    for (let at: number = arg.lastIndexOf("#"); at > 0; at = arg.lastIndexOf("#", at - 1)) {
        if (fs.existsSync(arg.slice(0, at))) return { file: arg.slice(0, at), name: arg.slice(at + 1) };
    }
    return { file: arg, name: "" };
}

/** A GitHub stand-in holding one issue's body and artifacts, recording every request. */
function fakeGitHub(body: string, options: { available?: boolean; failCreate?: boolean; opaqueBodies?: boolean; existing?: Artifact[] } = {}) {
    const calls: string[][] = [];
    const artifacts: Artifact[] = [...(options.existing ?? [])];
    const state = { body };
    const ok = (stdout: string): RunResult => ({ status: 0, stdout, stderr: "" });
    const run: GhRunner = (args: string[]): RunResult => {
        calls.push(args);
        if (args[0] !== "issue") return { status: 1, stdout: "", stderr: "unexpected" };
        if (args[1] === "artifact") {
            if (options.available === false) return { status: 1, stdout: "", stderr: 'unknown command "artifact" for "gh issue"' };
            if (args[2] === "list") return ok(JSON.stringify(options.opaqueBodies ? artifacts.map((a) => ({ ...a, body: "" })) : artifacts));
            if (args[2] === "create") {
                if (options.failCreate) return { status: 1, stdout: "", stderr: "HTTP 403: Resource not accessible" };
                const nameAt: number = args.indexOf("--name");
                const flagName: string = nameAt === -1 ? "" : args[nameAt + 1];
                const bodyAt: number = args.indexOf("--body");
                let name: string = flagName;
                let content: string;
                if (bodyAt !== -1) {
                    content = args[bodyAt + 1];
                } else {
                    const source = splitFileArg(args[4]);
                    if (source.name !== "" && flagName !== "") {
                        return { status: 1, stdout: "", stderr: "specify the name with `#<name>` or `--name`, not both" };
                    }
                    name = flagName || source.name || path.basename(source.file);
                    content = fs.readFileSync(source.file, "utf8");
                    if (path.extname(source.file) === ".url") content = /^URL=(.*)$/m.exec(content)?.[1]?.trim() ?? "";
                }
                const number: number = artifacts.length + 1;
                artifacts.push({ number, name, body: content, url: `https://github.com/acme/app/issues/${args[3]}/artifacts/${number}` });
                return ok("");
            }
            return ok("");
        }
        if (args[1] === "view") return ok(JSON.stringify({ body: state.body }));
        if (args[1] === "edit") {
            state.body = fs.readFileSync(args[args.indexOf("--body-file") + 1], "utf8");
            return ok("");
        }
        return { status: 1, stdout: "", stderr: "unexpected" };
    };
    const creates = (): string[][] => calls.filter((a) => a[1] === "artifact" && a[2] === "create");
    return { run, calls, state, artifacts, creates };
}

describe("the intake check, before the draft is written", () => {
    it("types each asset by the artifact it will become and creates nothing", () => {
        const root: string = workspace({ "a/flow.png": "x", "a/mock.html": "y", "a/notes.md": "z" });
        const gh = fakeGitHub("");
        const io = recordingIo(root);
        expect(runAssets(["check", "--asset", "a/flow.png", "--asset", "a/mock.html", "--asset", "a/notes.md"], io, gh.run)).toBe(0);
        const answer = JSON.parse(io.out[0]);
        expect(answer.state).toBe("available");
        expect(answer.assets.map((a: { kind: string }) => a.kind)).toEqual(["image", "html", "document"]);
        expect(gh.creates()).toEqual([]);
    });

    it("stops on a missing path, naming it", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const io = recordingIo(root);
        expect(runAssets(["check", "--asset", "a/flow.png", "--asset", "a/gone.png"], io, fakeGitHub("").run)).toBe(1);
        expect(io.err.join("\n")).toContain("a/gone.png");
    });

    it("stops on two assets sharing a file name", () => {
        const root: string = workspace({ "a/flow.png": "x", "b/flow.png": "y" });
        const io = recordingIo(root);
        expect(runAssets(["check", "--asset", "a/flow.png", "--asset", "b/flow.png"], io, fakeGitHub("").run)).toBe(1);
        expect(io.err.join("\n")).toContain("duplicate-filename");
    });

    it("stops on a file an issue artifact cannot carry", () => {
        const root: string = workspace({ "a/model.zip": "x" });
        const io = recordingIo(root);
        expect(runAssets(["check", "--asset", "a/model.zip"], io, fakeGitHub("").run)).toBe(1);
        expect(io.err.join("\n")).toContain("a/model.zip");
    });

    it("stops when the GitHub client has no issue artifacts", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const io = recordingIo(root);
        expect(runAssets(["check", "--asset", "a/flow.png"], io, fakeGitHub("", { available: false }).run)).toBe(1);
        expect(io.err.join("\n")).toContain("artifacts-unavailable");
    });
});

describe("attaching after the issue is filed", () => {
    const BODY = "See ![the flow](a/flow.png) and [the mockup](a/mock.html).\n";

    it("still swaps the path when GitHub lists a page's body in another form than the file", () => {
        const root: string = workspace({ "a/mock.html": "<p>y</p>\n" });
        const gh = fakeGitHub("See [the mockup](a/mock.html).\n", { opaqueBodies: true });
        const code: number = runAssets(["attach", "--issue", "42", "--asset", "a/mock.html"], recordingIo(root), gh.run);
        expect(code).toBe(0);
        expect(gh.creates()).toHaveLength(1);
        expect(gh.state.body).toContain("[the mockup](https://github.com/acme/app/issues/42/artifacts/1)");
    });

    it("creates one artifact per referenced asset and swaps every local path for its address", () => {
        const root: string = workspace({ "a/flow.png": "x", "a/mock.html": "y", "a/unused.md": "z" });
        const gh = fakeGitHub(BODY);
        const io = recordingIo(root);
        const code: number = runAssets(
            ["attach", "--issue", "42", "--asset", "a/flow.png", "--asset", "a/mock.html", "--asset", "a/unused.md"],
            io,
            gh.run,
        );
        expect(code).toBe(0);
        expect(gh.creates()).toHaveLength(2);
        expect(gh.state.body).not.toContain("a/flow.png");
        expect(gh.state.body).not.toContain("a/mock.html");
        expect(gh.state.body).toContain("https://github.com/acme/app/issues/42/artifacts/1");
        expect(gh.state.body).toContain("[the mockup](https://github.com/acme/app/issues/42/artifacts/2)");
        const summary = JSON.parse(io.out[0]);
        expect(summary.unreferenced).toEqual(["a/unused.md"]);
        expect(summary.attached.map((a: { declared: string }) => a.declared)).toEqual(["a/flow.png", "a/mock.html"]);
    });

    it("attaches an image to a document, since an artifact is a document, a page or a link", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const gh = fakeGitHub("![the flow](a/flow.png)");
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png"], recordingIo(root), gh.run)).toBe(0);
        const create: string[] = gh.creates()[0];
        expect(create).toContain("--attach");
        expect(create.some((arg) => arg.startsWith(path.join(root, "a/flow.png")))).toBe(true);
    });

    it("names the repository when one is given", () => {
        const root: string = workspace({ "a/mock.html": "y" });
        const gh = fakeGitHub("[m](a/mock.html)");
        expect(runAssets(["attach", "--issue", "42", "--repo", "acme/app", "--asset", "a/mock.html"], recordingIo(root), gh.run)).toBe(0);
        for (const call of gh.calls) expect(call.slice(-2)).toEqual(["--repo", "acme/app"]);
    });

    it("reuses an artifact a previous run already created, so a re-run makes no duplicate", () => {
        const root: string = workspace({ "a/mock.html": "y" });
        const gh = fakeGitHub("[m](a/mock.html)", {
            existing: [{ number: 7, name: "mock.html", body: "y", url: "https://github.com/acme/app/issues/42/artifacts/7" }],
        });
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/mock.html"], recordingIo(root), gh.run)).toBe(0);
        expect(gh.creates()).toEqual([]);
        expect(gh.state.body).toBe("[m](https://github.com/acme/app/issues/42/artifacts/7)");
    });

    it("reuses an image a previous run attached, recognised by its content", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const first = fakeGitHub("![f](a/flow.png)");
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png"], recordingIo(root), first.run)).toBe(0);
        const again = fakeGitHub("![f](a/flow.png)", { existing: first.artifacts });
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png"], recordingIo(root), again.run)).toBe(0);
        expect(again.creates()).toEqual([]);
    });

    it("creates a new artifact when a same-named one holds other content, so a revised file never shows the old one", () => {
        const root: string = workspace({ "a/flow.png": "revised", "a/mock.html": "revised" });
        const first = fakeGitHub("![f](a/flow.png) [m](a/mock.html)");
        const original: string = workspace({ "a/flow.png": "original", "a/mock.html": "original" });
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png", "--asset", "a/mock.html"], recordingIo(original), first.run)).toBe(0);
        const revised = fakeGitHub("![f](a/flow.png) [m](a/mock.html)", { existing: first.artifacts });
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png", "--asset", "a/mock.html"], recordingIo(root), revised.run)).toBe(0);
        expect(revised.creates()).toHaveLength(2);
        expect(revised.state.body).toContain("/artifacts/3");
        expect(revised.state.body).toContain("/artifacts/4");
    });

    it("leaves the body alone and reports GitHub's error when an artifact cannot be created", () => {
        const root: string = workspace({ "a/mock.html": "y" });
        const gh = fakeGitHub("[m](a/mock.html)", { failCreate: true });
        const io = recordingIo(root);
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/mock.html"], io, gh.run)).toBe(1);
        expect(gh.state.body).toBe("[m](a/mock.html)");
        expect(io.err.join("\n")).toContain("HTTP 403");
    });

    it("does not touch a path that is only part of a longer one", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const gh = fakeGitHub("![f](a/flow.png) and docs/a/flow.png.bak");
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png"], recordingIo(root), gh.run)).toBe(0);
        expect(gh.state.body).toContain("docs/a/flow.png.bak");
    });

    it("edits nothing when the body references no declared asset", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        const gh = fakeGitHub("no pictures here");
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/flow.png"], recordingIo(root), gh.run)).toBe(0);
        expect(gh.calls.some((a) => a[1] === "edit")).toBe(false);
    });

    it("refuses without an issue", () => {
        const root: string = workspace({ "a/flow.png": "x" });
        expect(runAssets(["attach", "--asset", "a/flow.png"], recordingIo(root), fakeGitHub("").run)).toBe(2);
    });
});

describe("adding one artifact without touching the body", () => {
    it("creates the artifact and prints its address, leaving the issue body as it was", () => {
        const root: string = workspace({ "hld/page.md": "# HLD" });
        const gh = fakeGitHub("the record body");
        const io = recordingIo(root);
        expect(runAssets(["add", "--issue", "9", "--file", "hld/page.md", "--repo", "acme/app"], io, gh.run)).toBe(0);
        expect(JSON.parse(io.out[0])).toMatchObject({ name: "page.md", kind: "document", url: "https://github.com/acme/app/issues/9/artifacts/1" });
        expect(gh.state.body).toBe("the record body");
        expect(gh.calls.some((a) => a[1] === "edit")).toBe(false);
    });

    it("reports GitHub's error when the artifact cannot be created", () => {
        const root: string = workspace({ "hld/page.md": "# HLD" });
        const io = recordingIo(root);
        expect(runAssets(["add", "--issue", "9", "--file", "hld/page.md"], io, fakeGitHub("", { failCreate: true }).run)).toBe(1);
        expect(io.err.join("\n")).toContain("HTTP 403");
    });
});

describe("the arguments gh is given to create an artifact", () => {
    const FILES: Record<string, string> = {
        "Saved search mockup.html": "<p>y</p>",
        "Saved search mockup.htm": "<p>y</p>",
        "Saved search notes.md": "# Notes",
        "Saved search notes.markdown": "# Notes",
        "Saved search notes.txt": "notes",
        "Saved search runbook.url": "[InternetShortcut]\nURL=https://wiki.example/runbook\n",
        "mockup.html": "<p>y</p>",
    };

    for (const [filename, content] of Object.entries(FILES)) {
        it(`add names ${filename} once, by --name, and passes the bare path`, () => {
            const root: string = workspace({ [`a/${filename}`]: content });
            const gh = fakeGitHub("the body");
            const io = recordingIo(root);
            expect(runAssets(["add", "--issue", "42", "--file", `a/${filename}`], io, gh.run)).toBe(0);
            expect(gh.creates()).toEqual([["issue", "artifact", "create", "42", path.join(root, "a", filename), "--name", filename]]);
            expect(JSON.parse(io.out[0]).name).toBe(filename);
        });

        it(`attach names ${filename} once, by --name, and passes the bare path`, () => {
            const root: string = workspace({ [`a/${filename}`]: content });
            const gh = fakeGitHub(`[it](<a/${filename}>)`);
            expect(runAssets(["attach", "--issue", "42", "--asset", `a/${filename}`], recordingIo(root), gh.run)).toBe(0);
            expect(gh.creates()).toEqual([["issue", "artifact", "create", "42", path.join(root, "a", filename), "--name", filename]]);
            expect(gh.state.body).toBe("[it](https://github.com/acme/app/issues/42/artifacts/1)");
        });
    }

    it("passes a path holding a # as it is, since gh takes an existing path before splitting at #", () => {
        const root: string = workspace({ "issue #12/notes.md": "# Notes" });
        const gh = fakeGitHub("the body");
        expect(runAssets(["add", "--issue", "42", "--file", "issue #12/notes.md"], recordingIo(root), gh.run)).toBe(0);
        expect(gh.creates()).toEqual([["issue", "artifact", "create", "42", path.join(root, "issue #12", "notes.md"), "--name", "notes.md"]]);
    });

    for (const filename of ["Saved search flow.png", "Saved search demo.mp4"]) {
        it(`creates a named document carrying ${filename} as its attachment`, () => {
            const root: string = workspace({ [`a/${filename}`]: "x" });
            const gh = fakeGitHub("the body");
            expect(runAssets(["add", "--issue", "42", "--file", `a/${filename}`], recordingIo(root), gh.run)).toBe(0);
            const file: string = path.join(root, "a", filename);
            expect(gh.creates()).toEqual([
                ["issue", "artifact", "create", "42", "--name", filename, "--body", expect.stringContaining(filename), "--attach", `${file}#${filename}`],
            ]);
        });
    }
});

describe("the command line", () => {
    it("prints its usage on --help and refuses an unknown command", () => {
        const io = recordingIo(os.tmpdir());
        expect(runAssets(["--help"], io, fakeGitHub("").run)).toBe(0);
        expect(io.out.join("\n")).toContain("attach");
        expect(runAssets(["publish"], recordingIo(os.tmpdir()), fakeGitHub("").run)).toBe(2);
        expect(runAssets([], recordingIo(os.tmpdir()), fakeGitHub("").run)).toBe(2);
    });

    it("refuses a stray argument or a missing flag with a usage error", () => {
        const root: string = workspace({ "a/x.md": "z" });
        const gh = fakeGitHub("").run;
        expect(runAssets(["check"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["check", "--asset", "a/x.md", "stray"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["attach", "--issue", "4"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["attach", "--issue", "4", "--asset", "a/x.md", "stray"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["add", "--issue", "4"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["add", "--file", "a/x.md"], recordingIo(root), gh)).toBe(2);
        expect(runAssets(["add", "--issue", "4", "--file", "a/x.md", "stray"], recordingIo(root), gh)).toBe(2);
    });

    it("stops attach and add on a file that cannot be an artifact, before any request", () => {
        const root: string = workspace({ "a/m.zip": "z" });
        const gh = fakeGitHub("[z](a/m.zip)");
        expect(runAssets(["attach", "--issue", "4", "--asset", "a/m.zip"], recordingIo(root), gh.run)).toBe(1);
        expect(runAssets(["add", "--issue", "4", "--file", "a/m.zip"], recordingIo(root), gh.run)).toBe(1);
        expect(gh.calls).toEqual([]);
    });
});

describe("links and GitHub failures", () => {
    it("turns a .url shortcut into a link artifact and reuses it when its address is unchanged", () => {
        const root: string = workspace({ "a/runbook.url": "[InternetShortcut]\nURL=https://wiki.example/runbook\n" });
        const gh = fakeGitHub("[runbook](a/runbook.url)", {
            existing: [{ number: 3, name: "runbook.url", body: "https://wiki.example/runbook", url: "https://github.com/acme/app/issues/42/artifacts/3" }],
        });
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/runbook.url"], recordingIo(root), gh.run)).toBe(0);
        expect(gh.creates()).toEqual([]);
        expect(gh.state.body).toBe("[runbook](https://github.com/acme/app/issues/42/artifacts/3)");
    });

    it("names the issue when it cannot be read, and creates nothing", () => {
        const root: string = workspace({ "a/x.md": "z" });
        const run: GhRunner = () => ({ status: 1, stdout: "", stderr: "HTTP 404: Not Found" });
        const io = recordingIo(root);
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/x.md"], io, run)).toBe(1);
        expect(io.err.join("\n")).toMatch(/issue 42.*HTTP 404/);
    });

    it("reports a failed body edit after the artifacts exist, so a re-run can finish it", () => {
        const root: string = workspace({ "a/x.md": "z" });
        const gh = fakeGitHub("[x](a/x.md)");
        const run: GhRunner = (args) => (args[1] === "edit" ? { status: 1, stdout: "", stderr: "HTTP 502" } : gh.run(args));
        const io = recordingIo(root);
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/x.md"], io, run)).toBe(1);
        expect(io.err.join("\n")).toContain("HTTP 502");
        expect(gh.artifacts).toHaveLength(1);
    });

    it("reports a failed artifact listing", () => {
        const root: string = workspace({ "a/x.md": "z" });
        const gh = fakeGitHub("[x](a/x.md)");
        const run: GhRunner = (args) => (args[2] === "list" ? { status: 1, stdout: "", stderr: "HTTP 500" } : gh.run(args));
        expect(runAssets(["attach", "--issue", "42", "--asset", "a/x.md"], recordingIo(root), run)).toBe(1);
    });
});

describe("reading an artifact address", () => {
    it("takes the repository, issue and artifact number from an artifact address", () => {
        expect(parseArtifactUrl("https://github.com/acme/app/issues/42/artifacts/3")).toEqual({ repo: "acme/app", issue: 42, artifact: 3 });
    });

    it("refuses any other address", () => {
        expect(parseArtifactUrl("https://github.com/acme/app/blob/abc/x.md")).toBeNull();
    });
});

describe("rewriting a local path in a body", () => {
    const asset: DeclaredAsset = { declared: "a/flow.png", file: "/x/a/flow.png", filename: "flow.png", kind: "image" };
    const url: string = "https://github.com/o/r/issues/1/artifacts/2";

    it("keeps a link title", () => {
        expect(rewriteAssetPath('![f](a/flow.png "Flow")', asset, url)).toBe(`[f](${url} "Flow")`);
        expect(rewriteAssetPath("[f](a/flow.png 'Flow')", asset, url)).toBe(`[f](${url} 'Flow')`);
        expect(rewriteAssetPath("[f](a/flow.png (Flow))", asset, url)).toBe(`[f](${url} (Flow))`);
    });

    it("rewrites a plain link and a bare path", () => {
        expect(rewriteAssetPath("![f](a/flow.png) and a/flow.png", asset, url)).toBe(`[f](${url}) and [flow.png](${url})`);
    });

    it("leaves a path inside an unmatched link target alone", () => {
        expect(rewriteAssetPath("[f](a/flow.png#top)", asset, url)).toBe("[f](a/flow.png#top)");
    });

    it("leaves a path in a link label alone", () => {
        expect(rewriteAssetPath("[a/flow.png](a/flow.png)", asset, url)).toBe(`[a/flow.png](${url})`);
        expect(rewriteAssetPath("[a/flow.png](other.md)", asset, url)).toBe("[a/flow.png](other.md)");
    });

    it("rewrites a link and a bare path in one body", () => {
        expect(rewriteAssetPath("see [a/flow.png](a/flow.png) then a/flow.png now", asset, url)).toBe(
            `see [a/flow.png](${url}) then [flow.png](${url}) now`,
        );
    });

    it("rewrites an angle-bracket target and keeps its title", () => {
        expect(rewriteAssetPath("![f](<a/flow.png>)", asset, url)).toBe(`[f](${url})`);
        expect(rewriteAssetPath('[f](<a/flow.png> "Flow")', asset, url)).toBe(`[f](${url} "Flow")`);
    });

    it("rewrites a path that ends a sentence but not one with a suffix", () => {
        expect(rewriteAssetPath("See a/flow.png.", asset, url)).toBe(`See [flow.png](${url}).`);
        expect(rewriteAssetPath("See a/flow.png.bak", asset, url)).toBe("See a/flow.png.bak");
    });

    it("counts a sentence-ending path as referenced", () => {
        expect(bodyReferences("See a/flow.png.", asset)).toBe(true);
        expect(bodyReferences("See a/flow.png.bak", asset)).toBe(false);
    });
});
