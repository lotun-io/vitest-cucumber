// The messages' ids (`createRuntime`'s `newId`, by default), in the shape of `@cucumber/messages`'
// `IdGenerator`, which the runtime doesn't use: its `uuid()` calls `crypto.randomUUID`, which a
// browser has on a secure page only (https, `localhost`), so on another (a Storybook opened by its
// address on the network) nothing ran (`docs/content/developers/issues.mdx` 52). The `uuid` package
// makes them without it there. Anywhere.
import { v4 } from "uuid";

/** Makes the messages' ids: each generator a function giving a new one each call. */
export const IdGenerator = {
  /** Random UUIDs. */
  uuid: () => () => v4(),
  /** `"0"`, `"1"`, `"2"`, … */
  incrementing: () => {
    let next = 0;
    return () => String(next++);
  },
};
