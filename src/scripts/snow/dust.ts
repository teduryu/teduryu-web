/**
 * 積もった雪から離れて舞うもの。
 * - 粉（puff）: はじいたり崩れたりして飛び散る粒。落ちて、また積もる
 * - 粉雪（powder）: 勢いよくスクロールしたとき、積もった雪の表面からふわっと浮く細かい粉
 */
import { depthOf, STEP, scrape, THIN } from '../../lib/snow-drift';
import type { Air } from './air';
import type { Falling, Grains } from './flakes';
import { holds, type Ledge, type Ledges, pileAt, startOf, wake } from './ledges';
import { rand, randomLook } from './random';

interface Puff extends Falling {
  vx: number;
  vy: number;
  alpha: number;
  life: number;
  span: number;
  settles: boolean;
}

interface Powder {
  ledge: Ledge;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  image: HTMLCanvasElement;
  angle: number;
  spin: number;
  alpha: number;
  life: number;
  span: number;
  lift: number;
}

const MAX_PUFFS = 240;
const MAX_POWDER = { phone: 80, wide: 300 };
const GUST = 0.4; // 一度に粉が浮き続ける秒数
const REST = 20; // 一度舞ったら、次に舞えるまでの秒数。動かすたびに舞うとわずらわしい

export type Puffs = ReturnType<typeof createPuffs>;

export function createPuffs(air: Air, grains: Grains) {
  let puffs: Puff[] = [];
  return {
    /** settles は、落ちてまた積もるか */
    add(x: number, y: number, vx: number, vy: number, settles = true): void {
      if (puffs.length >= MAX_PUFFS) puffs.shift();
      puffs.push({
        x: x + rand(-4, 4),
        y: y + rand(-3, 1),
        prevY: y,
        vx: vx + rand(-42, 42),
        vy: vy - rand(28, 76),
        radius: rand(0.9, 3),
        alpha: rand(0.6, 0.95),
        look: randomLook(),
        near: false,
        angle: rand(0, Math.PI * 2),
        life: 0,
        span: rand(0.8, 1.7),
        settles,
      });
    },

    step(dt: number, scrolled: number): void {
      puffs = puffs.filter((p) => {
        p.life += dt;
        if (p.life >= p.span) return false;
        p.y -= scrolled; // 台のまわりの空気と一緒に、ページについて動く
        p.prevY = p.y;
        p.vx *= Math.exp(-dt * 2);
        p.vy += 135 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const fade = 1 - p.life / p.span;
        if (p.settles && p.life > 0.24 && p.vy > 10 && grains.land(p, p.alpha * fade)) return false;
        air.flake(p, p.x, p.y, p.radius * (0.7 + fade * 0.3), p.alpha * fade);
        return true;
      });
    },
  };
}

export function createPowder(air: Air, ledges: Ledges) {
  let powder: Powder[] = [];
  let rush = 0; // スクロールの勢い（0..1）
  let gust = 0;
  let restUntil = 0;

  function lift(ledge: Ledge, i: number, t: number): void {
    const depth = depthOf(ledge.drift, i);
    if (depth < THIN + 0.3) return;
    const x = startOf(ledge) + i * STEP;
    // 一様に浮くと機械的に見えるので、ゆっくり移る濃淡を作る
    const thick = 0.5 + 0.5 * Math.sin(x * 0.021 + t * 0.7) * Math.sin(x * 0.0083 - t * 0.4 + 1.3);
    const { wisps } = air.textures;
    const image = wisps[Math.floor(Math.random() * wisps.length)];
    if (!image || Math.random() > 0.15 + thick * 1.1) return;
    powder.push({
      ledge,
      x,
      y: ledge.rect.top - depth,
      vx: 0,
      vy: 0,
      size: rand(20, 44),
      image,
      angle: rand(0, Math.PI * 2),
      spin: rand(-0.5, 0.5),
      alpha: rand(0.6, 1),
      life: 0,
      span: rand(2.2, 3.8),
      lift: (30 + 85 * thick) * rand(0.1, 1.2),
    });
    for (let k = -3; k <= 3; k += 1) scrape(ledge.drift, i + k, 0.2);
    wake(ledge);
  }

  /** 勢いよく動かしたときに一度だけ浮かせ、しばらく休む */
  function raise(dt: number, t: number, scrolled: number): void {
    const speed = Math.min(1, Math.max(0, Math.abs(scrolled) / dt - 60) / 900);
    rush += (speed - rush) * (1 - Math.exp(-dt * (speed > rush ? 10 : 5)));
    const seen = ledges.visible();
    if (gust <= 0) {
      if (rush < 0.55 || t < restUntil || seen.length === 0) return;
      gust = GUST;
      restUntil = t + REST;
    }
    gust -= dt;
    const room = (air.phone ? MAX_POWDER.phone : MAX_POWDER.wide) - powder.length;
    for (const ledge of seen) {
      const inner = ledge.drift.length - 2;
      const count = Math.min(Math.max(0, room / seen.length), inner * rush * dt * 3.4);
      for (let n = Math.floor(count + Math.random()); n > 0; n -= 1) {
        lift(ledge, 1 + Math.floor(Math.random() * inner), t);
      }
    }
  }

  function float(p: Powder, dt: number, t: number, scrolled: number): boolean {
    p.life += dt;
    p.y -= scrolled;
    if (p.life >= p.span || p.y < -40 || p.y > air.height + 40) return false;
    // 持ち上げる力はゆっくり効き始めて、ゆっくり消える。揺れは場所で決め、近くの粉をまとめて動かす
    const up = p.lift * Math.min(1, p.life * 2.6) * Math.exp(-p.life * 1.3) * 1.7;
    const flow =
      20 * Math.sin(p.x * 0.013 + p.y * 0.012 + t * 0.9) + 11 * Math.sin(p.y * 0.035 - t * 1.4);
    p.vx += (flow - p.vx) * Math.min(1, dt * 1.8);
    p.vy += (11 - up - p.vy) * Math.min(1, dt * 5);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
    const left = 1 - p.life / p.span;
    // 薄れながら、元の雪に戻って積もる
    if (left < 0.5 && p.ledge.visible && holds(p.ledge, p.x)) pileAt(p.ledge, p.x, dt * 0.24);
    const spread = 0.3 + 0.7 * (1 - Math.exp(-p.life * 1.6));
    const alpha = p.alpha * Math.min(1, p.life * 9, left * 2.2);
    air.stamp(p.image, p.x, p.y, p.size * spread, alpha, p.angle);
    return true;
  }

  return {
    step(dt: number, t: number, scrolled: number): void {
      raise(dt, t, scrolled);
      powder = powder.filter((p) => float(p, dt, t, scrolled));
    },
  };
}
