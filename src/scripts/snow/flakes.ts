/**
 * 降る雪と、積もった雪に着いた粒。粒には奥行きがあり、台と同じ奥行きの粒だけが着く。
 * 奥の粒は台の後ろを、手前の粒は前を通り過ぎる。着いた粒は表面に乗り、沈みながらその場所の雪を厚くする。
 */
import { PILE } from '../../lib/snow-drift';
import { windAt } from '../../lib/snow-wind';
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
  /** 着いた台に足す雪の量（px²） */
  snow: number;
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
  snow: number;
  alpha: number;
  age: number;
}

export type Surface = (ledge: Ledge, x: number) => number;

const COUNT = { phone: 130, wide: 230 };
const READING = 0.6; // 読むページで降らせる割合
const MELT = 0.8; // 着いた粒が、積もった雪になじむまでの秒数
const GAIN = 0.4; // 粒の大きさのうち、雪の厚みになる割合
const PLANE = { far: 0.45, near: 0.7 }; // 台のある奥行きの範囲
const STIR_RADIUS = 175;
const MAX_SPEED = 360;

export function createGrains(air: Air, ledges: Ledges, surface: Surface) {
  let grains: Grain[] = [];
  return {
    /** 落ちてきた粒が積もった雪に触れたら、そこに乗せる。past は、前を通り過ぎる台 */
    land(p: Falling, alpha: number, past?: Ledge): boolean {
      const ledge = ledges.visible().find((l) => {
        if (l === past || !holds(l, p.x)) return false;
        const top = surface(l, p.x);
        // 待つ間に雪が厚くなった分だけ、少し下からも拾う
        return p.prevY <= top + 3 && p.y >= top;
      });
      if (!ledge) return false;
      const { radius, snow, look, near, angle } = p;
      const at = p.x - ledge.rect.left;
      grains.push({ ledge, at, radius, snow, alpha, look, near, angle, age: 0 });
      return true;
    },

    /** スクロール中は画面に固定したキャンバスが台から遅れるので、乗った粒はすぐ雪になじませる */
    step(dt: number, scrolling: boolean): void {
      grains = grains.filter((g) => {
        const before = g.age;
        g.age = scrolling ? MELT : Math.min(MELT, g.age + dt);
        const x = g.ledge.rect.left + g.at;
        pileAt(g.ledge, x, ((g.snow / PILE) * (g.age - before)) / MELT);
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

  /** 行の面の上か。台より奥の粒は、ここで行の後ろに隠れる */
  const behindRow = (f: Flake): boolean =>
    !air.reading &&
    f.depth < PLANE.near &&
    ledges.visible().some(({ rect }) => {
      const inside = f.x > rect.left && f.x < rect.right;
      return inside && f.y > rect.top && f.y < rect.bottom;
    });

  /** 粒を画面の上に戻す。はじめの一度だけは、降っている途中の空に散らして現れさせる */
  function place(f: Flake, first: boolean): void {
    f.x = rand(-28, air.width + 28);
    f.y = first ? rand(-20, air.skyHeight) : rand(-54, -6);
    f.prevY = f.y;
    f.vx = windAt(0, 0) * f.depth;
    f.vy = rand(28, 56) * (0.55 + f.depth * 0.68);
    f.shown = first ? 0 : 1;
  }

  function makeFlake(): Flake {
    // 遠くの小さな粒が多く、手前の大きくぼけた粒は少ない
    const depth = 0.3 + 0.7 * Math.random() ** 1.7;
    const near = depth > 0.82;
    const radius = (0.9 + 3.6 * depth ** 2) * rand(0.75, 1.3);
    const flake: Flake = {
      x: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      radius,
      snow: radius * GAIN * PILE,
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

  /** ポインタのまわりの雪を、動かした向きと渦に巻き込む。止まっているポインタは風を起こさない */
  function stir(f: Flake, dt: number, by: Stirrer): void {
    const dx = f.x - by.x;
    const dy = f.y - by.y;
    const far = Math.hypot(dx, dy);
    if (far >= STIR_RADIUS || far <= 1) return;
    const pull = (1 - far / STIR_RADIUS) ** 2 * dt;
    const turn = by.vx >= 0 ? 1 : -1;
    const rush = Math.min(800, Math.hypot(by.vx, by.vy)) * 0.24;
    f.vx += pull * (by.vx * 3.2 * f.depth - (dy / far) * turn * rush * 2.8);
    f.vy += pull * (by.vy * 2.5 * f.depth + (dx / far) * turn * rush * 2.2);
  }

  return {
    /** 画面の幅に合わせて粒の数をそろえる */
    fill(): void {
      const count = (air.phone ? COUNT.phone : COUNT.wide) * (air.reading ? READING : 1);
      flakes = Array.from({ length: Math.round(count) }, (_, i) => flakes[i] ?? makeFlake());
    },

    /** 降る雪は画面に付き、スクロールでは動かさない */
    step(dt: number, t: number, stirrer: Stirrer): void {
      for (const f of flakes) {
        f.prevY = f.y;
        const wind = windAt(t, f.x);
        const drift = wind * (0.5 + f.depth * 0.65) + Math.sin(t * f.swaySpeed + f.phase) * f.sway;
        f.vx += (drift - f.vx) * Math.min(1, dt * 2);
        f.vy += (30 + f.depth * 34 - f.vy) * Math.min(1, dt * 2.2);
        if (stirrer.active) stir(f, dt, stirrer);
        const limit = Math.min(1, MAX_SPEED / Math.max(1, Math.hypot(f.vx, f.vy)));
        f.vx *= limit;
        f.vy *= limit;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.angle += (f.spin + f.vx * 0.008) * dt;
        f.shown = Math.min(1, f.shown + dt * 1.6);

        const reaches = f.vy > 0 && f.depth > PLANE.far && f.depth < PLANE.near;
        const landed = reaches && (grains.land(f, f.alpha * f.shown) || caps.land(f));
        if (landed || f.y > air.skyHeight + 28) place(f, false);
        if (f.x < -34) f.x = air.width + 30;
        else if (f.x > air.width + 34) f.x = -30;

        if (!behindRow(f)) air.flake(f, f.x, f.y, f.radius, f.alpha * f.shown);
      }
    },
  };
}
