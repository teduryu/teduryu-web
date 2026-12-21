import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { localeFromFilePath } from '../../src/lib/i18n';
import { walkFiles } from '../helpers/files';

const CONTENT_DIR = path.join(process.cwd(), 'content');
const IMPORT_FROM_SRC = /^import .+ from ['"](\.\.\/)+src\//m;

describe('Content Quality & Safety Audit', () => {
  const files = walkFiles(CONTENT_DIR, ['.md', '.mdx']);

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

  it('Markdown 画像と Figure に非空の alt があり、相対参照アセットが同ディレクトリに実在する', () => {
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
      for (const [figure] of body.matchAll(/<Figure\b[\s\S]*?\/>/g)) {
        const alt = figure.match(/\balt=["']([^"']*)["']/)?.[1]?.trim() ?? '';
        expect(alt.length, `Empty or missing alt on <Figure> in ${file}`).toBeGreaterThan(0);
      }
    }
  });

  it('図解（SVG）の Figure には狭い画面用の縦長の図（narrow）がある', () => {
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      const svgImports = new Set(
        [...raw.matchAll(/^import (\w+) from ['"]\.\/[^'"]+\.svg['"];?$/gm)].map((m) => m[1]),
      );
      for (const [figure] of raw.matchAll(/<Figure\b[\s\S]*?\/>/g)) {
        const src = figure.match(/\bsrc=\{(\w+)\}/)?.[1];
        if (!src || !svgImports.has(src)) continue;
        expect(figure, `Figure ${src} needs narrow= in ${file}`).toMatch(/\bnarrow=\{\w+\}/);
      }
    }
  });

  it('日本語本文では和文と英数字の間に手でスペースを入れない（ブラウザの text-autospace に任せる）', () => {
    const cjk = '[\\u3000-\\u303f\\u3040-\\u30ff\\u4e00-\\u9fff\\uff00-\\uffef]';
    const spaced = new RegExp(`${cjk} +[A-Za-z0-9\`]|[A-Za-z0-9\`] +${cjk}`);
    for (const file of files) {
      if (localeFromFilePath(file) === 'en') continue;
      const body = fs
        .readFileSync(file, 'utf8')
        .replace(/^---[\s\S]*?---\n?/, '')
        .replace(/```[\s\S]*?```/g, '');
      for (const [index, line] of body.split('\n').entries()) {
        if (line.startsWith('import ')) continue;
        expect(line, `Manual space between CJK and ASCII in ${file}:${index + 1}`).not.toMatch(
          spaced,
        );
      }
    }
  });

  it('記事の図（SVG）はダークモード用の色も持つ（ADR 0008）', () => {
    for (const file of walkFiles(CONTENT_DIR, ['.svg'])) {
      const svg = fs.readFileSync(file, 'utf8');
      expect(svg, `No dark colors in ${file}`).toMatch(/@media\s*\(prefers-color-scheme:\s*dark\)/);
    }
  });

  it('廃止した math フラグを frontmatter に書いていない（数式は全記事で使える）', () => {
    for (const file of files) {
      const frontmatter = fs.readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
      expect(frontmatter, `Obsolete math flag in ${file}`).not.toMatch(/^math:/m);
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
