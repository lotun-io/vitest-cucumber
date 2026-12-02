// Why cucumber refuses a cucumber expression, in a line: its error's reason (the line after its
// pointer, `^`), as the runtime's message quotes it (`../runner/supportCode.ts`). The rest of
// cucumber's message quotes the expression as it was compiled, which a host may have rewritten:
// not what the user wrote. Anywhere.

/** `error`'s reason (cucumber-expressions' `CucumberExpressionError`), else its first line. */
export const cucumberExpressionReason = (error: unknown) => {
  const lines = (error instanceof Error ? error.message : String(error)).split(
    "\n",
  );
  const pointer = lines.findIndex((line) => /^\s*\^/.test(line));
  return (pointer === -1 ? undefined : lines[pointer + 1]) ?? lines[0] ?? "";
};
