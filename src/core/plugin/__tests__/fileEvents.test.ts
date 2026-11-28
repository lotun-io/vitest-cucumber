import { expect, test } from "vitest";
import { fileEventsHandled, handling } from "../fileEvents.ts";

test("waits for every file event being handled, those that start meanwhile too, a failing one as well; none: at once", async () => {
  await expect(fileEventsHandled()).resolves.toBeUndefined();
  const order: string[] = [];
  let endFirst: () => void = () => undefined;
  void handling(
    new Promise<void>((resolve) => {
      endFirst = resolve;
    }).then(() => {
      order.push("first");
      // One starting as another ends (a rerun's event).
      void handling(
        Promise.resolve().then(() => {
          order.push("second");
        }),
      );
    }),
  );
  handling(Promise.reject(new Error("logged"))).catch(() => undefined);
  const handled = fileEventsHandled().then(() => {
    order.push("handled");
  });
  await Promise.resolve();
  expect(order).toEqual([]);
  endFirst();
  await handled;
  expect(order).toEqual(["first", "second", "handled"]);
});
