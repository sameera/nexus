/**
 * The one read of a story issue's body (issue #1233): the repository stories were filed into, on the
 * host its written form states.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type Runner } from "@nexus/workspace/run";
import { readStoryBody, storyRepoAt } from "./story-body.js";

const made: string[] = [];
function checkout(settings: string): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), "story-body-"));
    made.push(dir);
    fs.mkdirSync(path.join(dir, ".nexus", "config"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".nexus", "config", "settings.yml"), settings);
    return dir;
}
afterEach(() => {
    for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const answers = (stdout: string): Runner => () => ({ status: 0, stdout, stderr: "" });

describe("the repository a checkout's stories are filed into", () => {
    it.each([
        ["the story repository ahead of the epic's", "github:\n  epic-repo: acme/plan\n  story-repo: acme/stories\n", "acme/stories"],
        ["the epic repository when no story repository is declared", "github:\n  epic-repo: acme/plan\n", "acme/plan"],
        ["the general issues repository when neither is", "github:\n  issues-repo: acme/issues\n", "acme/issues"],
        ["none when nothing is declared", "github: {}\n", null],
    ])("is %s", (_case: string, settings: string, expected: string | null) => {
        expect(storyRepoAt(checkout(settings))).toBe(expected);
    });
});

describe("a story's body", () => {
    it.each([
        ["ghe.corp/acme/stories", "ghe.corp repos/acme/stories/issues/9"],
        ["git@ghe.corp:acme/stories.git", "ghe.corp repos/acme/stories/issues/9"],
        ["acme/stories", "default repos/acme/stories/issues/9"],
        [null, "default repos/{owner}/{repo}/issues/9"],
    ])("is read from %s on the host it names", (repo: string | null, where: string) => {
        const run: Runner = (_cmd, args) => {
            const at: number = args.indexOf("--hostname");
            const asked = `${at === -1 ? "default" : args[at + 1]} ${args.at(-1)}`;
            return asked === where ? { status: 0, stdout: JSON.stringify({ body: "text" }), stderr: "" } : { status: 1, stdout: "", stderr: `nothing at ${asked}` };
        };
        expect(readStoryBody(run, ".", repo, 9)).toEqual({ ok: true, body: "text" });
    });

    it("is empty for an issue filed with none", () => {
        expect(readStoryBody(answers('{"body":null}'), ".", "acme/stories", 9)).toEqual({ ok: true, body: "" });
    });

    it.each([[""], ["not json"], ["null"], ["[]"]])("is unread, never empty, when gh answers %j", (stdout: string) => {
        expect(readStoryBody(answers(stdout), ".", "acme/stories", 9).ok).toBe(false);
    });

    it("is unread when gh fails, with the reason gh gave", () => {
        const r = readStoryBody(() => ({ status: 1, stdout: "", stderr: "HTTP 404\n" }), ".", "acme/stories", 9);
        expect(r).toEqual({ ok: false, reason: "HTTP 404" });
        expect(readStoryBody(() => ({ status: 1, stdout: "", stderr: "" }), ".", "acme/stories", 9).ok).toBe(false);
    });
});
