export type Line = { product: string; quantity: number };

export interface Cart {
  lines: Line[];
  add(product: string, quantity: number): void;
  readonly items: number;
}

export const createCart = (): Cart => {
  const lines: Line[] = [];
  return {
    lines,
    add(product, quantity) {
      lines.push({ product, quantity });
    },
    get items() {
      return lines.reduce((sum, { quantity }) => sum + quantity, 0);
    },
  };
};
