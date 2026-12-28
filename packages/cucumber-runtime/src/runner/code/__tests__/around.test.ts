import { expect, test, vi } from "vitest";
import type { Around } from "../../../types/around.ts";
import { runAround } from "../around.ts";

/** A definition's run as `runAround` gets it: its result, or its failures. */
interface Outcome {
  result?: string;
  failures: { failure: { value: unknown } }[];
}

/** The info an around is told, in these tests. */
interface Info {
  kind: "Step";
  text: string;
}

/** A host's failure as `runAround`'s `failedWith` makes it: whether the code ran. */
const failedWith = (value: unknown, ran: Outcome | undefined): Outcome => ({
  result: ran ? "the code ran" : "the code never ran",
  failures: [{ failure: { value } }],
});

/** `around`, told of a step, `a step`. */
const of = (around: Around<Info> | undefined) => ({
  around,
  info: { kind: "Step" as const, text: "a step" },
});

/** A definition's run that gives `outcome`, counting its runs. */
const code = (outcome: Outcome) => vi.fn(() => Promise.resolve(outcome));

const passed: Outcome = { result: "passed", failures: [] };
const failedOf = (value: unknown): Outcome => ({
  failures: [{ failure: { value } }],
});

test("no around: the code's run as it is", async () => {
  await expect(
    runAround(of(undefined), code(passed), failedWith),
  ).resolves.toBe(passed);
});

test("the around is told what it runs; `run` resolves once the code passed, and the result is the code's", async () => {
  const seen: unknown[] = [];
  const outcome = await runAround(
    of(async (info, run) => {
      seen.push(info);
      seen.push(await run());
    }),
    code(passed),
    failedWith,
  );
  expect(seen).toEqual([{ kind: "Step", text: "a step" }, undefined]);
  expect(outcome).toBe(passed);
});

test("`run` rejects with the code's failure as it is, a value that isn't an error too", async () => {
  for (const value of [new Error("boom"), "boom", undefined]) {
    const failure = failedOf(value);
    const rejections: unknown[] = [];
    const outcome = await runAround(
      of(async (_info, run) => {
        await run().catch((error: unknown) => {
          rejections.push(error);
          throw error;
        });
      }),
      code(failure),
      failedWith,
    );
    expect(rejections).toEqual([value]);
    expect(outcome).toBe(failure);
  }
});

test("an around that swallows the failure, or throws something else in its place: the code's failure stays the result", async () => {
  const failure = failedOf(new Error("the code's"));
  const swallowing: Around<Info> = async (_info, run) => {
    await run().catch(() => undefined);
  };
  const replacing: Around<Info> = async (_info, run) => {
    await run().catch(() => {
      throw new Error("the host's copy");
    });
  };
  for (const around of [swallowing, replacing]) {
    await expect(
      runAround(of(around), code(failure), failedWith),
    ).resolves.toBe(failure);
  }
});

test("an around that fails while the code passed: its failure is the result, the code's run kept", async () => {
  const error = new Error("the host's");
  await expect(
    runAround(
      of(async (_info, run) => {
        await run();
        throw error;
      }),
      code(passed),
      failedWith,
    ),
  ).resolves.toEqual({
    result: "the code ran",
    ...failedOf(error),
  });
});

test("an around that settles without calling `run`: the code never runs; its failure, or the runtime's error naming it", async () => {
  const error = new Error("the host's");
  const run = code(passed);
  await expect(
    runAround(
      of(() => Promise.reject(error)),
      run,
      failedWith,
    ),
  ).resolves.toEqual({
    result: "the code never ran",
    ...failedOf(error),
  });
  const outcome = await runAround(
    of(() => Promise.resolve()),
    run,
    failedWith,
  );
  expect(run).not.toHaveBeenCalled();
  expect(outcome.result).toBe("the code never ran");
  const refused = outcome.failures[0]?.failure.value;
  expect(refused).toBeInstanceOf(Error);
  expect((refused as Error).message).toBe(
    "around settled without calling run for a Step: it runs the code it's given",
  );
  expect(refused).toMatchObject({ kind: "user" });
});

test("an around that calls `run` once it settled without it: the code never runs, the call fails as the run did", async () => {
  const error = new Error("the host's");
  for (const end of [() => Promise.resolve(), () => Promise.reject(error)]) {
    const run = code(passed);
    let late!: () => Promise<void>;
    const { failures } = await runAround(
      of((_info, given) => {
        late = given;
        return end();
      }),
      run,
      failedWith,
    );
    await expect(late()).rejects.toBe(failures[0]?.failure.value);
    expect(run).not.toHaveBeenCalled();
  }
});

test("an around that settles before the code does: the result waits for the code; its failure, never awaited, isn't unhandled", async () => {
  let finish!: (outcome: Outcome) => void;
  const failure = failedOf(new Error("late"));
  let settled = false;
  const running = runAround(
    of(async (_info, run) => {
      void run();
    }),
    () =>
      new Promise<Outcome>((resolve) => {
        finish = resolve;
      }),
    failedWith,
  ).then((outcome) => {
    settled = true;
    return outcome;
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(settled).toBe(false);
  finish(failure);
  await expect(running).resolves.toBe(failure);
});

test("`run` called twice: the code runs once, both calls the same promise", async () => {
  const run = code(passed);
  const promises: Promise<void>[] = [];
  await runAround(
    of(async (_info, runOnce) => {
      promises.push(runOnce(), runOnce());
      await Promise.all(promises);
    }),
    run,
    failedWith,
  );
  expect(run).toHaveBeenCalledTimes(1);
  expect(promises[0]).toBe(promises[1]);
});

test("a run cancelled: an around still pending is no longer awaited; one that hasn't called `run` fails with the reason and never runs the code", async () => {
  const reason = new Error("aborted");
  const never = new Promise<void>(() => {});
  // The code ran (the runtime fails it with the reason): its outcome.
  const controller = new AbortController();
  const failure = failedOf(reason);
  const running = runAround(
    of((_info, run) => run().catch(() => never)),
    code(failure),
    failedWith,
    controller.signal,
  );
  controller.abort(reason);
  await expect(running).resolves.toBe(failure);
  // It never did.
  const run = code(passed);
  const late = Promise.withResolvers<undefined>();
  let refused: unknown;
  const outcome = await runAround(
    of(async (_info, runOnce) => {
      await late.promise;
      await runOnce().catch((error: unknown) => {
        refused = error;
      });
    }),
    run,
    failedWith,
    controller.signal,
  );
  expect(outcome).toEqual({
    result: "the code never ran",
    ...failedOf(reason),
  });
  late.resolve(undefined);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(refused).toBe(reason);
  expect(run).not.toHaveBeenCalled();
});
