import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori, { type SatoriOptions } from 'satori';
import { PALETTE } from '../config/palette';
import { SITE } from '../config/site';
import { segmentText } from './phrase';

/** OG 画像（Satori + Resvg + BudouX）。ビルド時だけ動く（ページ側は prerender = true）。 */

export interface OgOptions {
  title: string;
  section?: string;
  subtitle?: string;
}

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** これより長いタイトルは文字を一段小さくする（日本語は 28 文字、英字のみは 42 文字）。 */
const LONG_TITLE_LENGTH_JA = 28;
const LONG_TITLE_LENGTH_EN = 42;
const HAS_JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
const FONT_FAMILY = 'BIZ UDPGothic';
const FONTS_DIR = path.join(process.cwd(), 'src/assets/fonts');

type Style = Record<string, string | number>;

/** Satori が受け取る React 風の要素。React は使わないので、最小限の形を自前で持つ。 */
interface OgElement {
  type: string;
  props: { style?: Style; children?: OgChild | OgChild[] };
}
type OgChild = OgElement | string;

function h(type: string, style: Style, children?: OgChild | OgChild[]): OgElement {
  return { type, props: children === undefined ? { style } : { style, children } };
}

let cachedFonts: SatoriOptions['fonts'] | undefined;

function loadFonts(): SatoriOptions['fonts'] {
  cachedFonts ??= [
    { weight: 400, file: 'BIZUDPGothic-Regular.ttf' },
    { weight: 700, file: 'BIZUDPGothic-Bold.ttf' },
  ].map(({ weight, file }) => ({
    name: FONT_FAMILY,
    data: fs.readFileSync(path.join(FONTS_DIR, file)),
    weight: weight as 400 | 700,
    style: 'normal' as const,
  }));
  return cachedFonts;
}

export { segmentJapanese } from './phrase';

/** 上の行：`teduryu  /  Writing` */
function kicker(section: string | undefined): OgElement {
  return h(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      fontSize: '24px',
      color: PALETTE.og.muted,
      letterSpacing: '0.02em',
    },
    section ? `${SITE.handle}  /  ${section}` : SITE.handle,
  );
}

/** タイトルと副題は日本語なら BudouX の文節ごと、英語なら単語ごとに区切って折り返す。 */
function titleBlock(title: string, subtitle: string | undefined): OgElement {
  const longLimit = HAS_JAPANESE.test(title) ? LONG_TITLE_LENGTH_JA : LONG_TITLE_LENGTH_EN;
  const heading = h(
    'div',
    {
      display: 'flex',
      flexWrap: 'wrap',
      fontSize: title.length > longLimit ? '46px' : '54px',
      fontWeight: 700,
      lineHeight: 1.38,
      letterSpacing: '-0.02em',
      color: PALETTE.og.heading,
    },
    segmentText(title).map((chunk) => h('span', { whiteSpace: 'pre' }, chunk)),
  );
  const children = subtitle
    ? [
        heading,
        h(
          'div',
          {
            display: 'flex',
            flexWrap: 'wrap',
            fontSize: '24px',
            lineHeight: 1.6,
            color: PALETTE.og.secondary,
          },
          segmentText(subtitle).map((chunk) => h('span', { whiteSpace: 'pre' }, chunk)),
        ),
      ]
    : [heading];
  return h('div', { display: 'flex', flexDirection: 'column', gap: '24px' }, children);
}

/** 下の行：左にサイト名、右にホスト名。上に罫線。 */
function footer(): OgElement {
  return h(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: '28px',
      borderTop: `1px solid ${PALETTE.og.rule}`,
      fontSize: '21px',
      color: PALETTE.og.muted,
    },
    [
      h('span', { color: PALETTE.og.heading, fontWeight: 700 }, SITE.handle),
      { type: 'span', props: { children: new URL(SITE.url).host } },
    ],
  );
}

export function buildOgElement({ title, section, subtitle }: OgOptions): OgElement {
  return h(
    'div',
    {
      width: `${OG_WIDTH}px`,
      height: `${OG_HEIGHT}px`,
      // 余白を 1200×630 の内側に取る。外側に足されると、タイトルが右へ、下段が下へはみ出して切れる。
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '72px 84px',
      backgroundColor: PALETTE.og.canvas,
      color: PALETTE.og.ink,
      fontFamily: FONT_FAMILY,
    },
    [kicker(section), titleBlock(title, subtitle), footer()],
  );
}

/** 描いた画像（RGBA の画素つき）。テストで余白や下段の有無を確かめるのにも使う。 */
export async function renderOgImage(options: OgOptions) {
  const svg = await satori(buildOgElement(options), {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: loadFonts(),
  });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render();
}

export async function renderOgPng(options: OgOptions): Promise<Uint8Array> {
  return (await renderOgImage(options)).asPng();
}

/** OG 画像ルートの応答。 */
export async function ogPngResponse(options: OgOptions): Promise<Response> {
  const png = await renderOgPng(options);
  return new Response(Buffer.from(png), { headers: { 'Content-Type': 'image/png' } });
}
