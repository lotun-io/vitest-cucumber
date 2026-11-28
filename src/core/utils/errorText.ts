// An error as text, for a log that prints text only (Vite's logger: `storybook dev`'s watch
// errors, `../storybook/preset/devWatch.ts`): its stack (its message alone if it has none, as the
// plugin's quiet errors), then each cause the same way, as Vitest prints them (`Caused by: …`).

/** One error's own text: its stack, else its name and message; a thrown value that isn't one: its text. */
const ownText = (error: unknown) =>
  error instanceof Error
    ? error.stack || `${error.name}: ${error.message}`
    : String(error);

/** `error` as text, its causes after it (a cause seen before: not again). */
export const errorText = (error: unknown) => {
  const parts = [ownText(error)];
  const seen = new Set<unknown>([error]);
  for (
    let cause = error instanceof Error ? error.cause : undefined;
    cause !== undefined && !seen.has(cause);
    cause = cause instanceof Error ? cause.cause : undefined
  ) {
    seen.add(cause);
    parts.push(`Caused by: ${ownText(cause)}`);
  }
  return parts.join("\n");
};
