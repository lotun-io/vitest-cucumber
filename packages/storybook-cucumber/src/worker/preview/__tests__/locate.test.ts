import { afterEach, expect, test, vi } from "vitest";
import type { askDevServer } from "../devServer.ts";
import { previewLocate } from "../locate.ts";

/** The page's requests answered with `answer`, and what was asked. */
const asking = (answer: Awaited<ReturnType<typeof askDevServer>>) => {
  const asked: unknown[][] = [];
  const ask: typeof askDevServer = (...request) => {
    asked.push(request);
    return Promise.resolve(answer);
  };
  return { ask, asked };
};

const stack = (file: string) =>
  `Error\n    at http://localhost:6006/storybook/${file}:3:5`;

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the dev server's answer: its locations, one it couldn't locate nowhere; asked with the stacks", async () => {
  const { ask, asked } = asking([
    { uri: "features/steps.ts", line: 7, column: 1 },
    null,
  ]);
  const stacks = [stack("steps.ts"), stack("hooks.ts")];
  expect(await previewLocate(ask)(stacks)).toEqual([
    { uri: "features/steps.ts", line: 7, column: 1 },
    undefined,
  ]);
  expect(asked).toEqual([
    ["locate", { stacks }, "locate the support code's calls"],
  ]);
});

test("no answer (a static build, the server's error, none in time): each stack's first frame, from the page's folder", async () => {
  vi.stubGlobal("location", {
    href: "http://localhost:6006/storybook/iframe.html?id=cart--empty&viewMode=story",
  });
  const { ask } = asking(undefined);
  expect(
    await previewLocate(ask)([stack("assets/steps-B1x.js"), "Error: none"]),
  ).toEqual([{ uri: "assets/steps-B1x.js", line: 3, column: 5 }, undefined]);
});

test("without a page (no `location`): the frame's path from the root", async () => {
  vi.stubGlobal("location", undefined);
  const { ask } = asking(undefined);
  expect(await previewLocate(ask)([stack("assets/steps-B1x.js")])).toEqual([
    { uri: "storybook/assets/steps-B1x.js", line: 3, column: 5 },
  ]);
});
