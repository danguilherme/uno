// Ports the rules of the former tslint.json (TSLint is deprecated) to ESLint.
import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

export default tseslint.config({
  files: ['src/**/*.ts'],
  languageOptions: {
    parser: tseslint.parser,
  },
  plugins: {
    '@typescript-eslint': tseslint.plugin,
    '@stylistic': stylistic,
  },
  rules: {
    // class-name
    '@typescript-eslint/naming-convention': [
      'error',
      { selector: ['class', 'interface'], format: ['PascalCase'] },
    ],
    // comment-format: check-space
    '@stylistic/spaced-comment': ['error', 'always', { markers: ['/'] }],
    // indent: spaces
    '@stylistic/no-tabs': 'error',
    // one-line: check-open-brace, check-whitespace
    '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: true }],
    // no-var-keyword
    'no-var': 'error',
    // semicolon: always, ignore-bound-class-methods
    '@stylistic/semi': ['error', 'always'],
    // whitespace: check-branch, check-decl, check-operator, check-module, check-separator, check-type
    '@stylistic/keyword-spacing': 'error',
    '@stylistic/space-infix-ops': 'error',
    '@stylistic/comma-spacing': 'error',
    '@stylistic/semi-spacing': 'error',
    // typedef-whitespace
    '@stylistic/type-annotation-spacing': 'error',
    // no-internal-module
    '@typescript-eslint/prefer-namespace-keyword': 'error',
    // no-trailing-whitespace
    '@stylistic/no-trailing-spaces': 'error',
    // no-null-keyword (like TSLint, strict comparisons against null are allowed)
    'no-restricted-syntax': [
      'error',
      {
        selector: 'Literal[raw="null"]:not(BinaryExpression[operator=/^[!=]==$/] > Literal)',
        message: 'Use undefined instead of null.',
      },
    ],
    // prefer-const
    'prefer-const': 'error',
  },
});
