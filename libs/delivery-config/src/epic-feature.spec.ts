import { describe, expect, it } from "vitest";
import {
    epicFeature,
    type EpicMarkers,
    featureTextToAdd,
    isEpicItem,
    namedFeatureIssue,
    readFeatureReference,
} from "./epic-feature";

const HOME = { owner: "Acme", name: "Tracker" };

/** Every mix of upper and lower case the index picks. */
const cased = (word: string, seed: number): string => [...word].map((c, i) => ((seed >> (i % 16)) & 1 ? c.toUpperCase() : c.toLowerCase())).join("");

const markers = (over: Partial<EpicMarkers>): EpicMarkers => ({
    classification: "labels",
    unplannedLabel: "needs-refinement",
    epicLabel: "epic",
    epicType: "",
    batchLabel: "story",
    batchType: "",
    labels: [],
    ...over,
});

describe("what counts as an epic", () => {
    it("is any item with the unplanned label, in any mode and any case (1430:G17)", () => {
        for (let seed = 0; seed < 200; seed++) {
            const classification = ["types", "labels", "legacy-auto"][seed % 3];
            const item = markers({ classification, epicType: seed % 2 ? "Epic" : "", labels: ["x", cased("needs-refinement", seed)] });
            expect(isEpicItem(item)).toBe(true);
        }
    });

    it("is never an ordinary story, task, initiative or feature (1430:G25)", () => {
        for (const classification of ["types", "labels", "legacy-auto"]) {
            for (const label of ["story", "task", "initiative", "feature"]) {
                expect(isEpicItem(markers({ classification, batchLabel: label, batchType: label, labels: [label], epicType: "Epic" }))).toBe(false);
            }
        }
    });
});

describe("a feature reference", () => {
    it("is shortened when it spells the epic repository, and refused when it spells another (1430:G35, 1430:G28)", () => {
        for (let seed = 1; seed < 200; seed++) {
            const slug = `${cased("acme", seed)}/${cased("tracker", seed * 7)}`;
            for (const spelled of [`${slug}#${seed}`, `https://github.com/${slug}/issues/${seed}`]) {
                expect(readFeatureReference(spelled, () => HOME)).toEqual({ kind: "local", plain: `#${seed}` });
                expect(epicFeature(spelled, `- **feature issue:** ${spelled}\n`, () => HOME)).toEqual({ ok: true, plain: `#${seed}`, body: `- **feature issue:** #${seed}\n` });
                expect(readFeatureReference(spelled, () => ({ owner: "other", name: "tracker" })).kind).toBe("elsewhere");
            }
        }
    });

    it("must also stand in the text where the feature's list reads it (1430:G16)", () => {
        expect(epicFeature("#5", "A goal.\n", () => HOME).ok).toBe(false);
        expect(epicFeature("#5", "- **feature issue:** #6\n", () => HOME).ok).toBe(false);
        expect(epicFeature("", "- **feature issue:** #5\n", () => HOME).ok).toBe(false);
    });
});

describe("the text close prints for a missing feature", () => {
    const block = (inner: string): string => `Text.\n\n<!-- nexus:epic-meta\n${inner}\n-->\n`;
    const bodies: [string, boolean][] = [
        ["Filed by hand.\n", false],
        ["## Meta\n\n- **feature issue:** other/repo#9\n", false],
        [block('epic: "A"'), true],
        [block('epic: "A"\nfeature_issue: "other/repo#9"'), true],
        [block('feature_issue: ""\nslug: a'), true],
    ];

    it("makes the epic name its feature when it is added as told (1430:G37)", () => {
        for (let n = 1; n < 100; n += 7) {
            for (const [body, hasBlock] of bodies) {
                const told = featureTextToAdd(hasBlock, /^feature_issue:.*$/m.exec(body)?.[0] ?? null);
                const text = told.text.replace("<N>", String(n));
                const next =
                    told.kind === "block"
                        ? `${body}\n${text}\n`
                        : told.kind === "replace"
                          ? body.replace(/^feature_issue:.*$/m, text)
                          : body.replace("<!-- nexus:epic-meta\n", `<!-- nexus:epic-meta\n${text}\n`);
                expect(namedFeatureIssue(next)).toBe(n);
            }
        }
    });
});
