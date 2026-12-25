/**
 * 積もった雪から離れて舞うもの。
 * - 粉（puff）: はじいたり崩れたりして飛び散る粒。下の台に落ちて、また積もる
 * - 粉雪（powder）: 勢いよくスクロールしたとき、積もった雪の表面からふわっと浮く細かい粉
 */
import { depthOf, STEP, scrape, THIN } from '../../lib/snow-drift';
import { windAt } from '../../lib/snow-wind';
import type { Air } from './air';
import type { Caps, Settle } from './caps';
import type { Falling, Grains } from './flakes';
import { holds, type Ledge, type Ledges, pileAt, startOf, wake } from './ledges';
import { rand, randomLook } from './random';

interface Puff extends Falling {
  vx: number;
  vy: number;
  alpha: number;
  /** 手前を通り過ぎる台。はじいた雪の多くは、元の台には戻らずに前へ落ちる */
  past: Ledge | undefined;
}

interface Powder {
  settle: Settle;
  x: number;
  y: number;
  vx: number;
  vy: number;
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
const SHED = 1.4; // 文字の上の雪の 1px の幅から、1 秒に浮く粉の数
const BIG_TEXT = 48; // この大きさの文字で、粉の大きさが台の雪と同じになる（px）
const REST = 20; // 一度舞ったら、次に舞えるまでの秒数。動かすたびに舞うとわずらわしい

export type Puffs = ReturnType<typeof createPuffs>;

export function createPuffs(air: Air, grains: Grains) {
  let puffs: Puff[] = [];
  return {
    /**
     * snow は粒が運ぶ雪の量（px²）、scale は粒の大きさ、from は元の台。
     * いっぱいのときは、飛んでいる粒に量だけを足し、雪を途中で消さない
     */
    add(x: number, y: number, vx: number, vy: number, snow: number, scale = 1, from?: Ledge): void {
      const full = puffs[Math.floor(Math.random() * MAX_PUFFS)];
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
        angle: rand(0, Math.PI * 2),
        past: Math.random() < PASS ? from : undefined,
      });
    },

    /** 下の台に着いて積もるか、画面の外へ出るまで落ちる */
    step(dt: number, t: number, scrolled: number): void {
      puffs = puffs.filter((p) => {
        p.y -= scrolled; // 台のまわりの空気と一緒に、ページについて動く
        p.prevY = p.y;
        p.vx += (windAt(t, p.x) - p.vx) * Math.min(1, dt * 2);
        // 大きなかたまりほど速く落ちる
        p.vy += (80 + p.radius * 38 - p.vy) * Math.min(1, dt * 1.7);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > air.skyHeight + 20 || p.y < -air.skyHeight) return false;
        if (p.vy > 10 && grains.land(p, p.alpha, p.past)) return false;
        air.flake(p, p.x, p.y, p.radius, p.alpha);
        return true;
      });
    },
  };
}

export function createPowder(air: Air, ledges: Ledges, caps: Caps) {
  let powder: Powder[] = [];
  let rush = 0; // スクロールの勢い（0..1）
  let gust = 0;
  let restUntil = 0;

  /** 粉を 1 つ浮かせる。scale は、台の雪を 1 としたときの大きさ。返すのは浮いたかどうか */
  function lift(x: number, y: number, scale: number, t: number, settle: Settle): boolean {
    // 一様に浮くと機械的に見えるので、ゆっくり移る濃淡を作る
    const thick = 0.5 + 0.5 * Math.sin(x * 0.021 + t * 0.7) * Math.sin(x * 0.0083 - t * 0.4 + 1.3);
    const { wisps } = air.textures;
    const image = wisps[Math.floor(Math.random() * wisps.length)];
    if (!image || Math.random() > 0.15 + thick * 1.1) return false;
    powder.push({
      settle,
      x,
      y,
      vx: 0,
      vy: 0,
      size: rand(20, 44) * scale,
      image,
      specks: Array.from({ length: SPECKS }, () => ({
        look: randomLook(),
        far: Math.sqrt(Math.random()),
        turn: rand(0, Math.PI * 2),
        radius: rand(0.6, 1.5),
      })),
      angle: rand(0, Math.PI * 2),
      spin: rand(-0.5, 0.5),
      alpha: rand(0.6, 1),
      life: 0,
      span: rand(2.2, 3.8),
      lift: (30 + 85 * thick) * rand(0.1, 1.2) * Math.sqrt(scale),
    });
    return true;
  }

  function liftFrom(ledge: Ledge, i: number, t: number): void {
    const depth = depthOf(ledge.drift, i);
    if (depth < THIN + 0.3) return;
    const settle = (x: number, amount: number) => {
      if (ledge.visible && holds(ledge, x)) pileAt(ledge, x, amount);
    };
    if (!lift(startOf(ledge) + i * STEP, ledge.rect.top - depth, 1, t, settle)) return;
    for (let k = -3; k <= 3; k += 1) scrape(ledge.drift, i + k, 0.2);
    wake(ledge);
  }

  /** 勢いよく動かしたときに一度だけ浮かせ、しばらく休む */
  function raise(dt: number, t: number, scrolled: number): void {
    const speed = Math.min(1, Math.max(0, Math.abs(scrolled) / dt - 60) / 900);
    rush += (speed - rush) * (1 - Math.exp(-dt * (speed > rush ? 10 : 5)));
    const seen = ledges.visible();
    if (gust <= 0) {
      if (rush < FAST || t < restUntil) return;
      gust = GUST;
    }
    restUntil = t + REST;
    if (rush < FAST) gust -= dt;
    const room = (air.phone ? MAX_POWDER.phone : MAX_POWDER.wide) - powder.length;
    // 空きが減るほど控え、台の雪から舞う分を残す
    const chance = Math.min(rush * dt * SHED, room / 2000);
    caps.comb((x, y, size, settle) =>
      Math.random() < chance && lift(x, y, size / BIG_TEXT, t, settle) ? 0.15 : 0,
    );
    for (const ledge of seen) {
      const inner = ledge.drift.length - 2;
      const count = Math.min(Math.max(0, room / seen.length), inner * rush * dt * 3.4);
      for (let n = Math.floor(count + Math.random()); n > 0; n -= 1) {
        liftFrom(ledge, 1 + Math.floor(Math.random() * inner), t);
      }
    }
  }

  function float(p: Powder, dt: number, t: number, scrolled: number): boolean {
    p.life += dt;
    p.y -= scrolled;
    if (p.life >= p.span || p.y < -40 || p.y > air.height + 40) return false;
    // 持ち上げる力はゆっくり効き始めて、ゆっくり消える。揺れは場所で決め、近くの粉をまとめて動かす
    const up = p.lift * Math.min(1, p.life * 2.6) * Math.exp(-p.life * 1.3) * 1.7;
    const eddy =
      9 * Math.sin(p.x * 0.013 + p.y * 0.012 + t * 0.9) + 5 * Math.sin(p.y * 0.035 - t * 1.4);
    p.vx += (windAt(t, p.x) + eddy - p.vx) * Math.min(1, dt * 1.8);
    p.vy += (11 - up - p.vy) * Math.min(1, dt * 5);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
    const left = 1 - p.life / p.span;
    // 薄れながら、元の雪に戻って積もる
    if (left < 0.5) p.settle(p.x, dt * 0.24);
    const spread = 0.3 + 0.7 * (1 - Math.exp(-p.life * 1.6));
    const alpha = p.alpha * Math.min(1, p.life * 9, left * 2.2);
    const reach = p.size * spread;
    air.stamp(p.image, p.x, p.y, reach, alpha, p.angle);
    for (const { look, far, turn, radius } of p.specks) {
      const angle = turn + p.angle;
      const x = p.x + Math.cos(angle) * far * reach * 0.8;
      const y = p.y + Math.sin(angle) * far * reach * 0.6;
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
