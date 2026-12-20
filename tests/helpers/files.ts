import fs from 'node:fs';
import path from 'node:path';

/**
 * dir 以下を再帰的にたどり、名前が exts のどれかで終わるファイルの絶対パスを返す。
 * dir がなければ空の配列を返す（記事やプロジェクトがまだない状態でもテストが落ちないように）。
 */
export function walkFiles(dir: string, exts: readonly string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) results.push(full);
  }
  return results;
}
