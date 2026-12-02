// The package's tests, in Node: its unit tests (the environment's pieces too: they need no page), and
// cucumber's compatibility kit run on the runtime (`compatibility/`).
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/__tests__/**/*.test.ts"],
        },
      },
      {
        // The kit's samples import its reference implementation, `@cucumber/fake-cucumber`: the
        // kit's recorder instead (`compatibility/fakeCucumber.ts`). The samples are a package's
        // files: inlined, Vite transforms them, so the alias applies (Node would load them itself).
        resolve: {
          alias: [
            {
              find: /^@cucumber\/fake-cucumber$/,
              replacement: path.resolve(
                import.meta.dirname,
                "compatibility/fakeCucumber.ts",
              ),
            },
          ],
        },
        test: {
          name: "compatibility",
          environment: "node",
          include: ["compatibility/**/*.test.ts"],
          server: { deps: { inline: [/@cucumber\/compatibility-kit/] } },
          testTimeout: 30_000,
        },
      },
    ],
  },
});
