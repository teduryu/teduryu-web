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
  stretchDrift,
} from '../../lib/snow-drift';
import type { SnowInk } from './air';

export interface Ledge {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  drift: Drift;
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

const INSET = 8; // 角丸（--radius-lg）の分、雪の端を内側に寄せる
const OVERHANG = 2.5; // 台の縁にかぶさる分
const EDGE = 10; // 影がはみ出す分の余白
const RIDER_ROOM = 76; // 雪玉が載った台に足す上の余白
const SETTLE_FRAMES = 40;
const REPAINT_MS = 120; // 降る雪で少しずつ積もる分を描き直す間隔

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

function drawDrift(ledge: Ledge, c: CanvasRenderingContext2D, ink: SnowInk): void {
  const { drift, rect } = ledge;
  const peak = Math.max(...drift);
  if (peak < 0.4) return;
  const last = drift.length - 1;
  const base = rect.top + OVERHANG;
  const x = (i: number) => startOf(ledge) + i * STEP;
  const y = (i: number) => rect.top - depthOf(drift, i);

  c.beginPath();
  c.moveTo(x(0), base);
  c.lineTo(x(0), y(0));
  for (let i = 0; i < last; i += 1) {
    c.quadraticCurveTo(x(i), y(i), x(i + 0.5), (y(i) + y(i + 1)) / 2);
  }
  c.lineTo(x(last), y(last));
  // 台の縁に、少しだけ不ぞろいにかぶさる
  for (let i = last; i > 0; i -= 2) {
    const depth = depthOf(drift, i);
    const lip = depth > 2.2 ? Math.min(OVERHANG, depth * 0.22) + Math.sin(i * 0.65) * 0.7 : 0;
    c.lineTo(x(i), rect.top + lip);
  }
  c.closePath();

  const fill = c.createLinearGradient(0, rect.top - peak - 1, 0, base + 1);
  fill.addColorStop(0, ink.light);
  fill.addColorStop(0.68, ink.body);
  fill.addColorStop(1, ink.shade);
  c.save();
  c.shadowColor = ink.shadow;
  c.shadowBlur = 5;
  c.shadowOffsetY = 1.5;
  c.fillStyle = fill;
  c.fill();
  c.restore();
  c.save();
  c.globalAlpha = 0.34;
  c.strokeStyle = ink.edge;
  c.lineWidth = 0.85;
  c.stroke();
  c.restore();
}

export function createLedges(layer: HTMLElement) {
  const all: Ledge[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-snow-ledge]')) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    canvas.className = 'snow-drift';
    layer.append(canvas);
    const rect = el.getBoundingClientRect();
    all.push({
      el,
      canvas,
      ctx,
      drift: createDrift(usableWidth(rect)),
      rect,
      visible: false,
      place: '',
      settling: SETTLE_FRAMES,
      dirty: true,
      touched: true,
      paintedWidth: 0,
      paintedAt: 0,
    });
  }

  let origin = layer.getBoundingClientRect(); // 文書の左上の画面座標
  let scrolledAt = Number.NEGATIVE_INFINITY;

  /** 画面座標のまま描けるように、台の位置だけずらして描く */
  function paint(ledge: Ledge, now: number, dpr: number, ink: SnowInk, rider: Rider): void {
    const { canvas, ctx, rect } = ledge;
    // 横スクロールを作らないように、余白は画面の内側に収める
    const left = Math.max(0, Math.min(EDGE, rect.left));
    const right = Math.max(0, Math.min(EDGE, document.documentElement.clientWidth - rect.right));
    const head = MAX_DEPTH + EDGE + (rider.on(ledge) ? RIDER_ROOM : 0);
    const width = Math.ceil((left + rect.width + right) * dpr);
    const height = Math.ceil((head + OVERHANG + EDGE) * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width / dpr}px`;
      canvas.style.height = `${height / dpr}px`;
      canvas.style.margin = `${-head}px 0 0 ${-left}px`;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(dpr, 0, 0, dpr, (left - rect.left) * dpr, (head - rect.top) * dpr);
    drawDrift(ledge, ctx, ink);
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
        // スクロールしただけなら、文書の中の位置は変わらない
        const x = Math.round((rect.left - origin.left) * dpr) / dpr;
        const y = Math.round((rect.top - origin.top) * dpr) / dpr;
        const place = `translate(${x}px, ${y}px)`;
        if (place === ledge.place) continue;
        ledge.place = place;
        ledge.canvas.style.transform = place;
      }
      return scrolled;
    },

    /** 動いた雪をならして描き直す。スクロール中は、触っていないかぎり止まるまで待つ */
    update(now: number, scrolling: boolean, dpr: number, ink: SnowInk, rider: Rider): void {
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
        if (resized || (ledge.dirty && (ledge.touched || due))) paint(ledge, now, dpr, ink, rider);
        if (ledge.settling === 0) ledge.touched = false;
      }
    },

    /** 画面の細かさや色が変わったときに、すべて描き直す */
    repaint(): void {
      for (const ledge of all) ledge.paintedWidth = 0;
    },
  };
}
