/**
 * The steps a run that ended short of a complete filing still has to take (decision record #1395, D2
 * and D6). Reads only: a missing marker on this run's own feature issue is listed, never set.
 */

import * as path from "node:path";
import { parseDraft } from "@nexus/delivery-config/epic-filer/document";
import { isDeclaredFeature } from "@nexus/delivery-config/issue-kind";
import { type EpicFileResult } from "./epic-file.js";
import { type Target } from "./epic-file-github.js";
import { type FilingRecord } from "./epic-file-record.js";
import { reader } from "./epic-file-surround.js";
import { readLedgerNumber, resolveFeatureSetting, type FeatureIssueRef, type FeatureSetting } from "./feature-issue.js";

interface Stopped extends Target {
    runDir: string;
    result: Pick<EpicFileResult, "featureIssue">;
    /** No repository could be told, so nothing is asked of GitHub. */
    offline?: boolean;
}

/** The steps left for the run's own feature issue. */
export function featureSteps(run: Stopped, record: FilingRecord): string[] {
    if (record.feature === null) return [];
    const number: number | null = readLedgerNumber(path.join(run.runDir, "feature", ".nxs-created.json"), record.feature.path);
    if (number === null) return [`create the feature issue: ${record.feature.name}`];
    run.result.featureIssue ??= { issue: `#${number}`, created: "earlier" };
    const setting: FeatureSetting = resolveFeatureSetting(run.root);
    const issue: FeatureIssueRef | null = reader(run).read(number);
    if (issue === null) {
        // The content to file names the feature issue only once it was marked.
        const wasMarked: boolean = run.offline === true && parseDraft(record.filing).frontmatter["feature_issue"] === `#${number}`;
        return [...(wasMarked ? [] : [`check whether to mark #${number} as a feature issue`]), `check whether to close the feature issue #${number}`];
    }
    const marked: boolean = setting.state === "on" && isDeclaredFeature(setting.markers, { labels: issue.labels, issueType: issue.issueType });
    return [...(marked ? [] : [`mark #${number} as a feature issue`]), ...(issue.state === "closed" ? [] : [`close the feature issue #${number}`])];
}

/** The steps after the feature issue. `stories` holds one step for each story without an issue. */
export function issueSteps(record: FilingRecord, epic: string | null, stories: string[], surrounding: string[], stub: string[]): string[] {
    return [
        ...(epic === null ? [record.promote === null ? "create the epic issue" : `promote #${record.promote} to the epic`] : []),
        ...stories,
        ...(epic === null || stories.length > 0 || !record.linked ? ["link the stories to the epic and record their blockers"] : []),
        ...surrounding,
        ...stub,
        "read the filing back from GitHub",
    ];
}
