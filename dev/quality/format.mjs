import fs from 'node:fs';
import path from 'node:path';
import * as prettier from 'prettier';
import java from 'prettier-plugin-java';
// Package-managed tools and generated food data are intentionally outside this check.
const app = 'Shike/app/src';
const files = [
  ...fs
    .readdirSync(`${app}/main/assets`)
    .filter((f) => f !== 'foods.js' && /\.(js|html|css)$/.test(f))
    .map((f) => `${app}/main/assets/${f}`),
  ...['main', 'test'].flatMap((k) => {
    const dir = `${app}/${k}/java/cn/shike/diary`;
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.java'))
      .map((f) => `${dir}/${f}`);
  }),
  ...[
    'dev/qaapp/CheckServices.java',
    'dev/flow/DiaryFlow.java',
    'dev/PlanContract.java',
    'dev/quality/format.mjs',
    'dev/quality/review.mjs',
    'dev/quality/accessibility.mjs',
    'dev/usability.mjs',
    'dev/buddy.mjs',
    'dev/edges.mjs',
    'dev/routefocus.mjs',
    'dev/agenda.mjs',
    'dev/export-data.mjs',
    'dev/map-sample.js',
    'dev/browsertest.mjs',
    'dev/experience.mjs',
    'dev/preview.mjs',
    'dev/board.mjs',
    'dev/previewtest.mjs',
    'dev/bundle.mjs',
    'dev/layout.mjs',
  ],
];
const write = process.argv.includes('--write');
let changed = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const options = {
    filepath: path.resolve(file),
    plugins: file.endsWith('.java') ? [java] : [],
    printWidth: 110,
    tabWidth: file.endsWith('.java') ? 4 : 2,
    semi: true,
    singleQuote: true,
    trailingComma: 'es5',
    endOfLine: 'lf',
    embeddedLanguageFormatting: 'off',
  };
  const formatted = await prettier.format(source, options);
  if (source !== formatted) {
    if (write) fs.writeFileSync(file, formatted);
    else console.log('Needs formatting:', file);
    changed++;
  }
}
console.log(files.length, 'files checked,', changed, write ? 'formatted' : 'pending');
if (!write && changed) process.exitCode = 1;
