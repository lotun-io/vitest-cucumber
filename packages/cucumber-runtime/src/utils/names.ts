// The names the runtime marks its own things with (`<package>:<name>`), each here once: its errors'
// registered symbol (`Symbol.for`: the same in every copy of the runtime). Anywhere.

/** The runtime's package. */
const packageName = "@lotun/cucumber-runtime";

const named = (name: string) => `${packageName}:${name}`;

/** The mark of the runtime's errors (`./errors.ts`). */
export const errorKey = Symbol.for(named("error"));
