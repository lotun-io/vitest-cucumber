// The shop (`app/`) served by Vite while the tests run, its address given to the workers
// (`inject("appUrl")`): Vitest's `globalSetup`, once per run, in Vitest's own process.
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import type { TestProject } from "vitest/node";

export default async (project: TestProject) => {
  const server = await createServer({
    root: fileURLToPath(new URL(".", import.meta.url)),
    configFile: false,
    logLevel: "warn",
  });
  await server.listen();
  project.provide("appUrl", server.resolvedUrls?.local[0] ?? "");
  return () => server.close();
};

declare module "vitest" {
  export interface ProvidedContext {
    appUrl: string;
  }
}
