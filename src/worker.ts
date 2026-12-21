import { EN_PREFIX, resolveLocale, stripLocalePrefix, toLocaleAssetPath } from './lib/i18n';

interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NEGOTIABLE_FILE_PATHS = new Set(['/rss.xml', '/llms.txt']);

function isNegotiablePath(pathname: string): boolean {
  if (pathname === EN_PREFIX || pathname.startsWith(`${EN_PREFIX}/`)) return false;
  if (NEGOTIABLE_FILE_PATHS.has(pathname)) return true;
  const lastSegment = pathname.split('/').pop() ?? '';
  return !lastSegment.includes('.');
}

function appendVaryAcceptLanguage(headers: Headers): void {
  const existing = headers.get('Vary');
  if (!existing) {
    headers.set('Vary', 'Accept-Language');
    return;
  }
  const values = existing.split(',').map((item) => item.trim().toLowerCase());
  if (!values.includes('accept-language')) {
    headers.set('Vary', `${existing}, Accept-Language`);
  }
}

function withHeaders(
  response: Response,
  options: { status?: number; stripEnLocation?: boolean } = {},
): Response {
  const headers = new Headers(response.headers);
  appendVaryAcceptLanguage(headers);

  if (options.stripEnLocation && REDIRECT_STATUSES.has(response.status)) {
    const location = headers.get('Location');
    if (location) {
      try {
        const parsed = new URL(location, 'https://placeholder.invalid');
        const stripped = stripLocalePrefix(parsed.pathname);
        if (location.startsWith('/')) {
          headers.set('Location', `${stripped}${parsed.search}${parsed.hash}`);
        } else {
          parsed.pathname = stripped;
          headers.set('Location', parsed.toString());
        }
      } catch {
        // Leave malformed Location untouched.
      }
    }
  }

  return new Response(response.body, {
    status: options.status ?? response.status,
    statusText: options.status === 404 ? 'Not Found' : response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request);
    }

    const url = new URL(request.url);
    if (!isNegotiablePath(url.pathname)) {
      return env.ASSETS.fetch(request);
    }

    const locale = resolveLocale(request.headers.get('Accept-Language'));
    if (locale === 'ja') {
      const response = await env.ASSETS.fetch(request);
      return withHeaders(response);
    }

    const enUrl = new URL(request.url);
    enUrl.pathname = toLocaleAssetPath(url.pathname, 'en');
    const enResponse = await env.ASSETS.fetch(new Request(enUrl, request));

    if (enResponse.status === 404) {
      const notFoundUrl = new URL(`${EN_PREFIX}/404/`, url.origin);
      // 条件付きリクエストヘッダー（If-None-Match 等）を引き継いで 304 にならないよう method のみ渡す。
      const notFoundResponse = await env.ASSETS.fetch(
        new Request(notFoundUrl, { method: request.method }),
      );
      return withHeaders(notFoundResponse, { status: 404 });
    }

    return withHeaders(enResponse, { stripEnLocation: true });
  },
};
