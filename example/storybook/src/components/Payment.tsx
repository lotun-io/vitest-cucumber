import { Button, Card, Field, FormatNumber, HStack, Input, RadioCard, Stack } from "@chakra-ui/react";
import { useState } from "react";
import { type CardDetails, type CardErrors, cardErrors, lastFour } from "./payment";

/** A payment, as it's made: by card (its last four digits), or with PayPal. */
export type Paid = { method: "card"; last4: string } | { method: "paypal" };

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

/** A payment method, by card (checked before it's paid) or with PayPal. */
export const Payment = ({ amount, onPay }: PaymentProps) => {
  const [method, setMethod] = useState<"card" | "paypal">("card");
  const [card, setCard] = useState<CardDetails>({ name: "", number: "", expiry: "", cvc: "" });
  const [errors, setErrors] = useState<CardErrors>({});

  const pay = () => {
    if (method === "paypal") {
      onPay?.({ method });
      return;
    }
    const found = cardErrors(card);
    setErrors(found);
    if (Object.keys(found).length === 0) {
      onPay?.({ method, last4: lastFour(card.number) });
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
              <RadioCard.Item key={option.value} value={option.value} flex="1">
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
              <Field.Root key={key} invalid={errors[key] !== undefined}>
                <Field.Label>{label}</Field.Label>
                <Input
                  value={card[key]}
                  placeholder={placeholder}
                  onChange={(event) => setCard({ ...card, [key]: event.target.value })}
                />
                <Field.ErrorText>{errors[key]}</Field.ErrorText>
              </Field.Root>
            ))}
          </Stack>
        )}
      </Card.Body>
      <Card.Footer>
        <Button w="full" onClick={pay}>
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
