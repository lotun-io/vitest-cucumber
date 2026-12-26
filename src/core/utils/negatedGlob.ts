// A glob that leaves files out (`!old/**`), told from one that matches: tinyglobby's check, which it
// doesn't export (`processPatterns`): a leading `!`, but `!(`, an extglob (`!(a|b).ts`: any name but
// those). For the `import` option's globs (`../support/supportFiles.ts`), and the addon's, which
// writes them from another folder. Main only.

/** Whether `glob` leaves files out. */
export const isNegated = (glob: string) => glob[0] === "!" && glob[1] !== "(";

/**
 * `glob` with its path as `change` gives it, its leading `!`s kept in front (two bring files back in
 * tinyglobby after 0.2.17). A path that would then read otherwise (`!./(a|b)` made `!(a|b)`) is
 * written after a `./`.
 */
export const withGlobPath = (
  glob: string,
  change: (path: string) => string,
) => {
  const negation = /^(?:!(?!\())*/.exec(glob)?.[0] ?? "";
  const path = change(glob.slice(negation.length));
  const changed = `${negation}${path}`;
  return isNegated(changed) === isNegated(glob)
    ? changed
    : `${negation}./${path}`;
};
