/**
 * 雪が積もる台（[data-snow-ledge] を付けた要素の上の辺）。
 * 積もった雪は、台ごとの小さなキャンバスに描いて文書の側に置く。スクロールではブラウザがページと
 * 一緒に動かすので、描き直しが遅れても台から離れない。
 */
import {
  columnsFor,
  createDrift,
  type Drift,
  depthOf,
  MAX_DEPTH,
  pileUp,
  relax,
  STEP,
  scatter,
  stretchDrift,
  unevenness,
} from '../../lib/snow-drift';
import type { Air } from './air';
import { rand } from './random';
import { GRAIN_SIZE } from './texture';

type SnowLook = Pick<Air, 'ink' | 'textures'>;

export interface Ledge {
  el: HTMLElement;
  ctx: CanvasRenderingContext2D;
  drift: Drift;
  /** でこぼことざらつきを、台ごとに変えるための数 */
  seed: number;
  /** 台の画面座標。毎フレーム読み直す */
  rect: DOMRect;
  visible: boolean;
  place: string;
  /** 雪をならす残りフレーム数。0 なら止まっている */
  settling: number;
  dirty: boolean;
  /** 触っている間は、間引かずに描く */
  touched: boolean;
  paintedWidth: number;
  paintedAt: number;
}

/** 台の上に載っているもの（雪玉）。積もった雪と同じキャンバスに描く */
export interface Rider {
  on(ledge: Ledge): boolean;
  drawOn(ledge: Ledge, ctx: CanvasRenderingContext2D): void;
}

export type Ledges = ReturnType<typeof createLedges>;

// 閉じた折りたたみの中身にも位置があるので、台にしない
const LEDGES = '[data-snow-ledge]:not(details *)';
const INSET = 8; // 角丸（--radius-lg）の分、雪の端を内側に寄せる
const OVERHANG = 3.5; // 台の縁にかぶさる分
const EDGE = 10; // 影がはみ出す分の余白
const RIDER_ROOM = 76; // 雪玉が載った台に足す上の余白
const SETTLE_FRAMES = 40;
const REPAINT_MS = 120; // 降る雪で少しずつ積もる分を描き直す間隔

/** 文書の中の位置。スクロールしただけなら変わらない */
export function placeOf(rect: DOMRect, origin: DOMRect, dpr: number): string {
  const x = Math.round((rect.left - origin.left) * dpr) / dpr;
  const y = Math.round((rect.top - origin.top) * dpr) / dpr;
  return `translate(${x}px, ${y}px)`;
}

/** 文書の側に置く小さなキャンバスを足す */
export function addCanvas(layer: HTMLElement, name: string): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.className = name;
  layer.append(canvas);
  return canvas.getContext('2d');
}

/** キャンバスを、画面の細かさに合わせた大きさにして消す。margin は、台からはみ出す余白の分 */
export function wipe(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  margin: string,
): void {
  const { canvas } = ctx;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width / dpr}px`;
    canvas.style.height = `${height / dpr}px`;
    canvas.style.margin = margin;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
}

const usableWidth = (rect: DOMRect): number => rect.width - INSET * 2;

export const startOf = (ledge: Ledge): number => ledge.rect.left + INSET;
export const holds = (ledge: Ledge, x: number): boolean =>
  x >= startOf(ledge) && x <= ledge.rect.right - INSET;
export const columnAt = (ledge: Ledge, x: number): number =>
  Math.min(ledge.drift.length - 1, Math.max(0, Math.round((x - startOf(ledge)) / STEP)));
export const depthAt = (ledge: Ledge, x: number): number =>
  depthOf(ledge.drift, columnAt(ledge, x));

/** 雪が動いたことを伝える。touched は触っているとき */
export function wake(ledge: Ledge, touched = false): void {
  ledge.settling = SETTLE_FRAMES;
  ledge.dirty = true;
  ledge.touched ||= touched;
}

export function pileAt(ledge: Ledge, x: number, amount: number, touched = false): void {
  pileUp(ledge.drift, columnAt(ledge, x), amount);
  wake(ledge, touched);
}

/** 台の縁に、不ぞろいにかぶさる分 */
const lipOf = (depth: number, x: number): number =>
  Math.min(1, depth / 4) * (0.6 + 2.6 * unevenness(x * 0.09) ** 2);

/**
 * 積もった雪。輪郭線は引かず、上からの光と影、傾き、ざらつきで厚みを見せる。
 * ざらつきとでこぼこは場所で決めるので、描き直してもちらつかない
 */
function drawDrift(ledge: Ledge, c: CanvasRenderingContext2D, look: SnowLook, dpr: number): void {
  const { drift, rect } = ledge;
  const { ink, textures } = look;
  const peak = Math.max(...drift);
  if (peak < 0.4) return;
  const start = startOf(ledge);
  const width = (drift.length - 1) * STEP;
  const seed = ledge.seed;
  /** 端からの距離ごとの、雪の面の y */
  const surface = (d: number) => {
    const i = Math.floor(d / STEP);
    const part = d / STEP - i;
    const depth = depthOf(drift, i) * (1 - part) + depthOf(drift, i + 1) * part;
    return rect.top - depth - Math.min(1, depth / 5) * 1.5 * (unevenness(seed + d * 0.16) - 0.5);
  };

  c.beginPath();
  c.moveTo(start, rect.top + 1);
  for (let d = 0; d <= width; d += 2) c.lineTo(start + d, surface(d));
  for (let d = width; d >= 0; d -= 2) {
    c.lineTo(start + d, rect.top + lipOf(rect.top - surface(d), seed + d));
  }
  c.closePath();

  const fill = c.createLinearGradient(0, rect.top - peak, 0, rect.top + OVERHANG);
  fill.addColorStop(0, ink.light);
  fill.addColorStop(0.45, ink.body);
  fill.addColorStop(1, ink.shade);
  c.save();
  c.shadowColor = ink.shadow;
  c.shadowBlur = 4 * dpr;
  c.shadowOffsetY = dpr;
  c.fillStyle = fill;
  c.fill();
  c.restore();

  c.save();
  c.clip();
  // 光は左上から。右へ下がる面を陰らせ、左へ下がる面を明るくする
  for (let i = 0; i < drift.length - 1; i += 1) {
    const slope = (depthOf(drift, i - 2) - depthOf(drift, i + 3)) / (STEP * 5);
    c.globalAlpha = Math.min(0.6, Math.abs(slope) * 1.6);
    c.fillStyle = slope > 0 ? ink.shade : ink.light;
    c.fillRect(start + i * STEP, rect.top - MAX_DEPTH - 2, STEP, MAX_DEPTH + OVERHANG + 2);
  }
  c.globalAlpha = 0.8;
  const tile = GRAIN_SIZE / dpr;
  const shift = (seed * 37) % tile;
  for (let x = start - shift; x < start + width; x += tile) {
    c.drawImage(textures.grain, x, rect.top - tile / 2, tile, tile);
  }
  c.restore();

  // 雪の面は線でなく、粉の粒で終わる
  c.fillStyle = ink.light;
  for (let d = 2; d < width - 2; d += 0.9) {
    const a = scatter(seed + d);
    const b = scatter(seed - d * 3.7);
    const size = 0.5 + b * 0.7;
    c.globalAlpha = 0.2 + 0.6 * a;
    c.fillRect(start + d, surface(d) - 0.7 + (b - a) * 0.9, size, size);
  }
  c.globalAlpha = 1;
}

export function createLedges(layer: HTMLElement) {
  const all: Ledge[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(LEDGES)) {
    const ctx = addCanvas(layer, 'snow-drift');
    if (!ctx) continue;
    const rect = el.getBoundingClientRect();
    const drift = createDrift(usableWidth(rect));
    for (let i = 0; i < SETTLE_FRAMES; i += 1) relax(drift);
    all.push({
      el,
      ctx,
      drift,
      seed: rand(0, 1000),
      rect,
      visible: false,
      place: '',
      settling: 0,
      dirty: true,
      touched: false,
      paintedWidth: 0,
      paintedAt: 0,
    });
  }

  let origin = layer.getBoundingClientRect(); // 文書の左上の画面座標
  let scrolledAt = Number.NEGATIVE_INFINITY;

  /** 画面座標のまま描けるように、台の位置だけずらして描く */
  function paint(ledge: Ledge, now: number, air: Air, rider: Rider): void {
    const { dpr } = air;
    const { ctx, rect } = ledge;
    // 横スクロールを作らないように、余白は画面の内側に収める
    const left = Math.max(0, Math.min(EDGE, rect.left));
    const right = Math.max(0, Math.min(EDGE, document.documentElement.clientWidth - rect.right));
    const head = MAX_DEPTH + EDGE + (rider.on(ledge) ? RIDER_ROOM : 0);
    const width = Math.ceil((left + rect.width + right) * dpr);
    const height = Math.ceil((head + OVERHANG + EDGE) * dpr);
    wipe(ctx, width, height, dpr, `${-head}px 0 0 ${-left}px`);
    ctx.setTransform(dpr, 0, 0, dpr, (left - rect.left) * dpr, (head - rect.top) * dpr);
    drawDrift(ledge, ctx, air, dpr);
    rider.drawOn(ledge, ctx);
    ledge.paintedWidth = rect.width;
    ledge.paintedAt = now;
    ledge.dirty = false;
  }

  return {
    all,
    visible: (): Ledge[] => all.filter((ledge) => ledge.visible),

    /** 台の位置を読み直す。返すのは、前のフレームから送られた量（px） */
    sync(viewportHeight: number, dpr: number): number {
      const next = layer.getBoundingClientRect();
      const scrolled = origin.top - next.top;
      origin = next;
      for (const ledge of all) {
        const rect = ledge.el.getBoundingClientRect();
        ledge.rect = rect;
        ledge.visible =
          rect.height > 0 && rect.top > -MAX_DEPTH && rect.top < viewportHeight + MAX_DEPTH * 2;
        if (columnsFor(usableWidth(rect)) !== ledge.drift.length) {
          ledge.drift = stretchDrift(ledge.drift, usableWidth(rect));
        }
        const place = placeOf(rect, origin, dpr);
        if (place === ledge.place) continue;
        ledge.place = place;
        ledge.ctx.canvas.style.transform = place;
      }
      return scrolled;
    },

    /** 動いた雪をならして描き直す。スクロール中は、触っていないかぎり止まるまで待つ */
    update(now: number, scrolling: boolean, air: Air, rider: Rider): void {
      if (scrolling) scrolledAt = now;
      const calm = now - scrolledAt > 140;
      for (const ledge of all) {
        if (ledge.settling > 0) {
          relax(ledge.drift);
          ledge.settling -= 1;
          ledge.dirty = true;
        }
        const resized = Math.abs(ledge.rect.width - ledge.paintedWidth) > 0.5;
        const due = calm && now - ledge.paintedAt > REPAINT_MS;
        if (resized || (ledge.dirty && (ledge.touched || due))) paint(ledge, now, air, rider);
        if (ledge.settling === 0) ledge.touched = false;
      }
    },

    /** 画面の細かさや色が変わったときに、すべて描き直す */
    repaint(): void {
      for (const ledge of all) ledge.paintedWidth = 0;
    },
  };
}
