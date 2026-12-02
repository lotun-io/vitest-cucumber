// Cucumber's `World` (a copy of 13.3.0's `lib/support_code_library_builder/world.ts`): the World a
// test case gets where its support code sets none (`setWorldConstructor`). Anywhere.
import type {
  ICreateAttachment,
  ICreateLink,
  ICreateLog,
  IWorld,
  IWorldOptions,
} from "../types/world.ts";

/** Cucumber's World. `attach`, `log` and `link` are its test case's (`../runner/testCaseRunner.ts`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- its parameters any by default, as cucumber's own
export class World<ParametersType = any> implements IWorld<ParametersType> {
  readonly attach: ICreateAttachment;
  readonly log: ICreateLog;
  readonly link: ICreateLink;
  readonly parameters: ParametersType;

  constructor({
    attach,
    log,
    link,
    parameters,
  }: IWorldOptions<ParametersType>) {
    this.attach = attach;
    this.log = log;
    this.link = link;
    this.parameters = parameters;
  }
}
