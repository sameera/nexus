import * as fs from "node:fs";
import * as path from "node:path";

export interface TrialPrograms {
    fakeGhDir: string;
    shimDir: string;
}

function writeExecutable(file: string, body: string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body, { mode: 0o755 });
}

/**
 * Put the two programs the stage finds first on its path into the trial folder: a `gh` that never
 * contacts GitHub (#1289 gives it its recording and canned answers) and the `nexus` shim, which
 * runs the checkout's own command from source instead of any installed release.
 */
export function writeTrialPrograms(trialDir: string, checkout: string): TrialPrograms {
    const fakeGhDir: string = path.join(trialDir, "bin", "fake-gh");
    const shimDir: string = path.join(trialDir, "bin", "shim");
    writeExecutable(path.join(fakeGhDir, "gh"), '#!/bin/sh\necho "fake gh: no canned answer for: gh $*" >&2\nexit 1\n');
    writeExecutable(
        path.join(shimDir, "nexus"),
        `#!/bin/sh\nexec "${path.join(checkout, "node_modules", ".bin", "tsx")}" "${path.join(checkout, "libs", "portable-tools", "src", "nexus-cli.ts")}" "$@"\n`,
    );
    return { fakeGhDir, shimDir };
}
