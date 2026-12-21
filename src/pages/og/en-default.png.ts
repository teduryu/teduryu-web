import type { APIRoute } from 'astro';
import { SITE } from '../../config/site';
import { UI_TEXT } from '../../lib/i18n';
import { ogPngResponse } from '../../lib/og';

export const prerender = true;

export const GET: APIRoute = () =>
  ogPngResponse({
    title: SITE.title,
    subtitle: UI_TEXT.en.siteDescription,
  });
