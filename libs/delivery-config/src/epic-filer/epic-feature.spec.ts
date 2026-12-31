import { describe, expect, it } from "vitest";
import { type RunResult } from "../gh";
import { OK, checkoutWith, draft, fakeEnvironment, recordingIo, writeDraft } from "./fixtures";
import { runCreateEpic } from "./run";

function file(fields: Record<string, string>, argv: string[] = []) {
    const root: string = checkoutWith({ classification: "labels", project: "none", features: "labels" });
    const path: string = writeDraft(root, draft({ complexity: "S", ...fields }));
    const fake = fakeEnvironment({
        answer: (args: string[]): RunResult | undefined =>
            args[0] === "issue" && args[1] === "view" && args.includes("labels") ? OK("needs-refinement\n") : undefined,
    });
    const io = recordingIo(root);
    const code: number = runCreateEpic([path, ...argv], io, fake.env);
    const writes: string[][] = fake.calls.filter((c) => (c[0] === "issue" && (c[1] === "create" || c[1] === "edit")) || c[0] === "label");
    return { code, io, writes };
}

describe("create-epic — a draft that names no feature", () => {
    it.each([[[]], [["--promote", "9"]]])("is refused saying the feature is missing, writing nothing, with %j (1430:G18)", (argv: string[]) => {
        const run = file({}, argv);
        expect(run.code).toBe(1);
        expect(run.io.all()).toContain("feature is missing");
        expect(run.writes).toEqual([]);
    });

    it("is refused when its feature is in another repository (1430:G35)", () => {
        const run = file({ feature_issue: '"other/place#5"' });
        expect(run.code).toBe(1);
        expect(run.io.all()).toContain("another repository");
        expect(run.writes).toEqual([]);
    });
});
