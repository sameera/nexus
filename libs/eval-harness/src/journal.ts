import * as fs from "node:fs";

/** One entry of a trial's journal. #1288 and #1289 add gate and GitHub-call entries to it. */
export interface JournalEntry {
    kind: string;
    [key: string]: unknown;
}

/** Append one entry. A single `appendFileSync` of one line keeps entries whole and in order. */
export function appendJournal(file: string, entry: JournalEntry): void {
    fs.appendFileSync(file, JSON.stringify(entry) + "\n");
}

/** Every entry of a journal, in the order written; a missing file reads as empty. */
export function readJournal(file: string): JournalEntry[] {
    if (!fs.existsSync(file)) {
        return [];
    }
    return fs
        .readFileSync(file, "utf8")
        .split("\n")
        .filter((line: string) => line !== "")
        .map((line: string) => JSON.parse(line) as JournalEntry);
}
