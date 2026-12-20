/**
 * ビルド時の rehype プラグインと Expressive Code のプラグインが使う、HTML の木（hast）の最小限の型と道具。
 * MDX の JSX 要素（mdxJsxTextElement など）も同じ木に入るので、name・attributes も持たせる。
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

export function isElement(node: HastNode, tagName?: string): boolean {
  return node.type === 'element' && (tagName === undefined || node.tagName === tagName);
}

export function classList(node: HastNode): string[] {
  const value = node.properties?.className;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return value.split(/\s+/);
  return [];
}

/** 深さ優先で全ノードをたどる（親より先に子を見ることはない）。 */
export function visitNodes(node: HastNode, visitor: (node: HastNode) => void): void {
  visitor(node);
  for (const child of node.children ?? []) visitNodes(child, visitor);
}

export function text(value: string): HastNode {
  return { type: 'text', value };
}

export function element(
  tagName: string,
  properties: Record<string, unknown>,
  children: HastNode[],
): HastNode {
  return { type: 'element', tagName, properties, children };
}
