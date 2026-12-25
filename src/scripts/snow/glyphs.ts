/**
 * 見出し・リンクの文字とアイコンの形を別のキャンバスに写し、雪の積もる上端を読み取る（ADR 0012）。
 */
import { abs, ceil, floor, max, min, round } from '../../lib/math';
import { type Bed, NONE, unevenness } from '../../lib/snow-bed';
import { bridge, roomOn } from '../../lib/snow-caps';

/** 文字の 1 行か、アイコン 1 つに積もる雪。座標は要素の左上から */
export interface CapBed extends Bed {
  left: number;
  /** 文字かアイコンの大きさ（px） */
  size: number;
}

interface Glyph {
  char: string;
  x: number;
  baseline: number;
}

const DEEPEST = 0.2; // 積もる厚みの上限（文字かアイコンの大きさに対する割合）
const UPPER = 0.3; // いちばん高いところから、積もらせる深さ（同上）。字の中のくぼみには積もらせない
const BRIDGE = 0.13; // 雪が渡る字間（同上）
const LEVEL = 0.08; // 字間に雪が渡るときの、両側の高さの差の上限（同上）
const ICON = 0.7; // アイコンは字より丸く小さいので、大きさを控えめに見て薄く積もらせる
const FINE = 3; // 形を読み取る細かさ（1px を何等分するか）
const KEEP = 0.3; // 粉が舞っても、はじいても残る厚み（上限に対する割合）

/**
 * 文字の枠の上端から、字の並ぶ線（ベースライン）までの距離。書体の寸法の丸め方はブラウザで違い、
 * 1px ずれると雪が字に食い込むので、同じ書体の文字と高さのない箱を並べて実際に測る
 */
function readAscent(layer: HTMLElement, font: string): number {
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
  return ascent;
}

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
  const snap = (y: number) => round((y - origin.top) * devicePixelRatio) / devicePixelRatio;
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
      if (!(abs(box.top - rowTop) < box.height / 2)) {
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
    const shape = new Path2D(read('d'));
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
): CapBed {
  const { left, top, width, height } = area;
  const { canvas, font } = pen;
  canvas.width = width * FINE;
  canvas.height = ceil(height) * FINE;
  pen.font = font; // 大きさを変えると、書体の指定も消える
  pen.setTransform(FINE, 0, 0, FINE, -left * FINE, -top * FINE);
  draw();

  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const tops = new Float32Array(width).fill(NONE);
  for (let y = canvas.height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = data[(y * canvas.width + x) * 4 + 3] ?? 0;
      if (alpha > 127) tops[floor(x / FINE)] = top + y / FINE;
    }
  }
  const lowest = min(...tops) + size * UPPER;
  const open = tops.map((y) => (y > lowest ? NONE : y));
  const ground = bridge(open, round(size * BRIDGE), size * LEVEL);
  const room = roomOn(ground, size * DEEPEST);
  const depth = room.map((most, i) => most * (0.45 + 0.45 * unevenness((left + i) * 0.13)));
  return { left, size, step: 1, ground, room, depth, keep: KEEP };
}

function traceGlyphs(glyphs: Glyph[], pen: CanvasRenderingContext2D, size: number): CapBed {
  const xs = glyphs.map((g) => g.x);
  const left = floor(min(...xs)) - 2;
  const area = {
    left,
    top: min(...glyphs.map((g) => g.baseline)) - size * 1.1,
    width: ceil(max(...xs) + size * 1.5) - left,
    height: size * 1.5,
  };
  return trace(pen, size, area, () => {
    for (const g of glyphs) pen.fillText(g.char, g.x, g.baseline);
  });
}

const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

/** 要素の文字（行ごと）かアイコンに積もる雪。layer は、書体を測る箱を置くところ */
export function readCaps(el: Element, rect: DOMRect, layer: HTMLElement): CapBed[] {
  if (!pen) return [];
  if (el instanceof SVGSVGElement) {
    const area = { left: 0, top: 0, width: ceil(rect.width), height: rect.height };
    return [trace(pen, rect.height * ICON, area, () => drawIcon(el, pen))];
  }
  const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(el);
  pen.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
  const origin = layer.getBoundingClientRect();
  const rows = readGlyphs(el, pen, rect, origin, readAscent(layer, pen.font));
  return rows.map((glyphs) => traceGlyphs(glyphs, pen, Number.parseFloat(fontSize)));
}
