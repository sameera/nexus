import * as fs from "node:fs";
import * as path from "node:path";

/** Files kept beside a task's definition that a trial copies into its scratch repository. */
export interface TrialFixtures {
    /** The directory beside the task's definition that holds the files. */
    dir: string;
    /** Each file's place in the scratch repository, mapped to its path inside `dir`. */
    files: Record<string, string>;
}

function isInside(root: string, relative: string): boolean {
    const from: string = path.relative(root, path.resolve(root, relative));
    return !path.isAbsolute(relative) && from !== "" && from !== ".." && !from.startsWith(`..${path.sep}`);
}

function isFile(file: string): boolean {
    try {
        return fs.statSync(file).isFile();
    } catch {
        return false;
    }
}

/** Why the named files cannot be seeded; empty when every one can. */
export function fixtureProblems(fixtures: TrialFixtures, repo: string): string[] {
    const problems: string[] = [];
    for (const [target, source] of Object.entries(fixtures.files)) {
        if (!isInside(fixtures.dir, source) || !isFile(path.join(fixtures.dir, source))) {
            problems.push(`seed file not held by the task's definition: ${source}`);
        }
        if (!isInside(repo, target)) {
            problems.push(`seed file placed outside the scratch repository: ${target}`);
        }
    }
    return problems;
}

/** Copy each named file, byte for byte, to its place in the scratch repository. */
export function copyFixtures(fixtures: TrialFixtures, repo: string): void {
    for (const [target, source] of Object.entries(fixtures.files)) {
        const file: string = path.join(repo, target);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.copyFileSync(path.join(fixtures.dir, source), file);
    }
}
