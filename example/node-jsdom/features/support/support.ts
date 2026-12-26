import { defineSupport } from "@lotun/vitest-cucumber";
import { cart } from "./extensions/cart.tsx";
import { payment } from "./extensions/payment.tsx";

defineSupport((sb) => sb.extend({ cart, payment }));
