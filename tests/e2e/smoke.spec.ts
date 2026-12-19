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
