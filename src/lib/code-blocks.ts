import { type HastNode, isElement, visitNodes } from './hast';

/**
 * Expressive Code のプラグイン。横スクロールするコードブロックをキーボードで操作できるよう、
 * <pre> に tabindex="0" を付ける（axe: scrollable-region-focusable）。ビルド時だけ動く。
 */
export function focusablePreElements(blockAst: HastNode): void {
  visitNodes(blockAst, (node) => {
    if (isElement(node, 'pre')) node.properties = { ...node.properties, tabIndex: 0 };
  });
}

export const focusableCodeBlocks = {
  name: 'focusable-code-blocks',
  hooks: {
    postprocessRenderedBlock: ({ renderData }: { renderData: { blockAst: HastNode } }) => {
      focusablePreElements(renderData.blockAst);
    },
  },
};
