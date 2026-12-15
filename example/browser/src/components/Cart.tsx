import {
  Button,
  Card,
  Flex,
  FormatNumber,
  HStack,
  IconButton,
  NumberInput,
  Separator,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";

/** A line of the cart: a product, its price, how many. */
export interface CartLine {
  product: string;
  price: number;
  quantity: number;
}

export interface CartProps {
  /** The lines the cart starts with. */
  lines?: CartLine[];
  /** Called with the cart's lines when it's checked out. */
  onCheckout?: (lines: CartLine[]) => void;
}

/** Shipping's price, and the subtotal from which it's free. */
const shipping = 5;
const freeShippingFrom = 100;

const Price = ({ value }: { value: number }) => (
  <FormatNumber value={value} style="currency" currency="USD" />
);

/**
 * A shopping cart: each line's quantity changed or the line removed, its subtotal,
 * shipping (free from $100) and total, and a checkout with its lines.
 */
export const Cart = ({ lines: initial = [], onCheckout }: CartProps) => {
  const [lines, setLines] = useState(initial);
  const items = lines.reduce((count, line) => count + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const shippingCost = lines.length === 0 || subtotal >= freeShippingFrom ? 0 : shipping;

  const setQuantity = (product: string, quantity: number) => {
    setLines(lines.map((line) => (line.product === product ? { ...line, quantity } : line)));
  };

  return (
    <Card.Root w="sm" maxW="full" variant="outline">
      <Card.Header>
        <Card.Title data-testid="cart-title">
          My cart ({items} {items === 1 ? "item" : "items"})
        </Card.Title>
        <Text textStyle="sm" color="fg.muted">
          Free shipping on orders over <Price value={freeShippingFrom} />
        </Text>
      </Card.Header>
      <Card.Body gap="5">
        {lines.length === 0 ? (
          <Text color="fg.muted" data-testid="cart-empty">
            Your cart is empty
          </Text>
        ) : (
          <Stack as="ul" gap="4" aria-label="Lines">
            {lines.map((line) => (
              <Flex
                as="li"
                key={line.product}
                justify="space-between"
                gap="4"
                aria-label={line.product}
                data-testid={`cart-line-${line.product}`}
              >
                <Stack gap="1">
                  <Text fontWeight="medium">{line.product}</Text>
                  <Text textStyle="sm" color="fg.muted">
                    <Price value={line.price} />
                  </Text>
                  <Button
                    variant="plain"
                    size="xs"
                    alignSelf="flex-start"
                    px="0"
                    data-testid="cart-line-remove"
                    onClick={() => setLines(lines.filter((each) => each.product !== line.product))}
                  >
                    Remove
                  </Button>
                </Stack>
                <NumberInput.Root
                  unstyled
                  min={1}
                  max={10}
                  spinOnPress={false}
                  value={String(line.quantity)}
                  onValueChange={({ valueAsNumber }) => {
                    if (Number.isInteger(valueAsNumber)) {
                      setQuantity(line.product, valueAsNumber);
                    }
                  }}
                >
                  <HStack gap="2">
                    <NumberInput.DecrementTrigger asChild>
                      <IconButton variant="outline" size="xs" aria-label="One less">
                        −
                      </IconButton>
                    </NumberInput.DecrementTrigger>
                    <NumberInput.Input
                      aria-label="Quantity"
                      w="6ch"
                      textAlign="center"
                      data-testid="cart-line-quantity"
                    />
                    <NumberInput.IncrementTrigger asChild>
                      <IconButton variant="outline" size="xs" aria-label="One more">
                        +
                      </IconButton>
                    </NumberInput.IncrementTrigger>
                  </HStack>
                </NumberInput.Root>
              </Flex>
            ))}
          </Stack>
        )}
        <Separator />
        <Stack gap="2" as="dl">
          <Flex justify="space-between">
            <Text as="dt" color="fg.muted">
              Subtotal
            </Text>
            <Text as="dd" data-testid="cart-subtotal">
              <Price value={subtotal} />
            </Text>
          </Flex>
          <Flex justify="space-between">
            <Text as="dt" color="fg.muted">
              Shipping
            </Text>
            <Text as="dd" data-testid="cart-shipping">
              {shippingCost === 0 ? "Free" : <Price value={shippingCost} />}
            </Text>
          </Flex>
          <Flex justify="space-between" fontWeight="semibold">
            <Text as="dt">Total</Text>
            <Text as="dd" data-testid="cart-total">
              <Price value={subtotal + shippingCost} />
            </Text>
          </Flex>
        </Stack>
      </Card.Body>
      <Card.Footer>
        <Button
          w="full"
          disabled={lines.length === 0}
          onClick={() => onCheckout?.(lines)}
          data-testid="cart-checkout"
        >
          Check out
        </Button>
      </Card.Footer>
    </Card.Root>
  );
};
