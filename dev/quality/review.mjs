import { Linter } from 'eslint';
import javascript from '@eslint/js';
import globals from 'globals';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const path = 'Shike/app/src/main/assets/';
const files = Array.from(
  readFileSync(path + 'index.html', 'utf8').matchAll(/<script src="([^"]+)"/g),
  (m) => m[1]
);
const offsets = [];
let line = 1;
// The WebView loads classic scripts in order. Check cross-file references in the same scope.
const code = files
  .filter((f) => f !== 'foods.js' && !f.startsWith('vendor/'))
  .map((f) => {
    const part =
      readFileSync(path + f, 'utf8')
        .replace(/\r/g, '')
        .trimEnd() + '\n;\n';
    offsets.push({ file: f, start: line });
    line += part.split('\n').length - 1;
    return part;
  })
  .join('');
const linter = new Linter();
const config = {
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'script',
    globals: { ...globals.browser, FOODS: 'readonly' },
  },
  rules: {
    ...javascript.configs.recommended.rules,
    'no-unused-vars': [
      'warn',
      { vars: 'local', args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true },
    ],
    'no-unreachable-loop': 'error',
    'no-irregular-whitespace': ['error', { skipTemplates: true }],
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
    'no-self-compare': 'error',
    'no-constant-binary-expression': 'error',
    'no-useless-return': 'warn',
  },
};
const results = linter.verify(code, config).map((v) => {
  const src = offsets.findLast((e) => e.start <= v.line);
  return {
    file: src.file,
    line: v.line - src.start + 1,
    column: v.column,
    severity: v.severity,
    rule: v.ruleId,
    message: v.message,
  };
});
mkdirSync('dev/checks', { recursive: true });
writeFileSync('dev/checks/eslint-results.json', JSON.stringify(results, null, 2));
for (const x of results) console.log(x.file + ':' + x.line + ':' + x.column, x.rule, x.message);
console.log(
  files.length - 1,
  'scripts,',
  results.filter((x) => x.severity === 2).length,
  'errors,',
  results.filter((x) => x.severity === 1).length,
  'warnings'
);
if (results.length) process.exitCode = 1;
