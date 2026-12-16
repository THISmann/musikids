import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "node_modules", "scripts/out"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked, jsxA11y.flatConfigs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // `role` sur nos composants (RequireRole, StaffShell) désigne l'espace enseignant/admin, pas un rôle ARIA.
      "jsx-a11y/aria-role": ["error", { ignoreNonDOM: true }],
      // Les options radio (.opt) placent leur intitulé dans <div><b>…</b></div>, soit 3 niveaux sous <label>.
      "jsx-a11y/label-has-associated-control": ["error", { depth: 3 }],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      "@typescript-eslint/consistent-type-imports": "error",
      // Retirer des champs privés par déstructuration : `const { teacherId: _t, ...publicRow } = row`.
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true, varsIgnorePattern: "^_", argsIgnorePattern: "^_" }],
      // Sécurité : pas d'évaluation dynamique ni d'injection HTML.
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-restricted-syntax": [
        "error",
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Injection HTML interdite (XSS)." },
        { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML)$/]", message: "Utiliser textContent ou React." },
        { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: "Injection HTML interdite (XSS)." },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "zod", message: "Importer z depuis src/config/zod (configuration compatible CSP)." }] },
      ],
    },
  },
  {
    files: ["src/config/zod.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    files: ["**/*.test.{ts,tsx}", "src/test/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/unbound-method": "off",
    },
  },
  {
    // Le routeur ne déclare que des composants chargés à la demande, jamais rafraîchis à chaud.
    files: ["src/app/router.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
);
