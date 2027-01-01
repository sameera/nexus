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
 * The order of the entries is the step order. The stage names, entry modes, steps and feature flags
 * come only from the declarations at the install location, and every printed path lies under the
 * stage's folder there. In a pointing install each file there points at the checkout's file, so an
 * edit is live.
 *
 * A declaration may also state feature flags, each with one effect:
 *
 * ```json
 * { "flags": { "cold-read": { "add": "cold-read.md" },
 *              "no-gate": { "drop": "gate.md" },
 *              "new-draft": { "swap": "draft.md", "with": "draft-v2.md" } } }
 * ```
 *
 * An added step is declared in `steps`, with its place and entry modes, and is listed only when the
 * flag is on. A dropped step is listed unless the flag is on. A replacement is not declared in
 * `steps`: it takes the place and entry modes of the original.
 *
 * The repository's settings only turn a flag on or off, in their `feature-flags` section:
 *
 * ```yaml
 * feature-flags:
 *   nxs.epic/cold-read: on
 * ```
 *
 * A flag the settings do not name is off. A hub's settings are not read for a member repository.
 *
 * Bundled into the `nexus` entrypoint.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { findConfigRoot, readRawSettings } from "@nexus/delivery-config/settings";
import { resolveInstallLocation, type InstallLocationResult } from "./install-location.js";
import { isNexusNamespaced } from "./nexus-namespace.js";

const DECLARATION_FILENAME = "steps.json";
const SETTINGS_SECTION = "feature-flags";
const SETTINGS_FILES: readonly string[] = ["settings.yml", "config.yml", "settings.local.yml"];

interface Step {
    file: string;
    modes: string[];
}

/** What a feature flag does to the step list when it is on. */
type Effect = { kind: "add"; step: string } | { kind: "drop"; step: string } | { kind: "swap"; step: string; replacement: string };

interface Declaration {
    steps: Step[];
    flags: Map<string, Effect>;
}

export type StageStepsResult = { ok: true; paths: string[] } | { ok: false; message: string };

/**
 * A refusal is one line: a line break in a given value or in a parser's message is shown escaped,
 * so no line of the error stream can begin with a path.
 */
export function oneLine(message: string): string {
    return message.replace(/[\p{Cc}\u2028\u2029]/gu, (char: string) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function fail(message: string): StageStepsResult {
    return { ok: false, message: oneLine(message) };
}

/** The accepted values as a refusal names them. */
function accepted(values: Iterable<string>): string {
    const quoted: string[] = Array.from(values, (value: string) => `'${value}'`);
    return quoted.length === 0 ? "none" : quoted.join(", ");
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

/** The one spelling a step file is compared by, so `./a.md` and `a.md` are one step. */
function stepName(file: string): string {
    return path.posix.normalize(file);
}

/** The effect a flag's entry states, or null when it does not state exactly one. */
function effectOf(value: unknown): Effect | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const entry = value as Record<string, unknown>;
    const keys: string = Object.keys(entry).sort().join();
    if (keys === "add" && typeof entry["add"] === "string") {
        return { kind: "add", step: stepName(entry["add"]) };
    }
    if (keys === "drop" && typeof entry["drop"] === "string") {
        return { kind: "drop", step: stepName(entry["drop"]) };
    }
    const replacement: unknown = entry["with"];
    if (keys === "swap,with" && typeof entry["swap"] === "string" && typeof replacement === "string" && staysInside(replacement)) {
        return { kind: "swap", step: stepName(entry["swap"]), replacement: stepName(replacement) };
    }
    return null;
}

/**
 * The flags a declaration states, checked against its steps whatever the settings say: each names
 * declared steps, and at most one governs a step.
 */
function readFlags(value: unknown, steps: Step[]): Map<string, Effect> {
    const flags = new Map<string, Effect>();
    if (value === undefined) {
        return flags;
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error(`"flags" must be an object of feature flags by name`);
    }
    const declared = new Set<string>(steps.map((step) => stepName(step.file)));
    const governedBy = new Map<string, string>();
    for (const [name, entry] of Object.entries(value)) {
        const effect: Effect | null = effectOf(entry);
        if (effect === null) {
            throw new Error(`feature flag '${name}' must state exactly one of "add", "drop", or "swap" with a "with" file inside the stage folder`);
        }
        if (!declared.has(effect.step)) {
            throw new Error(`feature flag '${name}' names step '${effect.step}', which the stage does not declare`);
        }
        const governed: string[] = [effect.step];
        if (effect.kind === "swap") {
            if (declared.has(effect.replacement)) {
                throw new Error(`feature flag '${name}' swaps in step '${effect.replacement}', which the stage already lists`);
            }
            governed.push(effect.replacement);
        }
        for (const step of governed) {
            const other: string | undefined = governedBy.get(step);
            if (other !== undefined) {
                throw new Error(`feature flags '${other}' and '${name}' both govern step '${step}'`);
            }
            governedBy.set(step, name);
        }
        flags.set(name, effect);
    }
    return flags;
}

/** What a declaration states; throws when it cannot be read or is not a declaration. */
function readDeclaration(file: string): Declaration {
    const declaration = JSON.parse(fs.readFileSync(file, "utf8")) as { steps?: unknown; flags?: unknown } | null;
    const steps: unknown = declaration?.steps;
    if (!Array.isArray(steps) || !steps.every(isStep)) {
        throw new Error(
            `"steps" must be a list of entries, each with a "file" inside the stage folder and a non-empty "modes" list of names`,
        );
    }
    return { steps, flags: readFlags(declaration?.flags, steps) };
}

/**
 * Throws when a settings file exists at `root` and cannot be read. The shared settings reader skips
 * such a committed file, which here would turn every flag off without a message.
 */
function assertReadable(root: string): void {
    for (const name of SETTINGS_FILES) {
        const file: string = path.join(root, ".nexus", "config", name);
        if (fs.lstatSync(file, { throwIfNoEntry: false }) !== undefined) {
            fs.readFileSync(file);
        }
    }
}

/**
 * The effects of the stage's flags that the repository at `startDir` turns on. Throws when its
 * settings cannot be read, hold an entry that names no stage, or give the stage a flag it does not
 * declare or a value other than `on` or `off`.
 */
function effectsTurnedOn(stage: string, flags: Map<string, Effect>, startDir: string): Effect[] {
    if (!fs.statSync(startDir).isDirectory()) {
        throw new Error(`'${startDir}' is not a directory`);
    }
    const root: string = findConfigRoot(startDir);
    assertReadable(root);
    const settings: Record<string, string> = readRawSettings(root)?.[SETTINGS_SECTION] ?? {};
    const prefix: string = `${stage}/`;
    const on: Effect[] = [];
    for (const [key, value] of Object.entries(settings)) {
        if (key.indexOf("/") <= 0) {
            throw new Error(`the settings entry '${key}' names no stage; an entry reads '<stage>/<flag>: on' or 'off'`);
        }
        if (!key.startsWith(prefix)) {
            continue;
        }
        const name: string = key.slice(prefix.length);
        const effect: Effect | undefined = flags.get(name);
        if (effect === undefined) {
            throw new Error(`the settings give feature flag '${name}' the value '${value}', and the stage declares no such flag`);
        }
        if (value !== "on" && value !== "off") {
            throw new Error(`the settings give feature flag '${name}' the value '${value}'; it takes 'on' or 'off'`);
        }
        if (value === "on") {
            on.push(effect);
        }
    }
    return on;
}

/** The step files of `mode` in declared order, as the flags that are on leave them. */
function stepFiles(declaration: Declaration, on: Effect[], mode: string): string[] {
    const addedWhenOn = new Set<string>();
    for (const effect of declaration.flags.values()) {
        if (effect.kind === "add") addedWhenOn.add(effect.step);
    }
    const byStep = new Map<string, Effect>(on.map((effect) => [effect.step, effect]));
    return declaration.steps
        .filter((step) => step.modes.includes(mode))
        .flatMap((step) => {
            const name: string = stepName(step.file);
            const effect: Effect | undefined = byStep.get(name);
            if (effect === undefined) return addedWhenOn.has(name) ? [] : [step.file];
            if (effect.kind === "drop") return [];
            return [effect.kind === "swap" ? effect.replacement : step.file];
        });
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

/**
 * The step files a run of `stage` in `mode` reads, as absolute paths in step order, under the
 * feature flags of the repository the search from `startDir` finds. A run that gave no entry mode is
 * refused with the modes the stage accepts.
 */
export function listStageSteps(stage: string, mode: string | undefined, startDir: string): StageStepsResult {
    const location: InstallLocationResult = resolveInstallLocation();
    if (!location.ok) {
        return fail(location.message);
    }
    try {
        const folders: Map<string, string> = stageFolders(location.path);
        const folder: string | undefined = folders.get(stage);
        if (folder === undefined) {
            return fail(`no stage '${stage}' has step files at ${location.path}; the stages that have them: ${accepted([...folders.keys()].sort())}`);
        }
        const declaration: Declaration = readDeclaration(path.join(folder, DECLARATION_FILENAME));
        const modes = new Set<string>(declaration.steps.flatMap((step) => step.modes));
        if (mode === undefined) {
            return fail(`no entry mode was given for stage '${stage}'; it accepts: ${accepted(modes)}`);
        }
        if (!modes.has(mode)) {
            return fail(`stage '${stage}' declares no step for entry mode '${mode}'; it accepts: ${accepted(modes)}`);
        }
        const on: Effect[] = effectsTurnedOn(stage, declaration.flags, startDir);
        const paths: string[] = stepFiles(declaration, on, mode).map((file) => path.join(folder, file));
        if (paths.length === 0) {
            return fail(`the step list of stage '${stage}' for entry mode '${mode}' comes out empty`);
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
