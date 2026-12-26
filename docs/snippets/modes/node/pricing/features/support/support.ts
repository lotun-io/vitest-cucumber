import { defineSupport } from "@lotun/vitest-cucumber";
import { cart } from "./extensions/cart.ts";

defineSupport((sb) => sb.extend({ cart }));
