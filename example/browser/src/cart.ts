/** A line of the cart: a product, its price, how many. */
export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

const price = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** An element of `tag`, its attributes and its children. */
const element = (tag: string, attributes: Record<string, string> = {}, ...children: (Node | string)[]) => {
  const created = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    created.setAttribute(name, value);
  }
  created.append(...children);
  return created;
};

/**
 * A shopping cart in the page, plain DOM code rendered into `root`: each line's quantity changed
 * or the line removed, its subtotal, shipping ($5.00, free from $100) and total.
 */
export const renderCart = (root: HTMLElement, initial: CartLine[]) => {
  const lines = initial.map((line) => ({ ...line }));
  const render = () => {
    const items = lines.reduce((count, line) => count + line.quantity, 0);
    const subtotal = lines.reduce((sum, line) => sum + Math.round(line.price * 100) * line.quantity, 0) / 100;
    const shipping = lines.length === 0 || subtotal >= 100 ? 0 : 5;
    const list = element("ul", { "aria-label": "Lines" });
    for (const line of lines) {
      const quantity = Object.assign(document.createElement("input"), {
        type: "number",
        min: "1",
        value: String(line.quantity),
      });
      quantity.addEventListener("input", () => {
        line.quantity = Number(quantity.value);
        render();
      });
      const remove = element("button", {}, "Remove");
      remove.addEventListener("click", () => {
        lines.splice(lines.indexOf(line), 1);
        render();
      });
      list.append(
        element(
          "li",
          { "aria-label": line.product },
          `${line.product} ${price(line.price)} `,
          element("label", {}, "Quantity ", quantity),
          remove,
        ),
      );
    }
    const amount = (label: string, value: string) => [
      element("dt", {}, label),
      element("dd", {}, value),
    ];
    root.replaceChildren(
      element("h2", {}, `My cart (${String(items)} ${items === 1 ? "item" : "items"})`),
      lines.length === 0 ? element("p", {}, "Your cart is empty") : list,
      element(
        "dl",
        {},
        ...amount("Subtotal", price(subtotal)),
        ...amount("Shipping", shipping === 0 ? "Free" : price(shipping)),
        ...amount("Total", price(subtotal + shipping)),
      ),
    );
  };
  render();
};
