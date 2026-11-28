/**
 * Evidence marks (epic #1087, D9). Each guarantee's mark is computed from the recorded test-run
 * result and the test check, never written by the analyze model: `broken` when a named test failed,
 * `tested` when a counting test exists, `judged` otherwise.
 */
import { type TestCheck } from "./test-check.js";

export type EvidenceMark = "tested" | "judged" | "broken";

/** The test-fit reviewer's per-guarantee judgment (D7): which named tests it accepted, and why. */
export interface FitReview {
    id: string;
    accepted: string[];
    reason: string;
}

export interface GuaranteeMark {
    id: string;
    mark: EvidenceMark;
    /** The failing test for a broken mark, the counting test for a tested one, or why it is judged. */
    because: string;
}

export function evidenceMarks(check: TestCheck, reviews: readonly FitReview[]): GuaranteeMark[] {
    return check.guarantees.map((g): GuaranteeMark => {
        const failed = g.tests.find((t) => t.outcome === "failed");
        if (failed !== undefined) return { id: g.id, mark: "broken", because: `named test failed: ${failed.name}` };
        if (check.judgedBecause !== null) return { id: g.id, mark: "judged", because: check.judgedBecause };
        const accepted = new Set(check.reviewerRuns ? (reviews.find((r) => r.id === g.id)?.accepted ?? []) : []);
        const counting = g.tests.find((t) => t.outcome === "passed" && t.excluded === null && accepted.has(t.name));
        if (counting !== undefined) return { id: g.id, mark: "tested", because: `counting test: ${counting.name}` };
        return { id: g.id, mark: "judged", because: g.tests.length === 0 ? "no named test" : "no named test passed and was accepted by the test check" };
    });
}

/** The verdict's evidence-marks section, one line per guarantee. */
export function renderMarks(marks: readonly GuaranteeMark[]): string {
    return ["### Evidence marks", "", ...marks.map((m) => `- ${m.id}: \`${m.mark}\` — ${m.because}`)].join("\n");
}
