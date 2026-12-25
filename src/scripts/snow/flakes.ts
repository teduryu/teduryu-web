/**
 * 降る雪と、積もった雪に着いた粒。着いた粒は表面に乗り、沈みながらその場所の雪を厚くする。
 */
import type { Air, FlakeLook } from './air';
import type { Caps } from './caps';
import { holds, type Ledge, type Ledges, pileAt } from './ledges';
import { rand, randomLook } from './random';

/** 雪をかき回す指やポインタ */
export interface Stirrer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}

export interface Falling extends FlakeLook {
  x: number;
  y: number;
  prevY: number;
  radius: number;
}

interface Flake extends Falling {
  vx: number;
  vy: number;
  depth: number; // 0.3（遠い）〜 1（近い）
  alpha: number;
  shown: number; // 空中に現れるときの濃さ（0..1）
  phase: number;
  swaySpeed: number;
  sway: number;
  spin: number;
}

interface Grain extends FlakeLook {
  ledge: Ledge;
  at: number; // 台の左端からの距離
  radius: number;
  alpha: number;
  age: number;
}

export type Surface = (ledge: Ledge, x: number) => number;

const COUNT = { phone: 130, wide: 230 };
const READING = 0.6; // 読むページで降らせる割合
const MELT = 0.8; // 着いた粒が、積もった雪になじむまでの秒数
const GAIN = 0.4; // 粒の大きさのうち、雪の厚みになる割合
const STIR_RADIUS = 175;
const MAX_SPEED = 360;

export function createGrains(air: Air, ledges: Ledges, surface: Surface) {
  let grains: Grain[] = [];
  return {
    /** 落ちてきた粒が積もった雪に触れたら、そこに乗せる */
    land(p: Falling, alpha: number): boolean {
      const ledge = ledges.visible().find((l) => {
        if (!holds(l, p.x)) return false;
        const top = surface(l, p.x);
        // 待つ間に雪が厚くなった分だけ、少し下からも拾う
        return p.prevY <= top + 3 && p.y >= top;
      });
      if (!ledge) return false;
      const { radius, look, near, angle } = p;
      grains.push({ ledge, at: p.x - ledge.rect.left, radius, alpha, look, near, angle, age: 0 });
      return true;
    },

    /** スクロール中は画面に固定したキャンバスが台から遅れるので、乗った粒はすぐ雪になじませる */
    step(dt: number, scrolling: boolean): void {
      grains = grains.filter((g) => {
        const before = g.age;
        g.age = scrolling ? MELT : Math.min(MELT, g.age + dt);
        const x = g.ledge.rect.left + g.at;
        pileAt(g.ledge, x, (g.radius * GAIN * (g.age - before)) / MELT);
        if (g.age >= MELT || !g.ledge.visible) return false;
        const k = g.age / MELT;
        const y = surface(g.ledge, x) + g.radius * (k * 1.1 - 0.6);
        air.flake(g, x, y, g.radius, g.alpha * (1 - k * k));
        return true;
      });
    },
  };
}

export type Grains = ReturnType<typeof createGrains>;

export function createFlakes(air: Air, ledges: Ledges, grains: Grains, caps: Caps) {
  let flakes: Flake[] = [];
  let lag = 0; // 降る雪にまだ伝えていないスクロールの量

  /** 行の面の上か。空中に現れる粒はここを避け、文字にかぶせない */
  const onRow = (x: number, y: number): boolean =>
    ledges.visible().some(({ rect }) => {
      const inside = x > rect.left - 6 && x < rect.right + 6;
      return inside && y > rect.top - 14 && y < rect.bottom;
    });

  /**
   * 粒を置き直す。ふだんは画面の上から降らせる。
   * 着いた粒まですべて上から降らせると行の下に雪が届かないので、空中のどこかに薄く現れさせる
   */
  function place(f: Flake, midair: boolean): void {
    for (let tries = 0; tries < 12; tries += 1) {
      f.x = rand(-28, air.width + 28);
      f.y = midair ? rand(-20, air.skyHeight) : rand(-54, -6);
      if (!midair || !onRow(f.x, f.y)) break;
    }
    f.prevY = f.y;
    f.vx = rand(-8, 8) * f.depth;
    f.vy = rand(28, 56) * (0.55 + f.depth * 0.68);
    f.shown = midair ? 0 : 1;
  }

  function makeFlake(): Flake {
    // 遠くの小さな粒が多く、手前の大きくぼけた粒は少ない
    const depth = 0.3 + 0.7 * Math.random() ** 1.7;
    const near = depth > 0.82;
    const flake: Flake = {
      x: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      radius: (0.9 + 3.6 * depth ** 2) * rand(0.75, 1.3),
      depth,
      alpha: near ? rand(0.45, 0.7) : rand(0.6, 1),
      shown: 0,
      phase: rand(0, Math.PI * 2),
      swaySpeed: rand(0.8, 1.8),
      sway: rand(10, 26) * depth,
      angle: rand(0, Math.PI * 2),
      spin: rand(-1, 1),
      look: randomLook(),
      near,
    };
    place(flake, true);
    return flake;
  }

  /** ポインタのまわりの雪を、動かした向きと渦に巻き込む */
  function stir(f: Flake, dt: number, by: Stirrer): void {
    const dx = f.x - by.x;
    const dy = f.y - by.y;
    const far = Math.hypot(dx, dy);
    if (far >= STIR_RADIUS || far <= 1) return;
    const pull = (1 - far / STIR_RADIUS) ** 2 * dt;
    const turn = by.vx >= 0 ? 1 : -1;
    const rush = Math.min(800, Math.hypot(by.vx, by.vy)) * 0.24;
    f.vx += pull * (by.vx * 3.2 * f.depth - (dy / far) * turn * (46 + rush) * 2.8);
    f.vy += pull * (by.vy * 2.5 * f.depth + (dx / far) * turn * (34 + rush) * 2.2);
  }

  return {
    /** 画面の幅に合わせて粒の数をそろえる */
    fill(): void {
      const count = (air.phone ? COUNT.phone : COUNT.wide) * (air.reading ? READING : 1);
      flakes = Array.from({ length: Math.round(count) }, (_, i) => flakes[i] ?? makeFlake());
    },

    /** 押したところから、まわりの雪を外へ散らす */
    scatter(x: number, y: number): void {
      for (const f of flakes) {
        const dx = f.x - x;
        const dy = f.y - y;
        const far = Math.hypot(dx, dy);
        if (far <= 1 || far >= STIR_RADIUS) continue;
        const push = (1 - far / STIR_RADIUS) * 165 * f.depth;
        f.vx += (dx / far) * push;
        f.vy += (dy / far) * push - 28;
      }
    },

    step(dt: number, t: number, scrolled: number, stirrer: Stirrer): void {
      // コマが落ちてスクロールがまとめて届いても、跳ばずになめらかに追いつく
      lag += scrolled;
      const glide = lag * (1 - Math.exp(-dt * 14));
      lag -= glide;
      const wind = Math.sin(t * 0.26) * 18 - 10;

      for (const f of flakes) {
        f.prevY = f.y;
        const drift = wind * (0.5 + f.depth * 0.65) + Math.sin(t * f.swaySpeed + f.phase) * f.sway;
        f.vx += (drift - f.vx) * Math.min(1, dt * 2);
        f.vy += (30 + f.depth * 34 - f.vy) * Math.min(1, dt * 2.2);
        if (stirrer.active) stir(f, dt, stirrer);
        const limit = Math.min(1, MAX_SPEED / Math.max(1, Math.hypot(f.vx, f.vy)));
        f.vx *= limit;
        f.vy *= limit;
        f.x += f.vx * dt;
        f.y += f.vy * dt - glide * f.depth * 0.28;
        f.angle += (f.spin + f.vx * 0.008) * dt;
        f.shown = Math.min(1, f.shown + dt * 1.6);

        const landed = f.vy > 0 && (grains.land(f, f.alpha * f.shown) || caps.land(f));
        if (landed) place(f, Math.random() < 0.7);
        else if (f.y > air.skyHeight + 28) place(f, false);
        else if (f.y < -60) f.y = air.skyHeight + rand(4, 18);
        if (f.x < -34) f.x = air.width + 30;
        else if (f.x > air.width + 34) f.x = -30;

        air.flake(f, f.x, f.y, f.radius, f.alpha * f.shown);
      }
    },
  };
}
