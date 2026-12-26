import { defineSupport } from "@lotun/vitest-cucumber";
import { checks } from "./extensions/checks.ts";
import { payment } from "./extensions/payment.ts";

defineSupport((sb) => sb.extend({ payment, checks }));
