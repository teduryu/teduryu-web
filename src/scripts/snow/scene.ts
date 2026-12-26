/**
 * ページに降る雪の本体（ADR 0011・0012）。画面に固定したキャンバスに降る雪・舞う粉・雪玉を、
 * 要素ごとのキャンバスに積もった雪を描く。signal が止まると、片付けて終わる。
 */
import { abs, min } from '../../lib/math';
import { createAir } from './air';
import { createBeds, topAt } from './beds';
import { createPowder, createPuffs } from './dust';
import { createFlakes, createGrains, type Surface } from './flakes';
import { createGestures } from './gestures';
import { createSlides } from './slides';
import { createSnowballs } from './snowballs';

const MAX_STEP = 0.05; // コマが落ちても、一度に進める秒数

export function startSnow(canvas: HTMLCanvasElement, signal: AbortSignal): void {
  const ctx = canvas.getContext('2d');
  const layer = canvas.parentElement;
  if (!ctx || !layer) return;

  // 降る雪が触れる面。積もった雪か、その上の雪玉
  const surface: Surface = (bed, x) => min(topAt(bed, x), snowballs.ballTop(bed, x));

  const reading = layer.classList.contains('is-reading');
  const air = createAir(canvas, ctx, reading);
  const beds = createBeds(layer);
  const grains = createGrains(air, beds, surface);
  const puffs = createPuffs(air, grains);
  const snowballs = createSnowballs(air, beds, puffs);
  const slides = createSlides(beds, puffs);
  const powder = createPowder(air, beds);
  const flakes = createFlakes(air, beds, grains);
  const gestures = createGestures(beds, puffs, snowballs, surface, signal);

  function resize(): void {
    if (!air.fit()) return;
    flakes.fill();
    beds.repaint();
  }

  function step(dt: number, now: number): void {
    const t = now / 1000;
    const scrolled = beds.sync();
    const scrolling = abs(scrolled) > 0.1;
    air.clear();
    gestures.step(dt, now);
    flakes.step(dt, t, gestures.pointer);
    powder.step(dt, t, scrolled);
    slides.step(dt, t);
    grains.step(dt, scrolling);
    snowballs.step(dt, scrolled);
    puffs.step(dt, t, scrolled);
    canvas.toggleAttribute('data-playing', snowballs.loose());
    beds.update(now, scrolling, air, snowballs.rider);
  }

  let last = performance.now();
  let frame = 0;
  function loop(now: number): void {
    frame = requestAnimationFrame(loop);
    const dt = min((now - last) / 1000, MAX_STEP);
    if (dt <= 0) return; // 始めの 1 コマは経過が 0 のことがあり、速さを求められない
    last = now;
    step(dt, now);
  }

  beds.sync();
  resize();
  addEventListener('resize', resize, { passive: true, signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    () => {
      air.recolor();
      beds.repaint();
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
