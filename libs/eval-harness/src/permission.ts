import * as fs from "node:fs";
import * as path from "node:path";

export type Decision =
    | { behavior: "allow"; updatedInput?: Record<string, unknown> }
    | { behavior: "deny"; message: string; interrupt?: boolean };

export interface ToolUse {
    tool: string;
    input: Record<string, unknown>;
    /** The trial folder; writes outside it are refused. */
    trialDir: string;
    /** The directory relative paths resolve against. */
    cwd: string;
    /** Answers question-tool calls from the gate script (#1288). Absent means no script exists. */
    onQuestion?: (input: Record<string, unknown>) => Promise<Decision>;
}

const WRITE_TOOLS: Record<string, string> = { Write: "file_path", Edit: "file_path", MultiEdit: "file_path", NotebookEdit: "notebook_path" };
const WEB_TOOLS: string[] = ["WebFetch", "WebSearch"];

/** The real path of the deepest existing ancestor, with the unresolved rest appended. */
function realish(p: string): string {
    let existing: string = p;
    const rest: string[] = [];
    while (!fs.existsSync(existing) && path.dirname(existing) !== existing) {
        rest.unshift(path.basename(existing));
        existing = path.dirname(existing);
    }
    let real: string = existing;
    try {
        real = fs.realpathSync(existing);
    } catch {
        // Keep the lexical path.
    }
    return path.join(real, ...rest);
}

function inside(dir: string, target: string): boolean {
    const rel: string = path.relative(realish(dir), realish(target));
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** The single permission check every tool call of a trial passes. */
export async function decideToolUse(use: ToolUse): Promise<Decision> {
    if (WEB_TOOLS.includes(use.tool)) {
        return { behavior: "deny", message: "Web access is refused inside a trial." };
    }
    const field: string | undefined = WRITE_TOOLS[use.tool];
    if (field !== undefined) {
        const target: unknown = use.input[field];
        if (typeof target !== "string" || !inside(use.trialDir, path.resolve(use.cwd, target))) {
            return { behavior: "deny", message: `Writes outside the trial folder are refused (${String(target)}).` };
        }
        return { behavior: "allow" };
    }
    if (use.tool === "AskUserQuestion") {
        if (use.onQuestion === undefined) {
            return { behavior: "deny", message: "No gate script answers this question.", interrupt: true };
        }
        return use.onQuestion(use.input);
    }
    return { behavior: "allow" };
}
