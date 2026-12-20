import { Resvg } from '@resvg/resvg-js';
import { PALETTE } from '../config/palette';

/**
 * iPhone のホーム画面・共有シート用のアイコン（apple-touch-icon、180×180 の PNG）。
 * favicon.svg と同じ「T」の形を、角丸なしの正方形に描く（角は iOS が丸める）。ビルド時だけ動く。
 */
export const TOUCH_ICON_SIZE = 180;

export function touchIconSvg(): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="180" height="180">',
    `<rect width="32" height="32" fill="${PALETTE.og.heading}"/>`,
    `<path d="M10 11h12v2.6h-4.7V22h-2.6v-8.4H10V11Z" fill="${PALETTE.og.canvas}"/>`,
    '</svg>',
  ].join('');
}

export function renderTouchIconPng(): Uint8Array {
  return new Resvg(touchIconSvg(), { fitTo: { mode: 'width', value: TOUCH_ICON_SIZE } })
    .render()
    .asPng();
}
