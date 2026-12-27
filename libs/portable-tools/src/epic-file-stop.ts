/**
 * The steps a run stopped before filing still has to take (decision record #1395, D6). Reads only:
 * a missing marker on this run's own feature issue is listed, never set.
 */

import * as path from "node:path";
import { isDeclaredFeature } from "@nexus/delivery-config/issue-kind";
import { type EpicFileResult } from "./epic-file.js";
import { readIssue, type IssueRead, type Target } from "./epic-file-github.js";
import { type FilingRecord } from "./epic-file-record.js";
import { readLedgerNumber, resolveFeatureSetting, type FeatureSetting } from "./feature-issue.js";

interface Stopped extends Target {
    runDir: string;
    result: Pick<EpicFileResult, "featureIssue" | "remaining">;
}

/** The steps left for the run's own feature issue. */
function featureSteps(run: Stopped, record: FilingRecord): string[] {
    if (record.feature === null) return [];
    const number: number | null = readLedgerNumber(path.join(run.runDir, "feature", ".nxs-created.json"), record.feature.path);
    if (number === null) return [`create the feature issue: ${record.feature.name}`];
    run.result.featureIssue = { issue: `#${number}`, created: "earlier" };
    const setting: FeatureSetting = resolveFeatureSetting(run.root);
    const issue: IssueRead | null = readIssue(run, String(number));
    const marked: boolean = setting.state === "on" && issue !== null && isDeclaredFeature(setting.markers, { labels: issue.labels, issueType: issue.type });
    return marked ? [] : [`mark #${number} as a feature issue`];
}

export function reportRemaining(run: Stopped, record: FilingRecord, unfiled: string[], surrounding: string[], stub: string[]): void {
    run.result.remaining.push(
        ...featureSteps(run, record),
        ...(record.epic === null ? [record.promote === null ? "create the epic issue" : `promote #${record.promote} to the epic`] : []),
        ...unfiled.map((title: string) => `create the story issue: ${title}`),
        ...(record.epic === null || unfiled.length > 0 ? ["link the stories to the epic and record their blockers"] : []),
        ...surrounding,
        ...stub,
        "read the filing back from GitHub",
    );
}
