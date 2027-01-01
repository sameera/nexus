/**
 * The step list of a stage run (epic #1327, record #1431): which step files a run of one entry mode
 * reads, so plain code chooses and the stage's main file carries no routing prose.
 *
 * A stage that has step files keeps them in its own folder among the skills,
 * `skills/<stage>/`, beside a declaration, `steps.json`:
 *
 * ```json
 * { "steps": [{ "file": "draft.md", "modes": ["intent"] }] }
 * ```
 *
 * The order of the entries is the step order. The stage names, entry modes and steps come only from
 * the declarations at the install location, and every printed path lies under the stage's folder
 * there. In a pointing install each file there points at the checkout's file, so an edit is live.
 *
 * Node builtins only; bundled into the `nexus` entrypoint.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { resolveInstallLocation, type InstallLocationResult } from "./install-location.js";
import { isNexusNamespaced } from "./nexus-namespace.js";

const DECLARATION_FILENAME = "steps.json";

interface Step {
    file: string;
    modes: string[];
}

export type StageStepsResult = { ok: true; paths: string[] } | { ok: false; message: string };

function fail(message: string): StageStepsResult {
    return { ok: false, message };
}

/** True for a relative file name that stays under the folder it is joined to, on one line. */
function staysInside(file: string): boolean {
    const normalized: string = path.posix.normalize(file);
    return (
        !path.isAbsolute(file) &&
        !/\p{Cc}/u.test(file) &&
        normalized !== "." &&
        normalized !== ".." &&
        !normalized.startsWith("../")
    );
}

function isStep(value: unknown): value is Step {
    const step = value as Partial<Step> | null;
    return (
        typeof step?.file === "string" &&
        staysInside(step.file) &&
        Array.isArray(step.modes) &&
        step.modes.length > 0 &&
        step.modes.every((mode: unknown) => typeof mode === "string")
    );
}

/** The steps a declaration states; throws when it cannot be read or is not a declaration. */
function readDeclaration(file: string): Step[] {
    const declaration = JSON.parse(fs.readFileSync(file, "utf8")) as { steps?: unknown } | null;
    const steps: unknown = declaration?.steps;
    if (!Array.isArray(steps) || !steps.every(isStep)) {
        throw new Error(
            `"steps" must be a list of entries, each with a "file" inside the stage folder and a non-empty "modes" list of names`,
        );
    }
    return steps;
}

/** The stage folders at the install location that carry a declaration, by stage name. */
function stageFolders(location: string): Map<string, string> {
    const skills: string = path.join(location, "skills");
    const folders = new Map<string, string>();
    // A location that is not a directory is an error here, never an empty one.
    if (fs.existsSync(location)) {
        fs.readdirSync(location);
    }
    if (!fs.existsSync(skills)) {
        return folders;
    }
    for (const entry of fs.readdirSync(skills, { withFileTypes: true })) {
        const folder: string = path.join(skills, entry.name);
        if (entry.isDirectory() && isNexusNamespaced(entry.name) && fs.existsSync(path.join(folder, DECLARATION_FILENAME))) {
            folders.set(entry.name, folder);
        }
    }
    return folders;
}

/** The step files a run of `stage` in `mode` reads, as absolute paths in step order. */
export function listStageSteps(stage: string, mode: string): StageStepsResult {
    const location: InstallLocationResult = resolveInstallLocation();
    if (!location.ok) {
        return fail(location.message);
    }
    try {
        const folder: string | undefined = stageFolders(location.path).get(stage);
        if (folder === undefined) {
            return fail(`no stage '${stage}' has step files at ${location.path}`);
        }
        const paths: string[] = readDeclaration(path.join(folder, DECLARATION_FILENAME))
            .filter((step) => step.modes.includes(mode))
            .map((step) => path.join(folder, step.file));
        if (paths.length === 0) {
            return fail(`stage '${stage}' declares no step for entry mode '${mode}'`);
        }
        const missing: string | undefined = paths.find((file) => !fs.existsSync(file) || !fs.statSync(file).isFile());
        if (missing !== undefined) {
            return fail(`a step file of stage '${stage}' is missing: ${missing}`);
        }
        return { ok: true, paths };
    } catch (error) {
        const reason: string = error instanceof Error ? error.message : String(error);
        return fail(`the step list of stage '${stage}' could not be read: ${reason}`);
    }
}
