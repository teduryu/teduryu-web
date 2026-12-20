import { defineConfig, devices } from '@playwright/test';

/**
 * 見た目を変えない変更（リファクタリング）の確認用。今のビルド（dist）と基準のビルド（.baseline/dist）を
 * 並べて配信し、同じページの計算後スタイルが一致するかを比べる（tests/style/）。
 * 基準は `bash scripts/build-baseline.sh` で作る。CI ではラベル no-visual-change の PR だけで動く。
 */
export const HEAD_PORT = 8787;
export const BASE_PORT = 8788;

export default defineConfig({
  testDir: './tests/style',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${HEAD_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `pnpm exec wrangler dev --port ${HEAD_PORT} --ip 127.0.0.1`,
      url: `http://127.0.0.1:${HEAD_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `pnpm exec wrangler dev --port ${BASE_PORT} --ip 127.0.0.1 --assets .baseline/dist`,
      url: `http://127.0.0.1:${BASE_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
