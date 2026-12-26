import { defineSupport } from "@lotun/vitest-cucumber";
import { reports } from "./extensions/reports.ts";

defineSupport((sb) => sb.extend({ reports }));
