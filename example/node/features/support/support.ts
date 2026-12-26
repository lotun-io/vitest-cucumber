import { defineSupport } from "@lotun/vitest-cucumber";
import { cart } from "./extensions/cart.ts";
import { payment } from "./extensions/payment.ts";

defineSupport((sb) => sb.extend({ cart, payment }));
