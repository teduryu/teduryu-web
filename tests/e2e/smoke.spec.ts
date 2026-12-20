import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const CORE_ROUTES = [
  '/',
  '/projects/',
  '/projects/teduryu-web/',
  '/writing/',
  '/writing/zero-js-astro-v6/',
] as const;

test.describe('Core Pages, MDX Extensions, Navigation & Accessibility', () => {
  for (const route of CORE_ROUTES) {
    test(`${route} が正しく描画され、a11y 違反と横スクロール溢れがない`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);

      const axeResults = await new AxeBuilder({ page }).analyze();
      expect(axeResults.violations).toEqual([]);
    });
  }

  test('トップはサイト名の見出しとアイコンがヘッダーの同じ行に並ぶ', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('header.site-top');
    const title = header.getByRole('heading', { level: 1, name: 'teduryu' });
    await expect(title).toBeVisible();
    const titleBox = await title.boundingBox();
    const iconBox = await header.locator('.top-links').boundingBox();
    const titleMid = (titleBox?.y ?? 0) + (titleBox?.height ?? 0) / 2;
    const iconMid = (iconBox?.y ?? 0) + (iconBox?.height ?? 0) / 2;
    expect(Math.abs(titleMid - iconMid)).toBeLessThan(8);
  });

  test('2 階層を行き来できる（トップの見出しリンクとヘッダーの戻りリンク）', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: '戻る' })).toHaveCount(0);

    await page
      .getByRole('heading', { level: 2, name: /Projects/ })
      .getByRole('link')
      .click();
    await expect(page).toHaveURL(/\/projects\/?$/);

    await page
      .getByRole('navigation', { name: '戻る' })
      .getByRole('link', { name: /teduryu/ })
      .click();
    await expect(page).toHaveURL(/\/$/);

    await page
      .getByRole('heading', { level: 2, name: /Writing/ })
      .getByRole('link')
      .click();
    await expect(page).toHaveURL(/\/writing\/?$/);

    await page.goto('/writing/zero-js-astro-v6/');
    await page
      .getByRole('navigation', { name: '戻る' })
      .getByRole('link', { name: /Writing/ })
      .click();
    await expect(page).toHaveURL(/\/writing\/?$/);
  });

  for (const route of CORE_ROUTES) {
    test(`${route} はフッターがなく、ヘッダー右に GitHub とメールのアイコン 2 つだけ`, async ({
      page,
    }) => {
      await page.goto(route);
      await expect(page.locator('footer')).toHaveCount(0);
      const icons = page.locator('header.site-top .top-links a');
      await expect(icons).toHaveCount(2);
      await expect(icons.and(page.getByRole('link', { name: 'GitHub' }))).toHaveAttribute(
        'href',
        /github\.com/,
      );
      await expect(page.locator('header.site-top .top-links a[href^="mailto:"]')).toHaveCount(1);
    });
  }

  test('記事詳細で MathML 数式・OGP メタが機能する', async ({ page }) => {
    await page.goto('/writing/zero-js-astro-v6/');

    await expect(page.locator('math[display="block"]')).toBeVisible();

    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage).toContain('/og/writing/zero-js-astro-v6.png');
  });

  test('存在しないパスで 404 ページが返る', async ({ page }) => {
    const response = await page.goto('/non-existent-route-check');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ページが見つかりません');
  });

  test('PC 幅では記事の図が横スクロールにならない', async ({ page, isMobile }) => {
    test.skip(isMobile, 'PC 幅のプロジェクトだけで確かめる');
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const route of ['/writing/zero-js-astro-v6/', '/projects/teduryu-web/']) {
      await page.goto(route);
      const frame = page.locator('.figure-frame.is-diagram').first();
      const scrollable = await frame.evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(scrollable, route).toBe(false);
      // 図の右端は列（main）の右端にそろう
      const frameRight = await frame.evaluate((el) => el.getBoundingClientRect().right);
      const main = page.locator('main');
      const mainRight = await main.evaluate((el) => el.getBoundingClientRect().right);
      expect(Math.abs(frameRight - mainRight), route).toBeLessThan(1);
    }
  });

  test('ダークモードでも a11y 違反がなく、面と文字の色が入れ替わる', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const route of CORE_ROUTES) {
      await page.goto(route);
      const axeResults = await new AxeBuilder({ page }).analyze();
      expect(axeResults.violations, route).toEqual([]);
    }
    // 面が文字より暗い（ライトとは逆）
    const [bg, fg] = await page.evaluate(() => {
      const style = getComputedStyle(document.body);
      return [style.backgroundColor, style.color];
    });
    // 計算後の色は oklch(L C H) か rgb(R, G, B) で返る。どちらでも 0〜1 の明るさにそろえる
    const lightness = (color: string) => {
      const oklch = color.match(/oklch\(([\d.]+)/);
      if (oklch) return Number(oklch[1]);
      const rgb = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      return rgb.reduce((sum, value) => sum + value, 0) / (3 * 255);
    };
    expect(lightness(bg)).toBeLessThan(lightness(fg));
  });

  test.describe('スマホ幅', () => {
    test.skip(({ isMobile }) => !isMobile, 'スマホ幅のプロジェクトだけで確かめる');

    const NARROW_WIDTHS = [320, 360, 390, 430] as const;

    for (const route of CORE_ROUTES) {
      test(`${route} が 320〜430px の幅で横にはみ出さない`, async ({ page }) => {
        for (const width of NARROW_WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(route);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
          );
          expect(overflow, `${width}px`).toBe(false);
        }
      });
    }

    test('記事の図は読める幅を保ち、枠の中で横にずらせる', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto('/writing/zero-js-astro-v6/');
      const frame = page.locator('.figure-frame.is-diagram').first();
      await frame.scrollIntoViewIfNeeded();
      const { scrollable, imageWidth } = await frame.evaluate((el) => ({
        scrollable: el.scrollWidth > el.clientWidth,
        imageWidth: el.querySelector('img')?.getBoundingClientRect().width ?? 0,
      }));
      expect(scrollable).toBe(true);
      expect(imageWidth).toBeGreaterThanOrEqual(600);
    });

    test('ブロック数式は縮めも折り返しもせず、枠の中で端から端まで横にずらせる', async ({
      page,
    }) => {
      const measure = async (width: number) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/writing/zero-js-astro-v6/');
        const frame = page.locator('.math-display').first();
        await frame.scrollIntoViewIfNeeded();
        return frame.evaluate((el) => {
          const math = el.querySelector('math');
          if (!math) throw new Error('no math in .math-display');
          el.scrollLeft = 0;
          const box = el.getBoundingClientRect();
          const start = math.getBoundingClientRect();
          el.scrollLeft = el.scrollWidth;
          const end = math.getBoundingClientRect();
          return {
            scrollable: el.scrollWidth > el.clientWidth,
            tabIndex: el.tabIndex,
            mathWidth: start.width,
            mathHeight: start.height,
            leftClipped: start.left < box.left - 1,
            rightReachable: end.right <= box.right + 1,
          };
        });
      };

      const wide = await measure(1280);
      expect(wide.scrollable).toBe(false);

      const narrow = await measure(360);
      expect(narrow.scrollable).toBe(true);
      expect(narrow.tabIndex).toBe(0);
      expect(narrow.leftClipped).toBe(false);
      expect(narrow.rightReachable).toBe(true);
      // 広い画面と同じ大きさのまま（縮小や折り返しで高さ・幅が変わっていない）
      expect(Math.abs(narrow.mathWidth - wide.mathWidth)).toBeLessThan(2);
      expect(Math.abs(narrow.mathHeight - wide.mathHeight)).toBeLessThan(2);
    });

    test('記事本文はスマホでも広い画面でも 16px', async ({ page }) => {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/writing/zero-js-astro-v6/');
        const fontSize = await page
          .locator('.prose')
          .first()
          .evaluate((el) => getComputedStyle(el).fontSize);
        expect(fontSize, `${width}px`).toBe('16px');
      }
    });

    test('ヘッダーの戻りリンクとアイコン・末尾の戻りリンクのタップ領域が高さ 40px 以上ある', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto('/writing/zero-js-astro-v6/');
      const targets = page.locator('header.site-top a, .return-link');
      const count = await targets.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i += 1) {
        const box = await targets.nth(i).boundingBox();
        const label =
          (await targets.nth(i).getAttribute('aria-label')) ?? (await targets.nth(i).textContent());
        expect(box?.height ?? 0, `${label}`).toBeGreaterThanOrEqual(40);
      }
    });
  });
});
