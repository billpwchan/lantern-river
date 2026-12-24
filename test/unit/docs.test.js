// The guide points into the code: every file and every link it names is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const md = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return /^(node_modules|dist|\.git)$/.test(n) ? [] : statSync(p).isDirectory() ? md(p) : n.endsWith('.md') ? [p] : []; });

for (const f of md(ROOT)) {
  test(relative(ROOT, f), () => {
    const text = readFileSync(f, 'utf8'), gone = [];
    for (const m of text.matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)) if (!existsSync(join(dirname(f), decodeURI(m[1])))) gone.push(m[1]);
    for (const m of text.matchAll(/(?:src|href)="(?!https?:|#)([^"#]+)"/g)) if (!existsSync(join(dirname(f), decodeURI(m[1])))) gone.push(m[1]);
    for (const m of text.matchAll(/`((?:src|test|tools|docs|public|deploy)\/[\w./-]+)/g)) if (!existsSync(join(ROOT, m[1])) && !/local/.test(m[1])) gone.push(m[1]);
    assert.deepEqual(gone, []);
  });
}
