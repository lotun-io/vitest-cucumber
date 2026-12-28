// The run's options where a host gave none: cucumber's defaults (its `DEFAULT_CONFIGURATION`), the
// one place the runtime writes them (`createRuntime`'s default). Anywhere.
import type { RunOptions } from "../types/run.ts";

export const defaultRunOptions = {
  strict: true,
  dryRun: false,
  worldParameters: {},
} satisfies RunOptions;
