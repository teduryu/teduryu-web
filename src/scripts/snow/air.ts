/**
 * 空中の雪を描く、画面に固定したキャンバス。色は tokens.css の --snow-* から読む。
 * 影のぼかしは毎フレーム描くと重いので、粒は大きさと濃さごとに一度だけ描いて使い回す。
 */
import { rand } from './random';

export interface SnowInk {
  flake: string;
  light: string;
  body: string;
  shade: string;
  edge: string;
  shadow: string;
}

interface Sprite {
  image: HTMLCanvasElement;
  half: number; // 中心から端まで（CSS px）
  radius: number;
  alpha: number;
}

export type Air = ReturnType<typeof createAir>;

const PHONE_WIDTH = 640;
const WISP_SIZE = 176;

function readInk(): SnowInk {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(`--snow-${name}`).trim();
  return {
    flake: token('flake'),
    light: token('light'),
    body: token('body'),
    shade: token('shade'),
    edge: token('edge'),
    shadow: token('shadow'),
  };
}

function newCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const image = document.createElement('canvas');
  image.width = size;
  image.height = size;
  return [image, image.getContext('2d')];
}

function traceCrystal(c: CanvasRenderingContext2D, r: number): void {
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    c.moveTo(0, 0);
    c.lineTo(x, y);
    for (const side of [0.78, -0.78]) {
      c.moveTo(x * 0.58, y * 0.58);
      c.lineTo(x * 0.58 + Math.cos(a + side) * r * 0.32, y * 0.58 + Math.sin(a + side) * r * 0.32);
    }
  }
}

/** 舞う粉雪の 1 かたまり。細かい粒を中ほどに濃く散らし、明るい面でも見えるように影の色も混ぜる */
function paintWisp(ink: SnowInk): HTMLCanvasElement {
  const [image, c] = newCanvas(WISP_SIZE);
  if (!c) return image;
  const half = WISP_SIZE / 2;
  for (let i = 0; i < 1500; i += 1) {
    const far = Math.sqrt(Math.random()) * (half - 3);
    const angle = rand(0, Math.PI * 2);
    const size = rand(0.8, 2.1);
    const tint = i % 5 < 2;
    c.globalAlpha = (tint ? 0.62 : 0.92) * (1 - far / half) ** 1.3;
    c.fillStyle = tint ? ink.edge : ink.light;
    c.fillRect(half + Math.cos(angle) * far, half + Math.sin(angle) * far * 0.8, size, size);
  }
  return image;
}

export function createAir(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const sprites = new Map<string, Sprite>();

  function sprite(radius: number, alpha: number, crystal: boolean): Sprite {
    const r = Math.max(0.5, Math.round(radius * 2) / 2);
    const a = Math.min(1, Math.ceil(alpha * 10) / 10);
    const key = `${crystal}/${r}/${a}`;
    const made = sprites.get(key);
    if (made) return made;
    const size = Math.ceil((r + 4) * air.dpr) * 2;
    const [image, c] = newCanvas(size);
    if (c) {
      c.setTransform(air.dpr, 0, 0, air.dpr, size / 2, size / 2);
      c.globalAlpha = a;
      c.shadowColor = air.ink.shadow;
      c.shadowBlur = 3 * air.dpr;
      c.fillStyle = air.ink.flake;
      c.strokeStyle = air.ink.flake;
      c.lineWidth = Math.max(0.95, r * 0.22);
      c.lineCap = 'round';
      c.beginPath();
      if (crystal) {
        traceCrystal(c, r);
        c.stroke();
      } else {
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fill();
      }
    }
    const next = { image, half: size / 2 / air.dpr, radius: r, alpha: a };
    sprites.set(key, next);
    return next;
  }

  const air = {
    ctx,
    ink: readInk(),
    dpr: 1,
    width: 0,
    /** キャンバスの高さ。アドレスバーが隠れたときの高さで変わらない */
    skyHeight: 0,
    /** いま見えている高さ。スマホではアドレスバーの出入りで変わる */
    height: 0,
    phone: false,
    wisps: [] as HTMLCanvasElement[],

    /** 明暗の設定が変わったら、色を読み直して粒を描き直す */
    recolor(): void {
      air.ink = readInk();
      sprites.clear();
      air.wisps = Array.from({ length: 6 }, () => paintWisp(air.ink));
    },

    /**
     * 画面の大きさに合わせる。アドレスバーの出入りだけなら、描いたものを消さない。
     * 返すのは作り直したかどうか
     */
    fit(): boolean {
      air.height = innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const { clientWidth, clientHeight } = canvas;
      if (clientWidth === air.width && clientHeight === air.skyHeight && dpr === air.dpr) {
        return false;
      }
      if (dpr !== air.dpr) sprites.clear();
      air.dpr = dpr;
      air.width = clientWidth;
      air.skyHeight = clientHeight;
      air.phone = clientWidth < PHONE_WIDTH;
      canvas.width = Math.max(1, Math.floor(clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(clientHeight * dpr));
      air.reset();
      return true;
    },

    reset(): void {
      ctx.setTransform(air.dpr, 0, 0, air.dpr, 0, 0);
      ctx.globalAlpha = 1;
    },

    clear(): void {
      air.reset();
      ctx.clearRect(0, 0, air.width, air.skyHeight);
    },

    /** 画像を、中心・向き・半径で置く */
    stamp(image: HTMLCanvasElement, x: number, y: number, half: number, angle: number): void {
      const cos = Math.cos(angle) * air.dpr;
      const sin = Math.sin(angle) * air.dpr;
      ctx.setTransform(cos, sin, -sin, cos, x * air.dpr, y * air.dpr);
      ctx.drawImage(image, -half, -half, half * 2, half * 2);
    },

    /** 雪の粒。angle があれば結晶 */
    flake(x: number, y: number, radius: number, alpha: number, angle: number | null = null): void {
      if (alpha <= 0) return;
      const s = sprite(radius, alpha, angle !== null);
      ctx.globalAlpha = Math.min(1, alpha / s.alpha);
      air.stamp(s.image, x, y, (s.half * radius) / s.radius, angle ?? 0);
    },
  };

  air.recolor();
  return air;
}
