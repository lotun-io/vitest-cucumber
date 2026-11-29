/** A line of the cart: a product, its price, how many. */
export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

/** The cart page's address, opened from disk, with the lines it starts with. */
export const cartUrl = (lines: CartLine[]) => {
  const url = new URL("../../app/cart.html", import.meta.url);
  url.searchParams.set("lines", JSON.stringify(lines));
  return url.href;
};
