import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
    ...nextVitals,
    ...nextTypescript,
    { rules: { "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }], "react-hooks/exhaustive-deps": "off", "@typescript-eslint/no-explicit-any": "off" } },
    globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "lib/pdfParser/pdf.js"]),
]);
