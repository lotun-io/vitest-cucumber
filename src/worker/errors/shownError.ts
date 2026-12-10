// A thrown value as the plugin shows it: the runtime's error (`runtimeErrorKind`) the plugin's, the
// prefix on its top error only; anything else (the user's own errors, which pass the same way) as
// it is. The user's mistake keeps its shape: one error its frames (the call's: the top line made
// again for the new message, `pluginError`), a list its members (the same objects); a bug of the
// runtime's the plugin's error asking to report it, the runtime's error its cause (left as it is:
// its own frames are where it broke). Anywhere.
import { runtimeErrorKind } from "@lotun/cucumber-runtime";
import { pluginError, pluginErrors } from "../../utils/errors.ts";

/** `value` as the plugin shows it: the runtime's error the plugin's, anything else itself. */
export const shownError = (value: unknown) => {
  const kind = runtimeErrorKind(value);
  if (kind === "internal") {
    return pluginError("an internal error", {
      internal: true,
      cause: value,
      stack: "",
    });
  }
  if (kind === "user") {
    const { message, cause, stack = "" } = value as Error;
    return value instanceof AggregateError
      ? pluginErrors(message, value.errors as Error[], { cause })
      : pluginError(message, { cause, stack });
  }
  return value;
};
