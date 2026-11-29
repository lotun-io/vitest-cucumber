import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Cart } from "./Cart";

// The cart's stories: its features (`features/cart/`) run their scenarios on them, and its docs
// page lists those features under the stories (`.storybook/DocsPage.tsx`).
const meta = {
  title: "Shop/Cart",
  component: Cart,
  args: { onCheckout: fn() },
} satisfies Meta<typeof Cart>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A cart with nothing in it. */
export const Empty: Story = {};

/** A cart with two lines: $79.97, under the free-shipping threshold. */
export const WithItems: Story = {
  args: {
    lines: [
      { product: "Leather bag", price: 39.99, quantity: 1 },
      { product: "Bamboo case", price: 19.99, quantity: 2 },
    ],
  },
};
