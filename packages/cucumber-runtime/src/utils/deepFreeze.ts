// Cucumber's data as the user's code gets it: the very objects the runtime reads, so frozen, with
// everything in them. All JSON's own kinds (a pickle, a document, a step's result): no cycle, no class.
// Never what's the user's own (a World, an error). Anywhere.

/** `value`, it and everything in it frozen: writing to it is a `TypeError` where it's written. */
export const deepFreeze = <Value extends object>(value: Value): Value => {
  for (const member of Object.values(value) as unknown[]) {
    if (typeof member === "object" && member !== null) {
      deepFreeze(member);
    }
  }
  return Object.freeze(value);
};
