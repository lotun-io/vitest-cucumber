import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "vitest";
import { generatedFiles, writtenFiles } from "../generate.ts";

test("the e2e feature files are the generator's (`pnpm e2e:generate`)", async () => {
  const files = await generatedFiles();
  expect(await writtenFiles()).toEqual([...files.keys()].sort());
  for (const [file, content] of files) {
    expect(
      await readFile(
        path.join(import.meta.dirname, "../../features", file),
        "utf8",
      ),
      file,
    ).toBe(content);
  }
});
