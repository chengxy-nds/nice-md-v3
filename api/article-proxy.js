export const config = {
  runtime: 'edge',
};

/**
 * Article & Image Extraction Proxy for Vercel Edge Runtime.
 * - POST { action: 'fetch-html', url } -> fetches article HTML with SSRF protection
 * - GET ?action=image&url=...          -> proxies remote article/WeChat images to bypass CORS/hotlink
 */

import { fetchArticleHtml, fetchArticleImage } from './lib/proxy-shared.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const reqUrl = new URL(req.url);

  if (req.method === 'GET') {
    const action = reqUrl.searchParams.get('action') || '';
    if (action === 'image') {
      const targetUrl = reqUrl.searchParams.get('url') || '';
      try {
        const { bytes, contentType } = await fetchArticleImage(targetUrl);
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
            ...CORS_HEADERS,
          },
        });
      } catch (err) {
        return jsonResponse(
          { success: false, error: err?.message || '图片代理请求失败' },
          err?.statusCode || 502
        );
      }
    }

    return jsonResponse({ status: 'ok', supportsArticleProxy: true, supportsImageProxy: true });
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const action = body?.action || 'fetch-html';
    const targetUrl = body?.url || '';

    if (action === 'fetch-image') {
      try {
        const { bytes, contentType } = await fetchArticleImage(targetUrl);
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
            ...CORS_HEADERS,
          },
        });
      } catch (err) {
        return jsonResponse(
          { success: false, error: err?.message || '图片代理请求失败' },
          err?.statusCode || 502
        );
      }
    }

    try {
      const result = await fetchArticleHtml(targetUrl);
      return jsonResponse(result, 200);
    } catch (err) {
      return jsonResponse(
        { success: false, error: err?.message || '文章抓取失败' },
        err?.statusCode || 502
      );
    }
  }

  return jsonResponse({ success: false, error: 'Method Not Allowed' }, 405);
}
