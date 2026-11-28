// JSON as main writes it into a module's code (a feature's test module, its stories module, the
// preview's modules, a failed plan's error): `JSON.stringify`'s, with U+2028 and U+2029 escaped.
// JSON leaves them as they are and JavaScript takes them in a string, but V8 counts each as a
// line's end as it numbers a module's lines (a stack's, a test's location): one in a feature
// file's text would move every later call of its module a line down. Escaped, the value is the same.

/**
 * `value` as JSON for a module's code (`space` as `JSON.stringify`'s). Named after
 * `@rollup/pluginutils`' own `stringify` (its `dataToEsm`'s, Vite's JSON import), which escapes
 * them the same way; neither package exports it.
 */
export const stringify = (value: unknown, space?: number) =>
  JSON.stringify(value, null, space)
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
