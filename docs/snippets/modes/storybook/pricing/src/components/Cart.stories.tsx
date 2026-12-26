import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Cart } from "./Cart.tsx";

const meta = {
  title: "Shop/Cart",
  component: Cart,
  args: { onCheckout: fn() },
} satisfies Meta<typeof Cart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithItems: Story = {
  args: {
    lines: [
      { product: "Leather bag", price: 39.99, quantity: 1 },
      { product: "Bamboo case", price: 19.99, quantity: 2 },
    ],
  },
};
