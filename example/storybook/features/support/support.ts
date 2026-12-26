import { defineSupport } from "@lotun/vitest-cucumber";
import { buttons } from "./extensions/buttons.ts";
import { cart } from "./extensions/cart.ts";
import { payment } from "./extensions/payment.ts";

defineSupport((sb) => sb.extend({ buttons, cart, payment }));
