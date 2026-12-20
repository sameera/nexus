import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { decideToolUse } from "./permission";
import { makeRng } from "./test-support";

const TRIAL = "/data/trials/t-1";
const REPO = `${TRIAL}/repo`;

async function decide(tool: string, input: Record<string, unknown>) {
    return decideToolUse({ tool, input, trialDir: TRIAL, cwd: REPO });
}

describe("the one permission check", () => {
    it("(1281:G4) allows writes and edits inside the trial folder", async () => {
        expect((await decide("Write", { file_path: `${REPO}/docs/x.md` })).behavior).toBe("allow");
        expect((await decide("Edit", { file_path: "docs/x.md" })).behavior).toBe("allow");
    });

    it("(1281:G4) refuses writes and edits outside the trial folder", async () => {
        for (const [tool, input] of [
            ["Write", { file_path: "/home/maintainer/.claude/settings.json" }],
            ["Edit", { file_path: "../../outside.txt" }],
            ["NotebookEdit", { notebook_path: "/etc/x.ipynb" }],
            ["Write", { file_path: `${TRIAL}-sibling/x` }],
        ] as const) {
            const r = await decide(tool, { ...input });
            expect(r.behavior).toBe("deny");
        }
    });

    it("(1281:G4) property: a write is allowed exactly when its resolved path is inside the trial folder", async () => {
        const rng: () => number = makeRng(11);
        const parts = ["a", "b", "..", ".", "docs", "repo"];
        for (let i = 0; i < 200; i++) {
            const segs: string[] = Array.from({ length: 1 + Math.floor(rng() * 7) }, () => parts[Math.floor(rng() * parts.length)]);
            const rel: string = segs.join("/");
            const resolved: string = path.resolve(REPO, rel);
            const inside: boolean = resolved === TRIAL || resolved.startsWith(TRIAL + "/");
            const r = await decide("Write", { file_path: rel });
            expect(r.behavior).toBe(inside ? "allow" : "deny");
        }
    });

    it("(1281:G4) refuses web tools and allows every other tool", async () => {
        expect((await decide("WebFetch", { url: "https://github.com" })).behavior).toBe("deny");
        expect((await decide("WebSearch", { query: "x" })).behavior).toBe("deny");
        for (const tool of ["Bash", "Read", "Grep", "Glob", "Skill", "TodoWrite"]) {
            expect((await decide(tool, {})).behavior).toBe("allow");
        }
    });

    it("(1281:G4) hands a question-tool call to the gate handler, and ends the run when there is none", async () => {
        const handled = await decideToolUse({
            tool: "AskUserQuestion",
            input: { questions: [] },
            trialDir: TRIAL,
            cwd: REPO,
            onQuestion: async () => ({ behavior: "allow", updatedInput: { answers: {} } }),
        });
        expect(handled.behavior).toBe("allow");
        const unhandled = await decide("AskUserQuestion", { questions: [] });
        expect(unhandled.behavior).toBe("deny");
        expect(unhandled).toMatchObject({ interrupt: true });
    });
});
