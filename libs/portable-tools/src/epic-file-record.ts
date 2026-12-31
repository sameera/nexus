/**
 * The filing record: the run state only `nexus epic-file` writes (decision record #1395, D7). It
 * holds the approved content as the run prepared it, so a repeat files that and derives nothing
 * again once something was written.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { type PublishedAsset } from "@nexus/delivery-config/asset-publish";
import { type AssetReference } from "@nexus/delivery-config/asset-reference";
import { type AppliedSelection } from "./epic-file-selection.js";
import { type DeferralStub } from "./epic-file-stub.js";

/** The command's own record of the run. */
export const RECORD_FILE = "epic-filing.json";

export interface RecordedStory {
    title: string;
    ref: string;
    fileName: string;
    body: string;
    /** The titles of the stories this one waits on. */
    blockedBy: string[];
}

/** A feature issue this run files, as the caller supplied it. */
export interface NewFeature {
    name: string;
    path: string;
    statement: string;
}

/** A feature of the docs tree, and whether it had no README the first time the run looked. */
export interface SeenFeature {
    path: string;
    isNew: boolean;
}

/** An asset in the store, kept so that a repeat publishes no file again. */
export interface RecordedAsset {
    /** `owner/repo`, or `owner/repo@branch`. */
    store: string;
    /** The digest of the published bytes, which tells a file edited since then. */
    sha256: string;
    asset: PublishedAsset;
    /** What a body holds in the path's place. */
    reference: AssetReference;
}

export interface FilingRecord {
    /** The reviewer's selection, once applied. A run the stage started holds none. */
    selection?: AppliedSelection;
    /** Set just before the first write: from then on the content below is what gets filed. */
    written: boolean;
    /** The last filer call recorded every blocker, and every story was linked under the epic. */
    linked: boolean;
    /** The run was left half filed by the stage, so what it left out cannot be known. */
    continued: boolean;
    epic: string | null;
    promote: string | null;
    /** The derived filing draft as approved, with the local asset paths. */
    filing: string;
    stories: RecordedStory[];
    labels: Record<string, string[]>;
    /** The text of the decisions comment, when the caller supplied one. */
    decisions: string | null;
    /** The feature issue this run files, or null when it files none. */
    feature: NewFeature | null;
    /** Null until the draft names a feature path, and where features are recorded as issues. */
    featureSeen: SeenFeature | null;
    statement: string;
    /** The declared asset paths. */
    assets: string[];
    /** Each published asset by its declared path. */
    published: Record<string, RecordedAsset>;
    /** The issues that existed before any asset was published, once that is known. Their bodies may name a local path. */
    filedBefore?: string[];
    leftOut: string[];
    askedLeftOut: string[];
    /** The deferral stub this run owes, or null when it owes none. */
    stub: DeferralStub | null;
    /** The epic was filed with no feature before one was required, so the owed stub is not filed. */
    stubBarred?: boolean;
    /** The promoted stub's own deferral counted one story, so nothing further is deferred. */
    floor: boolean;
}

/** The record of the run in `runDir`, null when there is none, or why it cannot be used. */
export function loadRecord(runDir: string): FilingRecord | null | string {
    const file: string = path.join(runDir, RECORD_FILE);
    if (!fs.existsSync(file)) return null;
    try {
        const record = JSON.parse(fs.readFileSync(file, "utf8")) as FilingRecord;
        if (typeof record.filing === "string" && Array.isArray(record.stories)) return { ...record, published: record.published ?? {} };
    } catch {
        // Reported below, with a record of the wrong shape.
    }
    return `${RECORD_FILE} cannot be read, so what an earlier run filed is unknown`;
}

/** Replaced atomically, so a stop never leaves half a record. */
export function saveRecord(runDir: string, record: FilingRecord): void {
    const file: string = path.join(runDir, RECORD_FILE);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(record, null, 2));
    fs.renameSync(`${file}.tmp`, file);
}
