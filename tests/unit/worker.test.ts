import { describe, expect, it } from 'vitest';
import worker from '../../src/worker';

function createMockAssets(routes: Record<string, Response | ((request: Request) => Response)>) {
  const requestedPaths: string[] = [];
  const requestedHeaders: Headers[] = [];
  const ASSETS = {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      const request = input instanceof Request ? input : new Request(input);
      const url = new URL(request.url);
      requestedPaths.push(url.pathname);
      requestedHeaders.push(new Headers(request.headers));
      const hit = routes[url.pathname];
      if (!hit) {
        return new Response('ja-404', { status: 404 });
      }
      return typeof hit === 'function' ? hit(request) : hit.clone();
    },
  };
  return { ASSETS, requestedPaths, requestedHeaders };
}

describe('Edge Worker Accept-Language negotiation', () => {
  it('Accept-Language が日本語または未指定なら日本語ページを返し Vary を付ける', async () => {
    const { ASSETS, requestedPaths } = createMockAssets({
      '/': () => new Response('ja-home', { status: 200 }),
    });

    const res = await worker.fetch(
      new Request('https://example.com/', { headers: { 'Accept-Language': 'ja-JP,en;q=0.8' } }),
      { ASSETS },
    );

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ja-home');
    expect(res.headers.get('Vary')).toBe('Accept-Language');
    expect(requestedPaths).toEqual(['/']);
  });

  it('Accept-Language が英語なら同じ URL で /en/ の HTML を返す', async () => {
    const { ASSETS, requestedPaths } = createMockAssets({
      '/en/': () => new Response('en-home', { status: 200 }),
      '/en/projects/': () => new Response('en-projects', { status: 200 }),
    });

    const res = await worker.fetch(
      new Request('https://example.com/projects/', {
        headers: { 'Accept-Language': 'en-US,en;q=0.9' },
      }),
      { ASSETS },
    );

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('en-projects');
    expect(res.headers.get('Vary')).toBe('Accept-Language');
    expect(requestedPaths).toEqual(['/en/projects/']);
  });

  it('末尾スラッシュなしのリダイレクト先から /en プレフィックスを取り除く', async () => {
    const { ASSETS } = createMockAssets({
      '/en/projects': () =>
        new Response(null, { status: 307, headers: { Location: '/en/projects/' } }),
    });

    const res = await worker.fetch(
      new Request('https://example.com/projects', {
        headers: { 'Accept-Language': 'en-US' },
      }),
      { ASSETS },
    );

    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toBe('/projects/');
    expect(res.headers.get('Vary')).toBe('Accept-Language');
  });

  it('英語環境で存在しないパスへアクセスすると条件付きヘッダーを外して /en/404/ を 404 で返す', async () => {
    const { ASSETS, requestedPaths, requestedHeaders } = createMockAssets({
      '/en/404/': () => new Response('en-404', { status: 200 }),
    });

    const res = await worker.fetch(
      new Request('https://example.com/does-not-exist', {
        headers: {
          'Accept-Language': 'en-US',
          'If-None-Match': '"etag-404"',
          'If-Modified-Since': 'Mon, 21 Dec 2026 00:00:00 GMT',
        },
      }),
      { ASSETS },
    );

    expect(res.status).toBe(404);
    expect(await res.text()).toBe('en-404');
    expect(res.headers.get('Vary')).toBe('Accept-Language');
    expect(requestedPaths).toEqual(['/en/does-not-exist', '/en/404/']);
    expect(requestedHeaders[1]?.get('If-None-Match')).toBeNull();
    expect(requestedHeaders[1]?.get('If-Modified-Since')).toBeNull();
  });

  it('/rss.xml と /llms.txt も英語環境では /en/ 版を返し、静的アセットは素通しする', async () => {
    const { ASSETS, requestedPaths } = createMockAssets({
      '/en/rss.xml': () => new Response('en-rss', { status: 200 }),
      '/en/llms.txt': () => new Response('en-llms', { status: 200 }),
      '/favicon.svg': () => new Response('<svg/>', { status: 200 }),
    });

    const rssRes = await worker.fetch(
      new Request('https://example.com/rss.xml', { headers: { 'Accept-Language': 'en' } }),
      { ASSETS },
    );
    const llmsRes = await worker.fetch(
      new Request('https://example.com/llms.txt', { headers: { 'Accept-Language': 'fr-FR' } }),
      { ASSETS },
    );
    const iconRes = await worker.fetch(
      new Request('https://example.com/favicon.svg', { headers: { 'Accept-Language': 'en' } }),
      { ASSETS },
    );

    expect(await rssRes.text()).toBe('en-rss');
    expect(await llmsRes.text()).toBe('en-llms');
    expect(await iconRes.text()).toBe('<svg/>');
    expect(requestedPaths).toEqual(['/en/rss.xml', '/en/llms.txt', '/favicon.svg']);
  });
});
