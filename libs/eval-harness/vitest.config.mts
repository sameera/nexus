import { defineConfig } from "vitest/config";

export default defineConfig({
    root: import.meta.dirname,
    cacheDir: "../../node_modules/.vite/libs/eval-harness",
    test: {
        name: "eval-harness",
        watch: false,
        globals: true,
        environment: "node",
        // Specs start real subprocesses (git, tsx) to prove isolation without a model.
        testTimeout: 180000,
        include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}"],
        reporters: ["default"],
        coverage: {
            reportsDirectory: "./test-output/vitest/coverage",
            provider: "v8" as const,
        },
    },
});
