import { After } from "@lotun/vitest-cucumber";
import { cleanup } from "@testing-library/react";

// What a scenario rendered, unmounted before the next one renders its own.
After(() => {
  cleanup();
});
