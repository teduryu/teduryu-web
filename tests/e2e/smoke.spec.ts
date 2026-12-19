import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const CORE_ROUTES = [
  '/',
  '/projects/',
  '/projects/teduryu-web/',
  '/writing/',
  '/writing/zero-js-astro-v6/',
  '/writing/tags/astro/',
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

  test('2 階層ナビゲーション遷移と現在地表示（aria-current）が機能する', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('navigation', { name: '主要ナビゲーション' })
      .getByRole('link', { name: 'Projects' })
      .click();
    await expect(page).toHaveURL(/\/projects\/?$/);
    await expect(
      page
        .getByRole('navigation', { name: '主要ナビゲーション' })
        .getByRole('link', { name: 'Projects' }),
    ).toHaveAttribute('aria-current', 'page');

    // CSS :has() フィルタラジオ操作が機能する
    await page.locator('label[for="pf-personal"]').click();
    await expect(page.locator('#pf-personal')).toBeChecked();
    await page.locator('label[for="pf-ryvekt"]').click();
    await expect(page.locator('#pf-ryvekt')).toBeChecked();

    await page
      .getByRole('navigation', { name: '主要ナビゲーション' })
      .getByRole('link', { name: 'Writing' })
      .click();
    await expect(page).toHaveURL(/\/writing\/?$/);
    await expect(
      page
        .getByRole('navigation', { name: '主要ナビゲーション' })
        .getByRole('link', { name: 'Writing' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('記事詳細で Expressive Code・MathML 数式・Popover 脚注・OGP メタが機能する', async ({
    page,
  }) => {
    await page.goto('/writing/zero-js-astro-v6/');

    await expect(page.locator('.expressive-code')).toBeVisible();
    await expect(page.locator('math[display="block"]')).toBeVisible();

    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage).toContain('/og/writing/zero-js-astro-v6.png');

    // Popover API 脚注を開閉できる
    await page.getByRole('button', { name: '脚注 1 を表示' }).click();
    await expect(page.locator('#fn-1')).toBeVisible();
    await page.getByRole('button', { name: '脚注を閉じる' }).click();
    await expect(page.locator('#fn-1')).toBeHidden();

    // 記事末尾の脚注一覧にも同じ脚注があり、本文へ戻れる
    await expect(page.locator('#fn-note-1')).toContainText(':has()');
    await expect(page.locator('#fn-note-1 a[href="#fnref-1"]')).toHaveCount(1);
    await expect(page.locator('#fnref-1')).toHaveCount(1);
  });

  test('存在しないパスで 404 ページが返る', async ({ page }) => {
    const response = await page.goto('/non-existent-route-check');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ページが見つかりません');
  });
});
