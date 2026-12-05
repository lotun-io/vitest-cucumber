// The checks a case's `expect` lists, each a kind of its own (its function, the step the
// generator writes for it, the step's definition): a new kind a file here, its steps defined in
// `defineChecks`.
import type { E2ESupport } from "../../features/support/world.ts";
import { defineCoverage } from "./coverage.ts";
import { defineFileError } from "./fileError.ts";
import { defineListed } from "./listed.ts";
import { defineOutput } from "./output.ts";
import { defineStarted } from "./started.ts";
import { defineTestError } from "./testError.ts";
import { defineTests } from "./tests.ts";
import { defineWritten } from "./written.ts";

export { coverage } from "./coverage.ts";
export { fileError } from "./fileError.ts";
export { listed, type ListedExpected } from "./listed.ts";
export { output, outputWithout } from "./output.ts";
export { startError } from "./started.ts";
export { testError, testErrors } from "./testError.ts";
export { tests, type TestExpected } from "./tests.ts";
export { written } from "./written.ts";

/** Every check's steps, on the e2e steps' API (`../../steps/run.ts`). */
export const defineChecks = (api: E2ESupport) => {
  defineTests(api);
  defineTestError(api);
  defineFileError(api);
  defineListed(api);
  defineOutput(api);
  defineWritten(api);
  defineStarted(api);
  defineCoverage(api);
};
