export type Money = { amount: number; currency: string };

export interface Cart {
  lines: { product: string; price: Money }[];
  add(product: string, price: Money): void;
  readonly total: number;
}

export const createCart = (): Cart => {
  const cart: Cart = {
    lines: [],
    add(product, price) {
      cart.lines.push({ product, price });
    },
    get total() {
      return cart.lines.reduce((sum, { price }) => sum + price.amount, 0);
    },
  };
  return cart;
};
