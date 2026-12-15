export type Line = { product: string; quantity: number };

export class Cart {
  lines: Line[] = [];

  add(product: string, quantity: number) {
    this.lines.push({ product, quantity });
  }

  get items() {
    return this.lines.reduce((sum, { quantity }) => sum + quantity, 0);
  }

  receipt() {
    return this.lines
      .map(({ product, quantity }) => `${quantity} × ${product}`)
      .join("\n");
  }
}
