// The plugin's options, each with its value: cucumber's default where none is given (its
// `DEFAULT_CONFIGURATION`, for the options the plugin has), but `import`, which must be given.
// An empty `import` entry (`""`, an environment variable not set) is left out: globbed as a folder,
// it would be the disk's root. Anything else given is ignored; no options file is read. Throws as
// the plugin is made for an `import` that isn't a list of globs and a `language` Gherkin doesn't
// have. Main only.
import { dialects } from "@cucumber/gherkin";
import type { Configuration, CucumberOptions } from "../../types/options.ts";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";

/**
 * `options` (as a config gives them, whatever their type says) with cucumber's defaults. The
 * `import` globs as they're globbed: on Windows each `\` a `/` (tinyglobby reads `\` as an
 * escape), as cucumber reads them; elsewhere as written.
 */
export const configurationOf = (
  options: Partial<CucumberOptions> = {},
  platform: NodeJS.Platform = process.platform,
): Configuration => {
  const globs: unknown = Array.isArray(options.import)
    ? options.import.filter(Boolean)
    : options.import;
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
  return {
    import: platform === "win32" ? globs.map(slash) : [...globs],
    dryRun: options.dryRun ?? false,
    backtrace: options.backtrace ?? false,
    language,
    strict: options.strict ?? true,
    // As the `.context()` makers get them: through JSON, as cucumber takes them.
    worldParameters: JSON.parse(
      JSON.stringify(options.worldParameters ?? {}),
    ) as Configuration["worldParameters"],
  };
};
