import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "In browser mode the steps run in the page: they render and click in it; a page that dies\nis Vitest's error, the run's other files still run; each instance of a browser runs the feature files.",
  modes: ["browser"],
});
