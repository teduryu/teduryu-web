/**
 * 日本語の文節で折り返すための道具（BudouX）。ビルド時だけ動き、ブラウザに JS は送らない。
 * OG 画像のタイトルと、ページの見出し・一覧のタイトル（.phrase と <wbr>）で使う。
 */

import { loadDefaultJapaneseParser } from 'budoux';
import { element, type HastNode, isElement, text, visitNodes } from './hast';
import { type Locale, localeFromFilePath } from './i18n';

const parser = loadDefaultJapaneseParser();
const HAS_JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;

/** 文節ごとに区切る。つなげると元の文字列に戻る。 */
export function segmentJapanese(value: string): string[] {
  return parser.parse(value).filter((chunk) => chunk.length > 0);
}

/** 日本語を含む文字列だけ BudouX で区切り、英語などは単語単位で区切る（OG 画像向け）。 */
export function segmentText(value: string): string[] {
  if (HAS_JAPANESE.test(value)) return segmentJapanese(value);
  const words = value.match(/\S+\s*/g);
  return words && words.length > 0 ? words : [value];
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * 文節の切れ目に <wbr> を入れた HTML を返す。`.phrase` を付けた要素に set:html で入れる。
 * 英語（日本語を含まない文字列）はスペースで自然に折り返すため <wbr> を入れない。
 * 文字はエスケープするので、タイトルに < や & があってもタグにはならない。
 */
export function phraseHtml(value: string, locale: Locale = 'ja'): string {
  if (locale === 'en' || !HAS_JAPANESE.test(value)) return escapeHtml(value);
  return segmentJapanese(value).map(escapeHtml).join('<wbr>');
}

const PHRASE_HEADINGS = new Set(['h2', 'h3']);

function splitTextNodes(nodes: HastNode[]): HastNode[] {
  return nodes.flatMap((node) => {
    if (node.type === 'text' && typeof node.value === 'string') {
      if (!HAS_JAPANESE.test(node.value)) return [node];
      const chunks = segmentJapanese(node.value);
      return chunks.flatMap((chunk, index) =>
        index === 0 ? [text(chunk)] : [element('wbr', {}, []), text(chunk)],
      );
    }
    if (node.children) node.children = splitTextNodes(node.children);
    return [node];
  });
}

interface VFileLike {
  path?: string;
  history?: string[];
}

/** 本文の見出し（h2・h3）を文節で折り返す rehype プラグイン（英語記事はそのまま）。 */
export function rehypePhraseHeadings() {
  return (tree: HastNode, file?: VFileLike) => {
    if (localeFromFilePath(file?.path ?? file?.history?.[0]) === 'en') return;
    visitNodes(tree, (node) => {
      if (!isElement(node) || !PHRASE_HEADINGS.has(node.tagName ?? '')) return;
      const className = node.properties?.className;
      const classes = Array.isArray(className) ? className.map(String) : [];
      node.properties = { ...node.properties, className: [...classes, 'phrase'] };
      node.children = splitTextNodes(node.children ?? []);
    });
  };
}
