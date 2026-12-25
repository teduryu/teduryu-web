/**
 * 見出し・リンクの文字とアイコンの上に積もる雪（ADR 0012）。形を別のキャンバスに写して上端を読み取り、
 * 要素ごとの小さなキャンバスに描く。文字を選び、リンクを押せるように、つかめる雪玉にはしない。
 */
import { addSnow, bridge, NONE, roomOn } from '../../lib/snow-caps';
import { scatter, unevenness } from '../../lib/snow-drift';
import type { Air } from './air';
import type { Falling } from './flakes';
import { addCanvas, placeOf, wipe } from './ledges';
import { rand } from './random';

/** 文字の 1 行か、アイコン 1 つ。座標は要素の左上から */
interface Line {
  left: number;
  ground: Float32Array;
  room: Float32Array;
  depth: Float32Array;
  /** 文字かアイコンの大きさ（px） */
  size: number;
}

interface Glyph {
  char: string;
  x: number;
  baseline: number;
}

interface Target {
  el: Element;
  ctx: CanvasRenderingContext2D;
  seed: number;
  rect: DOMRect;
  visible: boolean;
  place: string;
  lines: Line[];
  /** 形を読み取ったときの大きさ。変わったら読み直す */
  measured: string;
  /** 描き直しが要るか。soon は少し間を置いて、now は次のコマで描く */
  repaint: 'no' | 'soon' | 'now';
  paintedAt: number;
}

/** 舞った粉を、元の雪に戻す */
export type Settle = (x: number, amount: number) => void;

/** x・y は雪の面の画面座標、size は文字かアイコンの大きさ */
type Visit = (x: number, y: number, size: number, settle: Settle) => number;
type Shed = (x: number, y: number, size: number, taken: number) => void;

export type Caps = ReturnType<typeof createCaps>;

const TARGETS = ':is(h1, h2, h3, [data-snow-cap]):not(details *)';
const DEEPEST = 0.2; // 積もる厚みの上限（文字かアイコンの大きさに対する割合）
const UPPER = 0.3; // いちばん高いところから、積もらせる深さ（同上）。字の中のくぼみには積もらせない
const BRIDGE = 0.13; // 雪が渡る字間（同上）
const LEVEL = 0.08; // 字間に雪が渡るときの、両側の高さの差の上限（同上）
const ICON = 0.7; // アイコンは字より丸く小さいので、大きさを控えめに見て薄く積もらせる
const MAX_DPR = 3; // 小さなキャンバスなので、空の雪より細かく描いて字の縁に合わせる
const FINE = 3; // 形を読み取る細かさ（1px を何等分するか）
const EDGE = 6; // 雪と影がはみ出す分の余白
const AHEAD = 160; // 画面に入る前に、形を読み取っておく距離（px）
const GAIN = 0.5; // 粒の大きさのうち、雪の厚みになる割合
const KEEP = 0.3; // 粉が舞っても、はじいても残る厚み（上限に対する割合）
const REPAINT_MS = 400;

const ascents = new Map<string, number>(); // 書体ごとの readAscent の答え

/**
 * 文字の枠の上端から、字の並ぶ線（ベースライン）までの距離。書体の寸法の丸め方はブラウザで違い、
 * 1px ずれると雪が字に食い込むので、同じ書体の文字と高さのない箱を並べて実際に測る
 */
function readAscent(layer: HTMLElement, font: string): number {
  const known = ascents.get(font);
  if (known !== undefined) return known;
  const probe = document.createElement('div');
  const mark = document.createElement('span');
  Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', font });
  mark.style.display = 'inline-block';
  probe.append('x', mark);
  layer.append(probe);
  const range = document.createRange();
  range.setStart(probe, 0);
  range.setEnd(probe, 1);
  const ascent = mark.getBoundingClientRect().bottom - range.getBoundingClientRect().top;
  probe.remove();
  ascents.set(font, ascent);
  return ascent;
}

const fineDpr = (): number => Math.min(devicePixelRatio || 1, MAX_DPR);

const fontOf = (style: CSSStyleDeclaration): string =>
  `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

/** 要素の文字を、行ごとに分けて位置を調べる。矢印などの飾りは除く */
function readGlyphs(
  el: Element,
  pen: CanvasRenderingContext2D,
  rect: DOMRect,
  origin: DOMRect,
  ascent: number,
): Glyph[][] {
  const rows: Glyph[][] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let rowTop = Number.NaN;
  // ブラウザは字を画面の画素の段にそろえて描くので、雪も同じ段にそろえる
  const snap = (y: number) => Math.round((y - origin.top) * devicePixelRatio) / devicePixelRatio;
  const above = snap(rect.top);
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
      const { width } = pen.measureText(char);
      if (!(Math.abs(box.top - rowTop) < box.height / 2)) {
        rows.push([]);
        rowTop = box.top;
      }
      rows.at(-1)?.push({
        char,
        // 和文の詰め（palt）はキャンバスでは効かないので、詰まった分の半分だけ左へ寄せる
        x: box.left - rect.left - (width + spacing - box.width) / 2,
        baseline: snap(box.top + ascent) - above,
      });
    }
  }
  return rows;
}

/** アイコン（Icon.astro）の形を、画面の大きさでそのまま描く */
function drawIcon(svg: SVGSVGElement, pen: CanvasRenderingContext2D): void {
  const box = svg.viewBox.baseVal;
  const { width, height } = svg.getBoundingClientRect();
  pen.scale(width / box.width, height / box.height);
  for (const part of svg.children) {
    const read = (name: string) => part.getAttribute(name) ?? '';
    const [x = 0, y = 0, w = 0, h = 0, rx = 0] = ['x', 'y', 'width', 'height', 'rx'].map((name) =>
      Number(read(name)),
    );
    const shape = new Path2D(read('d'));
    if (part.tagName === 'rect') shape.roundRect(x, y, w, h, rx);
    pen.lineWidth = Number(read('stroke-width'));
    if (read('stroke')) pen.stroke(shape);
    if (read('fill') !== 'none') pen.fill(shape);
  }
}

/** draw の描く形を写し取り、1px ごとに上端を探す。area は写す範囲 */
function trace(
  pen: CanvasRenderingContext2D,
  size: number,
  area: { left: number; top: number; width: number; height: number },
  draw: () => void,
): Line {
  const { left, top, width, height } = area;
  const { canvas, font } = pen;
  canvas.width = width * FINE;
  canvas.height = Math.ceil(height) * FINE;
  pen.font = font; // 大きさを変えると、書体の指定も消える
  pen.setTransform(FINE, 0, 0, FINE, -left * FINE, -top * FINE);
  draw();

  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const tops = new Float32Array(width).fill(NONE);
  for (let y = canvas.height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = data[(y * canvas.width + x) * 4 + 3] ?? 0;
      if (alpha > 127) tops[Math.floor(x / FINE)] = top + y / FINE;
    }
  }
  const lowest = Math.min(...tops) + size * UPPER;
  const open = tops.map((y) => (y > lowest ? NONE : y));
  const ground = bridge(open, Math.round(size * BRIDGE), size * LEVEL);
  const room = roomOn(ground, size * DEEPEST);
  const depth = room.map((most, i) => most * (0.45 + 0.45 * unevenness((left + i) * 0.13)));
  return { left, ground, room, depth, size };
}

function traceGlyphs(glyphs: Glyph[], pen: CanvasRenderingContext2D, size: number): Line {
  const xs = glyphs.map((g) => g.x);
  const left = Math.floor(Math.min(...xs)) - 2;
  const area = {
    left,
    top: Math.min(...glyphs.map((g) => g.baseline)) - size * 1.1,
    width: Math.ceil(Math.max(...xs) + size * 1.5) - left,
    height: size * 1.5,
  };
  return trace(pen, size, area, () => {
    for (const g of glyphs) pen.fillText(g.char, g.x, g.baseline);
  });
}

/** 積もった雪。行の雪（ledges.ts）と同じく、輪郭線は引かず、光と影と粉の粒で見せる */
function drawLine(
  line: Line,
  c: CanvasRenderingContext2D,
  ink: Air['ink'],
  dpr: number,
  seed: number,
): void {
  const { left, ground, room, depth } = line;
  const groundAt = (i: number) => ground[i] ?? 0;
  const depthAt = (i: number) => depth[i] ?? 0;
  const topAt = (i: number) =>
    groundAt(i) - depthAt(i) * (0.92 + 0.16 * unevenness(seed + (left + i) * 0.3));

  const shape = new Path2D();
  for (let i = 0; i < room.length; i += 1) {
    if (!room[i]) continue;
    const start = i;
    while (room[i + 1]) i += 1;
    shape.moveTo(left + start - 0.3, groundAt(start) + 0.2);
    for (let k = start; k <= i; k += 1) shape.lineTo(left + k + 0.5, topAt(k));
    shape.lineTo(left + i + 1.3, groundAt(i) + 0.2);
    for (let k = i; k >= start; k -= 1) {
      const lip = Math.min(1, depthAt(k) / 2) * (0.1 + 0.45 * unevenness(seed - (left + k) * 0.3));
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
    const size = 0.3 + b * 0.4;
    c.globalAlpha = 0.2 + 0.6 * a;
    c.fillRect(left + i, topAt(k) - 0.4 + (b - a) * 0.4, size, size);
  }
  c.globalAlpha = 1;
}

function repaintSoon(target: Target): void {
  if (target.repaint === 'no') target.repaint = 'soon';
}

export function createCaps(layer: HTMLElement) {
  const all: Target[] = [];
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  for (const el of document.querySelectorAll(TARGETS)) {
    const ctx = addCanvas(layer, 'snow-cap');
    if (!ctx) continue;
    all.push({
      el,
      ctx,
      seed: rand(0, 1000),
      rect: el.getBoundingClientRect(),
      visible: false,
      place: '',
      lines: [],
      measured: '',
      repaint: 'no',
      paintedAt: 0,
    });
  }

  function read({ el, rect }: Target, origin: DOMRect): Line[] {
    if (!pen) return [];
    if (el instanceof SVGSVGElement) {
      const area = { left: 0, top: 0, width: Math.ceil(rect.width), height: rect.height };
      return [trace(pen, rect.height * ICON, area, () => drawIcon(el, pen))];
    }
    const style = getComputedStyle(el);
    pen.font = fontOf(style);
    const rows = readGlyphs(el, pen, rect, origin, readAscent(layer, pen.font));
    return rows.map((glyphs) => traceGlyphs(glyphs, pen, Number.parseFloat(style.fontSize)));
  }

  function measure(target: Target, origin: DOMRect): void {
    target.lines = read(target, origin);
    target.repaint = 'now';
  }

  function paint(target: Target, now: number, air: Air): void {
    const { ctx, rect } = target;
    const dpr = fineDpr();
    const width = Math.ceil((rect.width + EDGE) * dpr);
    const height = Math.ceil((rect.height + EDGE * 2) * dpr);
    wipe(ctx, width, height, dpr, `${-EDGE}px 0 0 ${-EDGE}px`);
    ctx.setTransform(dpr, 0, 0, dpr, EDGE * dpr, EDGE * dpr);
    for (const line of target.lines) drawLine(line, ctx, air.ink, dpr, target.seed);
    target.paintedAt = now;
    target.repaint = 'no';
  }

  return {
    sync(air: Air): void {
      let busy = false; // 形の読み取りは 1 コマに 1 つまで。ページの動きを止めない
      const origin = layer.getBoundingClientRect();
      for (const target of all) {
        const rect = target.el.getBoundingClientRect();
        target.rect = rect;
        target.visible = rect.height > 0 && rect.bottom > -AHEAD && rect.top < air.height + AHEAD;
        if (!target.visible) continue;
        const place = placeOf(rect, origin, fineDpr());
        if (place !== target.place) {
          target.place = place;
          target.ctx.canvas.style.transform = place;
        }
        const measured = `${rect.width} ${rect.height}`;
        if (measured === target.measured || busy) continue;
        busy = true;
        target.measured = measured;
        measure(target, origin);
      }
    },

    /** 落ちてきた粒が文字の上の雪に触れたら、そこを厚くする */
    land(p: Falling): boolean {
      for (const target of all) {
        if (!target.visible) continue;
        const x = p.x - target.rect.left;
        const y = p.y - target.rect.top;
        for (const { left, ground, room, depth } of target.lines) {
          const i = Math.floor(x - left);
          if (!room[i]) continue;
          const top = (ground[i] ?? 0) - (depth[i] ?? 0);
          if (y < top || y - (p.y - p.prevY) > top + 3) continue;
          addSnow(depth, room, i, p.radius * GAIN);
          repaintSoon(target);
          return true;
        }
      }
      return false;
    },

    /**
     * 見えている雪を 1px ずつたどる。visit は、そこから取り去る厚みを返す。shed には取れた量（px²）を渡す。
     * touched は触っているときで、待たずに描き直す
     */
    comb(visit: Visit, shed?: Shed, touched = false): void {
      for (const target of all) {
        const { rect, lines } = target;
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        for (const { left, ground, room, depth, size } of lines) {
          const settle: Settle = (x, amount) => {
            addSnow(depth, room, Math.floor(x - target.rect.left - left), amount);
            repaintSoon(target);
          };
          for (let i = 0; i < room.length; i += 1) {
            const snow = depth[i] ?? 0;
            if (snow <= (room[i] ?? 0) * KEEP) continue;
            const y = rect.top + (ground[i] ?? 0) - snow;
            const taken = visit(rect.left + left + i, y, size, settle);
            if (taken <= 0) continue;
            let loose = 0;
            for (let k = Math.max(0, i - 3); k <= Math.min(room.length - 1, i + 3); k += 1) {
              const had = depth[k] ?? 0;
              depth[k] = Math.min(had, Math.max((room[k] ?? 0) * KEEP, had - taken));
              loose += had - (depth[k] ?? 0);
            }
            shed?.(rect.left + left + i, y, size, loose);
            if (touched) target.repaint = 'now';
            else repaintSoon(target);
          }
        }
      }
    },

    update(now: number, scrolling: boolean, air: Air): void {
      for (const target of all) {
        const calm = !scrolling && now - target.paintedAt > REPAINT_MS;
        const due = target.repaint === 'now' || (target.repaint === 'soon' && calm);
        if (target.visible && due) paint(target, now, air);
      }
    },

    /** 画面の細かさや色が変わったときに、すべて描き直す */
    repaint(): void {
      for (const target of all) {
        target.repaint = 'now';
      }
    },
  };
}
