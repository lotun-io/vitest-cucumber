// Node mode's scope (`@lotun/cucumber-runtime`'s `Scope`): the running test case's World and the
// BeforeAll or AfterAll hook's context, each in an `AsyncLocalStorage`. One per worker (its module
// one instance): the runtime keeps them there (`./environment.ts`), and with `compatibility`
// naming cucumber, cucumber's `world` and `context` read them (`./cucumberScope.ts`).
import { asyncScope } from "@lotun/cucumber-runtime";
import { AsyncLocalStorage } from "node:async_hooks";

export const nodeScope = asyncScope(AsyncLocalStorage);
