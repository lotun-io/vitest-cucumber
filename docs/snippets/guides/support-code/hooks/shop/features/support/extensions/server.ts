import { createExtension } from "@lotun/vitest-cucumber";
import { type Server, startServer } from "../../../src/server.ts";

export const server = createExtension((eb) =>
  eb
    .context((): { server?: Server } => ({}))
    .define(({ BeforeAll, AfterAll }) => {
      BeforeAll(async ({ context }) => {
        context.server = await startServer();
      });

      AfterAll(async ({ context }) => {
        await context.server?.close();
      });
    }),
);
