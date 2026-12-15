import { Given } from "@lotun/vitest-cucumber";

// `Given a cart`, or `Given a cart:` with a data table or a JSON doc string.
Given("a cart(:)", (world, { dataTable, docString }) => {
  const lines = dataTable?.hashes() ?? JSON.parse(docString?.content ?? "[]");
  for (const { product, quantity } of lines) {
    world.cart.add(product, Number(quantity));
  }
});
