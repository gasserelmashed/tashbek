import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Arabic is the default (RTL): use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start)
  // so layouts mirror correctly. Physical left/right utilities are a lint error.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/(^|[\\s:\"'`])-?(ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r|text-left|text-right)-/]",
          message: "Use logical utilities (ms-, me-, ps-, pe-, start-, end-, text-start, text-end) instead of left/right.",
        },
        {
          selector: "TemplateElement[value.raw=/(^|[\\s:])-?(ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r|text-left|text-right)-/]",
          message: "Use logical utilities (ms-, me-, ps-, pe-, start-, end-, text-start, text-end) instead of left/right.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The iOS/Android shell has its own tooling.
    "mobile/**",
  ]),
]);

export default eslintConfig;
