/** A line of the cart: a product, its price, how many. */
export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

/** Shipping's price, and the subtotal from which it's free. */
export const shippingPrice = 5;
export const freeShippingFrom = 100;

/** An amount in dollars, as the shop shows it: `$79.97`. */
export const formatPrice = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** In cents, so sums of prices don't drift (`0.1 + 0.2`). */
const cents = (amount: number) => Math.round(amount * 100);

/** A shopping cart: its lines, their subtotal, shipping (free from $100) and total. */
export const createCart = (initial: CartLine[] = []) => {
  const lines = initial.map((line) => ({ ...line }));

  const line = (product: string) => {
    const found = lines.find((each) => each.product === product);
    if (!found) {
      throw new Error(`No "${product}" in the cart`);
    }
    return found;
  };

  return {
    lines,

    /** How many items: every line's quantity. */
    get items() {
      return lines.reduce((count, each) => count + each.quantity, 0);
    },

    get subtotal() {
      return (
        lines.reduce(
          (sum, each) => sum + cents(each.price) * each.quantity,
          0,
        ) / 100
      );
    },

    get shipping() {
      return lines.length === 0 || this.subtotal >= freeShippingFrom
        ? 0
        : shippingPrice;
    },

    get total() {
      return (cents(this.subtotal) + cents(this.shipping)) / 100;
    },

    /** Sets `product`'s quantity: at least 1 (removing a line is `remove`). */
    setQuantity(product: string, quantity: number) {
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new Error(
          `A quantity is a whole number from 1: ${String(quantity)}`,
        );
      }
      line(product).quantity = quantity;
    },

    remove(product: string) {
      lines.splice(lines.indexOf(line(product)), 1);
    },
  };
};

export type Cart = ReturnType<typeof createCart>;
