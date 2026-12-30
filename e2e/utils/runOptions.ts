// The e2e run's options, from the environment variable `E2E`, written as a command's:
// `E2E="--workers 1 --vite 6 --packed" pnpm test --project e2e` (`pnpm test`'s own arguments are
// Vitest's). A wrong one is an error, before anything runs. Read as Vitest's config loads
// (`../../vitest.utils.ts`) and in each e2e worker. Outside `../features/`: not the e2e project's
// support code.
import { parseArgs } from "node:util";

/** The Vite versions there are besides the repository's: the root's `vite-6` and `vite-7`. */
const viteVersions = ["6", "7"];

const usage = `Its options:
  --workers <number>  how many e2e files run at once
  --vite <${viteVersions.join(" or ")}>     that Vite in place of the repository's
  --packed            the packed packages in place of the sources`;

/** The options in `text` (`E2E`'s value), each `undefined` or `false` if it isn't there. */
export const runOptionsOf = (text: string) => {
  const refused = (reason: string) =>
    new Error(`E2E="${text}": ${reason}\n${usage}`);
  const parsed = () => {
    try {
      return parseArgs({
        args: text.split(/\s+/).filter(Boolean),
        options: {
          workers: { type: "string" },
          vite: { type: "string" },
          packed: { type: "boolean", default: false },
        },
      }).values;
    } catch (error) {
      throw refused(error instanceof Error ? error.message : String(error));
    }
  };
  const { workers, vite, packed } = parsed();
  if (workers !== undefined && !/^[1-9]\d*$/.test(workers)) {
    throw refused(`--workers is a number from 1, not "${workers}"`);
  }
  if (vite !== undefined && !viteVersions.includes(vite)) {
    throw refused(`--vite is ${viteVersions.join(" or ")}, not "${vite}"`);
  }
  return {
    workers: workers === undefined ? undefined : Number(workers),
    vite,
    packed,
  };
};

export const runOptions = runOptionsOf(process.env.E2E ?? "");
