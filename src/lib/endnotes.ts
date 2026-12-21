/**
 * 記事中の <Footnote> を、記事末尾の脚注一覧にも書き出す rehype プラグイン。
 * ボタンで開く脚注（Popover）は残したまま、印刷やリーダー表示、
 * Popover 非対応のブラウザでも脚注が読めるようにする。ビルド時だけ動き、JS は増えない。
 */

import { element, type HastNode, text, visitNodes } from './hast';
import { type Locale, localeFromFilePath, UI_TEXT } from './i18n';

export type { HastNode } from './hast';

interface Endnote {
  id: string;
  label: string;
  children: HastNode[];
}

interface VFileLike {
  path?: string;
  history?: string[];
}

const MDX_JSX_TYPES = new Set(['mdxJsxTextElement', 'mdxJsxFlowElement']);

function readStringAttribute(node: HastNode, name: string): string | undefined {
  const attribute = node.attributes?.find(
    (item) => item.type === 'mdxJsxAttribute' && item.name === name,
  );
  return typeof attribute?.value === 'string' ? attribute.value : undefined;
}

export function collectEndnotes(tree: HastNode): Endnote[] {
  const notes: Endnote[] = [];
  visitNodes(tree, (node) => {
    if (!MDX_JSX_TYPES.has(node.type) || node.name !== 'Footnote') return;
    const id = readStringAttribute(node, 'id');
    if (!id) return;
    const label = readStringAttribute(node, 'label') ?? id;
    notes.push({ id, label, children: structuredClone(node.children ?? []) });
  });
  return notes;
}

export function buildEndnotesSection(notes: Endnote[], locale: Locale = 'ja'): HastNode {
  const ui = UI_TEXT[locale];
  const items = notes.map((note) =>
    element('li', { id: `fn-note-${note.id}`, className: ['endnote'] }, [
      element('span', { className: ['endnote-label'] }, [text(`[${note.label}]`)]),
      text(' '),
      ...note.children,
      text(' '),
      element(
        'a',
        {
          href: `#fnref-${note.id}`,
          className: ['endnote-back'],
          ariaLabel: ui.endnoteBack(note.label),
        },
        [text('↩')],
      ),
    ]),
  );
  return element('section', { className: ['endnotes'], ariaLabelledBy: 'endnotes-heading' }, [
    element('h2', { id: 'endnotes-heading' }, [text(ui.endnotesHeading)]),
    element('ol', { className: ['endnotes-list'] }, items),
  ]);
}

export function rehypeEndnotes() {
  return (tree: HastNode, file?: VFileLike) => {
    const notes = collectEndnotes(tree);
    if (notes.length === 0) return;
    const locale = localeFromFilePath(file?.path ?? file?.history?.[0]);
    tree.children = [...(tree.children ?? []), buildEndnotesSection(notes, locale)];
  };
}
