/**
 * 雪の質感の素。どれも一度だけ描いて使い回し、毎フレームは画像を置くだけにする。
 * 輪郭線や記号の形は使わず、柔らかい粒の重なりと、細かなざらつきで雪に見せる。
 */
import { rand } from './random';

export interface SnowInk {
  /** 降る粒 */
  flake: string;
  /** 積もった雪の、光の当たる面・陰り始める面・影の面 */
  light: string;
  body: string;
  shade: string;
  /** 台に落ちる影 */
  shadow: string;
}

type Paint = (c: CanvasRenderingContext2D, size: number) => void;

const FLAKE_SIZE = 64;
const WISP_SIZE = 176;
/** ざらつきの 1 枚（px）。積もった雪にも雪玉にも敷く */
export const GRAIN_SIZE = 256;

function draw(size: number, paint: Paint): HTMLCanvasElement {
  const image = document.createElement('canvas');
  image.width = size;
  image.height = size;
  const c = image.getContext('2d');
  if (c) paint(c, size);
  return image;
}

/** ふちへ向けて消える丸 */
function softDot(c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  const layers = 6;
  c.globalAlpha = 1 - (1 - alpha) ** (1 / layers);
  for (let i = 1; i <= layers; i += 1) {
    c.beginPath();
    c.arc(x, y, (r * i) / layers, 0, Math.PI * 2);
    c.fill();
  }
}

/** 雪片。小さな結晶がからまった、いびつなかたまり。soft が大きいほど、手前でぼけて見える */
function paintFlake(ink: SnowInk, soft: number): HTMLCanvasElement {
  return draw(FLAKE_SIZE, (c, size) => {
    const half = size / 2;
    c.fillStyle = ink.flake;
    softDot(c, half, half, half * (0.62 + soft * 0.3), 0.75 - soft * 0.2);
    for (let i = 0; i < 9; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const far = half * rand(0.12, 0.5);
      const r = half * rand(0.18, 0.4) * (1 + soft * 0.4);
      softDot(c, half + Math.cos(angle) * far, half + Math.sin(angle) * far, r, 0.85 - soft * 0.5);
    }
    // 薄い色を重ねると色味がずれるので、濃さだけを残して塗り直す
    c.globalCompositeOperation = 'source-in';
    c.globalAlpha = 1;
    c.fillRect(0, 0, size, size);
  });
}

/** 舞う粉雪の 1 かたまり。細かい粒を中ほどに濃く散らす */
function paintWisp(ink: SnowInk): HTMLCanvasElement {
  return draw(WISP_SIZE, (c, size) => {
    const half = size / 2;
    for (let i = 0; i < 2200; i += 1) {
      const far = Math.sqrt(Math.random()) * (half - 3);
      const angle = rand(0, Math.PI * 2);
      const dot = rand(0.6, 1.7);
      c.globalAlpha = rand(0.3, 0.9) * (1 - far / half) ** 1.4;
      c.fillStyle = i % 3 === 0 ? ink.shade : ink.flake;
      c.fillRect(half + Math.cos(angle) * far, half + Math.sin(angle) * far * 0.8, dot, dot);
    }
  });
}

/** 雪面のざらつき。大きなむらの上に、影の粒と、光を返す粒を散らす */
function paintGrain(ink: SnowInk): HTMLCanvasElement {
  return draw(GRAIN_SIZE, (c, size) => {
    c.fillStyle = ink.shade;
    for (let i = 0; i < 70; i += 1) {
      softDot(c, rand(0, size), rand(0, size), rand(5, 16), rand(0.06, 0.16));
    }
    for (let i = 0; i < 9000; i += 1) {
      const lit = i % 2 === 0;
      const dot = rand(0.7, 1.8);
      c.globalAlpha = lit ? rand(0.2, 0.9) : rand(0.04, 0.26);
      c.fillStyle = lit ? ink.light : ink.shade;
      c.fillRect(rand(0, size), rand(0, size), dot, dot);
    }
  });
}

export function createTextures(ink: SnowInk) {
  const several = (count: number, paint: () => HTMLCanvasElement) =>
    Array.from({ length: count }, paint);
  return {
    /** 遠くや中ほどの、形のはっきりした雪片 */
    crisp: several(8, () => paintFlake(ink, 0)),
    /** 手前で、ぼけて見える雪片 */
    soft: several(4, () => paintFlake(ink, 1)),
    wisps: several(6, () => paintWisp(ink)),
    grain: paintGrain(ink),
  };
}
