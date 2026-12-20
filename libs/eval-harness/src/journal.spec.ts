import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { appendJournal, readJournal } from "./journal";
import { cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

describe("the trial journal", () => {
    it("(1281:G3) reads back exactly what was appended, in append order", () => {
        const file: string = path.join(makeTmpDir("journal-"), "journal.jsonl");
        const rng: () => number = makeRng(3);
        const entries = Array.from({ length: 50 }, (_, i) => (rng() < 0.5 ? { kind: "gate", n: i, text: "a\nb" } : { kind: "gh", n: i, args: ["issue", "create"] }));
        for (const e of entries) {
            appendJournal(file, e);
        }
        expect(readJournal(file)).toEqual(entries);
    });

    it("(1281:G3) an empty journal reads as an empty list", () => {
        const file: string = path.join(makeTmpDir("journal-"), "journal.jsonl");
        appendJournal(file, { kind: "x" });
        expect(readJournal(file)).toHaveLength(1);
        expect(readJournal(path.join(makeTmpDir("journal-"), "missing.jsonl"))).toEqual([]);
    });
});
