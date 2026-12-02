import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const launchpadSrc = fs.readFileSync(path.join(ROOT, 'src/components/LaunchpadModal.vue'), 'utf8');
const backgroundSrc = fs.readFileSync(path.join(ROOT, 'extension/background.js'), 'utf8');
const automationSrc = fs.readFileSync(path.join(ROOT, 'extension/content-automation.js'), 'utf8');
const desktopBridgeSrc = fs.readFileSync(path.join(ROOT, 'electron/desktop-bridge.cjs'), 'utf8');
const extAdaptersSrc = fs.readFileSync(path.join(ROOT, 'extension/publish-adapters.js'), 'utf8');
const electronAdaptersSrc = fs.readFileSync(path.join(ROOT, 'electron/publish-adapters.cjs'), 'utf8');
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8'));

function extractLaunchpadPlatforms(vueSource) {
  const blockMatch = vueSource.match(/const platforms = ref\(\[([\s\S]*?)\n\]\);/);
  assert.ok(blockMatch, 'Could not locate platforms array in LaunchpadModal.vue');
  const entries = [];
  const objRegex = /\{\s*id:\s*'([^']+)'[\s\S]*?category:\s*'([^']+)'[\s\S]*?iconUrl:\s*'([^']+)'[\s\S]*?writeUrl:\s*'([^']*)'[\s\S]*?\}/g;
  let m;
  while ((m = objRegex.exec(blockMatch[1])) !== null) {
    entries.push({ id: m[1], category: m[2], iconUrl: m[3], writeUrl: m[4] });
  }
  return entries;
}

const uiPlatforms = extractLaunchpadPlatforms(launchpadSrc);
const publishableUiPlatforms = uiPlatforms.filter(p => p.id !== 'zip-download');

test('LaunchpadModal.vue registers all 44 platforms across tech, media, cms, global, and tool categories (kuaishou & learnku removed)', () => {
  assert.equal(uiPlatforms.length, 44, `Expected 44 platforms, found ${uiPlatforms.length}`);
  const categories = new Set(uiPlatforms.map(p => p.category));
  assert.deepEqual([...categories].sort(), ['cms', 'global', 'media', 'tech', 'tool']);

  const globalIds = uiPlatforms.filter(p => p.category === 'global').map(p => p.id).sort();
  assert.deepEqual(globalIds, ['devto', 'facebook', 'instagram', 'medium', 'substack', 'twitter']);

  const cmsIds = uiPlatforms.filter(p => p.category === 'cms').map(p => p.id).sort();
  assert.deepEqual(cmsIds, ['metaweblog', 'typecho', 'wordpress']);

  for (const id of ['douyin', 'om', 'sspai', 'smzdm', 'dayu', 'yidian', 'sohufocus']) {
    assert.ok(uiPlatforms.some(p => p.id === id), `Missing domestic platform: ${id}`);
  }
  for (const removedId of ['kuaishou', 'learnku']) {
    assert.ok(!uiPlatforms.some(p => p.id === removedId), `Removed platform still present in LaunchpadModal: ${removedId}`);
  }
});

test('Every platform iconUrl in LaunchpadModal.vue resolves to an existing SVG asset in public/svg/', () => {
  for (const plat of uiPlatforms) {
    const rel = plat.iconUrl.replace(/^\.\//, '');
    const fullPath = path.join(ROOT, 'public', rel);
    assert.ok(fs.existsSync(fullPath), `Missing SVG icon for ${plat.id}: ${fullPath}`);
    const svgText = fs.readFileSync(fullPath, 'utf8');
    assert.match(svgText, /<svg[\s>]/i, `Invalid SVG content for ${plat.id}: ${fullPath}`);
  }
});

test('extension/publish-adapters.js and electron/publish-adapters.cjs are byte-for-byte synced and cover all platforms', () => {
  assert.equal(extAdaptersSrc, electronAdaptersSrc, 'publish-adapters.cjs is out of sync with extension/publish-adapters.js');
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  for (const plat of publishableUiPlatforms) {
    assert.ok(publishAdapters[plat.id], `Missing publish adapter for ${plat.id}`);
    assert.equal(typeof publishAdapters[plat.id].publish, 'function', `Adapter ${plat.id} missing publish()`);
  }
  assert.ok(publishAdapters.wechat && publishAdapters.zhihu && publishAdapters.juejin);
});

test('extension/background.js covers DEFAULT_PLATFORMS_CONFIG, PLATFORM_COOKIE_DOMAINS, and checkLoginStatus for every platform', () => {
  for (const plat of publishableUiPlatforms) {
    assert.match(
      backgroundSrc,
      new RegExp(`id:\\s*'${plat.id}'`),
      `Missing ${plat.id} in extension/background.js DEFAULT_PLATFORMS_CONFIG`
    );
    assert.match(
      backgroundSrc,
      new RegExp(`(?:'${plat.id}'|${plat.id}):\\s*\\[`),
      `Missing ${plat.id} in extension/background.js PLATFORM_COOKIE_DOMAINS`
    );
    assert.match(
      backgroundSrc,
      new RegExp(`platformId === '${plat.id}'`),
      `Missing ${plat.id} in extension/background.js checkLoginStatus`
    );
  }
});

test('electron/desktop-bridge.cjs defines getCookieVal/getActiveCookies and covers every platform', () => {
  assert.match(desktopBridgeSrc, /async function getCookieVal\(/, 'desktop-bridge.cjs must define getCookieVal()');
  assert.match(desktopBridgeSrc, /async function getActiveCookies\(/, 'desktop-bridge.cjs must define getActiveCookies()');
  for (const plat of publishableUiPlatforms) {
    assert.match(
      desktopBridgeSrc,
      new RegExp(`(?:'${plat.id}'|${plat.id}):\\s*'`),
      `Missing ${plat.id} in electron/desktop-bridge.cjs PLATFORM_NAMES`
    );
    assert.match(
      desktopBridgeSrc,
      new RegExp(`(?:'${plat.id}'|${plat.id}):\\s*\\[`),
      `Missing ${plat.id} in electron/desktop-bridge.cjs PLATFORM_COOKIE_DOMAINS`
    );
    assert.match(
      desktopBridgeSrc,
      new RegExp(`platformId === '${plat.id}'`),
      `Missing ${plat.id} in electron/desktop-bridge.cjs checkSingleLogin`
    );
  }
});

test('content-automation.js isExistingDraftUrl distinguishes server-saved drafts from fresh editor routes', () => {
  const blockMatch = automationSrc.match(/const hasDraftParam =[\s\S]*?const isExistingDraftUrl = hasDraftParam \|\| hasDraftPath;/);
  assert.ok(blockMatch, 'Could not find isExistingDraftUrl check block in content-automation.js');
  const checkDraftUrl = (urlStr) => {
    const parsed = new URL(urlStr);
    const ctx = { searchStr: parsed.search, pathStr: parsed.pathname };
    vm.runInNewContext(blockMatch[0] + '; globalThis.__res = isExistingDraftUrl;', ctx);
    return ctx.__res;
  };

  // Fresh editor URLs that MUST NOT be treated as existing server drafts
  const freshEditorUrls = [
    'https://i.cnblogs.com/posts/edit',
    'https://card.weibo.com/article/v5/editor',
    'https://www.nowcoder.com/creation/write/article?type=0&navigation=1',
    'https://juejin.cn/editor/drafts/new',
    'https://mp.csdn.net/mp_blog/creation/editor',
    'https://baijiahao.baidu.com/builder/rc/edit',
    'https://baijiahao.baidu.com/builder/rc/edit?type=news',
    'https://mp.163.com/subscribe_v3/index.html#/article-publish',
    'https://x.com/compose/post',
    'https://www.instagram.com/',
    'https://medium.com/new-story',
    'https://dev.to/new',
    'https://substack.com/publish/post',
    'https://creator.douyin.com/creator-micro/content/post/image',
    'https://sspai.com/write',
    'https://post.smzdm.com/tougao/',
    'https://post.smzdm.com/edit/avgdz029',
    'https://www.douban.com/note/887766/create',
    'https://mp.eastmoney.com/collect/pc_article/index.html#/',
    'https://xie.infoq.cn/draft/415421'
  ];
  for (const url of freshEditorUrls) {
    assert.equal(checkDraftUrl(url), false, `Fresh editor URL falsely skipped as existing draft: ${url}`);
  }

  // Server-saved draft URLs that SHOULD skip DOM re-injection
  const savedDraftUrls = [
    'https://zhuanlan.zhihu.com/p/123456789/edit',
    'https://www.yuque.com/go/doc/987654/edit',
    'https://juejin.cn/editor/drafts/741234567890',
    'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?id=556677',
    'https://mp.toutiao.com/profile_v4/graphic/publish?article_id=12345',
    'https://segmentfault.com/write?draftId=998877'
  ];
  for (const url of savedDraftUrls) {
    assert.equal(checkDraftUrl(url), true, `Saved draft URL not recognized: ${url}`);
  }
});

test('Tab-assisted and newly added adapters return requiresTabFill and formatted social text', async () => {
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const samplePayload = {
    title: 'NiceMD 同步测试标题',
    markdown: '# 标题\n\n这是一段 **加粗文本**，还有 [链接](https://example.com) 和 `code`。',
    html: '<h1>标题</h1><p>这是一段 <strong>加粗文本</strong></p>',
    cover: ''
  };

  const pureTabAssistedIds = [
    'toutiao', 'infoq', 'nowcoder', 'leetcode', 'xiaohongshu',
    'netease', 'douyin', 'om', 'sspai',
    'dayu', 'yidian', 'sohufocus',
    'twitter', 'facebook', 'instagram', 'medium', 'devto', 'substack'
  ];

  for (const id of pureTabAssistedIds) {
    const res = await publishAdapters[id].publish(samplePayload);
    assert.equal(res.requiresTabFill, true, `${id} adapter should return requiresTabFill: true`);
    assert.match(res.postUrl, /^https:\/\//, `${id} adapter should return a valid https postUrl`);
  }

  // Kuaishou and LearnKu adapters must be removed
  assert.equal(publishAdapters.kuaishou, undefined);
  assert.equal(publishAdapters.learnku, undefined);

  // Social adapters should sanitize markdown syntax into readable plain text
  const twRes = await publishAdapters.twitter.publish(samplePayload);
  assert.ok(twRes.markdown && !twRes.markdown.includes('**'), 'Twitter adapter should strip raw bold markdown');
  assert.ok(twRes.markdown.includes('https://example.com'), 'Twitter adapter should preserve link URL');

  const fbRes = await publishAdapters.facebook.publish(samplePayload);
  assert.ok(fbRes.markdown && !fbRes.markdown.includes('**'), 'Facebook adapter should strip raw bold markdown');
  assert.equal(fbRes.postUrl, 'https://www.facebook.com/');

  const lcRes = await publishAdapters.leetcode.publish(samplePayload);
  assert.equal(lcRes.postUrl, 'https://leetcode.cn/post-editor/discuss/create/');

  const igRes = await publishAdapters.instagram.publish(samplePayload);
  assert.ok(igRes.markdown && !igRes.markdown.includes('**'), 'Instagram adapter should strip raw bold markdown');
});

test('manifest.json content-automation.js matches cover newly added & fixed editor domains', () => {
  const automationEntry = manifestJson.content_scripts.find(
    cs => Array.isArray(cs.js) && cs.js.includes('content-automation.js')
  );
  assert.ok(automationEntry, 'content-automation.js entry missing in manifest.json');
  const joined = automationEntry.matches.join('\n');
  for (const host of [
    'mp.163.com',
    'creator.douyin.com',
    'om.qq.com',
    'sspai.com',
    'post.smzdm.com',
    'mp.eastmoney.com',
    'www.douban.com/note/*',
    'www.douban.com/topic/*',
    'mp.dayu.com',
    'mp.yidianzixun.com',
    'mp.focus.cn',
    'x.com',
    'www.facebook.com',
    'www.instagram.com',
    'medium.com',
    'dev.to',
    'substack.com'
  ]) {
    assert.ok(joined.includes(host), `manifest.json content-automation.js missing match for ${host}`);
  }
  assert.ok(!joined.includes('cp.kuaishou.com'), 'manifest.json should not include removed kuaishou domain');
  assert.ok(!joined.includes('learnku.com'), 'manifest.json should not include removed learnku domain');
});

test('App.vue wraps async modals with retry resilience and main.js handles preloadError', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.vue'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(appSrc, /function defineResilientAsyncComponent/);
  assert.match(appSrc, /LaunchpadModal\s*=\s*defineResilientAsyncComponent/);
  assert.match(appSrc, /SettingsModal\s*=\s*defineResilientAsyncComponent/);
  assert.match(mainSrc, /vite:preloadError/);
});

test('X/Twitter login detection resolves real screen_name/display_name without synthetic numeric fallback', () => {
  assert.doesNotMatch(backgroundSrc, /`X 用户 \$\{/);
  assert.doesNotMatch(desktopBridgeSrc, /`X 用户 \$\{/);
  assert.match(backgroundSrc, /verify_credentials\.json/);
  assert.match(backgroundSrc, /window\.__INITIAL_STATE__=/);
  assert.match(backgroundSrc, /NICEMD_GET_X_PROFILE/);
  assert.match(automationSrc, /NICEMD_GET_X_PROFILE/);
  assert.match(desktopBridgeSrc, /verify_credentials\.json/);
  assert.match(desktopBridgeSrc, /window\.__INITIAL_STATE__=/);
});

test('Dev.to, Substack, Facebook login checks and LeetCode writeUrl use live endpoints', () => {
  // Dev.to uses async_info/base_data and user-signed-in fallback
  assert.match(backgroundSrc, /dev\.to\/async_info\/base_data/);
  assert.match(desktopBridgeSrc, /dev\.to\/async_info\/base_data/);
  assert.match(backgroundSrc, /user-signed-in/);
  assert.match(desktopBridgeSrc, /user-signed-in/);

  // Substack no longer calls dead /api/v1/user (404) and uses /settings + preloads-json
  assert.doesNotMatch(backgroundSrc, /substack\.com\/api\/v1\/user/);
  assert.doesNotMatch(desktopBridgeSrc, /substack\.com\/api\/v1\/user/);
  assert.match(backgroundSrc, /preloads-json/);
  assert.match(desktopBridgeSrc, /preloads-json/);

  // Facebook checks c_user + xs and avoids synthetic fallback usernames
  assert.doesNotMatch(backgroundSrc, /`Facebook 用户 \$\{/);
  assert.doesNotMatch(desktopBridgeSrc, /`Facebook 用户 \$\{/);
  assert.match(backgroundSrc, /cookieMap\.get\('c_user'\)/);
  assert.match(backgroundSrc, /NICEMD_GET_FB_PROFILE/);
  assert.match(automationSrc, /NICEMD_GET_FB_PROFILE/);
  assert.match(desktopBridgeSrc, /cookieMap\.get\('c_user'\)/);

  // LeetCode uses real post-editor discuss create URL across UI, background, and adapters
  assert.doesNotMatch(launchpadSrc, /circle\/discuss\/create/);
  assert.doesNotMatch(backgroundSrc, /writeUrl:\s*'[^']*circle\/discuss\/create/);
  assert.doesNotMatch(extAdaptersSrc, /circle\/discuss\/create/);
  assert.match(launchpadSrc, /https:\/\/leetcode\.cn\/post-editor\/discuss\/create\//);
  assert.match(backgroundSrc, /https:\/\/leetcode\.cn\/post-editor\/discuss\/create\//);
  assert.match(automationSrc, /\[data-slate-editor="true"\]/);
  assert.match(automationSrc, /insertFromPaste/);
});

test('51CTO login resolves display nickname and supports cover injection on saved draft URL', () => {
  assert.match(launchpadSrc, /cache\.statuses\['51cto'\]/);
  assert.match(backgroundSrc, /extract51CtoNickname/);
  assert.match(backgroundSrc, /isValid51CtoNickname/);
  assert.match(backgroundSrc, /blog\.51cto\.com\/u_/);
  assert.match(backgroundSrc, /NICEMD_FETCH_IMAGE_DATA_URL/);
  assert.match(desktopBridgeSrc, /extract51CtoNickname/);
  assert.match(desktopBridgeSrc, /isValid51CtoNickname/);
  assert.match(automationSrc, /find51CtoCoverSection/);
  assert.match(automationSrc, /coverOnly:\s*true/);
  assert.match(automationSrc, /NICEMD_FETCH_IMAGE_DATA_URL/);
});

test('InfoQ creates draft via api/v1/draft/create -> /draft/:id and uses ProseMirror + draft-title selectors', () => {
  assert.doesNotMatch(launchpadSrc, /xie\.infoq\.cn\/article\/draft\/new/);
  assert.doesNotMatch(extAdaptersSrc, /xie\.infoq\.cn\/article\/draft\/new/);
  assert.doesNotMatch(desktopBridgeSrc, /xie\.infoq\.cn\/article\/draft\/new/);
  assert.match(launchpadSrc, /https:\/\/xie\.infoq\.cn\/draft/);
  assert.match(extAdaptersSrc, /https:\/\/xie\.infoq\.cn\/api\/v1\/draft\/create/);
  assert.match(extAdaptersSrc, /https:\/\/xie\.infoq\.cn\/draft\/\$\{draftId\}/);
  assert.match(automationSrc, /input\.draft-title/);
  assert.match(automationSrc, /\.gk-editor \.ProseMirror/);
  assert.match(automationSrc, /\.draft-cover input\[type="file"\]/);
});

test('Removed channels (kuaishou & learnku) are cleaned from HomeLandingView, background, desktop-bridge, and content-automation', () => {
  const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/HomeLandingView.vue'), 'utf8');
  assert.doesNotMatch(homeSrc, /learnku/i);
  assert.doesNotMatch(homeSrc, /kuaishou/i);
  assert.doesNotMatch(backgroundSrc, /platformId === 'kuaishou'/);
  assert.doesNotMatch(backgroundSrc, /platformId === 'learnku'/);
  assert.doesNotMatch(desktopBridgeSrc, /platformId === 'kuaishou'/);
  assert.doesNotMatch(desktopBridgeSrc, /platformId === 'learnku'/);
  assert.doesNotMatch(automationSrc, /\bkuaishou:/);
  assert.doesNotMatch(automationSrc, /\blearnku:/);
});

test('Tencent Cloud resolves real nickname via /api/user/session and injects body once without duplicate paste', () => {
  assert.match(backgroundSrc, /cloud\.tencent\.com\/developer\/api\/user\/session/);
  assert.match(desktopBridgeSrc, /cloud\.tencent\.com\/developer\/api\/user\/session/);
  assert.match(backgroundSrc, /cloud\.tencent\.com\/developer\/user\/\$\{devUid\}/);
  assert.match(launchpadSrc, /cache\.statuses\.tencentcloud/);

  // Ensure Tencent Cloud branch in content-automation.js marks bodyDone immediately (no attempts >= 2 loop)
  const tcBlockMatch = automationSrc.match(/(?:else\s+)?if \(platform === 'tencentcloud' \|\| platform === 'tencent-cloud'\) \{[\s\S]*?else if \(platform === 'aliyun'\)/);
  assert.ok(tcBlockMatch, 'Could not locate Tencent Cloud injection block in content-automation.js');
  assert.doesNotMatch(tcBlockMatch[0], /attempts\s*>=\s*2/);
  assert.match(tcBlockMatch[0], /bodyDone\s*=\s*true;/);
});

test('Nowcoder uses /creation/write/article, resolves nickname via /profile/user-info-v2, and avoids cookie UID fallback name', () => {
  assert.doesNotMatch(launchpadSrc, /nowcoder\.com\/creation\/editor/);
  assert.doesNotMatch(extAdaptersSrc, /nowcoder\.com\/creation\/editor/);
  assert.doesNotMatch(desktopBridgeSrc, /nowcoder\.com\/creation\/editor/);
  assert.match(launchpadSrc, /nowcoder\.com\/creation\/write\/article/);
  assert.match(extAdaptersSrc, /nowcoder\.com\/creation\/write\/article/);
  assert.match(backgroundSrc, /nowcoder\.com\/profile\/user-info-v2/);
  assert.match(desktopBridgeSrc, /nowcoder\.com\/profile\/user-info-v2/);
  assert.match(launchpadSrc, /cache\.statuses\.nowcoder/);
});

test('Aliyun falls back to requiresTabFill when putDraft omits aid and excludes search inputs from title selectors', async () => {
  assert.match(extAdaptersSrc, /draftData\.success\s*!==\s*false\s*&&\s*aid/);
  assert.match(automationSrc, /input\[placeholder\*="请填写标题"\]/);
  assert.doesNotMatch(
    automationSrc.match(/aliyun:\s*\{[\s\S]*?\}/)?.[0] || '',
    /(?:^|,)\s*input\s*['"]/,
    'Aliyun title selector must not end with bare input'
  );
  assert.match(automationSrc, /else if \(platform === 'aliyun'\)/);

  // Verify AliyunAdapter falls back cleanly with requiresTabFill: true & title when fetch fails/unauthenticated
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const res = await publishAdapters.aliyun.publish({
    title: '阿里云测试标题',
    markdown: '# 标题\n\n正文内容',
    html: '<h1>标题</h1><p>正文内容</p>',
    cover: ''
  });
  assert.equal(res.requiresTabFill, true);
  assert.equal(res.title, '阿里云测试标题');
  assert.equal(res.postUrl, 'https://developer.aliyun.com/article/new');
});

test('SSPAI login detection reads sspai_jwt_token/sspai_cross_token and falls back to open-tab ssToken query', () => {
  assert.match(backgroundSrc, /sspai_jwt_token/);
  assert.match(backgroundSrc, /sspai_cross_token/);
  assert.match(backgroundSrc, /NICEMD_GET_SSPAI_PROFILE/);
  assert.match(automationSrc, /NICEMD_GET_SSPAI_PROFILE/);
  assert.match(automationSrc, /localStorage\.getItem\('ssToken'\)/);
  assert.match(desktopBridgeSrc, /sspai_jwt_token/);
  assert.match(desktopBridgeSrc, /sspai_cross_token/);
});

test('Baijiahao uses edit?type=news, UEditor/ProseMirror injection, and full-payload requiresTabFill fallback', async () => {
  assert.match(launchpadSrc, /baijiahao\.baidu\.com\/builder\/rc\/edit\?type=news/);
  assert.match(backgroundSrc, /baijiahao\.baidu\.com\/builder\/rc\/edit\?type=news/);
  assert.match(automationSrc, /#ueditor_0/);
  assert.match(automationSrc, /else if \(platform === 'baijiahao'\)/);
  assert.match(automationSrc, /window\.UE\.instants/);

  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const res = await publishAdapters.baijiahao.publish({
    title: '百家号测试标题',
    markdown: '# 标题\n\n正文内容',
    html: '<h1>标题</h1><p>正文内容</p>',
    cover: ''
  });
  assert.equal(res.requiresTabFill, true);
  assert.equal(res.title, '百家号测试标题');
  assert.equal(res.html, '<h1>标题</h1><p>正文内容</p>');
  assert.equal(res.postUrl, 'https://baijiahao.baidu.com/builder/rc/edit?type=news');
});

test('Facebook and Instagram resolve real names via SSR PolarisViewer/CurrentUserInitialData, open tabs, and cache eviction', () => {
  assert.doesNotMatch(backgroundSrc, /Facebook 已登录/);
  assert.doesNotMatch(desktopBridgeSrc, /Facebook 已登录/);
  assert.match(backgroundSrc, /nicemd_fb_profile_cache_v1/);
  assert.match(backgroundSrc, /NICEMD_CACHE_SOCIAL_PROFILE/);
  assert.match(backgroundSrc, /NICEMD_GET_IG_PROFILE/);
  assert.match(backgroundSrc, /PolarisViewer/);
  assert.match(desktopBridgeSrc, /PolarisViewer/);
  assert.match(automationSrc, /extractFacebookPageProfile/);
  assert.match(automationSrc, /extractInstagramPageProfile/);
  assert.match(launchpadSrc, /cache\.statuses\.facebook/);
  assert.match(launchpadSrc, /cache\.statuses\.instagram/);
});

test('Weibo Toutiao attempts draft/save, clamps 32-char title, and falls back to requiresTabFill with title/html/cover', async () => {
  assert.match(extAdaptersSrc, /aj\/editor\/draft\/save/);
  assert.match(automationSrc, /else if \(platform === 'weibo'\)/);
  assert.match(automationSrc, /isExistingDraftUrl && platform !== 'weibo'/);
  assert.doesNotMatch(
    automationSrc.match(/weibo:\s*\{[\s\S]*?\}/)?.[0] || '',
    /(?:^|,)\s*input\s*['"]/,
    'Weibo title selector must not end with bare input'
  );

  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const longTitle = '这是一个超过三十二个字符长度限制的微博头条同步测试文章标题示例内容';
  const res = await publishAdapters.weibo.publish({
    title: longTitle,
    markdown: '# 标题\n\n微博正文内容',
    html: '<h1>标题</h1><p>微博正文内容</p>',
    cover: 'https://example.com/cover.png'
  });
  assert.equal(res.requiresTabFill, true);
  assert.equal(res.title.length, 32);
  assert.equal(res.html, '<h1>标题</h1><p>微博正文内容</p>');
  assert.equal(res.cover, 'https://example.com/cover.png');
  assert.match(res.postUrl, /^https:\/\/card\.weibo\.com\/article\/v5\/editor/);
});

test('Jianshu converts external images via Qiniu upload token (x:protocol=https) and skips upload-images.jianshu.io', async () => {
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|www\.jianshu\.com\/upload_images\/'/);
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  const calls = [];
  let savedNoteBody = null;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ url: u, method: opts.method || 'GET', body: opts.body });
    if (u.includes('cdn.example.com/photo.png')) {
      return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
    }
    if (u.includes('jianshu.com/upload_images/token.json')) {
      return new Response(JSON.stringify({ token: 'qn-tok', key: 'upload_images/123-abc.png' }), { status: 200 });
    }
    if (u.includes('upload.qiniup.com')) {
      assert.ok(opts.body instanceof FormData, 'Qiniu upload must use FormData');
      assert.equal(opts.body.get('x:protocol'), 'https');
      assert.equal(opts.body.get('token'), 'qn-tok');
      return new Response(JSON.stringify({ url: 'https://upload-images.jianshu.io/upload_images/123-abc.png?imageMogr2/auto-orient/strip|imageView2/2/w/1200/format/webp' }), { status: 200 });
    }
    if (u.includes('jianshu.com/author/notebooks')) {
      return new Response(JSON.stringify([{ id: 77, name: '默认文集' }]), { status: 200 });
    }
    if (u.endsWith('/author/notes') && opts.method === 'POST') {
      return new Response(JSON.stringify({ id: 888, autosave_control: 1 }), { status: 200 });
    }
    if (u.includes('/author/notes/888') && opts.method === 'PUT') {
      savedNoteBody = JSON.parse(opts.body);
      return new Response(JSON.stringify({ id: 888 }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const res = await publishAdapters.jianshu.publish({
      title: '简书图片转换测试',
      markdown: '第一张 ![外链](https://cdn.example.com/photo.png)\n第二张 ![已有](https://upload-images.jianshu.io/upload_images/keep.png)',
      html: '<p><img src="https://cdn.example.com/photo.png"></p>',
      cover: ''
    });
    assert.equal(res.postId, '888');
    assert.ok(savedNoteBody && savedNoteBody.content, 'Jianshu note PUT payload should include content');
    assert.ok(savedNoteBody.content.includes('https://upload-images.jianshu.io/upload_images/123-abc.png'), 'External image should be rewritten to jianshu CDN');
    assert.ok(savedNoteBody.content.includes('https://upload-images.jianshu.io/upload_images/keep.png'), 'Existing jianshu image should be preserved');
    assert.equal(calls.filter(c => c.url.includes('cdn.example.com/photo.png')).length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Tencent Cloud converts external images via COS upload-info/tmp-secret to developer.qcloudimg.com and saves draft', async () => {
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|cloud\.tencent\.com\/developer\/'/);
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  let draftPayload = null;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('cdn.example.com/tc.png')) {
      return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
    }
    if (u.includes('/developer/api/common/cos/upload-info')) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          bucket: 'qcloudimg-1251783334',
          region: 'ap-guangzhou',
          objectKey: 'http-save/yehe-1/abc123.png',
          host: 'developer.qcloudimg.com'
        }
      }), { status: 200 });
    }
    if (u.includes('/developer/api/common/cos/tmp-secret')) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          credentials: { tmpSecretId: 'AKID_TEST', tmpSecretKey: 'SECRET_TEST', sessionToken: 'TOKEN_TEST' },
          startTime: Math.floor(Date.now() / 1000) - 10,
          expiredTime: Math.floor(Date.now() / 1000) + 600
        }
      }), { status: 200 });
    }
    if (u.includes('.cos.ap-guangzhou.myqcloud.com/')) {
      assert.equal(opts.method, 'PUT');
      return new Response('', { status: 200 });
    }
    if (u.includes('/developer/api/article/addArticleDraft')) {
      draftPayload = JSON.parse(opts.body);
      return new Response(JSON.stringify({ code: 0, data: { draftId: 456789 } }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const res = await publishAdapters.tencentcloud.publish({
      title: '腾讯云图片测试',
      markdown: '测试图片 ![图](https://cdn.example.com/tc.png)',
      html: '<p><img src="https://cdn.example.com/tc.png"></p>',
      cover: 'https://cdn.example.com/tc.png'
    });
    assert.equal(res.postId, '456789');
    assert.equal(res.postUrl, 'https://cloud.tencent.com/developer/article/write-new?draftId=456789');
    assert.ok(draftPayload && draftPayload.content.includes('https://developer.qcloudimg.com/http-save/yehe-1/abc123.png'));
    assert.ok(draftPayload.content.includes('<!--markdown-->'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Weibo, SSPAI, Douban, and Netease DOM automation fixes cover title, editor, and cover handling', async () => {
  // Weibo title editability + 0/32 structural lookup + placeholder rejection + cover reveal
  assert.match(automationSrc, /function isActualTitleEditable\(/);
  assert.match(automationSrc, /const findWeiboTitleInput\s*=/);
  assert.match(automationSrc, /const isWeiboPlaceholderText\s*=/);
  assert.match(automationSrc, /添加封面\|设置封面\|上传封面/);

  // SSPAI uses #xeditor .x-editor-inst[contenteditable="true"], format text/html, and xel.setData (no bare textarea)
  const sspaiBlock = automationSrc.match(/sspai:\s*\{[\s\S]*?\}/)?.[0] || '';
  assert.match(sspaiBlock, /#xeditor \.x-editor-inst\[contenteditable="true"\]/);
  assert.match(sspaiBlock, /format:\s*'text\/html'/);
  assert.doesNotMatch(sspaiBlock, /editor:\s*'[^']*,\s*textarea/);
  assert.match(automationSrc, /else if \(platform === 'sspai'\)/);
  assert.match(automationSrc, /xel\.setData/);

  // Douban falls back to requiresTabFill on /topic/create?subtype=note + Draft.js editor paste/beforeinput
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const dbRes = await publishAdapters.douban.publish({
    title: '豆瓣测试标题',
    markdown: '豆瓣正文内容',
    html: '<p>豆瓣正文内容</p>',
    cover: ''
  });
  assert.equal(dbRes.requiresTabFill, true);
  assert.equal(dbRes.postUrl, 'https://www.douban.com/topic/create?subtype=note');
  assert.match(automationSrc, /\.public-DraftEditor-content\[contenteditable="true"\]/);
  assert.match(automationSrc, /else if \(platform === 'douban'\)/);

  // Netease matches textarea title (5~64个字 / 标题指南) and cover upload
  const neteaseBlock = automationSrc.match(/netease:\s*\{[\s\S]*?\}/)?.[0] || '';
  assert.match(neteaseBlock, /textarea\[placeholder\*="请输入标题"\]/);
  assert.match(neteaseBlock, /cover:/);
  assert.match(automationSrc, /标题指南/);
  assert.match(automationSrc, /platform === 'netease'/);
});

test('Toutiao and Eastmoney login checks use live endpoints and real response schemas across extension and Electron', () => {
  // Toutiao: dead 404 endpoints removed, live mp/agw/media/get_media_info & creator_center/user_info used
  assert.doesNotMatch(backgroundSrc, /mp\/agw\/creator\/home\/author_info/);
  assert.doesNotMatch(backgroundSrc, /article_meta\/basic_info/);
  assert.doesNotMatch(desktopBridgeSrc, /mp\/agw\/creator\/home\/author_info/);
  assert.doesNotMatch(desktopBridgeSrc, /article_meta\/basic_info/);
  assert.match(backgroundSrc, /mp\/agw\/media\/get_media_info/);
  assert.match(backgroundSrc, /mp\/agw\/creator_center\/user_info/);
  assert.match(desktopBridgeSrc, /mp\/agw\/media\/get_media_info/);
  assert.match(desktopBridgeSrc, /mp\/agw\/creator_center\/user_info/);

  // Eastmoney: reads relatedUid & nickName (live schema), falls back to gbapi UserInfo4jsonp, and has DNR rule for gbapi
  assert.match(backgroundSrc, /r\.relatedUid/);
  assert.match(backgroundSrc, /r\.nickName/);
  assert.match(backgroundSrc, /gbapi\.eastmoney\.com\/userinfo\/api\/user\/UserInfo4jsonp/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|gbapi\.eastmoney\.com\/'/);
  assert.match(desktopBridgeSrc, /r\.relatedUid/);
  assert.match(desktopBridgeSrc, /r\.nickName/);
  assert.match(desktopBridgeSrc, /gbapi\.eastmoney\.com\/userinfo\/api\/user\/UserInfo4jsonp/);
});

test('Eastmoney, Douban, Aliyun, Baijiahao, Sohu, OM, and SMZDM recent fixes are wired across adapters, background, and automation', async () => {
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));

  // 1. Eastmoney uses collect/pc_article/index.html#/ and falls back cleanly to tab fill
  assert.match(launchpadSrc, /https:\/\/mp\.eastmoney\.com\/collect\/pc_article\/index\.html#\//);
  const emRes = await publishAdapters.eastmoney.publish({
    title: '东方财富测试',
    markdown: '# 正文',
    html: '<p>正文</p>',
    cover: ''
  });
  assert.equal(emRes.requiresTabFill, true);
  assert.equal(emRes.postUrl, 'https://mp.eastmoney.com/collect/pc_article/index.html#/');

  // 2. Baijiahao separates title from body editor (never treats title input as body editor)
  assert.match(automationSrc, /const isTitleRelated\s*=/);
  assert.match(automationSrc, /bjhRichCandidates/);

  // 3. Aliyun supports iframe/Monaco/CodeMirror/ProseMirror & isExistingDraftUrl exemption
  assert.match(automationSrc, /platform !== 'aliyun'/);
  assert.match(automationSrc, /platform !== 'smzdm'/);

  // 4. SMZDM adapter resolves /tougao/ redirect to /edit/:id and rejects login redirect
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|post\.smzdm\.com\/'/);
  assert.match(extAdaptersSrc, /post\.smzdm\.com\/edit\//);
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      url: 'https://post.smzdm.com/edit/avgdz029',
      text: async () => '<html></html>'
    });
    const smzdmRes = await publishAdapters.smzdm.publish({
      title: '值得买测试标题',
      markdown: '# 正文',
      html: '<p>正文</p>',
      cover: ''
    });
    assert.equal(smzdmRes.requiresTabFill, true);
    assert.equal(smzdmRes.postId, 'avgdz029');
    assert.equal(smzdmRes.postUrl, 'https://post.smzdm.com/edit/avgdz029');

    globalThis.fetch = async () => ({
      ok: true,
      url: 'https://zhiyou.smzdm.com/user/login?redirect_to=https://post.smzdm.com/tougao/',
      text: async () => ''
    });
    await assert.rejects(
      () => publishAdapters.smzdm.publish({ title: '未登录测试', markdown: 'body', html: '<p>body</p>' }),
      /请先在浏览器中登录什么值得买/
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  // 5. Sohu & OM login detection cover expanded endpoints/cookie fallbacks across extension & Electron
  assert.match(backgroundSrc, /mp\.sohu\.com\/mpbp\/bp\/account\/list/);
  assert.match(desktopBridgeSrc, /mp\.sohu\.com\/mpbp\/bp\/account\/list/);
  assert.match(backgroundSrc, /om\.qq\.com\/HDMessage\/HdMediaInfo/);
  assert.match(desktopBridgeSrc, /om\.qq\.com\/HDMessage\/HdMediaInfo/);

  // 6. SettingsModal renders custom-platforms-only list and wires cloud sync
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/components/SettingsModal.vue'), 'utf8');
  assert.match(settingsSrc, /loadCustomPlatforms/);
  assert.match(settingsSrc, /mergeWithBuiltInPlatforms/);
  assert.match(settingsSrc, /realtimeSyncCustomPlatform/);
  assert.match(settingsSrc, /realtimeDeleteCustomPlatform/);
  assert.match(settingsSrc, /v-for="plat in customPlatforms"/);
});

test('Douban adapter publishes private topic draft via /topic/create?subtype=note + rexxar/api/v2/topic/post (with photo upload) and falls back cleanly', async () => {
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  let postedBody = null;
  let postedHeaders = null;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  try {
    // 1. Authenticated Wechatsync topic API flow: GET /topic/create?subtype=note -> POST upload.douban.com/j/group/topic/add_photo -> POST m.douban.com/rexxar/api/v2/topic/post
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u === 'https://www.douban.com/topic/create?subtype=note') {
        return new Response(
          '<script>window.__INIT__={user: {"id": "12345678", "name": "豆友"}, upload_auth_token: "tok-xyz", ck: "Ab12"};</script>',
          { status: 200 }
        );
      }
      if (u.includes('cdn.example.com/db.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u === 'https://upload.douban.com/j/group/topic/add_photo') {
        assert.ok(opts.body instanceof FormData);
        assert.equal(opts.body.get('ck'), 'Ab12');
        assert.equal(opts.body.get('upload_auth_token'), 'tok-xyz');
        return new Response(JSON.stringify({ photo: { id: 'p77', url: 'https://img9.doubanio.com/view/group_topic/l/public/p77.jpg', thumb: 'https://img9.doubanio.com/view/group_topic/m/public/p77.jpg', width: 800, height: 600 } }), { status: 200 });
      }
      if (u === 'https://m.douban.com/rexxar/api/v2/topic/post') {
        postedHeaders = opts.headers;
        postedBody = JSON.parse(opts.body);
        return new Response(JSON.stringify({ id: '90123456', url: 'https://www.douban.com/topic/90123456/' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };

    const res = await publishAdapters.douban.publish({
      title: '豆瓣日记同步测试',
      markdown: '# 一级标题\n\n包含 **加粗** 和 [链接](https://easymd.xiaofucode.com/)\n\n> 引用段落\n\n- 列表项一\n\n![插图](https://cdn.example.com/db.png)\n\n```js\nconst a = 1;\n```',
      html: '<p>fallback</p>'
    });

    assert.ok(!res.requiresTabFill, 'Direct Douban topic/post should not require tab fill');
    assert.equal(res.postId, '90123456');
    assert.equal(res.postUrl, 'https://www.douban.com/topic/90123456/edit');
    assert.equal(res.draftOnly, true);
    assert.ok(postedBody, 'Should POST JSON payload to rexxar/api/v2/topic/post');
    assert.equal(postedHeaders['X-CSRF-TOKEN'], 'Ab12');
    assert.equal(postedBody.title, '豆瓣日记同步测试');
    assert.equal(postedBody.subtype, 'note');
    assert.equal(postedBody.accessible, 'private');
    assert.equal(postedBody.image_ids, '1_p77');

    const draftJson = JSON.parse(postedBody.content);
    assert.ok(Array.isArray(draftJson.blocks) && draftJson.blocks.length >= 6);
    assert.equal(draftJson.blocks[0].type, 'header-one');
    assert.equal(draftJson.blocks[0].text, '一级标题');
    assert.ok(draftJson.blocks.some(b => b.type === 'blockquote' && b.text === '引用段落'));
    assert.ok(draftJson.blocks.some(b => b.type === 'unordered-list-item' && b.text === '列表项一'));
    assert.ok(draftJson.blocks.some(b => b.type === 'code-block' && b.text.includes('const a = 1;')));
    assert.ok(draftJson.blocks.some(b => b.type === 'atomic'));
    const entities = Object.values(draftJson.entityMap);
    assert.ok(entities.some(e => e.type === 'LINK' && e.data.url === 'https://easymd.xiaofucode.com/'));
    assert.ok(entities.some(e => e.type === 'IMAGE' && e.data.id === 'p77' && e.data.url === 'https://img9.doubanio.com/view/group_topic/l/public/p77.jpg'));

    // 2. Non-JSON HTML response from rexxar/api/v2/topic/post MUST fall back to requiresTabFill: true
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u === 'https://www.douban.com/topic/create?subtype=note') {
        return new Response('<script>user: {"id": "123"}, ck: "Ab12"</script>', { status: 200 });
      }
      if (u === 'https://m.douban.com/rexxar/api/v2/topic/post') {
        return new Response('<html><body>需要验证</body></html>', { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const htmlFbRes = await publishAdapters.douban.publish({
      title: '非JSON回退测试',
      markdown: '正文内容',
      html: '<p>正文内容</p>'
    });
    assert.equal(htmlFbRes.requiresTabFill, true);
    assert.equal(htmlFbRes.postUrl, 'https://www.douban.com/topic/create?subtype=note');

    // 3. Fallback flow when /topic/create?subtype=note returns 403
    globalThis.fetch = async () => new Response('Forbidden', { status: 403 });
    const fbRes = await publishAdapters.douban.publish({
      title: '回退标题',
      markdown: '回退正文',
      html: '<p>回退正文</p>'
    });
    assert.equal(fbRes.requiresTabFill, true);
    assert.equal(fbRes.postUrl, 'https://www.douban.com/topic/create?subtype=note');
    assert.equal(fbRes.title, '回退标题');
  } finally {
    globalThis.fetch = origFetch;
  }

  // Content automation + manifest + DNR rules cover Douban topic & note routes
  assert.match(automationSrc, /platform !== 'douban'/);
  assert.match(automationSrc, /findDoubanTitleInput/);
  assert.match(automationSrc, /findDoubanBodyEditor/);
  assert.match(automationSrc, /doubanBodyAttempts/);
  assert.match(automationSrc, /if \(platform !== 'douban'\)\s*\{\s*chrome\.storage\.local\.remove\(storageKey\)/);
  assert.ok(manifestJson.content_scripts[1].matches.includes('https://*.douban.com/note/*'));
  assert.ok(manifestJson.content_scripts[1].matches.includes('https://www.douban.com/topic/*'));
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|m\.douban\.com\/rexxar\/api\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|www\.douban\.com\/j\/note\/'/);
});

test('Extension icons, Eastmoney unconditional migration, EasyMD URL, and popup preview/utilities are configured', () => {
  // 1. Eastmoney migrates unconditionally when writeUrl differs from default
  assert.match(backgroundSrc, /if \(defaultPlat\.id === 'eastmoney'\)\s*\{\s*if \(match\.writeUrl !== defaultPlat\.writeUrl\)/);

  // 2. EasyMD editor URL https://easymd.xiaofucode.com/ wired in background, manifest, and popup
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8'));
  const popupHtml = fs.readFileSync(path.join(ROOT, 'extension/popup.html'), 'utf8');
  const popupJs = fs.readFileSync(path.join(ROOT, 'extension/popup.js'), 'utf8');

  assert.match(backgroundSrc, /https:\/\/easymd\.xiaofucode\.com\//);
  assert.match(popupJs, /https:\/\/easymd\.xiaofucode\.com\//);
  assert.ok(manifestJson.content_scripts[0].matches.includes('https://easymd.xiaofucode.com/*'));
  assert.ok(manifestJson.content_scripts[2].exclude_matches.includes('https://easymd.xiaofucode.com/*'));

  // 3. Extension icon PNG assets exist and are registered in manifest.json
  for (const size of ['16', '32', '48', '128']) {
    const iconRel = manifestJson.icons[size];
    assert.equal(iconRel, `icons/icon${size}.png`);
    assert.equal(manifestJson.action.default_icon[size], `icons/icon${size}.png`);
    const iconAbs = path.join(ROOT, 'extension', iconRel);
    assert.ok(fs.existsSync(iconAbs), `Missing icon file ${iconRel}`);
    assert.ok(fs.statSync(iconAbs).size > 200, `Icon ${iconRel} is unexpectedly small`);
  }

  // 4. Popup UI includes preview switcher, search/filter, copy/download utilities, and zero window.alert
  assert.match(popupHtml, /id="btn-mode-preview"/);
  assert.match(popupHtml, /id="ext-preview"/);
  assert.match(popupHtml, /id="channel-search"/);
  assert.match(popupHtml, /id="btn-copy-md"/);
  assert.match(popupHtml, /id="btn-download-md"/);
  assert.match(popupHtml, /id="btn-copy-page-link"/);
  assert.doesNotMatch(popupJs, /\balert\s*\(/, 'Popup must use inline toast instead of window.alert');
  assert.match(popupJs, /sanitizePreviewHtml/);
  assert.match(popupJs, /chrome\.runtime\.getManifest/);
});

test('Sohu uses v4 draft API and addarticle?contentStatus=1 fallback without addmoment or deprecated /mpbp/bp/article/write, and InfoQ preserves title cleanly', async () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/components/SettingsModal.vue'), 'utf8');
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8'));

  assert.doesNotMatch(launchpadSrc, /mp\.sohu\.com\/mpbp\/bp\/article\/write/);
  assert.doesNotMatch(settingsSrc, /mp\.sohu\.com\/mpbp\/bp\/article\/write/);
  assert.doesNotMatch(extAdaptersSrc, /mp\.sohu\.com\/mpbp\/bp\/article\/save/);
  assert.doesNotMatch(extAdaptersSrc, /mp\.sohu\.com\/mpfe\/v3\/main\/news\/edit/);
  assert.doesNotMatch(extAdaptersSrc, /mp\.sohu\.com\/mpfe\/v4\/contentManagement\/news\/addmoment/);
  assert.match(launchpadSrc, /https:\/\/mp\.sohu\.com\/mpfe\/v4\/contentManagement\/news\/addarticle\?contentStatus=1/);
  assert.match(settingsSrc, /https:\/\/mp\.sohu\.com\/mpfe\/v4\/contentManagement\/news\/addarticle\?contentStatus=1/);
  assert.match(backgroundSrc, /https:\/\/mp\.sohu\.com\/mpfe\/v4\/contentManagement\/news\/addarticle\?contentStatus=1/);
  assert.match(backgroundSrc, /if \(defaultPlat\.id === 'sohu'\)\s*\{\s*if \(match\.writeUrl !== defaultPlat\.writeUrl\)/);
  assert.match(backgroundSrc, /function normalizePlatformsConfig\(/);
  assert.match(backgroundSrc, /getNormalizedPlatformsConfig\(/);
  assert.ok(manifestJson.content_scripts[1].matches.includes('https://mp.sohu.com/*'));

  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  try {
    // 1. Sohu v4 API success path
    let v4Headers = null;
    let v4Body = null;
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('/mpbp/bp/account/list')) {
        return new Response(JSON.stringify({ code: 2000000, data: { data: [{ accounts: [{ id: '123456', nickName: '测试搜狐号' }] }] } }), { status: 200 });
      }
      if (u.includes('/mpbp/bp/news/v4/news/draft/v2?accountId=123456')) {
        v4Headers = opts.headers;
        v4Body = JSON.parse(opts.body);
        return new Response(JSON.stringify({ success: true, data: 88990011 }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const v4Res = await publishAdapters.sohu.publish({
      title: '搜狐号v4直存测试',
      markdown: '正文',
      html: '<p>正文</p>'
    });
    assert.equal(v4Res.requiresTabFill, false);
    assert.equal(v4Res.postId, '88990011');
    assert.equal(v4Res.postUrl, 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?spm=smmp.articlelist.0.0&contentStatus=2&id=88990011');
    assert.ok(v4Headers && v4Headers['dv-id'] && v4Headers['sp-cm']);
    assert.equal(v4Body.title, '搜狐号v4直存测试');
    assert.equal(v4Body.accountId, 123456);

    // 2. Sohu fallback to v4 addarticle?contentStatus=1 when API fails
    globalThis.fetch = async () => new Response('{}', { status: 404 });
    const res = await publishAdapters.sohu.publish({
      title: '搜狐号测试',
      markdown: '正文',
      html: '<p>正文</p>'
    });
    assert.equal(res.requiresTabFill, true);
    assert.equal(res.postUrl, 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1');
    assert.equal(res.title, '搜狐号测试');

    // 3. InfoQ adapter returns title & automation uses dedicated title finder without bare input[type="text"]
    globalThis.fetch = async (url) => {
      if (String(url).includes('/api/v1/draft/create')) {
        return new Response(JSON.stringify({ code: 0, data: { id: 'iq7788' } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const iqRes = await publishAdapters.infoq.publish({
      title: 'InfoQ 标题测试',
      markdown: '# 正文',
      html: '<h1>正文</h1>',
      cover: 'https://example.com/c.png'
    });
    assert.equal(iqRes.postId, 'iq7788');
    assert.equal(iqRes.postUrl, 'https://xie.infoq.cn/draft/iq7788');
    assert.equal(iqRes.requiresTabFill, true);
    assert.equal(iqRes.title, 'InfoQ 标题测试');
  } finally {
    globalThis.fetch = origFetch;
  }

  const infoqSelectorMatch = automationSrc.match(/infoq:\s*\{[\s\S]*?format:\s*'text\/html'\s*\}/);
  assert.ok(infoqSelectorMatch, 'SELECTORS.infoq must exist');
  assert.doesNotMatch(infoqSelectorMatch[0], /input\[type="text"\]/, 'InfoQ title selector must not use bare input[type="text"]');
  assert.match(infoqSelectorMatch[0], /textarea\[placeholder\*="请输入标题"\]/);
  assert.match(infoqSelectorMatch[0], /data-placeholder\*="请输入标题"/);
  assert.match(automationSrc, /findInfoqTitleInput/);
  assert.match(automationSrc, /infoqTitleVerifiedTicks/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.vue'), 'utf8');
  assert.match(appSrc, /prependImportedRootDocument/);
  const importHandlerMatch = appSrc.match(/NICEMD_GET_PENDING_IMPORT_RESPONSE[\s\S]{0,1500}soundEngine\.playChime/);
  assert.ok(importHandlerMatch, 'App.vue must handle NICEMD_GET_PENDING_IMPORT_RESPONSE');
  assert.doesNotMatch(importHandlerMatch[0], /markdownContent\.value\s*=/);

  // Sohu body verification, compact addmoment paragraphs & "上传图片" cover support
  assert.match(automationSrc, /getSohuBodyText/);
  assert.match(automationSrc, /compactSohuMomentText/);
  assert.match(automationSrc, /sohuBodyAttempts/);
  assert.match(automationSrc, /hasSohuCoverPreview/);
  assert.match(automationSrc, /上传图片/);
  assert.match(extAdaptersSrc, /getSohuAuthHeaders/);
  assert.match(extAdaptersSrc, /cover:\s*uploadedCover/);
});

test('background.js declarativeNetRequest session rules have strictly unique IDs and App.vue removes FloatingPetalDock', () => {
  const dnrMatch = backgroundSrc.match(/async function registerNetRequestRules\(\) \{([\s\S]*?)\n\}/);
  assert.ok(dnrMatch, 'Could not find registerNetRequestRules in extension/background.js');
  const ids = [...dnrMatch[1].matchAll(/\bid:\s*(\d+)\s*,/g)].map(m => Number(m[1]));
  assert.ok(ids.length >= 40, `Expected at least 40 DNR rules, found ${ids.length}`);
  const seen = new Set();
  const duplicates = [];
  for (const id of ids) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `Duplicate declarativeNetRequest rule IDs found: ${duplicates.join(', ')}`);
  assert.match(dnrMatch[1], /registerNetRequestRules\._inFlight/);
  assert.match(dnrMatch[1], /getSessionRules/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.vue'), 'utf8');
  assert.doesNotMatch(appSrc, /FloatingPetalDock/);
});

test('Upgraded Wechatsync channels (Eastmoney, SSPAI, Xueqiu, Woshipm) use live draft and image APIs', async () => {
  const { publishAdapters, markdownToXueqiuHtml } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  const origGetCookieValue = publishAdapters.eastmoney.getCookieValue;
  const origSspaiGetCookie = publishAdapters.sspai.getCookieValue;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  try {
    // 1. Eastmoney direct SaveDraft API flow with ct/ut cookies
    publishAdapters.eastmoney.getCookieValue = async (_url, name) => (name === 'ct' ? 'ct_tok' : (name === 'ut' ? 'ut_tok' : ''));
    const emCalls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      emCalls.push({ u, method: opts.method || 'GET', body: opts.body });
      if (u.includes('cdn.example.com/em.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u.includes('gbapi.eastmoney.com/iimage/image/byLink')) {
        return new Response(JSON.stringify({ code: 200, data: { url: 'https://gbres.dfcfw.com/img/em1.png' } }), { status: 200 });
      }
      if (u.includes('emfront.eastmoney.com/apifront/Tran/GetData')) {
        return new Response(JSON.stringify({
          RRquestSuccess: true,
          RCode: 200,
          RData: JSON.stringify({ error_code: 0, draft_id: 'EM9988' })
        }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const emRes = await publishAdapters.eastmoney.publish({
      title: '东方财富直存草稿测试',
      markdown: '正文',
      html: '<p>测试<img src="https://cdn.example.com/em.png"></p>'
    });
    assert.ok(!emRes.requiresTabFill, 'Direct Eastmoney SaveDraft should not require tab fill');
    assert.equal(emRes.postId, 'EM9988');
    assert.equal(emRes.postUrl, 'https://mp.eastmoney.com/collect/pc_article/index.html#/?id=EM9988');
    assert.equal(emCalls.filter(c => c.u.includes('emfront.eastmoney.com/apifront/Tran/GetData')).length, 2);

    // 2. SSPAI direct API draft flow with JWT cookie + Qiniu upload
    publishAdapters.sspai.getCookieValue = async (_url, name) => (name === 'sspai_jwt_token' ? 'jwt.token.abc' : '');
    let sspaiBody = null;
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('cdn.example.com/sp.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u.includes('sspai.com/api/v1/matrix/editor/attachment/upload/token/get')) {
        return new Response(JSON.stringify({ error: 0, data: { token: 'qn-sp', key: '2026/sp.png' } }), { status: 200 });
      }
      if (u.includes('upload.qiniup.com')) {
        return new Response(JSON.stringify({ key: '2026/sp.png' }), { status: 200 });
      }
      if (u.includes('sspai.com/api/v1/matrix/editor/article/add')) {
        sspaiBody = JSON.parse(opts.body);
        return new Response(JSON.stringify({ error: 0, data: { id: 54321 } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const spRes = await publishAdapters.sspai.publish({
      title: '少数派直存草稿',
      markdown: '## 副标题\n\n![图](https://cdn.example.com/sp.png)',
      html: '<h2>副标题</h2>'
    });
    assert.ok(!spRes.requiresTabFill, 'Direct SSPAI article/add should not require tab fill');
    assert.equal(spRes.postId, '54321');
    assert.equal(spRes.postUrl, 'https://sspai.com/write#54321');
    assert.ok(sspaiBody && sspaiBody.body.includes('https://cdnfile.sspai.com/2026/sp.png'));

    // 3. Xueqiu markdownToXueqiuHtml + /xq/statuses/draft/save.json
    const xqHtml = markdownToXueqiuHtml('# 标题\n\n**重点** [链接](https://xueqiu.com)');
    assert.match(xqHtml, /<h4>标题<\/h4>/);
    assert.match(xqHtml, /<b>重点<\/b>/);
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('mp.xueqiu.com/xq/statuses/draft/save.json')) {
        assert.match(String(opts.body), /title=/);
        return new Response(JSON.stringify({ id: 778899 }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const xqRes = await publishAdapters.xueqiu.publish({
      title: '雪球专栏测试',
      markdown: '# 标题\n\n正文内容'
    });
    assert.equal(xqRes.postId, '778899');
    assert.equal(xqRes.postUrl, 'https://mp.xueqiu.com/write/draft/778899');

    // 4. Woshipm wp-admin/admin-ajax.php + upyun upload
    let woshipmBody = null;
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u === 'https://www.woshipm.com/writing') {
        return new Response('<script>var cfg={"jltoken":"jl-999"};</script>', { status: 200 });
      }
      if (u.includes('cdn.example.com/pm.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u.includes('woshipm.com/tensorflow/upyun/upload')) {
        assert.equal(opts.headers.jlstar, 'Bearer jl-999');
        return new Response(JSON.stringify({ data: [{ url: 'https://image.woshipm.com/wp-files/pm.png' }] }), { status: 200 });
      }
      if (u.includes('woshipm.com/wp-admin/admin-ajax.php')) {
        woshipmBody = new URLSearchParams(opts.body);
        return new Response(JSON.stringify({ post_id: 665544, url: 'https://www.woshipm.com/writing?pid=665544' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const pmRes = await publishAdapters.woshipm.publish({
      title: '产品经理直存测试',
      html: '<p><img src="https://cdn.example.com/pm.png"></p>'
    });
    assert.equal(pmRes.postId, '665544');
    assert.equal(pmRes.postUrl, 'https://www.woshipm.com/writing?pid=665544');
    assert.equal(woshipmBody.get('action'), 'add_draft');
    assert.ok(woshipmBody.get('post_content').includes('https://image.woshipm.com/wp-files/pm.png'));
  } finally {
    globalThis.fetch = origFetch;
    publishAdapters.eastmoney.getCookieValue = origGetCookieValue;
    publishAdapters.sspai.getCookieValue = origSspaiGetCookie;
  }

  // Structural assertions for other upgraded channels & DNR rules
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|emfront\.eastmoney\.com\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|picupload\.weibo\.com\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|woshipm\.com\/wp-admin\/admin-ajax\.php'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|mp\.dayu\.com\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|mp\.yidianzixun\.com\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|mp\.focus\.cn\/'/);
});

test('Self-hosted CMS XML-RPC helpers validate URLs strictly and WordPress/Typecho/MetaWeblog adapters publish drafts with image uploads', async () => {
  const {
    publishAdapters,
    escapeXml,
    validateCmsUrl,
    buildXmlRpcRequest,
    parseXmlRpcResponse,
    parseXmlRpcUploadUrl
  } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));

  // 1. URL validation rejects dangerous schemes and embedded credentials
  assert.equal(validateCmsUrl('https://blog.example.com///'), 'https://blog.example.com');
  assert.equal(validateCmsUrl('http://localhost:8080/wp'), 'http://localhost:8080/wp');
  assert.throws(() => validateCmsUrl(''), /不能为空/);
  assert.throws(() => validateCmsUrl('javascript:alert(1)'), /仅支持 http:\/\/ 或 https:\/\//);
  assert.throws(() => validateCmsUrl('file:///etc/passwd'), /仅支持 http:\/\/ 或 https:\/\//);
  assert.throws(() => validateCmsUrl('https://user:pass@blog.example.com'), /内嵌账号密码/);

  // 2. XML escaping, request building, and response parsing
  assert.equal(escapeXml(`<tag attr="1" & '2'>`), '&lt;tag attr=&quot;1&quot; &amp; &apos;2&apos;&gt;');
  const reqXml = buildXmlRpcRequest('wp.newPost', [0, 'admin', 'sec&ret', { post_title: 'A < B', draft: true }]);
  assert.match(reqXml, /<methodName>wp\.newPost<\/methodName>/);
  assert.match(reqXml, /<string>sec&amp;ret<\/string>/);
  assert.match(reqXml, /<string>A &lt; B<\/string>/);
  assert.match(reqXml, /<boolean>1<\/boolean>/);

  assert.deepEqual(
    parseXmlRpcResponse('<methodResponse><params><param><value><string>42</string></value></param></params></methodResponse>'),
    { success: true, value: '42' }
  );
  assert.equal(
    parseXmlRpcResponse('<methodResponse><fault><value><struct><member><name>faultString</name><value><string>Bad login</string></value></member></struct></value></fault></methodResponse>').success,
    false
  );
  assert.deepEqual(
    parseXmlRpcUploadUrl('<struct><member><name>url</name><value><string>https://blog.example.com/uploads/a.png</string></value></member></struct>'),
    { success: true, url: 'https://blog.example.com/uploads/a.png' }
  );

  // 3. WordPress, Typecho, MetaWeblog end-to-end XML-RPC publish flows
  const origFetch = globalThis.fetch;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  try {
    let lastWpPostXml = '';
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('cdn.example.com/cms.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u === 'https://wp.example.com/xmlrpc.php') {
        const body = String(opts.body || '');
        if (body.includes('<methodName>wp.uploadFile</methodName>')) {
          return new Response('<methodResponse><params><param><value><struct><member><name>url</name><value><string>https://wp.example.com/wp-content/uploads/cms.png</string></value></member></struct></value></param></params></methodResponse>', { status: 200 });
        }
        if (body.includes('<methodName>wp.newPost</methodName>')) {
          lastWpPostXml = body;
          return new Response('<methodResponse><params><param><value><string>108</string></value></param></params></methodResponse>', { status: 200 });
        }
      }
      if (u === 'https://tc.example.com/action/xmlrpc') {
        const body = String(opts.body || '');
        if (body.includes('<methodName>metaWeblog.newPost</methodName>')) {
          return new Response('<methodResponse><params><param><value><i4>0</i4></value></param></params></methodResponse>', { status: 200 });
        }
        if (body.includes('<methodName>metaWeblog.getRecentPosts</methodName>')) {
          return new Response('<methodResponse><params><param><value><array><data><value><struct><member><name>postid</name><value><int>205</int></value></member></struct></value></data></array></value></param></params></methodResponse>', { status: 200 });
        }
      }
      if (u === 'https://mw.example.com/custom-rpc') {
        return new Response('<methodResponse><params><param><value><string>309</string></value></param></params></methodResponse>', { status: 200 });
      }
      return new Response('', { status: 404 });
    };

    const wpRes = await publishAdapters.wordpress.publish({
      title: 'WordPress 草稿',
      html: '<p><img src="https://cdn.example.com/cms.png"></p>',
      cmsCredentials: { url: 'https://wp.example.com', username: 'admin', password: 'app-password' }
    });
    assert.equal(wpRes.postId, '108');
    assert.equal(wpRes.postUrl, 'https://wp.example.com/wp-admin/post.php?post=108&action=edit');
    assert.ok(lastWpPostXml.includes('https://wp.example.com/wp-content/uploads/cms.png'));

    const tcRes = await publishAdapters.typecho.publish({
      title: 'Typecho 草稿',
      markdown: '# 正文',
      cmsCredentials: { url: 'https://tc.example.com', username: 'admin', password: 'secret' }
    });
    assert.equal(tcRes.postId, '205');
    assert.equal(tcRes.postUrl, 'https://tc.example.com/admin/write-post.php?cid=205');

    const mwRes = await publishAdapters.metaweblog.publish({
      title: 'MetaWeblog 草稿',
      html: '<p>Hello</p>',
      cmsCredentials: { url: 'https://mw.example.com', endpoint: 'https://mw.example.com/custom-rpc', username: 'u', password: 'p' }
    });
    assert.equal(mwRes.postId, '309');
    assert.equal(mwRes.postUrl, 'https://mw.example.com/?p=309');
  } finally {
    globalThis.fetch = origFetch;
  }

  // LaunchpadModal never stores CMS passwords in localStorage
  assert.doesNotMatch(launchpadSrc, /localStorage\.setItem\([^)]*password/i);
  assert.match(launchpadSrc, /nicemd_cms_meta_v1/);
});

test('Douban login check extracts nested user JSON cleanly, strips Origin from generic GET DNR rule, and includes fallbacks', () => {
  // 1. Broken non-greedy userMatch JSON.parse must be gone, replaced by balanced-brace extractor
  assert.doesNotMatch(backgroundSrc, /const user = JSON\.parse\(userMatch\[1\]\)/);
  assert.doesNotMatch(desktopBridgeSrc, /const user = JSON\.parse\(userMatch\[1\]\)/);
  assert.match(backgroundSrc, /extractBalancedJsonObject/);
  assert.match(desktopBridgeSrc, /extractBalancedJsonObject/);

  // 2. DNR rule 5 (||douban.com) must NOT inject Origin header onto generic GET HTML fetches
  const rule5Match = backgroundSrc.match(/id:\s*5,\s*priority:\s*1,[\s\S]*?urlFilter:\s*'\|\|douban\.com'[\s\S]*?\}/);
  assert.ok(rule5Match, 'Could not locate DNR rule 5 in background.js');
  assert.doesNotMatch(rule5Match[0], /header:\s*'Origin'/, 'DNR rule 5 must not inject Origin on generic douban.com GETs');
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|upload\.douban\.com\/'/);

  // 3. Execute background.js balanced-brace extractor against real nested Douban user payload (loc:{name} before user.name)
  const fnMatch = backgroundSrc.match(/const extractBalancedJsonObject = \(src, startIdx\) => \{[\s\S]*?\n            \};/);
  assert.ok(fnMatch, 'Could not extract extractBalancedJsonObject from background.js');
  const extractBalancedJsonObject = vm.runInNewContext(`(${fnMatch[0].replace(/^const extractBalancedJsonObject = /, '').replace(/;$/, '')})`);
  const sampleDoubanTopicHtml = `<script>window.__INIT__={user: {"id": "23456789", "loc": {"id": "108288", "name": "\\u5317\\u4eac"}, "name": "\\u8c46\\u74e3\\u4f5c\\u8005", "avatar": "https:\\/\\/img1.doubanio.com\\/icon\\/up23456789-1.jpg"}, ck: "Xy9z"};</script>`;
  const keyMatch = sampleDoubanTopicHtml.match(/(?:^|[,{\s])"?user"?\s*:\s*\{/);
  assert.ok(keyMatch);
  const rawObj = extractBalancedJsonObject(sampleDoubanTopicHtml, keyMatch.index + keyMatch[0].length - 1);
  const parsedUser = JSON.parse(rawObj);
  assert.equal(parsedUser.id, '23456789');
  assert.equal(parsedUser.name, '豆瓣作者');
  assert.equal(parsedUser.avatar, 'https://img1.doubanio.com/icon/up23456789-1.jpg');

  // 4. Both extension and Electron include verified dbcl2+ck fallback and LaunchpadModal has explicit loginUrl
  assert.match(backgroundSrc, /const ckCookie = dbCookies\.find/);
  assert.match(desktopBridgeSrc, /const ckCookie = dbCookies\.find/);
  assert.match(launchpadSrc, /loginUrl:\s*'https:\/\/accounts\.douban\.com\/passport\/login'/);
  assert.match(launchpadSrc, /const targetUrl = platform\.loginUrl \|\| platform\.writeUrl/);
});

test('SohuFocus uses live Focus.cn auth endpoints, DNR rules, pcLogin URL, and mp-fe-pc draft adapter; Dayu & Yidian match live fields', async () => {
  // 1. Dead mp.focus.cn/api/user/info removed from both extension and Electron
  assert.doesNotMatch(backgroundSrc, /mp\.focus\.cn\/api\/user\/info/);
  assert.doesNotMatch(desktopBridgeSrc, /mp\.focus\.cn\/api\/user\/info/);

  // 2. Live verified Focus.cn endpoints & DNR rules present in both
  for (const ep of [
    'https://mp-fe-pc.focus.cn/user/status',
    'https://login.focus.cn/passport/getUserInfo',
    'https://u.focus.cn/api/v1/user'
  ]) {
    assert.ok(backgroundSrc.includes(ep), `background.js missing SohuFocus endpoint: ${ep}`);
    assert.ok(desktopBridgeSrc.includes(ep), `desktop-bridge.cjs missing SohuFocus endpoint: ${ep}`);
  }
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|mp-fe-pc\.focus\.cn\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|login\.focus\.cn\/'/);
  assert.match(backgroundSrc, /urlFilter:\s*'\|\|u\.focus\.cn\/'/);
  assert.match(launchpadSrc, /loginUrl:\s*'https:\/\/login\.focus\.cn\/pcLogin'/);

  // 3. Dayu & Yidian live fields (weMediaName/wmAvator and window.mpuser/media_name)
  assert.match(backgroundSrc, /weMediaName/);
  assert.match(backgroundSrc, /wmAvator/);
  assert.match(desktopBridgeSrc, /weMediaName/);
  assert.match(desktopBridgeSrc, /wmAvator/);
  assert.match(backgroundSrc, /window\\\.mpuser/);
  assert.match(desktopBridgeSrc, /window\\\.mpuser/);

  // 4. SohuFocusAdapter direct publish via mp-fe-pc.focus.cn + image upload + tab-fill fallback
  const { publishAdapters } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const origFetch = globalThis.fetch;
  const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let publishedBody = null;
  try {
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u === 'https://mp-fe-pc.focus.cn/user/status') {
        return new Response(JSON.stringify({ code: 200, data: { uid: 9988, accountName: '焦点号测试' } }), { status: 200 });
      }
      if (u.includes('cdn.example.com/focus.png')) {
        return new Response(tinyPng, { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (u === 'https://mp-fe-pc.focus.cn/common/image/upload?type=2') {
        assert.ok(opts.body instanceof FormData);
        return new Response(JSON.stringify({ code: 200, data: '/2026/05/abc.png' }), { status: 200 });
      }
      if (u === 'https://mp-fe-pc.focus.cn/news/info/publishNewsInfo') {
        publishedBody = JSON.parse(opts.body);
        return new Response(JSON.stringify({ code: 200, data: 667788 }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };

    const res = await publishAdapters.sohufocus.publish({
      title: '搜狐焦点草稿测试',
      markdown: '正文',
      html: '<p>正文<img src="https://cdn.example.com/focus.png"></p>',
      cover: ''
    });
    assert.ok(!res.requiresTabFill);
    assert.equal(res.postId, '667788');
    assert.equal(res.postUrl, 'https://mp.focus.cn/fe/index.html#/info/subinfo/667788');
    assert.equal(publishedBody.status, 4);
    assert.ok(publishedBody.content.includes('https://t-img.51f.com/sh740wsh/2026/05/abc.png'));

    // Unauthenticated fallback
    globalThis.fetch = async () => new Response(JSON.stringify({ code: 401 }), { status: 200 });
    const fb = await publishAdapters.sohufocus.publish({
      title: '焦点回退标题',
      markdown: '正文',
      html: '<p>正文</p>'
    });
    assert.equal(fb.requiresTabFill, true);
    assert.equal(fb.postUrl, 'https://mp.focus.cn/fe/index.html#/info/publish');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('CMS XML-RPC rejects non-XML 200 HTML, respects custom endpoints, extracts blogName, and Typecho falls back to /index.php/action/xmlrpc; Dayu/Yidian strip GET Origin', async () => {
  const { publishAdapters, parseXmlRpcResponse } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));

  // 1. parseXmlRpcResponse MUST reject 200 HTML / non-XML payloads
  const htmlRes = parseXmlRpcResponse('<!DOCTYPE html><html><body>Not XML-RPC</body></html>');
  assert.equal(htmlRes.success, false, 'HTML page must not be treated as valid XML-RPC response');
  assert.match(htmlRes.error, /XML-RPC/);

  // 2. WordPress custom endpoint + blogName + HTML rejection; Typecho 404 -> /index.php/action/xmlrpc fallback & clean postUrl; MetaWeblog baseUrl strip
  const origFetch = globalThis.fetch;
  let calledWpUrl = '';
  const calledTypechoUrls = [];
  try {
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u === 'https://wp.example.com/custom/xmlrpc.php') {
        calledWpUrl = u;
        return new Response(
          '<methodResponse><params><param><value><array><data><value><struct><member><name>blogName</name><value><string>我的博客 &amp; 笔记</string></value></member></struct></value></data></array></value></param></params></methodResponse>',
          { status: 200 }
        );
      }
      if (u === 'https://fake.example.com/xmlrpc.php') {
        return new Response('<html><body>200 custom 404 page</body></html>', { status: 200 });
      }
      if (u === 'https://tc-norewrite.example.com/action/xmlrpc') {
        calledTypechoUrls.push(u);
        return new Response('Not Found', { status: 404 });
      }
      if (u === 'https://tc-norewrite.example.com/index.php/action/xmlrpc') {
        calledTypechoUrls.push(u);
        const body = String(opts.body || '');
        if (body.includes('getUsersBlogs')) {
          return new Response(
            '<methodResponse><params><param><value><array><data><value><struct><member><name>blogName</name><value><string>Typecho 站点</string></value></member></struct></value></data></array></value></param></params></methodResponse>',
            { status: 200 }
          );
        }
        return new Response('<methodResponse><params><param><value><string>77</string></value></param></params></methodResponse>', { status: 200 });
      }
      if (u === 'https://mw2.example.com/xmlrpc.php') {
        return new Response('<methodResponse><params><param><value><string>88</string></value></param></params></methodResponse>', { status: 200 });
      }
      return new Response('', { status: 404 });
    };

    const wpTest = await publishAdapters.wordpress.testConnection({
      url: 'https://wp.example.com',
      endpoint: 'https://wp.example.com/custom/xmlrpc.php',
      username: 'admin',
      password: 'pwd'
    });
    assert.equal(calledWpUrl, 'https://wp.example.com/custom/xmlrpc.php');
    assert.equal(wpTest.success, true);
    assert.equal(wpTest.blogName, '我的博客 & 笔记');

    const fakeTest = await publishAdapters.wordpress.testConnection({
      url: 'https://fake.example.com',
      username: 'admin',
      password: 'pwd'
    });
    assert.equal(fakeTest.success, false);

    const tcTest = await publishAdapters.typecho.testConnection({
      url: 'https://tc-norewrite.example.com',
      username: 'admin',
      password: 'pwd'
    });
    assert.deepEqual(calledTypechoUrls, [
      'https://tc-norewrite.example.com/action/xmlrpc',
      'https://tc-norewrite.example.com/index.php/action/xmlrpc'
    ]);
    assert.equal(tcTest.success, true);
    assert.equal(tcTest.blogName, 'Typecho 站点');

    const tcPub = await publishAdapters.typecho.publish({
      title: 'Typecho 无伪静态测试',
      markdown: '正文',
      cmsCredentials: { url: 'https://tc-norewrite.example.com/index.php/action/xmlrpc', username: 'admin', password: 'pwd' }
    });
    assert.equal(tcPub.postId, '77');
    assert.equal(tcPub.postUrl, 'https://tc-norewrite.example.com/admin/write-post.php?cid=77');

    const mwPub = await publishAdapters.metaweblog.publish({
      title: 'MetaWeblog 路径规范化',
      html: '<p>Hi</p>',
      cmsCredentials: { url: 'https://mw2.example.com/xmlrpc.php', username: 'u', password: 'p' }
    });
    assert.equal(mwPub.postUrl, 'https://mw2.example.com/?p=88');
  } finally {
    globalThis.fetch = origFetch;
  }

  // 3. Dayu & Yidian DNR rules 59 & 60 strip Origin on generic GETs and LaunchpadModal sets direct loginUrl
  const rule59 = backgroundSrc.match(/id:\s*59,\s*priority:\s*1,[\s\S]*?urlFilter:\s*'\|\|mp\.dayu\.com\/'[\s\S]*?\}/);
  const rule60 = backgroundSrc.match(/id:\s*60,\s*priority:\s*1,[\s\S]*?urlFilter:\s*'\|\|mp\.yidianzixun\.com\/'[\s\S]*?\}/);
  assert.ok(rule59 && rule60);
  assert.doesNotMatch(rule59[0], /header:\s*'Origin'/);
  assert.doesNotMatch(rule60[0], /header:\s*'Origin'/);
  assert.match(launchpadSrc, /loginUrl:\s*'https:\/\/mp\.dayu\.com\/'/);
  assert.match(launchpadSrc, /loginUrl:\s*'https:\/\/mp\.yidianzixun\.com\/'/);
  assert.match(backgroundSrc, /json\.status !== 'failed'/);
  assert.match(desktopBridgeSrc, /json\.status !== 'failed'/);
});

test('Douban extended Markdown rendering, Baijiahao cover_images upload/auto-fallback, and QiE (om) title filling', async () => {
  const { publishAdapters, DoubanAdapter } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));

  // 1. DoubanAdapter.buildDraftState renders ++underline ++, ==highlight==, ~~del~~, nested styles, HTML tags, and preserves C++
  const sampleMd = [
    '---',
    'title: 测试',
    '---',
    '',
    '++往后余生，谁多体谅谁一分，谁多念着谁一点好，这个家就能越过越顺，越过越有盼头。 ++',
    '',
    '包含 ==重点高亮==、~~过期内容~~、++**嵌套加粗下划线**++ 与 <u>HTML下划线</u>。',
    '',
    '写 C++ 和 i++ 时不能被误伤。',
    '',
    '- [x] 已完成任务'
  ].join('\n');

  const draft = DoubanAdapter.buildDraftState(sampleMd, '');
  assert.equal(draft.blocks.length, 4);

  // Block 0: ++... ++ rendered cleanly with UNDERLINE and zero literal ++
  assert.equal(draft.blocks[0].text, '往后余生，谁多体谅谁一分，谁多念着谁一点好，这个家就能越过越顺，越过越有盼头。');
  assert.ok(!draft.blocks[0].text.includes('++'));
  assert.ok(draft.blocks[0].inlineStyleRanges.some(r => r.style === 'UNDERLINE' && r.offset === 0 && r.length === draft.blocks[0].text.length));

  // Block 1: ==, ~~, nested ++**...**++, and <u>...</u> all rendered cleanly
  assert.equal(draft.blocks[1].text, '包含 重点高亮、过期内容、嵌套加粗下划线 与 HTML下划线。');
  assert.ok(!/[=~+<>]/.test(draft.blocks[1].text));
  assert.ok(draft.blocks[1].inlineStyleRanges.some(r => r.style === 'BOLD'));
  assert.ok(draft.blocks[1].inlineStyleRanges.some(r => r.style === 'STRIKETHROUGH'));
  assert.ok(draft.blocks[1].inlineStyleRanges.some(r => r.style === 'UNDERLINE'));

  // Block 2: C++ and i++ remain untouched
  assert.equal(draft.blocks[2].text, '写 C++ 和 i++ 时不能被误伤。');

  // Block 3: Task list converted cleanly
  assert.equal(draft.blocks[3].type, 'unordered-list-item');
  assert.equal(draft.blocks[3].text, '☑ 已完成任务');

  // 2. BaijiahaoAdapter.publish uploads explicit cover, falls back to first body image, and retries without cover if rejected
  const origFetch = globalThis.fetch;
  try {
    const savedBodies = [];
    let rejectFirstSaveWithCover = false;

    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('baijiahao.baidu.com/builder/rc/edit')) {
        return new Response('<script>window.__BJH__INIT__AUTH__="bjh_tok_123";</script>', { status: 200 });
      }
      if (u.startsWith('https://img.example.com/')) {
        return new Response(new Uint8Array([137, 80, 78, 71]), {
          status: 200,
          headers: { 'content-type': 'image/png' }
        });
      }
      if (u.includes('baijiahao.baidu.com/pcui/picture/uploadproxy')) {
        return new Response(JSON.stringify({
          errno: 0,
          errmsg: 'success',
          ret: { https_url: 'https://pics0.baidu.com/feed/uploaded_cover.png', width: 900, height: 600 }
        }), { status: 200 });
      }
      if (u.includes('baijiahao.baidu.com/pcui/article/save')) {
        const params = new URLSearchParams(String(opts.body || ''));
        savedBodies.push(params);
        if (rejectFirstSaveWithCover && params.get('cover_images')) {
          rejectFirstSaveWithCover = false;
          return new Response('bjhdraft({"errno":20010,"errmsg":"封面尺寸不符合要求"})', { status: 200 });
        }
        return new Response('bjhdraft({"errno":0,"errmsg":"success","ret":{"article_id":"99887766"}})', { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };

    // 2a. Explicit article.cover
    const bjhRes1 = await publishAdapters.baijiahao.publish({
      title: '百家号封面测试',
      html: '<p>正文内容</p>',
      cover: 'https://img.example.com/cover.png'
    });
    assert.equal(bjhRes1.success, true);
    assert.equal(bjhRes1.postId, '99887766');
    const coverJson1 = JSON.parse(savedBodies[0].get('cover_images'));
    assert.equal(coverJson1[0].src, 'https://pics0.baidu.com/feed/uploaded_cover.png');
    assert.equal(savedBodies[0].get('cover_layout'), 'one');

    // 2b. No explicit cover -> auto-uses first uploaded body image as cover_images
    savedBodies.length = 0;
    const bjhRes2 = await publishAdapters.baijiahao.publish({
      title: '百家号正文首图自动封面',
      html: '<p>配图<img src="https://img.example.com/body1.png" /></p>',
      cover: ''
    });
    assert.equal(bjhRes2.success, true);
    const coverJson2 = JSON.parse(savedBodies[0].get('cover_images'));
    assert.equal(coverJson2[0].src, 'https://pics0.baidu.com/feed/uploaded_cover.png');

    // 2c. If Baijiahao rejects cover_images, retries once without cover_images so draft still succeeds
    savedBodies.length = 0;
    rejectFirstSaveWithCover = true;
    const bjhRes3 = await publishAdapters.baijiahao.publish({
      title: '百家号封面降级重试',
      html: '<p>正文</p>',
      cover: 'https://img.example.com/small.png'
    });
    assert.equal(bjhRes3.success, true);
    assert.equal(savedBodies.length, 2);
    assert.ok(savedBodies[0].get('cover_images'));
    assert.equal(savedBodies[1].get('cover_images'), null);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 3. QiE (om) returns title and has contenteditable/structural title finder + verification
  const omRes = await publishAdapters.om.publish({
    title: '企鹅号标题测试',
    markdown: '正文',
    html: '<p>正文</p>',
    cover: 'https://img.example.com/c.png'
  });
  assert.equal(omRes.requiresTabFill, true);
  assert.equal(omRes.title, '企鹅号标题测试');
  assert.equal(omRes.postUrl, 'https://om.qq.com/article/articlePublish');
  assert.match(automationSrc, /findOmTitleInput/);
  assert.match(automationSrc, /isOmPlaceholderText/);
  assert.match(automationSrc, /omTitleVerifiedTicks/);
  assert.match(automationSrc, /请输入标题（5-64个字）/);
  assert.match(backgroundSrc, /if \(defaultPlat\.id === 'om'\)/);
});

test('Sohu extended Markdown (++ / == / stray **) normalizes cleanly and QiE (om) sanitizes WeChat decorative headings', async () => {
  const { publishAdapters, CodeAdapter } = require(path.join(ROOT, 'electron/publish-adapters.cjs'));
  const popupSrc = fs.readFileSync(path.join(ROOT, 'extension/popup.js'), 'utf8');

  // 1. Exact Screenshot 1 Sohu samples + inline-tag-spanning + code protection
  const rawSohuHtml = [
    '<p>他不是让你挑嘴皮子最灵的，只留了八个字：“++须择其淳厚，爱惜家累。 ++**”</p>',
    '<p>== “家累” ==两个字用得太绝了，== <strong>重点</strong> ==也要高亮。</p>',
    '<p>++太阳底下哪有什么新鲜的账，无非是换了转账工具，人性连一寸都没挪过窝。 ++</p>',
    '<p>语言 C++ 和变量 i++ 不应误伤，<code>++code++ ==stay==</code> 必须保持原样。</p>'
  ].join('\n');

  const normalized = CodeAdapter.normalizeExtendedMarkdownHtml(rawSohuHtml);
  assert.match(normalized, /“<u>须择其淳厚，爱惜家累。<\/u>”/);
  assert.doesNotMatch(normalized, /\+\+须择/);
  assert.doesNotMatch(normalized, /<\/u>\*\*/);
  assert.match(normalized, /<mark style="background-color:#fef08a;padding:0 2px;">“家累”<\/mark>两个字/);
  assert.match(normalized, /<mark style="background-color:#fef08a;padding:0 2px;"><strong>重点<\/strong><\/mark>/);
  assert.match(normalized, /<u>太阳底下哪有什么新鲜的账，无非是换了转账工具，人性连一寸都没挪过窝。<\/u>/);
  assert.match(normalized, /语言 C\+\+ 和变量 i\+\+/);
  assert.match(normalized, /<code>\+\+code\+\+ ==stay==<\/code>/);

  // Verify SohuAdapter.publish sends normalized HTML to v4 draft API
  const origFetch = globalThis.fetch;
  let capturedSohuContent = '';
  try {
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('mp.sohu.com/mpbp/bp/account/list')) {
        return new Response(JSON.stringify({ code: 2000000, data: { data: [{ accounts: [{ id: 12345, nickName: '测试号' }] }] } }), { status: 200 });
      }
      if (u.includes('mp.sohu.com/mpbp/bp/news/v4/news/draft/v2')) {
        const body = JSON.parse(String(opts.body || '{}'));
        capturedSohuContent = body.content || '';
        return new Response(JSON.stringify({ code: 2000000, data: { id: 'sohu_99' } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    const sohuRes = await publishAdapters.sohu.publish({
      title: '搜狐语法测试',
      markdown: '++正文下划线 ++',
      html: rawSohuHtml
    });
    assert.equal(sohuRes.success, true);
    assert.match(capturedSohuContent, /<u>须择其淳厚，爱惜家累。<\/u>/);
    assert.match(capturedSohuContent, /<mark[^>]*>“家累”<\/mark>/);
    assert.doesNotMatch(capturedSohuContent, /\+\+太阳底下/);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 2. Exact Screenshot 2 QiE (om) decorative WeChat heading template (h-135-3d-mint-num)
  const wechatDecorativeHeading = [
    '<section data-material="true" data-heading="h2" style="margin: 24px 0 14px; text-align: center;">',
    '  <section style="display: inline-table; border-collapse: separate;">',
    '    <section style="display: table-cell; width: 36px; vertical-align: middle;">',
    '      <section style="width: 34px; height: 30px; background: #10b981; color: #fff; border-radius: 6px;">03</section>',
    '    </section>',
    '    <section style="display: table-cell; padding-left: 10px; vertical-align: middle;">',
    '      <svg width="10" height="10"><circle cx="5" cy="5" r="5" /></svg>',
    '      <span>当知县，那就得守底线</span>',
    '    </section>',
    '  </section>',
    '</section>',
    '<p>其实过日子最怕的，++就是暗暗较劲 ++。</p>'
  ].join('');

  const sanitizedOm = CodeAdapter.sanitizeHtmlForStrictEditor(wechatDecorativeHeading);
  assert.match(sanitizedOm, /<h2>03 当知县，那就得守底线<\/h2>/);
  assert.doesNotMatch(sanitizedOm, /inline-table|table-cell|width:\s*34px|<svg/i);

  const omRes = await publishAdapters.om.publish({
    title: '企鹅号排版测试',
    markdown: '## 03 当知县，那就得守底线\n\n其实过日子最怕的，++就是暗暗较劲 ++。',
    html: wechatDecorativeHeading
  });
  assert.equal(omRes.requiresTabFill, true);
  assert.match(omRes.html, /<h2>03 当知县，那就得守底线<\/h2>/);
  assert.match(omRes.html, /<u>就是暗暗较劲<\/u>/);
  assert.doesNotMatch(omRes.html, /inline-table|width:\s*34px|<svg/i);

  // 3. Structural checks: LaunchpadModal excludes om/sohu from WeChat decorative compilation, popup.js normalizes extended HTML, content-automation sanitizes om DOM
  assert.match(launchpadSrc, /SEMANTIC_HTML_PLATFORMS\s*=\s*new Set\(\['om',\s*'sohu'\]\)/);
  assert.match(popupSrc, /function normalizePopupExtendedHtml\(/);
  assert.match(popupSrc, /normalizePopupExtendedHtml\(window\.marked\.parse/);
  assert.match(automationSrc, /platform === 'om'/);
});





