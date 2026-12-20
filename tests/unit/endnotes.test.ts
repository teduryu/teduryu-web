import { describe, expect, it } from 'vitest';
import { collectEndnotes, rehypeEndnotes } from '../../src/lib/endnotes';

type HastNode = Parameters<typeof collectEndnotes>[0];

function footnote(id: string, body: string, label?: string): HastNode {
  const attributes = [{ type: 'mdxJsxAttribute', name: 'id', value: id }];
  if (label) attributes.push({ type: 'mdxJsxAttribute', name: 'label', value: label });
  return {
    type: 'mdxJsxTextElement',
    name: 'Footnote',
    attributes,
    children: [{ type: 'text', value: body }],
  };
}

function paragraph(...children: HastNode[]): HastNode {
  return { type: 'element', tagName: 'p', properties: {}, children };
}

function root(...children: HastNode[]): HastNode {
  return { type: 'root', children };
}

describe('rehypeEndnotes', () => {
  it('本文の <Footnote> を出てきた順に集める', () => {
    const tree = root(
      paragraph({ type: 'text', value: 'a' }, footnote('1', '一つ目')),
      paragraph(footnote('2', '二つ目', 'b')),
    );
    const notes = collectEndnotes(tree);
    expect(notes.map((note) => [note.id, note.label])).toEqual([
      ['1', '1'],
      ['2', 'b'],
    ]);
  });

  it('記事末尾に、本文へ戻るリンク付きの脚注一覧を足す', () => {
    const tree = root(paragraph(footnote('1', '補足')));
    rehypeEndnotes()(tree);
    const section = tree.children?.at(-1);
    expect(section?.tagName).toBe('section');
    const list = section?.children?.[1];
    expect(list?.tagName).toBe('ol');
    expect(list?.children?.[0]?.properties).toMatchObject({ id: 'fn-note-1' });
    expect(JSON.stringify(list)).toContain('#fnref-1');
    expect(JSON.stringify(list)).toContain('補足');
  });

  it('脚注のない記事には何も足さない', () => {
    const tree = root(paragraph({ type: 'text', value: '本文' }));
    rehypeEndnotes()(tree);
    expect(tree.children).toHaveLength(1);
  });
});
