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

/**
 * A controller of `timeout` in a host that can pause, on a clock whose timers fire when due: `run`
 * lets time pass, `freeze` none of them fire meanwhile, `paused` what the host says.
 */
const pausable = (timeout: number) => {
  let now = 0;
  let ids = 0;
  let paused = false;
  let restarts = 0;
  const set = new Map<unknown, { fire: () => void; at: number }>();
  const run = (milliseconds: number) => {
    const end = now + milliseconds;
    for (;;) {
      const [id, next] =
        [...set].sort(([, a], [, b]) => a.at - b.at).at(0) ?? [];
      if (!next || next.at > end) {
        break;
      }
      set.delete(id);
      now = Math.max(now, next.at);
      next.fire();
    }
    now = Math.max(now, end);
  };
  const controller = createTimeoutController({
    timeout,
    timers: {
      setTimeout: (fire, delay) => {
        ids += 1;
        set.set(ids, { fire, at: now + delay });
        return ids;
      },
      clearTimeout: (id) => {
        set.delete(id);
      },
      now: () => now,
      performanceNow: () => now,
    },
    expired: () => {
      controller.abort("time up");
    },
    isPaused: () => paused,
    restarted: () => {
      restarts += 1;
    },
  });
  return {
    controller,
    run,
    freeze: (milliseconds: number) => {
      now += milliseconds;
    },
    pause: (value: boolean) => {
      paused = value;
    },
    restarts: () => restarts,
    timersLeft: () => set.size,
  };
};

test("a host that can pause, no pause: its time is up as without", () => {
  const { controller, run, restarts, timersLeft } = pausable(1000);
  controller.start();
  run(999);
  expect(controller.signal.aborted).toBe(false);
  run(1);
  expect(controller.signal.reason).toBe("time up");
  expect(restarts()).toBe(0);
  expect(timersLeft()).toBe(0);
});

test("held by its host, however long: its whole time again once it goes on", () => {
  const { controller, run, pause, restarts } = pausable(1000);
  controller.start();
  run(800);
  pause(true);
  run(60_000);
  expect(controller.signal.aborted).toBe(false);
  expect(controller.timedOut()).toBe(false);
  pause(false);
  run(900);
  expect(controller.signal.aborted).toBe(false);
  expect(restarts()).toBeGreaterThan(0);
  run(200);
  expect(controller.signal.reason).toBe("time up");
});

test("a time shorter than a beat, held before the first one", () => {
  const { controller, run, pause } = pausable(20);
  controller.start();
  pause(true);
  run(500);
  expect(controller.signal.aborted).toBe(false);
  pause(false);
  run(100);
  expect(controller.signal.aborted).toBe(true);
});

test("everything stood still (code that blocked, a `debugger`): no pause, late as without", () => {
  const { controller, freeze, restarts } = pausable(1000);
  controller.start();
  freeze(60_000);
  expect(controller.timedOut()).toBe(true);
  expect(restarts()).toBe(0);
});

test("stopped: no timer is left; cancelled as it's held: no pause starts its time again", () => {
  const stopped = pausable(1000);
  stopped.controller.start();
  stopped.controller.stop();
  expect(stopped.timersLeft()).toBe(0);
  const cancelled = pausable(1000);
  cancelled.controller.start();
  cancelled.pause(true);
  cancelled.run(200);
  cancelled.controller.abort("cancelled");
  expect(cancelled.controller.signal.reason).toBe("cancelled");
  const restarts = cancelled.restarts();
  cancelled.run(1000);
  expect(cancelled.controller.timedOut()).toBe(true);
  expect(cancelled.restarts()).toBe(restarts);
  expect(cancelled.timersLeft()).toBe(0);
});
