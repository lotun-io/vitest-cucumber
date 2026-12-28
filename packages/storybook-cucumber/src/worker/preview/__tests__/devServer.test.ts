import { afterEach, expect, test, vi } from "vitest";
import { devServerAsker } from "../devServer.ts";

const asked = "@lotun/storybook-cucumber:locate";
const answered = "@lotun/storybook-cucumber:locate:answer";
const disconnected = "vite:ws:disconnect";

/** Vite's HMR connection as the requests use it: what the page sent, its listeners, an event given. */
const fakeConnection = ({ sends = true } = {}) => {
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  const sent: { event: string; data: unknown }[] = [];
  const hot = {
    on: (event: string, listener: (payload: unknown) => void) => {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    },
    off: (event: string, listener: (payload: unknown) => void) => {
      listeners.get(event)?.delete(listener);
    },
    send: (event: string, data: unknown) => {
      if (!sends) {
        throw new TypeError("cyclic object value");
      }
      sent.push({ event, data });
    },
  };
  return {
    ask: devServerAsker(hot as never),
    sent,
    /** The connection's event `event`, with `payload`. */
    emit: (event: string, payload?: unknown) => {
      for (const listener of [...(listeners.get(event) ?? [])]) {
        listener(payload);
      }
    },
    /** How many listeners the page has left. */
    listening: () =>
      [...listeners.values()].reduce((count, set) => count + set.size, 0),
  };
};

const location = { uri: "steps.ts", line: 3, column: 1 };

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("without a connection (a static build): no answer, nothing sent", async () => {
  const ask = devServerAsker(undefined);
  await expect(
    ask("locate", { stacks: ["a"] }, "locate"),
  ).resolves.toBeUndefined();
});

test("a request is sent with an id, and the answer with that id is its answer; its listeners removed", async () => {
  const { ask, sent, emit, listening } = fakeConnection();
  const answer = ask("locate", { stacks: ["a"] }, "locate");
  expect(sent).toEqual([{ event: asked, data: { id: 1, stacks: ["a"] } }]);
  emit(answered, { id: 1, answer: [location] });
  await expect(answer).resolves.toEqual([location]);
  expect(listening()).toBe(0);
});

test("two requests at once: each its own id, each its own answer, whichever comes first", async () => {
  const { ask, sent, emit, listening } = fakeConnection();
  const first = ask("locate", { stacks: ["a"] }, "locate");
  const second = ask("locate", { stacks: ["b"] }, "locate");
  expect(sent.map(({ data }) => data)).toEqual([
    { id: 1, stacks: ["a"] },
    { id: 2, stacks: ["b"] },
  ]);
  emit(answered, { id: 2, answer: [null] });
  emit(answered, { id: 1, answer: [location] });
  await expect(first).resolves.toEqual([location]);
  await expect(second).resolves.toEqual([null]);
  expect(listening()).toBe(0);
});

test("the server's error: no answer, warned with what the request does", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const { ask, emit, listening } = fakeConnection();
  const answer = ask("locate", { stacks: ["a"] }, "locate the calls");
  emit(answered, { id: 1, error: "Error: no source map" });
  await expect(answer).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    "[@lotun/storybook-cucumber] the dev server couldn't locate the calls (Error: no source map)",
  );
  expect(listening()).toBe(0);
});

test("no answer in 5 s: none, and a late one is no one's", async () => {
  vi.useFakeTimers();
  const { ask, emit, listening } = fakeConnection();
  let settled = false;
  const answer = ask("locate", { stacks: ["a"] }, "locate").then((value) => {
    settled = true;
    return value;
  });
  await vi.advanceTimersByTimeAsync(4999);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await expect(answer).resolves.toBeUndefined();
  expect(listening()).toBe(0);
  emit(answered, { id: 1, answer: [location] });
});

test("the connection lost: no answer", async () => {
  const { ask, emit, listening } = fakeConnection();
  const answer = ask("locate", { stacks: ["a"] }, "locate");
  emit(disconnected);
  await expect(answer).resolves.toBeUndefined();
  expect(listening()).toBe(0);
});

test("a request that can't be sent: no answer, no timer left", async () => {
  vi.useFakeTimers();
  const { ask, listening } = fakeConnection({ sends: false });
  await expect(
    ask("locate", { stacks: ["a"] }, "locate"),
  ).resolves.toBeUndefined();
  expect(listening()).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});
