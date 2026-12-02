// Cucumber's compatibility kit, run on the runtime: the samples it leaves out, and its known
// differences from native cucumber, each with why.

/**
 * Samples left out, with why: cucumber-js leaves out the first three too (its `cck_spec.ts`), their
 * support code written for the kit's reference implementation's own API.
 */
export const leftOut: Record<string, string> = {
  "pending-exception":
    "cucumber signals pending by a return value, not an exception",
  "skipped-exception":
    "cucumber signals skipped by a return value, not an exception",
  "test-run-exception":
    "its `--error` argument is the reference implementation's (cucumber has none)",
  "multiple-features-reversed":
    "its `--order reverse` is the reference implementation's (cucumber 13.3's orders: `defined`, `random`)",
};

/**
 * Known differences, by sample, with why: the sample's test expects its comparison to fail (it
 * passes while it differs, and fails once it doesn't: then remove it here).
 */
export const knownDifferences: Record<string, string> = {};
