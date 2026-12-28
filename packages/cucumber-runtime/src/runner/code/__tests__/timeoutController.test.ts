// The timeout controller (`../timeoutController.ts`) on timers of the test's own: a clock moved by
// hand, a timer fired when the test says.
import { expect, test } from "vitest";
import type { Timers } from "../../../types/runtimeEnvironment.ts";
import { createTimeoutController } from "../timeoutController.ts";

/** Timers whose clock and firing are the test's; `delays`, of the timers still set. */
const testTimers = () => {
  let now = 1000;
  let ids = 0;
  const set = new Map<unknown, { fire: () => void; delay: number }>();
  const timers: Timers = {
    setTimeout: (fire, delay) => {
      ids += 1;
      set.set(ids, { fire, delay });
      return ids;
    },
    clearTimeout: (id) => {
      set.delete(id);
    },
    now: () => now,
    performanceNow: () => now,
  };
  return {
    timers,
    delays: () => [...set.values()].map(({ delay }) => delay),
    pass: (milliseconds: number) => {
      now += milliseconds;
    },
    fire: () => {
      const due = [...set.values()];
      set.clear();
      for (const { fire } of due) {
        fire();
      }
    },
  };
};

const controllerOf = (
  timeout: number | undefined,
  { timers }: ReturnType<typeof testTimers>,
) => {
  const asked: string[] = [];
  const controller = createTimeoutController({
    timeout,
    timers,
    expired: () => {
      asked.push("expired");
      controller.abort("time up");
    },
  });
  return { controller, asked };
};

test("its time up: told once", () => {
  const clock = testTimers();
  const { controller, asked } = controllerOf(99.5, clock);
  expect(clock.delays()).toEqual([]);
  controller.start();
  expect(clock.delays()).toEqual([100]);
  expect(asked).toEqual([]);
  clock.pass(100);
  clock.fire();
  expect(controller.signal.aborted).toBe(true);
  expect(controller.signal.reason).toBe("time up");
  expect(asked).toEqual(["expired"]);
  expect(controller.timedOut()).toBe(true);
});

test("a timer firing a little early still aborts it", () => {
  const clock = testTimers();
  const { controller } = controllerOf(100, clock);
  controller.start();
  clock.pass(99);
  clock.fire();
  expect(controller.signal.reason).toBe("time up");
});

test("stopped in time: no timer is left", () => {
  const clock = testTimers();
  const { controller } = controllerOf(100, clock);
  controller.start();
  clock.pass(99);
  controller.stop();
  expect(clock.delays()).toEqual([]);
  expect(controller.signal.aborted).toBe(false);
  expect(controller.timedOut()).toBe(false);
});

test("aborted before (a cancel): its time goes on, told as it's up, the reason the first one's", () => {
  const clock = testTimers();
  const { controller, asked } = controllerOf(100, clock);
  controller.start();
  controller.abort("cancelled");
  expect(controller.signal.reason).toBe("cancelled");
  expect(clock.delays()).toEqual([100]);
  expect(asked).toEqual([]);
  clock.pass(100);
  expect(controller.timedOut()).toBe(true);
  clock.fire();
  expect(asked).toEqual(["expired"]);
  expect(controller.signal.reason).toBe("cancelled");
  expect(clock.delays()).toEqual([]);
});

test("code that blocked past its time: told by the clock, no timer fired", () => {
  const clock = testTimers();
  const { controller } = controllerOf(100, clock);
  clock.pass(500);
  controller.start();
  clock.pass(100);
  expect(controller.signal.aborted).toBe(false);
  expect(controller.timedOut()).toBe(true);
});

test("`0`: only what's awaited is late", () => {
  const clock = testTimers();
  const { controller } = controllerOf(0, clock);
  controller.start();
  clock.pass(10);
  expect(controller.timedOut()).toBe(false);
  expect(clock.delays()).toEqual([0]);
  clock.fire();
  expect(controller.signal.aborted).toBe(true);
});

test.for([undefined, 2 ** 31, Infinity])(
  "a timeout of %s sets no timer",
  (timeout) => {
    const clock = testTimers();
    const { controller } = controllerOf(timeout, clock);
    controller.start();
    clock.pass(1000);
    expect(clock.delays()).toEqual([]);
    expect(controller.timedOut()).toBe(false);
  },
);
