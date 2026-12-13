import { defineConfig } from "vitest/config";

// Vitest 4 no longer reads vitest.workspace.ts. Without this list, a root `vitest run` (the
// committed test-command) runs every spec flat, ignoring each library's own config, such as
// portable-tools' longer testTimeout.
export default defineConfig({
    test: {
        projects: ["libs/*/vitest.config.mts"],
    },
});
