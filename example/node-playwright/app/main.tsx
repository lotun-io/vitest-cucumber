// The shop, as the steps open it: the cart with the lines its address gives, as JSON
// (`/cart?lines=[…]`), or the payment form (`/payment`), Chakra UI's components
// (`src/components/`). What a payment paid is shown, for the steps to read.
import { ChakraProvider, defaultSystem, Stack, Text } from "@chakra-ui/react";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Cart } from "../src/components/Cart.tsx";
import { Payment } from "../src/components/Payment.tsx";
import type { Paid } from "../src/components/payment.ts";

const PaymentPage = () => {
  const [paid, setPaid] = useState<Paid>();
  return (
    <Stack gap="4">
      <Payment amount={84.97} onPay={setPaid} />
      <Text role="status" data-testid="payment-status">
        {paid?.method === "card" && `Paid by the card ending ${paid.last4}`}
        {paid?.method === "paypal" && "Paid with PayPal"}
      </Text>
    </Stack>
  );
};

const lines = JSON.parse(new URLSearchParams(location.search).get("lines") ?? "[]");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ChakraProvider value={defaultSystem}>
      {location.pathname === "/payment" ? <PaymentPage /> : <Cart lines={lines} />}
    </ChakraProvider>
  </StrictMode>,
);
