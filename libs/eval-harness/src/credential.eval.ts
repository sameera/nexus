import { describe, expect, it } from "vitest";
import { requireCredential } from "./trial-env";

describe("the eval target", () => {
    it("runs with a subscription token or an API key set", () => {
        expect(requireCredential(process.env).value.length).toBeGreaterThan(0);
    });
});
