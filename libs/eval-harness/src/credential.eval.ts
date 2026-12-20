import { describe, expect, it } from "vitest";
import { requireCredential } from "./trial-env";

describe("the eval target", () => {
    it("runs with an API key set", () => {
        expect(requireCredential(process.env).length).toBeGreaterThan(0);
    });
});
