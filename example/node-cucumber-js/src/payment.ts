/** What a card payment is checked for, before it's made: plain rules, no UI. */
export interface CardDetails {
  name: string;
  number: string;
  expiry: string;
  cvc: string;
}

/** Each field's error, by field (none if the card can be used), as of `today`. */
export type CardErrors = Partial<Record<keyof CardDetails, string>>;

/** Whether `digits` passes the Luhn checksum every card number has. */
const luhn = (digits: string) => {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }
  return sum % 10 === 0;
};

export const cardErrors = (card: CardDetails, today = new Date()): CardErrors => {
  const errors: CardErrors = {};
  if (card.name.trim() === "") {
    errors.name = "Enter the name on the card";
  }
  const digits = card.number.replaceAll(" ", "");
  if (!/^\d{16}$/.test(digits) || !luhn(digits)) {
    errors.number = "Enter a valid card number";
  }
  const expiry = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(card.expiry);
  if (!expiry) {
    errors.expiry = "Enter the expiry as MM/YY";
  } else {
    // A card works until its expiry month's end.
    const end = new Date(2000 + Number(expiry[2]), Number(expiry[1]), 1);
    if (end <= today) {
      errors.expiry = "The card has expired";
    }
  }
  if (!/^\d{3}$/.test(card.cvc)) {
    errors.cvc = "Enter the 3-digit security code";
  }
  return errors;
};

/** A card number's last four digits: all a payment keeps of it. */
export const lastFour = (number: string) => number.replaceAll(" ", "").slice(-4);

/** A payment, as it's made: by card (its last four digits), or with PayPal. */
export type Paid = { method: "card"; last4: string } | { method: "paypal" };

/**
 * A payment with `method`: with PayPal at once, by card once `card` can be used, as of `today`
 * (else `errors` says why it can't, and nothing is `paid`).
 */
export const pay = (
  method: Paid["method"],
  card: CardDetails,
  today = new Date(),
): { paid?: Paid; errors: CardErrors } => {
  if (method === "paypal") {
    return { paid: { method }, errors: {} };
  }
  const errors = cardErrors(card, today);
  return Object.keys(errors).length === 0
    ? { paid: { method, last4: lastFour(card.number) }, errors }
    : { errors };
};
