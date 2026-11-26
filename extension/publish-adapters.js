/**
 * NiceMD Publish Adapters
 * Implements direct HTTP API publishing and image uploading for supported platforms.
 *
 * SINGLE SOURCE OF TRUTH (item 9): electron/publish-adapters.cjs is
 * generated from this file by scripts/sync-adapters.cjs (run by the
 * prebuild hook and by scripts/package-extension.cjs). Do not edit the
 * .cjs copy by hand — it will be overwritten.
 */

// AWS4 Signature and CRC32 helpers for Juejin ImageX upload
async function hmacSha256(key, message) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
}

async function sha256(message) {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(message));
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// HMAC-SHA1 and SHA1 helpers for Tencent Cloud COS signature
async function hmacSha1(key, message) {
  const enc = new TextEncoder();
  const rawKey = typeof key === 'string' ? enc.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, typeof message === 'string' ? enc.encode(message) : message);
}

async function sha1Hex(message) {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-1', enc.encode(message));
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function formatAmzDate(date) {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

function formatDateStamp(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

async function signAWS4(params) {
  const {
    method,
    url,
    accessKeyId,
    secretAccessKey,
    securityToken,
    region = 'cn-north-1',
    service = 'imagex',
    headers = {},
    body = ''
  } = params;

  const parsedUrl = new URL(url);
  const path = parsedUrl.pathname;
  const queryString = parsedUrl.search.slice(1);

  const now = new Date();
  const amzDate = formatAmzDate(now);
  const dateStamp = formatDateStamp(now);

  const queryParams = new URLSearchParams(queryString);
  const sortedParams = Array.from(queryParams.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQueryString = sortedParams
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const signedHeadersObj = {
    'x-amz-date': amzDate
  };

  if (securityToken) {
    signedHeadersObj['x-amz-security-token'] = securityToken;
  }

  Object.assign(signedHeadersObj, headers);

  const signedHeaderNames = Object.keys(signedHeadersObj)
    .map(k => k.toLowerCase())
    .sort()
    .join(';');

  const canonicalHeaders = Object.entries(signedHeadersObj)
    .map(([k, v]) => `${k.toLowerCase()}:${v.trim()}`)
    .sort()
    .join('\n') + '\n';

  const payloadHash = await sha256(body);

  const canonicalRequest = [
    method.toUpperCase(),
    path || '/',
    canonicalQueryString,
    canonicalHeaders,
    signedHeaderNames,
    payloadHash
  ].join('\n');

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalRequestHash = await sha256(canonicalRequest);

  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    canonicalRequestHash
  ].join('\n');

  const enc = new TextEncoder();
  const kDate = await hmacSha256(enc.encode('AWS4' + secretAccessKey), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  const kSigning = await hmacSha256(kService, 'aws4_request');

  const signatureBuffer = await hmacSha256(kSigning, stringToSign);
  const signature = Array.from(new Uint8Array(signatureBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  const authorization = `${algorithm} Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaderNames}, Signature=${signature}`;

  const resultHeaders = {
    authorization,
    'x-amz-date': amzDate
  };

  if (securityToken) {
    resultHeaders['x-amz-security-token'] = securityToken;
  }

  return {
    authorization,
    amzDate,
    headers: resultHeaders
  };
}

function crc32(data) {
  let crc = 0xFFFFFFFF;
  const table = getCRC32Table();
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 0xFF];
  }
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}

let crc32Table = null;
function getCRC32Table() {
  if (crc32Table) return crc32Table;
  crc32Table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crc32Table[i] = c;
  }
  return crc32Table;
}

class CodeAdapter {
  constructor(platformId) {
    this.platformId = platformId;
  }

  async fetch(url, init = {}) {
    init.credentials = 'include';
    return fetch(url, init);
  }

  async getCookieValue(url, name) {
    if (typeof globalThis !== 'undefined' && globalThis.__NICEMD_GET_COOKIE__) {
      try {
        const val = await globalThis.__NICEMD_GET_COOKIE__(url, name);
        if (val) return val;
      } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.getCookie === 'function') {
      try {
        const val = await window.electronAPI.getCookie(url, name);
        if (val) return val;
      } catch (e) {}
    }
    if (typeof document !== 'undefined' && document.cookie) {
      const match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([\.$?*|{}\(\)\[\]\\\/\+^])/g, '\\$1') + '=([^;]*)'));
      if (match) return decodeURIComponent(match[1]);
    }
    if (typeof chrome !== 'undefined' && chrome.cookies) {
      return new Promise((resolve) => {
        chrome.cookies.get({ url, name }, (cookie) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(null);
          } else {
            resolve(cookie ? cookie.value : null);
          }
        });
      });
    }
    return null;
  }

  createResult(success, data = {}) {
    return {
      platform: this.platformId,
      success,
      timestamp: Date.now(),
      ...data
    };
  }

  parseMarkdownImages(markdown) {
    const results = [];
    const len = markdown.length;
    let i = 0;
    const findClosingBracket = (start) => {
      for (let j = start; j < len; j++) {
        const ch = markdown[j];
        if (ch === '\\') {
          j++;
          continue;
        }
        if (ch === ']') return j;
      }
      return -1;
    };

    while (i < len) {
      const start = markdown.indexOf('![', i);
      if (start === -1) break;

      const altStart = start + 2;
      const altEnd = findClosingBracket(altStart);
      if (altEnd === -1 || markdown[altEnd + 1] !== '(') {
        i = altStart;
        continue;
      }

      let k = altEnd + 2;
      while (k < len && /\s/.test(markdown[k])) k++;

      let url = '';
      if (markdown[k] === '<') {
        const close = markdown.indexOf('>', k + 1);
        if (close === -1) {
          i = altEnd + 1;
          continue;
        }
        url = markdown.slice(k + 1, close);
        k = close + 1;
      } else {
        const urlStart = k;
        let depth = 0;
        while (k < len) {
          const ch = markdown[k];
          if (ch === '\\') {
            k += 2;
            continue;
          }
          if (ch === '(') {
            depth++;
          } else if (ch === ')') {
            if (depth === 0) break;
            depth--;
          } else if (/\s/.test(ch) && depth === 0) {
            break;
          }
          k++;
        }
        url = markdown.slice(urlStart, k);
      }

      if (!url) {
        i = altEnd + 1;
        continue;
      }

      while (k < len && /\s/.test(markdown[k])) k++;

      if (k < len && (markdown[k] === '"' || markdown[k] === '\'')) {
        const quote = markdown[k];
        k++;
        while (k < len) {
          const ch = markdown[k];
          if (ch === '\\') {
            k += 2;
            continue;
          }
          if (ch === quote) {
            k++;
            break;
          }
          k++;
        }
        while (k < len && /\s/.test(markdown[k])) k++;
      }

      if (markdown[k] !== ')') {
        i = altEnd + 1;
        continue;
      }

      const full = markdown.slice(start, k + 1);
      const alt = markdown.slice(altStart, altEnd);
      results.push({ full, alt, src: url });
      i = k + 1;
    }
    return results;
  }

  // Base download helper (handles remote URLs and data URIs, with credential-less fallback for anti-hotlink CDNs)
  async downloadImage(url) {
    if (url.startsWith('data:')) {
      const res = await fetch(url);
      return res.blob();
    }
    try {
      const res = await this.fetch(url);
      if (res.ok) return res.blob();
    } catch (e) {
      // Fall through to credential-less retry
    }
    const retryRes = await fetch(url, { credentials: 'omit' });
    if (!retryRes.ok) throw new Error(`HTTP image download failed with ${retryRes.status}`);
    return retryRes.blob();
  }

  // Helper to upload article cover image
  async uploadCover(coverUrl, uploadFn) {
    if (!coverUrl) return '';
    try {
      console.log(`[NiceMD ${this.platformId}] Uploading cover image:`, typeof coverUrl === 'string' ? coverUrl.slice(0, 80) : 'blob');
      const blob = await this.downloadImage(coverUrl);
      const res = await uploadFn(blob, coverUrl);
      const cdnUrl = res && res.url ? res.url : (typeof res === 'string' ? res : '');
      console.log(`[NiceMD ${this.platformId}] Cover uploaded successfully:`, cdnUrl);
      return cdnUrl;
    } catch (err) {
      console.warn(`[NiceMD ${this.platformId}] Cover upload failed (will continue without cover):`, err.message);
      return '';
    }
  }

  // Unified image extraction and replacements
  async processImages(content, uploadFn, options = {}) {
    const { skipPatterns = [] } = options;
    const matches = [];

    // 1. HTML Image tags
    const htmlImgRegex = /<img[^>]+src="([^"]+)"[^>]*>/gi;
    let match;
    while ((match = htmlImgRegex.exec(content)) !== null) {
      matches.push({ full: match[0], src: match[1], type: 'html' });
    }

    // 2. Markdown Images
    const mdMatches = this.parseMarkdownImages(content);
    for (const m of mdMatches) {
      matches.push({ full: m.full, src: m.src, alt: m.alt, type: 'markdown' });
    }

    if (matches.length === 0) return content;

    let result = content;
    const uploadedMap = new Map();

    for (const item of matches) {
      const src = item.src;
      if (!src) continue;

      if (!src.startsWith('data:')) {
        const shouldSkip = skipPatterns.some(pattern => src.includes(pattern));
        if (shouldSkip) continue;
      }

      try {
        let uploadedUrl = uploadedMap.get(src);
        if (!uploadedUrl) {
          const blob = await this.downloadImage(src);
          const uploadRes = await uploadFn(blob, src);
          uploadedUrl = (uploadRes && typeof uploadRes === 'object' && uploadRes.url) ? uploadRes.url : (typeof uploadRes === 'string' ? uploadRes : '');
          if (uploadedUrl) {
            uploadedMap.set(src, uploadedUrl);
          }
        }

        if (uploadedUrl && typeof uploadedUrl === 'string') {
          let replacement;
          if (item.type === 'html') {
            replacement = item.full.replace(src, uploadedUrl);
          } else {
            replacement = `![${item.alt || ''}](${uploadedUrl})`;
          }
          result = result.replace(item.full, replacement);
        }
      } catch (err) {
        console.warn(`[NiceMD ProcessImages] Failed to process image ${src}:`, err.message);
      }

      // Small delay to prevent rate limiting
      await new Promise(r => setTimeout(r, 300));
    }

    return result;
  }
}

// 1. CSDN Adapter
class CsdnAdapter extends CodeAdapter {
  constructor() {
    super('csdn');
  }

  async signRequest(path, method = 'POST') {
    const nonce = crypto.randomUUID();
    const key = '203803574';
    const secret = '9znpamsyl2c7cdrr9sas0le9vbc3r6ba';
    
    const stringToSign = method === 'GET'
      ? `GET\n*/*\n\n\n\nx-ca-key:${key}\nx-ca-nonce:${nonce}\n${path}`
      : `POST\n*/*\n\napplication/json\n\nx-ca-key:${key}\nx-ca-nonce:${nonce}\n${path}`;
      
    const signature = await self.hmacSHA256Base64(secret, stringToSign);
    
    const headers = {
      'accept': '*/*',
      'x-ca-key': key,
      'x-ca-nonce': nonce,
      'x-ca-signature': signature,
      'x-ca-signature-headers': 'x-ca-key,x-ca-nonce'
    };
    if (method === 'POST') {
      headers['content-type'] = 'application/json';
    }
    return headers;
  }

  async uploadImage(blob, src) {
    const ext = src.split('.').pop()?.toLowerCase()?.split('?')[0] || 'jpg';
    const validExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext) ? ext : 'jpg';
    
    const apiPath = '/resource-api/v1/image/direct/upload/signature';
    const signHeaders = await this.signRequest(apiPath, 'POST');
    
    const sigRes = await this.fetch(`https://bizapi.csdn.net${apiPath}`, {
      method: 'POST',
      headers: signHeaders,
      body: JSON.stringify({
        imageTemplate: '',
        appName: 'direct_blog_markdown',
        imageSuffix: validExt
      })
    });
    
    const sigJson = await sigRes.json();
    if (sigJson.code !== 200 || !sigJson.data) {
      throw new Error('获取 CSDN 上传签名失败');
    }
    
    const uploadData = sigJson.data;
    const customParam = uploadData.customParam;
    
    const formData = new FormData();
    formData.append('key', uploadData.filePath);
    formData.append('policy', uploadData.policy);
    formData.append('signature', uploadData.signature);
    formData.append('callbackBody', uploadData.callbackBody);
    formData.append('callbackBodyType', uploadData.callbackBodyType);
    formData.append('callbackUrl', uploadData.callbackUrl);
    formData.append('AccessKeyId', uploadData.accessId);
    formData.append('x:rtype', customParam.rtype);
    formData.append('x:filePath', customParam.filePath);
    formData.append('x:isAudit', String(customParam.isAudit));
    formData.append('x:x-image-app', customParam['x-image-app']);
    formData.append('x:type', customParam.type);
    formData.append('x:x-image-suffix', customParam['x-image-suffix']);
    formData.append('x:username', customParam.username);
    formData.append('file', blob, `image.${validExt}`);
    
    const obsResponse = await fetch(uploadData.host, {
      method: 'POST',
      body: formData
    });
    
    const obsRes = await obsResponse.json();
    if (obsRes.code !== 200 || !obsRes.data || !obsRes.data.imageUrl) {
      throw new Error('OBS 上传失败');
    }
    
    return { url: obsRes.data.imageUrl };
  }

  async publish(article) {
    let processedMarkdown = article.markdown;
    try {
      processedMarkdown = await this.processImages(
        processedMarkdown,
        (blob, src) => this.uploadImage(blob, src),
        { skipPatterns: ['csdnimg.cn', 'csdn.net'] }
      );
    } catch (err) {
      console.warn('[CSDN Publish] Image processing failed:', err.message);
    }

    let csdnCoverUrl = '';
    if (article.cover) {
      csdnCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    const nonce = crypto.randomUUID();
    const key = '203803574';
    const secret = '9znpamsyl2c7cdrr9sas0le9vbc3r6ba';
    const path = '/blog-console-api/v3/mdeditor/saveArticle';
    const stringToSign = `POST\n*/*\n\napplication/json\n\nx-ca-key:${key}\nx-ca-nonce:${nonce}\n${path}`;
    
    const signature = await self.hmacSHA256Base64(secret, stringToSign);

    const body = {
      title: article.title,
      markdowncontent: processedMarkdown,
      content: article.html,
      readType: 'public',
      level: 0,
      tags: '',
      status: 2,
      categories: '',
      type: 'original',
      original_link: '',
      authorized_status: false,
      not_auto_saved: '1',
      source: 'pc_mdeditor',
      cover_images: csdnCoverUrl ? [csdnCoverUrl] : (article.cover ? [article.cover] : []),
      cover_type: (csdnCoverUrl || article.cover) ? 1 : 0,
      is_new: 1,
      vote_id: 0,
      resource_id: '',
      pubStatus: 'draft',
      creator_activity_id: ''
    };

    const response = await this.fetch('https://bizapi.csdn.net/blog-console-api/v3/mdeditor/saveArticle', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': '*/*',
        'x-ca-key': key,
        'x-ca-nonce': nonce,
        'x-ca-signature': signature,
        'x-ca-signature-headers': 'x-ca-key,x-ca-nonce'
      },
      body: JSON.stringify(body)
    });

    const json = await response.json();
    if (json.code === 200 && json.data && json.data.id) {
      return this.createResult(true, {
        postId: String(json.data.id),
        postUrl: `https://editor.csdn.net/md?articleId=${json.data.id}`,
        draftOnly: true
      });
    }

    throw new Error(json.msg || json.message || 'CSDN draft creation API failed');
  }
}

// 2. Juejin Adapter
class JuejinAdapter extends CodeAdapter {
  constructor() {
    super('juejin');
    this.uuid = 'xxxxxxxxxxxxxxxx'.replace(/x/g, () =>
      Math.floor(Math.random() * 16).toString(16)
    ) + Date.now().toString();
  }

  async getCsrfToken() {
    const res = await this.fetch('https://api.juejin.cn/user_api/v1/sys/token', {
      method: 'HEAD',
      headers: {
        'x-secsdk-csrf-request': '1',
        'x-secsdk-csrf-version': '1.2.10'
      }
    });
    const headerVal = res.headers.get('x-ware-csrf-token');
    if (!headerVal) return '';
    const parts = headerVal.split(',');
    return parts[1] || '';
  }

  async getImageXToken() {
    const url = `https://api.juejin.cn/imagex/v2/gen_token?aid=2608&uuid=${this.uuid}&client=web`;
    const res = await this.fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    const json = await res.json();
    if (json.err_no && json.err_no !== 0) {
      throw new Error(json.err_msg || '获取 Juejin ImageX Token 失败');
    }
    const tokenData = json.data?.token;
    if (!tokenData || !tokenData.AccessKeyId || !tokenData.SecretAccessKey) {
      throw new Error('Juejin ImageX Token 响应不完整');
    }
    return {
      AccessKeyId: tokenData.AccessKeyId,
      SecretAccessKey: tokenData.SecretAccessKey,
      SessionToken: tokenData.SessionToken
    };
  }

  async uploadImage(blob, src) {
    const token = await this.getImageXToken();
    const serviceId = '73owjymdk6';
    
    // Apply image upload
    const applyUrl = `https://imagex.bytedanceapi.com/?Action=ApplyImageUpload&Version=2018-08-01&ServiceId=${serviceId}`;
    const signResult = await signAWS4({
      method: 'GET',
      url: applyUrl,
      accessKeyId: token.AccessKeyId,
      secretAccessKey: token.SecretAccessKey,
      securityToken: token.SessionToken,
      region: 'cn-north-1',
      service: 'imagex'
    });
    
    const applyRes = await fetch(applyUrl, {
      method: 'GET',
      headers: signResult.headers
    });
    
    const applyJson = await applyRes.json();
    if (!applyJson.Result?.UploadAddress) {
      throw new Error('申请 Juejin ImageX 上传失败');
    }
    
    const uploadAddress = applyJson.Result.UploadAddress;
    const storeInfo = uploadAddress.StoreInfos[0];
    const uploadHost = uploadAddress.UploadHosts[0];
    if (!storeInfo || !uploadHost) {
      throw new Error('无效的 Juejin ImageX 上传地址');
    }
    
    // Upload binary to TOS
    const uploadUrl = `https://${uploadHost}/${storeInfo.StoreUri}`;
    const arrayBuffer = await blob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    const crc32Val = crc32(uint8Array);
    
    const tosRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Authorization': storeInfo.Auth,
        'Content-Type': blob.type || 'application/octet-stream',
        'Content-CRC32': crc32Val
      },
      body: blob
    });
    
    if (!tosRes.ok) {
      throw new Error(`Juejin TOS 上传失败: ${tosRes.status}`);
    }
    
    // Commit upload
    const commitUrl = `https://imagex.bytedanceapi.com/?Action=CommitImageUpload&Version=2018-08-01&SessionKey=${encodeURIComponent(uploadAddress.SessionKey)}&ServiceId=${serviceId}`;
    const commitSign = await signAWS4({
      method: 'POST',
      url: commitUrl,
      accessKeyId: token.AccessKeyId,
      secretAccessKey: token.SecretAccessKey,
      securityToken: token.SessionToken,
      region: 'cn-north-1',
      service: 'imagex'
    });
    
    const commitRes = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        ...commitSign.headers,
        'Content-Length': '0'
      }
    });
    const commitJson = await commitRes.json();
    if (!commitJson.Result) {
      throw new Error('提交 Juejin ImageX 上传失败');
    }
    
    // Retrieve image URL
    const getUrl = `https://api.juejin.cn/imagex/v2/get_img_url?aid=2608&uuid=${this.uuid}&uri=${encodeURIComponent(storeInfo.StoreUri)}&img_type=private`;
    const getUrlRes = await this.fetch(getUrl, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    const getUrlJson = await getUrlRes.json();
    if (getUrlJson.err_no && getUrlJson.err_no !== 0) {
      throw new Error(getUrlJson.err_msg || '获取 Juejin 图片 URL 失败');
    }
    
    const imageUrl = getUrlJson.data?.main_url || getUrlJson.data?.backup_url;
    if (!imageUrl) {
      throw new Error('获取 Juejin 图片 URL 失败');
    }
    
    return { url: imageUrl };
  }

  async publish(article) {
    const csrfToken = await this.getCsrfToken();
    
    let processedMarkdown = article.markdown;
    try {
      processedMarkdown = await this.processImages(
        processedMarkdown,
        (blob, src) => this.uploadImage(blob, src),
        {
          skipPatterns: [
            'juejin.cn', 'p1-juejin', 'p3-juejin',
            'p6-juejin', 'p9-juejin', 'byteimg.com'
          ]
        }
      );
    } catch (err) {
      console.warn('[Juejin Publish] Image processing failed:', err.message);
    }

    let juejinCoverUrl = '';
    if (article.cover) {
      juejinCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    const body = {
      brief_content: '',
      category_id: '0',
      cover_image: juejinCoverUrl || article.cover || '',
      edit_type: 10,
      html_content: 'deprecated',
      link_url: '',
      mark_content: processedMarkdown,
      tag_ids: [],
      title: article.title
    };

    const headers = {
      'content-type': 'application/json',
      'accept': '*/*'
    };
    if (csrfToken) {
      headers['x-secsdk-csrf-token'] = csrfToken;
    }

    const response = await this.fetch('https://api.juejin.cn/content_api/v1/article_draft/create', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });

    const json = await response.json();
    if ((!json.err_no || json.err_no === 0) && json.data && json.data.id) {
      return this.createResult(true, {
        postId: String(json.data.id),
        postUrl: `https://juejin.cn/editor/drafts/${json.data.id}`,
        draftOnly: true
      });
    }

    throw new Error(json.err_msg || 'Juejin draft creation API failed');
  }
}

// 3. WeChat / Weixin Adapter
// 3. WeChat / Weixin Adapter
class WechatAdapter extends CodeAdapter {
  constructor() {
    super('wechat');
    this.weixinMeta = null;
  }

  async getWechatParams(forceRefresh = false) {
    if (this.weixinMeta && !forceRefresh) {
      return this.weixinMeta;
    }

    const response = await this.fetch('https://mp.weixin.qq.com/', {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store'
    });
    const finalUrl = response.url;
    const html = await response.text();

    const tokenMatch = html.match(/data:\s*\{[\s\S]*?t:\s*["']([^"']+)["']/) || finalUrl.match(/token=(\d+)/);
    if (!tokenMatch) {
      throw new Error('请先登录微信公众号后台');
    }
    const token = tokenMatch[1];
    
    const ticketMatch = html.match(/ticket:\s*["']([^"']+)["']/);
    const userNameMatch = html.match(/user_name:\s*["']([^"']+)["']/);
    const timeMatch = html.match(/time:\s*["'](\d+)["']/);
    
    this.weixinMeta = {
      token,
      ticket: ticketMatch ? ticketMatch[1] : '',
      userName: userNameMatch ? userNameMatch[1] : '',
      svrTime: timeMatch ? timeMatch[1] : String(Math.floor(Date.now() / 1000))
    };

    return this.weixinMeta;
  }

  async uploadImage(blob, src) {
    const params = await this.getWechatParams();
    const formData = new FormData();
    const timestamp = Date.now();
    const fileName = `image_${timestamp}.jpg`;
    
    formData.append('type', blob.type || 'image/jpeg');
    formData.append('id', String(timestamp));
    formData.append('name', fileName);
    formData.append('size', String(blob.size));
    formData.append('file', blob, fileName);
    
    const seq = Date.now();
    const uploadUrl = `https://mp.weixin.qq.com/cgi-bin/filetransfer?action=upload_material&f=json&scene=8&writetype=doublewrite&groupid=1&ticket_id=${params.userName}&ticket=${params.ticket}&svr_time=${params.svrTime}&token=${params.token}&lang=zh_CN&seq=${seq}&t=${Math.random()}`;
    
    const res = await this.fetch(uploadUrl, {
      method: 'POST',
      body: formData
    });
    
    const json = await res.json();
    if (json.base_resp && json.base_resp.err_msg === 'ok' && json.cdn_url) {
      return { url: json.cdn_url };
    }
    throw new Error(json.base_resp ? json.base_resp.err_msg : '微信图片上传接口失败');
  }

  isLatexFormula(text) {
    if (/[\\^_{}]/.test(text)) return true;
    if (/[α-ωΑ-Ω]/.test(text)) return true;
    if (/[∑∏∫∂∇∞≠≤≥±×÷√]/.test(text)) return true;
    return false;
  }

  processLatex(content) {
    const LATEX_API = 'https://latex.codecogs.com/png.latex';

    content = content.replace(/\$\$([^$]+)\$\$/g, (match, latex) => {
      if (!this.isLatexFormula(latex)) return match;
      const encoded = encodeURIComponent(latex.trim());
      return `<p style="text-align: center;"><img src="${LATEX_API}?\\dpi{150}${encoded}" alt="formula" style="vertical-align: middle; max-width: 100%;"></p>`;
    });

    content = content.replace(/\$([^$]+)\$/g, (match, latex) => {
      if (!this.isLatexFormula(latex)) return match;
      const encoded = encodeURIComponent(latex.trim());
      return `<img src="${LATEX_API}?\\dpi{120}${encoded}" alt="formula" style="vertical-align: middle;">`;
    });

    return content;
  }

  stripExternalLinks(content) {
    return content.replace(
      /<a\s+[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (match, href, text) => {
        if (href && (
          href.includes('mp.weixin.qq.com') ||
          href.includes('weixin.qq.com') ||
          href.startsWith('#') ||
          href.startsWith('javascript:')
        )) {
          return match;
        }
        return text;
      }
    );
  }

  cleanTitle(title) {
    if (!title) return '';
    // 1. Remove HTML tags
    let clean = title.replace(/<[^>]+>/g, '');
    // 2. Remove markdown bold/italic/code decorations
    clean = clean.replace(/[\*\_\`]/g, '');
    // 3. Remove surrogate pair emojis (SMP plane)
    clean = clean.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '');
    // 4. Remove BMP emojis & technical symbols
    clean = clean.replace(/[\u2600-\u27BF]/g, '');
    clean = clean.replace(/[\u2300-\u23FF]/g, '');
    // 5. Remove symbols that WeChat often rejects
    clean = clean.replace(/[\/\\\|\"\']/g, '');
    return clean.replace(/\s+/g, ' ').trim();
  }

  async publish(article) {
    console.log('[NiceMD WeChat Sync] Starting WeChat publish with title:', article.title);
    
    // Clear session cache at publish start
    this.weixinMeta = null;
    let token;
    try {
      const params = await this.getWechatParams();
      token = params.token;
      console.log('[NiceMD WeChat Sync] Retrieved WeChat params. Token:', token, 'UserName:', params.userName);
    } catch (err) {
      console.error('[NiceMD WeChat Sync] Failed to retrieve WeChat params:', err.message);
      throw err;
    }

    let processedHtml = article.html || '';

    // If source is WeChat, bypass all preprocessing to retain native layout
    if (article.source && (article.source.platform === 'wechat' || article.source.platform === 'weixin')) {
      console.log('[NiceMD WeChat Sync] Source is WeChat, using raw HTML');
    } else {
      console.log('[NiceMD WeChat Sync] Pre-processing LaTeX and links');
      processedHtml = this.processLatex(processedHtml);
      processedHtml = this.stripExternalLinks(processedHtml);
      try {
        console.log('[NiceMD WeChat Sync] Processing images...');
        processedHtml = await this.processImages(
          processedHtml,
          (blob, src) => this.uploadImage(blob, src),
          { skipPatterns: ['mmbiz.qpic.cn', 'mmbiz.qlogo.cn'] }
        );
        console.log('[NiceMD WeChat Sync] Images processed successfully.');
      } catch (err) {
        console.warn('[NiceMD WeChat Sync] Image processing warning (continuing sync):', err.message);
      }
      
      // Wrap content inside a section with inline styles as Wechatsync does, ONLY if not already styled by NiceMD
      if (!processedHtml.includes('nice-md-wechat-wrapper') && !processedHtml.includes('id="nice"')) {
        processedHtml = `<section style="margin-left: 6px; margin-right: 6px; line-height: 1.75em;">${processedHtml}</section>`;
      }
    }

    let coverCdnUrl = '';
    if (article.cover) {
      coverCdnUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    const cleanedTitle = this.cleanTitle(article.title) || '无标题文章';
    console.log('[NiceMD WeChat Sync] Original title:', article.title, '-> Cleaned title:', cleanedTitle);

    // Prepare URLSearchParams body
    const params = new URLSearchParams();
    params.append('token', token);
    params.append('lang', 'zh_CN');
    params.append('f', 'json');
    params.append('ajax', '1');
    params.append('random', String(Math.random()));
    params.append('AppMsgId', '');
    params.append('count', '1');
    params.append('data_seq', '0');
    params.append('operate_from', 'Chrome');
    params.append('isnew', '0');
    params.append('title0', cleanedTitle);
    params.append('author0', '');
    params.append('writerid0', '0');
    params.append('fileid0', '');
    params.append('digest0', '');
    params.append('auto_gen_digest0', '1');
    params.append('content0', processedHtml);
    params.append('sourceurl0', '');
    params.append('need_open_comment0', '1');
    params.append('only_fans_can_comment0', '0');
    params.append('cdn_url0', coverCdnUrl || '');
    params.append('cdn_235_1_url0', coverCdnUrl || '');
    params.append('cdn_1_1_url0', coverCdnUrl || '');
    params.append('cdn_url_back0', coverCdnUrl || '');
    params.append('crop_list0', '');
    params.append('music_id0', '');
    params.append('video_id0', '');
    params.append('voteid0', '');
    params.append('voteismlt0', '');
    params.append('supervoteid0', '');
    params.append('cardid0', '');
    params.append('cardquantity0', '');
    params.append('cardlimit0', '');
    params.append('vid_type0', '');
    params.append('show_cover_pic0', coverCdnUrl ? '1' : '0');
    params.append('shortvideofileid0', '');
    params.append('copyright_type0', '0');
    params.append('releasefirst0', '');
    params.append('platform0', '');
    params.append('reprint_permit_type0', '');
    params.append('allow_reprint0', '');
    params.append('allow_reprint_modify0', '');
    params.append('original_article_type0', '');
    params.append('ori_white_list0', '');
    params.append('free_content0', '');
    params.append('fee0', '0');
    params.append('ad_id0', '');
    params.append('guide_words0', '');
    params.append('is_share_copyright0', '0');
    params.append('share_copyright_url0', '');
    params.append('source_article_type0', '');
    params.append('reprint_recommend_title0', '');
    params.append('reprint_recommend_content0', '');
    params.append('share_page_type0', '0');
    params.append('share_imageinfo0', '{"list":[]}');
    params.append('share_video_id0', '');
    params.append('dot0', '{}');
    params.append('share_voice_id0', '');
    params.append('insert_ad_mode0', '');
    params.append('categories_list0', '[]');
    params.append('ad_video_transition0', '');
    params.append('can_reward0', '0');
    params.append('related_video0', '');
    params.append('is_video_recommend0', '-1');

    console.log('[NiceMD WeChat Sync] Sending operate_appmsg request with content length:', processedHtml.length);

    let response;
    try {
      response = await this.fetch(`https://mp.weixin.qq.com/cgi-bin/operate_appmsg?t=ajax-response&sub=create&type=77&token=${token}&lang=zh_CN`, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });
    } catch (err) {
      console.error('[NiceMD WeChat Sync] Network fetch failed during operate_appmsg:', err.message);
      throw err;
    }

    const json = await response.json();
    console.log('[NiceMD WeChat Sync] operate_appmsg JSON response:', JSON.stringify(json));

    if (json.appMsgId) {
      console.log('[NiceMD WeChat Sync] Success! Created WeChat draft appMsgId:', json.appMsgId);
      return this.createResult(true, {
        postId: String(json.appMsgId),
        postUrl: `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&appmsgid=${json.appMsgId}&token=${token}&lang=zh_CN`,
        draftOnly: true
      });
    }

    const errMap = {
      '-6': '请输入验证码',
      '-8': '请输入验证码',
      '-1': '系统错误，请注意备份内容后重试',
      '-2': '参数错误，请注意备份内容后重试',
      '-5': '服务错误，请注意备份内容后重试',
      '-99': '内容超出字数，请调整',
      '-206': '服务负荷过大，请稍后重试',
      '200002': '参数错误，请注意备份内容后重试',
      '200003': '登录态超时，请重新登录',
      '412': '图文中含非法外链',
      '62752': '可能含有具备安全风险 of 链接，请检查',
      '64502': '你输入的微信号不存在',
      '64505': '发送预览失败，请稍后再试',
      '64506': '保存失败，链接不合法',
      '64507': '内容不能包含外部链接',
      '64562': '请勿插入非微信域名的链接',
      '64509': '正文中不能包含超过3个视频',
      '64515': '当前素材非最新内容，请重新打开并编辑',
      '64702': '标题超出64字长度限制',
      '64703': '摘要超出120字长度限制',
      '64705': '内容超出字数，请调整',
      '10806': '正文不能有违规内容，请重新编辑',
      '10807': '内容不能违反公众平台协议',
      '220001': '素材管理中的存储数量已达上限',
      '220002': '图片库已达到存储上限'
    };

    const ret = json.ret || (json.base_resp ? json.base_resp.ret : null);
    const errMsg = ret ? (errMap[String(ret)] || (json.base_resp ? json.base_resp.err_msg : null)) : null;
    const finalError = errMsg || json.err_msg || '微信草稿创建API失败';
    console.error('[NiceMD WeChat Sync] Save draft failed. WeChat returned error:', finalError);
    throw new Error(finalError);
  }
}

// 4. Cnblogs Adapter
class CnblogsAdapter extends CodeAdapter {
  constructor() {
    super('cnblogs');
  }

  async uploadImage(blob, src) {
    const xsrfToken = await this.getCookieValue('https://i.cnblogs.com', 'XSRF-TOKEN');
    if (!xsrfToken) {
      throw new Error('未登录博客园或无法提取 XSRF-TOKEN');
    }
    
    const formData = new FormData();
    formData.append('image', blob, 'image.png');
    formData.append('app', 'blog');
    formData.append('uploadType', 'Select');
    
    const uploadRes = await this.fetch('https://upload.cnblogs.com/v2/images/cors-upload', {
      method: 'POST',
      headers: {
        'x-xsrf-token': xsrfToken
      },
      body: formData
    });
    
    const res = await uploadRes.json();
    const imageUrl = res.data || res.url || res.imageUrl || res.src;
    if (!imageUrl) {
      throw new Error('博客园图片上传接口失败');
    }
    return { url: imageUrl };
  }

  async publish(article) {
    // 1. Trigger setting cookie
    const editRes = await this.fetch('https://i.cnblogs.com/posts/edit');
    const editHtml = await editRes.text().catch(() => '');

    // Allow set-cookie to settle in cookie jar
    await new Promise(resolve => setTimeout(resolve, 120));

    // 2. Read XSRF token precisely from the posts API endpoint URL
    let xsrfToken = await this.getCookieValue('https://i.cnblogs.com/api/posts', 'XSRF-TOKEN') ||
                    await this.getCookieValue('https://i.cnblogs.com/posts/edit', 'XSRF-TOKEN') ||
                    await this.getCookieValue('https://i.cnblogs.com', 'XSRF-TOKEN') ||
                    await this.getCookieValue('https://cnblogs.com', 'XSRF-TOKEN');

    if (!xsrfToken && editHtml) {
      const tokenMatch = editHtml.match(/name="__RequestVerificationToken"\s+value="([^"]+)"/) ||
                         editHtml.match(/"xsrfToken":\s*"([^"]+)"/) ||
                         editHtml.match(/"antiForgeryToken":\s*"([^"]+)"/) ||
                         editHtml.match(/XSRF-TOKEN=([^;"]+)/);
      if (tokenMatch) xsrfToken = tokenMatch[1];
    }

    if (!xsrfToken) {
      throw new Error('未登录博客园或无法提取 XSRF-TOKEN');
    }

    let processedMarkdown = article.markdown;
    try {
      processedMarkdown = await this.processImages(
        processedMarkdown,
        (blob, src) => this.uploadImage(blob, src),
        { skipPatterns: ['cnblogs.com', 'img2024.cnblogs.com', 'img2023.cnblogs.com'] }
      );
    } catch (err) {
      console.warn('[Cnblogs Publish] Image processing failed:', err.message);
    }

    let cnblogsCoverUrl = '';
    if (article.cover) {
      cnblogsCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    const body = {
      id: null,
      postType: 1, // 1: 随笔博客
      accessPermission: 0,
      title: article.title || '无标题',
      url: null,
      postBody: processedMarkdown || article.html || '',
      categoryIds: [],
      collectionIds: [],
      inSiteCandidate: false,
      inSiteHome: false,
      siteCategoryId: null,
      blogTeamIds: [],
      isPublished: false,
      displayOnHomePage: false,
      isAllowComments: true,
      includeInMainSyndication: true,
      isPinned: false,
      showBodyWhenPinned: false,
      isOnlyForRegisterUser: false,
      isUpdateDateAdded: false,
      entryName: null,
      description: '',
      featuredImage: cnblogsCoverUrl || null,
      tags: [],
      password: null,
      publishAt: null,
      datePublished: new Date().toISOString(),
      dateUpdated: null,
      isMarkdown: true,
      isDraft: true,
      autoDesc: '',
      changePostType: false,
      blogId: 0,
      author: null,
      removeScript: false,
      clientInfo: null,
      changeCreatedTime: false,
      canChangeCreatedTime: false,
      isContributeToImpressiveBugActivity: false,
      usingEditorId: 5,
      sourceUrl: null
    };

    const response = await this.fetch('https://i.cnblogs.com/api/posts', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-xsrf-token': xsrfToken,
        'x-requested-with': 'XMLHttpRequest'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      let errMsg = `博客园 API 返回 HTTP ${response.status}`;
      try {
        const errJson = JSON.parse(errText);
        if (errJson.message || errJson.errors || errJson.title) {
          errMsg += ` (${errJson.message || JSON.stringify(errJson.errors) || errJson.title})`;
        }
      } catch (e) {
        if (errText) errMsg += ` (${errText.slice(0, 120)})`;
      }
      throw new Error(errMsg);
    }

    const json = await response.json();
    if (json && json.id) {
      return this.createResult(true, {
        postId: String(json.id),
        postUrl: `https://i.cnblogs.com/articles/edit;postId=${json.id}`,
        draftOnly: true
      });
    }

    throw new Error('博客园草稿保存失败');
  }
}

// 5. Bilibili Adapter
class BilibiliAdapter extends CodeAdapter {
  constructor() {
    super('bilibili');
  }

  async publish(article) {
    const csrf = await this.getCookieValue('https://api.bilibili.com', 'bili_jct');
    if (!csrf) {
      throw new Error('未检测到 B站 Cookie bili_jct，请检查登录');
    }

    // Strip external links as requested by B站 flow rules
    const cleanHtml = article.html.replace(/href="([^"]+)"/gi, (match, url) => {
      if (url.includes('bilibili.com') || url.includes('hdslb.com')) return match;
      return 'href="javascript:void(0)"';
    });

    const params = new URLSearchParams();
    params.append('tid', '4');
    params.append('title', article.title);
    params.append('content', cleanHtml);
    params.append('csrf', csrf);
    params.append('save', '0');
    params.append('pgc_id', '0');

    const response = await this.fetch('https://api.bilibili.com/x/article/creative/draft/addupdate', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    const json = await response.json();
    if (json.code === 0 && json.data && json.data.aid) {
      return this.createResult(true, {
        postId: String(json.data.aid),
        postUrl: `https://member.bilibili.com/platform/upload/text/edit?aid=${json.data.aid}`,
        draftOnly: true
      });
    }

    throw new Error(json.message || 'B站草稿创建 API 失败');
  }
}

// 6. Oschina Adapter
class OschinaAdapter extends CodeAdapter {
  constructor() {
    super('oschina');
  }

  async publish(article) {
    const detailsRes = await this.fetch('https://apiv1.oschina.net/oschinapi/user/myDetails');
    const details = await detailsRes.json();
    if (!details.success || !details.result || !details.result.userId) {
      throw new Error('开源中国未登录');
    }
    const userId = details.result.userId;

    const body = {
      title: article.title,
      user: userId,
      content: article.markdown,
      contentType: 1, // 1 for Markdown
      catalog: 0,
      originUrl: '',
      privacy: true,
      disableComment: false
    };

    const response = await this.fetch('https://apiv1.oschina.net/oschinapi/api/draft/save_draft', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    const json = await response.json();
    if (json.success === true && json.result && json.result.id) {
      return this.createResult(true, {
        postId: String(json.result.id),
        postUrl: `https://my.oschina.net/u/${userId}/blog/write/draft/${json.result.id}`,
        draftOnly: true
      });
    }

    throw new Error('开源中国草稿 API 保存失败');
  }
}

// 7. Yuque Adapter
class YuqueAdapter extends CodeAdapter {
  constructor() {
    super('yuque');
  }

  async publish(article) {
    const ctoken = await this.getCookieValue('https://www.yuque.com', 'yuque_ctoken');
    if (!ctoken) {
      throw new Error('语雀未登录');
    }

    // Step 1: Get mine books (common_used first, fallback to personal user_books for fresh accounts)
    let bookId = null;
    try {
      const mineRes = await this.fetch('https://www.yuque.com/api/mine/common_used', {
        headers: { 'x-csrf-token': ctoken }
      });
      const mineJson = await mineRes.json();
      if (mineJson.data && Array.isArray(mineJson.data.books) && mineJson.data.books.length > 0) {
        bookId = mineJson.data.books[0].target_id || mineJson.data.books[0].id;
      }
    } catch (e) {}

    if (!bookId) {
      const booksRes = await this.fetch('https://www.yuque.com/api/mine/user_books?offset=0&limit=20', {
        headers: { 'x-csrf-token': ctoken }
      });
      const booksJson = await booksRes.json();
      const bookList = Array.isArray(booksJson.data) ? booksJson.data : (booksJson.data?.books || []);
      if (bookList.length > 0) {
        bookId = bookList[0].id || bookList[0].target_id;
      }
    }

    if (!bookId) {
      throw new Error('语雀知识库拉取失败，请先在语雀创建一个知识库');
    }

    // Step 2: Create blank doc
    const createRes = await this.fetch('https://www.yuque.com/api/docs', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': ctoken
      },
      body: JSON.stringify({
        title: article.title,
        type: 'Doc',
        format: 'lake',
        book_id: bookId,
        status: 0
      })
    });
    const createJson = await createRes.json();
    if (!createJson.data || !createJson.data.id) {
      throw new Error('语雀空草稿创建失败');
    }
    const postId = createJson.data.id;

    // Step 3: Convert markdown to lake
    const convertRes = await this.fetch('https://www.yuque.com/api/docs/convert', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': ctoken
      },
      body: JSON.stringify({
        from: 'markdown',
        to: 'lake',
        content: article.markdown
      })
    });
    const convertJson = await convertRes.json();
    if (!convertJson.data || !convertJson.data.content) {
      throw new Error('语雀 Markdown 内容转码失败');
    }
    const lakeContent = convertJson.data.content;

    // Step 4: Save content
    await this.fetch(`https://www.yuque.com/api/docs/${postId}/content`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': ctoken
      },
      body: JSON.stringify({
        format: 'lake',
        body_asl: lakeContent,
        body: `<div class='lake-content' typography='traditional'>${lakeContent}</div>`,
        body_html: `<div class='lake-content' typography='traditional'>${lakeContent}</div>`,
        draft_version: 0,
        sync_dynamic_data: false,
        save_type: 'auto',
        edit_type: 'Lake'
      })
    });

    return this.createResult(true, {
      postId: String(postId),
      postUrl: `https://www.yuque.com/go/doc/${postId}/edit`,
      draftOnly: true
    });
  }
}

// Helper pure JS MD5 calculation
function computeMd5(input) {
  let bytes;
  if (typeof input === 'string') {
    bytes = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else {
    bytes = new Uint8Array(input);
  }

  function toHex(array) {
    return Array.prototype.map.call(array, x => ('00' + x.toString(16)).slice(-2)).join('');
  }

  function md5cycle(x, k) {
    let a = x[0], b = x[1], c = x[2], d = x[3];
    a = ff(a, b, c, d, k[0], 7, -680876936);
    d = ff(d, a, b, c, k[1], 12, -389564586);
    c = ff(c, d, a, b, k[2], 17, 606105819);
    b = ff(b, c, d, a, k[3], 22, -1044525330);
    a = ff(a, b, c, d, k[4], 7, -176418897);
    d = ff(d, a, b, c, k[5], 12, 1200080426);
    c = ff(c, d, a, b, k[6], 17, -1473231341);
    b = ff(b, c, d, a, k[7], 22, -45705983);
    a = ff(a, b, c, d, k[8], 7, 1770035416);
    d = ff(d, a, b, c, k[9], 12, -1958414417);
    c = ff(c, d, a, b, k[10], 17, -42063);
    b = ff(b, c, d, a, k[11], 22, -1990404162);
    a = ff(a, b, c, d, k[12], 7, 1804603682);
    d = ff(d, a, b, c, k[13], 12, -40341101);
    c = ff(c, d, a, b, k[14], 17, -1502002290);
    b = ff(b, c, d, a, k[15], 22, 1236535329);

    a = gg(a, b, c, d, k[1], 5, -165796510);
    d = gg(d, a, b, c, k[6], 9, -1069501632);
    c = gg(c, d, a, b, k[11], 14, 643717713);
    b = gg(b, c, d, a, k[0], 20, -373897302);
    a = gg(a, b, c, d, k[5], 5, -701558691);
    d = gg(d, a, b, c, k[10], 9, 38016083);
    c = gg(c, d, a, b, k[15], 14, -660478335);
    b = gg(b, c, d, a, k[4], 20, -405537848);
    a = gg(a, b, c, d, k[9], 5, 568446438);
    d = gg(d, a, b, c, k[14], 9, -1019803690);
    c = gg(c, d, a, b, k[3], 14, -187363961);
    b = gg(b, c, d, a, k[8], 20, 1163531501);
    a = gg(a, b, c, d, k[13], 5, -1444681467);
    d = gg(d, a, b, c, k[2], 9, -51403784);
    c = gg(c, d, a, b, k[7], 14, 1735328473);
    b = gg(b, c, d, a, k[12], 20, -1926607734);

    a = hh(a, b, c, d, k[5], 4, -378558);
    d = hh(d, a, b, c, k[8], 11, -2022574463);
    c = hh(c, d, a, b, k[11], 16, 1839030562);
    b = hh(b, c, d, a, k[14], 23, -35309556);
    a = hh(a, b, c, d, k[1], 4, -1530992060);
    d = hh(d, a, b, c, k[4], 11, 1272893353);
    c = hh(c, d, a, b, k[7], 16, -155497632);
    b = hh(b, c, d, a, k[10], 23, -1094730640);
    a = hh(a, b, c, d, k[13], 4, 681279174);
    d = hh(d, a, b, c, k[0], 11, -358537222);
    c = hh(c, d, a, b, k[3], 16, -722521979);
    b = hh(b, c, d, a, k[6], 23, 76029189);
    a = hh(a, b, c, d, k[9], 4, -640364487);
    d = hh(d, a, b, c, k[12], 11, -421815835);
    c = hh(c, d, a, b, k[15], 16, 530742520);
    b = hh(b, c, d, a, k[2], 23, -995338651);

    a = ii(a, b, c, d, k[0], 6, -198630844);
    d = ii(d, a, b, c, k[7], 10, 1126891415);
    c = ii(c, d, a, b, k[14], 15, -1416354905);
    b = ii(b, c, d, a, k[5], 21, -57434055);
    a = ii(a, b, c, d, k[12], 6, 1700485571);
    d = ii(d, a, b, c, k[3], 10, -1894986606);
    c = ii(c, d, a, b, k[10], 15, -1051523);
    b = ii(b, c, d, a, k[1], 21, -2054922799);
    a = ii(a, b, c, d, k[8], 6, 1873313359);
    d = ii(d, a, b, c, k[15], 10, -30611744);
    c = ii(c, d, a, b, k[6], 15, -1560198380);
    b = ii(b, c, d, a, k[13], 21, 1309151649);
    a = ii(a, b, c, d, k[4], 6, -145523070);
    d = ii(d, a, b, c, k[11], 10, -1120210379);
    c = ii(c, d, a, b, k[2], 15, 718787259);
    b = ii(b, c, d, a, k[9], 21, -343485551);

    x[0] = add32(a, x[0]);
    x[1] = add32(b, x[1]);
    x[2] = add32(c, x[2]);
    x[3] = add32(d, x[3]);
  }

  function cmn(q, a, b, x, s, t) {
    a = add32(add32(a, q), add32(x, t));
    return add32((a << s) | (a >>> (32 - s)), b);
  }
  function ff(a, b, c, d, x, s, t) { return cmn((b & c) | ((~b) & d), a, b, x, s, t); }
  function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & (~d)), a, b, x, s, t); }
  function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
  function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | (~d)), a, b, x, s, t); }
  function add32(a, b) { return (a + b) & 0xFFFFFFFF; }

  const n = bytes.length;
  let state = [1732584193, -271733879, -1732584194, 271733878];
  let i;
  for (i = 64; i <= n; i += 64) {
    let k = [];
    for (let j = 0; j < 16; j++) {
      k[j] = bytes[i - 64 + j * 4] | (bytes[i - 64 + j * 4 + 1] << 8) | (bytes[i - 64 + j * 4 + 2] << 16) | (bytes[i - 64 + j * 4 + 3] << 24);
    }
    md5cycle(state, k);
  }
  let tail = bytes.subarray(i - 64);
  let k = new Array(16).fill(0);
  for (let j = 0; j < tail.length; j++) {
    k[j >> 2] |= tail[j] << ((j % 4) << 3);
  }
  k[tail.length >> 2] |= 0x80 << ((tail.length % 4) << 3);
  if (tail.length > 55) {
    md5cycle(state, k);
    k.fill(0);
  }
  k[14] = (n * 8) & 0xFFFFFFFF;
  k[15] = Math.floor((n * 8) / 0x100000000);
  md5cycle(state, k);

  const res = new Uint8Array(16);
  for (let j = 0; j < 16; j++) {
    res[j] = (state[j >> 2] >> ((j % 4) << 3)) & 0xFF;
  }
  return toHex(res);
}

// 9. Zhihu Adapter
class ZhihuAdapter extends CodeAdapter {
  constructor() {
    super('zhihu');
  }

  async getXsrfToken() {
    const xsrf = await this.getCookieValue('https://www.zhihu.com', '_xsrf') ||
                 await this.getCookieValue('https://zhuanlan.zhihu.com', '_xsrf');
    return xsrf || '';
  }

  async hmacSha1Base64(key, message) {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(key),
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
    return btoa(String.fromCharCode(...new Uint8Array(sig)));
  }

  async uploadImage(blob, src) {
    const xsrf = await this.getXsrfToken();

    // 1. 优先尝试知乎远程 URL 快速同步（如果是 http/https 链接）
    if (src && typeof src === 'string' && src.startsWith('http') && !src.includes('data:')) {
      try {
        const urlRes = await this.fetch('https://zhuanlan.zhihu.com/api/uploaded_images', {
          method: 'POST',
          headers: {
            'x-requested-with': 'fetch',
            'content-type': 'application/x-www-form-urlencoded',
            ...(xsrf ? { 'x-xsrftoken': xsrf, 'x-xsrf-token': xsrf } : {})
          },
          body: new URLSearchParams({
            url: src,
            source: 'article'
          })
        });
        const urlData = await urlRes.json().catch(() => null);
        if (urlData && (urlData.src || urlData.url)) {
          const finalUrl = urlData.src || urlData.url;
          console.log('[NiceMD Zhihu] Image uploaded via URL sync successfully:', finalUrl);
          return { url: finalUrl };
        }
      } catch (e) {
        console.warn('[NiceMD Zhihu] URL upload failed, proceeding with binary upload:', e.message);
      }
    }

    // 2. 二进制 MD5 签名与 OSS 协议上传
    const buffer = await blob.arrayBuffer();
    const imageHash = computeMd5(buffer);

    console.log('[NiceMD Zhihu] Requesting image upload token for hash:', imageHash);
    const jsonHeaders = {
      'content-type': 'application/json',
      'x-requested-with': 'fetch'
    };
    if (xsrf) {
      jsonHeaders['x-xsrftoken'] = xsrf;
      jsonHeaders['x-xsrf-token'] = xsrf;
    }

    try {
      const tokenRes = await this.fetch('https://api.zhihu.com/images', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          image_hash: imageHash,
          source: 'article'
        })
      });

      const tokenData = await tokenRes.json();
      console.log('[NiceMD Zhihu] Upload token response:', tokenData);

      const uploadFile = tokenData.upload_file;
      if (uploadFile) {
        // A. 图片已在知乎 CDN 缓存命中
        if (uploadFile.state === 1) {
          let objectKey = uploadFile.object_key;
          if (!objectKey && uploadFile.image_id) {
            try {
              const detailRes = await this.fetch(`https://api.zhihu.com/images/${uploadFile.image_id}`, { headers: jsonHeaders });
              const detailData = await detailRes.json();
              objectKey = detailData.original_hash || detailData.object_key;
            } catch (e) {}
          }
          const finalUrl = `https://pic4.zhimg.com/${objectKey || imageHash}`;
          return { url: finalUrl };
        }

        // B. 上传至知乎阿里云 OSS
        if (tokenData.upload_token) {
          const token = tokenData.upload_token;
          const objectKey = uploadFile.object_key;
          const contentType = blob.type || 'image/jpeg';
          const ossDate = new Date().toUTCString();
          const ossHeaders = {
            'x-oss-date': ossDate,
            'x-oss-security-token': token.access_token,
            'x-oss-user-agent': 'aliyun-sdk-js/6.8.0'
          };
          const canonicalizedOSSHeaders = Object.keys(ossHeaders)
            .sort()
            .map(k => `${k}:${ossHeaders[k]}`)
            .join('\n');
          const canonicalizedResource = `/zhihu-pics/${objectKey}`;
          const stringToSign = `PUT\n\n${contentType}\n${ossDate}\n${canonicalizedOSSHeaders}\n${canonicalizedResource}`;
          
          const sig = await this.hmacSha1Base64(token.access_key, stringToSign);
          const auth = `OSS ${token.access_id}:${sig}`;

          await this.fetch(`https://zhihu-pics-upload.zhimg.com/${objectKey}`, {
            method: 'PUT',
            headers: {
              'Content-Type': contentType,
              'Authorization': auth,
              'x-oss-date': ossDate,
              'x-oss-security-token': token.access_token,
              'x-oss-user-agent': 'aliyun-sdk-js/6.8.0'
            },
            body: blob
          });

          const finalUrl = `https://pic4.zhimg.com/${objectKey}`;
          console.log('[NiceMD Zhihu] Image uploaded to OSS successfully:', finalUrl);
          return { url: finalUrl };
        }
      }
    } catch (e) {
      console.warn('[NiceMD Zhihu] API image upload warning, falling back to multipart form upload:', e.message);
    }

    // 3. 兜底回退：知乎标准 Multipart FormData 上传（注意：不得携带 content-type: application/json）
    const ext = (src && typeof src === 'string' && src.split('.').pop()?.toLowerCase()?.split('?')[0]) || 'jpg';
    const validExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext) ? ext : 'jpg';
    const formData = new FormData();
    formData.append('picture', blob, `cover_${Date.now()}.${validExt}`);
    formData.append('source', 'article');

    const formHeaders = {
      'x-requested-with': 'fetch'
    };
    if (xsrf) {
      formHeaders['x-xsrftoken'] = xsrf;
      formHeaders['x-xsrf-token'] = xsrf;
    }

    const res = await this.fetch('https://zhuanlan.zhihu.com/api/uploaded_images', {
      method: 'POST',
      headers: formHeaders,
      body: formData
    });
    const json = await res.json().catch(() => null);
    if (json && (json.src || json.url)) {
      return { url: json.src || json.url };
    }
    throw new Error('知乎图片上传失败');
  }

  async publish(article) {
    const xsrf = await this.getXsrfToken();
    const headers = {
      'content-type': 'application/json',
      'x-requested-with': 'fetch'
    };
    if (xsrf) {
      headers['x-xsrftoken'] = xsrf;
      headers['x-xsrf-token'] = xsrf;
    }

    const createRes = await this.fetch('https://zhuanlan.zhihu.com/api/articles/drafts', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        title: article.title,
        content: '',
        delta_time: 0
      })
    });

    const createJson = await createRes.json();
    if (!createJson || !createJson.id) {
      throw new Error('知乎草稿创建失败，请确认是否已在浏览器中登录知乎');
    }
    const draftId = createJson.id;

    let content = article.html || '';
    try {
      content = await this.processImages(
        content,
        (blob, src) => this.uploadImage(blob, src),
        { skipPatterns: ['zhimg.com', 'zhihu.com'] }
      );
    } catch (e) {
      console.warn('[Zhihu Publish] Image processing failed:', e.message);
    }

    // 知乎专属 Draft.js 内容净化与格式适配（去除 style 样式、规范化 figure 与 table）
    content = this.transformZhihuHtml(content);

    let zhihuCoverUrl = '';
    if (article.cover) {
      zhihuCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    if (zhihuCoverUrl) {
      const coverFigure = `<figure data-size="normal"><img src="${zhihuCoverUrl}" class="origin_image zh-lightbox-thumb" data-original="${zhihuCoverUrl}"/></figure>`;
      if (!content.includes(zhihuCoverUrl)) {
        content = coverFigure + content;
      }
    }

    const patchBody = {
      title: article.title,
      content: content
    };
    if (zhihuCoverUrl) {
      patchBody.titleImage = zhihuCoverUrl;
      patchBody.title_image = zhihuCoverUrl;
      patchBody.image_url = zhihuCoverUrl;
      patchBody.cover = zhihuCoverUrl;
      patchBody.title_image_url = zhihuCoverUrl;
    }

    const updateRes = await this.fetch(`https://zhuanlan.zhihu.com/api/articles/${draftId}/draft`, {
      method: 'PATCH',
      headers: headers,
      body: JSON.stringify(patchBody)
    });

    const updateJson = await updateRes.json().catch(() => null);
    if (updateRes.ok || (updateJson && (updateJson.id || updateJson.title))) {
      return this.createResult(true, {
        postId: String(draftId),
        postUrl: `https://zhuanlan.zhihu.com/p/${draftId}/edit`,
        draftOnly: true
      });
    }

    throw new Error('知乎保存草稿内容失败');
  }

  /**
   * 知乎内容转换 - 适配 Draft.js 编辑器格式，避免嵌套 <p>、块间换行、空段落与非法包裹导致行距/段距过大
   */
  transformZhihuHtml(html) {
    if (!html) return '';
    let result = html;

    // 1. 去除 style 与 script 标签
    result = result.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    result = result.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');

    // 2. 若输入来自微信排版 HTML，先剥离代码块外层容器与 Mac 三点装饰头，再还原标题/分割线
    result = result.replace(
      /<section\b[^>]*data-code-block=["']true["'][^>]*>[\s\S]*?(<pre\b[\s\S]*?<\/pre>)[\s\S]*?<\/section>/gi,
      '$1'
    );
    result = result.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '');
    result = result.replace(
      /<section\b[^>]*data-heading=["'](h[1-6])["'][^>]*>([\s\S]*?)<\/section>/gi,
      '<$1>$2</$1>'
    );
    result = result.replace(
      /<section\b[^>]*border-top\s*:[^>]*>\s*<\/section>/gi,
      '<hr/>'
    );

    // 3. 保护并规范化 <pre> 代码块（确保代码块内换行不受后续压缩影响）
    const preBlocks = [];
    result = result.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi, (_match, preAttrs, preInner) => {
      const preLangMatch = preAttrs.match(/\b(?:lang|data-lang)=["']([^"']+)["']/i);
      const codeLangMatch = preInner.match(/<code\b[^>]*class=["'][^"']*\blanguage-([a-z0-9_+-]+)/i);
      const rawLang = (preLangMatch && preLangMatch[1]) || (codeLangMatch && codeLangMatch[1]) || 'text';
      const lang = rawLang.trim().toLowerCase() || 'text';

      let codeContent = preInner
        .replace(/^[\s]*<code\b[^>]*>/i, '')
        .replace(/<\/code>[\s]*$/i, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(?:span|div|p|section)\b[^>]*>/gi, '');
      codeContent = codeContent.replace(/^\r?\n/, '').replace(/\r?\n$/, '');

      const idx = preBlocks.push(`<pre lang="${lang}">${codeContent}</pre>`) - 1;
      return `__ZHIHU_PRE_${idx}__`;
    });

    // 4. 解构并重构 table 为知乎专属结构
    result = result.replace(/<figure[^>]*>\s*(<table[\s\S]*?<\/table>)\s*<\/figure>/gi, '$1');
    result = result.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_match, tableContent) => {
      const theadMatch = tableContent.match(/<thead[^>]*>([\s\S]*?)<\/thead>/i);
      const tbodyMatch = tableContent.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
      let headerRows = '';
      let bodyRows = '';
      if (theadMatch) {
        headerRows = theadMatch[1].replace(/<td([^>]*)>/gi, '<th$1>').replace(/<\/td>/gi, '</th>');
      }
      if (tbodyMatch) {
        bodyRows = tbodyMatch[1];
      } else {
        bodyRows = tableContent.replace(/<thead[^>]*>[\s\S]*?<\/thead>/gi, '').replace(/<\/?tbody[^>]*>/gi, '');
      }
      if (!theadMatch) {
        const firstRowMatch = bodyRows.match(/<tr[^>]*>([\s\S]*?)<\/tr>/i);
        if (firstRowMatch && /<th[^>]*>/i.test(firstRowMatch[1]) && !/<td[^>]*>/i.test(firstRowMatch[1])) {
          headerRows = firstRowMatch[0];
          bodyRows = bodyRows.replace(firstRowMatch[0], '');
        }
      }
      const cleanRows = `${headerRows}${bodyRows}`
        .replace(/<(t[dh])\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, cellTag, cellInner) => {
          const flat = cellInner
            .replace(/<\/p>\s*<p\b[^>]*>/gi, '<br/>')
            .replace(/<\/?p\b[^>]*>/gi, '')
            .trim();
          return `<${cellTag}>${flat}</${cellTag}>`;
        });
      return `<table data-draft-node="block" data-draft-type="table" data-size="normal" data-row-style="normal"><tbody>${cleanRows}</tbody></table>`;
    });

    // 5. 剔除内联 style 与非知乎 data-* 属性（保留 data-draft* / data-size / data-row-style / data-original）
    result = result.replace(/\s*style=(?:"[^"]*"|'[^']*')/gi, '');
    result = result.replace(/\s*data-(?!draft|size|row-style|original)[a-z0-9-]+=(?:"[^"]*"|'[^']*')/gi, '');

    // 6. 安全拆解 <section> 与 <div>（从内到外：包含块级元素时直接解包，不再盲目替换成 <p> 造成嵌套 <p><p>）
    const hasBlockChildRe = /<(?:p|h[1-6]|ul|ol|li|blockquote|table|figure|hr)\b|__ZHIHU_PRE_\d+__/i;
    let prev;
    let guard = 0;
    do {
      prev = result;
      result = result.replace(/<(section|div)\b[^>]*>((?:(?!<(?:section|div)\b)[\s\S])*?)<\/\1>/gi, (_m, _tag, inner) => {
        const trimmed = inner.trim();
        if (!trimmed) return '';
        if (hasBlockChildRe.test(trimmed)) {
          return trimmed;
        }
        return `<p>${trimmed}</p>`;
      });
      guard++;
    } while (result !== prev && guard < 12);
    result = result.replace(/<\/?(?:section|div)\b[^>]*>/gi, '');

    // 7. 清理 <li> / <blockquote> / <h1-6> 内部的 <p> 嵌套（避免知乎 Draft.js 额外叠加段落间距）
    result = result.replace(/<li\b[^>]*>((?:(?!<li\b|<ul\b|<ol\b)[\s\S])*?)<\/li>/gi, (_m, inner) => {
      const flat = inner
        .replace(/<\/p>\s*<p\b[^>]*>/gi, '<br/>')
        .replace(/<\/?p\b[^>]*>/gi, '')
        .trim();
      return flat ? `<li>${flat}</li>` : '';
    });
    // 含嵌套子列表的 <li>：仅解包首层文本的 <p>
    result = result.replace(/<li\b[^>]*>\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*(?=<ul\b|<ol\b|<\/li>)/gi, '<li>$1');

    result = result.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner) => {
      const flat = inner
        .replace(/<\/p>\s*<p\b[^>]*>/gi, '<br/>')
        .replace(/<\/?p\b[^>]*>/gi, '')
        .replace(/^(?:\s|<br\s*\/?>)+|(?:\s|<br\s*\/?>)+$/gi, '')
        .trim();
      return flat ? `<blockquote>${flat}</blockquote>` : '';
    });

    result = result.replace(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, hTag, inner) => {
      const flat = inner
        .replace(/<\/p>\s*<p\b[^>]*>/gi, ' ')
        .replace(/<\/?p\b[^>]*>/gi, '')
        .trim();
      return flat ? `<${hTag}>${flat}</${hTag}>` : '';
    });

    // 8. 规范化图片为顶层 <figure>（严禁把 <figure> 留在 <p> 内部，避免浏览器/Draft.js 拆出上下空段）
    result = result.replace(/<figure\b[^>]*>\s*(<img\b[^>]+>)\s*<\/figure>/gi, '$1');
    result = result.replace(/<img\b([^>]*\bsrc=["'][^"']+["'][^>]*?)\s*\/?>/gi, '<figure data-size="normal"><img$1/></figure>');
    result = result.replace(/<p\b[^>]*>\s*(<figure\b[\s\S]*?<\/figure>)\s*<\/p>/gi, '$1');
    result = result.replace(/<p\b[^>]*>([\s\S]*?<figure\b[\s\S]*?<\/figure>[\s\S]*?)<\/p>/gi, (_m, inner) => {
      return inner
        .split(/(<figure\b[\s\S]*?<\/figure>)/gi)
        .map((part) => {
          const t = part.trim();
          if (!t) return '';
          if (/^<figure\b/i.test(t)) return t;
          const cleaned = t.replace(/^(?:\s|<br\s*\/?>)+|(?:\s|<br\s*\/?>)+$/gi, '');
          return cleaned ? `<p>${cleaned}</p>` : '';
        })
        .join('');
    });

    // 9. 清理空 <span>、多余 <br>、空段落，以及块级标签之间的换行/空白（防止 Draft.js 解析出多余空行）
    result = result.replace(/<span\b[^>]*>\s*<\/span>/gi, '');
    result = result.replace(/(<(?:p|li|blockquote|h[1-6])\b[^>]*>)(?:\s|<br\s*\/?>)+/gi, '$1');
    result = result.replace(/(?:\s|<br\s*\/?>)+(<\/(?:p|li|blockquote|h[1-6])>)/gi, '$1');
    result = result.replace(/(?:<br\s*\/?>\s*){2,}/gi, '<br/>');
    result = result.replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;|&#8203;|\u200B|\uFEFF|<br\s*\/?>)*<\/p>/gi, '');

    const blockTags = 'p|h[1-6]|ul|ol|li|blockquote|figure|figcaption|table|thead|tbody|tr|th|td|hr|pre';
    result = result.replace(new RegExp(`(<\\/(?:${blockTags})>)\\s+(<)`, 'gi'), '$1$2');
    result = result.replace(new RegExp(`(>)\\s+(<(?:${blockTags})\\b|__ZHIHU_PRE_\\d+__)`, 'gi'), '$1$2');
    result = result.replace(/(__ZHIHU_PRE_\d+__)\s+(<)/gi, '$1$2');
    result = result.replace(/\r?\n+/g, ' ');
    result = result.replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;|&#8203;|\u200B|\uFEFF|<br\s*\/?>)*<\/p>/gi, '');

    // 10. 还原受保护的 <pre> 代码块
    result = result.replace(/__ZHIHU_PRE_(\d+)__/g, (_m, idx) => preBlocks[Number(idx)] || '');

    return result.trim();
  }
}

// 10. Weibo Adapter
class WeiboAdapter extends CodeAdapter {
  constructor() {
    super('weibo');
  }

  async getUserConfig() {
    const res = await this.fetch('https://card.weibo.com/article/v5/editor');
    const html = await res.text();
    const configMatch = html.match(/config:\s*JSON\.parse\('(.+?)'\)/);
    if (!configMatch) return null;
    try {
      const configJson = configMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
      const config = JSON.parse(configJson);
      return config.uid ? { uid: String(config.uid), nick: config.nick || '' } : null;
    } catch (e) {
      return null;
    }
  }

  async uploadImage(blob, src) {
    const formData = new FormData();
    formData.append('pic', blob, 'image.jpg');
    const res = await this.fetch('https://card.weibo.com/article/v5/aj/editor/draft/uploadimage', {
      method: 'POST',
      body: formData
    });
    const json = await res.json();
    if (json.code === '100000' && json.data && (json.data.url || json.data.pic)) {
      return { url: json.data.url || json.data.pic };
    }
    return { url: '' };
  }

  async publish(article) {
    const content = article.html || article.markdown || '';
    const rawTitle = (article.title || '').trim();
    const weiboTitle = rawTitle.length > 32 ? rawTitle.slice(0, 32) : rawTitle;
    let weiboCoverUrl = '';
    let draftId = '';

    try {
      const config = await this.getUserConfig();
      if (config && config.uid) {
        if (article.cover) {
          weiboCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
        }

        const reqId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        const createRes = await this.fetch(`https://card.weibo.com/article/v5/aj/editor/draft/create?uid=${config.uid}&_rid=${reqId}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            'accept': 'application/json, text/plain, */*',
            'SN-REQID': reqId
          },
          body: new URLSearchParams({
            title: weiboTitle,
            content,
            cover: weiboCoverUrl || '',
            summary: ''
          }).toString()
        });

        const createJson = await createRes.json().catch(() => null);
        if (createJson && createJson.code === '100000' && createJson.data && createJson.data.id) {
          draftId = String(createJson.data.id);
          const saveReqId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
          const saveRes = await this.fetch(`https://card.weibo.com/article/v5/aj/editor/draft/save?uid=${config.uid}&_rid=${saveReqId}`, {
            method: 'POST',
            headers: {
              'content-type': 'application/x-www-form-urlencoded',
              'accept': 'application/json, text/plain, */*',
              'SN-REQID': saveReqId
            },
            body: new URLSearchParams({
              id: draftId,
              title: weiboTitle,
              content,
              cover: weiboCoverUrl || '',
              summary: '',
              save_type: '1'
            }).toString()
          });
          const saveJson = await saveRes.json().catch(() => null);
          // Even when server draft save succeeds, keep requiresTabFill: true so content-automation.js
          // verifies title & cover actually rendered in the v5 editor (skipping fields already present)
          if (saveJson && saveJson.code === '100000') {
            return this.createResult(true, {
              postId: draftId,
              postUrl: `https://card.weibo.com/article/v5/editor?id=${draftId}`,
              draftOnly: true,
              requiresTabFill: true,
              title: weiboTitle,
              markdown: article.markdown || '',
              html: content,
              cover: weiboCoverUrl || article.cover || ''
            });
          }
        }
      }
    } catch (e) {
      console.warn('[Weibo Publish] Direct draft save skipped/failed, falling back to tab automation:', e.message);
    }

    return this.createResult(true, {
      postId: draftId || undefined,
      postUrl: draftId
        ? `https://card.weibo.com/article/v5/editor?id=${draftId}`
        : 'https://card.weibo.com/article/v5/editor',
      draftOnly: true,
      requiresTabFill: true,
      title: weiboTitle,
      markdown: article.markdown || '',
      html: content,
      cover: weiboCoverUrl || article.cover || ''
    });
  }
}

// 11. Baijiahao Adapter
class BaijiahaoAdapter extends CodeAdapter {
  constructor() {
    super('baijiahao');
  }

  async fetchAuthToken() {
    const res = await this.fetch('https://baijiahao.baidu.com/builder/rc/edit');
    const html = await res.text();
    const match = html.match(/window\.__BJH__INIT__AUTH__\s*=\s*['"]([^'"]+)['"]/);
    if (!match) throw new Error('登录失效，请重新登录百家号');
    return match[1];
  }

  async publish(article) {
    const content = article.html || article.markdown || '';

    try {
      const token = await this.fetchAuthToken();
      const res = await this.fetch('https://baijiahao.baidu.com/pcui/article/save?callback=bjhdraft', {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'token': token
        },
        body: new URLSearchParams({
          title: article.title,
          content: content,
          feed_cat: '1',
          len: String(content.length),
          activity_list: JSON.stringify([{ id: 408, is_checked: 0 }]),
          source_reprinted_allow: '0',
          original_status: '0',
          original_handler_status: '1',
          isBeautify: 'false',
          subtitle: '',
          bjhtopic_id: '',
          bjhtopic_info: '',
          type: 'news'
        }).toString()
      });

      const text = await res.text();
      const jsonMatch = text.match(/bjhdraft\((.*)\)/);
      if (jsonMatch) {
        try {
          const json = JSON.parse(jsonMatch[1]);
          if (json.errno === 0 && json.data && json.data.article_id) {
            return this.createResult(true, {
              postId: String(json.data.article_id),
              postUrl: `https://baijiahao.baidu.com/builder/rc/edit?type=news&article_id=${json.data.article_id}`,
              draftOnly: true
            });
          }
        } catch (e) {}
      }
    } catch (e) {
      console.warn('[Baijiahao Publish] Direct draft save skipped/failed, falling back to tab automation:', e.message);
    }

    return this.createResult(true, {
      postUrl: 'https://baijiahao.baidu.com/builder/rc/edit?type=news',
      draftOnly: true,
      requiresTabFill: true,
      title: article.title || '',
      markdown: article.markdown || '',
      html: content,
      cover: article.cover || ''
    });
  }
}

// 12. Segmentfault Adapter
class SegmentfaultAdapter extends CodeAdapter {
  constructor() {
    super('segmentfault');
  }

  async getSessionToken() {
    try {
      // 1. Check direct cookies (token, PHPSESSID, SHARESESSID)
      const tokenCookie = await this.getCookieValue('https://segmentfault.com', 'token') ||
                          await this.getCookieValue('https://segmentfault.com', 'PHPSESSID') ||
                          await this.getCookieValue('https://segmentfault.com', 'SHARESESSID') ||
                          await this.getCookieValue('segmentfault.com', 'token') ||
                          await this.getCookieValue('segmentfault.com', 'PHPSESSID') ||
                          await this.getCookieValue('segmentfault.com', 'SHARESESSID');

      // 2. Fetch /write page to inspect inline Token
      const res = await this.fetch('https://segmentfault.com/write');
      const html = await res.text().catch(() => '');
      
      const tokenMatch = html.match(/serverData":\s*\{\s*"Token"\s*:\s*"([^"]+)"/) ||
                         html.match(/"Token"\s*:\s*"([^"]+)"/) ||
                         html.match(/"token"\s*:\s*"([^"]+)"/);
      if (tokenMatch) return tokenMatch[1];

      // 3. Match window.g_initialProps
      const markStr = 'window.g_initialProps = ';
      const authIndex = html.indexOf(markStr);
      if (authIndex !== -1) {
        const scriptEndIndex = html.indexOf('</script>', authIndex);
        if (scriptEndIndex !== -1) {
          let jsonStr = html.substring(authIndex + markStr.length, scriptEndIndex).trim();
          if (jsonStr.endsWith(';')) jsonStr = jsonStr.slice(0, -1).trim();
          try {
            const config = JSON.parse(jsonStr);
            const token = config?.global?.sessionInfo?.key || config?.Token || config?.token;
            if (token) return token;
          } catch (e) {}
        }
      }

      if (tokenCookie) return tokenCookie;

      // 4. Fallback: check user settings page
      const settingsRes = await this.fetch('https://segmentfault.com/user/settings');
      const settingsHtml = await settingsRes.text().catch(() => '');
      const settingsTokenMatch = settingsHtml.match(/"Token"\s*:\s*"([^"]+)"/) || 
                                 settingsHtml.match(/"token"\s*:\s*"([^"]+)"/);
      if (settingsTokenMatch) return settingsTokenMatch[1];
    } catch (err) {
      console.warn('[NiceMD Segmentfault] Failed to fetch session token:', err.message);
    }
    return '';
  }

  async uploadImage(blob, src) {
    const token = await this.getSessionToken();
    const formData = new FormData();
    const ext = (src && typeof src === 'string' && src.split('.').pop()?.toLowerCase()?.split('?')[0]) || 'png';
    const validExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext) ? ext : 'png';
    formData.append('image', blob, `cover_${Date.now()}.${validExt}`);

    const headers = {
      'accept': 'application/json, text/plain, */*'
    };
    if (token) {
      headers['token'] = token;
      headers['authorization'] = `Bearer ${token}`;
    }

    const response = await this.fetch('https://segmentfault.com/gateway/image', {
      method: 'POST',
      headers: headers,
      body: formData
    });

    const res = await response.json();
    console.log('[NiceMD Segmentfault] Image upload response:', res);

    let imageKey = null;
    if (Array.isArray(res)) {
      if (res[0] === 1) throw new Error(res[1] || '思否图片上传失败');
      
      // 思否返回格式为 [0, 附件ID(如388), 图片短标识(如"bVdqh07")]
      // 必须优先提取有效字符串短码 res[2]，而非数字 ID res[1]
      if (res[2] && typeof res[2] === 'string' && res[2].trim()) {
        imageKey = res[2].trim();
      } else if (res[1] && typeof res[1] === 'string' && (res[1].startsWith('/img') || res[1].startsWith('bV') || res[1].startsWith('http') || isNaN(Number(res[1])))) {
        imageKey = res[1].trim();
      } else if (res[2]) {
        imageKey = String(res[2]).trim();
      } else if (res[1]) {
        imageKey = String(res[1]).trim();
      }
    } else if (res && typeof res === 'object') {
      // 必须优先使用 res.url ("/img/bVdqh07")，而非包含分片数字子目录的 res.result full cdn 链接
      imageKey = res.url || res.path || res.result || res.data || res.src;
    }
    
    if (!imageKey) {
      throw new Error('思否图片上传失败: ' + JSON.stringify(res));
    }

    let imageUrl = imageKey;
    if (!imageUrl.startsWith('http') && !imageUrl.startsWith('/')) {
      imageUrl = `/img/${imageUrl}`;
    }
    return { url: imageUrl, key: imageKey };
  }

  async publish(article) {
    const token = await this.getSessionToken();

    let content = article.markdown || article.html || '';
    try {
      content = await this.processImages(content, (blob, src) => this.uploadImage(blob, src));
    } catch (err) {
      console.warn('[NiceMD Segmentfault] Image process warning:', err.message);
    }

    let sfCoverUrl = '';
    if (article.cover) {
      sfCoverUrl = await this.uploadCover(article.cover, (blob, src) => this.uploadImage(blob, src));
    }

    let cleanCover = sfCoverUrl || '';
    if (cleanCover) {
      // 优先精准提取 bV 标识
      const bVMatch = cleanCover.match(/\/(?:img\/)?(bV[a-zA-Z0-9_-]+)/);
      if (bVMatch) {
        cleanCover = `/img/${bVMatch[1]}`;
      } else if (cleanCover.startsWith('/img/')) {
        cleanCover = cleanCover;
      } else if (!cleanCover.startsWith('http') && !cleanCover.startsWith('/')) {
        cleanCover = `/img/${cleanCover}`;
      }
    }

    const postData = {
      title: article.title,
      tags: [],
      text: content,
      object_id: '',
      type: 'article',
      cover: cleanCover || sfCoverUrl || '',
      cover_url: cleanCover || sfCoverUrl || '',
      cover_img: cleanCover || sfCoverUrl || '',
      cover_image: cleanCover || sfCoverUrl || '',
      bg_img: cleanCover || sfCoverUrl || '',
      background: cleanCover || sfCoverUrl || '',
      image: cleanCover || sfCoverUrl || '',
      banner: cleanCover || sfCoverUrl || ''
    };

    const headers = {
      'content-type': 'application/json',
      'accept': 'application/json, text/plain, */*'
    };
    if (token) {
      headers['token'] = token;
      headers['authorization'] = `Bearer ${token}`;
    }

    const res = await this.fetch('https://segmentfault.com/gateway/draft', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(postData)
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error('思否草稿保存接口异常: ' + text);
    }

    // Handle array response: [0, { id: "123" }] or [0, "123"] or [1, "error"]
    let draftId = null;
    if (Array.isArray(json)) {
      if (json[0] === 1) throw new Error(json[1] || '思否草稿保存失败');
      const data = json[1];
      draftId = data?.id || (typeof data === 'string' || typeof data === 'number' ? data : null);
    } else if (json && (json.id || json.data?.id)) {
      draftId = json.id || json.data?.id || (typeof json.data === 'string' ? json.data : null);
    }

    if (draftId) {
      if (cleanCover) {
        try {
          await this.fetch(`https://segmentfault.com/gateway/draft/${draftId}`, {
            method: 'PUT',
            headers: headers,
            body: JSON.stringify({
              id: draftId,
              title: article.title,
              tags: [],
              text: content,
              type: 'article',
              cover: cleanCover,
              cover_url: cleanCover,
              cover_img: cleanCover,
              cover_image: cleanCover,
              image: cleanCover,
              bg_img: cleanCover,
              background: cleanCover,
              banner: cleanCover
            })
          });
          console.log('[NiceMD Segmentfault] Draft PUT with cover successful:', cleanCover);
        } catch (e) {
          console.warn('[NiceMD Segmentfault] Draft PUT update warning:', e.message);
        }
      }
      return this.createResult(true, {
        postId: String(draftId),
        postUrl: `https://segmentfault.com/write?draftId=${draftId}`,
        draftOnly: true
      });
    }

    throw new Error(json.message || json.msg || '思否草稿保存失败');
  }
}

// 13. 51CTO Adapter
class Cto51Adapter extends CodeAdapter {
  constructor() {
    super('51cto');
  }

  async publish(article) {
    const pageRes = await this.fetch('https://blog.51cto.com/blogger/publish');
    const html = await pageRes.text();
    const csrfMatch = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/);
    const csrf = csrfMatch ? csrfMatch[1] : '';

    const res = await this.fetch('https://blog.51cto.com/save/draft', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'x-csrf-token': csrf,
        'x-requested-with': 'XMLHttpRequest'
      },
      body: new URLSearchParams({
        title: article.title,
        content: article.markdown,
        is_original: '1',
        pid: ''
      }).toString()
    });

    const json = await res.json();
    if (json.code === 0 && json.data && json.data.blog_id) {
      return this.createResult(true, {
        postId: String(json.data.blog_id),
        postUrl: `https://blog.51cto.com/blogger/publish?blog_id=${json.data.blog_id}`,
        draftOnly: true
      });
    }

    throw new Error(json.msg || '51CTO 草稿保存失败');
  }
}

class ImoocAdapter extends CodeAdapter {
  constructor() {
    super('imooc');
  }

  async uploadImage(blob, src) {
    const filename = `${Date.now()}.jpg`;
    const formData = new FormData();
    formData.append('photo', blob, filename);
    formData.append('type', blob.type || 'image/jpeg');
    formData.append('id', 'WU_FILE_0');
    formData.append('name', filename);
    formData.append('lastModifiedDate', new Date().toString());
    formData.append('size', String(blob.size));

    const response = await this.fetch('https://www.imooc.com/article/ajaxuploadimg', {
      method: 'POST',
      body: formData
    });

    const res = await response.json();
    if (res.result !== 0) {
      throw new Error(res.msg || '慕课网图片上传失败');
    }

    let imgUrl = res.data.imgpath;
    if (imgUrl && imgUrl.startsWith('//')) {
      imgUrl = 'https:' + imgUrl;
    }
    return { url: imgUrl };
  }

  async publish(article) {
    let content = article.markdown || article.html || '';
    try {
      content = await this.processImages(content, (blob, src) => this.uploadImage(blob, src));
    } catch (err) {
      console.warn('[NiceMD Imooc] Image process warning:', err.message);
    }

    const res = await this.fetch('https://www.imooc.com/article/savedraft', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'x-requested-with': 'XMLHttpRequest'
      },
      body: new URLSearchParams({
        editor: '0',       // 0: 强制指定 Markdown 模式，标题与正文完全统一在 Markdown 编辑器中
        draft_id: '0',
        title: article.title,
        content: content
      }).toString()
    });

    const json = await res.json();
    const draftId = json.data && (typeof json.data === 'object' ? json.data.id : json.data);
    if (draftId) {
      return this.createResult(true, {
        postId: String(draftId),
        postUrl: `https://www.imooc.com/article/publish?id=${draftId}`,
        draftOnly: true
      });
    }

    throw new Error(json.msg || '慕课网草稿保存失败');
  }
}

// 15. Douban Adapter
class DoubanAdapter extends CodeAdapter {
  constructor() {
    super('douban');
  }

  static makeBlockKey(index) {
    return `em${(index + 1).toString(36).padStart(3, '0')}`;
  }

  static parseInlineFormatting(rawLine, entityMap, nextEntityKeyRef) {
    const inlineStyleRanges = [];
    const entityRanges = [];
    let out = '';
    let i = 0;
    const len = rawLine.length;

    while (i < len) {
      // Inline link: [label](url)
      if (rawLine[i] === '[') {
        const closeBracket = rawLine.indexOf(']', i + 1);
        if (closeBracket > i + 1 && rawLine[closeBracket + 1] === '(') {
          const closeParen = rawLine.indexOf(')', closeBracket + 2);
          if (closeParen > closeBracket + 2) {
            const label = rawLine.slice(i + 1, closeBracket);
            const href = rawLine.slice(closeBracket + 2, closeParen).trim();
            if (/^https?:\/\//i.test(href)) {
              const offset = out.length;
              out += label;
              const key = nextEntityKeyRef.value++;
              entityMap[String(key)] = {
                type: 'LINK',
                mutability: 'MUTABLE',
                data: { url: href, href }
              };
              entityRanges.push({ offset, length: label.length, key });
              i = closeParen + 1;
              continue;
            }
          }
        }
      }

      // Bold: **text** or __text__
      if ((rawLine[i] === '*' && rawLine[i + 1] === '*') || (rawLine[i] === '_' && rawLine[i + 1] === '_')) {
        const marker = rawLine.slice(i, i + 2);
        const end = rawLine.indexOf(marker, i + 2);
        if (end > i + 2) {
          const inner = rawLine.slice(i + 2, end);
          const offset = out.length;
          out += inner;
          inlineStyleRanges.push({ offset, length: inner.length, style: 'BOLD' });
          i = end + 2;
          continue;
        }
      }

      // Inline code: `code`
      if (rawLine[i] === '`') {
        const end = rawLine.indexOf('`', i + 1);
        if (end > i + 1) {
          const inner = rawLine.slice(i + 1, end);
          const offset = out.length;
          out += inner;
          inlineStyleRanges.push({ offset, length: inner.length, style: 'CODE' });
          i = end + 1;
          continue;
        }
      }

      // Italic: *text* (avoid matching list bullets or stray spaces)
      if (rawLine[i] === '*' && rawLine[i + 1] !== '*' && rawLine[i + 1] !== ' ') {
        const end = rawLine.indexOf('*', i + 1);
        if (end > i + 1 && rawLine[end - 1] !== ' ') {
          const inner = rawLine.slice(i + 1, end);
          const offset = out.length;
          out += inner;
          inlineStyleRanges.push({ offset, length: inner.length, style: 'ITALIC' });
          i = end + 1;
          continue;
        }
      }

      out += rawLine[i];
      i++;
    }

    return { text: out, inlineStyleRanges, entityRanges };
  }

  static buildDraftState(markdown, html, imageMetaMap = new Map()) {
    const blocks = [];
    const entityMap = {};
    const nextEntityKeyRef = { value: 0 };

    const pushBlock = (type, text, inlineStyleRanges = [], entityRanges = [], data = {}) => {
      blocks.push({
        key: DoubanAdapter.makeBlockKey(blocks.length),
        text,
        type,
        depth: 0,
        inlineStyleRanges,
        entityRanges,
        data
      });
    };

    let sourceMd = String(markdown || '').replace(/\r\n/g, '\n').trim();
    if (!sourceMd && html) {
      sourceMd = String(html)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|blockquote|pre)>/gi, '\n\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .trim();
    }

    const lines = sourceMd.split('\n');
    let inCodeFence = false;
    let codeLines = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();

      if (/^```/.test(trimmed)) {
        if (!inCodeFence) {
          inCodeFence = true;
          codeLines = [];
        } else {
          inCodeFence = false;
          pushBlock('code-block', codeLines.join('\n'));
          codeLines = [];
        }
        continue;
      }

      if (inCodeFence) {
        codeLines.push(line);
        continue;
      }

      if (!trimmed) continue;

      // Standalone markdown image ![alt](src)
      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)$/);
      if (imgMatch) {
        const alt = (imgMatch[1] || '').trim();
        const src = imgMatch[2].trim();
        const uploaded = imageMetaMap.get(src);
        if (uploaded && uploaded.url) {
          const entityKey = nextEntityKeyRef.value++;
          entityMap[String(entityKey)] = {
            type: 'IMAGE',
            mutability: 'IMMUTABLE',
            data: {
              src: uploaded.url,
              url: uploaded.url,
              thumb: uploaded.thumb || uploaded.url,
              rawsrc: uploaded.url,
              id: String(uploaded.id || ''),
              width: uploaded.width || 0,
              height: uploaded.height || 0,
              file_name: uploaded.file_name || '',
              file_size: uploaded.file_size || 0,
              caption: alt
            }
          };
          pushBlock('atomic', ' ', [], [{ offset: 0, length: 1, key: entityKey }]);
        } else if (alt) {
          pushBlock('unstyled', alt);
        }
        continue;
      }

      // Horizontal rule
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        pushBlock('unstyled', '────────');
        continue;
      }

      // Headings
      const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const type = level === 1 ? 'header-one' : (level === 2 ? 'header-two' : 'header-three');
        const parsed = DoubanAdapter.parseInlineFormatting(headingMatch[2].trim(), entityMap, nextEntityKeyRef);
        pushBlock(type, parsed.text, parsed.inlineStyleRanges, parsed.entityRanges);
        continue;
      }

      // Blockquote
      const quoteMatch = trimmed.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        const parsed = DoubanAdapter.parseInlineFormatting(quoteMatch[1].trim(), entityMap, nextEntityKeyRef);
        pushBlock('blockquote', parsed.text, parsed.inlineStyleRanges, parsed.entityRanges);
        continue;
      }

      // Unordered list
      const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
      if (ulMatch) {
        const parsed = DoubanAdapter.parseInlineFormatting(ulMatch[1].trim(), entityMap, nextEntityKeyRef);
        pushBlock('unordered-list-item', parsed.text, parsed.inlineStyleRanges, parsed.entityRanges);
        continue;
      }

      // Ordered list
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        const parsed = DoubanAdapter.parseInlineFormatting(olMatch[1].trim(), entityMap, nextEntityKeyRef);
        pushBlock('ordered-list-item', parsed.text, parsed.inlineStyleRanges, parsed.entityRanges);
        continue;
      }

      // Normal paragraph
      const parsed = DoubanAdapter.parseInlineFormatting(trimmed, entityMap, nextEntityKeyRef);
      pushBlock('unstyled', parsed.text, parsed.inlineStyleRanges, parsed.entityRanges);
    }

    if (inCodeFence && codeLines.length > 0) {
      pushBlock('code-block', codeLines.join('\n'));
    }

    if (blocks.length === 0) {
      pushBlock('unstyled', '');
    }

    return { blocks, entityMap };
  }

  static extractCreatePageTokens(pageHtml, pageUrl = '') {
    const html = String(pageHtml || '');
    const urlStr = String(pageUrl || '');
    const noteIdMatch =
      html.match(/<input[^>]+name=["']note_id["'][^>]+value=["'](\d+)["']/i) ||
      html.match(/<input[^>]+value=["'](\d+)["'][^>]+name=["']note_id["']/i) ||
      html.match(/_NOTE_ID\s*=\s*['"]?(\d+)['"]?/i) ||
      html.match(/["']?note_id["']?\s*:\s*['"]?(\d+)['"]?/i) ||
      urlStr.match(/\/note\/(\d+)\/edit/i);

    const ckMatch =
      html.match(/<input[^>]+name=["']ck["'][^>]+value=["']([^"']+)["']/i) ||
      html.match(/<input[^>]+value=["']([^"']+)["'][^>]+name=["']ck["']/i) ||
      html.match(/["']?ck["']?\s*:\s*["']([^"']+)["']/i) ||
      html.match(/\bck\s*=\s*["']([A-Za-z0-9_-]{3,32})["']/i);

    const authTokenMatch =
      html.match(/["']?siteCookie["']?\s*:\s*\{[^}]*["']?value["']?\s*:\s*["']([^"']+)["']/i) ||
      html.match(/siteCookie[^}]*value\s*:\s*["']([^"']+)["']/i) ||
      html.match(/["']?upload_auth_token["']?\s*:\s*["']([^"']+)["']/i) ||
      html.match(/upload_auth_token\s*[:=]\s*["']([^"']+)["']/i);

    return {
      noteId: noteIdMatch ? noteIdMatch[1] : '',
      ck: ckMatch ? ckMatch[1] : '',
      uploadAuthToken: authTokenMatch ? authTokenMatch[1] : ''
    };
  }

  async getDoubanCkFallback() {
    try {
      if (typeof chrome !== 'undefined' && chrome.cookies && chrome.cookies.get) {
        const cookie = await chrome.cookies.get({ url: 'https://www.douban.com', name: 'ck' });
        if (cookie && cookie.value) {
          return String(cookie.value).replace(/^"|"$/g, '');
        }
      }
    } catch (e) {}
    return '';
  }

  async uploadDoubanPhoto(blob, noteId, ck, uploadAuthToken) {
    const mime = (blob && blob.type) || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : (mime.includes('gif') ? 'gif' : (mime.includes('webp') ? 'webp' : 'jpg'));
    const formData = new FormData();
    formData.append('note_id', String(noteId));
    formData.append('ck', String(ck));
    formData.append('upload_auth_token', String(uploadAuthToken));
    formData.append('image_file', blob, `easymd_${Date.now()}.${ext}`);

    const res = await this.fetch('https://www.douban.com/j/note/add_photo', {
      method: 'POST',
      headers: {
        'x-requested-with': 'XMLHttpRequest'
      },
      body: formData
    });
    if (!res.ok) throw new Error(`Douban photo upload HTTP ${res.status}`);
    const json = await res.json();
    const photo = json && (json.photo || json);
    if (photo && photo.url) {
      return {
        id: String(photo.id || ''),
        url: photo.url,
        thumb: photo.thumb || photo.url,
        width: Number(photo.width || 0),
        height: Number(photo.height || 0),
        file_name: photo.file_name || '',
        file_size: Number(photo.file_size || 0)
      };
    }
    throw new Error(json?.msg || json?.error || 'Douban photo upload returned no url');
  }

  async publish(article) {
    const title = String(article?.title || '').trim();
    const markdown = String(article?.markdown || '');
    const html = String(article?.html || '');
    const cover = String(article?.cover || '');

    try {
      const createRes = await this.fetch('https://www.douban.com/note/create', {
        method: 'GET',
        headers: {
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });

      const finalCreateUrl = String(createRes?.url || '');
      const isLoginRedirect = /accounts\.douban\.com|\/login/i.test(finalCreateUrl);

      if (createRes.ok && !isLoginRedirect) {
        const createHtml = await createRes.text();
        const tokens = DoubanAdapter.extractCreatePageTokens(createHtml, finalCreateUrl);
        const noteId = tokens.noteId;
        const ck = tokens.ck || (await this.getDoubanCkFallback());
        const uploadAuthToken = tokens.uploadAuthToken;

        if (noteId && ck) {
          const imageMetaMap = new Map();
          if (uploadAuthToken) {
            const mdImages = this.parseMarkdownImages(markdown);
            const seenUrls = new Set();
            for (const item of mdImages) {
              const src = item && item.src ? item.src.trim() : '';
              if (!src || seenUrls.has(src)) continue;
              seenUrls.add(src);
              try {
                const blob = await this.downloadImage(src);
                const uploaded = await this.uploadDoubanPhoto(blob, noteId, ck, uploadAuthToken);
                imageMetaMap.set(src, uploaded);
              } catch (imgErr) {
                console.warn('[NiceMD douban] Image upload skipped:', src.slice(0, 80), imgErr?.message);
              }
            }
          }

          const draftState = DoubanAdapter.buildDraftState(markdown, html, imageMetaMap);
          const form = new URLSearchParams();
          form.set('is_rich', '1');
          form.set('note_id', String(noteId));
          form.set('note_title', title);
          form.set('note_text', JSON.stringify(draftState));
          form.set('introduction', '');
          form.set('note_privacy', 'P');
          form.set('cannot_reply', '');
          form.set('author_tags', '');
          form.set('accept_donation', '');
          form.set('donation_notice', '');
          form.set('is_original', '');
          form.set('ck', ck);

          const saveRes = await this.fetch('https://www.douban.com/j/note/autosave', {
            method: 'POST',
            headers: {
              'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
              'x-requested-with': 'XMLHttpRequest'
            },
            body: form.toString()
          });

          if (saveRes.ok) {
            const saveText = await saveRes.text();
            let saveJson = null;
            try { saveJson = JSON.parse(saveText); } catch (e) {}
            const isExplicitError = Boolean(
              !saveJson ||
              typeof saveJson !== 'object' ||
              (saveJson.r !== undefined && Number(saveJson.r) !== 0) ||
              saveJson.error ||
              (typeof saveJson.msg === 'string' && /fail|error|登录|权限|非法/i.test(saveJson.msg))
            );
            const isConfirmedSuccess = Boolean(
              !isExplicitError && (
                saveJson.r === 0 ||
                saveJson.r === '0' ||
                Boolean(saveJson.url) ||
                Boolean(saveJson.note_id)
              )
            );
            if (isConfirmedSuccess) {
              // 豆瓣 /j/note/autosave 会将草稿存入「草稿箱」，但直接打开 /note/create 仍会分配空白新草稿；
              // 因此返回 requiresTabFill: true，由扩展直接打开 /note/create 并自动填充可视编辑区（若已回填则自动跳过不重复）
              return this.createResult(true, {
                postId: String(noteId),
                postUrl: 'https://www.douban.com/note/create',
                draftOnly: true,
                requiresTabFill: true,
                title,
                markdown,
                html,
                cover
              });
            }
            console.warn('[NiceMD douban] Autosave rejected response:', saveText.slice(0, 200));
          }
        }
      }
    } catch (err) {
      console.warn('[NiceMD douban] Server draft autosave failed, falling back to tab fill:', err?.message || err);
    }

    // Fallback: open /note/create with requiresTabFill so content-automation.js fills Draft.js editor
    return this.createResult(true, {
      postUrl: 'https://www.douban.com/note/create',
      draftOnly: true,
      requiresTabFill: true,
      title,
      markdown,
      html,
      cover
    });
  }
}

// 16. Sohu Adapter
class SohuAdapter extends CodeAdapter {
  constructor() {
    super('sohu');
  }

  static generateDeviceId() {
    const chars = '0123456789abcdef';
    let out = '';
    for (let i = 0; i < 32; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  async getSohuAuthHeaders() {
    const headers = {};
    try {
      if (typeof chrome !== 'undefined' && chrome.cookies && chrome.cookies.get) {
        const [tokenCookie, cvCookie] = await Promise.all([
          chrome.cookies.get({ url: 'https://mp.sohu.com', name: 'mpToken' }).catch(() => null),
          chrome.cookies.get({ url: 'https://mp.sohu.com', name: 'mp-cv' }).catch(() => null)
        ]);
        if (tokenCookie && tokenCookie.value) {
          headers['mpToken'] = String(tokenCookie.value).replace(/^"|"$/g, '');
        }
        if (cvCookie && cvCookie.value) {
          headers['mp-cv'] = String(cvCookie.value).replace(/^"|"$/g, '');
        }
      }
    } catch (e) {}
    return headers;
  }

  async getSohuSpCm(deviceId) {
    try {
      if (typeof chrome !== 'undefined' && chrome.cookies && chrome.cookies.get) {
        const cookie = await chrome.cookies.get({ url: 'https://mp.sohu.com', name: 'mp-cv' });
        if (cookie && cookie.value) {
          return String(cookie.value).replace(/^"|"$/g, '');
        }
      }
    } catch (e) {}
    return `100-${Date.now()}-${deviceId}`;
  }

  async uploadSohuImage(src, accountId) {
    const blob = await this.downloadImage(src);
    const mime = (blob && blob.type) || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : (mime.includes('gif') ? 'gif' : (mime.includes('webp') ? 'webp' : 'jpg'));
    const formData = new FormData();
    formData.append('file', blob, `easymd_${Date.now()}.${ext}`);
    formData.append('accountId', String(accountId));

    const res = await this.fetch(`https://mp.sohu.com/commons/front/outerUpload/image/file?accountId=${encodeURIComponent(String(accountId))}`, {
      method: 'POST',
      body: formData
    });
    if (!res.ok) throw new Error(`Sohu image upload HTTP ${res.status}`);
    const json = await res.json();
    if (json && json.url) {
      return String(json.url);
    }
    throw new Error(json?.msg || 'Sohu image upload returned no url');
  }

  async publish(article) {
    const title = String(article?.title || '').trim();
    const markdown = String(article?.markdown || '');
    const html = String(article?.html || '');
    const cover = String(article?.cover || '');

    try {
      const authHeaders = await this.getSohuAuthHeaders();
      let account = null;
      const accountUrls = [
        `https://mp.sohu.com/mpbp/bp/account/list?_=${Date.now()}`,
        `https://mp.sohu.com/mpbp/bp/account/listV2?_=${Date.now()}`
      ];
      for (const accUrl of accountUrls) {
        try {
          const listRes = await this.fetch(accUrl, {
            headers: {
              'x-requested-with': 'XMLHttpRequest',
              ...authHeaders
            }
          });
          if (!listRes.ok) continue;
          const listJson = await listRes.json().catch(() => null);
          const groups = listJson?.data?.data || (Array.isArray(listJson?.data) ? listJson.data : []);
          if (Array.isArray(groups)) {
            for (const g of groups) {
              const firstAcc = g?.accounts?.[0] || (g && g.id ? g : null);
              if (firstAcc && firstAcc.id) {
                account = firstAcc;
                break;
              }
            }
          }
          if (account) break;
        } catch (e) {}
      }

      if (account && account.id) {
        let contentHtml = html || (markdown ? `<p>${markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>` : '');
        // Upload external images to Sohu CDN (skip already-hosted Sohu images)
        const imgUrls = Array.from(new Set(
          (contentHtml.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/gi) || [])
            .map((tag) => {
              const m = tag.match(/src=["'](https?:\/\/[^"']+)["']/i);
              return m ? m[1] : '';
            })
            .filter((u) => u && !/(?:sohu\.com|itc\.cn)/i.test(u))
        ));
        for (const src of imgUrls) {
          try {
            const uploadedUrl = await this.uploadSohuImage(src, account.id);
            if (uploadedUrl) {
              contentHtml = contentHtml.split(src).join(uploadedUrl);
            }
          } catch (imgErr) {
            console.warn('[NiceMD sohu] Image upload skipped:', src.slice(0, 80), imgErr?.message);
          }
        }

        let uploadedCover = '';
        if (cover) {
          if (/(?:sohu\.com|itc\.cn)/i.test(cover)) {
            uploadedCover = cover;
          } else {
            try {
              uploadedCover = await this.uploadSohuImage(cover, account.id);
            } catch (coverErr) {
              console.warn('[NiceMD sohu] Cover upload skipped:', coverErr?.message);
            }
          }
        }

        const deviceId = SohuAdapter.generateDeviceId();
        const spCm = await this.getSohuSpCm(deviceId);
        const postData = {
          title,
          brief: '',
          content: contentHtml,
          channelId: 24,
          categoryId: -1,
          id: 0,
          userColumnId: 0,
          columnNewsIds: [],
          businessCode: 0,
          declareOriginal: false,
          cover: uploadedCover,
          topicIds: [],
          isAd: 0,
          userLabels: '[]',
          reprint: false,
          customTags: '',
          infoResource: 0,
          sourceUrl: '',
          visibleToLoginedUsers: 0,
          attrIds: [],
          auto: true,
          accountId: Number(account.id)
        };

        const res = await this.fetch(`https://mp.sohu.com/mpbp/bp/news/v4/news/draft/v2?accountId=${encodeURIComponent(String(account.id))}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-requested-with': 'XMLHttpRequest',
            'dv-id': deviceId,
            'sp-cm': spCm,
            ...authHeaders
          },
          body: JSON.stringify(postData)
        });

        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && json.success && json.data) {
            const postId = String(json.data);
            return this.createResult(true, {
              postId,
              postUrl: `https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?spm=smmp.articlelist.0.0&contentStatus=2&id=${encodeURIComponent(postId)}`,
              draftOnly: true,
              requiresTabFill: false
            });
          }
        }
      }
    } catch (err) {
      console.warn('[NiceMD sohu] Direct v4 API save failed, falling back to v4 addmoment editor:', err?.message || err);
    }

    return this.createResult(true, {
      postUrl: 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addmoment',
      draftOnly: true,
      requiresTabFill: true,
      title,
      markdown,
      html,
      cover
    });
  }
}

// 17. Xueqiu Adapter
class XueqiuAdapter extends CodeAdapter {
  constructor() {
    super('xueqiu');
  }

  async publish(article) {
    const res = await this.fetch('https://mp.xueqiu.com/v2/articles/draft', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        title: article.title,
        text: article.markdown,
        anonymous: 0
      })
    });

    const json = await res.json();
    if (json && (json.id || json.draft_id)) {
      const draftId = json.draft_id || json.id;
      return this.createResult(true, {
        postId: String(draftId),
        postUrl: `https://mp.xueqiu.com/writeV2?draft_id=${draftId}`,
        draftOnly: true
      });
    }

    throw new Error(json.error_description || '雪球草稿创建失败');
  }
}

// 18. Woshipm Adapter
class WoshipmAdapter extends CodeAdapter {
  constructor() {
    super('woshipm');
  }

  async publish(article) {
    const res = await this.fetch('https://www.woshipm.com/api/content/article/draft', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        title: article.title,
        content: article.html || article.markdown,
        type: 'article'
      })
    });

    const json = await res.json();
    if (json.code === 200 && json.data && json.data.id) {
      return this.createResult(true, {
        postId: String(json.data.id),
        postUrl: `https://www.woshipm.com/writing?id=${json.data.id}`,
        draftOnly: true
      });
    }

    throw new Error(json.message || '人人都是产品经理草稿保存失败');
  }
}

// 19. Eastmoney Adapter
class EastmoneyAdapter extends CodeAdapter {
  constructor() {
    super('eastmoney');
  }

  async publish(article) {
    const title = (article.title || '').trim().slice(0, 64);
    const html = article.html || '';
    const markdown = article.markdown || '';
    const cover = article.cover || '';

    // 东方财富新版长文编辑器地址（旧 /NewWrite/Article 已 404）
    return this.createResult(true, {
      postUrl: 'https://mp.eastmoney.com/collect/pc_article/index.html#/',
      draftOnly: true,
      requiresTabFill: true,
      title,
      markdown,
      html,
      cover
    });
  }
}

// 20. Jianshu Adapter
class JianshuAdapter extends CodeAdapter {
  constructor() {
    super('jianshu');
  }

  normalizeJianshuImageUrl(rawUrl, key, format) {
    let url = (rawUrl || '').trim();
    if (!url && key) {
      url = `https://upload-images.jianshu.io/${String(key).replace(/^\/+/, '')}`;
    }
    if (!url) return '';
    if (url.startsWith('//')) {
      url = `https:${url}`;
    } else if (!/^https?:\/\//i.test(url)) {
      url = `https://upload-images.jianshu.io/${url.replace(/^\/+/, '')}`;
    }
    if (!url.includes('?')) {
      const fmt = (format || '').toLowerCase();
      if (fmt === 'gif') {
        url += '?imageMogr2/auto-orient/strip';
      } else if (fmt === 'webp') {
        url += '?imageMogr2/auto-orient/strip%7CimageView2/2/w/1240/format/jpg';
      } else {
        url += '?imageMogr2/auto-orient/strip%7CimageView2/2/w/1240';
      }
    }
    return url;
  }

  async uploadImage(blob, src = 'image.png') {
    let ext = 'png';
    if (typeof src === 'string' && !src.startsWith('data:')) {
      const urlExt = src.split(/[?#]/)[0].split('.').pop()?.toLowerCase();
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(urlExt)) {
        ext = urlExt === 'jpeg' ? 'jpg' : urlExt;
      }
    }
    if (blob && blob.type) {
      const mimeExt = blob.type.split('/')[1]?.toLowerCase()?.split(';')[0];
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(mimeExt)) {
        ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
      }
    }
    const filename = `nicemd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;

    // 1. Get Qiniu upload token & key from Jianshu
    const tokenRes = await this.fetch(`https://www.jianshu.com/upload_images/token.json?filename=${encodeURIComponent(filename)}`, {
      method: 'GET',
      headers: {
        'accept': 'application/json'
      }
    });
    if (!tokenRes.ok) {
      throw new Error(`简书获取上传凭证失败: HTTP ${tokenRes.status}`);
    }
    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenData || !tokenData.token || !tokenData.key) {
      throw new Error(tokenData?.error || '简书未返回有效上传凭证 (token/key)');
    }

    // 2. Upload binary image to Qiniu (upload.qiniup.com) with x:protocol=https
    const formData = new FormData();
    formData.append('token', tokenData.token);
    formData.append('key', tokenData.key);
    formData.append('file', blob, filename);
    formData.append('x:protocol', 'https');

    const uploadRes = await fetch('https://upload.qiniup.com', {
      method: 'POST',
      credentials: 'omit',
      body: formData
    });
    if (!uploadRes.ok) {
      throw new Error(`简书图床上传失败: HTTP ${uploadRes.status}`);
    }
    const uploadJson = await uploadRes.json().catch(() => ({}));
    const finalUrl = this.normalizeJianshuImageUrl(
      uploadJson.url || uploadJson.src,
      uploadJson.key || tokenData.key,
      uploadJson.format || ext
    );
    if (!finalUrl) {
      throw new Error('简书图床未返回有效图片地址');
    }
    return { url: finalUrl };
  }

  async fetchImageViaServer(src) {
    if (!src || !/^https?:\/\//i.test(src)) return '';
    try {
      const res = await this.fetch('https://www.jianshu.com/upload_images/fetch', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'accept': 'application/json'
        },
        body: JSON.stringify({ url: src })
      });
      if (!res.ok) return '';
      const json = await res.json().catch(() => null);
      if (json && (json.url || json.key)) {
        return this.normalizeJianshuImageUrl(json.url, json.key, json.format);
      }
    } catch (e) {}
    return '';
  }

  async convertJianshuImages(content) {
    if (!content) return content;
    const skipPatterns = ['upload-images.jianshu.io', 'upload.jianshu.io'];
    // First try standard download + Qiniu upload
    let converted = await this.processImages(
      content,
      (blob, src) => this.uploadImage(blob, src),
      { skipPatterns }
    );

    // Fallback: for any remaining external image URLs (e.g. anti-hotlink 403), try Jianshu's server-side /upload_images/fetch
    const remainingMd = this.parseMarkdownImages(converted).filter(
      m => /^https?:\/\//i.test(m.src) && !skipPatterns.some(p => m.src.includes(p))
    );
    const cache = new Map();
    for (const item of remainingMd) {
      let fetchedUrl = cache.get(item.src);
      if (fetchedUrl === undefined) {
        fetchedUrl = await this.fetchImageViaServer(item.src);
        cache.set(item.src, fetchedUrl || '');
      }
      if (fetchedUrl) {
        converted = converted.replace(item.full, `![${item.alt || ''}](${fetchedUrl})`);
      }
    }
    return converted;
  }

  async publish(article) {
    const nbRes = await this.fetch('https://www.jianshu.com/author/notebooks', {
      headers: { 'accept': 'application/json' }
    });
    const notebooks = await nbRes.json().catch(() => null);
    if (!Array.isArray(notebooks) || notebooks.length === 0) {
      throw new Error('未检测到简书文集，请确认登录');
    }
    const notebookId = notebooks[0].id;

    // 1. Convert external & data-URI images to Jianshu CDN (upload-images.jianshu.io)
    let markdown = article.markdown || '';
    if (markdown) {
      try {
        markdown = await this.convertJianshuImages(markdown);
      } catch (err) {
        console.warn('[Jianshu Publish] Image conversion warning:', err.message);
      }
    }

    const createRes = await this.fetch('https://www.jianshu.com/author/notes', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json'
      },
      body: JSON.stringify({
        notebook_id: String(notebookId),
        title: article.title,
        at_bottom: false
      })
    });
    const note = await createRes.json().catch(() => null);
    if (!note || !note.id) throw new Error('简书创建文章失败');

    const putRes = await this.fetch(`https://www.jianshu.com/author/notes/${note.id}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json'
      },
      body: JSON.stringify({
        id: note.id,
        title: article.title,
        content: markdown,
        autosave_control: 1
      })
    });
    if (!putRes.ok) {
      throw new Error(`简书保存文章内容失败: HTTP ${putRes.status}`);
    }

    return this.createResult(true, {
      postId: String(note.id),
      postUrl: `https://www.jianshu.com/writer#/notebooks/${notebookId}/notes/${note.id}`,
      draftOnly: true,
      markdown
    });
  }
}

// 21. Toutiao Adapter
class ToutiaoAdapter extends CodeAdapter {
  constructor() {
    super('toutiao');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://mp.toutiao.com/profile_v4/graphic/publish',
      draftOnly: true,
      requiresTabFill: true,
      html: article?.html,
      markdown: article?.markdown,
      cover: article?.cover
    });
  }
}

// 22. Zip Download Adapter (Always triggers local download only)
class ZipDownloadAdapter extends CodeAdapter {
  constructor() {
    super('zip-download');
  }

  async publish(article) {
    return this.createResult(true, {
      localOnly: true
    });
  }
}

// 23. InfoQ Adapter
class InfoqAdapter extends CodeAdapter {
  constructor() {
    super('infoq');
  }

  async publish(article) {
    let draftId = '';
    try {
      const res = await this.fetch('https://xie.infoq.cn/api/v1/draft/create', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'accept': 'application/json'
        },
        body: '{}'
      });
      const json = await res.json().catch(() => null);
      const errCode = String((json && (json.code ?? json.error?.code)) ?? '');
      if (errCode === '-12005') {
        throw new Error('InfoQ 草稿箱已满，请先清理草稿箱后重试');
      }
      if (json && json.code === 0 && json.data && json.data.id) {
        draftId = String(json.data.id);
      }
    } catch (err) {
      if (err && err.message && err.message.includes('草稿箱已满')) {
        throw err;
      }
    }

    return this.createResult(true, {
      postId: draftId || undefined,
      postUrl: draftId ? `https://xie.infoq.cn/draft/${draftId}` : 'https://xie.infoq.cn/draft',
      draftOnly: true,
      requiresTabFill: true,
      title: String(article?.title || '').trim(),
      html: article?.html,
      markdown: article?.markdown,
      cover: article?.cover
    });
  }
}

// 25. Tencent Cloud Adapter
class TencentCloudAdapter extends CodeAdapter {
  constructor() {
    super('tencentcloud');
  }

  getCsrfCode(skey) {
    if (!skey) return '';
    let hash = 5381;
    for (let i = 0; i < skey.length; ++i) {
      hash += (hash << 5) + skey.charCodeAt(i);
    }
    return String(hash & 0x7fffffff);
  }

  async getAuthInfo() {
    try {
      let skey = await this.getCookieValue('https://cloud.tencent.com', 'skey');
      let uinCookie = await this.getCookieValue('https://cloud.tencent.com', 'uin') || '';
      if (!skey || !uinCookie) {
        if (typeof chrome !== 'undefined' && chrome.cookies) {
          const cookies = await chrome.cookies.getAll({ domain: 'tencent.com' });
          const skeyObj = cookies.find(c => c.name === 'skey');
          const uinObj = cookies.find(c => c.name === 'uin' || c.name === 'qcstats_ouin-515361725');
          if (skeyObj) skey = skeyObj.value;
          if (uinObj) uinCookie = uinObj.value;
        }
      }
      const uin = (uinCookie || '').replace(/^o0*/, '');
      const csrfCode = this.getCsrfCode(skey);
      return { uin, csrfCode };
    } catch (e) {
      return { uin: '', csrfCode: '' };
    }
  }

  async signCos({ method, pathname, tmpSecretId, tmpSecretKey, keyTime, host }) {
    const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
    const formatString = [
      method.toLowerCase(),
      cleanPath,
      '', // query string params
      `host=${host}`,
      ''
    ].join('\n');
    const formatStringHash = await sha1Hex(formatString);
    const stringToSign = ['sha1', keyTime, formatStringHash, ''].join('\n');
    const signKeyBuffer = await hmacSha1(tmpSecretKey, keyTime);
    const signKeyHex = bufferToHex(signKeyBuffer);
    const signatureBuffer = await hmacSha1(signKeyHex, stringToSign);
    const signature = bufferToHex(signatureBuffer);
    return `q-sign-algorithm=sha1&q-ak=${tmpSecretId}&q-sign-time=${keyTime}&q-key-time=${keyTime}&q-header-list=host&q-url-param-list=&q-signature=${signature}`;
  }

  async getCosSignature({ method, pathname, tmpSecretKey, keyTime, host }) {
    const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
    const formatString = [
      method.toLowerCase(),
      cleanPath,
      '',
      `host=${host}`,
      ''
    ].join('\n');
    const formatStringHash = await sha1Hex(formatString);
    const stringToSign = ['sha1', keyTime, formatStringHash, ''].join('\n');
    const signKeyBuffer = await hmacSha1(tmpSecretKey, keyTime);
    const signKeyHex = bufferToHex(signKeyBuffer);
    const signatureBuffer = await hmacSha1(signKeyHex, stringToSign);
    return bufferToHex(signatureBuffer);
  }

  resolveCosExtension(blob, src = 'image.png') {
    let ext = 'png';
    if (typeof src === 'string' && !src.startsWith('data:')) {
      const matchExt = src.split(/[?#]/)[0].split('.').pop()?.toLowerCase();
      if (['png', 'jpg', 'jpeg', 'gif'].includes(matchExt)) {
        ext = matchExt === 'jpeg' ? 'jpg' : matchExt;
      }
    }
    if (blob && blob.type) {
      const mimeExt = blob.type.split('/')[1]?.toLowerCase()?.split(';')[0];
      if (['png', 'jpg', 'jpeg', 'gif'].includes(mimeExt)) {
        ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
      }
    }
    return ext;
  }

  async putObjectToCos({ blob, ext, objectKey, bucket, region, isPrivateBucket, tmpSecretId, tmpSecretKey, token, startTime, expiredTime }) {
    const cleanObjectKey = objectKey.startsWith('/') ? objectKey : `/${objectKey}`;
    const host = `${bucket}.cos.${region}.myqcloud.com`;
    const cosPutUrl = `https://${host}${cleanObjectKey}`;
    const keyTime = `${startTime};${expiredTime}`;

    const authorization = await this.signCos({
      method: 'PUT',
      pathname: cleanObjectKey,
      tmpSecretId,
      tmpSecretKey,
      keyTime,
      host
    });

    const mimeType = ext === 'png' ? 'image/png' : (ext === 'gif' ? 'image/gif' : 'image/jpeg');
    const putHeaders = {
      'Authorization': authorization,
      'Content-Type': mimeType
    };
    if (token) {
      putHeaders['x-cos-security-token'] = token;
    }

    const putRes = await fetch(cosPutUrl, {
      method: 'PUT',
      credentials: 'omit',
      headers: putHeaders,
      body: blob
    });

    if (!putRes.ok) {
      throw new Error(`COS PUT upload failed: HTTP ${putRes.status}`);
    }

    if (!isPrivateBucket) {
      const cdnUrl = `https://developer.qcloudimg.com${cleanObjectKey}`;
      return { url: cdnUrl, imageUrl: cdnUrl };
    }

    const getSignature = await this.getCosSignature({
      method: 'GET',
      pathname: cleanObjectKey,
      tmpSecretKey,
      keyTime,
      host
    });

    const finalCosUrl = `https://${host}${cleanObjectKey}?q-sign-algorithm=sha1&q-ak=${tmpSecretId}&q-sign-time=${keyTime}&q-key-time=${keyTime}&q-header-list=host&q-url-param-list=&q-signature=${getSignature}${token ? `&x-cos-security-token=${encodeURIComponent(token)}` : ''}`;
    return { url: finalCosUrl, imageUrl: finalCosUrl };
  }

  async uploadImageModern(blob, src = 'image.png', scene = 'editor.image') {
    const ext = this.resolveCosExtension(blob, src);

    // Step 1: /developer/api/common/cos/upload-info (does not require legacy skey cookie)
    const infoRes = await this.fetch('https://cloud.tencent.com/developer/api/common/cos/upload-info', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/plain, */*'
      },
      body: JSON.stringify({ scene, extension: ext })
    });
    if (!infoRes.ok) {
      throw new Error(`cos/upload-info failed: HTTP ${infoRes.status}`);
    }
    const infoJson = await infoRes.json().catch(() => null);
    const infoData = (infoJson && infoJson.data && typeof infoJson.data === 'object') ? infoJson.data : infoJson;
    const objectKey = infoData?.objectKey || infoData?.key;
    if (!objectKey) {
      throw new Error(infoJson?.msg || 'cos/upload-info 未返回 objectKey');
    }

    const cleanKey = objectKey.startsWith('/') ? objectKey : `/${objectKey}`;
    const bucket = infoData.bucket || 'developer-1258344699';
    const region = infoData.region || 'ap-guangzhou';
    const isPrivateBucket = Boolean(infoData.isPrivateBucket);

    // Step 2: /developer/api/common/cos/tmp-secret
    const secretRes = await this.fetch('https://cloud.tencent.com/developer/api/common/cos/tmp-secret', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/plain, */*'
      },
      body: JSON.stringify({ objectKey: cleanKey })
    });
    if (!secretRes.ok) {
      throw new Error(`cos/tmp-secret failed: HTTP ${secretRes.status}`);
    }
    const secretJson = await secretRes.json().catch(() => null);
    const secretData = (secretJson && secretJson.data && typeof secretJson.data === 'object') ? secretJson.data : secretJson;
    const creds = secretData?.credentials || secretData;
    const tmpSecretId = creds?.TmpSecretId || creds?.tmpSecretId;
    const tmpSecretKey = creds?.TmpSecretKey || creds?.tmpSecretKey;
    const token = creds?.Token || creds?.token || creds?.sessionToken || '';
    const startTime = secretData?.startTime || Math.floor(Date.now() / 1000);
    const expiredTime = secretData?.expiredTime || (startTime + 3600);

    if (!tmpSecretId || !tmpSecretKey) {
      throw new Error('cos/tmp-secret 未返回有效临时密钥');
    }

    return this.putObjectToCos({
      blob,
      ext,
      objectKey: cleanKey,
      bucket,
      region,
      isPrivateBucket,
      tmpSecretId,
      tmpSecretKey,
      token,
      startTime,
      expiredTime
    });
  }

  async saveHttpImage(url) {
    if (!url || !/^https?:\/\//i.test(url)) return '';
    for (const isPrivate of [false, true]) {
      try {
        const res = await this.fetch('https://cloud.tencent.com/developer/api/tools/save-http-image', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'accept': 'application/json, text/plain, */*'
          },
          body: JSON.stringify({ url, isPrivate })
        });
        if (!res.ok) continue;
        const json = await res.json().catch(() => null);
        const savedUrl = json?.url || json?.data?.url || '';
        if (savedUrl && /^https?:\/\//i.test(savedUrl)) {
          return savedUrl;
        }
      } catch (e) {}
    }
    return '';
  }

  async uploadImageLegacy(blob, src = 'image.png') {
    const { uin, csrfCode } = await this.getAuthInfo();
    if (!csrfCode) {
      throw new Error('未获取到腾讯云登录凭证 (skey/csrfCode)');
    }

    const ext = this.resolveCosExtension(blob, src);
    const genKeyUrl = `https://cloud.tencent.com/developer/services/ajax/discovery?action=GenObjectKey${uin ? `&uin=${uin}` : ''}&csrfCode=${csrfCode}`;
    const genKeyRes = await this.fetch(genKeyUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': '*/*',
        'x-requested-with': 'XMLHttpRequest'
      },
      body: JSON.stringify({
        action: 'GenObjectKey',
        payload: { extension: ext, scene: 'column.article' }
      })
    });
    if (!genKeyRes.ok) throw new Error(`GenObjectKey failed: HTTP ${genKeyRes.status}`);
    const genKeyData = await genKeyRes.json();
    const objectKey = genKeyData?.data?.objectKey || genKeyData?.data?.key;
    if (!objectKey) throw new Error(genKeyData?.msg || '未能生成腾讯云 ObjectKey');

    const secretUrl = `https://cloud.tencent.com/developer/services/ajax/discovery?action=GetTmpSecret${uin ? `&uin=${uin}` : ''}&csrfCode=${csrfCode}`;
    const secretRes = await this.fetch(secretUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': '*/*',
        'x-requested-with': 'XMLHttpRequest'
      },
      body: JSON.stringify({
        action: 'GetTmpSecret',
        payload: { objectKey }
      })
    });
    if (!secretRes.ok) throw new Error(`GetTmpSecret failed: HTTP ${secretRes.status}`);
    const secretData = await secretRes.json();
    const creds = secretData?.data?.credentials;
    const tmpSecretId = creds?.TmpSecretId || creds?.tmpSecretId;
    const tmpSecretKey = creds?.TmpSecretKey || creds?.tmpSecretKey;
    const token = creds?.Token || creds?.token || creds?.sessionToken || '';
    const bucket = genKeyData?.data?.bucket || secretData?.data?.bucket || 'developer-private-1258344699';
    const region = genKeyData?.data?.region || secretData?.data?.region || 'ap-guangzhou';
    const startTime = secretData?.data?.startTime || Math.floor(Date.now() / 1000);
    const expiredTime = secretData?.data?.expiredTime || (startTime + 3600);
    if (!tmpSecretId || !tmpSecretKey) throw new Error('未能获取到腾讯云 COS 临时密钥');

    return this.putObjectToCos({
      blob,
      ext,
      objectKey,
      bucket,
      region,
      isPrivateBucket: bucket.includes('private'),
      tmpSecretId,
      tmpSecretKey,
      token,
      startTime,
      expiredTime
    });
  }

  async uploadImage(blob, src = 'image.png', scene = 'editor.image') {
    // 1. Primary: Modern /developer/api/common/cos/* upload (works with standard session cookies, produces permanent developer.qcloudimg.com URL)
    try {
      const res = await this.uploadImageModern(blob, src, scene);
      if (res && res.url) return res;
    } catch (modernErr) {
      console.warn('[Tencent Cloud Publish] Modern COS upload failed, trying fallback:', modernErr.message);
    }

    // 2. Fallback: Server-side save-http-image for external URLs
    if (typeof src === 'string' && /^https?:\/\//i.test(src)) {
      const savedUrl = await this.saveHttpImage(src);
      if (savedUrl) return { url: savedUrl, imageUrl: savedUrl };
    }

    // 3. Last resort: Legacy skey/csrfCode GenObjectKey + GetTmpSecret
    return this.uploadImageLegacy(blob, src);
  }

  async convertTencentImages(content) {
    if (!content) return content;
    const skipPatterns = ['developer.qcloudimg.com', 'qcloudimg.com', 'myqcloud.com'];
    let converted = await this.processImages(
      content,
      (blob, src) => this.uploadImage(blob, src, 'editor.image'),
      { skipPatterns }
    );

    // Fallback: for any external URLs that failed direct blob download (e.g. anti-hotlink 403),
    // invoke Tencent Cloud's native /developer/api/tools/save-http-image
    const remainingMd = this.parseMarkdownImages(converted).filter(
      m => /^https?:\/\//i.test(m.src) && !skipPatterns.some(p => m.src.includes(p))
    );
    const cache = new Map();
    for (const item of remainingMd) {
      let savedUrl = cache.get(item.src);
      if (savedUrl === undefined) {
        savedUrl = await this.saveHttpImage(item.src);
        cache.set(item.src, savedUrl || '');
      }
      if (savedUrl) {
        converted = converted.replace(item.full, `![${item.alt || ''}](${savedUrl})`);
      }
    }
    return converted;
  }

  async publish(article) {
    let markdown = article.markdown || '';
    let coverUrl = article.cover || '';
    const title = (article.title || '未命名文档').trim();

    // 1. 转存 Markdown 中的所有外部/Base64 图片至腾讯云官方 COS / CDN
    if (markdown) {
      try {
        markdown = await this.convertTencentImages(markdown);
      } catch (e) {
        console.warn('[Tencent Cloud Publish] Image conversion warning:', e.message);
      }
    }

    // 2. 转存并设置封面图（若未指定则自动从 Markdown 第一张图片提取）
    if (!coverUrl && markdown) {
      const mdMatch = markdown.match(/!\[.*?\]\((https?:\/\/[^\s\)]+)\)/);
      if (mdMatch) {
        coverUrl = mdMatch[1];
      }
    }

    if (coverUrl && !coverUrl.includes('developer.qcloudimg.com') && !coverUrl.includes('qcloudimg.com') && !coverUrl.includes('myqcloud.com')) {
      try {
        const res = await this.uploadCover(coverUrl, (blob, src) => this.uploadImage(blob, src || 'article-cover.png', 'column.article'));
        coverUrl = (res && res.url) ? res.url : (typeof res === 'string' && res ? res : coverUrl);
      } catch (e) {
        console.warn('[Tencent Cloud Publish] Cover upload warning:', e.message);
      }
    }

    let targetUrl = 'https://cloud.tencent.com/developer/article/write-new';
    let createdArticleId = '';

    // 3. 优先调用腾讯云新版草稿保存接口 /developer/api/article/addArticleDraft
    try {
      const plainText = markdown
        .replace(/```[\s\S]*?```/g, '')
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/[#*_~`>\-\[\]\(\)]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const summary = plainText.slice(0, 120);
      const modernDraftRes = await this.fetch('https://cloud.tencent.com/developer/api/article/addArticleDraft', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'accept': 'application/json, text/plain, */*'
        },
        body: JSON.stringify({
          articleId: 0,
          title,
          content: `<!--markdown-->\n${markdown}\n<!--/markdown-->`,
          plain: plainText || title,
          pic: coverUrl || '',
          sourceType: 0,
          classifyIds: [],
          tagIds: [],
          longtailTag: [],
          columnIds: [],
          openComment: 1,
          closeTextLink: 0,
          userSummary: '',
          sourceDetail: {},
          zoneName: '',
          summary
        })
      });
      if (modernDraftRes.ok) {
        const modernJson = await modernDraftRes.json().catch(() => null);
        const draftId = modernJson?.draftId || modernJson?.data?.draftId || modernJson?.data?.id;
        if (draftId) {
          createdArticleId = String(draftId);
          targetUrl = `https://cloud.tencent.com/developer/article/write-new?draftId=${draftId}`;
        }
      }
    } catch (modernDraftErr) {
      console.warn('[Tencent Cloud Publish] Modern addArticleDraft warning:', modernDraftErr.message);
    }

    // 4. 兼容回退：旧版 CreateArticleDraft 接口
    if (!createdArticleId) {
      try {
        const { uin, csrfCode } = await this.getAuthInfo();
        if (csrfCode) {
          const draftApiUrl = `https://cloud.tencent.com/developer/services/ajax/column/article?action=CreateArticleDraft${uin ? `&uin=${uin}` : ''}&csrfCode=${csrfCode}`;
          const encodedContent = btoa(encodeURIComponent(JSON.stringify(markdown)));
          const encodedPlain = btoa(encodeURIComponent(JSON.stringify(markdown)));

          const draftPayload = {
            action: 'CreateArticleDraft',
            payload: {
              articleId: 0,
              title,
              content: encodedContent,
              plain: encodedPlain,
              columnIds: [],
              tagIds: [],
              keywords: [],
              sourceType: 0,
              openComment: 1,
              focusReadTotalAfterFollowAuthor: 0,
              closeTextLink: 0,
              classifyIds: []
            }
          };

          if (coverUrl) {
            draftPayload.payload.coverUrl = coverUrl;
            draftPayload.payload.cover = coverUrl;
          }

          const draftRes = await this.fetch(draftApiUrl, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'accept': '*/*',
              'x-requested-with': 'XMLHttpRequest'
            },
            body: JSON.stringify(draftPayload)
          });

          if (draftRes.ok) {
            const draftData = await draftRes.json().catch(() => null);
            const articleId = draftData?.data?.articleId || draftData?.data?.id || draftData?.articleId;
            if (articleId) {
              createdArticleId = String(articleId);
              targetUrl = `https://cloud.tencent.com/developer/article/write?articleId=${articleId}`;
            }
          }
        }
      } catch (err) {
        console.warn('[Tencent Cloud Publish] Legacy Draft API warning, falling back to frontend automation:', err.message);
      }
    }

    return this.createResult(true, {
      postId: createdArticleId || undefined,
      postUrl: targetUrl,
      draftOnly: true,
      requiresTabFill: !createdArticleId,
      markdown,
      title,
      cover: coverUrl
    });
  }
}

// 26. Nowcoder Adapter
class NowcoderAdapter extends CodeAdapter {
  constructor() {
    super('nowcoder');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://www.nowcoder.com/creation/write/article?type=0&navigation=1',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 27. Aliyun Developer Adapter
class AliyunAdapter extends CodeAdapter {
  constructor() {
    super('aliyun');
  }

  async getCsrfToken() {
    try {
      const c1 = await this.getCookieValue('https://developer.aliyun.com/article/new', 'c_csrf');
      if (c1) return c1;
      const c2 = await this.getCookieValue('https://developer.aliyun.com/', 'c_csrf');
      if (c2) return c2;
      const c3 = await this.getCookieValue('https://aliyun.com/', 'c_csrf');
      if (c3) return c3;
      const cookies = await chrome.cookies.getAll({ domain: 'aliyun.com' });
      const cCsrf = cookies.find(c => c.name === 'c_csrf' && c.value);
      if (cCsrf) return cCsrf.value;
      const tkCookie = cookies.find(c => c.name === 'login_aliyunid_csrf' && c.value);
      if (tkCookie) return tkCookie.value;
    } catch (e) {}
    try {
      const pageRes = await this.fetch('https://developer.aliyun.com/article/new', { method: 'GET' });
      const html = await pageRes.text();
      const m = html.match(/c_csrf\s*[:=]\s*["']([^"']+)["']/i) || html.match(/"csrfToken":\s*"([^"]+)"/i) || html.match(/p_csrf=([^"'\s&]+)/i);
      if (m) return m[1];
    } catch (e) {}
    return '';
  }

  async uploadImage(blob, src = 'image.png') {
    const csrfToken = await this.getCsrfToken();
    
    // 提取合法纯文件名（过滤 URL 路径、特殊符号）
    let cleanName = 'image.png';
    if (typeof src === 'string') {
      try {
        const urlClean = src.split(/[?#]/)[0];
        const segs = urlClean.split('/').filter(Boolean);
        const lastSeg = segs.pop();
        if (lastSeg && lastSeg.length < 80) {
          cleanName = decodeURIComponent(lastSeg).replace(/[^\w\d\-_.]/g, '_');
        }
      } catch (e) {
        cleanName = `image_${Date.now()}.png`;
      }
    }
    const finalFilename = cleanName.match(/\.(png|jpe?g|gif|webp|bmp|svg)$/i) ? cleanName : `${cleanName}.png`;
    const imageSize = blob && blob.size ? blob.size : 102400;

    const url = `https://developer.aliyun.com/developer/api/image/getImageUploadUrl${csrfToken ? `?p_csrf=${csrfToken}` : ''}`;
    
    // 1. 获取预签名 OSS 上传地址及目标 CDN URL
    const presignRes = await this.fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': '*/*',
        'x-requested-with': 'XMLHttpRequest',
        'origin': 'https://developer.aliyun.com',
        'referer': 'https://developer.aliyun.com/article/new'
      },
      body: JSON.stringify({
        imageName: finalFilename,
        imageSize: imageSize
      })
    });

    if (!presignRes.ok) {
      throw new Error(`获取阿里云图片上传地址失败: ${presignRes.status}`);
    }

    const presignData = await presignRes.json();
    if (!presignData.success || !presignData.data?.uploadUrl) {
      throw new Error(presignData.message || '获取阿里云图片上传地址失败');
    }

    const { uploadUrl, imageUrl, header = {} } = presignData.data;

    // 2. 直传 OSS
    const putHeaders = {
      'content-type': header['content-type'] || blob.type || 'image/png'
    };
    if (header['x-oss-meta-author']) {
      putHeaders['x-oss-meta-author'] = header['x-oss-meta-author'];
    }

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: blob
    });

    if (!uploadRes.ok) {
      throw new Error(`阿里云 OSS 上传失败: ${uploadRes.status}`);
    }

    return { url: imageUrl, imageUrl: imageUrl };
  }

  async publish(article) {
    let markdown = article.markdown || '';
    let coverUrl = article.cover || '';

    // 1. 转存 Markdown 中的所有外部图片至阿里云 CDN（仅排除已是阿里云开发者社区官方 CDN ucc.alicdn.com 的图片）
    if (markdown) {
      try {
        markdown = await this.processImages(
          markdown,
          (blob, src) => this.uploadImage(blob, src),
          { skipPatterns: ['ucc.alicdn.com'] }
        );
      } catch (e) {
        console.warn('[Aliyun Publish] Image conversion warning:', e.message);
      }
    }

    // 2. 转存并设置封面图（若未指定则自动从 Markdown 第一张图片提取）
    if (!coverUrl && markdown) {
      const mdMatch = markdown.match(/!\[.*?\]\((https?:\/\/[^\s\)]+)\)/);
      if (mdMatch) {
        coverUrl = mdMatch[1];
      }
    }

    if (coverUrl && !coverUrl.includes('ucc.alicdn.com')) {
      try {
        coverUrl = await this.uploadCover(coverUrl, (blob, src) => this.uploadImage(blob, 'article-cover.png'));
      } catch (e) {
        console.warn('[Aliyun Publish] Cover upload warning:', e.message);
      }
    }

    // 3. 调用阿里云官方草稿保存接口
    try {
      const csrfToken = await this.getCsrfToken();
      const draftUrl = `https://developer.aliyun.com/developer/api/articleDraft/putDraft${csrfToken ? `?p_csrf=${csrfToken}` : ''}`;
      
      const payload = {
        title: article.title || '未命名文档',
        content: markdown,
        contentRender: article.html || '',
        format: 'markdown',
        aid: null,
        productTags: [],
        freeTierVOS: []
      };
      if (coverUrl) {
        payload.cover = coverUrl;
        payload.coverUrl = coverUrl;
        payload.coverImage = coverUrl;
        payload.coverPic = coverUrl;
        payload.coverImg = coverUrl;
        payload.headPic = coverUrl;
        payload.articleCover = coverUrl;
      }

      const draftRes = await this.fetch(draftUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'accept': '*/*',
          'x-requested-with': 'XMLHttpRequest',
          'origin': 'https://developer.aliyun.com',
          'referer': 'https://developer.aliyun.com/article/new'
        },
        body: JSON.stringify(payload)
      });

      if (draftRes.ok) {
        const draftData = await draftRes.json().catch(() => null);
        const aid = draftData?.data?.aid || draftData?.data?.id || draftData?.aid || draftData?.id;
        if (draftData && draftData.success !== false && aid) {
          console.log('[Aliyun Publish] Direct draft save success, aid:', aid);
          return this.createResult(true, {
            postUrl: `https://developer.aliyun.com/article/new?aid=${aid}`,
            postId: String(aid),
            draftOnly: true,
            requiresTabFill: true,
            title: article.title || '',
            markdown: markdown,
            html: article.html || '',
            cover: coverUrl
          });
        }
        console.warn('[Aliyun Publish] Direct draft API did not return valid aid, falling back to tab automation:', draftData);
      }
    } catch (draftErr) {
      console.warn('[Aliyun Publish] Direct draft save error, falling back to tab automation:', draftErr);
    }

    return this.createResult(true, {
      postUrl: 'https://developer.aliyun.com/article/new',
      draftOnly: true,
      requiresTabFill: true,
      title: article.title || '',
      markdown: markdown,
      html: article.html || '',
      cover: coverUrl
    });
  }
}

// Helper: Convert Markdown to clean readable plain text for social / short-form channels
function markdownToPlainSocialText(markdown, maxLength = 2000) {
  const plain = (markdown || '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-z0-9_-]*\n?/gi, '').trim())
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>]+/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trim()}…`;
}

// 28. LeetCode Adapter
class LeetcodeAdapter extends CodeAdapter {
  constructor() {
    super('leetcode');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://leetcode.cn/post-editor/discuss/create/',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      cover: article?.cover
    });
  }
}

// 29. Xiaohongshu (小红书) Adapter
class XiaohongshuAdapter extends CodeAdapter {
  constructor() {
    super('xiaohongshu');
  }

  async publish(article) {
    const { markdown, html, cover } = article || {};
    return this.createResult(true, {
      postUrl: 'https://creator.xiaohongshu.com/publish/publish?source=official',
      draftOnly: true,
      requiresTabFill: true,
      markdown,
      html,
      cover
    });
  }
}

// 30. Netease (网易号) Adapter
class NeteaseAdapter extends CodeAdapter {
  constructor() {
    super('netease');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://mp.163.com/subscribe_v3/index.html#/article-publish',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 31. Douyin (抖音创作者图文) Adapter
class DouyinAdapter extends CodeAdapter {
  constructor() {
    super('douyin');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://creator.douyin.com/creator-micro/content/post/image',
      draftOnly: true,
      requiresTabFill: true,
      markdown: markdownToPlainSocialText(article?.markdown, 1000),
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 33. Tencent OM (企鹅号) Adapter
class OmAdapter extends CodeAdapter {
  constructor() {
    super('om');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://om.qq.com/article/articlePublish',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 34. SSPAI (少数派) Adapter
class SspaiAdapter extends CodeAdapter {
  constructor() {
    super('sspai');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://sspai.com/write',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 35. SMZDM (什么值得买) Adapter
class SmzdmAdapter extends CodeAdapter {
  constructor() {
    super('smzdm');
  }

  async publish(article) {
    let postUrl = 'https://post.smzdm.com/tougao/';
    let postId = null;
    try {
      const res = await this.fetch('https://post.smzdm.com/tougao/', {
        method: 'GET',
        redirect: 'follow'
      });
      const finalUrl = res.url || '';
      if (/zhiyou\.smzdm\.com\/user\/login|\/user\/login/i.test(finalUrl)) {
        throw new Error('请先在浏览器中登录什么值得买 (post.smzdm.com)');
      }
      const editMatch = finalUrl.match(/^https?:\/\/post\.smzdm\.com\/edit\/([a-z0-9]+)/i);
      if (editMatch) {
        postUrl = finalUrl;
        postId = editMatch[1];
      } else if (res.ok) {
        const html = await res.text().catch(() => '');
        const htmlEditMatch = html.match(/https?:\/\/post\.smzdm\.com\/edit\/([a-z0-9]+)/i) ||
          html.match(/['"](\/edit\/([a-z0-9]{6,}))['"]/i);
        if (htmlEditMatch) {
          postId = htmlEditMatch[2] || htmlEditMatch[1];
          postUrl = htmlEditMatch[0].startsWith('http')
            ? htmlEditMatch[0]
            : `https://post.smzdm.com/edit/${postId}`;
        }
      }
    } catch (e) {
      if (String(e?.message || '').includes('请先在浏览器中登录')) {
        throw e;
      }
      console.warn('[SMZDM Publish] Resolve /tougao/ redirect warning:', e?.message);
    }

    return this.createResult(true, {
      postId,
      postUrl,
      draftOnly: true,
      requiresTabFill: true,
      title: article?.title,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 36. X (Twitter) Adapter
class TwitterAdapter extends CodeAdapter {
  constructor() {
    super('twitter');
  }

  async publish(article) {
    const socialText = markdownToPlainSocialText(article?.markdown, 260);
    return this.createResult(true, {
      postUrl: 'https://x.com/compose/post',
      draftOnly: true,
      requiresTabFill: true,
      markdown: socialText,
      cover: article?.cover
    });
  }
}

// 36b. Facebook Adapter
class FacebookAdapter extends CodeAdapter {
  constructor() {
    super('facebook');
  }

  async publish(article) {
    const postText = markdownToPlainSocialText(article?.markdown, 3000);
    return this.createResult(true, {
      postUrl: 'https://www.facebook.com/',
      draftOnly: true,
      requiresTabFill: true,
      markdown: postText,
      cover: article?.cover
    });
  }
}

// 37. Instagram Adapter
class InstagramAdapter extends CodeAdapter {
  constructor() {
    super('instagram');
  }

  async publish(article) {
    const caption = markdownToPlainSocialText(article?.markdown, 2000);
    return this.createResult(true, {
      postUrl: 'https://www.instagram.com/',
      draftOnly: true,
      requiresTabFill: true,
      markdown: caption,
      cover: article?.cover
    });
  }
}

// 38. Medium Adapter
class MediumAdapter extends CodeAdapter {
  constructor() {
    super('medium');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://medium.com/new-story',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

// 39. Dev.to Adapter
class DevtoAdapter extends CodeAdapter {
  constructor() {
    super('devto');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://dev.to/new',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      cover: article?.cover
    });
  }
}

// 40. Substack Adapter
class SubstackAdapter extends CodeAdapter {
  constructor() {
    super('substack');
  }

  async publish(article) {
    return this.createResult(true, {
      postUrl: 'https://substack.com/publish/post',
      draftOnly: true,
      requiresTabFill: true,
      markdown: article?.markdown,
      html: article?.html,
      cover: article?.cover
    });
  }
}

const publishAdapters = {
  csdn: new CsdnAdapter(),
  juejin: new JuejinAdapter(),
  wechat: new WechatAdapter(),
  weixin: new WechatAdapter(), // alias
  zhihu: new ZhihuAdapter(),
  weibo: new WeiboAdapter(),
  baijiahao: new BaijiahaoAdapter(),
  bilibili: new BilibiliAdapter(),
  xiaohongshu: new XiaohongshuAdapter(),
  xhs: new XiaohongshuAdapter(), // alias
  douyin: new DouyinAdapter(),
  om: new OmAdapter(),
  sspai: new SspaiAdapter(),
  smzdm: new SmzdmAdapter(),
  cnblogs: new CnblogsAdapter(),
  yuque: new YuqueAdapter(),
  segmentfault: new SegmentfaultAdapter(),
  cto51: new Cto51Adapter(),
  '51cto': new Cto51Adapter(), // alias
  oschina: new OschinaAdapter(),
  imooc: new ImoocAdapter(),
  douban: new DoubanAdapter(),
  sohu: new SohuAdapter(),
  xueqiu: new XueqiuAdapter(),
  woshipm: new WoshipmAdapter(),
  eastmoney: new EastmoneyAdapter(),
  jianshu: new JianshuAdapter(),
  netease: new NeteaseAdapter(),
  toutiao: new ToutiaoAdapter(),
  infoq: new InfoqAdapter(),
  tencentcloud: new TencentCloudAdapter(),
  'tencent-cloud': new TencentCloudAdapter(),
  nowcoder: new NowcoderAdapter(),
  aliyun: new AliyunAdapter(),
  leetcode: new LeetcodeAdapter(),
  twitter: new TwitterAdapter(),
  facebook: new FacebookAdapter(),
  instagram: new InstagramAdapter(),
  medium: new MediumAdapter(),
  devto: new DevtoAdapter(),
  substack: new SubstackAdapter(),
  'zip-download': new ZipDownloadAdapter()
};

if (typeof self !== 'undefined') {
  self.publishAdapters = publishAdapters;
}
if (typeof window !== 'undefined') {
  window.publishAdapters = publishAdapters;
}
if (typeof globalThis !== 'undefined') {
  globalThis.publishAdapters = globalThis.publishAdapters || publishAdapters;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { publishAdapters };
}
console.log('[NiceMD Adapters] Registry initialized with 38 platforms.');
