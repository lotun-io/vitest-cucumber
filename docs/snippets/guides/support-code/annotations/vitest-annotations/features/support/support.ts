import { defineSupport } from "@lotun/vitest-cucumber";
import { steps } from "./extensions/steps.ts";

defineSupport((sb) => sb.extend({ steps }));
