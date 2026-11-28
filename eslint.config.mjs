/**
 * ESLint Flat Configuration for Firestore Security Rules Auditing.
 *
 * Feature Overview:
 * Configures `@firebase/eslint-plugin-security-rules` to lint `DRAFT_firestore.rules`
 * and `firestore.rules` while ignoring compiled build artifacts in `dist/`.
 *
 * Use Cases:
 * 1. Automated Security Verification: Running `npx eslint firestore.rules` after every
 *    security rule edit to ensure zero syntax or privilege-escalation issues.
 */

import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
