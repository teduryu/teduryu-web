import type { APIRoute } from 'astro';
import { renderTouchIconPng } from '../lib/touch-icon';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(Buffer.from(renderTouchIconPng()), { headers: { 'Content-Type': 'image/png' } });
