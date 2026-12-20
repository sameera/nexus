import * as path from "node:path";

/** The subscription token a trial runs on (D13), created once with `claude setup-token`. */
export const SUBSCRIPTION_TOKEN_VAR = "CLAUDE_CODE_OAUTH_TOKEN";

/** The API key a trial accepts instead, when no subscription token is set (D13). */
export const API_KEY_VAR = "ANTHROPIC_API_KEY";

/** The accepted credential variables, the preferred one first. */
const CREDENTIAL_VARS: string[] = [SUBSCRIPTION_TOKEN_VAR, API_KEY_VAR];

/** The one credential a trial passes on: the variable it came from and its value. */
export interface TrialCredential {
    name: string;
    value: string;
}

export class MissingCredentialError extends Error {
    constructor() {
        super(
            `A trial needs a credential: set ${SUBSCRIPTION_TOKEN_VAR} to a subscription token (create one with \`claude setup-token\`), ` +
                `or set ${API_KEY_VAR} to an API key. Neither is set.`,
        );
        this.name = "MissingCredentialError";
    }
}

/**
 * The trial's one credential: the subscription token when set, else the API key. Refuses, naming
 * both variables, when neither is set. The maintainer's login file is never read.
 */
export function requireCredential(env: Record<string, string | undefined>): TrialCredential {
    for (const name of CREDENTIAL_VARS) {
        const value: string | undefined = env[name];
        if (value !== undefined && value.trim() !== "") {
            return { name, value };
        }
    }
    throw new MissingCredentialError();
}

export interface TrialEnvInput {
    home: string;
    config: string;
    fakeGhDir: string;
    shimDir: string;
    credential: TrialCredential;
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
        [input.credential.name]: input.credential.value,
    };
}
