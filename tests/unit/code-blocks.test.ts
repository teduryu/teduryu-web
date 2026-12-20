import { describe, expect, it } from 'vitest';
import { focusablePreElements } from '../../src/lib/code-blocks';
import type { HastNode } from '../../src/lib/hast';

describe('focusablePreElements', () => {
  it('入れ子のどこにある <pre> にも tabindex=0 を付け、ほかの属性は残す', () => {
    const pre: HastNode = { type: 'element', tagName: 'pre', properties: { dataLanguage: 'ts' } };
    const tree: HastNode = {
      type: 'element',
      tagName: 'figure',
      properties: {},
      children: [{ type: 'element', tagName: 'div', properties: {}, children: [pre] }],
    };
    focusablePreElements(tree);
    expect(pre.properties).toEqual({ dataLanguage: 'ts', tabIndex: 0 });
    expect(tree.properties).toEqual({});
  });
});
