import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { walkFiles } from '../helpers/files';

const DIST_DIR = path.join(process.cwd(), 'dist');
// Safari 向け先読み（src/scripts/prefetch.ts、ADR 0007）は全ページに載る。
const MAX_PREFETCH_JS_BYTES = 1024;
const MAX_CODE_PAGE_JS_BYTES = 5 * 1024 + MAX_PREFETCH_JS_BYTES;
// 雪（ADR 0011）は一覧のある 3 ページ（日英）だけに載せ、入口と本体に別の上限を置く。
const SNOW_PAGES = ['index.html', 'projects/index.html', 'writing/index.html'].flatMap((page) => [
  page,
  `en/${page}`,
]);
const MAX_SNOW_LOADER_BYTES = 2 * 1024;
const MAX_SNOW_BYTES = 24 * 1024;
const CSP_META = /<meta\b[^>]*http-equiv="content-security-policy"[^>]*content="([^"]*)"/i;
const SPECULATION_RULES = /<script\b[^>]*type="speculationrules"[^>]*>([\s\S]*?)<\/script>/gi;

function decodeEntities(text: string): string {
  return text.replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');
}

function sha256Base64(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('base64');
}

describe('Post-Build dist/ Audit', () => {
  it('必須成果物（日英のトップ・404・RSS・llms.txt・OGP）が生成されている', () => {
    expect(fs.existsSync(DIST_DIR), 'dist/ directory missing').toBe(true);
    for (const required of [
      'index.html',
      '404.html',
      'rss.xml',
      'llms.txt',
      'og-default.png',
      'en/index.html',
      'en/404/index.html',
      'en/rss.xml',
      'en/llms.txt',
      'og/en-default.png',
    ]) {
      expect(
        fs.existsSync(path.join(DIST_DIR, required)),
        `Missing build output: ${required}`,
      ).toBe(true);
    }
    const ogPngs = walkFiles(path.join(DIST_DIR, 'og'), ['.png']);
    expect(ogPngs.length, 'Expected generated OGP PNGs under dist/og/').toBeGreaterThan(0);

    const sitemapPath = path.join(DIST_DIR, 'sitemap-0.xml');
    expect(fs.existsSync(sitemapPath), 'Missing sitemap-0.xml').toBe(true);
    expect(fs.readFileSync(sitemapPath, 'utf8')).not.toContain('/en/');
  });

  it('通常ページは先読み 1 KB のみ、コードブロック含むページも極小コピー処理のみ', () => {
    const htmlFiles = walkFiles(DIST_DIR, ['.html']);
    expect(htmlFiles.length).toBeGreaterThan(0);

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, 'utf8');
      const hasCodeBlock = html.includes('expressive-code');
      const hasSnow = SNOW_PAGES.includes(path.relative(DIST_DIR, file));
      expect(html.includes('class="snow-air'), `Snow on the wrong page: ${file}`).toBe(hasSnow);
      const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(
        ([, attrs]) => !/type=["'](speculationrules|application\/ld\+json)["']/i.test(attrs ?? ''),
      );

      let totalBytes = 0;
      for (const [, attrs, inlineBody] of scripts) {
        const srcMatch = (attrs ?? '').match(/\bsrc=["']([^"']+)["']/i);
        if (srcMatch?.[1]) {
          // 外部・相対の script は禁止。参照先が dist にないときも黙って 0 バイトにしない。
          expect(srcMatch[1], `Non-local <script src> in ${file}`).toMatch(/^\//);
          const assetPath = path.join(DIST_DIR, srcMatch[1]);
          expect(fs.existsSync(assetPath), `Missing script ${srcMatch[1]} in ${file}`).toBe(true);
          totalBytes += fs.statSync(assetPath).size;
        } else {
          totalBytes += Buffer.byteLength(inlineBody ?? '', 'utf8');
        }
      }
      if (!hasCodeBlock) {
        expect(scripts.length, `Unexpected extra <script> on non-code page: ${file}`).toBe(
          hasSnow ? 2 : 1,
        );
      }
      const budget = hasCodeBlock ? MAX_CODE_PAGE_JS_BYTES : MAX_PREFETCH_JS_BYTES;
      expect(totalBytes, `JS budget exceeded on ${file}`).toBeLessThanOrEqual(
        budget + (hasSnow ? MAX_SNOW_LOADER_BYTES : 0),
      );
    }
  });

  it('雪の本体は 24 KB 以内で、ほかの JS は増えていない（ADR 0011）', () => {
    const chunks = walkFiles(path.join(DIST_DIR, '_astro'), ['.js']);
    const snow = chunks.filter((file) => fs.readFileSync(file, 'utf8').includes('--snow-'));
    expect(snow, 'Snow should be a single lazy chunk').toHaveLength(1);
    for (const file of snow) {
      expect(fs.statSync(file).size, `Snow budget exceeded: ${file}`).toBeLessThanOrEqual(
        MAX_SNOW_BYTES,
      );
    }
  });

  it('コードブロックの <pre> はキーボードでフォーカスできる（tabindex="0"）', () => {
    for (const file of walkFiles(DIST_DIR, ['.html'])) {
      const html = fs.readFileSync(file, 'utf8');
      for (const [tag] of html.matchAll(/<pre\b[^>]*>/gi)) {
        expect(tag, `<pre> without tabindex="0" in ${file}`).toMatch(/\btabindex=["']?0["']?/i);
      }
    }
  });

  it('サイト内リンクは末尾スラッシュ付き（ファイルへのリンクを除く）', () => {
    for (const file of walkFiles(DIST_DIR, ['.html'])) {
      const html = fs.readFileSync(file, 'utf8');
      for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/gi)) {
        if (!href) continue;
        const lastSegment = href.split('/').pop() ?? '';
        if (lastSegment.includes('.')) continue;
        expect(href, `Internal link without trailing slash in ${file}`).toMatch(/\/$/);
      }
    }
  });

  it('インラインの speculationrules が meta CSP のハッシュで許可されている', () => {
    for (const file of walkFiles(DIST_DIR, ['.html'])) {
      const html = fs.readFileSync(file, 'utf8');
      const csp = decodeEntities(html.match(CSP_META)?.[1] ?? '');
      for (const [, body] of html.matchAll(SPECULATION_RULES)) {
        const allowed = `'sha256-${sha256Base64(body ?? '')}'`;
        expect(csp, `speculationrules not allowed by CSP in ${file}`).toContain(allowed);
      }
    }
  });

  it('ブロック数式は、キーボードでフォーカスできる横スクロール枠（div.math-display）の中にある', () => {
    for (const file of walkFiles(DIST_DIR, ['.html'])) {
      const html = fs.readFileSync(file, 'utf8');
      const blockMathCount = [...html.matchAll(/<math\b[^>]*display="block"/gi)].length;
      const frames = [
        ...html.matchAll(
          /<div\b[^>]*class="math-display"[^>]*>(?:<span\b[^>]*>)*<math\b[^>]*display="block"/gi,
        ),
      ];
      expect(frames.length, `Block math outside .math-display in ${file}`).toBe(blockMathCount);
      for (const [frame] of frames) {
        expect(frame, `.math-display without tabindex="0" in ${file}`).toMatch(/\btabindex="0"/i);
      }
    }
  });
});
