import { requireCredential } from "./trial-env.js";

/** The eval target refuses to start without the credential, and names it. */
export default function setup(): void {
    requireCredential(process.env);
}
