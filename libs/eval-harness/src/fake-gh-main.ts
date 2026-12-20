import * as fs from "node:fs";
import { answerCall, namesStdinBody, type FakeGhConfig } from "./fake-gh.js";

/** The `gh` on a trial's path: `fake-gh-main <config-file> <gh arguments...>`. Never contacts GitHub. */
const [configFile, ...args] = process.argv.slice(2);
const config: FakeGhConfig = JSON.parse(fs.readFileSync(configFile, "utf8")) as FakeGhConfig;
const input: string | undefined = namesStdinBody(args) ? fs.readFileSync(0, "utf8") : undefined;
const answer = answerCall(config, { args, cwd: process.cwd(), ...(input !== undefined ? { input } : {}) });
process.stdout.write(answer.stdout);
process.stderr.write(answer.stderr);
process.exitCode = answer.status;
