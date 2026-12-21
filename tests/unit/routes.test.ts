import { describe, expect, it } from 'vitest';
import {
  absoluteUrl,
  defaultOgImagePath,
  ogImagePath,
  postOgSlug,
  postPath,
  projectOgSlug,
  projectPath,
} from '../../src/lib/routes';

describe('routes', () => {
  it('詳細ページのパスは末尾スラッシュ付き', () => {
    expect(postPath('zero-js-astro-v6')).toBe('/writing/zero-js-astro-v6/');
    expect(projectPath('teduryu-web')).toBe('/projects/teduryu-web/');
  });

  it('OG 画像のパスは slug と言語から作る', () => {
    expect(ogImagePath(postOgSlug('a'))).toBe('/og/writing/a.png');
    expect(ogImagePath(projectOgSlug('b'))).toBe('/og/projects/b.png');
    expect(ogImagePath(postOgSlug('a', 'en'))).toBe('/og/en/writing/a.png');
    expect(ogImagePath(projectOgSlug('b', 'en'))).toBe('/og/en/projects/b.png');
    expect(defaultOgImagePath('ja')).toBe('/og-default.png');
    expect(defaultOgImagePath('en')).toBe('/og/en-default.png');
  });

  it('サイトの URL と結んで絶対 URL にする', () => {
    expect(absoluteUrl('/writing/a/', 'https://example.com')).toBe(
      'https://example.com/writing/a/',
    );
  });
});
