// Why Node couldn't read a file, as the addon's messages quote it: its message without the path
// it names at its end (`ENOENT: no such file or directory, open '/abs/a.feature'`: absolute, the
// error's place says which file). A feature file's (`../stories/featurePlan.ts`), a support file's
// (`../stories/supportSteps.ts`). Main only.

/** `error`'s reason, its path left out. */
export const fileErrorReason = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(
    /, \w+ '[^']*'$/,
    "",
  );
