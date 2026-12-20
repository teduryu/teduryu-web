import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { BASE_PORT, HEAD_PORT } from '../../playwright.style.config';
import { walkFiles } from '../helpers/files';

/**
 * 今のビルドと基準のビルドで、すべてのページのすべての要素の計算後スタイルが同じかを比べる。
 * 要素はクラス名ではなく DOM 上の位置（タグ名と何番目か）で対応させるので、
 * クラス名の付け替えや CSS の置き場所の移動は差分にならず、見た目が変わったときだけ落ちる。
 * ホバー中などの状態は比べない。
 */

const HEAD_ORIGIN = `http://127.0.0.1:${HEAD_PORT}`;
const BASE_ORIGIN = `http://127.0.0.1:${BASE_PORT}`;
const MAX_REPORTED_DIFFS = 40;
// 1 ページあたりこれより少ない値しか取れないときは、測り方が壊れているとみなす（空どうしの一致で通さない）。
const MIN_ENTRIES_PER_PAGE = 1_000;

function routesIn(distDir: string): string[] {
  return walkFiles(distDir, ['index.html']).map((file) => {
    const relative = path.relative(distDir, path.dirname(file)).split(path.sep).join('/');
    return relative ? `/${relative}/` : '/';
  });
}

const headRoutes = routesIn(path.join(process.cwd(), 'dist'));
const baseDir = path.join(process.cwd(), '.baseline/dist');
const baseRoutes = new Set(fs.existsSync(baseDir) ? routesIn(baseDir) : []);
// 404 ページは存在しないパスで確かめる。新しく足したページは比べる相手がないので除く。
const ROUTES = [...headRoutes.filter((route) => baseRoutes.has(route)), '/style-check-not-found/'];

async function collectStyles(page: Page, url: string): Promise<Map<string, string>> {
  await page.goto(url);
  await page.waitForLoadState('load');
  const entries = await page.evaluate(async () => {
    // 遅延読み込みの画像が読めたかどうかで寸法が変わらないよう、すべて読み込んでから測る。
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = 'eager';
        return img.decode().catch(() => undefined);
      }),
    );
    await document.fonts.ready;

    const pathOf = (element: Element): string => {
      const parts: string[] = [];
      let node: Element | null = element;
      while (node && node !== document.documentElement) {
        const parent: Element | null = node.parentElement;
        const tag = node.tagName.toLowerCase();
        const sameTag = parent
          ? [...parent.children].filter((child) => child.tagName === node?.tagName)
          : [node];
        parts.unshift(`${tag}:${sameTag.indexOf(node) + 1}`);
        node = parent;
      }
      return parts.join('>') || 'html';
    };

    const result: [string, string][] = [];
    const record = (key: string, style: CSSStyleDeclaration) => {
      for (const property of Array.from(style)) {
        // カスタムプロパティ（トークン）の名前や置き場所は変わってよい。効いた値だけを比べる。
        if (property.startsWith('--')) continue;
        result.push([`${key} ${property}`, style.getPropertyValue(property)]);
      }
    };

    const skip = new Set(['HEAD', 'SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'TEMPLATE']);
    for (const element of [
      document.documentElement,
      ...document.querySelectorAll('body, body *'),
    ]) {
      if (skip.has(element.tagName)) continue;
      const key = pathOf(element);
      record(key, getComputedStyle(element));
      for (const pseudo of ['::before', '::after', '::marker'] as const) {
        const style = getComputedStyle(element, pseudo);
        if (pseudo !== '::marker' && (style.content === 'none' || style.content === 'normal')) {
          continue;
        }
        if (pseudo === '::marker' && style.display !== 'list-item' && element.tagName !== 'LI') {
          continue;
        }
        record(`${key}${pseudo}`, style);
      }
    }
    return result;
  });

  const normalize = (value: string) =>
    value
      .replaceAll(BASE_ORIGIN, HEAD_ORIGIN)
      .replace(/\/_astro\/([^"')\s]+?)\.[A-Za-z0-9_-]{5,12}(\.[a-z0-9]+)/g, '/_astro/$1.[hash]$2');
  return new Map(entries.map(([key, value]) => [key, normalize(value)]));
}

function diffStyles(base: Map<string, string>, head: Map<string, string>): string[] {
  const diffs: string[] = [];
  for (const [key, baseValue] of base) {
    const headValue = head.get(key);
    if (headValue === undefined) diffs.push(`- ${key}: ${baseValue}`);
    else if (headValue !== baseValue) diffs.push(`~ ${key}: ${baseValue} → ${headValue}`);
  }
  for (const [key, headValue] of head) {
    if (!base.has(key)) diffs.push(`+ ${key}: ${headValue}`);
  }
  return diffs;
}

test.describe('計算後スタイルが基準のビルドと同じ', () => {
  test.skip(!fs.existsSync(baseDir), '基準がない。bash scripts/build-baseline.sh で作る');

  test('測り方の確認: 違うページどうしなら差分が出る', async ({ page }) => {
    const top = await collectStyles(page, `${HEAD_ORIGIN}/`);
    const list = await collectStyles(page, `${HEAD_ORIGIN}/writing/`);
    expect(diffStyles(top, list).length).toBeGreaterThan(0);
  });

  for (const route of ROUTES) {
    test(route, async ({ page }) => {
      const head = await collectStyles(page, `${HEAD_ORIGIN}${route}`);
      const base = await collectStyles(page, `${BASE_ORIGIN}${route}`);

      expect(base.size, `${route} の基準から値がほとんど取れない`).toBeGreaterThan(
        MIN_ENTRIES_PER_PAGE,
      );
      const diffs = diffStyles(base, head);

      const shown = diffs.slice(0, MAX_REPORTED_DIFFS).join('\n');
      const more =
        diffs.length > MAX_REPORTED_DIFFS ? `\n…ほか ${diffs.length - MAX_REPORTED_DIFFS} 件` : '';
      expect(diffs.length, `${route} の計算後スタイルが基準と違う:\n${shown}${more}`).toBe(0);
    });
  }
});
