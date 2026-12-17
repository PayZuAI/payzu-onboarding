// The same rules as the API's (`apps/api/eslint.config.mjs`), plus the React hooks rules for the packages that ship
// components. Generated types and build output are not linted.
import js from '@eslint/js';
import prettierPlugin from 'eslint-plugin-prettier/recommended';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const LOOP_LET =
  "VariableDeclaration[kind='let']:not(ForStatement > VariableDeclaration):not(ForInStatement > VariableDeclaration):not(ForOfStatement > VariableDeclaration)";

export default tseslint.config(
  {
    ignores: [
      '**/dist/',
      '**/node_modules/',
      '**/generated/',
      'android/',
      'ios/',
      '**/.venv/',
      'packages/python/',
      'packages/go/',
      'packages/java/',
      'packages/php/',
      'packages/ruby/',
      'examples/expo/.expo/',
      'packages/react-native/expo.js',
      'packages/react-native/expo.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettierPlugin,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: LOOP_LET, message: 'use const' },
        { selector: "VariableDeclaration[kind='var']", message: 'use const' },
      ],
      eqeqeq: ['error', 'always'],
      'no-else-return': ['error', { allowElseIf: false }],
      'no-nested-ternary': 'error',
      'max-depth': ['error', 3],
      'no-inline-comments': 'error',
    },
  },
  {
    files: ['**/*.tsx', 'packages/react-native/src/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs['recommended-latest'].rules,
  },
  {
    files: ['scripts/**', 'examples/backend/**', '**/*.config.js', '**/babel.config.js', '**/app.plugin.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['examples/web/**'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/test/**'],
    languageOptions: { globals: { ...globals.node, ...globals.browser, ...globals.jest } },
  },
  {
    files: ['**/test/**', 'scripts/**', 'examples/**', '**/*.config.js', '**/babel.config.js', '**/app.plugin.js'],
    rules: {
      'no-restricted-syntax': 'off',
      'max-depth': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
);
