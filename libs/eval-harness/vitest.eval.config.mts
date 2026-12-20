import { defineConfig } from "vitest/config";

// The eval target. Only this configuration collects trial files (`*.eval.ts`). Its file name
// matches neither the root project list (`libs/*/vitest.config.mts`) nor ordinary discovery, so a
// root `vitest run` never starts a trial.
export default defineConfig({
    root: import.meta.dirname,
    cacheDir: "../../node_modules/.vite/libs/eval-harness-eval",
    test: {
        name: "eval-harness-eval",
        watch: false,
        globals: true,
        environment: "node",
        testTimeout: 900000,
        hookTimeout: 60000,
        include: ["src/**/*.eval.ts"],
        globalSetup: ["./src/eval-global-setup.ts"],
        reporters: ["default"],
    },
});
