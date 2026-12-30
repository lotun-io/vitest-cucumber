// A thrown value as the plugin shows it: the runtime's error (`RuntimeError`) the plugin's, the
// prefix on its top error only; anything else (the user's own errors, which pass the same way) as
// it is. The user's mistake keeps its frames (the call's: the top line made again for the new
// message, `pluginError`); a bug of the runtime's the plugin's error asking to report it, its cause the runtime's as a plain
// error (its own frames are where it broke; no `kind`, which Vitest would print). Anywhere.
import { RuntimeError } from "@lotun/cucumber-runtime";
import { pluginError } from "../../utils/errors.ts";

/** `value` as the plugin shows it: the runtime's error the plugin's, anything else itself. */
export const shownError = <Value>(value: Value): Value | Error => {
  if (!(value instanceof RuntimeError) || value.kind === "timeout") {
    return value;
  }
  const { kind, message, cause, stack = "" } = value;
  if (kind === "user") {
    return pluginError(message, { cause, stack });
  }
  const bug = new Error(message, cause === undefined ? undefined : { cause });
  return pluginError("an internal error", {
    internal: true,
    cause: Object.assign(bug, { stack }),
    stack: "",
  });
};
