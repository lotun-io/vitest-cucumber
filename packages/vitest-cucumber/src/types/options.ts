// The plugin's options, as `cucumber()` is given them (`../config.ts`), and with every one set
// (`Configuration`: main sets them, `../core/plugin/options.ts`). Anywhere.

/** A JSON value (`worldParameters` are taken through JSON). */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface CucumberOptions {
  /** The support code: globs of files or folders, from the project's root, in order; `!` leaves files out. */
  import: string[];
  /** Matches the steps without running them (cucumber's `dryRun`). Default: `false`. */
  dryRun?: boolean;
  /** Full stacks in errors (cucumber's `backtrace`). Default: `false`. */
  backtrace?: boolean;
  /** The feature files' default Gherkin language. Default: `"en"`. */
  language?: string;
  /** A pending step fails its scenario (cucumber's `strict`). Default: `true`. */
  strict?: boolean;
  /** The run's parameters, which each `.context()` maker gets as `parameters`. Default: `{}`. */
  worldParameters?: { [key: string]: JsonValue };
}

/** The plugin's options, every one set. */
export type Configuration = Required<CucumberOptions>;
