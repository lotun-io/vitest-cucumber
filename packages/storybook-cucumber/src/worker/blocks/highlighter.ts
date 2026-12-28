// The features' Gherkin language (`./gherkin.ts`) on Storybook's highlighter, the one addon-docs' `Source`
// draws with: `storybook/internal/components` is no preview global, so its one copy is the
// bundle's (Vite's pre-bundle in `storybook dev`). Imported by the docs block for this alone. Browser-safe.
import { SyntaxHighlighter } from "storybook/internal/components";
import { gherkin, gherkinLanguage } from "./gherkin.ts";

SyntaxHighlighter.registerLanguage(gherkinLanguage, gherkin);
