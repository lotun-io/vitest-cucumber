export type Money = { amount: number; currency: string };
export type Card = { brand: string; last4: string };

export interface Cart {
  lines: { product: string; price: Money }[];
  paidWith?: Card;
  add(product: string, price: Money): void;
  readonly total: number;
  pay(card: Card): void;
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
    pay(card) {
      cart.paidWith = card;
    },
  };
  return cart;
};
