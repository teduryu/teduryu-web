import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { ogPngResponse } from '../lib/og';

export const prerender = true;

export const GET: APIRoute = () =>
  ogPngResponse({
    title: SITE.title,
    subtitle: SITE.description,
  });
