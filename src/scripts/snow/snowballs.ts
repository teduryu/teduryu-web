/**
 * 雪玉。積もった雪を押している間だけ丸く育ち、落とすと崩れて雪に戻る。
 * x・y は画面座標で、台に載った玉だけは台に付いて動く。
 */
import { STEP, scrape } from '../../lib/snow-drift';
import type { Air } from './air';
import type { Puffs } from './dust';
import type { Surface } from './flakes';
import { columnAt, depthAt, type Ledge, type Ledges, pileAt, type Rider, wake } from './ledges';
import { rand } from './random';
import { GRAIN_SIZE } from './texture';

interface Ball {
  x: number;
  y: number;
  vy: number;
  r: number;
  turn: number;
  bumps: number[]; // でき始めのいびつさ
  round: number; // 0..1。握るほど、転がすほど丸くなる
  ledge: Ledge | null; // 載っている台。null は手に持っているか、落ちている
  at: number; // 台の左端からの距離
}

interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  turn: number;
  bumps: number[];
  rest: number; // 止まってからの秒数。0 はまだ動いている
}

type Lump = Pick<Ball, 'x' | 'y' | 'turn' | 'bumps'>;

const GRAVITY = 1500;
const MAX_BALLS = 5;
const MAX_RADIUS = { phone: 28, wide: 34 };
const SOFT_LANDING = 150; // これより遅く着いた玉は、崩れずに載る（px/秒）
const CRUMB_LIFE = 1.6;
const AWAY = 4000; // 影だけを使うとき、形を逃がす距離（px）

const bumps = (count: number, low: number, high: number): number[] =>
  Array.from({ length: count }, () => rand(low, high));

export type Snowballs = ReturnType<typeof createSnowballs>;

export function createSnowballs(air: Air, ledges: Ledges, puffs: Puffs) {
  let balls: Ball[] = [];
  let crumbs: Crumb[] = [];
  let rolling: Ball | null = null; // 台の上で、いま押している玉
  let held: Ball | null = null; // 持ち上げている玉
  let offset = 0; // 押したところと玉の中心のずれ
  const grip = { x: 0, y: 0 };

  const maxRadius = () => (air.phone ? MAX_RADIUS.phone : MAX_RADIUS.wide);
  const snowTop: Surface = (ledge, x) => ledge.rect.top - depthAt(ledge, x);
  const over = (ledge: Ledge, x: number) => x >= ledge.rect.left && x <= ledge.rect.right;

  /** 指の下にある、積もった雪の帯 */
  function bandAt(x: number, y: number, touch: boolean): Ledge | undefined {
    return ledges.visible().find((ledge) => {
      const { top, left, right } = ledge.rect;
      const own = rolling?.ledge === ledge ? rolling.r * 2 + 18 : 0;
      // 読むページでは、すぐ上の文字を選べるように帯を狭くする
      const narrow = air.reading ? 0.6 : 1;
      const up = Math.max((touch ? 44 : 26) * narrow, own);
      const down = (touch ? 30 : 16) * narrow;
      return y > top - up && y < top + down && x > left - 30 && x < right + 30;
    });
  }

  function ballAt(x: number, y: number, slack: number): Ball | undefined {
    return balls.findLast(
      (b) => (b.ledge?.visible ?? true) && Math.hypot(x - b.x, y - b.y) < b.r + slack,
    );
  }

  /** 台に載った玉を、いまの雪の面に合わせる */
  function seat(b: Ball): void {
    if (!b.ledge) return;
    b.x = b.ledge.rect.left + b.at;
    b.y = snowTop(b.ledge, b.x) - b.r + Math.min(3, b.r * 0.14);
  }

  function settle(b: Ball, ledge: Ledge): void {
    b.ledge = ledge;
    b.at = b.x - ledge.rect.left;
    b.vy = 0;
    seat(b);
    wake(ledge, true);
  }

  /** 台から離す。押していなければ、そのまま落ちる */
  function lift(b: Ball): void {
    if (b.ledge) wake(b.ledge, true);
    b.ledge = null;
    b.vy = 0;
    if (rolling === b) rolling = null;
  }

  function begin(ledge: Ledge, x: number): Ball {
    const oldest = balls[0];
    if (oldest && balls.length >= MAX_BALLS) {
      lift(oldest);
      balls.shift();
    }
    const b: Ball = {
      x,
      y: 0,
      vy: 0,
      r: 3.5,
      turn: rand(0, 6),
      bumps: bumps(14, -1, 1),
      round: 0,
      ledge,
      at: 0,
    };
    settle(b, ledge);
    balls.push(b);
    return b;
  }

  /** まわりの雪をまとって太る。雪が薄いほど遅い */
  function grow(b: Ball, ledge: Ledge, amount: number): void {
    const thick = Math.min(1, depthAt(ledge, b.x) / 5);
    b.r = Math.min(maxRadius(), Math.sqrt(b.r * b.r + amount * (0.3 + 0.7 * thick)));
  }

  function gather(b: Ball, ledge: Ledge, dt: number): void {
    b.round = Math.min(1, b.round + dt * 0.5);
    if (b.r < maxRadius()) {
      grow(b, ledge, dt * 160);
      for (let d = -b.r - 10; d <= b.r + 10; d += STEP) {
        scrape(ledge.drift, columnAt(ledge, b.x + d), dt * 1.6);
      }
    }
    wake(ledge, true);
  }

  function roll(b: Ball, ledge: Ledge, toX: number): void {
    const from = b.x;
    const dx = Math.max(-90, Math.min(90, toX - from));
    const far = Math.abs(dx);
    const inside = toX > ledge.rect.left + 2 && toX < ledge.rect.right - 2;
    if (inside && b.r < maxRadius()) {
      grow(b, ledge, far * 0.48);
      for (let d = 0; d <= far; d += STEP) {
        scrape(ledge.drift, columnAt(ledge, from + Math.sign(dx) * d), 0.16);
      }
    }
    b.turn += dx / b.r;
    b.round = Math.min(1, b.round + far / 420);
    b.at += dx;
    seat(b);
    wake(ledge, true);
    if (!inside) lift(b); // 端から転げ落ちる
  }

  /** 大きめの割れ目が数個と細かい粒に崩れ、着いた台に積もる */
  function crumble(b: Ball, on: Ledge | undefined): void {
    balls = balls.filter((other) => other !== b);
    const count = Math.round(6 + b.r / 3);
    for (let i = 0; i < count; i += 1) {
      const u = rand(-0.5, 0.5);
      const size = i < 3 + b.r / 14 ? rand(0.26, 0.44) : rand(0.07, 0.17);
      crumbs.push({
        x: b.x + u * b.r * 1.5,
        y: b.y + rand(-0.4, 0.5) * b.r,
        vx: u * rand(90, 210) + rand(-20, 20),
        vy: -rand(10, 40 + b.r * 2.4),
        r: Math.max(1.6, b.r * size),
        turn: rand(0, 6),
        bumps: bumps(8, -0.26, 0.2),
        rest: 0,
      });
    }
    for (let i = 0; i < 5 + b.r / 3; i += 1) {
      puffs.add(b.x + rand(-1, 1) * b.r, b.y + b.r * 0.6, rand(-60, 60), 0);
    }
    if (!on) return;
    for (let d = -b.r; d <= b.r; d += 5) pileAt(on, b.x + d, b.r * 0.05, true);
  }

  /** でこぼこのかたまりを塗る。左上から光が当たり、表面のざらつきは転がりについて回る */
  function drawLump(c: CanvasRenderingContext2D, lump: Lump, r: number, roughness: number): void {
    const { x, y, turn, bumps: rough } = lump;
    const { ink, textures } = air;
    const points = rough.map((bump, i): [number, number] => {
      const a = turn + (i / rough.length) * Math.PI * 2;
      const d = r * (1 + bump * roughness);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    });
    c.beginPath();
    points.forEach(([px, py], i) => {
      const [nx, ny] = points[(i + 1) % points.length] ?? [px, py];
      const [lx, ly] = points.at(i - 1) ?? [px, py];
      if (i === 0) c.moveTo((lx + px) / 2, (ly + py) / 2);
      c.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    });
    c.closePath();
    const fill = c.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.15, x, y, r * 1.15);
    fill.addColorStop(0, ink.light);
    fill.addColorStop(0.5, ink.body);
    fill.addColorStop(1, ink.shade);
    c.fillStyle = fill;
    c.fill();
    if (r < 3) return;
    c.save();
    c.clip();
    c.translate(x, y);
    c.rotate(turn);
    c.globalAlpha *= 0.75;
    const half = GRAIN_SIZE / air.dpr / 2;
    c.drawImage(textures.grain, -half, -half, half * 2, half * 2);
    c.restore();
  }

  function drawBall(c: CanvasRenderingContext2D, b: Ball): void {
    c.globalAlpha = 1;
    drawLump(c, b, b.r, 0.04 + 0.2 * (1 - b.round));
  }

  function fall(b: Ball, dt: number, scrolled: number): void {
    b.y -= scrolled;
    b.vy += GRAVITY * dt;
    const foot = b.y + b.r;
    b.y += b.vy * dt;
    const on = ledges.visible().find((ledge) => {
      const top = snowTop(ledge, b.x);
      return over(ledge, b.x) && foot <= top + 8 && b.y + b.r >= top;
    });
    if (on && b.vy < SOFT_LANDING) settle(b, on);
    else if (on || b.y + b.r > air.height) {
      b.y = (on ? snowTop(on, b.x) : air.height) - b.r;
      crumble(b, on);
    } else drawBall(air.ctx, b);
  }

  /** 弾んで止まり、雪になじむように縮んで消える */
  function stepCrumb(p: Crumb, dt: number, scrolled: number): boolean {
    p.y -= scrolled;
    if (p.rest > 0) p.rest += dt;
    else {
      const from = p.y + p.r;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += (p.vx * dt) / 8;
      let floor = air.height;
      for (const ledge of ledges.visible()) {
        const top = snowTop(ledge, p.x);
        if (over(ledge, p.x) && from <= top + 10) floor = Math.min(floor, top);
      }
      if (p.vy > 0 && p.y + p.r > floor) {
        p.y = floor - p.r + 1;
        p.vy *= -0.18;
        p.vx *= 0.55;
        if (p.vy > -26) p.rest = 0.001;
      }
    }
    if (p.rest > CRUMB_LIFE || p.y > air.height + 40) return false;
    const left = 1 - Math.max(0, (p.rest - 0.5) / (CRUMB_LIFE - 0.5));
    air.ctx.globalAlpha = Math.min(1, left * 1.6);
    drawLump(air.ctx, { ...p, y: p.y + p.r * (1 - left) }, p.r * left + 0.01, 1);
    return true;
  }

  const rider: Rider = {
    on: (ledge) => balls.some((b) => b.ledge === ledge),
    drawOn(ledge, c) {
      for (const b of balls) {
        if (b.ledge !== ledge) continue;
        seat(b);
        // 雪の面に落ちる、玉の影。形は画面の外に描き、ぼけた影だけを足もとに落とす
        c.save();
        c.shadowColor = air.ink.shadow;
        c.shadowBlur = b.r * 0.3 * air.dpr;
        c.shadowOffsetX = AWAY * air.dpr;
        c.fillStyle = air.ink.shade;
        c.beginPath();
        c.ellipse(
          b.x + b.r * 0.12 - AWAY,
          b.y + b.r * 0.9,
          b.r * 0.7,
          b.r * 0.16,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
        c.restore();
        drawBall(c, b);
      }
    },
  };

  return {
    rider,
    any: (): boolean => balls.length > 0,
    /** 台を離れて、手に持っているか、落ちているか、崩れている */
    loose: (): boolean => crumbs.length > 0 || balls.some((b) => !b.ledge),
    /** 転がしているか、持ち上げている */
    busy: (): boolean => held !== null || rolling !== null,
    near: (x: number, y: number, touch: boolean): boolean => bandAt(x, y, touch) !== undefined,
    hit: (x: number, y: number): boolean => ballAt(x, y, 16) !== undefined,

    /** その場所に載っている雪玉の上の面。なければ Infinity */
    topAt(ledge: Ledge, x: number): number {
      const tops = balls
        .filter((b) => b.ledge === ledge && Math.abs(x - b.x) < b.r)
        .map((b) => b.y - Math.sqrt(b.r * b.r - (x - b.x) ** 2));
      return Math.min(Number.POSITIVE_INFINITY, ...tops);
    },

    /** 押しているところの雪で玉を作り始める。雪の上でなければ false */
    form(x: number, y: number, touch: boolean): boolean {
      const ledge = bandAt(x, y, touch);
      if (!ledge || x < ledge.rect.left + 6 || x > ledge.rect.right - 6) return false;
      // 置いてある玉のそばなら、その続きを育てる
      const next = balls.find((b) => b.ledge === ledge && Math.abs(b.x - x) < b.r + 8);
      rolling = next ?? begin(ledge, x);
      offset = x - rolling.x;
      return true;
    },

    /** 玉をつかんだら true。台の上の玉は転がり、落ちている玉は手に収まる */
    grab(x: number, y: number, touch: boolean): boolean {
      const b = ballAt(x, y, touch ? 16 : 5);
      if (!b) return false;
      if (b.ledge) {
        rolling = b;
        offset = x - b.x;
      } else {
        held = b;
        b.vy = 0;
        Object.assign(grip, { x, y });
      }
      return true;
    },

    /** つかんでいる玉を動かす。つかんでいなければ false */
    move(x: number, y: number, touch: boolean): boolean {
      if (rolling?.ledge && bandAt(x, y, touch) === rolling.ledge) {
        roll(rolling, rolling.ledge, x - offset);
        return true;
      }
      if (rolling) {
        // 押したまま雪から離したら、そのまま持ち上がる
        held = rolling;
        lift(held);
      }
      if (!held) return false;
      Object.assign(grip, { x, y });
      return true;
    },

    release(): void {
      held = null;
      rolling = null;
    },

    step(dt: number, scrolled: number): void {
      air.reset();
      if (rolling?.ledge) gather(rolling, rolling.ledge, dt);
      for (const b of [...balls]) {
        if (b === held) {
          const dx = (grip.x - b.x) * (1 - Math.exp(-dt * 22));
          b.x += dx;
          b.y += (grip.y - b.y) * (1 - Math.exp(-dt * 22));
          b.turn += dx * 0.01;
          drawBall(air.ctx, b);
        } else if (b.ledge) {
          b.at = Math.min(b.at, b.ledge.rect.width);
          seat(b);
        } else fall(b, dt, scrolled);
      }
      crumbs = crumbs.filter((p) => stepCrumb(p, dt, scrolled));
      air.ctx.globalAlpha = 1;
    },
  };
}
