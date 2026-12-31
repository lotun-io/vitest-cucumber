import { expect, test, vi } from "vitest";
import type { FeatureSource } from "../../../utils/featureSource.ts";
import { ownModule } from "../../utils/ownModule.ts";
import { createFeaturesMap, featuresModuleCode } from "../featuresModule.ts";

test("the map's code: the store filled with each stories file's features (their text written in: no import of a feature), the store's `features` and `onFeaturesChange` exported, and its own hot update accepted", () => {
  const features = new Map<string, FeatureSource[]>([
    [
      "header",
      [
        {
          uri: "src/Header.feature",
          source: 'Feature: Header\n  Scenario: "it\'s" `quoted`\n',
          spans: [[0, 8, "keyword"]],
        },
      ],
    ],
    // A stories file titled `Constructor`: a name every object has.
    ["constructor", []],
  ]);
  const [first, ...rest] = featuresModuleCode(features).split("\n");
  expect(first).toBe(
    `import { features, fillFeatures, onFeaturesChange } from ${JSON.stringify(ownModule("worker/preview/featuresStore"))};`,
  );
  const code = rest.join("\n");
  expect(code).not.toMatch(/\bimport\s*["(]|\bfrom\s*"/);
  expect(
    code.endsWith(
      "export { features, onFeaturesChange };\nif (import.meta.hot) import.meta.hot.accept();\n",
    ),
  ).toBe(true);
  // What the store is filled with: the map, as a list of pairs.
  const filled: unknown[] = [];
  const body = code.split("\nexport {")[0];
  new Function("fillFeatures", body ?? "")((linked: unknown) => {
    filled.push(linked);
  });
  expect(filled).toEqual([[...features]]);
});

test("a project's features map: made at each ask; made again, whether it's another than the one last made (never made: no, and it isn't made)", async () => {
  const linked = new Map([
    [
      "header",
      [{ uri: "src/Header.feature", source: "Feature: Header\n", spans: [] }],
    ],
  ]);
  let features = new Map<string, FeatureSource[]>();
  const read = vi.fn(() => Promise.resolve(features));
  const map = createFeaturesMap(read);
  // No page has it yet.
  expect(await map.changed()).toBe(false);
  expect(read).not.toHaveBeenCalled();
  expect(await map.load()).toBe(featuresModuleCode(new Map()));
  // As it was served (a feature saved as it was, one on no stories file).
  expect(await map.changed()).toBe(false);
  // A feature linked, or its text another: once, then the same again.
  features = linked;
  expect(await map.changed()).toBe(true);
  expect(await map.changed()).toBe(false);
  expect(await map.load()).toBe(featuresModuleCode(linked));
  // Two asks at once (the links' change and a file's event): one says so.
  features = new Map();
  expect(await Promise.all([map.changed(), map.changed()])).toEqual([
    true,
    false,
  ]);
});

test("a page's first load and a links' change at once: made one after the other, so the change compares with what the load served (a reload if it's another)", async () => {
  const linked = new Map([
    [
      "header",
      [{ uri: "src/Header.feature", source: "Feature: Header\n", spans: [] }],
    ],
  ]);
  let features = new Map<string, FeatureSource[]>();
  /** The first read waits until let go (the page's load, the index still linking). */
  let letGo: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  let reads = 0;
  const map = createFeaturesMap(async () => {
    reads += 1;
    if (reads === 1) {
      const before = features;
      await held;
      return before;
    }
    return features;
  });
  const loading = map.load();
  // A feature linked as the page loads (its read started): the change asked before the load ends.
  await vi.waitFor(() => {
    expect(reads).toBe(1);
  });
  features = linked;
  const changing = map.changed();
  letGo();
  expect(await loading).toBe(featuresModuleCode(new Map()));
  // The load served the map without it: the change says so (the page reloads it).
  expect(await changing).toBe(true);
  expect(await map.changed()).toBe(false);
});
