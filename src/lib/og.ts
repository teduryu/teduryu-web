import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { loadDefaultJapaneseParser } from 'budoux';
import satori from 'satori';
import { PALETTE } from '../config/palette';
import { SITE } from '../config/site';

export interface OgOptions {
  title: string;
  section?: string;
  subtitle?: string;
}

const parser = loadDefaultJapaneseParser();
const FONTS_DIR = path.join(process.cwd(), 'src/assets/fonts');

let cachedFonts:
  | Array<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }>
  | undefined;

function loadFonts() {
  if (cachedFonts) return cachedFonts;
  const regular = fs.readFileSync(path.join(FONTS_DIR, 'BIZUDPGothic-Regular.ttf'));
  const bold = fs.readFileSync(path.join(FONTS_DIR, 'BIZUDPGothic-Bold.ttf'));
  cachedFonts = [
    { name: 'BIZ UDPGothic', data: regular, weight: 400, style: 'normal' },
    { name: 'BIZ UDPGothic', data: bold, weight: 700, style: 'normal' },
  ];
  return cachedFonts;
}

export function segmentJapanese(text: string): string[] {
  return parser.parse(text).filter((chunk) => chunk.length > 0);
}

export async function renderOgPng({ title, section, subtitle }: OgOptions): Promise<Uint8Array> {
  const titleChunks = segmentJapanese(title);
  const host = new URL(SITE.url).host;

  const element = {
    type: 'div',
    props: {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 84px',
        backgroundColor: PALETTE.og.canvas,
        color: PALETTE.og.ink,
        fontFamily: 'BIZ UDPGothic',
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              fontSize: '24px',
              color: PALETTE.og.muted,
              letterSpacing: '0.02em',
            },
            children: section ? `${SITE.handle}  /  ${section}` : SITE.handle,
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    flexWrap: 'wrap',
                    fontSize: title.length > 28 ? '46px' : '54px',
                    fontWeight: 700,
                    lineHeight: 1.38,
                    letterSpacing: '-0.02em',
                    color: PALETTE.og.heading,
                  },
                  children: titleChunks.map((chunk) => ({
                    type: 'span',
                    props: {
                      style: { whiteSpace: 'pre' },
                      children: chunk,
                    },
                  })),
                },
              },
              ...(subtitle
                ? [
                    {
                      type: 'div',
                      props: {
                        style: {
                          display: 'flex',
                          fontSize: '24px',
                          lineHeight: 1.6,
                          color: PALETTE.og.secondary,
                        },
                        children: subtitle,
                      },
                    },
                  ]
                : []),
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '28px',
              borderTop: `1px solid ${PALETTE.og.rule}`,
              fontSize: '21px',
              color: PALETTE.og.muted,
            },
            children: [
              {
                type: 'span',
                props: {
                  style: { color: PALETTE.og.heading, fontWeight: 700 },
                  children: SITE.handle,
                },
              },
              {
                type: 'span',
                props: {
                  children: host,
                },
              },
            ],
          },
        },
      ],
    },
  };

  // biome-ignore lint/suspicious/noExplicitAny: Satori accepts plain React-like VDOM objects
  const svg = await satori(element as any, {
    width: 1200,
    height: 630,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return resvg.render().asPng();
}
