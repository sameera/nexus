/**
 * The suite command, outside the test framework: `pnpm eval:suite <suite>` runs a suite,
 * `--continue <run folder>` finishes an incomplete run, `--report <run folder>` prints one.
 * `--write-baseline` joins a complete run of each suite into the committed baseline, `--baseline`
 * prints it, and `--compare` compares a later run with it. None of these three starts a trial.
 */
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { baselineFileIn, readBaseline, writeBaseline } from "./baseline.js";
import { renderBaseline, renderComparison } from "./baseline-render.js";
import { compareWithBaseline } from "./compare.js";
import { renderResult } from "./suite-render.js";
import { continueSuite, readSuiteResult, runSuite, type SuiteOptions, type SuiteRun, type TrialEntry } from "./suite-run.js";

const USAGE = [
    "usage: pnpm eval:suite <regression|target>",
    "       pnpm eval:suite --continue <run folder>",
    "       pnpm eval:suite --report <run folder>",
    "       pnpm eval:suite --write-baseline <regression run folder> <target run folder>",
    "       pnpm eval:suite --baseline",
    "       pnpm eval:suite --compare <run folder>",
].join("\n");

/** How many run folders each flag takes. */
const FOLDERS: Record<string, number> = { "--continue": 1, "--report": 1, "--write-baseline": 2, "--baseline": 0, "--compare": 1 };

export type CommandOptions = SuiteOptions & {
    out: (line: string) => void;
    /** Where the baseline is kept. Defaults to its place beside the harness in the checkout. */
    baselineFile?: string;
};

/** The three uses of the baseline; undefined when the arguments ask for something else. */
function baselineCommand([flag, dir, other]: string[], file: string): string | undefined {
    switch (flag) {
        case "--write-baseline":
            writeBaseline(file, [readSuiteResult(dir), readSuiteResult(other)]);
            return `baseline written to ${file}. Print it with: pnpm eval:suite --baseline`;
        case "--baseline":
            return renderBaseline(readBaseline(file));
        case "--compare":
            return renderComparison(compareWithBaseline(readBaseline(file), readSuiteResult(dir)));
        default:
            return undefined;
    }
}

/** Exit code: 0 for a complete result or a finished baseline command, 2 for an incomplete result, 1 for a refusal. */
export async function main(argv: string[], opts: CommandOptions): Promise<number> {
    const [first, dir] = argv;
    const folders: number = first !== undefined && Object.hasOwn(FOLDERS, first) ? FOLDERS[first] : 0;
    if (first === undefined || argv.length !== folders + 1) {
        opts.out(USAGE);
        return 1;
    }
    const options: SuiteOptions = {
        ...opts,
        onTrial: (entry: TrialEntry, runDir: string): void => {
            opts.out(`${entry.task} trial ${entry.trial}: ${entry.verdict}`);
            opts.onTrial?.(entry, runDir);
        },
    };
    try {
        const printed: string | undefined = baselineCommand(argv, opts.baselineFile ?? baselineFileIn(opts.checkout));
        if (printed !== undefined) {
            opts.out(printed);
            return 0;
        }
        const run: SuiteRun =
            first === "--report" ? { runDir: dir, result: readSuiteResult(dir) } : first === "--continue" ? await continueSuite(dir, options) : await runSuite(first, options);
        opts.out(renderResult(run.result, run.runDir));
        return run.result.complete ? 0 : 2;
    } catch (error) {
        opts.out(error instanceof Error ? error.message : String(error));
        return 1;
    }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const checkout: string = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
    void main(process.argv.slice(2), { checkout, env: process.env, out: (line: string) => console.log(line) }).then((code: number) => {
        process.exitCode = code;
    });
}
