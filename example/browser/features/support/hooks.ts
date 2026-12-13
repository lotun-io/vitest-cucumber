import { After } from "@lotun/vitest-cucumber";
import { cleanup } from "vitest-browser-react/pure";

// What a scenario rendered, unmounted before the next one renders its own.
After(async () => {
  await cleanup();
});
