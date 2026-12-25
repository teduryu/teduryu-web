/**
 * 指とポインタの動きを、雪への働きかけに読み替える。
 * - 触れて動かす: 雪をはじく  - 押す: 払い落とす  - 押し続ける: 雪玉を作る
 * 応えるのは、そこにある雪だけ。雪のないところを押しても、雪は生まれない（ADR 0011）。
 * リンクはふつうに押せることを優先し、行の面では横に引いたときだけ雪玉にする。
 * スマホの縦の送りと拡大はページに渡す（Snow.astro の touch-action）。
 */
import { depthOf, MAX_DEPTH, STEP, scrape } from '../../lib/snow-drift';
import type { Caps } from './caps';
import type { Puffs } from './dust';
import type { Stirrer } from './flakes';
import { type Ledge, type Ledges, startOf, wake } from './ledges';
import { rand } from './random';
import type { Snowballs } from './snowballs';

interface Press {
  x: number;
  y: number;
  at: number;
  touch: boolean;
  link: boolean;
  ledge: Ledge;
  /** 動かさずに離したら、雪を払い落とすか */
  tap: boolean;
}

interface Scene {
  ledges: Ledges;
  caps: Caps;
  puffs: Puffs;
  snowballs: Snowballs;
  surface(ledge: Ledge, x: number): number;
}

const HOLD_MS = 180; // これより長く押したら、雪玉を作り始める
const SWIPE_MS = 320; // 指でなぞるときは、これより短ければ雪をはじくだけ
const HOLD_LINK_MS = 400; // リンクの上の雪では、ゆっくりしたクリックと間違えないように長く待つ
const STIR_AFTER = 16; // 指がこれだけ動くまでは降る雪をかき回さない（px）。縦の送りはその前にページへ渡る
const SHAKE_REACH = 120; // 押したところから、雪が払い落ちる範囲（px）
const MAX_SPEED = 1350;

const clampSpeed = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));

export function createGestures(scene: Scene, signal: AbortSignal) {
  const { ledges, caps, puffs, snowballs } = scene;
  const pointer: Stirrer = { x: 0, y: 0, vx: 0, vy: 0, active: false };
  const start = { x: 0, y: 0 };
  let tracking = false; // 前の位置を覚えていて、動いた速さを求められるか
  let movedAt = 0;
  let press: Press | null = null; // 積もった雪を押している間の記録。雪玉をつかんだときは null
  let loose = 0; // 枠からはじいた雪のうち、まだ粒にしていない量（px²）
  let grabbed = false; // 直前の押下で雪玉を扱ったか

  /** 文字の上の雪をはじく。reach は左右に届く幅、strength は 1px ごとに取り去る厚み */
  function brushText(
    x: number,
    y: number,
    vx: number,
    vy: number,
    reach: number,
    strength: number,
  ): void {
    let flung = 0; // はじいた雪のうち、まだ粒にしていない量（px²）
    caps.comb(
      (at, top, size) => {
        const near = 1 - ((at - x) / reach) ** 2;
        return near > 0 && y >= top - 14 && y <= top + size ? near * strength : 0;
      },
      (at, top, size, taken) => {
        flung += taken;
        if (Math.random() > taken * 0.8) return;
        puffs.add(at, top, vx * 0.45, Math.min(0, vy * 0.2) - 20, flung, 0.4 + size / 60);
        flung = 0;
      },
      true,
    );
  }

  /** 触れた雪をはじく。速く通るほど多く飛び、ゆっくり近づくだけなら雪が残る */
  function brush(x: number, y: number, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    if (speed < 25) return;
    const strength = Math.min(1, speed / 420) * 1.8;
    brushText(x, y, vx, vy, 18, strength * 0.15);
    for (const ledge of ledges.visible()) {
      const { top, left, right } = ledge.rect;
      if (y < top - MAX_DEPTH - 18 || y > top + 20 || x < left - 20 || x > right + 20) continue;
      const center = Math.round((x - startOf(ledge)) / STEP);
      let removed = 0;
      for (let k = -6; k <= 6; k += 1) {
        removed += scrape(ledge.drift, center + k, strength * (1 - (k / 6) ** 2));
      }
      if (removed > 0) wake(ledge, true);
      loose += removed * STEP;
      if (loose < 2) continue;
      const count = Math.min(10, Math.max(2, Math.floor(removed / 1.1)));
      for (let i = 0; i < count; i += 1) {
        const from = top - rand(2, Math.min(14, removed + 4));
        const [px, py] = [x + rand(-16, 16), Math.min(0, vy * 0.14)];
        puffs.add(px, from, vx * 0.28, py, loose / count, 1, ledge);
      }
      loose = 0;
    }
  }

  /** 台に積もった雪を、押したところのまわりだけ払い落とす */
  function shake(ledge: Ledge, x: number): void {
    let falling = 0;
    ledge.drift.forEach((depth, i) => {
      const at = startOf(ledge) + i * STEP;
      const near = 1 - Math.abs(at - x) / SHAKE_REACH;
      if (depth < 0.8 || near <= 0) return;
      const drop = depth * near * 0.62;
      ledge.drift[i] = depthOf(ledge.drift, i) - drop;
      falling += drop * STEP;
      if (falling < 6 || Math.random() > 0.58) return;
      puffs.add(at, ledge.rect.top - depth * 0.6, rand(-52, 52), rand(-35, 5), falling, 1, ledge);
      falling = 0;
    });
    wake(ledge, true);
  }

  function onSnow(x: number, y: number): boolean {
    return ledges.visible().some((ledge) => {
      const { top, left, right } = ledge.rect;
      return y < top && y > scene.surface(ledge, x) - 8 && x > left && x < right;
    });
  }

  /** 雪玉を作り始めてよいほど、押し続けたか */
  function heldEnough({ x, y, at, touch, link }: Press, now: number): boolean {
    const held = now - at;
    const moved = Math.hypot(pointer.x - x, pointer.y - y);
    if (link) {
      const pulled = Math.abs(pointer.x - x) > 12 && held > HOLD_MS;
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
    const dt = Math.max(8, now - movedAt) / 1000;
    const dx = tracking ? e.clientX - pointer.x : 0;
    const dy = tracking ? e.clientY - pointer.y : 0;
    pointer.vx = (pointer.vx + clampSpeed(dx / dt)) / 2;
    pointer.vy = (pointer.vy + clampSpeed(dy / dt)) / 2;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    tracking = true;
    pointer.active ||=
      e.pointerType === 'mouse' ||
      Math.hypot(pointer.x - start.x, pointer.y - start.y) > STIR_AFTER;
    movedAt = now;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.tap = false;
    tryForm(now);
    if (snowballs.move(e.clientX, e.clientY, e.pointerType !== 'mouse')) return;
    brush(e.clientX, e.clientY, pointer.vx, pointer.vy);
  }

  function onDown(e: PointerEvent): void {
    if (e.button !== 0 || !e.isPrimary) return;
    const { clientX: x, clientY: y } = e;
    const touch = e.pointerType !== 'mouse';
    Object.assign(start, { x, y });
    Object.assign(pointer, { x, y, active: !touch });
    tracking = true;
    press = null;
    grabbed = snowballs.grab(x, y, touch);
    if (grabbed) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!touch) brushText(x, y, 0, 0, 60, 0.4);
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
    if (press?.tap) shake(press.ledge, press.x);
    if (e.pointerType !== 'mouse') leave();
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

  const passive = { passive: true, signal };
  addEventListener('pointermove', onMove, passive);
  addEventListener('pointerdown', onDown, passive);
  addEventListener('pointerup', onUp, passive);
  addEventListener('pointercancel', onCancel, passive);
  document.documentElement.addEventListener('pointerleave', onCancel, passive);
  for (const type of ['selectstart', 'dragstart', 'contextmenu']) {
    document.addEventListener(type, onHoldDefault, { signal });
  }
  document.addEventListener('click', onClick, { capture: true, signal });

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
      pointer.vx *= Math.exp(-dt * 4.6);
      pointer.vy *= Math.exp(-dt * 4.6);
    },
  };
}
