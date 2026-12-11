import { expect, test } from "vitest";
import type { FeatureSource } from "../../../utils/featureSource.ts";
import {
  gherkin,
  gherkinLanguage,
  highlightable,
  tokensOf,
} from "../gherkin.ts";

/** Prism's token, as the test reads it. */
class Token {
  type: string;
  content: unknown;
  alias?: string;
  constructor(type: string, content: unknown, alias?: string) {
    this.type = type;
    this.content = content;
    this.alias = alias;
  }
}

const feature: FeatureSource = {
  fileName: "./src/Cart.feature",
  source: "\n@ui\nFeature: Cart\n  Scenario: Empty\n",
  spans: [
    [1, 3, "type.tag"],
    [5, 7, "keyword"],
    [21, 8, "keyword"],
  ],
};

test("a feature's tokens: its spans shifted by the text the highlighter trimmed, the text between them as it is, line by line", () => {
  const code = feature.source.trim();
  expect(tokensOf(Token, code, feature)).toEqual([
    new Token("type", "@ui", "tag"),
    "\n",
    new Token("keyword", "Feature"),
    ": Cart",
    "\n",
    "  ",
    new Token("keyword", "Scenario"),
    ": Empty",
  ]);
});

test("the language: `lotun-gherkin`, no grammar, the hook replacing a known feature's tokens, nothing else's (a project's own `gherkin` neither)", () => {
  const hooks: ((env: {
    language: string;
    code: string;
    tokens: unknown[];
  }) => void)[] = [];
  const prism = {
    Token,
    languages: {} as Record<string, unknown>,
    hooks: {
      add: (_name: string, hook: (typeof hooks)[number]) => hooks.push(hook),
    },
  };
  gherkin(prism);
  expect(gherkinLanguage).toBe("lotun-gherkin");
  expect(prism.languages).toEqual({ "lotun-gherkin": {} });
  expect(hooks).toHaveLength(1);
  highlightable(feature);
  const env = (language: string, code: string) => {
    const it = { language, code, tokens: ["as it was"] as unknown[] };
    hooks[0]?.(it);
    return it.tokens;
  };
  expect(env("lotun-gherkin", feature.source.trim())).toEqual(
    tokensOf(Token, feature.source.trim(), feature),
  );
  expect(env("lotun-gherkin", "Feature: Other")).toEqual(["as it was"]);
  expect(env("gherkin", feature.source.trim())).toEqual(["as it was"]);
  expect(env("javascript", feature.source.trim())).toEqual(["as it was"]);
});
