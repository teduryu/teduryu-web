import Callout from './Callout.astro';
import Figure from './Figure.astro';
import Footnote from './Footnote.astro';

/**
 * 記事・プロジェクトの MDX で import なしに使えるコンポーネント。
 * content/ を src/ のパスに依存させないため、ページ側の <Content components> で渡す。
 */
export const mdxComponents = { Callout, Figure, Footnote };
