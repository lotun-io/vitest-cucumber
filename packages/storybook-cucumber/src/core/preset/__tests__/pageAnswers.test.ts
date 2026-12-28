import { expect, test } from "vitest";
import { answerPage } from "../pageAnswers.ts";

/** A dev server as the answers use it: its connection's listeners, what a page was sent. */
const fakeServer = () => {
  const handlers = new Map<
    string,
    (request: unknown, client: { send: typeof send }) => void
  >();
  const sent: { event: string; response: unknown }[] = [];
  const send = (event: string, response: unknown) => {
    sent.push({ event, response });
  };
  const server = {
    ws: {
      on: (
        event: string,
        handler: (request: unknown, client: { send: typeof send }) => void,
      ) => {
        handlers.set(event, handler);
      },
    },
  };
  return {
    server: server as never,
    sent,
    events: () => [...handlers.keys()],
    /** A page's request on `event`, the server's work done. */
    request: async (event: string, request: unknown) => {
      handlers.get(event)?.(request, { send });
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
};

const location = { uri: "steps.ts", line: 3, column: 1 };

test("a request's answer is sent to its page on the answer's event, with the request's id", async () => {
  const { server, sent, events, request } = fakeServer();
  const asked: unknown[] = [];
  answerPage(server, "locate", (given) => {
    asked.push(given);
    return [location, null];
  });
  expect(events()).toEqual(["@lotun/storybook-cucumber:locate"]);
  await request("@lotun/storybook-cucumber:locate", {
    id: 7,
    stacks: ["a", "b"],
  });
  expect(asked).toEqual([{ id: 7, stacks: ["a", "b"] }]);
  expect(sent).toEqual([
    {
      event: "@lotun/storybook-cucumber:locate:answer",
      response: { id: 7, answer: [location, null] },
    },
  ]);
});

test("an answer made later (a promise) is sent once it's made", async () => {
  const { server, sent, request } = fakeServer();
  answerPage(server, "locate", () => Promise.resolve([location]));
  await request("@lotun/storybook-cucumber:locate", { id: 1, stacks: ["a"] });
  expect(sent.map(({ response }) => response)).toEqual([
    { id: 1, answer: [location] },
  ]);
});

test("a handler that throws, or rejects: its error sent back as text, the page not left waiting", async () => {
  const { server, sent, request } = fakeServer();
  let rejects = false;
  answerPage(server, "locate", () => {
    if (rejects) {
      return Promise.reject(new TypeError("no module graph"));
    }
    throw new Error("no source map");
  });
  await request("@lotun/storybook-cucumber:locate", { id: 1, stacks: ["a"] });
  rejects = true;
  await request("@lotun/storybook-cucumber:locate", { id: 2, stacks: ["a"] });
  expect(sent.map(({ response }) => response)).toEqual([
    { id: 1, error: "Error: no source map" },
    { id: 2, error: "TypeError: no module graph" },
  ]);
});
