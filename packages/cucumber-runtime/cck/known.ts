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
 * Known differences, by sample in a convention (`<sample> (<convention>)`), with why: its test
 * expects its comparison to fail (it passes while it differs, and fails once it doesn't: then
 * remove it here).
 */
export const knownDifferences: Record<string, string> = {
  "hooks-named (@lotun/vitest-cucumber)":
    "`@lotun/vitest-cucumber` takes no hook `name` (a hook is told by its place): its hooks' messages have none",
};

/**
 * Samples in a convention compared with the kit's own expected messages (its reference
 * implementation's run, `<sample>.ndjson`) instead of native cucumber's, with why: exactly, any
 * difference fails.
 */
const noArityCheck =
  "`@lotun/vitest-cucumber` has no arity check: the sample's steps take fewer parameters than their expressions give, which native cucumber fails (`function has 0 arguments, should have 1`), and the kit's reference implementation, with no arity check either, runs";
export const againstKit: Record<string, string> = {
  "backgrounds (@lotun/vitest-cucumber)": noArityCheck,
  "multiple-features (@lotun/vitest-cucumber)": noArityCheck,
  "rules-backgrounds (@lotun/vitest-cucumber)": noArityCheck,
};
