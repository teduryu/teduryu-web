/**
 * ページに降る雪の本体（ADR 0011・0012）。手前のキャンバスに降る雪・舞う粉・雪玉を、台ごとのキャンバスに
 * 積もった雪を、見出しごとのキャンバスに文字の上の雪を描く。signal が止まると、片付けて終わる。
 */
import { createAir } from './air';
import { createCaps } from './caps';
import { createPowder, createPuffs } from './dust';
import { createFlakes, createGrains, type Surface } from './flakes';
import { createGestures } from './gestures';
import { createLedges, depthAt } from './ledges';
import { createSlides } from './slides';
import { createSnowballs } from './snowballs';

const MAX_STEP = 0.05; // コマが落ちても、一度に進める秒数

export function startSnow(canvas: HTMLCanvasElement, signal: AbortSignal): void {
  const ctx = canvas.getContext('2d');
  const layer = canvas.parentElement;
  if (!ctx || !layer) return;

  // 降る雪が触れる面。積もった雪か、その上の雪玉
  const surface: Surface = (ledge, x) =>
    Math.min(ledge.rect.top - depthAt(ledge, x), snowballs.topAt(ledge, x));

  const reading = layer.classList.contains('is-reading');
  const air = createAir(canvas, ctx, reading);
  const ledges = createLedges(layer);
  const grains = createGrains(air, ledges, surface);
  const puffs = createPuffs(air, grains);
  const snowballs = createSnowballs(air, ledges, puffs);
  const caps = createCaps(layer);
  const slides = createSlides(ledges, puffs);
  const powder = createPowder(air, ledges, caps);
  const flakes = createFlakes(air, ledges, grains, caps);
  const gestures = createGestures({ ledges, caps, puffs, snowballs, surface }, signal);

  function resize(): void {
    if (!air.fit()) return;
    flakes.fill();
    ledges.repaint();
    caps.repaint();
  }

  function step(dt: number, now: number): void {
    const t = now / 1000;
    const scrolled = ledges.sync(air.height, air.dpr);
    caps.sync(air);
    const scrolling = Math.abs(scrolled) > 0.1;
    air.clear();
    gestures.step(dt, now);
    flakes.step(dt, t, gestures.pointer);
    powder.step(dt, t, scrolled);
    slides.step(dt, t);
    grains.step(dt, scrolling);
    snowballs.step(dt, scrolled);
    puffs.step(dt, t, scrolled);
    canvas.toggleAttribute('data-playing', snowballs.loose());
    ledges.update(now, scrolling, air, snowballs.rider);
    caps.update(now, scrolling, air);
  }

  let last = performance.now();
  let frame = 0;
  function loop(now: number): void {
    frame = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, MAX_STEP);
    if (dt <= 0) return; // 始めの 1 コマは経過が 0 のことがあり、速さを求められない
    last = now;
    step(dt, now);
  }

  ledges.sync(innerHeight, 1);
  resize();
  addEventListener('resize', resize, { passive: true, signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    () => {
      air.recolor();
      ledges.repaint();
      caps.repaint();
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    air.clear();
    layer.replaceChildren(canvas);
  });
  frame = requestAnimationFrame(loop);
}
