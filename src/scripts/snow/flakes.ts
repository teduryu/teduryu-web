/**
 * 降る雪と、積もった雪に着いた粒。粒には奥行きがあり、台と同じ奥行きの粒だけが着く。
 * 奥の粒は台の後ろを、手前の粒は前を通り過ぎる。着いた粒は表面に乗り、沈みながらその場所の雪を厚くする。
 */
import { hypot, max, min, round, sin } from '../../lib/math';
import { at } from '../../lib/snow-bed';
import { windAt } from '../../lib/snow-wind';
import type { Air, FlakeLook } from './air';
import { type Bed, type Beds, columnAt, pileAt, rectOf } from './beds';
import { advance, type Moving, steer } from './motion';
import { rand, randomAngle, randomLook, several } from './random';

/** 雪をかき回す指やポインタ */
export interface Stirrer extends Moving {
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

interface Flake extends Falling, Moving {
  depth: number; // 0.3（遠い）〜 1（近い）
  alpha: number;
  shown: number; // 空中に現れるときの濃さ（0..1）
  phase: number;
  swaySpeed: number;
  sway: number;
  spin: number;
}

interface Grain extends FlakeLook {
  bed: Bed;
  at: number; // 要素の左端からの距離
  radius: number;
  snow: number;
  alpha: number;
  age: number;
}

export type Surface = (bed: Bed, x: number) => number;

const COUNT = { phone: 130, wide: 230 };
const READING = 0.6; // 読むページで降らせる割合
const MELT = 0.8; // 着いた粒が、積もった雪になじむまでの秒数
const SNOW = 5.8; // 粒の大きさ 1px あたりの、積もる雪の量（px²）
const PLANE = { far: 0.45, near: 0.7 }; // 台のある奥行きの範囲
const STIR_RADIUS = 175;
const MAX_SPEED = 360;

export function createGrains(air: Air, beds: Beds, surface: Surface) {
  let grains: Grain[] = [];
  return {
    /** 落ちてきた粒が積もった雪に触れたら、そこに乗せる。past は、前を通り過ぎる台 */
    land(p: Falling, alpha: number, past?: Bed): boolean {
      const bed = beds.visible().find((b) => {
        if (b === past || !at(b.room, columnAt(b, p.x))) return false;
        const top = surface(b, p.x);
        // 待つ間に雪が厚くなった分だけ、少し下からも拾う
        return p.prevY <= top + 3 && p.y >= top;
      });
      if (!bed) return false;
      const { radius, look, near, angle } = p;
      const snow = p.snow * (bed.host.flat ? 1 : 0.5); // 文字の上は薄いので、ゆっくり積もらせる
      const from = rectOf(bed).left;
      grains.push({ bed, at: p.x - from, radius, snow, alpha, look, near, angle, age: 0 });
      return true;
    },

    /** スクロール中は画面に固定したキャンバスが台から遅れるので、乗った粒はすぐ雪になじませる */
    step(dt: number, scrolling: boolean): void {
      grains = grains.filter((g) => {
        const before = g.age;
        g.age = scrolling ? MELT : min(MELT, g.age + dt);
        const x = rectOf(g.bed).left + g.at;
        pileAt(g.bed, x, (g.snow * (g.age - before)) / MELT);
        if (g.age >= MELT || !g.bed.host.visible) return false;
        const k = g.age / MELT;
        const y = surface(g.bed, x) + g.radius * (k * 1.1 - 0.6);
        air.flake(g, x, y, g.radius, g.alpha * (1 - k * k));
        return true;
      });
    },
  };
}

export type Grains = ReturnType<typeof createGrains>;

export function createFlakes(air: Air, beds: Beds, grains: Grains) {
  let flakes: Flake[] = [];

  /** 行の面の上か。台より奥の粒は、ここで行の後ろに隠れる */
  const behindRow = (f: Flake): boolean =>
    !air.reading &&
    f.depth < PLANE.near &&
    beds.flats().some(({ host: { rect } }) => {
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
      snow: radius * SNOW,
      depth,
      alpha: near ? rand(0.45, 0.7) : rand(0.6, 1),
      shown: 0,
      phase: randomAngle(),
      swaySpeed: rand(0.8, 1.8),
      sway: rand(10, 26) * depth,
      angle: randomAngle(),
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
    const far = hypot(dx, dy);
    if (far >= STIR_RADIUS || far <= 1) return;
    const pull = (1 - far / STIR_RADIUS) ** 2 * dt;
    const turn = by.vx >= 0 ? 1 : -1;
    const rush = min(800, hypot(by.vx, by.vy)) * 0.24;
    f.vx += pull * (by.vx * 3.2 * f.depth - (dy / far) * turn * rush * 2.8);
    f.vy += pull * (by.vy * 2.5 * f.depth + (dx / far) * turn * rush * 2.2);
  }

  return {
    /** 画面の幅に合わせて粒の数をそろえる */
    fill(): void {
      const count = (air.phone ? COUNT.phone : COUNT.wide) * (air.reading ? READING : 1);
      flakes = several(round(count), (i) => flakes[i] ?? makeFlake());
    },

    /** 降る雪は画面に付き、スクロールでは動かさない */
    step(dt: number, t: number, stirrer: Stirrer): void {
      for (const f of flakes) {
        f.prevY = f.y;
        const wind = windAt(t, f.x);
        const drift = wind * (0.5 + f.depth * 0.65) + sin(t * f.swaySpeed + f.phase) * f.sway;
        steer(f, dt, drift, 2, 30 + f.depth * 34, 2.2);
        if (stirrer.active) stir(f, dt, stirrer);
        const limit = min(1, MAX_SPEED / max(1, hypot(f.vx, f.vy)));
        f.vx *= limit;
        f.vy *= limit;
        advance(f, dt);
        f.angle += (f.spin + f.vx * 0.008) * dt;
        f.shown = min(1, f.shown + dt * 1.6);

        const reaches = f.vy > 0 && f.depth > PLANE.far && f.depth < PLANE.near;
        const landed = reaches && grains.land(f, f.alpha * f.shown);
        if (landed || f.y > air.skyHeight + 28) place(f, false);
        if (f.x < -34) f.x = air.width + 30;
        else if (f.x > air.width + 34) f.x = -30;

        if (!behindRow(f)) air.flake(f, f.x, f.y, f.radius, f.alpha * f.shown);
      }
    },
  };
}
