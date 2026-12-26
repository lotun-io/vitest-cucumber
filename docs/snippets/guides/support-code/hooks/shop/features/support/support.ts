import { defineSupport } from "@lotun/vitest-cucumber";
import { checks } from "./extensions/checks.ts";

defineSupport((sb) => sb.extend({ checks }));
