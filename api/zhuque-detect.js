export const config = {
  runtime: 'edge',
};

/**
 * Tencent Zhuque AI Text Detection Proxy for Vercel Edge Runtime.
 * - GET  -> checks whether server-side default MAKERS_MODELS_KEY is configured
 * - POST -> proxies { text, is_merge, apiKey, endpoint } to Zhuque HTTPS API
 */

import {
  DEFAULT_ZHUQUE_ENDPOINT,
  resolveZhuqueDefaultConfig,
  callZhuqueTextDetect,
} from './lib/proxy-shared.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Zhuque-Api-Key',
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

  const defaultCfg = resolveZhuqueDefaultConfig(
    typeof process !== 'undefined' && process.env ? process.env : {}
  );

  if (req.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      hasDefaultKey: defaultCfg.hasDefaultKey,
      defaultEndpoint: defaultCfg.endpoint || DEFAULT_ZHUQUE_ENDPOINT,
    });
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ success: false, error: '请求体必须为 JSON 对象' }, 400);
    }

    const headerKey = (req.headers.get('x-zhuque-api-key') || '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const userKey = headerKey || bodyKey;
    const effectiveKey = userKey || defaultCfg.apiKey;
    const effectiveEndpoint =
      typeof body.endpoint === 'string' && body.endpoint.trim()
        ? body.endpoint.trim()
        : defaultCfg.endpoint;

    try {
      const result = await callZhuqueTextDetect({
        text: body.text,
        isMerge: Boolean(body.is_merge),
        apiKey: effectiveKey,
        endpoint: effectiveEndpoint,
      });
      return jsonResponse(result, 200);
    } catch (err) {
      return jsonResponse(
        { success: false, error: err?.message || '朱雀检测请求失败' },
        err?.statusCode || 502
      );
    }
  }

  return jsonResponse({ success: false, error: 'Method Not Allowed' }, 405);
}
