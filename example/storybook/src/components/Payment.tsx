import { Button, Card, Field, FormatNumber, HStack, Input, RadioCard, Stack } from "@chakra-ui/react";
import { useState } from "react";
import { type CardDetails, cardErrors, type Paid, pay } from "./payment";

export interface PaymentProps {
  /** The amount to pay, in dollars. */
  amount: number;
  /** Called with the payment once it can be made. */
  onPay?: (payment: Paid) => void;
}

const fields: { key: keyof CardDetails; label: string; placeholder: string }[] = [
  { key: "name", label: "Name on card", placeholder: "Ada Lovelace" },
  { key: "number", label: "Card number", placeholder: "4242 4242 4242 4242" },
  { key: "expiry", label: "Expiry", placeholder: "MM/YY" },
  { key: "cvc", label: "CVC", placeholder: "123" },
];

/**
 * A payment method, by card or with PayPal. The card is checked as it's typed: a field shows its
 * error once it's changed, and paying by card waits for a card that can be used.
 */
export const Payment = ({ amount, onPay }: PaymentProps) => {
  const [method, setMethod] = useState<"card" | "paypal">("card");
  const [card, setCard] = useState<CardDetails>({ name: "", number: "", expiry: "", cvc: "" });
  const [changed, setChanged] = useState<Partial<Record<keyof CardDetails, true>>>({});
  const errors = cardErrors(card);
  const ready = method === "paypal" || Object.keys(errors).length === 0;

  const submit = () => {
    const { paid } = pay(method, card);
    if (paid) {
      onPay?.(paid);
    }
  };

  return (
    <Card.Root w="sm" maxW="full" variant="outline">
      <Card.Header>
        <Card.Title>Payment method</Card.Title>
      </Card.Header>
      <Card.Body gap="4">
        <RadioCard.Root
          value={method}
          onValueChange={({ value }) => setMethod(value === "paypal" ? "paypal" : "card")}
          aria-label="Payment method"
        >
          <HStack>
            {[
              { value: "card", label: "Card" },
              { value: "paypal", label: "PayPal" },
            ].map((option) => (
              <RadioCard.Item
                key={option.value}
                value={option.value}
                flex="1"
                data-testid={`payment-method-${option.value}`}
              >
                <RadioCard.ItemHiddenInput />
                <RadioCard.ItemControl>
                  <RadioCard.ItemText>{option.label}</RadioCard.ItemText>
                  <RadioCard.ItemIndicator />
                </RadioCard.ItemControl>
              </RadioCard.Item>
            ))}
          </HStack>
        </RadioCard.Root>
        {method === "card" && (
          <Stack gap="3">
            {fields.map(({ key, label, placeholder }) => (
              <Field.Root key={key} invalid={changed[key] && errors[key] !== undefined}>
                <Field.Label>{label}</Field.Label>
                <Input
                  data-testid={`payment-${key}`}
                  value={card[key]}
                  placeholder={placeholder}
                  onChange={(event) => {
                    setCard({ ...card, [key]: event.target.value });
                    setChanged({ ...changed, [key]: true });
                  }}
                />
                <Field.ErrorText>{errors[key]}</Field.ErrorText>
              </Field.Root>
            ))}
          </Stack>
        )}
      </Card.Body>
      <Card.Footer>
        <Button w="full" disabled={!ready} onClick={submit} data-testid="payment-submit">
          {method === "paypal" ? (
            "Continue with PayPal"
          ) : (
            <>
              Pay <FormatNumber value={amount} style="currency" currency="USD" />
            </>
          )}
        </Button>
      </Card.Footer>
    </Card.Root>
  );
};
