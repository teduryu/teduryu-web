/**
 * 指とポインタの動きを、雪への働きかけに読み替える。
 * - 触れて動かす: 雪をはじく  - 押し続ける: 雪玉を作る（雪のないところでは、粉が舞い落ちる）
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
  near: boolean; // 積もった雪のそば
  link: boolean;
  ledge: Ledge | undefined;
  /** 動かさずに離したら、雪を払って粉を散らすか */
  tap: boolean;
}

interface Scene {
  /** 読むページでは、文字を選ぶ動きのじゃまをしないよう、積もった雪のそばでだけ応える */
  reading: boolean;
  ledges: Ledges;
  caps: Caps;
  puffs: Puffs;
  snowballs: Snowballs;
  scatter(x: number, y: number): void;
  surface(ledge: Ledge, x: number): number;
}

const HOLD_MS = 180; // これより長く押したら、雪玉を作り始める
const SWIPE_MS = 320; // 指でなぞるときは、これより短ければ雪をはじくだけ
const HOLD_LINK_MS = 400; // リンクの上の雪では、ゆっくりしたクリックと間違えないように長く待つ
const TAP_MS = 400;
const STIR_AFTER = 16; // 指がこれだけ動くまでは降る雪をかき回さない（px）。縦の送りはその前にページへ渡る
const MAX_SPEED = 1350;

const clampSpeed = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));

export function createGestures(scene: Scene, signal: AbortSignal) {
  const { ledges, caps, puffs, snowballs } = scene;
  const pointer: Stirrer = { x: 0, y: 0, vx: 0, vy: 0, active: false };
  const start = { x: 0, y: 0 };
  let tracking = false; // 前の位置を覚えていて、動いた速さを求められるか
  let movedAt = 0;
  let press: Press | null = null; // 押している間の記録。雪玉をつかんだときは null
  let grabbed = false; // 直前の押下で雪玉を扱ったか
  let summoned = 0;

  /** 文字の上の雪をはじく。reach は左右に届く幅、strength は 1px ごとに取り去る厚み */
  function brushText(
    x: number,
    y: number,
    vx: number,
    vy: number,
    reach: number,
    strength: number,
  ): void {
    caps.comb((at, top, size) => {
      const near = 1 - ((at - x) / reach) ** 2;
      if (near <= 0 || y < top - 14 || y > top + size) return 0;
      if (Math.random() < near * strength * 1.6) {
        const settles = Math.random() < 0.2;
        puffs.add(at, top, vx * 0.45, Math.min(0, vy * 0.2) - 20, settles, 0.4 + size / 60);
      }
      return near * strength;
    }, true);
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
      if (removed <= 0.4) continue;
      const count = Math.min(10, Math.max(2, Math.floor(removed / 1.1)));
      for (let i = 0; i < count; i += 1) {
        const from = top - rand(2, Math.min(14, removed + 4));
        // 全部が積もり直すと、はじくほど雪が増えてしまう
        const settles = Math.random() < 0.2;
        puffs.add(x + rand(-16, 16), from, vx * 0.28, Math.min(0, vy * 0.14), settles);
      }
    }
  }

  /** 台に積もった雪を、押したところを中心に払い落とす */
  function shake(ledge: Ledge, x: number): void {
    ledge.drift.forEach((depth, i) => {
      if (depth < 0.8) return;
      const at = startOf(ledge) + i * STEP;
      const drop = depth * Math.max(0.22, 1 - Math.abs(at - x) / 160) * 0.62;
      ledge.drift[i] = depthOf(ledge.drift, i) - drop;
      if (drop > 0.7 && Math.random() < 0.58) {
        puffs.add(at, ledge.rect.top - depth * 0.6, rand(-52, 52), rand(-35, 5));
      }
    });
    wake(ledge, true);
  }

  function poke({ x, y, ledge }: Press): void {
    if (ledge?.visible) shake(ledge, x);
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2 + rand(-0.25, 0.25);
      const speed = rand(38, 125);
      puffs.add(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed * 0.7 - 20);
    }
    scene.scatter(x, y);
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
    if (!press.near && getSelection()?.type === 'Range') return; // 文字を選んでいる途中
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
    const near = snowballs.near(x, y, touch);
    if (!touch) brushText(x, y, 0, 0, 60, 0.4);
    if (scene.reading && !near) return;
    press = {
      x,
      y,
      at: performance.now(),
      touch,
      near,
      link: target?.closest('a, button, summary') != null,
      ledge: ledges.all.find((ledge) => target && ledge.el.contains(target)),
      // ページの送り・雪玉・ただ押しただけを見分けられるまで、離すのを待つ
      tap: touch || near,
    };
    if (!press.tap) poke(press);
  }

  function onUp(e: PointerEvent): void {
    if (!e.isPrimary) return;
    if (press?.tap && (press.near || performance.now() - press.at < TAP_MS)) poke(press);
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
    if (snowballs.busy() || (e.type !== 'contextmenu' && press?.near)) e.preventDefault();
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
      // 雪のないところで押し続けると、その上から粉が舞い落ちて、下の行に積もる
      const calling = press && !press.near && !snowballs.busy() && now - press.at > HOLD_MS;
      summoned = calling ? summoned + dt * 36 : 0;
      for (; summoned >= 1; summoned -= 1) {
        const x = pointer.x + rand(-28, 28);
        puffs.add(x, pointer.y - rand(6, 26), rand(-22, 22), rand(18, 45));
      }
    },
  };
}
