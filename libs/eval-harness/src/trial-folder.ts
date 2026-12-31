import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** The branch a trial's repository is created on. */
export const TRIAL_BRANCH = "main";

export interface TrialFolder {
    dir: string;
    repo: string;
    home: string;
    config: string;
    records: string;
    transcript: string;
    journal: string;
    result: string;
}

/**
 * The per-user directory trial folders live under. It is outside the checkout and outside the
 * system temporary directory, which on some machines holds a stray git directory.
 */
export function resolveTrialsRoot(env: Record<string, string | undefined> = process.env, home: string = os.homedir()): string {
    const state: string = env.XDG_STATE_HOME !== undefined && env.XDG_STATE_HOME !== "" ? env.XDG_STATE_HOME : path.join(home, ".local", "state");
    return path.join(state, "nexus", "eval-trials");
}

function slug(name: string): string {
    const cleaned: string = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return cleaned.slice(0, 40) || "task";
}

/** Where each part of the trial folder at `dir` is. */
export function trialFolderAt(dir: string): TrialFolder {
    const records: string = path.join(dir, "records");
    return {
        dir,
        repo: path.join(dir, "repo"),
        home: path.join(dir, "home"),
        config: path.join(dir, "config"),
        records,
        transcript: path.join(records, "transcript.jsonl"),
        journal: path.join(records, "journal.jsonl"),
        result: path.join(records, "result.json"),
    };
}

/** Make a new, uniquely named folder for one trial. Never reuses and never deletes one. */
export function createTrialFolder(opts: { root: string; taskName: string }): TrialFolder {
    fs.mkdirSync(opts.root, { recursive: true });
    const dir: string = fs.mkdtempSync(path.join(opts.root, `${slug(opts.taskName)}-`));
    const folder: TrialFolder = trialFolderAt(dir);
    for (const sub of [folder.repo, folder.home, folder.config, folder.records]) {
        fs.mkdirSync(sub);
    }
    fs.writeFileSync(folder.transcript, "");
    fs.writeFileSync(folder.journal, "");
    return folder;
}
