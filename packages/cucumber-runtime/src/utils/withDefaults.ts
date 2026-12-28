// A host's options over their defaults: one given as `undefined` counts as not given (a host passes
// its own setting on, which its user never set: a spread would lose the default). `0`, `false` and
// `null` are given. Anywhere.

/** `defaults`, each replaced by `given`'s, if that has one. */
export const withDefaults = <T extends object>(
  defaults: T,
  given: Partial<T> = {},
): T => ({
  ...defaults,
  ...Object.fromEntries(
    Object.entries(given).filter(([, value]) => value !== undefined),
  ),
});
