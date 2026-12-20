/**
 * 日本語の文節で折り返すための道具（BudouX）。ビルド時だけ動き、ブラウザに JS は送らない。
 * OG 画像のタイトルと、ページの見出し・一覧のタイトル（.phrase と <wbr>）で使う。
 */

import { loadDefaultJapaneseParser } from 'budoux';
import { element, type HastNode, isElement, text, visitNodes } from './hast';

const parser = loadDefaultJapaneseParser();

/** 文節ごとに区切る。つなげると元の文字列に戻る。 */
export function segmentJapanese(value: string): string[] {
  return parser.parse(value).filter((chunk) => chunk.length > 0);
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * 文節の切れ目に <wbr> を入れた HTML を返す。`.phrase` を付けた要素に set:html で入れる。
 * 文字はエスケープするので、タイトルに < や & があってもタグにはならない。
 */
export function phraseHtml(value: string): string {
  return segmentJapanese(value).map(escapeHtml).join('<wbr>');
}

const PHRASE_HEADINGS = new Set(['h2', 'h3']);

function splitTextNodes(nodes: HastNode[]): HastNode[] {
  return nodes.flatMap((node) => {
    if (node.type === 'text' && typeof node.value === 'string') {
      const chunks = segmentJapanese(node.value);
      return chunks.flatMap((chunk, index) =>
        index === 0 ? [text(chunk)] : [element('wbr', {}, []), text(chunk)],
      );
    }
    if (node.children) node.children = splitTextNodes(node.children);
    return [node];
  });
}

/** 本文の見出し（h2・h3）を文節で折り返す rehype プラグイン。 */
export function rehypePhraseHeadings() {
  return (tree: HastNode) => {
    visitNodes(tree, (node) => {
      if (!isElement(node) || !PHRASE_HEADINGS.has(node.tagName ?? '')) return;
      const className = node.properties?.className;
      const classes = Array.isArray(className) ? className.map(String) : [];
      node.properties = { ...node.properties, className: [...classes, 'phrase'] };
      node.children = splitTextNodes(node.children ?? []);
    });
  };
}
