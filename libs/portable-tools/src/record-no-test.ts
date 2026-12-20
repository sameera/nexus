/**
 * `nexus record-no-test` — the no-test check (epic #1272, story #1274; decision D3).
 *
 * A guarantee about UI, I/O or timing behaviour may carry one fixed sentence inside itself: `No named
 * test: UI.`, `No named test: I/O.` or `No named test: timing.`. Before the record is created or
 * updated, the stage runs this command: it reports every guarantee whose statement names another
 * value, is repeated, or sits anywhere but directly before the serves statement (or the closing
 * decision citation). A draft with no statement passes.
 *
 * The command writes nothing. It exits 1 with each fault named when filing must stop.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { noTestFindings, type NoTestFinding } from "@nexus/scope-razor/no-test";

export interface NoTestIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

const USAGE: string = "usage: nexus record-no-test --draft <path>";

export function runRecordNoTest(argv: string[], io: NoTestIo): number {
    if (argv.length !== 2 || argv[0] !== "--draft" || argv[1] === "") {
        io.stderr(USAGE);
        return 2;
    }
    let draft: string;
    try {
        draft = fs.readFileSync(path.resolve(io.cwd, argv[1]), "utf8");
    } catch {
        io.stderr(`record-no-test: cannot read ${argv[1]}`);
        return 1;
    }
    const findings: NoTestFinding[] = noTestFindings(draft);
    io.stdout(JSON.stringify({ command: "record-no-test", findings }, null, 2));
    if (findings.length === 0) return 0;
    for (const f of findings) io.stderr(`record-no-test ${argv[1]}:${f.line}: ${f.message}`);
    return 1;
}
