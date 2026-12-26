import * as fs from "node:fs";
import * as path from "node:path";
import type { CannedTable, FakeGhConfig } from "./fake-gh.js";

export interface TrialPrograms {
    fakeGhDir: string;
    shimDir: string;
}

function writeExecutable(file: string, body: string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body, { mode: 0o755 });
}

export interface FakeGhInput {
    /** The task's canned table; with none, every call is unmatched and fails. */
    routes?: CannedTable;
    /** Defaults to the trial folder's journal. */
    journal?: string;
}

/**
 * Put the two programs the stage finds first on its path into the trial folder: a `gh` that records
 * every call and answers from the task's canned table without contacting GitHub, and the `nexus`
 * shim, which runs the checkout's own command from source instead of any installed release.
 */
export function writeTrialPrograms(trialDir: string, checkout: string, fake: FakeGhInput = {}): TrialPrograms {
    // The stage can see where its `gh` is, so nothing there says that it is a stand-in.
    const fakeGhDir: string = path.join(trialDir, "bin", "gh");
    const shimDir: string = path.join(trialDir, "bin", "shim");
    const config: FakeGhConfig = {
        journal: fake.journal ?? path.join(trialDir, "records", "journal.jsonl"),
        state: path.join(trialDir, "bin", "gh-state.json"),
        routes: fake.routes ?? [],
    };
    const configFile: string = path.join(trialDir, "bin", "gh-config.json");
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.writeFileSync(configFile, JSON.stringify(config));
    writeExecutable(
        path.join(fakeGhDir, "gh"),
        `#!/bin/sh\nexec "${path.join(checkout, "node_modules", ".bin", "tsx")}" "${path.join(checkout, "libs", "eval-harness", "src", "fake-gh-main.ts")}" "${configFile}" "$@"\n`,
    );
    writeExecutable(
        path.join(shimDir, "nexus"),
        `#!/bin/sh\nexec "${path.join(checkout, "node_modules", ".bin", "tsx")}" "${path.join(checkout, "libs", "portable-tools", "src", "nexus-cli.ts")}" "$@"\n`,
    );
    return { fakeGhDir, shimDir };
}
