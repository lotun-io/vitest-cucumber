// What a failing module (`../../core/feature/failingModule.ts`) calls: its test file fails with
// main's error, made again (`../errors/failedModule.ts`).
//
// Thrown in a `describe`'s body, which the runner takes as the file's own error in a worker and in a
// page alike. Thrown as the module is imported, Vitest's browser tester would wrap it ("Failed to
// import test file", ours its cause). Worker or page.
import { describe } from "vitest";
import type { PartData } from "../../types/errorData.ts";
import { failedWith } from "../errors/failedModule.ts";

/**
 * Fails the test file with the main error of data `data`: a suite whose body throws it. The suite's
 * name is never shown: no suite is made, its body throws first.
 */
export const failFeature = (data: PartData) => {
  describe("feature", () => {
    throw failedWith(data);
  });
};
