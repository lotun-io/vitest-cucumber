// The e2e suite's support (its feature files generated from the cases: `../../utils/generate.ts`): its
// steps are its extensions' (`./extensions/`), a case's project, Vitest run on it, Storybook's UI on it.
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybook } from "./extensions/storybook.ts";
import { vitest } from "./extensions/vitest.ts";

defineSupport((sb) => sb.extend({ vitest, storybook }));
