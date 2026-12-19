import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CONTENT_DIR = path.join(process.cwd(), 'content');
const IMPORT_FROM_SRC = /^import .+ from ['"](\.\.\/)+src\//m;

function walkMdx(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkMdx(full));
    else if (/\.mdx?$/.test(entry.name)) results.push(full);
  }
  return results;
}

describe('Content Quality & Safety Audit', () => {
  const files = walkMdx(CONTENT_DIR);

  it('posts ディレクトリ命名規約（YYYY-MM-DD-slug）を満たす', () => {
    const postsDir = path.join(CONTENT_DIR, 'posts');
    if (!fs.existsSync(postsDir)) return;
    for (const entry of fs.readdirSync(postsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        expect(entry.name, `Invalid post dir name: ${entry.name}`).toMatch(
          /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/,
        );
      }
    }
  });

  it('本文に h1 を使わず、見出しレベルが飛んでいない', () => {
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      const body = raw.replace(/^---[\s\S]*?---\n?/, '').replace(/```[\s\S]*?```/g, '');
      const headings = [...body.matchAll(/^(#{1,6})\s+/gm)].map((m) => (m[1] ?? '').length);
      let prev = 1;
      for (const level of headings) {
        expect(level, `h1 is forbidden in body: ${file}`).toBeGreaterThanOrEqual(2);
        expect(level - prev, `Heading level jump in ${file}`).toBeLessThanOrEqual(1);
        prev = level;
      }
    }
  });

  it('Markdown 画像に非空の alt があり、相対参照アセットが同ディレクトリに実在する', () => {
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      const body = raw.replace(/```[\s\S]*?```/g, '');
      for (const match of body.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)) {
        const alt = (match[1] ?? '').trim();
        const src = (match[2] ?? '').trim();
        expect(alt.length, `Empty alt text in ${file} for ${src}`).toBeGreaterThan(0);
        if (src.startsWith('./') || (!src.startsWith('http') && !src.startsWith('/'))) {
          const resolved = path.resolve(path.dirname(file), src);
          expect(fs.existsSync(resolved), `Missing colocated asset ${src} in ${file}`).toBe(true);
        }
      }
    }
  });

  it('数式を使わない記事で math: true が立っていない（ブロック・インライン厳密判定）', () => {
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      const fmMatch = raw.match(/^---\n([\s\S]*?)\n---/);
      if (!fmMatch) continue;
      const hasMathFlag = /^math:\s*true\b/m.test(fmMatch[1] ?? '');
      if (hasMathFlag) {
        const body = raw.slice(fmMatch[0].length).replace(/```[\s\S]*?```/g, '');
        const hasBlockMath = /\$\$[\s\S]+?\$\$/.test(body);
        const hasInlineMath = /(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$/.test(body);
        expect(hasBlockMath || hasInlineMath, `math: true set without LaTeX math in ${file}`).toBe(
          true,
        );
      }
    }
  });

  it('AI 禁止定型句・シークレット・CI DENYLIST_PATTERNS が含まれない', () => {
    const bannedPhrases = [
      'いかがでしたでしょうか',
      '最後までお読みいただきありがとうございました',
      '本記事では、',
    ];
    const secretPatterns = [
      /sk-[A-Za-z0-9]{20,}/,
      /ghp_[A-Za-z0-9]{30,}/,
      /AKIA[0-9A-Z]{16}/,
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    ];
    const envDenylist = (process.env.DENYLIST_PATTERNS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      for (const phrase of bannedPhrases) {
        expect(text, `Banned AI cliché "${phrase}" in ${file}`).not.toContain(phrase);
      }
      for (const pattern of secretPatterns) {
        expect(text, `Potential secret leaked in ${file}`).not.toMatch(pattern);
      }
      for (const word of envDenylist) {
        expect(text, `Denylisted term detected in ${file}`).not.toContain(word);
      }
    }
  });

  it('記事は src/ のファイルを相対パスで import しない（コンポーネントはページ側から渡す）', () => {
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `MDX imports from src/ in ${file}`).not.toMatch(IMPORT_FROM_SRC);
    }
  });
});
