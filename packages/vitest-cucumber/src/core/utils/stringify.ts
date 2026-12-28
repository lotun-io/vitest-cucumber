// A value as JSON in a module's code: U+2028 and U+2029 escaped (V8 counts them as line ends, which
// would move the module's lines off the feature file's). Main only.

export const stringify = (value: unknown) =>
  JSON.stringify(value).replaceAll(" ", "\\u2028").replaceAll(" ", "\\u2029");

/**
 * A large value in a module's code (a feature: its Gherkin and pickles), parsed as the module runs:
 * V8 reads a string through `JSON.parse` faster than the same data written as an object literal.
 */
export const parsedJson = (value: unknown) =>
  `JSON.parse(${stringify(JSON.stringify(value))})`;
