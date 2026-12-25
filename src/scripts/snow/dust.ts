/**
 * 積もった雪から離れて舞うもの。
 * - 粉（puff）: はじいたり崩れたりして飛び散る粒。下の台に落ちて、また積もる
 * - 粉雪（powder）: 勢いよくスクロールしたとき、積もった雪の表面からふわっと浮く細かい粉
 */
import { abs, clamp, cos, ease, exp, floor, min, sin, sqrt } from '../../lib/math';
import { windAt } from '../../lib/snow-wind';
import type { Air } from './air';
import { type Bed, type Beds, BIG, pileAt, take } from './beds';
import type { Falling, Grains } from './flakes';
import { advance, type Moving, steer } from './motion';
import { rand, randomAngle, randomLook, several } from './random';

interface Puff extends Falling, Moving {
  alpha: number;
  /** 手前を通り過ぎる台。はじいた雪の多くは、元の台には戻らずに前へ落ちる */
  past: Bed | undefined;
}

interface Powder extends Moving {
  bed: Bed;
  snow: number; // 元の台から取った量（px²）
  size: number;
  image: HTMLCanvasElement;
  /** もやの中できらめく粒。明るい面では、もやだけだと見えない */
  specks: { look: number; far: number; turn: number; radius: number }[];
  angle: number;
  spin: number;
  alpha: number;
  life: number;
  span: number;
  lift: number;
}

const MAX_PUFFS = 300;
const PASS = 0.75; // 元の台の前を通り過ぎて落ちる割合
const MAX_POWDER = { phone: 80, wide: 300 };
const FAST = 0.55; // これより勢いがあるとき、粉が浮き始める（0..1）
const GUST = 0.4; // 勢いがゆるんでから、粉が浮き続ける秒数。止まったところの雪も舞わせる
const SPECKS = 4; // もや 1 つに混ぜる粒の数
const SHED = { flat: 3.4, cap: 1.4 }; // 雪の 1 列から、1 秒に浮く粉の数
const REST = 20; // 一度舞ったら、次に舞えるまでの秒数。動かすたびに舞うとわずらわしい

export type Puffs = ReturnType<typeof createPuffs>;

export function createPuffs(air: Air, grains: Grains) {
  let puffs: Puff[] = [];
  return {
    /**
     * snow は粒が運ぶ雪の量（px²）、scale は粒の大きさ、from は元の台。
     * いっぱいのときは、飛んでいる粒に量だけを足し、雪を途中で消さない
     */
    add(x: number, y: number, vx: number, vy: number, snow: number, scale = 1, from?: Bed): void {
      const full = puffs[floor(rand(0, MAX_PUFFS))];
      if (full && puffs.length >= MAX_PUFFS) {
        full.snow += snow;
        return;
      }
      puffs.push({
        x: x + rand(-4, 4),
        y: y + rand(-3, 1),
        prevY: y,
        vx: vx + rand(-42, 42),
        vy: vy - rand(28, 76),
        radius: rand(0.9, 3) * scale,
        snow,
        alpha: rand(0.6, 0.95),
        look: randomLook(),
        near: false,
        angle: randomAngle(),
        past: Math.random() < PASS || !from?.host.flat ? from : undefined,
      });
    },

    /** 下の台に着いて積もるか、画面の外へ出るまで落ちる */
    step(dt: number, t: number, scrolled: number): void {
      puffs = puffs.filter((p) => {
        p.y -= scrolled; // 台のまわりの空気と一緒に、ページについて動く
        p.prevY = p.y;
        // 大きなかたまりほど速く落ちる
        steer(p, dt, windAt(t, p.x), 2, 80 + p.radius * 38, 1.7);
        advance(p, dt);
        if (p.y > air.skyHeight + 20 || p.y < -air.skyHeight) return false;
        if (p.vy > 10 && grains.land(p, p.alpha, p.past)) return false;
        air.flake(p, p.x, p.y, p.radius, p.alpha);
        return true;
      });
    },
  };
}

export function createPowder(air: Air, beds: Beds) {
  let powder: Powder[] = [];
  let rush = 0; // スクロールの勢い（0..1）
  let gust = 0;
  let restUntil = 0;

  /** i 列目の雪から、粉を 1 つ浮かせる */
  function lift(bed: Bed, i: number, x: number, y: number, t: number): void {
    // 一様に浮くと機械的に見えるので、ゆっくり移る濃淡を作る
    const thick = 0.5 + 0.5 * sin(x * 0.021 + t * 0.7) * sin(x * 0.0083 - t * 0.4 + 1.3);
    const { wisps } = air.textures;
    const image = wisps[floor(rand(0, wisps.length))];
    if (!image || Math.random() > 0.15 + thick * 1.1) return;
    const snow = take(bed, i, bed.host.flat ? 0.2 : 0.15, 3, false);
    if (!snow) return;
    const scale = bed.size / BIG;
    powder.push({
      bed,
      snow,
      x,
      y,
      vx: 0,
      vy: 0,
      size: rand(20, 44) * scale,
      image,
      specks: several(SPECKS, () => ({
        look: randomLook(),
        far: sqrt(Math.random()),
        turn: randomAngle(),
        radius: rand(0.6, 1.5),
      })),
      angle: randomAngle(),
      spin: rand(-0.5, 0.5),
      alpha: rand(0.6, 1),
      life: 0,
      span: rand(2.2, 3.8),
      lift: (30 + 85 * thick) * rand(0.1, 1.2) * sqrt(scale),
    });
  }

  /** 勢いよく動かしたときに一度だけ浮かせ、しばらく休む */
  function raise(dt: number, t: number, scrolled: number): void {
    const speed = clamp((abs(scrolled) / dt - 60) / 900, 0, 1);
    rush += (speed - rush) * ease(dt, speed > rush ? 10 : 5);
    if (gust <= 0) {
      if (rush < FAST || t < restUntil) return;
      gust = GUST;
    }
    restUntil = t + REST;
    if (rush < FAST) gust -= dt;
    const room = (air.phone ? MAX_POWDER.phone : MAX_POWDER.wide) - powder.length;
    beds.each((bed, i, x, y) => {
      // 空きが減るほど控える。細かい列の多い文字の雪を先に減らし、枠の雪から舞う分を残す
      const [shed, share] = bed.host.flat ? [SHED.flat, 300] : [SHED.cap, 2000];
      if (Math.random() < min(rush * dt * shed, room / share)) lift(bed, i, x, y, t);
    });
  }

  function float(p: Powder, dt: number, t: number, scrolled: number): boolean {
    p.life += dt;
    p.y -= scrolled;
    if (p.life >= p.span || p.y < -40 || p.y > innerHeight + 40) return false;
    // 持ち上げる力はゆっくり効き始めて、ゆっくり消える。揺れは場所で決め、近くの粉をまとめて動かす
    const up = p.lift * min(1, p.life * 2.6) * exp(-p.life * 1.3) * 1.7;
    const eddy = 9 * sin(p.x * 0.013 + p.y * 0.012 + t * 0.9) + 5 * sin(p.y * 0.035 - t * 1.4);
    steer(p, dt, windAt(t, p.x) + eddy, 1.8, 11 - up, 5);
    advance(p, dt);
    p.angle += p.spin * dt;
    const left = 1 - p.life / p.span;
    // 薄れながら、元の雪に戻って積もる
    if (left < 0.5) pileAt(p.bed, p.x, dt * p.snow * 0.65);
    const spread = 0.3 + 0.7 * ease(p.life, 1.6);
    const alpha = p.alpha * min(1, p.life * 9, left * 2.2);
    const reach = p.size * spread;
    air.stamp(p.image, p.x, p.y, reach, alpha, p.angle);
    for (const { look, far, turn, radius } of p.specks) {
      const angle = turn + p.angle;
      const x = p.x + cos(angle) * far * reach * 0.8;
      const y = p.y + sin(angle) * far * reach * 0.6;
      air.flake({ look, near: false, angle }, x, y, radius, alpha);
    }
    return true;
  }

  return {
    step(dt: number, t: number, scrolled: number): void {
      raise(dt, t, scrolled);
      powder = powder.filter((p) => float(p, dt, t, scrolled));
    },
  };
}
