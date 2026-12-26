// The browser walkthrough's cart, DOM code: not quoted (the page says what it renders).
export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

const formatPrice = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Renders a cart of `lines` into `container`, its amounts updated as a quantity changes. */
export const renderCart = (container: HTMLElement, lines: CartLine[]) => {
  const amount = (name: string) => {
    const element = document.createElement("p");
    element.dataset.testid = `cart-${name}`;
    return element;
  };
  const subtotal = amount("subtotal");
  const shipping = amount("shipping");
  const total = amount("total");
  const update = () => {
    const sum = lines.reduce(
      (all, { price, quantity }) => all + price * quantity,
      0,
    );
    const cost = sum >= 100 ? 0 : 5;
    subtotal.textContent = formatPrice(sum);
    shipping.textContent = cost === 0 ? "Free" : formatPrice(cost);
    total.textContent = formatPrice(sum + cost);
  };
  const items = lines.map((line) => {
    const item = document.createElement("div");
    item.dataset.testid = `cart-line-${line.product}`;
    const input = document.createElement("input");
    input.type = "number";
    input.dataset.testid = "cart-line-quantity";
    input.value = String(line.quantity);
    input.addEventListener("input", () => {
      line.quantity = Number(input.value);
      update();
    });
    item.append(line.product, input);
    return item;
  });
  update();
  container.replaceChildren(...items, subtotal, shipping, total);
};
