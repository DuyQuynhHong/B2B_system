import stylistic from '@stylistic/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

// Prettier preserves inline NestJS decorators. Require a newline after each
// declaration decorator; parameter decorators such as @Body() stay inline.
const decoratorNewline = {
  meta: {
    type: 'layout',
    fixable: 'whitespace',
    schema: [],
    messages: {
      newline: 'Put each declaration decorator on its own line.',
    },
  },
  create(context) {
    const declarations = new Set([
      'ClassDeclaration',
      'ClassExpression',
      'MethodDefinition',
      'PropertyDefinition',
      'AccessorProperty',
      'TSAbstractMethodDefinition',
      'TSAbstractPropertyDefinition',
    ]);

    return {
      Decorator(node) {
        if (!declarations.has(node.parent.type)) {
          return;
        }

        const source = context.sourceCode;
        const next = source.getTokenAfter(node, { includeComments: true });

        if (!next || node.loc.end.line !== next.loc.start.line) {
          return;
        }

        const indentation = source.lines[node.loc.start.line - 1].match(/^\s*/)[0];

        context.report({
          node,
          messageId: 'newline',
          fix(fixer) {
            return fixer.replaceTextRange([node.range[1], next.range[0]], '\n' + indentation);
          },
        });
      },
    };
  },
};

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/generated/**',
      '**/dist/**',
      '**/dist-test/**',
      '**/coverage/**',
      '**/.npm-cache/**',
      '**/build/**',
      '**/*.min.js',
      '**/.next/**',
      '**/next-env.d.ts',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@stylistic': stylistic,
      project: { rules: { 'decorator-newline': decoratorNewline } },
    },
    rules: {
      curly: ['error', 'all'],
      'one-var': ['error', 'never'],
      'project/decorator-newline': 'error',
      '@stylistic/lines-between-class-members': ['error', 'always'],
      '@stylistic/padding-line-between-statements': [
        'error',
        {
          blankLine: 'always',
          prev: '*',
          next: [
            'return',
            'throw',
            'if',
            'for',
            'while',
            'switch',
            'try',
            'class',
            'function',
            'export',
          ],
        },
        { blankLine: 'always', prev: 'block-like', next: '*' },
        { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
        { blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
      ],
    },
  },
  {
    files: ['**/*.{cjs,cts}'],
    languageOptions: { sourceType: 'commonjs' },
  },
];
