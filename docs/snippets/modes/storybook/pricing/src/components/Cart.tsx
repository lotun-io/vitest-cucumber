// The Storybook walkthrough's cart: not quoted (`example/storybook`'s is the full one).
import { useState } from "react";

export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

const formatPrice = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

export const Cart = ({
  lines: initial = [],
  onCheckout,
}: {
  lines?: CartLine[];
  onCheckout?: (lines: CartLine[]) => void;
}) => {
  const [lines, setLines] = useState(initial);
  const subtotal = lines.reduce(
    (sum, { price, quantity }) => sum + price * quantity,
    0,
  );
  const shipping = lines.length === 0 || subtotal >= 100 ? 0 : 5;
  return (
    <section>
      {lines.map((line) => (
        <label
          key={line.product}
          data-testid={`cart-line-${line.product}`}
          style={{ display: "block" }}
        >
          {line.product}
          <input
            type="number"
            data-testid="cart-line-quantity"
            value={line.quantity || ""}
            onChange={({ target }) =>
              setLines(
                lines.map((each) =>
                  each === line
                    ? { ...each, quantity: Number(target.value) }
                    : each,
                ),
              )
            }
          />
        </label>
      ))}
      <p data-testid="cart-subtotal">{formatPrice(subtotal)}</p>
      <p data-testid="cart-shipping">
        {shipping === 0 ? "Free" : formatPrice(shipping)}
      </p>
      <p data-testid="cart-total">{formatPrice(subtotal + shipping)}</p>
      <button type="button" onClick={() => onCheckout?.(lines)}>
        Check out
      </button>
    </section>
  );
};
