/**
 * Desktop-Resilient HTTP Fetch Helper
 *
 * Uses standard browser `fetch` first; when running inside the EasyMD Electron
 * desktop app and a remote endpoint rejects cross-origin preflight/CORS from
 * the local loopback port (e.g., an Aliyun OSS bucket whose CORS rules only
 * allow the user's web domain), seamlessly relays the request through the
 * main-process `window.electronAPI.nativeFetch` helper with strict public-URL
 * validation.
 */

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  if (!base64) return new Uint8Array(0);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizeHeadersObject(rawHeaders) {
  const out = {};
  if (!rawHeaders) return out;
  if (rawHeaders instanceof Headers) {
    rawHeaders.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(rawHeaders)) {
    for (const [k, v] of rawHeaders) {
      if (k) out[k] = String(v);
    }
    return out;
  }
  if (typeof rawHeaders === 'object') {
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (k && v !== undefined && v !== null) out[k] = String(v);
    }
  }
  return out;
}

async function serializeFetchBody(method, body) {
  if (body === undefined || body === null) {
    return { bodyBase64: undefined, contentType: undefined };
  }
  if (typeof body === 'string') {
    return {
      bodyBase64: bytesToBase64(new TextEncoder().encode(body)),
      contentType: undefined,
    };
  }
  if (body instanceof Uint8Array) {
    return { bodyBase64: bytesToBase64(body), contentType: undefined };
  }
  if (body instanceof ArrayBuffer) {
    return { bodyBase64: bytesToBase64(new Uint8Array(body)), contentType: undefined };
  }
  // Handles FormData (producing exact multipart boundary), Blob, File, URLSearchParams
  const req = new Request('https://placeholder.invalid', {
    method: method === 'GET' || method === 'HEAD' ? 'POST' : method,
    body,
  });
  const contentType = req.headers.get('content-type') || undefined;
  const buf = new Uint8Array(await req.arrayBuffer());
  return { bodyBase64: bytesToBase64(buf), contentType };
}

export function isLikelyCorsOrNetworkError(err) {
  if (!err) return false;
  const msg = String(err.message || '');
  return (
    err.name === 'TypeError' ||
    /Failed to fetch|NetworkError|Load failed|fetch/i.test(msg)
  );
}

/**
 * Perform `fetch(url, init)` and fall back to Electron's main-process network
 * stack (`window.electronAPI.nativeFetch`) if browser CORS blocks the request
 * on a remote http/https endpoint.
 */
export async function desktopResilientFetch(url, init = {}) {
  const resolvedUrl = url instanceof URL ? url.toString() : String(url);
  try {
    return await fetch(resolvedUrl, init);
  } catch (err) {
    const canRelay =
      isLikelyCorsOrNetworkError(err) &&
      /^https?:\/\//i.test(resolvedUrl) &&
      typeof window !== 'undefined' &&
      typeof window.electronAPI?.nativeFetch === 'function';

    if (!canRelay) {
      throw err;
    }

    const method = String(init.method || 'GET').toUpperCase();
    const headers = normalizeHeadersObject(init.headers);
    const { bodyBase64, contentType } = await serializeFetchBody(method, init.body);
    const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
    if (contentType && !hasContentType) {
      headers['Content-Type'] = contentType;
    }

    const res = await window.electronAPI.nativeFetch({
      url: resolvedUrl,
      method,
      headers,
      bodyBase64,
    });

    if (!res || res.transportError) {
      throw new TypeError(res?.error || err.message || 'Desktop native request failed');
    }

    const status = Number(res.status) || 502;
    const emptyBodyStatus = method === 'HEAD' || status === 204 || status === 205 || status === 304;
    const responseBody = emptyBodyStatus ? null : base64ToBytes(res.bodyBase64 || '');

    return new Response(responseBody, {
      status,
      statusText: res.statusText || '',
      headers: res.headers || {},
    });
  }
}
