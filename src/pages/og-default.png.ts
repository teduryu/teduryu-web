import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { renderOgPng } from '../lib/og';

export const prerender = true;

export const GET: APIRoute = async () => {
  const png = await renderOgPng({
    title: SITE.title,
    subtitle: SITE.description,
  });

  return new Response(Buffer.from(png), {
    headers: {
      'Content-Type': 'image/png',
    },
  });
};
