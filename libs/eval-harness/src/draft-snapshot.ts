import * as fs from "node:fs";
import * as path from "node:path";

/** One epic draft as it stood when the stage asked a question. */
export interface DraftSnapshot {
    /** The draft's place in the scratch repository. */
    path: string;
    content: string;
}

/** Where the toolkit puts the planning folders of a repository. */
const PLANNING_DIR: string = path.join(".nexus", "tmp", "planning");

/** Every epic draft the repository's planning folders hold now. */
export function snapshotDrafts(repo: string): DraftSnapshot[] {
    const root: string = path.join(repo, PLANNING_DIR);
    if (!fs.existsSync(root)) {
        return [];
    }
    return fs
        .readdirSync(root)
        .sort()
        .map((folder: string): string => path.join(PLANNING_DIR, folder, "epic.md"))
        .filter((rel: string) => fs.existsSync(path.join(repo, rel)))
        .map((rel: string): DraftSnapshot => ({ path: rel, content: fs.readFileSync(path.join(repo, rel), "utf8") }));
}
