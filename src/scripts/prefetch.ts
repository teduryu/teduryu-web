/**
 * Speculation Rules に対応しないブラウザ（iPhone の Safari など）向けの先読み。
 * 画面に入ったサイト内ページのリンクと、指が触れたリンクの先を fetch して HTTP キャッシュに入れる。
 * HTML は public/_headers で数分キャッシュできるので、タップ後の遷移は通信を待たずに始まる。
 * Speculation Rules が使えるブラウザ（Chrome など）では何もしない。ADR 0007。
 */
const MAX_PREFETCHES = 30;

type ConnectionInfo = { saveData?: boolean };

function shouldRun(): boolean {
  const supports =
    typeof HTMLScriptElement.supports === 'function' &&
    HTMLScriptElement.supports('speculationrules');
  if (supports) return false;
  const connection = (navigator as Navigator & { connection?: ConnectionInfo }).connection;
  return !connection?.saveData;
}

if (shouldRun()) {
  const fetched = new Set<string>([location.pathname]);

  const prefetch = (link: HTMLAnchorElement): void => {
    if (fetched.size > MAX_PREFETCHES) return;
    if (link.hasAttribute('download') || link.target) return;
    const url = new URL(link.href, location.href);
    // サイト内のページ（末尾スラッシュ）だけ。RSS・画像などのファイルは取らない。
    if (url.origin !== location.origin || !url.pathname.endsWith('/')) return;
    if (fetched.has(url.pathname)) return;
    fetched.add(url.pathname);
    fetch(url.pathname, { credentials: 'same-origin' })
      .then((response) => response.arrayBuffer())
      .catch(() => fetched.delete(url.pathname));
  };

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      prefetch(entry.target as HTMLAnchorElement);
    }
  });
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    observer.observe(link);
  }

  document.addEventListener(
    'pointerdown',
    (event) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (link instanceof HTMLAnchorElement) prefetch(link);
    },
    { capture: true, passive: true },
  );
}
