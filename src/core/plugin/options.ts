// The plugin's options, each with its value: cucumber's default where none is given (its
// `DEFAULT_CONFIGURATION`, for the options the plugin has), but `import`, which must be given.
// Anything else given is ignored; no options file is read. Throws as the plugin is made for an
// `import` that isn't a list of globs, a `language` Gherkin doesn't have, and a `compatibility`
// entry the plugin doesn't know or that isn't installed (an optional peer: the plugin finds it as its
// workers import it).
import { dialects } from "@cucumber/gherkin";
import type { CucumberOptions } from "../../types/options.ts";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";

/** The plugin's options, every one set. */
export type Configuration = Required<CucumberOptions>;

/** The libraries `compatibility` may name. */
const compatibleLibraries = new Set(["@cucumber/cucumber"]);

/** Whether `library` is installed where the plugin finds it. */
const installed = (library: string) => {
  try {
    import.meta.resolve(library);
    return true;
  } catch {
    return false;
  }
};

/**
 * `options` (as a config gives them, whatever their type says) with cucumber's defaults. The
 * `import` globs as they're globbed: on Windows each `\` a `/` (tinyglobby reads `\` as an
 * escape), as cucumber reads them; elsewhere as written.
 */
export const configurationOf = (
  options: Partial<CucumberOptions> = {},
  platform: NodeJS.Platform = process.platform,
): Configuration => {
  const globs: unknown = options.import;
  if (
    !Array.isArray(globs) ||
    !globs.every((glob): glob is string => typeof glob === "string")
  ) {
    throw pluginError(
      globs === undefined
        ? `the "import" option is missing, give it your support code's globs`
        : `the "import" option should be an array of your support code's globs`,
    );
  }
  const language = options.language ?? "en";
  if (!Object.hasOwn(dialects, language)) {
    throw pluginError(
      `the "language" option "${language}" isn't a Gherkin language, use one of Gherkin's language codes`,
    );
  }
  const compatibility = options.compatibility ?? [];
  for (const library of compatibility as unknown[]) {
    if (typeof library !== "string" || !compatibleLibraries.has(library)) {
      throw pluginError(
        `the "compatibility" option can't name ${JSON.stringify(library)}, only "@cucumber/cucumber"`,
      );
    }
    if (!installed(library)) {
      throw pluginError(
        `the "compatibility" option names "${library}", which isn't installed: install it`,
      );
    }
  }
  return {
    import: platform === "win32" ? globs.map(slash) : [...globs],
    dryRun: options.dryRun ?? false,
    backtrace: options.backtrace ?? false,
    language,
    strict: options.strict ?? true,
    // As the Worlds get them: through JSON, as cucumber takes them.
    worldParameters: JSON.parse(
      JSON.stringify(options.worldParameters ?? {}),
    ) as Configuration["worldParameters"],
    compatibility,
  };
};
