import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";
import ts from "typescript-eslint";

export default ts.config(
  { ignores: ["dist", "node_modules", ".data", ".vercel", "ai-worker/.wrangler"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ["src/**/*.{ts,tsx}"], ...hooks.configs.flat.recommended, languageOptions: { globals: globals.browser } },
  { files: ["public/**/*.js"], languageOptions: { globals: globals.browser } },
  { files: ["server/**/*.ts", "api/**/*.ts", "tests/**/*.ts", "*.ts", "*.js"], languageOptions: { globals: globals.node } },
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } }
);
