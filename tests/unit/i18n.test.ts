import { describe, expect, it } from 'vitest';
import {
  localeFromFilePath,
  resolveLocale,
  stripLocalePrefix,
  toLocaleAssetPath,
} from '../../src/lib/i18n';

describe('resolveLocale', () => {
  it('ヘッダーなし・空・ワイルドカードのみは既定の ja を返す', () => {
    expect(resolveLocale(undefined)).toBe('ja');
    expect(resolveLocale(null)).toBe('ja');
    expect(resolveLocale('')).toBe('ja');
    expect(resolveLocale('*')).toBe('ja');
  });

  it('ja が en より優先されるときは ja を返す', () => {
    expect(resolveLocale('ja')).toBe('ja');
    expect(resolveLocale('ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7')).toBe('ja');
    expect(resolveLocale('fr-FR,fr;q=0.9,ja;q=0.5')).toBe('ja');
    expect(resolveLocale('ja;q=0.8,en;q=0.8')).toBe('ja');
  });

  it('en 優先や日本語以外の言語は en を返す', () => {
    expect(resolveLocale('en')).toBe('en');
    expect(resolveLocale('en-US,en;q=0.9,ja;q=0.8')).toBe('en');
    expect(resolveLocale('en-GB,en;q=0.9')).toBe('en');
    expect(resolveLocale('fr-FR,fr;q=0.9')).toBe('en');
    expect(resolveLocale('ko-KR,ko;q=0.9')).toBe('en');
    expect(resolveLocale('en;q=0.8,ja;q=0.8')).toBe('en');
    expect(resolveLocale('ja;q=0')).toBe('en');
    expect(resolveLocale('ja;q=0,en;q=0.5')).toBe('en');
  });
});

describe('locale path helpers', () => {
  it('ファイルパスから言語を判定する', () => {
    expect(localeFromFilePath('content/posts/2026-12-18-a/index.mdx')).toBe('ja');
    expect(localeFromFilePath('content/posts/2026-12-18-a/index.en.mdx')).toBe('en');
    expect(localeFromFilePath(undefined)).toBe('ja');
  });

  it('/en プレフィックスの付与と除去を行う', () => {
    expect(toLocaleAssetPath('/', 'ja')).toBe('/');
    expect(toLocaleAssetPath('/', 'en')).toBe('/en/');
    expect(toLocaleAssetPath('/projects/', 'en')).toBe('/en/projects/');
    expect(toLocaleAssetPath('/en/projects/', 'en')).toBe('/en/projects/');

    expect(stripLocalePrefix('/en/')).toBe('/');
    expect(stripLocalePrefix('/en')).toBe('/');
    expect(stripLocalePrefix('/en/projects/')).toBe('/projects/');
    expect(stripLocalePrefix('/projects/')).toBe('/projects/');
  });
});
