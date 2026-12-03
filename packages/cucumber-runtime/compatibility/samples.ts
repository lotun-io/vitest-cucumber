// Cucumber's compatibility kit's samples (`@cucumber/compatibility-kit`, the version cucumber 13.3.0
// is tested against), as they are in the kit's folder: each sample's feature files, its support
// code (written for the kit's reference implementation, `@cucumber/fake-cucumber`) and its
// arguments.
import type { Envelope } from "@cucumber/messages";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

/** The kit's samples' folder. */
export const kit = path.join(
  path.dirname(require.resolve("@cucumber/compatibility-kit/package.json")),
  "features",
);

/** The kit's version (its native runs' cache is per version). */
export const kitVersion = (
  require("@cucumber/compatibility-kit/package.json") as { version: string }
).version;

/** The kit's samples, by name. */
export const samples = () => readdirSync(kit).sort();

/** A sample's `--retry` (its `<sample>.arguments.txt`), else 0. */
export const retryOf = (sample: string) => {
  const file = path.join(kit, sample, `${sample}.arguments.txt`);
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const retry = /--retry (\d+)/.exec(text)?.[1];
  return retry ? Number(retry) : 0;
};

/** A sample's files: its feature files (`.feature`, `.feature.md`) and its support code (`.ts`). */
export const filesOf = (sample: string) => {
  const folder = path.join(kit, sample);
  const names = readdirSync(folder).sort();
  return {
    folder,
    features: names
      .filter((name) => /\.feature(\.md)?$/.test(name))
      .map((name) => ({
        name,
        content: readFileSync(path.join(folder, name), "utf8"),
      })),
    support: names
      .filter((name) => name.endsWith(".ts"))
      .map((name) => path.join(folder, name)),
  };
};

/**
 * A sample's messages as the kit expects them (its `<sample>.ndjson`, its reference implementation's
 * run), each feature file's `uri` as the runs here name it (`features/<name>`, not the kit's
 * `samples/<sample>/<name>`).
 */
export const kitMessages = (sample: string): Envelope[] =>
  readFileSync(path.join(kit, sample, `${sample}.ndjson`), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map(
      (line) =>
        JSON.parse(
          line.replaceAll(`"samples/${sample}/`, '"features/'),
        ) as Envelope,
    );
