/**
 * 見出しの文字の上に積もる雪（ADR 0012）。文字の形を別のキャンバスに写して上端を読み取り、
 * 見出しごとの小さなキャンバスに描く。文字を選べるように、指には応えない。
 */
import { addSnow, bridge, roomOn } from '../../lib/snow-caps';
import { scatter, unevenness } from '../../lib/snow-drift';
import type { Air } from './air';
import type { Falling } from './flakes';
import { placeOf, wipe } from './ledges';
import { rand } from './random';

/** 見出しの 1 行。座標は見出しの左上から */
interface Line {
  left: number;
  ground: Float32Array;
  room: Float32Array;
  depth: Float32Array;
}

interface Glyph {
  char: string;
  x: number;
  baseline: number;
}

interface Heading {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  seed: number;
  rect: DOMRect;
  visible: boolean;
  place: string;
  lines: Line[];
  /** 文字の形を読み取ったときの大きさ。変わったら読み直す */
  measured: string;
  dirty: boolean;
  paintedAt: number;
}

export type Caps = ReturnType<typeof createCaps>;

const HEADINGS = ':is(h1, h2, h3):not(details *)';
const DEEPEST = 0.2; // 積もる厚みの上限（文字の大きさに対する割合）
const UPPER = 0.3; // 行のいちばん高いところから、積もらせる深さ（同上）。字の中のくぼみには積もらせない
const BRIDGE = 0.07; // 雪が渡るすき間の半分（文字の大きさに対する割合）
const FINE = 3; // 文字の形を読み取る細かさ（1px を何等分するか）
const EDGE = 6; // 雪と影がはみ出す分の余白
const AHEAD = 160; // 画面に入る前に、形を読み取っておく距離（px）
const GAIN = 0.5; // 粒の大きさのうち、雪の厚みになる割合
const REPAINT_MS = 400;

const fontOf = (style: CSSStyleDeclaration): string =>
  `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

/** 見出しの文字を、行ごとに分けて位置を調べる。矢印などの飾りは除く */
function readGlyphs(el: HTMLElement, pen: CanvasRenderingContext2D, rect: DOMRect): Glyph[][] {
  const rows: Glyph[][] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let rowTop = Number.NaN;
  while (texts.nextNode()) {
    const node = texts.currentNode;
    if (node.parentElement?.closest('[aria-hidden="true"]')) continue;
    const spacing = Number.parseFloat(getComputedStyle(el).letterSpacing) || 0;
    let offset = 0;
    for (const char of node.textContent ?? '') {
      range.setStart(node, offset);
      offset += char.length;
      range.setEnd(node, offset);
      const box = range.getClientRects()[0];
      if (!char.trim() || !box || box.width === 0) continue;
      const {
        width,
        fontBoundingBoxAscent: up,
        fontBoundingBoxDescent: down,
      } = pen.measureText(char);
      if (!(Math.abs(box.top - rowTop) < box.height / 2)) {
        rows.push([]);
        rowTop = box.top;
      }
      rows.at(-1)?.push({
        char,
        // 和文の詰め（palt）はキャンバスでは効かないので、詰まった分の半分だけ左へ寄せる
        x: box.left - rect.left - (width + spacing - box.width) / 2,
        baseline: box.top - rect.top + (box.height * up) / (up + down),
      });
    }
  }
  return rows;
}

/** 1 行を写し取り、1px ごとに文字の上端を探す */
function traceLine(glyphs: Glyph[], pen: CanvasRenderingContext2D, size: number): Line | null {
  const first = glyphs[0];
  if (!first) return null;
  const left = Math.floor(Math.min(...glyphs.map((g) => g.x))) - 2;
  const right = Math.ceil(Math.max(...glyphs.map((g) => g.x))) + size * 1.5;
  const width = Math.ceil(right - left);
  const top = first.baseline - size * 1.1;
  const { canvas, font } = pen;
  canvas.width = width * FINE;
  canvas.height = Math.ceil(size * 1.5) * FINE;
  pen.font = font; // 大きさを変えると、書体の指定も消える
  pen.setTransform(FINE, 0, 0, FINE, -left * FINE, -top * FINE);
  for (const g of glyphs) pen.fillText(g.char, g.x, g.baseline);

  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const tops = new Float32Array(width).fill(Number.POSITIVE_INFINITY);
  for (let y = canvas.height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = data[(y * canvas.width + x) * 4 + 3] ?? 0;
      if (alpha > 127) tops[Math.floor(x / FINE)] = top + y / FINE;
    }
  }
  const lowest = Math.min(...tops) + size * UPPER;
  const open = tops.map((y) => (y > lowest ? Number.POSITIVE_INFINITY : y));
  const ground = bridge(open, Math.round(size * BRIDGE));
  const room = roomOn(ground, size * DEEPEST);
  const depth = room.map((most, i) => most * (0.45 + 0.45 * unevenness((left + i) * 0.13)));
  return { left, ground, room, depth };
}

/** 積もった雪。行の雪（ledges.ts）と同じく、輪郭線は引かず、光と影と粉の粒で見せる */
function drawLine(line: Line, c: CanvasRenderingContext2D, air: Air, seed: number): void {
  const { left, ground, room, depth } = line;
  const { ink, dpr } = air;
  const groundAt = (i: number) => ground[i] ?? 0;
  const depthAt = (i: number) => depth[i] ?? 0;
  const topAt = (i: number) =>
    groundAt(i) - depthAt(i) * (0.85 + 0.3 * unevenness(seed + (left + i) * 0.45));

  const shape = new Path2D();
  for (let i = 0; i < room.length; i += 1) {
    if (!room[i]) continue;
    const start = i;
    while (room[i + 1]) i += 1;
    shape.moveTo(left + start - 0.3, groundAt(start) + 0.4);
    for (let k = start; k <= i; k += 1) shape.lineTo(left + k + 0.5, topAt(k));
    shape.lineTo(left + i + 1.3, groundAt(i) + 0.4);
    for (let k = i; k >= start; k -= 1) {
      const lip = Math.min(1, depthAt(k) / 2) * (0.3 + 0.9 * unevenness(seed - (left + k) * 0.3));
      shape.lineTo(left + k + 0.5, groundAt(k) + lip);
    }
    shape.closePath();
  }

  c.save();
  c.shadowColor = ink.shadow;
  c.shadowBlur = 2 * dpr;
  c.shadowOffsetY = 0.5 * dpr;
  c.fillStyle = ink.body;
  c.fill(shape);
  c.restore();

  c.save();
  c.clip(shape);
  for (let i = 0; i < room.length; i += 1) {
    if (!room[i]) continue;
    const top = topAt(i);
    const thick = groundAt(i) - top;
    c.fillStyle = ink.light;
    c.fillRect(left + i, top - 1, 1, thick * 0.55 + 1);
    c.fillStyle = ink.shade;
    c.globalAlpha = 0.45;
    c.fillRect(left + i, top + thick * 0.82, 1, thick + 2);
    c.globalAlpha = 1;
  }
  c.restore();

  c.fillStyle = ink.light;
  for (let i = 0; i < room.length; i += 0.8) {
    const k = Math.floor(i);
    if (!room[k]) continue;
    const a = scatter(seed + left + i);
    const b = scatter(seed - i * 3.7);
    const size = 0.4 + b * 0.5;
    c.globalAlpha = 0.2 + 0.6 * a;
    c.fillRect(left + i, topAt(k) - 0.4 + (b - a) * 0.6, size, size);
  }
  c.globalAlpha = 1;
}

export function createCaps(layer: HTMLElement) {
  const all: Heading[] = [];
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  for (const el of document.querySelectorAll<HTMLElement>(HEADINGS)) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    canvas.className = 'snow-cap';
    layer.append(canvas);
    all.push({
      el,
      canvas,
      ctx,
      seed: rand(0, 1000),
      rect: el.getBoundingClientRect(),
      visible: false,
      place: '',
      lines: [],
      measured: '',
      dirty: false,
      paintedAt: 0,
    });
  }

  function measure(heading: Heading): void {
    if (!pen) return;
    const style = getComputedStyle(heading.el);
    const size = Number.parseFloat(style.fontSize);
    pen.font = fontOf(style);
    const rows = readGlyphs(heading.el, pen, heading.rect);
    heading.lines = rows.flatMap((glyphs) => traceLine(glyphs, pen, size) ?? []);
    heading.dirty = true;
    heading.paintedAt = Number.NEGATIVE_INFINITY;
  }

  function paint(heading: Heading, now: number, air: Air): void {
    const { ctx, rect } = heading;
    const { dpr } = air;
    const width = Math.ceil((rect.width + EDGE) * dpr);
    const height = Math.ceil((rect.height + EDGE * 2) * dpr);
    wipe(ctx, width, height, dpr, `${-EDGE}px 0 0 ${-EDGE}px`);
    ctx.setTransform(dpr, 0, 0, dpr, EDGE * dpr, EDGE * dpr);
    for (const line of heading.lines) drawLine(line, ctx, air, heading.seed);
    heading.paintedAt = now;
    heading.dirty = false;
  }

  return {
    sync(air: Air): void {
      const origin = layer.getBoundingClientRect();
      for (const heading of all) {
        const rect = heading.el.getBoundingClientRect();
        heading.rect = rect;
        heading.visible = rect.height > 0 && rect.bottom > -AHEAD && rect.top < air.height + AHEAD;
        if (!heading.visible) continue;
        const place = placeOf(rect, origin, air.dpr);
        if (place !== heading.place) {
          heading.place = place;
          heading.canvas.style.transform = place;
        }
        const measured = `${rect.width} ${rect.height}`;
        if (measured === heading.measured) continue;
        heading.measured = measured;
        measure(heading);
      }
    },

    /** 落ちてきた粒が文字の上の雪に触れたら、そこを厚くする */
    land(p: Falling): boolean {
      for (const heading of all) {
        if (!heading.visible) continue;
        const x = p.x - heading.rect.left;
        const y = p.y - heading.rect.top;
        for (const { left, ground, room, depth } of heading.lines) {
          const i = Math.floor(x - left);
          if (!room[i]) continue;
          const top = (ground[i] ?? 0) - (depth[i] ?? 0);
          if (y < top || y - (p.y - p.prevY) > top + 3) continue;
          addSnow(depth, room, i, p.radius * GAIN);
          heading.dirty = true;
          return true;
        }
      }
      return false;
    },

    update(now: number, scrolling: boolean, air: Air): void {
      for (const heading of all) {
        const first = heading.paintedAt === Number.NEGATIVE_INFINITY;
        const due = !scrolling && now - heading.paintedAt > REPAINT_MS;
        if (heading.visible && heading.dirty && (first || due)) paint(heading, now, air);
      }
    },

    /** 画面の細かさや色が変わったときに、すべて描き直す */
    repaint(): void {
      for (const heading of all) {
        heading.dirty = true;
        heading.paintedAt = Number.NEGATIVE_INFINITY;
      }
    },

    remove(): void {
      for (const heading of all) heading.canvas.remove();
    },
  };
}
