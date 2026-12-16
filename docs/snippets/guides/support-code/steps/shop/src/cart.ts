export type Money = { amount: number; currency: string };
export type Card = { brand: string; last4: string };

export class Cart {
  lines: { product: string; price: Money }[] = [];
  paidWith?: Card;

  add(product: string, price: Money) {
    this.lines.push({ product, price });
  }

  get total() {
    return this.lines.reduce((sum, { price }) => sum + price.amount, 0);
  }

  pay(card: Card) {
    this.paidWith = card;
  }
}
