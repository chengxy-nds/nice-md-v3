import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateExternalFetchUrl,
  isWechatCaptchaHtml,
  buildArticleFetchHeaders,
} from '../../api/lib/proxy-shared.js';
import {
  decodeWechatEscapedString,
  normalizeExtractedImageUrl,
  isWechatCaptchaPage,
  extractWechatMetadataFromRawHtml,
  sanitizePreservedInlineStyle,
  compactHtmlForMarkdownBlock,
} from './articleExtractor.js';
import {
  inferImageExtension,
  buildImageFilename,
  replaceImageUrlsInMarkdown,
  migrateArticleImages,
} from './articleImageMigrator.ts';

test('validateExternalFetchUrl blocks loopback, private, metadata, and non-http(s) URLs', () => {
  const blocked = [
    '',
    'not-a-url',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'ftp://example.com/a.jpg',
    'http://localhost:3000/secret',
    'http://127.0.0.1/admin',
    'http://127.0.0.2:8080/',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://10.0.0.5/internal',
    'http://172.16.10.1/api',
    'http://192.168.1.1/router',
    'http://0.0.0.0/',
    'http://[::1]:3000/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fe80::1]/',
    'http://[fc00::1]/',
    'http://2130706433/',
    'http://user:pass@mp.weixin.qq.com/s/abc',
    'https://service.local/api',
  ];

  for (const url of blocked) {
    const res = validateExternalFetchUrl(url);
    assert.equal(res.ok, false, `Expected URL to be blocked: ${url}`);
  }
});

test('validateExternalFetchUrl allows valid public WeChat article and image URLs', () => {
  const allowed = [
    'https://mp.weixin.qq.com/s/2zC7zBuVHgJ4gQZMTe3PQQ',
    'https://mmbiz.qpic.cn/mmbiz_jpg/abc123/640?wx_fmt=jpeg&from=appmsg',
    'https://juejin.cn/post/7123456789012345678',
  ];

  for (const url of allowed) {
    const res = validateExternalFetchUrl(url);
    assert.equal(res.ok, true, `Expected URL to be allowed: ${url}`);
  }
});

test('buildArticleFetchHeaders adds WeChat Referer for qpic.cn images', () => {
  const headers = buildArticleFetchHeaders(
    new URL('https://mmbiz.qpic.cn/mmbiz_png/demo/640?wx_fmt=png'),
    'image'
  );
  assert.equal(headers.Referer, 'https://mp.weixin.qq.com/');
  assert.match(headers.Accept, /image\//);
});

test('isWechatCaptchaHtml / isWechatCaptchaPage accurately detects WeChat verification wall', () => {
  const captchaHtml = `
    <html><body>
      <div class="weui-msg">
        <h2>环境异常</h2>
        <p>当前环境异常，完成验证后即可继续访问。</p>
        <a href="/mp/wappoc_appmsgcaptcha?poc_token=123">去验证</a>
      </div>
    </body></html>
  `;
  const validArticleHtml = `
    <html><body>
      <h1 id="activity-name">测试文章</h1>
      <div id="js_content"><p>即使正文提到环境异常和完成验证，只要有 js_content 也不误判。</p></div>
    </body></html>
  `;

  assert.equal(isWechatCaptchaHtml(captchaHtml), true);
  assert.equal(isWechatCaptchaPage(captchaHtml), true);
  assert.equal(isWechatCaptchaHtml(validArticleHtml), false);
  assert.equal(isWechatCaptchaPage(validArticleHtml), false);
});

test('extractWechatMetadataFromRawHtml extracts cover, title, author, digest and upgrades http qpic URLs', () => {
  const sampleHtml = `
    <!doctype html>
    <html>
      <head>
        <meta property="og:title" content="莫兰迪排版技巧" />
        <meta property="og:image" content="http://mmbiz.qpic.cn/fallback.jpg" />
        <meta property="og:description" content="颜色退一步，让字站出来。" />
      </head>
      <body>
        <script>
          var msg_title = '公众号排版笔记【第61期】'.html(false);
          var nickname = htmlDecode("程序员小富");
          var msg_desc = htmlDecode("莫兰迪排版，为什么显贵？");
          var msg_cdn_url = "http:\\/\\/mmbiz.qpic.cn\\/mmbiz_jpg\\/cover123\\/0?wx_fmt=jpeg\\x26from=appmsg";
        </script>
      </body>
    </html>
  `;

  const meta = extractWechatMetadataFromRawHtml(sampleHtml);
  assert.equal(meta.cover, 'https://mmbiz.qpic.cn/mmbiz_jpg/cover123/0?wx_fmt=jpeg&from=appmsg');
  assert.equal(meta.title, '公众号排版笔记【第61期】');
  assert.equal(meta.author, '程序员小富');
  assert.equal(meta.digest, '莫兰迪排版，为什么显贵？');
});

test('decodeWechatEscapedString & normalizeExtractedImageUrl clean entities and skip svg placeholders', () => {
  assert.equal(
    decodeWechatEscapedString('https:\\/\\/mmbiz.qpic.cn\\/a?x=1&amp;y=2'),
    'https://mmbiz.qpic.cn/a?x=1&y=2'
  );
  assert.equal(normalizeExtractedImageUrl('data:image/svg+xml;utf8,<svg/>'), '');
  assert.equal(
    normalizeExtractedImageUrl('http://mmbiz.qpic.cn/mmbiz_png/123/640?wx_fmt=png'),
    'https://mmbiz.qpic.cn/mmbiz_png/123/640?wx_fmt=png'
  );
});

test('sanitizePreservedInlineStyle strips unsafe CSS, removes visibility:hidden, downgrades position:fixed, and collects bg images', () => {
  const foundBg: string[] = [];
  const rawStyle = [
    'color: #6B8576',
    'background-color: #F4F6F4',
    'border-left: 3px solid #6B8576',
    'visibility: hidden',
    'opacity: 0',
    'position: fixed',
    'width: expression(alert(1))',
    'behavior: url(xss.htc)',
    'background-image: url("http://mmbiz.qpic.cn/mmbiz_png/bg1/0?wx_fmt=png&amp;from=appmsg")',
  ].join('; ');

  const cleaned = sanitizePreservedInlineStyle(rawStyle, 'https://mp.weixin.qq.com/', (u) => foundBg.push(u));
  assert.ok(cleaned.includes('color: #6B8576'));
  assert.ok(cleaned.includes('background-color: #F4F6F4'));
  assert.ok(cleaned.includes('border-left: 3px solid #6B8576'));
  assert.ok(cleaned.includes('position: relative'));
  assert.ok(!/visibility\s*:\s*hidden/i.test(cleaned));
  assert.ok(!/opacity\s*:\s*0\b/i.test(cleaned));
  assert.ok(!/expression/i.test(cleaned));
  assert.ok(!/behavior/i.test(cleaned));
  assert.deepEqual(foundBg, ['https://mmbiz.qpic.cn/mmbiz_png/bg1/0?wx_fmt=png&from=appmsg']);
  assert.ok(cleaned.includes('url("https://mmbiz.qpic.cn/mmbiz_png/bg1/0?wx_fmt=png&from=appmsg")'));
});

test('compactHtmlForMarkdownBlock eliminates blank lines and 4-space indentation that break marked HTML blocks', () => {
  const indented = `
    <section data-material="true">
      <section style="color: #6B8576;">

        <p>第一段</p>

      </section>
    </section>
  `;
  const compacted = compactHtmlForMarkdownBlock(indented);
  assert.ok(!compacted.includes('\n\n'));
  assert.ok(!/^[ ]{4}/m.test(compacted));
  assert.equal(compacted, '<section data-material="true"><section style="color: #6B8576;"><p>第一段</p></section></section>');
});

test('inferImageExtension & buildImageFilename respect MIME type and WeChat wx_fmt param', () => {
  assert.equal(
    inferImageExtension('https://mmbiz.qpic.cn/mmbiz_png/abc/640?wx_fmt=png', ''),
    'png'
  );
  assert.equal(
    inferImageExtension('https://mmbiz.qpic.cn/mmbiz_jpg/abc/640?wx_fmt=jpeg', 'image/webp'),
    'webp'
  );
  const name = buildImageFilename('https://mmbiz.qpic.cn/abc/0?wx_fmt=gif', '', 'wx-cover');
  assert.match(name, /^wx-cover-[a-z0-9]+-[a-z0-9]+\.gif$/);
});

test('replaceImageUrlsInMarkdown replaces exact WeChat query URLs cleanly across Markdown and preserved HTML', () => {
  const md = [
    '# 标题',
    '![图1](https://mmbiz.qpic.cn/mmbiz_jpg/aaa/640?wx_fmt=jpeg&from=appmsg)',
    '<section style="background-image: url(&quot;https://mmbiz.qpic.cn/mmbiz_png/bbb/640?wx_fmt=png&amp;from=appmsg&quot;)"><img src="https://mmbiz.qpic.cn/mmbiz_png/bbb/640?wx_fmt=png&amp;from=appmsg" /></section>',
  ].join('\n\n');

  const replaced = replaceImageUrlsInMarkdown(md, {
    'https://mmbiz.qpic.cn/mmbiz_jpg/aaa/640?wx_fmt=jpeg&from=appmsg': 'https://oss.example.com/1.jpg',
    'https://mmbiz.qpic.cn/mmbiz_png/bbb/640?wx_fmt=png&from=appmsg': 'https://oss.example.com/2.png',
  });

  assert.ok(replaced.includes('![图1](https://oss.example.com/1.jpg)'));
  assert.ok(replaced.includes('src="https://oss.example.com/2.png"'));
  assert.ok(replaced.includes('url(&quot;https://oss.example.com/2.png&quot;)'));
});

test('migrateArticleImages deduplicates cover & body URLs, reports progress, and tolerates single image failure', async () => {
  const coverUrl = 'https://mmbiz.qpic.cn/cover.jpg?wx_fmt=jpeg';
  const bodyImg = 'https://mmbiz.qpic.cn/body.png?wx_fmt=png';
  const failingImg = 'https://mmbiz.qpic.cn/broken.jpg?wx_fmt=jpeg';

  const fetchedUrls: string[] = [];
  const progressEvents: number[] = [];

  const result = await migrateArticleImages({
    markdown: `# 文章\n\n![封面](${coverUrl})\n\n![配图](${bodyImg})\n\n![失败图](${failingImg})`,
    cover: coverUrl,
    images: [coverUrl, bodyImg, failingImg],
    migrateToOss: true,
    concurrency: 2,
    onProgress: (p) => progressEvents.push(p.completed),
    imageFetcher: async (url, prefix) => {
      fetchedUrls.push(url);
      if (url === failingImg) throw new Error('network error');
      return new File([new Uint8Array([1, 2, 3])], `${prefix}.jpg`, { type: 'image/jpeg' });
    },
    uploader: async (file) => `https://cdn.my-oss.com/${file.name}`,
  });

  // Cover + bodyImg + failingImg = 3 unique fetches (coverUrl was deduplicated!)
  assert.equal(fetchedUrls.length, 3);
  assert.equal(result.total, 3);
  assert.equal(result.migrated, 2);
  assert.equal(result.failed, 1);
  assert.equal(result.coverMigrated, true);
  assert.match(result.coverUrl, /^https:\/\/cdn\.my-oss\.com\/wx-cover/);
  assert.ok(result.markdown.includes(result.coverUrl));
  assert.ok(result.markdown.includes('https://cdn.my-oss.com/wx-img-2.jpg'));
  // Failed image keeps its original URL cleanly
  assert.ok(result.markdown.includes(failingImg));
  assert.equal(progressEvents.length, 3);
});
