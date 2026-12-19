// A Vitest tag expression, parsed as Vitest parses `--tags-filter` (a port of Vitest 5.1.2's
// `parseTagsExpression`, `dist/chunks/run.*.js`: not public API): `and`/`&&`, `or`/`||`,
// `not `/`!`, parentheses, `*` wildcards, Vitest's syntax errors; a single `&` or `|` part of a tag's
// name (`@x&y`: where Vitest's own loops forever). Any whitespace separates (a newline, a carriage
// return too: a `tags` written over lines), where Vitest's skips a space or a tab alone and reads
// the others into a tag's name (no Gherkin tag has one). But a tag (or a wildcard) no test
// has isn't an error, as Vitest's filter has it: it matches nothing, as in cucumber (support code
// is shared by projects whose features differ). A `"@lotun/vitest-cucumber"` hook's `tags`
// (`./vitestCucumber.ts`; a `"@cucumber/cucumber"` one's keep cucumber's). Anywhere.

type Token =
  | { type: "TAG"; value: string }
  | { type: "AND" | "OR" | "NOT" | "LPAREN" | "RPAREN" | "EOF" };

type TagNode =
  | { type: "tag"; value: string; pattern: RegExp | null }
  | { type: "not"; operand: TagNode }
  | { type: "and" | "or"; left: TagNode; right: TagNode };

const isOperatorAt = (rest: string) =>
  /^and(?:\s|\)|$)/i.test(rest) ||
  /^or(?:\s|\)|$)/i.test(rest) ||
  /^not\s/i.test(rest);

/**
 * Where a tag name ends: whitespace, `(`, `)`, `!`, or the operators `&&` and `||`. A single `&` or
 * `|` is part of the name (`@x&y`): where Vitest 5.1.2's own loop reads nothing and never ends.
 */
const endsTag = (rest: string) =>
  /^[\s()!]/.test(rest) || rest.startsWith("&&") || rest.startsWith("||");

const tokenize = (expression: string): Token[] => {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expression.length) {
    const rest = expression.slice(i);
    const char = expression[i];
    if (/\s/.test(char)) {
      i++;
    } else if (char === "(") {
      tokens.push({ type: "LPAREN" });
      i++;
    } else if (char === ")") {
      tokens.push({ type: "RPAREN" });
      i++;
    } else if (char === "!") {
      tokens.push({ type: "NOT" });
      i++;
    } else if (rest.startsWith("&&")) {
      tokens.push({ type: "AND" });
      i += 2;
    } else if (rest.startsWith("||")) {
      tokens.push({ type: "OR" });
      i += 2;
    } else if (/^and(?:\s|\)|$)/i.test(rest)) {
      tokens.push({ type: "AND" });
      i += 3;
    } else if (/^or(?:\s|\)|$)/i.test(rest)) {
      tokens.push({ type: "OR" });
      i += 2;
    } else if (/^not\s/i.test(rest)) {
      tokens.push({ type: "NOT" });
      i += 3;
    } else {
      let tag = "";
      while (i < expression.length && !endsTag(expression.slice(i))) {
        // `and`, `or`, `not` are operators only at a tag's start (`demand`, `cannot` are tags).
        if (tag === "" && isOperatorAt(expression.slice(i))) {
          break;
        }
        tag += expression[i];
        i++;
      }
      tokens.push({ type: "TAG", value: tag });
    }
  }
  tokens.push({ type: "EOF" });
  return tokens;
};

const formatTokenType = (type: Token["type"]) =>
  ({
    TAG: "tag",
    AND: "and",
    OR: "or",
    NOT: "not",
    LPAREN: "(",
    RPAREN: ")",
    EOF: "end of expression",
  })[type];

const formatToken = (token: Token) =>
  token.type === "TAG" ? token.value : formatTokenType(token.type);

const wildcardRegex = (pattern: string) =>
  new RegExp(
    `^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`,
  );

/** Parses `expression`: what evaluates a test's tags. */
export const parseVitestTagExpression = (expression: string) => {
  const tokens = tokenize(expression);
  let position = 0;
  const peek = (): Token => tokens[position] ?? { type: "EOF" };
  const next = (): Token => tokens[position++] ?? { type: "EOF" };
  const unexpected = (): never => {
    const token = peek();
    throw new Error(
      token.type === "EOF"
        ? `Invalid tags expression: unexpected end of expression in "${expression}"`
        : `Invalid tags expression: unexpected "${formatToken(token)}" in "${expression}"`,
    );
  };
  const expect = (type: Token["type"]) => {
    const token = next();
    if (token.type !== type) {
      throw new Error(
        type === "RPAREN" && token.type === "EOF"
          ? `Invalid tags expression: missing closing ")" in "${expression}"`
          : `Invalid tags expression: expected "${formatTokenType(type)}" but got "${formatToken(token)}" in "${expression}"`,
      );
    }
  };
  const tagNode = (value: string): TagNode => ({
    type: "tag",
    value,
    pattern: value.includes("*") ? wildcardRegex(value) : null,
  });
  const primary = (): TagNode => {
    const token = peek();
    if (token.type === "LPAREN") {
      next();
      const node = or();
      expect("RPAREN");
      return node;
    }
    if (token.type === "TAG") {
      next();
      return tagNode(token.value);
    }
    return unexpected();
  };
  const unary = (): TagNode => {
    if (peek().type === "NOT") {
      next();
      return { type: "not", operand: unary() };
    }
    return primary();
  };
  const and = (): TagNode => {
    let left = unary();
    while (peek().type === "AND") {
      next();
      left = { type: "and", left, right: unary() };
    }
    return left;
  };
  const or = (): TagNode => {
    let left = and();
    while (peek().type === "OR") {
      next();
      left = { type: "or", left, right: and() };
    }
    return left;
  };
  const tree = or();
  if (peek().type !== "EOF") {
    unexpected();
  }
  const evaluate = (node: TagNode, tags: readonly string[]): boolean => {
    switch (node.type) {
      case "tag":
        return node.pattern
          ? tags.some((tag) => node.pattern?.test(tag))
          : tags.includes(node.value);
      case "not":
        return !evaluate(node.operand, tags);
      case "and":
        return evaluate(node.left, tags) && evaluate(node.right, tags);
      case "or":
        return evaluate(node.left, tags) || evaluate(node.right, tags);
    }
  };
  return { evaluate: (tags: string[]) => evaluate(tree, tags) };
};
