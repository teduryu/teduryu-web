/**
 * 雪の積もる台。枠の上の辺（[data-snow-ledge]）と、見出し・リンクの文字とアイコン（ADR 0011・0012）。
 * 積もった雪は、要素ごとの小さなキャンバスに描いて文書の側に置く。スクロールではブラウザがページと
 * 一緒に動かすので、描き直しが遅れても台から離れない。
 */
import { abs, ceil, clamp, floor, max, min, round } from '../../lib/math';
import {
  at,
  flatBed,
  MAX_DEPTH,
  pile,
  relax,
  type Bed as Shape,
  scatter,
  scrape,
  stretch,
  unevenness,
} from '../../lib/snow-bed';
import type { Air } from './air';
import { readCaps } from './glyphs';
import { rand } from './random';
import { GRAIN_SIZE } from './texture';

/** 雪の積もる要素。文字は行ごとに台を持つ */
interface Host {
  el: Element;
  ctx: CanvasRenderingContext2D;
  /** 枠の上の平らな台か。雪玉にでき、端の雪が崩れる。文字の上の雪は、選べて押せるように、はじくだけ */
  flat: boolean;
  /** でこぼことざらつきを、要素ごとに変えるための数 */
  seed: number;
  /** 画面座標。毎フレーム読み直す */
  rect: DOMRect;
  visible: boolean;
  place: string;
  /** 形を読み取ったときの大きさ。変わったら読み直す */
  measured: string;
  beds: Bed[];
  /** 雪をならす残りフレーム数。0 なら止まっている */
  settling: number;
  dirty: boolean;
  /** 触っている間は、間引かずに描く */
  touched: boolean;
  paintedAt: number;
}

export interface Bed extends Shape {
  host: Host;
  /** 要素の左端からの距離 */
  left: number;
  /** 文字かアイコンの大きさ。枠では BIG */
  size: number;
}

/** 台の上に載っているもの（雪玉）。積もった雪と同じキャンバスに描く */
export interface Rider {
  on(bed: Bed): boolean;
  drawOn(bed: Bed, ctx: CanvasRenderingContext2D): void;
}

export type Beds = ReturnType<typeof createBeds>;

// 閉じた折りたたみの中身にも位置があるので、台にしない
const HOSTS = ':is([data-snow-ledge], h1, h2, h3, [data-snow-cap]):not(details *)';
export const BIG = 48; // 文字がこの大きさのとき、舞う粉の大きさが枠の雪と同じになる（px）
const INSET = 8; // 角丸（--radius-lg）の分、雪の端を内側に寄せる
const OVERHANG = 3.5; // 枠の縁にかぶさる分
const EDGE = 10; // 雪と影がはみ出す分の余白
const RIDER_ROOM = 76; // 雪玉が載った台に足す上の余白
const SETTLE_FRAMES = 40;
const CALM_MS = 140; // スクロールが止まったとみなすまでの時間
const REPAINT_MS = { flat: 120, cap: 400 }; // 降る雪で少しずつ積もる分を描き直す間隔
const AHEAD = 160; // 画面に入る前に、形を読み取っておく距離（px）
const CAP = 0.55; // 文字の雪の、でこぼこ・粉の粒・影の大きさ（枠の雪を 1 とする）

export const rectOf = (bed: Bed): DOMRect => bed.host.rect;
export const startOf = (bed: Bed): number => rectOf(bed).left + bed.left;
export const columnAt = (bed: Bed, x: number): number => round((x - startOf(bed)) / bed.step);
/** i 列目の雪の面の y（画面座標） */
const topOf = (bed: Bed, i: number): number =>
  rectOf(bed).top + at(bed.ground, i) - at(bed.depth, i);
export const topAt = (bed: Bed, x: number): number => topOf(bed, columnAt(bed, x));

/** 雪が動いたことを伝える。touched は触っているとき */
export function wake({ host }: Bed, touched = true): void {
  if (host.flat) host.settling = SETTLE_FRAMES;
  host.dirty = true;
  host.touched ||= touched;
}

export function pileAt(bed: Bed, x: number, volume: number, touched = false): void {
  pile(bed, columnAt(bed, x), volume);
  wake(bed, touched);
}

/** i 列目と、左右 spread 列から、厚みを amount ずつ取る。返すのは取れた量（px²） */
export function take(bed: Bed, i: number, amount: number, spread = 0, touched = true): number {
  let volume = 0;
  for (let k = -spread; k <= spread; k += 1) volume += scrape(bed, i + k, amount);
  if (volume > 0) wake(bed, touched);
  return volume;
}

/**
 * 積もった雪。輪郭線は引かず、光と影、ざらつき、粉の粒で厚みを見せる。
 * ざらつきとでこぼこは場所で決めるので、描き直してもちらつかない
 */
function drawBed(bed: Bed, c: CanvasRenderingContext2D, air: Air, dpr: number): void {
  const { host, step, ground, room, depth } = bed;
  const { ink } = air;
  const { flat } = host;
  const start = startOf(bed);
  const scale = flat ? 1 : CAP;
  const seed = host.seed + bed.left;
  const stride = flat ? 2 : 1;
  const base = (d: number) => host.rect.top + at(ground, floor(d / step));
  /** 端からの距離ごとの厚み。表面をわずかに波打たせる */
  const thick = (d: number) => {
    const i = floor(d / step);
    const part = d / step - i;
    const even = at(depth, i) * (1 - part) + at(depth, i + 1) * part;
    return even * (0.92 + 0.16 * unevenness(seed + (d * 0.16) / scale));
  };
  /** 下地の縁に、不ぞろいにかぶさる分。文字では、字に食い込まないように控える */
  const lip = (d: number) =>
    min(1, thick(d) / (4 * scale)) *
    (0.6 + 2.6 * unevenness(((seed + d) * 0.09) / scale) ** 2) *
    (flat ? 1 : 0.18);

  const shape = new Path2D();
  for (let i = 0; i < room.length; i += 1) {
    if (!room[i]) continue;
    const from = i * step;
    while (room[i + 1]) i += 1;
    const to = i * step;
    shape.moveTo(start + from - 0.3, base(from) + 0.2);
    for (let d = from; d <= to; d += stride) shape.lineTo(start + d + 0.5, base(d) - thick(d));
    shape.lineTo(start + to + 1.3, base(to) + 0.2);
    for (let d = to; d >= from; d -= stride) shape.lineTo(start + d + 0.5, base(d) + lip(d));
    shape.closePath();
  }

  c.save();
  c.shadowColor = ink.shadow;
  c.shadowBlur = 4 * scale * dpr;
  c.shadowOffsetY = scale * dpr;
  c.fillStyle = ink.body;
  c.fill(shape);
  c.restore();

  c.save();
  c.clip(shape);
  if (flat) {
    const { top } = host.rect;
    const fill = c.createLinearGradient(0, top - max(...depth), 0, top + OVERHANG);
    fill.addColorStop(0, ink.light);
    fill.addColorStop(0.45, ink.body);
    fill.addColorStop(1, ink.shade);
    c.fillStyle = fill;
    c.fill(shape);
    // 光は左上から。右へ下がる面を陰らせ、左へ下がる面を明るくする
    depth.forEach((_, i) => {
      const slope = (at(depth, i - 2) - at(depth, i + 3)) / (step * 5);
      c.globalAlpha = min(0.6, abs(slope) * 1.6);
      c.fillStyle = slope > 0 ? ink.shade : ink.light;
      c.fillRect(start + i * step, top - EDGE * 2, step, EDGE * 3);
    });
    c.globalAlpha = 0.8;
    const tile = GRAIN_SIZE / dpr;
    for (let x = start - ((seed * 37) % tile); x < start + room.length * step; x += tile) {
      c.drawImage(air.textures.grain, x, top - tile / 2, tile, tile);
    }
  } else {
    room.forEach((most, i) => {
      if (!most) return;
      const snow = thick(i);
      c.globalAlpha = 1;
      c.fillStyle = ink.light;
      c.fillRect(start + i, base(i) - snow - 1, 1, snow * 0.55 + 1);
      c.globalAlpha = 0.45;
      c.fillStyle = ink.shade;
      c.fillRect(start + i, base(i) - snow * 0.18, 1, snow + 2);
    });
  }
  c.restore();

  // 雪の面は線でなく、粉の粒で終わる
  c.fillStyle = ink.light;
  for (let d = 0; d < room.length * step; d += 0.85) {
    if (!room[floor(d / step)]) continue;
    const a = scatter(seed + d);
    const b = scatter(seed - d * 3.7);
    const size = (0.5 + b * 0.7) * scale;
    c.globalAlpha = 0.2 + 0.6 * a;
    c.fillRect(start + d, base(d) - thick(d) + ((b - a) * 0.9 - 0.7) * scale, size, size);
  }
  c.globalAlpha = 1;
}

export function createBeds(layer: HTMLElement) {
  const hosts: Host[] = [];
  for (const el of document.querySelectorAll(HOSTS)) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const flat = el.hasAttribute('data-snow-ledge');
    canvas.width = 0; // 描くまでは場所を取らない。既定の幅のままだと、狭い画面で横にはみ出す
    canvas.className = flat ? 'snow-drift' : 'snow-cap';
    layer.append(canvas);
    hosts.push({
      el,
      ctx,
      flat,
      seed: rand(0, 1000),
      rect: el.getBoundingClientRect(),
      visible: false,
      place: '',
      measured: '',
      beds: [],
      settling: 0,
      dirty: false,
      touched: false,
      paintedAt: 0,
    });
  }

  let origin = layer.getBoundingClientRect(); // 文書の左上の画面座標
  let scrolledAt = Number.NEGATIVE_INFINITY;

  const dprOf = ({ flat }: Host): number => min(devicePixelRatio || 1, flat ? 2 : 3);

  /** 台の形を読み取る。枠では、いまの雪を保ったまま幅を合わせる */
  function read(host: Host): void {
    const { el, rect, flat } = host;
    const width = rect.width - INSET * 2;
    const [old] = host.beds;
    // 雪玉が載っていることがあるので、枠の台は作り直さずに中身だけを替える
    if (flat && old) Object.assign(old, stretch(old, width));
    else {
      const shapes = flat
        ? [{ ...flatBed(width), left: INSET, size: BIG }]
        : readCaps(el, rect, layer);
      host.beds = shapes.map((shape) => ({ ...shape, host }));
    }
    if (flat) host.settling = SETTLE_FRAMES;
    host.dirty = true;
    host.touched = true;
  }

  /** 画面座標のまま描けるように、要素の位置だけずらして描く */
  function paint(host: Host, now: number, air: Air, rider: Rider): void {
    const { ctx, rect, flat, beds } = host;
    const { canvas } = ctx;
    const dpr = dprOf(host);
    // 横スクロールを作らないように、余白は画面の内側に収める
    const left = clamp(rect.left, 0, EDGE);
    const right = clamp(document.documentElement.clientWidth - rect.right, 0, EDGE);
    const head = EDGE + (flat ? MAX_DEPTH : 0) + (beds.some(rider.on) ? RIDER_ROOM : 0);
    const width = ceil((left + rect.width + right) * dpr);
    const height = ceil((head + (flat ? OVERHANG : rect.height) + EDGE) * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      Object.assign(canvas.style, {
        width: `${width / dpr}px`,
        height: `${height / dpr}px`,
        margin: `${-head}px 0 0 ${-left}px`,
      });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(dpr, 0, 0, dpr, (left - rect.left) * dpr, (head - rect.top) * dpr);
    for (const bed of beds) {
      drawBed(bed, ctx, air, dpr);
      rider.drawOn(bed, ctx);
    }
    host.paintedAt = now;
    host.dirty = false;
  }

  const visible = (): Bed[] => hosts.flatMap((host) => (host.visible ? host.beds : []));

  return {
    visible,
    flats: (): Bed[] => visible().filter((bed) => bed.host.flat),

    /** 画面に見えている雪を、1 列ずつたどる。x・y は雪の面の画面座標 */
    each(visit: (bed: Bed, i: number, x: number, y: number) => void): void {
      for (const bed of visible()) {
        bed.room.forEach((most, i) => {
          const y = topOf(bed, i);
          if (most > 0 && y > -MAX_DEPTH && y < innerHeight + MAX_DEPTH) {
            visit(bed, i, startOf(bed) + i * bed.step, y);
          }
        });
      }
    },

    /** 台の位置を読み直す。返すのは、前のフレームから送られた量（px） */
    sync(): number {
      const next = layer.getBoundingClientRect();
      const scrolled = origin.top - next.top;
      origin = next;
      let busy = false; // 文字の形の読み取りは 1 コマに 1 つまで。ページの動きを止めない
      for (const host of hosts) {
        const rect = host.el.getBoundingClientRect();
        const { flat } = host;
        host.rect = rect;
        host.visible =
          rect.height > 0 &&
          (flat ? rect.top : rect.bottom) > -AHEAD &&
          rect.top < innerHeight + AHEAD;
        if (!host.visible) continue;
        const dpr = dprOf(host);
        const snap = (v: number) => round(v * dpr) / dpr;
        // 文書の中の位置。スクロールしただけなら変わらない
        const place = `translate(${snap(rect.left - origin.left)}px, ${snap(rect.top - origin.top)}px)`;
        if (place !== host.place) {
          host.place = place;
          host.ctx.canvas.style.transform = place;
        }
        const measured = flat ? `${rect.width}` : `${rect.width} ${rect.height}`;
        if (measured === host.measured || (busy && !flat)) continue;
        busy ||= !flat;
        host.measured = measured;
        read(host);
      }
      return scrolled;
    },

    /** 動いた雪をならして描き直す。スクロール中は、触っていないかぎり止まるまで待つ */
    update(now: number, scrolling: boolean, air: Air, rider: Rider): void {
      if (scrolling) scrolledAt = now;
      for (const host of hosts) {
        if (!host.visible) continue;
        if (host.settling > 0) {
          host.beds.forEach(relax);
          host.settling -= 1;
          host.dirty = true;
        }
        const rest = host.flat ? REPAINT_MS.flat : REPAINT_MS.cap;
        const due = now - scrolledAt > CALM_MS && now - host.paintedAt > rest;
        if (host.dirty && (host.touched || due)) paint(host, now, air, rider);
        if (host.settling === 0 && !host.dirty) host.touched = false;
      }
    },

    /** 画面の細かさや色が変わったときに、すべて描き直す */
    repaint(): void {
      for (const host of hosts) host.dirty = host.touched = true;
    },
  };
}
