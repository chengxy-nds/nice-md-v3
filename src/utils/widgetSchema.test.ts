import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeWidgetHtml,
  escapeWidgetMultiline,
  sanitizeWidgetImageUrl,
  sanitizeWidgetHref,
  parsePreviousArticlesText,
  parseSocialChannelsText,
  getWidgetSchema,
  getWidgetEditableKeys,
  mapGlobalWidgetsToHeaderRenderOptions,
  mapGlobalWidgetsToFooterRenderOptions
} from './widgetSchema.js';
import {
  headerWidgetTemplates,
  footerWidgetTemplates
} from './materialTemplates.js';

test('escapeWidgetHtml and escapeWidgetMultiline prevent HTML/attribute injection', () => {
  assert.equal(
    escapeWidgetHtml(`<script>alert("x")</script> & 'test'`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
  );
  assert.equal(
    escapeWidgetMultiline('line 1\n<b>line 2</b>'),
    'line 1<br/>&lt;b&gt;line 2&lt;/b&gt;'
  );
});

test('sanitizeWidgetImageUrl allows safe raster data URLs, https URLs, and rejects SVG/script payloads', () => {
  assert.equal(
    sanitizeWidgetImageUrl('https://cdn.example.com/avatar.png'),
    'https://cdn.example.com/avatar.png'
  );
  assert.equal(
    sanitizeWidgetImageUrl('/assets/sample.jpg'),
    '/assets/sample.jpg'
  );
  assert.equal(
    sanitizeWidgetImageUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='),
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
  );
  assert.equal(sanitizeWidgetImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeWidgetImageUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(sanitizeWidgetImageUrl('https://evil.com/" onclick="alert(1)'), '');
});

test('sanitizeWidgetHref blocks javascript: links while allowing http/https/relative/hash', () => {
  assert.equal(sanitizeWidgetHref('https://mp.weixin.qq.com/s/123'), 'https://mp.weixin.qq.com/s/123');
  assert.equal(sanitizeWidgetHref('#'), '#');
  assert.equal(sanitizeWidgetHref('javascript:alert(1)'), '#');
});

test('parsePreviousArticlesText and parseSocialChannelsText parse user input cleanly', () => {
  const articles = parsePreviousArticlesText('文章A | https://example.com/a\n文章B | javascript:alert(1)\n文章C');
  assert.deepEqual(articles, [
    { title: '文章A', href: 'https://example.com/a' },
    { title: '文章B', href: '#' },
    { title: '文章C', href: '#' }
  ]);

  const channels = parseSocialChannelsText('公众号 / 知乎、GitHub | 博客');
  assert.deepEqual(channels, ['微信公众号'.slice(2) ? '公众号' : '', '知乎', 'GitHub', '博客']);
});

test('every active header and footer widget template has an editable schema and image slot', () => {
  for (const tpl of [...headerWidgetTemplates, ...footerWidgetTemplates]) {
    if (tpl.id === 'none') {
      assert.equal(getWidgetSchema(tpl.id), null);
      continue;
    }
    const schema = getWidgetSchema(tpl.id);
    assert.ok(schema, `Missing schema for widget ${tpl.id}`);
    assert.ok(schema.fields.length >= 2, `Widget ${tpl.id} should expose editable fields`);
    assert.ok(schema.image && schema.image.key, `Widget ${tpl.id} should expose an image slot`);
    assert.ok(getWidgetEditableKeys(tpl.id).includes(schema.image.key));
  }
});

test('mapGlobalWidgetsTo*RenderOptions maps all text and image fields', () => {
  const gw = {
    headerBadge: '特辑',
    headerSummary: '导读文本',
    headerReadTime: '4 分钟',
    headerImage: 'https://example.com/h.png',
    footerAuthor: '林夕',
    footerDesc: '作家简介',
    footerQrImage: 'data:image/png;base64,AAAA',
    footerAvatarImage: 'https://example.com/a.jpg',
    footerArticles: '篇一 | https://example.com/1'
  };
  const hOpts = mapGlobalWidgetsToHeaderRenderOptions(gw);
  assert.equal(hOpts.badge, '特辑');
  assert.equal(hOpts.summary, '导读文本');
  assert.equal(hOpts.imageUrl, 'https://example.com/h.png');

  const fOpts = mapGlobalWidgetsToFooterRenderOptions(gw);
  assert.equal(fOpts.author, '林夕');
  assert.equal(fOpts.qrImageUrl, 'data:image/png;base64,AAAA');
  assert.equal(fOpts.avatarUrl, 'https://example.com/a.jpg');
  assert.equal(fOpts.articlesText, '篇一 | https://example.com/1');
});
