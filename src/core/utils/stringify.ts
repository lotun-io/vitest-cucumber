// A value as JSON in a module's code: U+2028 and U+2029 escaped (V8 counts them as line ends, which
// would move the module's lines off the feature file's).

export const stringify = (value: unknown) =>
  JSON.stringify(value).replaceAll(" ", "\\u2028").replaceAll(" ", "\\u2029");
