// Cucumber's World (13.3.0's `lib/support_code_library_builder/world.ts`), and a World's maker of
// a class taking cucumber's World options (`worldMaker`): cucumber's convention's settings make
// its `World`, a `setWorldConstructor` call the user's class (`../conventions/`). As cucumber's
// test case runner makes one: `attach`, `log` and `link` cucumber's attachment manager on the
// runtime's `attach` (`./attachmentManager.ts`), `parameters` a clone of the run's world
// parameters, per scenario. Anywhere.
import type { WorldFactory } from "../types/supportCode.ts";
import { managerOf, type WorldAttachments } from "./attachmentManager.ts";

/** What cucumber gives a World's constructor. */
export interface WorldOptions extends WorldAttachments {
  parameters: unknown;
}

/** Cucumber's `World`: its options kept. */
export class World {
  readonly attach: WorldAttachments["attach"];
  readonly log: WorldAttachments["log"];
  readonly link: WorldAttachments["link"];
  readonly parameters: unknown;

  constructor({ attach, log, link, parameters }: WorldOptions) {
    this.attach = attach;
    this.log = log;
    this.link = link;
    this.parameters = parameters;
  }
}

/** A World's maker: `Class` made with cucumber's World options, as cucumber's runner makes it. */
export const worldMaker =
  (Class: new (options: WorldOptions) => unknown): WorldFactory =>
  (_context, { parameters, attach }) =>
    new Class({
      ...managerOf(attach),
      parameters: structuredClone(parameters),
    });
