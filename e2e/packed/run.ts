// Runs the examples (`example/`) on the packed packages, installed by the package manager named:
// `node e2e/packed/run.ts <npm|yarn|bun>`. Each installs its own way: npm and Bun can give
// the plugin and its runtime a copy each of one package, what pnpm's install never shows. pnpm's own run is CI's `smoke` job. The tarballs are those in `tmp/packs/`
// (CI's `pack` job; by hand: `docs/content/developers/repository/dependencies.mdx`).
// `example/` is copied to a new folder outside the repository and installed there, all its packages
// in one `node_modules`: Node finds packages in every folder above, yarn refuses a project under a
// `package.json` naming pnpm. In the copy each `catalog:` is the catalog's version (npm has no
// catalogs, yarn and Bun keep theirs elsewhere), ours the tarballs. The folder is removed if all
// passes, kept and named if not. Main only, no test runs it: CI's `packed` jobs do.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  globSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

const repository = path.resolve(import.meta.dirname, "../..");
const packs = path.join(repository, "tmp/packs");

/** `packages/<name>`'s tarball, as a dependency's version. */
const tarball = (name: string) => {
  const found = globSync(`lotun-${name}-*.tgz`, { cwd: packs });
  const [file] = found;
  if (file === undefined || found.length > 1) {
    throw new Error(
      `${String(found.length)} tarballs of ${name} in ${packs}, one is needed: empty the folder, then pack the three packages there`,
    );
  }
  return `file:${path.join(packs, file)}`;
};

interface PackageManager {
  /** Its npm package, the newest version run (`npm exec`); npm itself has none. */
  from?: string;
  install: string[];
  /** `package.json`'s field for the version of a package only another one asks for. */
  overrides: "overrides" | "resolutions";
  env?: Record<string, string>;
}

const packageManagers: Record<string, PackageManager> = {
  npm: {
    install: ["npm", "install", "--no-audit", "--no-fund"],
    overrides: "overrides",
  },
  yarn: {
    from: "@yarnpkg/cli-dist",
    install: ["yarn", "install"],
    overrides: "resolutions",
    env: {
      // A `node_modules` folder, not Plug'n'Play.
      YARN_NODE_LINKER: "node-modules",
      // On in CI: the copy has no lockfile.
      YARN_ENABLE_IMMUTABLE_INSTALLS: "false",
    },
  },
  bun: {
    from: "bun",
    // One `node_modules`, as npm's: its other layout is pnpm's.
    install: ["bun", "install", "--linker", "hoisted"],
    overrides: "overrides",
  },
};

const [name = ""] = process.argv.slice(2);
const packageManager = packageManagers[name];
if (packageManager === undefined) {
  throw new Error(
    `node e2e/packed/run.ts <${Object.keys(packageManagers).join("|")}>, not "${name}"`,
  );
}

// The real path: macOS' temporary folder is a link.
const dir = mkdtempSync(
  path.join(realpathSync(os.tmpdir()), `packed-${name}-`),
);

for (
  let above = path.dirname(dir);
  above !== path.dirname(above);
  above = path.dirname(above)
) {
  for (const file of ["node_modules", "package.json"]) {
    if (existsSync(path.join(above, file))) {
      rmSync(dir, { recursive: true });
      throw new Error(
        `${path.join(above, file)} would be the examples' too: set TMPDIR to a folder with none above it`,
      );
    }
  }
}

// The examples as in git: no install of theirs, nothing they built.
const left = new Set(["node_modules", "dist", "storybook-static", ".vitest"]);
cpSync(path.join(repository, "example"), dir, {
  recursive: true,
  filter: (source) => !left.has(path.basename(source)),
});

/** Runs `command` in the copy, its output shown: whether it passed. */
const run = (command: string[], env: Record<string, string> = {}) => {
  console.log(`\n${name} $ ${command.join(" ")}`);
  const [file = "", ...args] = command;
  const { status, error } = spawnSync(file, args, {
    cwd: dir,
    env: { ...process.env, ...env },
    stdio: "inherit",
  });
  if (error !== undefined) {
    throw error;
  }
  return status === 0;
};

/** `command` of the npm package `from`, its newest version. */
const newest = (from: string, command: string[]) => [
  "npm",
  "exec",
  "--yes",
  `--package=${from}@latest`,
  "--",
  ...command,
];

/** A field of the examples' `pnpm-workspace.yaml`, as pnpm reads it. */
const workspaceField = (field: string): unknown => {
  const [file = "", ...args] = newest("pnpm", [
    "pnpm",
    "config",
    "get",
    "--location",
    "project",
    "--json",
    field,
  ]);
  const { stdout, stderr } = spawnSync(file, args, {
    cwd: dir,
    encoding: "utf8",
  });
  try {
    return JSON.parse(stdout);
  } catch (cause) {
    throw new Error(`pnpm gave no ${field}: ${stdout}${stderr}`, { cause });
  }
};

const runtime = { "@lotun/cucumber-runtime": tarball("cucumber-runtime") };
const versions: Record<string, string> = {
  ...(workspaceField("catalog") as Record<string, string>),
  ...runtime,
  "@lotun/storybook-cucumber": tarball("storybook-cucumber"),
  "@lotun/vitest-cucumber": tarball("vitest-cucumber"),
};
const workspaces = workspaceField("packages") as string[];

/** `dependencies`, each `catalog:` the version it stands for. */
const written = (dependencies: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries(dependencies).map(([dependency, version]) => [
      dependency,
      version === "catalog:" ? versions[dependency] : version,
    ]),
  );

for (const folder of [".", ...workspaces]) {
  const file = path.join(dir, folder, "package.json");
  const manifest = JSON.parse(readFileSync(file, "utf8")) as Record<
    "dependencies" | "devDependencies",
    Record<string, string> | undefined
  >;
  writeFileSync(
    file,
    JSON.stringify(
      {
        ...manifest,
        dependencies: written(manifest.dependencies),
        devDependencies: written(manifest.devDependencies),
        ...(folder === "." && {
          devDependencies: written({
            ...manifest.devDependencies,
            // Next to the plugin: npm and Bun then put the older `cucumber-expressions` it pins at
            // the top, and give the plugin and its runtime a copy each. From an example's own
            // `package.json` it doesn't get there.
            "@cucumber/cucumber": "catalog:",
          }),
          workspaces,
          [packageManager.overrides]: runtime,
        }),
      },
      null,
      2,
    ),
  );
}
rmSync(path.join(dir, "pnpm-workspace.yaml"));
rmSync(path.join(dir, "pnpm-lock.yaml"));

const { from, install, env } = packageManager;
const passed =
  run(from === undefined ? install : newest(from, install), env) &&
  run([
    process.execPath,
    "node_modules/playwright/cli.js",
    "install",
    "--only-shell",
    // The system's packages it needs too, where they can be installed without asking.
    ...(process.env.CI ? ["--with-deps"] : []),
    "chromium",
  ]) &&
  // Both, whatever the first says. npm runs the examples' own script, whoever installed them.
  [
    run(["npm", "run", "lint", "--workspaces"]),
    run([process.execPath, "node_modules/vitest/vitest.mjs", "run"]),
  ].every(Boolean);

if (passed) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
  console.log(`\n${name}: passed`);
} else {
  console.error(`\n${name}: failed, the examples are kept in ${dir}`);
  process.exitCode = 1;
}
