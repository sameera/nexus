/**
 * The suite command, outside the test framework: `pnpm eval:suite <suite>` runs a suite,
 * `--continue <run folder>` finishes an incomplete run, `--report <run folder>` prints one.
 */
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { renderResult } from "./suite-render.js";
import { continueSuite, readSuiteResult, runSuite, type SuiteOptions, type SuiteRun, type TrialEntry } from "./suite-run.js";

const USAGE = "usage: pnpm eval:suite <regression|target> | --continue <run folder> | --report <run folder>";

export type CommandOptions = SuiteOptions & { out: (line: string) => void };

/** Exit code: 0 for a complete result, 2 for an incomplete one, 1 for a refusal. */
export async function main(argv: string[], opts: CommandOptions): Promise<number> {
    const [first, dir] = argv;
    const flag: boolean = first === "--continue" || first === "--report";
    if (first === undefined || argv.length !== (flag ? 2 : 1)) {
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
