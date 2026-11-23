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

test('LaunchpadModal.vue registers all 40 platforms across tech, media, global, and tool categories', () => {
  assert.equal(uiPlatforms.length, 40, `Expected 40 platforms, found ${uiPlatforms.length}`);
  const categories = new Set(uiPlatforms.map(p => p.category));
  assert.deepEqual([...categories].sort(), ['global', 'media', 'tech', 'tool']);

  const globalIds = uiPlatforms.filter(p => p.category === 'global').map(p => p.id).sort();
  assert.deepEqual(globalIds, ['devto', 'facebook', 'instagram', 'medium', 'substack', 'twitter']);

  for (const id of ['douyin', 'kuaishou', 'om', 'sspai', 'smzdm']) {
    assert.ok(uiPlatforms.some(p => p.id === id), `Missing domestic platform: ${id}`);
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
    'https://www.nowcoder.com/creation/editor',
    'https://juejin.cn/editor/drafts/new',
    'https://mp.csdn.net/mp_blog/creation/editor',
    'https://baijiahao.baidu.com/builder/rc/edit',
    'https://mp.163.com/subscribe_v3/index.html#/article-publish',
    'https://x.com/compose/post',
    'https://www.instagram.com/',
    'https://medium.com/new-story',
    'https://dev.to/new',
    'https://substack.com/publish/post',
    'https://creator.douyin.com/creator-micro/content/post/image',
    'https://cp.kuaishou.com/article/publish/pic',
    'https://sspai.com/write',
    'https://post.smzdm.com/tougao/',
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
    'https://www.douban.com/note/887766/create',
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
    'netease', 'douyin', 'kuaishou', 'om', 'sspai', 'smzdm',
    'twitter', 'facebook', 'instagram', 'medium', 'devto', 'substack'
  ];

  for (const id of pureTabAssistedIds) {
    const res = await publishAdapters[id].publish(samplePayload);
    assert.equal(res.requiresTabFill, true, `${id} adapter should return requiresTabFill: true`);
    assert.match(res.postUrl, /^https:\/\//, `${id} adapter should return a valid https postUrl`);
  }

  // LearnKu pre-fetches CSRF for image upload before returning requiresTabFill: true
  assert.match(extAdaptersSrc, /class LearnkuAdapter[\s\S]*?requiresTabFill:\s*true/);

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
    'cp.kuaishou.com',
    'om.qq.com',
    'sspai.com',
    'post.smzdm.com',
    'x.com',
    'www.facebook.com',
    'www.instagram.com',
    'medium.com',
    'dev.to',
    'substack.com'
  ]) {
    assert.ok(joined.includes(host), `manifest.json content-automation.js missing match for ${host}`);
  }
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


