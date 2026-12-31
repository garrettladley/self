import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import eslintPluginAstro from "eslint-plugin-astro";
import * as mdx from "eslint-plugin-mdx";
import css from "@eslint/css";
import betterTailwindcss from "eslint-plugin-better-tailwindcss";

const JS_FILES = ["**/*.{js,mjs,cjs,ts}"];

export default [
  {
    ignores: ["dist/", ".astro/", ".claude/", ".vercel/", "tmp/"],
  },
  {
    files: JS_FILES,
    ...js.configs.recommended,
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: config.files ?? JS_FILES,
  })),
  {
    ...mdx.flat,
    processor: mdx.createRemarkProcessor({
      lintCodeBlocks: true,
    }),
  },
  {
    files: ["**/*.{md,mdx}"],
    rules: {
      // `.remarkrc.json` only teaches the parser frontmatter and GFM. The rules
      // are set here, and stay off unless they are given an option.
      "mdx/heading-increment": ["error", { enabled: true }],
      "mdx/no-duplicate-definitions": ["error", { enabled: true }],
      "mdx/no-duplicate-headings": ["error", { enabled: true }],
      "mdx/no-undefined-references": ["error", {}],
      "mdx/no-unused-definitions": ["error", { enabled: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: ":matches(MDLink, MDImage, MDDefinition)[url='']",
          message: "Unexpected empty URL.",
        },
      ],
      "no-undef": "error",
      "no-unused-vars": "error",
    },
  },
  mdx.flatCodeBlocks,
  ...eslintPluginAstro.configs.recommended,
  ...eslintPluginAstro.configs["jsx-a11y-recommended"],
  {
    files: ["**/*.astro"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2025,
        Astro: "readonly",
      },
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      // Safari drops list semantics from styled lists (`list-style: none`,
      // flex, grid) unless `role="list"` restores them.
      "astro/jsx-a11y/no-redundant-roles": [
        "error",
        { nav: ["navigation"], ul: ["list"], ol: ["list"] },
      ],
    },
  },
  {
    files: JS_FILES,
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2025,
      },
    },
  },
  {
    files: ["**/*.{astro,js,jsx,mdx,ts,tsx}"],
    plugins: {
      "better-tailwindcss": betterTailwindcss,
    },
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/styles/global.css",
      },
    },
    rules: {
      "better-tailwindcss/enforce-canonical-classes": "error",
      "better-tailwindcss/no-unnecessary-whitespace": "error",
    },
  },
  {
    files: ["**/*.css"],
    language: "css/css",
    plugins: {
      css,
    },
    rules: {
      ...css.configs.recommended.rules,
      "css/no-invalid-at-rules": "off",
      "css/no-invalid-at-rule-placement": "off",
      "css/no-invalid-properties": "off",
      "css/use-baseline": "off",
    },
  },
];
