// Native cucumber's run of a sample: its messages, what the runtime's are compared with. Run once
// per cucumber and kit version, then read from a cache (the package's `tmp/compatibility/`, which
// git ignores): the run spawns cucumber's command line, about a second a sample.
//
// The run is in a folder of its own: the sample's feature files in `features/`, its support code in
// `features/steps/`, rewritten for cucumber (its import and `ParameterType` cucumber's, the files it
// reads the kit's own, no syntax Node can't strip), with its `--retry`.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { filesOf, kitVersion, retryOf } from "./samples.ts";

const require = createRequire(import.meta.url);

/** Cucumber's command line, and its version. */
const cucumberPackage = path.dirname(
  require.resolve("@cucumber/cucumber/package.json"),
);
const cucumberVersion = (
  require("@cucumber/cucumber/package.json") as { version: string }
).version;

/** The cache of native runs: one folder per cucumber and kit version. */
const cacheRoot = path.resolve(import.meta.dirname, "../tmp/compatibility");
const cache = path.join(
  cacheRoot,
  `cucumber-${cucumberVersion}-kit-${kitVersion}`,
);
/**
 * Where a run's files are while it runs: inside the package, so its support code's import of
 * cucumber finds the package's (Node resolves from the importing file's folder up), and not under
 * `node_modules` (Node strips no types there).
 */
const runs = path.join(cacheRoot, "runs");

/**
 * A constructor's parameter properties (`constructor(public readonly from: string) {}`) as fields
 * and assignments: Node strips types, it doesn't transform them (`parameter-types`'s `Flight`). On
 * as many lines as it replaces (the rest on its first, then empty ones): the definitions below keep
 * their lines, as the runtime, which loads the kit's file as it is, reports them.
 */
const withoutParameterProperties = (code: string) =>
  code.replaceAll(
    /constructor\(([^)]*\b(?:public|private|protected|readonly)\b[^)]*)\)\s*\{\}/g,
    (whole: string, parameters: string) => {
      const names = [
        ...parameters.matchAll(
          /(?:public|private|protected|readonly)\s+(?:readonly\s+)?(\w+)\s*:\s*([^,]+)/g,
        ),
      ].map(([, name = "", type = ""]) => ({ name, type: type.trim() }));
      const replaced = [
        ...names.map(({ name, type }) => `readonly ${name}: ${type};`),
        `constructor(${names.map(({ name, type }) => `${name}: ${type}`).join(", ")}) {`,
        ...names.map(({ name }) => `this.${name} = ${name};`),
        "}",
      ].join(" ");
      return replaced + "\n".repeat(whole.split("\n").length - 1);
    },
  );

/**
 * A sample's support code for cucumber: its import and `ParameterType` cucumber's, the files it
 * reads the kit's (`folder`). An import of fake-cucumber the rewrite missed fails here.
 */
const forCucumber = (code: string, file: string, folder: string) => {
  const rewritten = withoutParameterProperties(code)
    .replaceAll("'@cucumber/fake-cucumber'", "'@cucumber/cucumber'")
    .replaceAll(/\bParameterType\b/g, "defineParameterType")
    .replaceAll("${import.meta.dirname}", folder.replaceAll("\\", "/"));
  if (rewritten.includes("fake-cucumber")) {
    throw new Error(`${file}: an import of fake-cucumber left`);
  }
  return rewritten;
};

/** This process's environment without Vitest's own variables (a shell's command has none). */
const shellEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("VITEST") && name !== "NODE_ENV",
    ),
  );

/** Runs cucumber's command line in `cwd`: its exit code and its output. */
const runCucumber = (args: string[], cwd: string) =>
  new Promise<{ exitCode: number; output: string }>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(cucumberPackage, "bin/cucumber.js"), ...args],
      { cwd, env: { ...shellEnv(), FORCE_COLOR: "0", NO_COLOR: "1", CI: "" } },
    );
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ exitCode: code ?? 1, output });
    });
  });

/** Native cucumber's run of `sample`: its exit code and its messages (cached). */
export const nativeRun = async (
  sample: string,
): Promise<{ exitCode: number; messages: object[] }> => {
  const cached = path.join(cache, `${sample}.json`);
  const read = await readFile(cached, "utf8").catch(() => undefined);
  if (read !== undefined) {
    return JSON.parse(read) as { exitCode: number; messages: object[] };
  }
  const { folder, features, support } = filesOf(sample);
  await mkdir(runs, { recursive: true });
  const cwd = await mkdtemp(path.join(runs, `${sample}-`));
  try {
    await mkdir(path.join(cwd, "features/steps"), { recursive: true });
    for (const { name, content } of features) {
      await writeFile(path.join(cwd, "features", name), content);
    }
    for (const file of support) {
      const code = await readFile(file, "utf8");
      await writeFile(
        path.join(cwd, "features/steps", path.basename(file)),
        forCucumber(code, file, folder),
      );
    }
    const retry = retryOf(sample);
    const { exitCode, output } = await runCucumber(
      [
        "features/*.feature",
        "features/*.feature.md",
        "--import",
        "features/steps/**/*.ts",
        "--format",
        "message:native.ndjson",
        ...(retry ? ["--retry", String(retry)] : []),
      ],
      cwd,
    );
    const ndjson = await readFile(
      path.join(cwd, "native.ndjson"),
      "utf8",
    ).catch(() => {
      throw new Error(`Native cucumber didn't run ${sample}:\n${output}`);
    });
    const run = {
      exitCode,
      messages: ndjson
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as object),
    };
    await mkdir(cache, { recursive: true });
    await writeFile(cached, JSON.stringify(run));
    return run;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
};
