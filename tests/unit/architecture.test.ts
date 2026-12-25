import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../../src/config/palette';
import { walkFiles } from '../helpers/files';

const ROOT = process.cwd();

function extractCssBlocks(file: string, content: string): string {
  if (file.endsWith('.css')) return content;
  return [...content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((m) => m[1] ?? '')
    .join('\n');
}

describe('Architecture Fitness Functions (Static)', () => {
  it('禁止パッケージ（CSSフレームワーク・ESLint/Prettier・検索・解析・Chromium系）を含まない', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    });
    const forbidden = [
      'tailwindcss',
      '@astrojs/tailwind',
      'eslint',
      'prettier',
      'pagefind',
      'mermaid',
      'puppeteer',
    ];
    for (const dep of forbidden) {
      expect(allDeps, `Forbidden dependency detected: ${dep}`).not.toContain(dep);
    }
  });

  it('CSS / <style> 内で OKLCH トークン規約とゼロトラッキングに違反しない', () => {
    const files = walkFiles(path.join(ROOT, 'src'), ['.css', '.astro', '.ts']);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (file.endsWith('.css') || file.endsWith('.astro')) {
        const css = extractCssBlocks(file, content);
        // ダークモードは tokens.css でトークンの値を入れ替えるだけにする（ADR 0008）
        expect(css, `light-dark() in ${file}; switch tokens in tokens.css`).not.toMatch(
          /light-dark\(/,
        );
        if (!file.endsWith('tokens.css')) {
          expect(css, `Dark mode media query in ${file}; use tokens.css`).not.toMatch(
            /prefers-color-scheme/,
          );
          expect(css, `Hardcoded hex/rgb color in ${file}`).not.toMatch(
            /:\s*[^;\n]*(?:#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\()/,
          );
        }
      }
      expect(content, `Tracking script or external web font in ${file}`).not.toMatch(
        /googletagmanager|google-analytics|plausible\.io|cloudflareinsights|fonts\.googleapis\.com/i,
      );
    }
  });

  it('2階層IAを壊す About ページが存在せず、OGPルートは prerender = true を明記している', () => {
    const pagesDir = path.join(ROOT, 'src/pages');
    if (fs.existsSync(pagesDir)) {
      const aboutFiles = fs.readdirSync(pagesDir).filter((f) => /^about(\.|\/|$)/i.test(f));
      expect(aboutFiles, 'About page violates 2-tier IA').toHaveLength(0);
    }
    const ogRoute = path.join(ROOT, 'src/pages/og/[...slug].png.ts');
    if (fs.existsSync(ogRoute)) {
      const ogCode = fs.readFileSync(ogRoute, 'utf8');
      expect(ogCode).toMatch(/export\s+const\s+prerender\s*=\s*true/);
    }
  });

  it('public/_headers に必須のセキュリティヘッダが定義されている', () => {
    const headersPath = path.join(ROOT, 'public/_headers');
    expect(fs.existsSync(headersPath), 'public/_headers is missing').toBe(true);
    const headers = fs.readFileSync(headersPath, 'utf8');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('Referrer-Policy:');
    expect(headers).toContain('Permissions-Policy:');
    // meta の CSP では frame-ancestors が効かないので、ヘッダーで届ける
    expect(headers).toContain("Content-Security-Policy: frame-ancestors 'none'");
    expect(headers).toContain('X-Frame-Options: DENY');
  });

  it('CSS 変数を読めない描画先用の PALETTE が tokens.css と同じ値を持つ', () => {
    const tokens = fs.readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
    for (const [name, value] of Object.entries(PALETTE.oklch)) {
      expect(tokens, `${name} in PALETTE differs from tokens.css`).toContain(`${name}: ${value};`);
    }
    const darkBlock = tokens.slice(tokens.indexOf('prefers-color-scheme: dark'));
    for (const [name, value] of Object.entries(PALETTE.oklchDark)) {
      expect(darkBlock, `${name} in PALETTE.oklchDark differs from tokens.css`).toContain(
        `${name}: ${value};`,
      );
    }
  });

  it('サイト内 URL（/writing/・/projects/・/og/）は src/lib/routes.ts の外で直書きしない', () => {
    const routesFile = path.join(ROOT, 'src/lib/routes.ts');
    const files = walkFiles(path.join(ROOT, 'src'), ['.astro', '.ts', '.mjs']).filter(
      (file) => file !== routesFile,
    );
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Hardcoded site path in ${file}; use src/lib/routes.ts`).not.toMatch(
        /['"`]\/(?:writing|projects|og)\//,
      );
    }
  });

  it('CSS / <style> の角丸と transition の時間は tokens.css のトークンを使う', () => {
    const files = walkFiles(path.join(ROOT, 'src'), ['.css', '.astro']).filter(
      (file) => !file.endsWith('tokens.css'),
    );
    for (const file of files) {
      const css = extractCssBlocks(file, fs.readFileSync(file, 'utf8'));
      expect(css, `Raw border-radius in ${file}; use --radius-*`).not.toMatch(
        /border-radius\s*:[^;]*\d(?:px|rem|em)/,
      );
      expect(css, `Raw transition duration in ${file}; use --duration-*`).not.toMatch(
        /transition\s*:[^;]*\d(?:ms|s)\b/,
      );
    }
  });

  it('文字の大きさは tokens.css の段（--text-*）を使い、太さは 400 と 600 だけにする', () => {
    const files = walkFiles(path.join(ROOT, 'src'), ['.css', '.astro']).filter(
      (file) => !file.endsWith('tokens.css'),
    );
    for (const file of files) {
      const css = extractCssBlocks(file, fs.readFileSync(file, 'utf8'));
      // 親の大きさに対する em（行内コード・脚注番号など）は使ってよい
      expect(css, `Raw font-size in ${file}; use --text-*`).not.toMatch(
        /font-size\s*:[^;]*\d(?:px|rem)/,
      );
      for (const [, weight] of css.matchAll(/font-weight\s*:\s*(\d+)/g)) {
        expect(['400', '600'], `font-weight ${weight} in ${file}`).toContain(weight);
      }
    }
  });

  it('ブラウザで動くスクリプトは色を直書きせず、tokens.css から読む（ADR 0011）', () => {
    for (const file of walkFiles(path.join(ROOT, 'src/scripts'), ['.ts'])) {
      const code = fs.readFileSync(file, 'utf8');
      expect(code, `Hardcoded color in ${file}; use tokens.css`).not.toMatch(
        /['"`]#[0-9a-fA-F]{3,8}['"`]|\b(?:rgba?|hsla?|oklch|oklab)\(/,
      );
    }
  });

  it('段落に text-wrap: pretty を使わない（Safari でまだ入る行も手前で折るため）', () => {
    for (const file of walkFiles(path.join(ROOT, 'src'), ['.css', '.astro'])) {
      const css = extractCssBlocks(file, fs.readFileSync(file, 'utf8'));
      expect(css, `text-wrap: pretty in ${file}`).not.toMatch(/text-wrap\s*:\s*pretty/);
    }
  });
});
