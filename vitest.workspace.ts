import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    extends: "./vitest.config.ts",
    test: {
      name: "server",
      environment: "node",
      include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
      coverage: {
        provider: "v8",
        reporter: ["text", "lcov", "html"],
        include: ["server/**/*.ts"],
        exclude: ["server/**/*.test.ts", "server/**/*.spec.ts"],
      },
    },
  },
  {
    extends: "./vitest.config.ts",
    test: {
      name: "client",
      environment: "jsdom",
      globals: true,
      include: ["client/**/*.test.ts", "client/**/*.test.tsx"],
      setupFiles: ["client/src/test/setup.ts"],
      esbuild: {
        jsx: "automatic",
        jsxImportSource: "react",
      },
    },
  },
]);
