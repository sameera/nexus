import * as path from "node:path";

/** The one credential a trial accepts (D13): an API key, never a subscription login token. */
export const CREDENTIAL_VAR = "ANTHROPIC_API_KEY";

export class MissingCredentialError extends Error {
    constructor() {
        super(`A trial needs ${CREDENTIAL_VAR} set to an API key. Set it for the eval run; a subscription login token is not accepted.`);
        this.name = "MissingCredentialError";
    }
}

/** The credential value, or a refusal that names the missing variable. */
export function requireCredential(env: Record<string, string | undefined>): string {
    const value: string | undefined = env[CREDENTIAL_VAR];
    if (value === undefined || value.trim() === "") {
        throw new MissingCredentialError();
    }
    return value;
}

export interface TrialEnvInput {
    home: string;
    config: string;
    fakeGhDir: string;
    shimDir: string;
    apiKey: string;
}

const SYSTEM_DIRS: string[] = ["/usr/local/bin", "/usr/bin", "/bin"];

/**
 * The environment the stage's whole process tree sees, built from a short list. Nothing is
 * copied from the maintainer's shell. No GitHub credential and no `gh` configuration is passed.
 */
export function buildTrialEnv(input: TrialEnvInput): Record<string, string> {
    return {
        HOME: input.home,
        CLAUDE_CONFIG_DIR: input.config,
        PATH: [input.fakeGhDir, input.shimDir, path.dirname(process.execPath), ...SYSTEM_DIRS].join(path.delimiter),
        [CREDENTIAL_VAR]: input.apiKey,
    };
}
