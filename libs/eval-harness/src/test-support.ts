import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const CHECKOUT: string = path.resolve(import.meta.dirname, "../../..");

const made: string[] = [];

export function makeTmpDir(prefix: string): string {
    const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    made.push(dir);
    return dir;
}

export function cleanTmpDirs(): void {
    for (const dir of made.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/** A small deterministic generator, so a property run is repeatable. */
export function makeRng(seed: number): () => number {
    let state: number = seed >>> 0;
    return (): number => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}
