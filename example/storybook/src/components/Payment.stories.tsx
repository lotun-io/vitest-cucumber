import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Payment } from "./Payment";

// The payment's stories: its features (`features/payment/`) run their scenarios on them.
const meta = {
  title: "Shop/Payment",
  component: Payment,
  args: { amount: 84.97, onPay: fn() },
} satisfies Meta<typeof Payment>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Paying the cart's total, by card at first. */
export const Default: Story = {};
