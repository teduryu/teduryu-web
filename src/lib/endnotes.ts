/**
 * 記事中の <Footnote> を、記事末尾の脚注一覧にも書き出す rehype プラグイン。
 * ボタンで開く脚注（Popover）は残したまま、印刷やリーダー表示、
 * Popover 非対応のブラウザでも脚注が読めるようにする。ビルド時だけ動き、JS は増えない。
 */

export interface HastNode {
  type: string;
  name?: string | null;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  attributes?: { type: string; name?: string; value?: unknown }[];
  children?: HastNode[];
}

interface Endnote {
  id: string;
  label: string;
  children: HastNode[];
}

const MDX_JSX_TYPES = new Set(['mdxJsxTextElement', 'mdxJsxFlowElement']);

function readStringAttribute(node: HastNode, name: string): string | undefined {
  const attribute = node.attributes?.find(
    (item) => item.type === 'mdxJsxAttribute' && item.name === name,
  );
  return typeof attribute?.value === 'string' ? attribute.value : undefined;
}

function text(value: string): HastNode {
  return { type: 'text', value };
}

function element(tagName: string, properties: Record<string, unknown>, children: HastNode[]) {
  return { type: 'element', tagName, properties, children };
}

export function collectEndnotes(tree: HastNode): Endnote[] {
  const notes: Endnote[] = [];
  const visit = (node: HastNode) => {
    if (MDX_JSX_TYPES.has(node.type) && node.name === 'Footnote') {
      const id = readStringAttribute(node, 'id');
      if (id) {
        const label = readStringAttribute(node, 'label') ?? id;
        notes.push({ id, label, children: structuredClone(node.children ?? []) });
      }
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(tree);
  return notes;
}

export function buildEndnotesSection(notes: Endnote[]): HastNode {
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
          ariaLabel: `本文の脚注 ${note.label} に戻る`,
        },
        [text('↩')],
      ),
    ]),
  );
  return element('section', { className: ['endnotes'], ariaLabelledBy: 'endnotes-heading' }, [
    element('h2', { id: 'endnotes-heading' }, [text('脚注')]),
    element('ol', { className: ['endnotes-list'] }, items),
  ]);
}

export function rehypeEndnotes() {
  return (tree: HastNode) => {
    const notes = collectEndnotes(tree);
    if (notes.length === 0) return;
    tree.children = [...(tree.children ?? []), buildEndnotesSection(notes)];
  };
}
