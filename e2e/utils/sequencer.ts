// The e2e run's order: by mode (as `modes` lists them), a mode's base-config files first, then its
// config files (`<mode>/config/…`), each config's together: a run's output reads by mode and config
// (each file its own process, `isolate`: its own nested Vitest, `../features/support/harness.ts`).
import path from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import { modes } from "./cases.ts";

const features = path.join(path.dirname(import.meta.dirname), "features");

/** Where `specification` sorts: its mode, base before config, its path. */
const keyOf = ({ moduleId }: TestSpecification) => {
  const [mode = "", ...rest] = path
    .relative(features, moduleId)
    .split(path.sep);
  const modeIndex = modes.indexOf(mode as (typeof modes)[number]);
  return [
    String(modeIndex === -1 ? modes.length : modeIndex).padStart(3, "0"),
    rest[0] === "config" ? "1" : "0",
    rest.join("/"),
  ].join(":");
};

export class E2ESequencer extends BaseSequencer {
  override sort(specifications: TestSpecification[]) {
    return Promise.resolve(
      [...specifications].sort((a, b) => keyOf(a).localeCompare(keyOf(b))),
    );
  }
}
