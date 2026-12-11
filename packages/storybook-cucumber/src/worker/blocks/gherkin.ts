// Gherkin in Storybook's code blocks (`<Source language="lotun-gherkin" />`): a language
// registered on Storybook's highlighter (`storybook/internal/components`' `SyntaxHighlighter`,
// refractor's Prism, which addon-docs' `Source` draws with) with no grammar of its own: Prism's
// `after-tokenize` hook replaces its tokens by the feature's own highlights, which main made from
// the plan's parsed document (`../../core/stories/gherkinTokens.ts`: every dialect's keywords as
// the parser read them; Prism's own `gherkin` grammar is regexes over an old keyword list, without
// `Rule` or `Example` in any dialect).
// The hook finds a feature by the text the highlighter is given (`highlightable` first), which it
// trims: the spans shifted by what was trimmed. Spike: `tmp/docs-spike/` (Storybook 11.0.2).
// Registered by `./highlighter.ts`. Storybook's docs pages only (the docs block).
import type { FeatureSource } from "../../utils/featureSource.ts";

/** What the hook needs of Prism: its token class. */
interface PrismToken {
  new (type: string, content: unknown, alias?: string): unknown;
}

/** Prism as refractor gives a registered language: its token class, its hooks, its languages. */
interface Prism {
  Token: PrismToken;
  hooks: {
    add: (
      name: "after-tokenize",
      hook: (env: {
        language: string;
        code: string;
        tokens: unknown[];
      }) => void,
    ) => void;
  };
  languages: Record<string, unknown>;
}

/** The features the page shows, by the text the highlighter is given (trimmed). */
const byCode = new Map<string, FeatureSource>();

/** Feature `feature` may be drawn: the hook finds its highlights by its text. */
export const highlightable = (feature: FeatureSource) => {
  byCode.set(feature.source.trim(), feature);
};

/**
 * Prism's tokens of `code` (`feature`'s text as the highlighter has it, trimmed): its spans as
 * tokens (`type.alias`: Prism's type and alias), the text between them as it is, line by line.
 */
export const tokensOf = (
  Token: PrismToken,
  code: string,
  feature: FeatureSource,
): unknown[] => {
  const shift = feature.source.length - feature.source.trimStart().length;
  const spans = feature.spans.map(
    ([start, length, kind]) => [start - shift, length, kind] as const,
  );
  const tokens: unknown[] = [];
  let next = 0;
  for (const text of code.split("\n")) {
    const lineEnd = next + text.length;
    let at = next;
    for (const [start, length, kind] of spans) {
      if (start < at || start >= lineEnd) {
        continue;
      }
      if (start > at) {
        tokens.push(code.slice(at, start));
      }
      const [type = kind, alias] = kind.split(".");
      tokens.push(new Token(type, code.slice(start, start + length), alias));
      at = start + length;
    }
    if (at < lineEnd) {
      tokens.push(code.slice(at, lineEnd));
    }
    tokens.push("\n");
    next = lineEnd + 1;
  }
  tokens.pop();
  return tokens;
};

/**
 * The language's name: its own, not `gherkin`, which a project may register itself (Prism's
 * grammar, for its own code blocks), one registration replacing the other.
 */
export const gherkinLanguage = "lotun-gherkin";

/** The language: no grammar, the hook's tokens instead (the features' own). */
export const gherkin = Object.assign(
  (prism: Prism) => {
    prism.languages[gherkinLanguage] = {};
    prism.hooks.add("after-tokenize", (env) => {
      if (env.language !== gherkinLanguage) {
        return;
      }
      const feature = byCode.get(env.code);
      if (feature) {
        env.tokens = tokensOf(prism.Token, env.code, feature);
      }
    });
  },
  { displayName: gherkinLanguage, aliases: [] as string[] },
);
