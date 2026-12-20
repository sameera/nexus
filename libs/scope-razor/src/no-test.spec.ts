/** The no-test statement reader (epic #1272, story #1274). Test names carry the record's guarantees as `1272:G<n>`. */

import { describe, expect, it } from "vitest";
import { noTestFindings, noTestGuarantees, readNoTest } from "./no-test";

function record(guarantees: string[]): string {
    return [
        "# Decision Record: X",
        "",
        "## Guarantees",
        "",
        "### Group",
        "",
        ...guarantees.map((g: string, i: number) => `- G${i + 1}. ${g}`),
        "",
        "## Design rationale and mechanism",
        "",
        "### Decisions and reasons",
        "",
        "#### D1 — A decision",
        "",
        "- **Decision:** a thing.",
        "",
    ].join("\n");
}

describe("a filed record shows the no-test statement inside each guarantee it marks (1272:G8)", () => {
    it.each(["UI", "I/O", "timing"])("reads a statement naming %s before the serves statement (1272:G8)", (value: string) => {
        expect(readNoTest(`The panel stays open. No named test: ${value}. Serves: 1274:AC1. (D3)`)).toEqual({ kind: "marked", behaviour: value });
    });

    it("reads a statement before the closing citation when there is no serves statement (1272:G8)", () => {
        expect(readNoTest("The panel stays open. No named test: UI. (D3)").kind).toBe("marked");
        expect(readNoTest("The panel stays open. No named test: UI.").kind).toBe("marked");
    });

    it("reads a guarantee with no statement as absent (1272:G8)", () => {
        expect(readNoTest("A refused payment is never retried. Serves: none. (D2)")).toEqual({ kind: "absent" });
    });

    it("refuses a value other than UI, I/O or timing, a repeat, and a statement placed elsewhere (1272:G8)", () => {
        const bad: string[] = [
            "x. No named test: network. Serves: none. (D1)",
            "x. No named test: UI. No named test: timing. Serves: none. (D1)",
            "x. Serves: none. No named test: UI. (D1)",
            "No named test: UI. x. Serves: none. (D1)",
            "x. No named test: UI Serves: none. (D1)",
        ];
        for (const text of bad) expect(readNoTest(text).kind, text).toBe("malformed");
    });

    it("reports each malformed guarantee by ID and line, and none for a draft with no statement (1272:G8)", () => {
        const draft: string = record(["A. No named test: UI. Serves: none. (D1)", "B. No named test: speed. Serves: none. (D1)", "C. Serves: none. (D1)"]);
        const findings = noTestFindings(draft);
        expect(findings.map((f) => f.id)).toEqual(["G2"]);
        expect(noTestFindings(record(["A. Serves: none. (D1)"]))).toEqual([]);
    });

    it("lists the marked guarantees in record order (1272:G8, 1272:G9)", () => {
        const draft: string = record(["A. No named test: I/O. Serves: none. (D1)", "B. Serves: none. (D1)", "C. No named test: timing. (D1)"]);
        expect(noTestGuarantees(draft)).toEqual(["G1", "G3"]);
    });

    it("a guarantee is marked exactly when it carries one well-formed statement, for any prose before it (1272:G8)", () => {
        // Property test over generated inputs, with the runner's own assertions: the repository has no property-testing library.
        let seed: number = 1272;
        const next = (n: number): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        const letters: string = "abcdefghij ,";
        const values: string[] = ["UI", "I/O", "timing"];
        const serves: string[] = [" Serves: none.", " Serves: 7:AC1, 7:AC2.", ""];
        const cites: string[] = [" (D1)", " (D1, D2)", ""];
        for (let n = 0; n < 200; n++) {
            const text: string = "w" + Array.from({ length: 1 + next(30) }, () => letters[next(letters.length)]).join("");
            const value: string = values[next(3)];
            const tail: string = serves[next(3)] + cites[next(3)];
            expect(readNoTest(`${text}. No named test: ${value}.${tail}`)).toEqual({ kind: "marked", behaviour: value });
            expect(readNoTest(`${text}.${tail}`)).toEqual({ kind: "absent" });
        }
    });
});
