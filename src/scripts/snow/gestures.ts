/**
 * 指とポインタの動きを、雪への働きかけに読み替える。
 * - 触れて動かす: 雪をはじく  - 押す: 払い落とす  - 押し続ける: 雪玉を作る
 * 応えるのは、そこにある雪だけ。雪のないところを押しても、雪は生まれない（ADR 0011）。
 * リンクはふつうに押せることを優先し、行の面では横に引いたときだけ雪玉にする。
 * スマホの縦の送りと拡大はページに渡す（Snow.astro の touch-action）。
 */
import { abs, clamp, exp, hypot, max, min } from '../../lib/math';
import { type Bed, type Beds, rectOf, take } from './beds';
import type { Puffs } from './dust';
import type { Stirrer, Surface } from './flakes';
import { rand } from './random';
import type { Snowballs } from './snowballs';

interface Point {
  x: number;
  y: number;
}

interface Press extends Point {
  at: number;
  touch: boolean;
  link: boolean;
  ledge: Bed;
  /** 動かさずに離したら、雪を払い落とすか */
  tap: boolean;
}

const HOLD_MS = 180; // これより長く押したら、雪玉を作り始める
const SWIPE_MS = 320; // 指でなぞるときは、これより短ければ雪をはじくだけ
const HOLD_LINK_MS = 400; // リンクの上の雪では、ゆっくりしたクリックと間違えないように長く待つ
const STIR_AFTER = 16; // 指がこれだけ動くまでは降る雪をかき回さない（px）。縦の送りはその前にページへ渡る
const SHAKE_REACH = 120; // 押したところから、雪が払い落ちる範囲（px）
const MAX_SPEED = 1350;

const clampSpeed = (v: number) => clamp(v, -MAX_SPEED, MAX_SPEED);
const byFinger = (e: PointerEvent) => e.pointerType !== 'mouse';
const distance = (a: Point, b: Point) => hypot(a.x - b.x, a.y - b.y);

export function createGestures(
  beds: Beds,
  puffs: Puffs,
  snowballs: Snowballs,
  surface: Surface,
  signal: AbortSignal,
) {
  const pointer: Stirrer = { x: 0, y: 0, vx: 0, vy: 0, active: false };
  let start: Point = pointer;
  let tracking = false; // 前の位置を覚えていて、動いた速さを求められるか
  let movedAt = 0;
  let press: Press | null = null; // 積もった雪を押している間の記録。雪玉をつかんだときは null
  let loose = 0; // はじいた雪のうち、まだ粒にしていない量（px²）
  let grabbed = false; // 直前の押下で雪玉を扱ったか

  /**
   * 指の下の雪を取り、粒にして飛ばす。reach は左右に届く幅、amount は列ごとに取る厚み。
   * only で、相手にする台を選ぶ
   */
  function strike(
    { x, y, vx, vy }: Pick<Stirrer, 'x' | 'y' | 'vx' | 'vy'>,
    reach: number,
    amount: (near: number, depth: number) => number,
    only: (bed: Bed) => boolean = () => true,
  ): void {
    beds.each((bed, i, at, top) => {
      const near = 1 - ((at - x) / reach) ** 2;
      if (near <= 0 || y < top - 20 || y > top + (bed.host.flat ? 28 : bed.size)) return;
      if (!only(bed)) return;
      loose += take(bed, i, amount(near, bed.depth[i] ?? 0));
      if (loose < bed.step * rand(0.4, 2.4)) return;
      const up = min(0, vy * 0.17) - 10;
      puffs.add(at, top, vx * 0.35, up, loose, 0.4 + bed.size / 80, bed);
      loose = 0;
    });
  }

  /** 触れた雪をはじく。速く通るほど多く飛び、ゆっくり近づくだけなら雪が残る */
  function brush(): void {
    const speed = hypot(pointer.vx, pointer.vy);
    if (speed < 25) return;
    const strength = min(1, speed / 420) * 1.8;
    strike(pointer, 22, (near) => near * strength);
  }

  /** 押したところのまわりの雪を払い落とす */
  function shake(x: number, y: number, reach: number, only: (bed: Bed) => boolean): void {
    strike({ x, y, vx: 0, vy: 0 }, reach, (near, depth) => near * depth * 0.6, only);
  }

  function onSnow(x: number, y: number): boolean {
    return beds.flats().some((ledge) => {
      const { top, left, right } = rectOf(ledge);
      return y < top && y > surface(ledge, x) - 8 && x > left && x < right;
    });
  }

  /** 雪玉を作り始めてよいほど、押し続けたか */
  function heldEnough(on: Press, now: number): boolean {
    const { x, at, touch, link } = on;
    const held = now - at;
    const moved = distance(pointer, on);
    if (link) {
      const pulled = abs(pointer.x - x) > 12 && held > HOLD_MS;
      return pulled || (held > HOLD_LINK_MS && onSnow(pointer.x, pointer.y));
    }
    if (touch) return held > (moved < 10 ? HOLD_MS : SWIPE_MS);
    return held > HOLD_MS || moved >= 6;
  }

  function tryForm(now: number): void {
    if (!press || snowballs.busy() || !heldEnough(press, now)) return;
    if (!snowballs.form(pointer.x, pointer.y, press.touch)) return;
    grabbed = true;
    press.tap = false;
  }

  function letGo(): void {
    press = null;
    snowballs.release();
  }

  function onMove(e: PointerEvent): void {
    if (!e.isPrimary) return;
    // 画面の外で放したときは pointerup が来ないことがある
    if (e.buttons === 0) letGo();
    const now = performance.now();
    const dt = max(8, now - movedAt) / 1000;
    const dx = tracking ? e.clientX - pointer.x : 0;
    const dy = tracking ? e.clientY - pointer.y : 0;
    pointer.vx = (pointer.vx + clampSpeed(dx / dt)) / 2;
    pointer.vy = (pointer.vy + clampSpeed(dy / dt)) / 2;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    tracking = true;
    pointer.active ||= !byFinger(e) || distance(pointer, start) > STIR_AFTER;
    movedAt = now;
    if (press && distance(pointer, press) > 8) press.tap = false;
    tryForm(now);
    if (snowballs.move(pointer.x, pointer.y, byFinger(e))) return;
    brush();
  }

  function onDown(e: PointerEvent): void {
    if (e.button !== 0 || !e.isPrimary) return;
    const { clientX: x, clientY: y } = e;
    const touch = byFinger(e);
    start = { x, y };
    Object.assign(pointer, { x, y, active: !touch });
    tracking = true;
    press = null;
    grabbed = snowballs.grab(x, y, touch);
    if (grabbed) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!touch) shake(x, y, 60, (bed) => !bed.host.flat);
    const ledge = snowballs.bandAt(x, y, touch);
    if (!ledge) return;
    press = {
      x,
      y,
      at: performance.now(),
      touch,
      link: target?.closest('a, button, summary') != null,
      ledge,
      // ページの送り・雪玉・ただ押しただけを見分けられるまで、離すのを待つ
      tap: true,
    };
  }

  function onUp(e: PointerEvent): void {
    if (!e.isPrimary) return;
    if (press?.tap) {
      const { x, ledge } = press;
      shake(x, rectOf(ledge).top, SHAKE_REACH, (bed) => bed === ledge);
    }
    if (byFinger(e)) leave();
    letGo();
  }

  function leave(): void {
    pointer.active = false;
    tracking = false;
  }

  function onCancel(): void {
    leave();
    letGo();
  }

  // 雪玉の下にあるリンクを、放したときに押してしまわない
  function onClick(e: MouseEvent): void {
    if (!grabbed || e.detail === 0) return; // detail 0 はキーボードで押したとき
    grabbed = false;
    e.preventDefault();
    e.stopPropagation();
  }

  // 雪を押している間に、文字の選択・リンクのドラッグ・長押しのメニューを始めない
  function onHoldDefault(e: Event): void {
    if (snowballs.busy() || (e.type !== 'contextmenu' && press)) e.preventDefault();
  }

  function onTouchStart(e: TouchEvent): void {
    const touch = e.changedTouches[0];
    if (touch && e.cancelable && snowballs.hit(touch.clientX, touch.clientY)) e.preventDefault();
  }

  const handlers = {
    pointermove: onMove,
    pointerdown: onDown,
    pointerup: onUp,
    pointercancel: onCancel,
    selectstart: onHoldDefault,
    dragstart: onHoldDefault,
    contextmenu: onHoldDefault,
    click: onClick,
  };
  for (const [type, handle] of Object.entries(handlers)) {
    addEventListener(type, handle as EventListener, { capture: true, signal });
  }
  document.documentElement.addEventListener('pointerleave', onCancel, { signal });

  // 雪玉をつかんだ指でページを送らない。送り始めを待たせないよう、雪玉があるときだけ受け取る
  let guarding = false;
  function guardTouch(): void {
    if (snowballs.any() === guarding) return;
    guarding = !guarding;
    if (guarding) addEventListener('touchstart', onTouchStart, { passive: false, signal });
    else removeEventListener('touchstart', onTouchStart);
  }

  return {
    pointer,

    step(dt: number, now: number): void {
      tryForm(now);
      guardTouch();
      pointer.vx *= exp(-dt * 4.6);
      pointer.vy *= exp(-dt * 4.6);
    },
  };
}
