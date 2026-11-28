/**
 * The test check's mechanical half (epic #1087, D7, D8). Per guarantee, it sorts this epic's named
 * tests from the test-run result and from git: skipped, not run, failed, passed, and a tag present at
 * the base but missing at the head. The fresh-context test-fit reviewer inside analyze judges the rest.
 */
import { namesGuarantee } from "./evidence-tags.js";
import { type TestRunResult } from "./test-run.js";

export interface NamedTest {
    name: string;
    outcome: "passed" | "failed" | "skipped";
    /** Why the test cannot count as evidence, or null when nothing mechanical rules it out. */
    excluded: string | null;
}

export interface GuaranteeCheck {
    id: string;
    tests: NamedTest[];
    /** Tags present in the base's test files and missing at the head: a low finding each (D8). */
    deleted: string[];
}

export interface TestCheck {
    head: string;
    /** False when the suite failed at the head: the reviewer does not run (G20). */
    reviewerRuns: boolean;
    /** Why every guarantee falls to judged, or null. */
    judgedBecause: string | null;
    guarantees: GuaranteeCheck[];
}

/** Count a tag's occurrences per guarantee in source text, the anchor for a deleted test. */
function tagCount(text: string, epic: number, id: string): number {
    return text.split("\n").filter((l) => namesGuarantee(l, epic, id)).length;
}

/**
 * The mechanical check. `baseText` and `headText` are the epic's test files' text at the base and at
 * the head; a test is "deleted" when the base names the guarantee more often than the head does.
 */
export function mechanicalCheck(epic: number, ids: readonly string[], result: TestRunResult | null, baseText: string, headText: string, head: string): TestCheck {
    const judgedBecause =
        result === null
            ? "no test-run result exists for this head; run `nexus test-run --pr <N>` from a checkout at the head"
            : !result.report
              ? "the test command wrote no JUnit-style report, so no named test counts"
              : null;
    const guarantees = ids.map((id): GuaranteeCheck => {
        const tests: NamedTest[] = (result?.tests ?? [])
            .filter((t) => namesGuarantee(t.name, epic, id))
            .map((t) => ({ ...t, excluded: t.outcome === "skipped" ? "skipped or disabled" : t.outcome === "failed" ? "failed" : null }));
        const lost = tagCount(baseText, epic, id) - tagCount(headText, epic, id);
        return { id, tests, deleted: lost > 0 ? [`${lost} test name(s) carrying ${epic}:${id} at the base are missing at the head`] : [] };
    });
    return { head, reviewerRuns: result !== null && result.exitStatus === 0, judgedBecause, guarantees };
}
