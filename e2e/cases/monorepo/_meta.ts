import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Every package of a monorepo is a Vitest project of its own, its config file its own: its support code\nand feature files its package's (the project's root), wherever Vitest runs from.",
  modes: ["node", "browser"],
});

/** A package's files: its step and its feature, named by the package. */
export const packageFiles = (name: string) => ({
  [`packages/${name}/features/steps.ts`]: `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step of package ${name}", () => {});
`,
  [`packages/${name}/features/${name}.feature`]: `
Feature: ${name.toUpperCase()}

  Scenario: In package ${name}
    Given a step of package ${name}
`,
});
