/**
 * 2 つのビルド結果（dist）を比べ、リファクタリングで出力が変わっていないかを確かめる。
 *
 *   node scripts/compare-dist.ts <基準の dist> <比べる dist>
 *
 * ビルドのたびに変わりうる値（Astro のスコープ用ハッシュ data-astro-cid-*、/_astro/ のファイル名の
 * ハッシュ、CSP の sha256 値）はそろえてから比べる。HTML はタグごとに改行して差分を読みやすくする。
 * 差分がなければ終了コード 0、あれば `diff -ru` の結果を出して 1 で終わる。
 * CSP のハッシュそのものが正しいかは tests/postbuild/dist-audit.test.ts が確かめる。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TEXT_EXTS = new Set([
  '.html',
  '.css',
  '.js',
  '.xml',
  '.txt',
  '.svg',
  '.json',
  '.webmanifest',
]);
const HASHED_ASSET = /^(_astro\/.+?)\.[A-Za-z0-9_-]{5,12}(\.[a-z0-9]+)$/;

function listFiles(root: string, dir = root): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...listFiles(root, full));
    else results.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return results;
}

/** /_astro/BaseLayout.B4xKYwxH.css → _astro/BaseLayout.[hash].css */
export function normalizePath(relativePath: string): string {
  return relativePath.replace(HASHED_ASSET, '$1.[hash]$2');
}

export function normalizeText(text: string, ext: string): string {
  let out = text
    .replace(/data-astro-cid-[a-z0-9]+/g, 'data-astro-cid-*')
    .replace(/\/_astro\/([^"'()\s]+?)\.[A-Za-z0-9_-]{5,12}(\.[a-z0-9]+)/g, '/_astro/$1.[hash]$2')
    .replace(/sha256-[A-Za-z0-9+/=]{43,44}/g, 'sha256-[hash]');
  if (ext === '.html') out = out.replace(/>\s*</g, '>\n<');
  if (ext === '.css' || ext === '.html') out = out.replace(/}/g, '}\n');
  return out;
}

function snapshot(root: string, outDir: string): void {
  const seen = new Map<string, string>();
  for (const file of listFiles(root)) {
    const normalized = normalizePath(file);
    const previous = seen.get(normalized);
    if (previous) {
      throw new Error(`${root}: ${previous} と ${file} が同じ名前にそろってしまう`);
    }
    seen.set(normalized, file);
    const target = path.join(outDir, normalized);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const ext = path.extname(file).toLowerCase();
    const source = path.join(root, file);
    if (TEXT_EXTS.has(ext)) {
      fs.writeFileSync(target, normalizeText(fs.readFileSync(source, 'utf8'), ext));
    } else {
      fs.copyFileSync(source, target);
    }
  }
}

function main(): number {
  const [baseDir, headDir] = process.argv.slice(2);
  if (!baseDir || !headDir) {
    console.error('使い方: node scripts/compare-dist.ts <基準の dist> <比べる dist>');
    return 2;
  }
  for (const dir of [baseDir, headDir]) {
    if (!fs.existsSync(dir)) {
      console.error(`${dir} がありません`);
      return 2;
    }
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'compare-dist-'));
  const base = path.join(work, 'base');
  const head = path.join(work, 'head');
  try {
    snapshot(baseDir, base);
    snapshot(headDir, head);
    const result = spawnSync('diff', ['-ru', 'base', 'head'], { cwd: work, encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status === 0) {
      console.log('dist に差分はありません。');
      return 0;
    }
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    console.log('\ndist に差分があります（上の diff）。意図した変更だけかを確かめてください。');
    return 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}
