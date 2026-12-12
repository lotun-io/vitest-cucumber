// Cucumber's compatibility kit on the runtime: each sample run by native cucumber and by the runtime
// (`./runSample.ts`), in each convention (cucumber's, and `"@lotun/vitest-cucumber"`, the sample's code adapted:
// `./fakeCucumber.ts`), their messages compared (`./compare.ts`) and their verdicts (cucumber's exit
// code, the runtime's success). Plain tests, the plugin not involved: a broken runtime doesn't check
// itself. Native runs first, all of them, in parallel (their cache: `./native.ts`); the runtime's
// one sample at a time (its support code loads through one recorder: `./fakeCucumber.ts`).
import { beforeAll, expect, test } from "vitest";
import { compareMessages } from "./compare.ts";
import { againstKit, knownDifferences, leftOut } from "./known.ts";
import { nativeRun } from "./native.ts";
import { runSample } from "./runSample.ts";
import { kitMessages, samples } from "./samples.ts";

const all = samples();
const run = all.filter((sample) => !(sample in leftOut));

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

test("every sample left out is one of the kit's", () => {
  // One the kit renamed or dropped would stay in the list, leaving out nothing.
  expect(
    Object.keys(leftOut).filter((sample) => !all.includes(sample)),
  ).toEqual([]);
});

/** Each sample in both conventions: cucumber's, and the plugin's (its code adapted). */
const runs = run.flatMap((sample) =>
  (["@cucumber/cucumber", "@lotun/vitest-cucumber"] as const).map(
    (convention) => [sample, convention] as const,
  ),
);

test.for(runs)("%s (%s)", async ([sample, convention]) => {
  const native = natives.get(sample);
  if (!native) {
    throw new Error(`no native run of ${sample}`);
  }
  const runtime = await runSample(sample, convention);
  const name = `${sample} (${convention})`;
  // The kit's own expected run where native cucumber's can't be (`againstKit`), its verdict its
  // `testRunFinished`'s.
  const kit = name in againstKit ? kitMessages(sample) : undefined;
  const expected = kit ?? native.messages;
  const success = kit
    ? kit.find((envelope) => envelope.testRunFinished)?.testRunFinished?.success
    : native.exitCode === 0;
  const differences = [
    ...(runtime.success === success
      ? []
      : [
          `verdict: ${kit ? "the kit's" : "native"} success ${String(success)}, runtime success ${String(runtime.success)}`,
        ]),
    ...compareMessages(expected, runtime.messages),
  ];
  const known = knownDifferences[name];
  if (known !== undefined) {
    expect(differences, known).not.toEqual([]);
  } else {
    expect(
      differences.slice(0, 5),
      `${String(differences.length)} differences`,
    ).toEqual([]);
  }
});
