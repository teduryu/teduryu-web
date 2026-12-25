import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, test } from '@playwright/test';

const CORE_ROUTES = [
  '/',
  '/projects/',
  '/projects/teduryu-web/',
  '/writing/',
  '/writing/zero-js-astro-v6/',
] as const;

const DIAGRAM_ROUTES = [
  '/projects/taisho-norikae/',
  '/projects/past-exams/',
  '/projects/teduryu-web/',
  '/writing/zero-js-astro-v6/',
] as const;

/** 画面に入れて、遅延読み込みの画像が読み込まれるまで待ち、選ばれた画像の URL を返す */
async function loadedSrc(img: Locator): Promise<string> {
  await img.scrollIntoViewIfNeeded();
  const read = () =>
    img.evaluate((el) =>
      el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0 ? el.currentSrc : '',
    );
  await expect.poll(read).not.toBe('');
  return read();
}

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

  test('ヘッダーの位置と高さはトップとほかのページで同じ', async ({ page }) => {
    const measure = async (route: string) => {
      await page.goto(route);
      const header = await page.locator('header.site-top').boundingBox();
      const icons = await page.locator('header.site-top .top-links').boundingBox();
      return { headerTop: header?.y, headerHeight: header?.height, iconTop: icons?.y };
    };
    const home = await measure('/');
    for (const route of ['/projects/', '/writing/', '/writing/zero-js-astro-v6/']) {
      const other = await measure(route);
      expect(Math.abs((other.headerTop ?? 0) - (home.headerTop ?? 0)), route).toBeLessThan(1);
      expect(Math.abs((other.headerHeight ?? 0) - (home.headerHeight ?? 0)), route).toBeLessThan(1);
      expect(Math.abs((other.iconTop ?? 0) - (home.iconTop ?? 0)), route).toBeLessThan(1);
    }
  });

  test('2 階層を行き来できる（トップの見出しリンクとヘッダーの戻りリンク）', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: '戻る' })).toHaveCount(0);

    await page
      .getByRole('heading', { level: 2, name: /プロジェクト/ })
      .getByRole('link')
      .click();
    await expect(page).toHaveURL(/\/projects\/?$/);

    await page
      .getByRole('navigation', { name: '戻る' })
      .getByRole('link', { name: /teduryu/ })
      .click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('heading', { level: 2, name: /記事/ }).getByRole('link').click();
    await expect(page).toHaveURL(/\/writing\/?$/);

    await page.goto('/writing/zero-js-astro-v6/');
    await page
      .getByRole('navigation', { name: '戻る' })
      .getByRole('link', { name: /記事/ })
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

  test('記事詳細で OGP メタが機能する', async ({ page }) => {
    await page.goto('/writing/zero-js-astro-v6/');

    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage).toContain('/og/writing/zero-js-astro-v6.png');
  });

  test('存在しないパスで 404 ページが返る', async ({ page }) => {
    const response = await page.goto('/non-existent-route-check');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ページが見つかりません');
  });

  test('PC 幅ではヘッダーのアイコン・本文・末尾の罫線の右端がそろう', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'PC 幅のプロジェクトだけで確かめる');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/writing/zero-js-astro-v6/');
    const rightOf = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) => el.getBoundingClientRect().right);
    const header = await rightOf('header.site-top');
    expect(Math.abs((await rightOf('.prose')) - header)).toBeLessThan(1);
    expect(Math.abs((await rightOf('.detail-end')) - header)).toBeLessThan(1);
  });

  test('PC 幅では記事の図が横スクロールにならない', async ({ page, isMobile }) => {
    test.skip(isMobile, 'PC 幅のプロジェクトだけで確かめる');
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const route of DIAGRAM_ROUTES) {
      await page.goto(route);
      const frames = page.locator('.figure-frame.is-diagram');
      const count = await frames.count();
      expect(count, route).toBeGreaterThan(0);
      const mainRight = await page
        .locator('main')
        .evaluate((el) => el.getBoundingClientRect().right);
      for (let i = 0; i < count; i += 1) {
        const frame = frames.nth(i);
        const scrollable = await frame.evaluate((el) => el.scrollWidth > el.clientWidth);
        expect(scrollable, `${route}#${i}`).toBe(false);
        // 図の右端は列（main）の右端にそろう
        const frameRight = await frame.evaluate((el) => el.getBoundingClientRect().right);
        expect(Math.abs(frameRight - mainRight), `${route}#${i}`).toBeLessThan(1);
      }
    }
  });

  test('本文の Figure 画像がダークモードで dark 用画像に切り替わる', async ({ page }) => {
    const img = page.locator('.figure-frame:not(.is-diagram) img').first();
    const srcOf = async () => {
      await page.goto('/projects/teduryu-web/');
      return loadedSrc(img);
    };
    await page.emulateMedia({ colorScheme: 'light' });
    const lightSrc = await srcOf();
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await srcOf()).not.toBe(lightSrc);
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

  test('Projects の一覧サムネイルが読み込まれ、ダークモードで dark 用画像に切り替わる（ADR 0009）', async ({
    page,
  }) => {
    for (const route of ['/', '/projects/']) {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(route);

      const thumbs = page.locator('.row-thumb img');
      const count = await thumbs.count();
      expect(count, route).toBe(3);

      for (let i = 0; i < count; i += 1) {
        const img = thumbs.nth(i);
        await expect(img, `${route}#${i}`).toHaveAttribute('alt', '');
        await expect(img, `${route}#${i}`).toHaveAttribute('loading', i === 0 ? 'eager' : 'lazy');
        if (i === 0) {
          await expect(img, `${route}#0`).toHaveAttribute('fetchpriority', 'high');
        }
        await loadedSrc(img);
      }

      const darkTarget = page.locator('a[href="/projects/teduryu-web/"] .row-thumb img');
      const lightSrc = await loadedSrc(darkTarget);

      await page.emulateMedia({ colorScheme: 'dark' });
      await page.goto(route);
      const darkSrc = await loadedSrc(darkTarget);

      expect(darkSrc, route).not.toBe(lightSrc);
    }
  });

  test.describe('ページに降る雪（ADR 0011・0012）', () => {
    const SNOW_ROUTES = CORE_ROUTES;

    test('行・図・枠の数だけ積もり、降る雪が描かれ、横にはみ出さない', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const route of SNOW_ROUTES) {
        await page.goto(route);
        const rows = await page.locator('[data-snow-ledge]').count();
        expect(rows, route).toBeGreaterThan(0);
        await expect(page.locator('.snow-drift'), route).toHaveCount(rows);
        // 降る雪は動き続けるので、何か描かれていることだけを見る
        const painted = () =>
          page.locator('.snow-air').evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            const pixels = canvas
              .getContext('2d')
              ?.getImageData(0, 0, canvas.width, canvas.height).data;
            return pixels?.some((value) => value > 0) ?? false;
          });
        await expect.poll(painted, { message: route }).toBe(true);
        await page.waitForTimeout(500);
        expect(await painted(), route).toBe(true);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow, route).toBe(false);
      }
      expect(errors).toEqual([]);
    });

    test('見出し・ヘッダー・外部リンクの文字とアイコンの上にも積もる', async ({ page }) => {
      for (const route of SNOW_ROUTES) {
        await page.goto(route);
        const headings = await page
          .locator(':is(h1, h2, h3, [data-snow-cap]):not(details *)')
          .count();
        const caps = page.locator('.snow-cap');
        await expect(caps, route).toHaveCount(headings);
        const painted = () =>
          caps.evaluateAll((all) => {
            // 画面の外の分は、近づくまで描かない。ヘッダーと見出しの分を見る
            const inked = (el: Element) => {
              const canvas = el as HTMLCanvasElement;
              const { data } = canvas
                .getContext('2d')
                ?.getImageData(0, 0, canvas.width, canvas.height) ?? { data: [] };
              return Array.from(data).filter((value, i) => i % 4 === 3 && value > 127).length;
            };
            return Math.min(...all.slice(0, 3).map(inked));
          });
        await expect.poll(painted, { message: route }).toBeGreaterThan(20);
      }
    });

    test('見出しの雪は、マウスでなぞると散って薄くなる', async ({ page, isMobile }) => {
      test.skip(isMobile, 'マウスで確かめる');
      await page.goto('/writing/zero-js-astro-v6/');
      const heading = page.getByRole('heading', { level: 1 });
      const headings = page.locator(':is(h1, h2, h3, [data-snow-cap]):not(details *)');
      const index = await headings.evaluateAll((all) => all.findIndex((el) => el.matches('h1')));
      const snow = () =>
        page
          .locator('.snow-cap')
          .nth(index)
          .evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            const pixels = canvas
              .getContext('2d')
              ?.getImageData(0, 0, canvas.width, canvas.height).data;
            return Array.from(pixels ?? []).filter((value, i) => i % 4 === 3 && value > 127).length;
          });
      await expect.poll(snow).toBeGreaterThan(20);
      const before = await snow();
      const box = await heading.boundingBox();
      const [x, y] = [box?.x ?? 0, (box?.y ?? 0) + 16];
      await page.mouse.move(x, y);
      for (let n = 0; n < 3; n += 1) {
        await page.mouse.move(x + 400, y, { steps: 20 });
        await page.mouse.move(x, y, { steps: 20 });
      }
      await expect.poll(snow).toBeLessThan(before * 0.9);
    });

    test('何もないところを押しても、雪は生まれない', async ({ page, isMobile }) => {
      test.skip(isMobile, 'マウスで確かめる');
      await page.goto('/');
      await expect(page.locator('.snow-drift').first()).toBeAttached();
      const [x, y] = [120, 420];
      const snow = () =>
        page.locator('.snow-air').evaluate(
          (el, at) => {
            const canvas = el as HTMLCanvasElement;
            const scale = canvas.width / innerWidth;
            const box = [at.x - 80, at.y - 80, 160, 160].map((v) => Math.round(v * scale));
            const [left = 0, top = 0, width = 1, height = 1] = box;
            const pixels = canvas.getContext('2d')?.getImageData(left, top, width, height).data;
            return Array.from(pixels ?? []).filter((v, i) => i % 4 === 3 && v > 100).length;
          },
          { x, y },
        );
      // 降っている雪だけなら数粒。押すたびに粉が出ると、すぐにこれを超える
      for (let n = 0; n < 5; n += 1) await page.mouse.click(x, y);
      expect(await snow()).toBeLessThan(400);
      await page.mouse.down();
      await page.waitForTimeout(900);
      expect(await snow()).toBeLessThan(400);
      await page.mouse.up();
    });

    test('雪が降っていても、行はふつうに押せる', async ({ page }) => {
      await page.goto('/projects/');
      await expect(page.locator('.snow-drift').first()).toBeAttached();
      await page.locator('a[href="/projects/teduryu-web/"]').click();
      await expect(page).toHaveURL(/\/projects\/teduryu-web\/$/);
    });

    test('積もった雪を押し続けて雪玉を作っても、ページは移らない', async ({ page, isMobile }) => {
      test.skip(isMobile, 'マウスで確かめる');
      await page.goto('/');
      const row = page.locator('[data-snow-ledge]').first();
      await expect(page.locator('.snow-drift').first()).toBeAttached();
      const box = await row.boundingBox();
      const drift = page.locator('.snow-drift').first();
      const heightOf = () => drift.evaluate((el) => el.getBoundingClientRect().height);
      const before = await heightOf();
      await page.mouse.move((box?.x ?? 0) + 200, (box?.y ?? 0) - 3);
      await page.mouse.down();
      // 雪玉が載った台のキャンバスは、玉の分だけ高くなる
      await expect.poll(heightOf).toBeGreaterThan(before + 20);
      await page.mouse.up();
      await expect(page).toHaveURL(/\/$/);
    });

    test('読むページでは文字の後ろに降り、404 には降らない', async ({ page }) => {
      const layerOf = () =>
        page.locator('.snow-air').evaluate((el) => Number(getComputedStyle(el).zIndex));
      await page.goto('/');
      expect(await layerOf()).toBeGreaterThan(0);
      for (const route of ['/projects/teduryu-web/', '/writing/zero-js-astro-v6/']) {
        await page.goto(route);
        expect(await layerOf(), route).toBeLessThan(0);
      }
      await page.goto('/non-existent-route-check');
      await expect(page.locator('.snow')).toHaveCount(0);
    });

    test('読むページの本文は、雪が降っていてもドラッグで選べる', async ({ page, isMobile }) => {
      test.skip(isMobile, 'マウスで確かめる');
      await page.goto('/writing/zero-js-astro-v6/');
      await expect(page.locator('.snow-drift').first()).toBeAttached();
      const box = await page.locator('.prose p').first().boundingBox();
      const [x, y] = [box?.x ?? 0, (box?.y ?? 0) + 14];
      await page.mouse.move(x + 4, y);
      await page.mouse.down();
      await page.mouse.move(x + 200, y, { steps: 8 });
      await page.waitForTimeout(400);
      await page.mouse.up();
      const selected = await page.evaluate(() => getSelection()?.toString() ?? '');
      expect(selected.length).toBeGreaterThan(3);
    });

    test('動きを減らす設定では、雪の本体を読み込まない', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const scripts: string[] = [];
      page.on('request', (request) => {
        if (request.resourceType() === 'script') scripts.push(request.url());
      });
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('.snow')).toBeHidden();
      await expect(page.locator('.snow-drift')).toHaveCount(0);
      expect(scripts.filter((url) => url.includes('scene'))).toEqual([]);

      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(page.locator('.snow-drift').first()).toBeAttached();
      expect(scripts.filter((url) => url.includes('scene'))).toHaveLength(1);
    });
  });

  test.describe('英語自動切替（Accept-Language、ADR 0010）', () => {
    test.use({ locale: 'en-US' });

    for (const route of CORE_ROUTES) {
      test(`${route} が英語で自動描画され、a11y 違反と横スクロール溢れがない`, async ({ page }) => {
        const response = await page.goto(route);
        expect(response?.status()).toBe(200);
        expect(response?.headers().vary?.toLowerCase()).toContain('accept-language');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow).toBe(false);

        const axeResults = await new AxeBuilder({ page }).analyze();
        expect(axeResults.violations, route).toEqual([]);
      });
    }

    test('同じ URL のまま英語で 2 階層を行き来でき、切替ボタンは存在しない', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('header.site-top .top-links a')).toHaveCount(2);

      await page
        .getByRole('heading', { level: 2, name: /Projects/ })
        .getByRole('link')
        .click();
      await expect(page).toHaveURL(/\/projects\/?$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();

      await page
        .getByRole('navigation', { name: 'Back' })
        .getByRole('link', { name: /teduryu/ })
        .click();
      await expect(page).toHaveURL(/\/$/);

      await page
        .getByRole('heading', { level: 2, name: /Writing/ })
        .getByRole('link')
        .click();
      await expect(page).toHaveURL(/\/writing\/?$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Writing' })).toBeVisible();

      await page.goto('/writing/zero-js-astro-v6/');
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
      const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(ogImage).toContain('/og/en/writing/zero-js-astro-v6.png');

      await page
        .getByRole('navigation', { name: 'Back' })
        .getByRole('link', { name: /Writing/ })
        .click();
      await expect(page).toHaveURL(/\/writing\/?$/);
    });

    test('英語環境では存在しないパスで英語 404 ページが返る', async ({ page }) => {
      const response = await page.goto('/non-existent-route-check');
      expect(response?.status()).toBe(404);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Page not found');
    });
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

    test('スマホ幅では記事の図が縦長版に替わり、横スクロールにならない', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      for (const route of DIAGRAM_ROUTES) {
        await page.goto(route);
        const frames = page.locator('.figure-frame.is-diagram');
        const count = await frames.count();
        expect(count, route).toBeGreaterThan(0);
        for (let i = 0; i < count; i += 1) {
          const frame = frames.nth(i);
          const currentSrc = await loadedSrc(frame.locator('img'));
          const { scrollable, imageWidth } = await frame.evaluate((el) => {
            const img = el.querySelector('img');
            return {
              scrollable: el.scrollWidth > el.clientWidth,
              imageWidth: img?.getBoundingClientRect().width ?? 0,
            };
          });
          expect(scrollable, `${route}#${i}`).toBe(false);
          expect(currentSrc, `${route}#${i}`).toContain('-narrow');
          expect(imageWidth, `${route}#${i}`).toBeGreaterThanOrEqual(280);
        }
      }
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
