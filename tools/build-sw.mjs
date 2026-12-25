// 產生 sw.js：列出所有檔案，並用內容算出版本號。改完任何檔案都要重跑 `npm run build`。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
export function render() {
  const files = ['index.html', 'manifest.webmanifest'];
  for (const dir of ['css', 'fonts', 'icons', 'js']) {
    for (const f of readdirSync(new URL(`${dir}/`, root)).sort()) if (!f.endsWith('.txt')) files.push(`${dir}/${f}`);
  }
  const hash = createHash('sha256');
  const template = readFileSync(new URL('tools/sw.template.js', root), 'utf8');
  hash.update(template);
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  return template
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')], null, 2));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('sw.js', root), render());
