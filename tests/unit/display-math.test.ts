import { describe, expect, it } from 'vitest';
import { DISPLAY_MATH_CLASS, rehypeScrollableDisplayMath } from '../../src/lib/display-math';
import type { HastNode } from '../../src/lib/endnotes';

function el(tagName: string, properties: Record<string, unknown>, ...children: HastNode[]) {
  return { type: 'element', tagName, properties, children } as HastNode;
}

const blockMath = () =>
  el('math', { display: 'block' }, el('mi', {}, { type: 'text', value: 'x' }));
const inlineMath = () => el('math', {}, el('mi', {}, { type: 'text', value: 'y' }));

describe('rehypeScrollableDisplayMath', () => {
  it('ブロック数式の span.katex を、フォーカスできる横スクロール枠で包む', () => {
    const katex = el('span', { className: ['katex'] }, blockMath());
    const tree: HastNode = { type: 'root', children: [katex] };
    rehypeScrollableDisplayMath()(tree);
    const frame = tree.children?.[0];
    expect(frame?.tagName).toBe('div');
    expect(frame?.properties).toEqual({ className: [DISPLAY_MATH_CLASS], tabIndex: 0 });
    expect(frame?.children?.[0]).toBe(katex);
  });

  it('span.katex-display があれば、その外側を包む', () => {
    const outer = el(
      'span',
      { className: ['katex-display'] },
      el('span', { className: ['katex'] }, blockMath()),
    );
    const tree: HastNode = { type: 'root', children: [outer] };
    rehypeScrollableDisplayMath()(tree);
    expect(tree.children?.[0]?.children?.[0]).toBe(outer);
    expect(outer.children?.[0]?.tagName).toBe('span');
  });

  it('インライン数式は包まない', () => {
    const katex = el('span', { className: ['katex'] }, inlineMath());
    const paragraph = el('p', {}, { type: 'text', value: '式 ' }, katex);
    const tree: HastNode = { type: 'root', children: [paragraph] };
    rehypeScrollableDisplayMath()(tree);
    expect(paragraph.children?.[1]).toBe(katex);
  });

  it('二度かけても枠を重ねない', () => {
    const tree: HastNode = {
      type: 'root',
      children: [el('span', { className: ['katex'] }, blockMath())],
    };
    const plugin = rehypeScrollableDisplayMath();
    plugin(tree);
    plugin(tree);
    expect(tree.children?.[0]?.children?.[0]?.tagName).toBe('span');
  });
});
