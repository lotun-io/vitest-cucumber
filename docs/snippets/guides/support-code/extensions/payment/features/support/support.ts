import { defineSupport } from "@lotun/vitest-cucumber";
import { payment } from "./extensions/payment.ts";

defineSupport((sb) => sb.extend({ payment }));
