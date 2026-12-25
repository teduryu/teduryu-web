/**
 * 空中の雪を描く、画面に固定したキャンバス。色は tokens.css の --snow-* から読む。
 */
import { cos, min, sin } from '../../lib/math';
import { createTextures, type SnowInk } from './texture';

export type Air = ReturnType<typeof createAir>;

const PHONE_WIDTH = 640;

/** 色と、その色で描いた粒やざらつき */
function readLook() {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(`--snow-${name}`);
  const ink: SnowInk = {
    flake: token('flake'),
    light: token('light'),
    body: token('body'),
    shade: token('shade'),
    shadow: token('shadow'),
  };
  return { ink, textures: createTextures(ink) };
}

export function createAir(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  /** 読むページか。雪を減らし、積もった雪のそばでだけ指に応える */
  reading: boolean,
) {
  const air = {
    ctx,
    reading,
    ...readLook(),
    dpr: 1,
    width: 0,
    /** キャンバスの高さ。アドレスバーが隠れたときの高さで変わらない */
    skyHeight: 0,
    phone: false,

    /** 明暗の設定が変わったら、色を読み直して描き直す */
    recolor(): void {
      Object.assign(air, readLook());
    },

    /**
     * 画面の大きさに合わせる。アドレスバーの出入りだけなら、描いたものを消さない。
     * 返すのは作り直したかどうか
     */
    fit(): boolean {
      const dpr = min(devicePixelRatio || 1, 2);
      const { clientWidth, clientHeight } = canvas;
      if (clientWidth === air.width && clientHeight === air.skyHeight && dpr === air.dpr) {
        return false;
      }
      air.dpr = dpr;
      air.width = clientWidth;
      air.skyHeight = clientHeight;
      air.phone = clientWidth < PHONE_WIDTH;
      canvas.width = clientWidth * dpr;
      canvas.height = clientHeight * dpr;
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

    /** 画像を、中心・半径・濃さ・向きで置く */
    stamp(
      image: HTMLCanvasElement,
      x: number,
      y: number,
      half: number,
      alpha: number,
      angle: number,
    ): void {
      const across = cos(angle) * air.dpr;
      const down = sin(angle) * air.dpr;
      ctx.setTransform(across, down, -down, across, x * air.dpr, y * air.dpr);
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, -half, -half, half * 2, half * 2);
    },

    /** 雪片。look は形の番号、near は手前でぼけて見えるか */
    flake(p: FlakeLook, x: number, y: number, radius: number, alpha: number): void {
      const shapes = p.near ? air.textures.soft : air.textures.crisp;
      const image = shapes[p.look % shapes.length];
      if (image && alpha > 0) air.stamp(image, x, y, radius * 1.25, min(1, alpha), p.angle);
    },
  };

  return air;
}

export interface FlakeLook {
  look: number;
  near: boolean;
  angle: number;
}
