// A timeout's cause: the kind of definition that was still running as it fired (the runtime's
// `currentDefinition()`'s `kind`: `Step`, `Before`, `ParameterType`, `World`, `Context`, …), so a
// timeout says what hung, Vitest's message untouched (the user's call, 2026-12-18); a sentence of
// the plugin's, its prefix first (`../../utils/errors.ts`' `pluginMessage`). Set on Vitest's
// `TestTimeoutError` (`./timeoutFrames.ts`) and on the plugin's own `HookTimeoutError`
// (`./runHookTimeouts.ts`). No frames of its own: the timeout's are the definition's. Vitest's
// hosts only.
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import { pluginMessage } from "../../utils/errors.ts";

/** The cause of a timeout that fired while `running` ran: its kind's definition, still running. */
export const timeoutCause = (running: CurrentDefinition) => {
  const cause = new Error(
    pluginMessage(`${running.kind} definition was still running`),
  );
  cause.stack = `Error: ${cause.message}`;
  // Firefox's: Vitest's printer makes a frame of them where the stack has none.
  for (const place of ["fileName", "lineNumber", "columnNumber"]) {
    Reflect.deleteProperty(cause, place);
  }
  return cause;
};
