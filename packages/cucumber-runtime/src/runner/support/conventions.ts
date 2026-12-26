// Each convention's rules by its name (`SupportCall["convention"]`), among the caller's
// (`createRuntime`'s `conventions`, taken as given: the runtime has none of its own, a preset's
// the caller's to take, `../../presets/presets.ts`). A name the caller gave no rules is the runtime's
// error. Anywhere.
import type { ConventionRules, Conventions } from "../../types/convention.ts";
import { RuntimeError } from "../../utils/errors.ts";

/** A convention's rules by its name, among `conventions`; a name that's none, the error. */
export const conventionRules =
  (conventions: Conventions) =>
  (convention: string): ConventionRules => {
    const found = Object.hasOwn(conventions, convention)
      ? conventions[convention]
      : undefined;
    if (!found) {
      throw new RuntimeError(`no convention "${convention}"`, {
        kind: "internal",
      });
    }
    return found;
  };
