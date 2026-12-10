import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Vitest's coverage of the user's code: the support code, and the modules it imports, each count\nat its own line.",
  modes: ["node", "browser"],
});
