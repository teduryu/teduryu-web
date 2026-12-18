import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const CORE_ROUTES = ['/', '/projects', '/writing'] as const;

test.describe('Phase 2 Core Pages, Navigation & Accessibility', () => {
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
    await page.getByText('個人開発', { exact: true }).click();
    await expect(page.locator('#pf-personal')).toBeChecked();
    await page.getByText('RYVEKT', { exact: true }).click();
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

  test('存在しないパスで 404 ページが返る', async ({ page }) => {
    const response = await page.goto('/non-existent-route-check');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ページが見つかりません');
  });
});
