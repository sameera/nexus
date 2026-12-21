import { describe, expect, it } from "vitest";
import { completionReportReasons, resultReasons } from "./completion-report";

const REPORT = [
    "Filed epic #101 with two stories.",
    "",
    "### Blocked on me",
    "",
    "Nothing. Next: /nxs.decision-record #101.",
    "",
    "### Changed",
    "",
    "- Epic #101, stories #102 and #103.",
    "",
    "### Found",
    "",
    "- Two stories.",
].join("\n");

function result(text: string, subtype = "success", isError = false): unknown {
    return { type: "result", subtype, is_error: isError, result: text };
}

describe("the run's result message", () => {
    it("accepts a run that ends with a successful result", () => {
        expect(resultReasons([{ type: "assistant" }, result("done")])).toEqual([]);
    });

    it("fails a run that ends without a result message", () => {
        expect(resultReasons([{ type: "assistant" }])).toEqual(["the stage ended without a result message"]);
    });

    it("fails a run whose result is not a success, naming its kind", () => {
        const reasons: string[] = resultReasons([result("", "error_max_turns", true)]);
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toContain("error_max_turns");
    });

    it("fails a run whose result is marked as an error even when its kind reads success", () => {
        expect(resultReasons([result("boom", "success", true)])).toHaveLength(1);
    });
});

describe("the completion report in the stage's final message", () => {
    it("accepts a final message carrying Blocked on me, Changed and Found in order", () => {
        expect(completionReportReasons([result(REPORT)])).toEqual([]);
    });

    it("accepts the headings written in bold instead of as markdown headings", () => {
        const bold = "**Blocked on me:** nothing.\n\n**Changed**\n- x\n\n**Found**\n- y";
        expect(completionReportReasons([result(bold)])).toEqual([]);
    });

    it("fails a final message with no completion report, naming every missing heading", () => {
        const reasons: string[] = completionReportReasons([result("Here is the draft. Approve?")]);
        expect(reasons).toHaveLength(1);
        for (const heading of ["Blocked on me", "Changed", "Found"]) {
            expect(reasons[0]).toContain(heading);
        }
    });

    it("fails a final message whose headings are out of order", () => {
        const swapped = "### Changed\n- x\n\n### Blocked on me\nNothing.\n\n### Found\n- y";
        expect(completionReportReasons([result(swapped)])).toHaveLength(1);
    });

    it("does not count a heading word inside a sentence", () => {
        const prose = "Nothing is blocked on me. What changed: nothing. Found nothing.";
        expect(completionReportReasons([result(prose)])).toHaveLength(1);
    });

    it("fails when the run has no result message to read the report from", () => {
        expect(completionReportReasons([{ type: "assistant" }])).toHaveLength(1);
    });
});
