// A copy of a run's data for the user's code: a pickle, a document, a result, all JSON's own kinds (a
// host sends them to its worker as JSON). User code may write to its copy, the runtime reads its own.
// By JSON, not `structuredClone`: in a `vm` context (Vitest's `vmThreads` and `vmForks`) that one makes
// Node's own context's objects, so an `instanceof Array` is false there and Vitest's `toStrictEqual`
// fails. Anywhere.

/** A copy of `value`, of this realm's objects. */
export const jsonCopy = <Value extends object>(value: Value): Value =>
  JSON.parse(JSON.stringify(value)) as Value;
