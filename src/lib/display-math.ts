/**
 * ブロック数式（KaTeX の MathML 出力）を横スクロールする枠で包む rehype プラグイン。
 * 狭い画面でも数式を縮めたり折り返したりせず、枠の中で横にずらして読めるようにする。
 * 枠に tabindex="0" を付け、キーボードでもスクロールできるようにする（axe: scrollable-region-focusable）。
 * ビルド時だけ動き、JS は増えない。
 */

import type { HastNode } from './endnotes';

export const DISPLAY_MATH_CLASS = 'math-display';

function classList(node: HastNode): string[] {
  const value = node.properties?.className;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return value.split(/\s+/);
  return [];
}

function isBlockMath(node: HastNode): boolean {
  return node.type === 'element' && node.tagName === 'math' && node.properties?.display === 'block';
}

function containsBlockMath(node: HastNode): boolean {
  if (isBlockMath(node)) return true;
  return (node.children ?? []).some(containsBlockMath);
}

/** KaTeX が出す外側の要素（span.katex-display または span.katex）か、裸の math 要素。 */
function isKatexRoot(node: HastNode): boolean {
  if (isBlockMath(node)) return true;
  if (node.type !== 'element' || node.tagName !== 'span') return false;
  const classes = classList(node);
  return classes.includes('katex-display') || classes.includes('katex');
}

function wrap(child: HastNode): HastNode {
  return {
    type: 'element',
    tagName: 'div',
    properties: { className: [DISPLAY_MATH_CLASS], tabIndex: 0 },
    children: [child],
  };
}

export function rehypeScrollableDisplayMath() {
  return (tree: HastNode) => {
    const visit = (node: HastNode) => {
      const children = node.children;
      if (!children) return;
      const isFrame =
        node.type === 'element' &&
        node.tagName === 'div' &&
        classList(node).includes(DISPLAY_MATH_CLASS);
      if (isFrame) return;
      node.children = children.map((child) => {
        if (isKatexRoot(child) && containsBlockMath(child)) return wrap(child);
        visit(child);
        return child;
      });
    };
    visit(tree);
  };
}
