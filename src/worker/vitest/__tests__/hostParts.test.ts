// A host's parts of a scenario's test (`../hostParts.ts`): their limits, what a timeout and a cancel
// give, the half second a part has to end, and what they leave on Vitest's runner.
import { expect, test } from "vitest";
import { hostParts } from "../hostParts.ts";
import { keepVitestRunner, vitestRunner } from "../vitestRunner.ts";

keepVitestRunner();

const never = () => new Promise<never>(() => undefined);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A test's parts, and what cancels it. */
const start = (limits: { hook?: number; scenario?: number }) => {
  const cancel = new AbortController();
  return { cancel, ...hostParts({ limits, signal: cancel.signal }) };
};

/** What a part failed with, its message, and how long it took. */
const failureOf = async (part: Promise<unknown>) => {
  const started = performance.now();
  const error = await part.then(
    () => undefined,
    (thrown: unknown) => thrown as Error,
  );
  return { message: error?.message, took: performance.now() - started };
};

const hookTimeout = (name: string, ms: number) =>
  `${name} timed out in ${String(ms)}ms.\nIf this takes long, configure its limit with "hookTimeout".`;

test("a part gives its value, or fails with its own error", async () => {
  const { run, signal } = start({ hook: 1_000, scenario: 1_000 });
  expect(await run("Loaders", () => "loaded")).toBe("loaded");
  await expect(
    run("Render", () => {
      throw new Error("its own");
    }),
  ).rejects.toThrow("its own");
  expect(signal.aborted).toBe(false);
});

test("each part has the `hook` limit of its own", async () => {
  const { run } = start({ hook: 200, scenario: 200 });
  await run("Loaders", () => wait(130));
  await run("beforeEach", () => wait(130));
});

test("without a `hook` limit, the parts share the test's timeout", async () => {
  const { run } = start({ hook: 0, scenario: 200 });
  await run("Loaders", () => wait(130));
  const { message } = await failureOf(run("beforeEach", () => wait(130)));
  expect(message).toBe(
    'beforeEach timed out in 200ms.\nIf this takes long, configure its limit with "testTimeout".',
  );
});

test("without any limit, a part takes what it takes", async () => {
  const { run } = start({ hook: 0, scenario: 0 });
  expect(await run("Loaders", () => wait(50).then(() => "done"))).toBe("done");
});

test("a part that times out aborts the signal, fails as it ends, and nothing of the test starts after it", async () => {
  const { run, signal } = start({ hook: 50 });
  const cleaned: string[] = [];
  const { message, took } = await failureOf(
    run("Loaders", async () => {
      await new Promise((r) => {
        signal.addEventListener("abort", r);
      });
      await wait(50);
      cleaned.push("cleaned");
      throw new Error("aborted");
    }),
  );
  expect(message).toBe(hookTimeout("Loaders", 50));
  expect(cleaned).toEqual(["cleaned"]);
  expect(took).toBeLessThan(400);
  let started = false;
  const next = await failureOf(
    run("Render", () => {
      started = true;
    }),
  );
  expect(next.message).toBe(message);
  expect(started).toBe(false);
});

test("a part that doesn't end is left after half a second: timed out, or cancelled", async () => {
  const slow = start({ hook: 50 });
  const cancelled = start({ hook: 5_000 });
  setTimeout(() => {
    cancelled.cancel.abort(new Error("the run's cancel"));
  }, 50);
  const [timeout, cancel] = await Promise.all([
    failureOf(slow.run("Loaders", never)),
    failureOf(cancelled.run("Loaders", never)),
  ]);
  expect(timeout.message).toBe(hookTimeout("Loaders", 50));
  expect(cancel.message).toBe("the run's cancel");
  for (const { took } of [timeout, cancel]) {
    expect(took).toBeGreaterThan(500);
    expect(took).toBeLessThan(900);
  }
});

test("a cancelled part that ends well in time gives its value, the next one the cancel's reason", async () => {
  const { run, cancel } = start({ hook: 1_000 });
  const loading = run("Loaders", () => wait(50).then(() => "loaded"));
  cancel.abort(new Error("the run's cancel"));
  expect(await loading).toBe("loaded");
  await expect(run("Render", never)).rejects.toThrow("the run's cancel");
});

test("code with limits of its own takes none of the part's time", async () => {
  const { run } = start({ hook: 100 });
  await run("Storybook's step", (untimed) => untimed(() => wait(250)));
  const { message } = await failureOf(
    run("Storybook's step", async (untimed) => {
      await untimed(() => wait(150));
      await wait(150);
    }),
  );
  expect(message).toBe(hookTimeout("Storybook's step", 100));
});

test("a part's page actions: named in its timeout, one's own error kept, the runner's deadline put back", async () => {
  const runner = vitestRunner();
  const before = runner._deadline;
  const waiting = start({ hook: 50 });
  const { message } = await failureOf(
    waiting.run("beforeEach", () => {
      runner._deadline?.track("click", never(), 1).catch(() => undefined);
      return never();
    }),
  );
  expect(message).toBe(
    hookTimeout("beforeEach", 50).replace(
      "50ms",
      "50ms while waiting for click",
    ),
  );
  expect(runner._deadline).toBe(before);

  const failing = start({ hook: 50 });
  const own = await failureOf(
    failing.run("beforeEach", () => {
      const click = wait(100).then(() => {
        throw new Error("the click's own");
      });
      return runner._deadline?.track("click", click, 1);
    }),
  );
  expect(own.message).toBe("the click's own");
  expect(runner._deadline).toBe(before);
});
