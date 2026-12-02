// Cucumber's compatibility kit on the runtime: each sample run by native cucumber and by the runtime
// (`./runSample.ts`), their messages compared (`./compare.ts`) and their verdicts (cucumber's exit
// code, the runtime's success). Plain tests, the plugin not involved: a broken runtime doesn't check
// itself. Native runs first, all of them, in parallel (their cache: `./native.ts`); the runtime's
// one sample at a time (its support code loads through one recorder: `./fakeCucumber.ts`).
import { beforeAll, describe, expect, test } from "vitest";
import { compareMessages } from "./compare.ts";
import { knownDifferences, leftOut } from "./known.ts";
import { nativeRun } from "./native.ts";
import { runSample } from "./runSample.ts";
import { samples } from "./samples.ts";

const run = samples().filter((sample) => !(sample in leftOut));

/** Native cucumber's runs, by sample. */
const natives = new Map<string, Awaited<ReturnType<typeof nativeRun>>>();

beforeAll(async () => {
  // A few at a time: each is a process of its own.
  const queue = [...run];
  const worker = async () => {
    for (let sample = queue.shift(); sample; sample = queue.shift()) {
      natives.set(sample, await nativeRun(sample));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}, 300_000);

describe.each(Object.entries(leftOut))("%s", (_sample, reason) => {
  test.skip(reason, () => undefined);
});

test.for(run)("%s", async (sample) => {
  const native = natives.get(sample);
  if (!native) {
    throw new Error(`no native run of ${sample}`);
  }
  const runtime = await runSample(sample);
  const differences = [
    ...(runtime.success === (native.exitCode === 0)
      ? []
      : [
          `verdict: native exit ${String(native.exitCode)}, runtime success ${String(runtime.success)}`,
        ]),
    ...compareMessages(native.messages, runtime.messages),
  ];
  if (sample in knownDifferences) {
    expect(differences, knownDifferences[sample]).not.toEqual([]);
  } else {
    expect(
      differences.slice(0, 5),
      `${String(differences.length)} differences`,
    ).toEqual([]);
  }
});
