/**
 * 雪の入口（ADR 0011）。端末で「視差効果を減らす」を選んでいる人には、本体を読み込まず、降らせない。
 * 設定が途中で変わったら、その場で止める・降らせる。
 */
const air = document.querySelector<HTMLCanvasElement>('.snow-air');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let running: AbortController | undefined;

async function sync(): Promise<void> {
  running?.abort();
  if (!air || still.matches) return;
  running = new AbortController();
  const { signal } = running;
  const { startSnow } = await import('./scene');
  if (!signal.aborted) startSnow(air, signal);
}

still.addEventListener('change', sync);
sync();
