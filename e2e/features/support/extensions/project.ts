// The project a case runs on: its named config and its files, as its first steps give them
// (`createExtension`: `./vitest.ts` and `./storybook.ts` extend it).
import { createExtension } from "@lotun/vitest-cucumber";
import * as configs from "../../../cases/configs.ts";
import type { Config } from "../../../types/cases.ts";
import type { ProjectWorld } from "../../../types/worlds.ts";
import { fileTextOf } from "../../../utils/gherkin.ts";
import { defaultLinksOf } from "../defaultLinks.ts";

export const project = createExtension((eb) =>
  eb
    .world((): ProjectWorld => ({
      config: undefined,
      files: {},
      added: {},
      defaultLinks: false,
    }))
    .define(({ Given, Before }) => {
      // In a Storybook mode, whether the case gets the default links: from its definition, not a step.
      Before(async ({ world, scenario }) => {
        world.defaultLinks = await defaultLinksOf(
          scenario.gherkinDocument,
          scenario.pickle,
        );
      });

      Given("the config {string}", ({ world }, name) => {
        const config = (configs as Record<string, Config>)[name];
        if (!config) {
          throw new Error(`no config "${name}" in e2e/cases/configs.ts`);
        }
        world.config = config;
      });

      Given("the file {string}:", ({ world, step }, file) => {
        world.files[file] = fileTextOf(step.docString?.content);
      });

      Given(
        "the file {string}, added once Vitest is running:",
        ({ world, step }, file) => {
          world.added[file] = fileTextOf(step.docString?.content);
        },
      );
    }),
);
