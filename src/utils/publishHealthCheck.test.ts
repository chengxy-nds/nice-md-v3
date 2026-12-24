import test from 'node:test';
import assert from 'node:assert/strict';
import { runPublishHealthCheck, stripCodeFromMarkdown } from './publishHealthCheck';

const CLEAN_BODY = [
  '# 用工程思维重构微信公众号排版流程',
  '',
  '这篇文章总结了我们在内容编辑与多平台分发中的实践经验，覆盖主题变量收敛与发布前校验。',
  '',
  '![架构图](https://cdn.example.com/arch.png)',
  '',
  '| 维度 | 方案 | 效果 |',
  '| --- | --- | --- |',
  '| 样式 | 语义 Token | 暗色一致 |',
].join('\n');

test('passes cleanly when title, cover, body, images, and table are all valid', () => {
  const report = runPublishHealthCheck({
    title: '用工程思维重构微信公众号排版流程',
    markdown: CLEAN_BODY,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.errorCount, 0);
  assert.equal(report.warnCount, 0);
  assert.equal(report.infoCount, 0);
  assert.equal(report.summary, '全部通过');
  assert.deepEqual(report.items, []);
});

test('flags empty content, default title, and missing cover with select-cover action', () => {
  const report = runPublishHealthCheck({
    title: '未命名文档',
    markdown: '太短了',
    coverImage: '',
  });

  assert.equal(report.status, 'error');
  assert.equal(report.errorCount, 2);
  assert.equal(report.warnCount, 1);

  const ids = report.items.map((item) => item.id);
  assert.ok(ids.includes('empty-content'));
  assert.ok(ids.includes('missing-title'));
  assert.ok(ids.includes('missing-cover'));

  const coverItem = report.items.find((item) => item.id === 'missing-cover');
  assert.equal(coverItem?.action, 'select-cover');
  assert.equal(coverItem?.actionLabel, '选择封面');
});

test('warns when WeChat title exceeds 64 characters', () => {
  const longTitle = '这是一个用于测试微信公众号标题上限超过六十四字符自动预警功能的超长测试标题文本内容示例超过限制了啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊';
  assert.ok(longTitle.length > 64);

  const report = runPublishHealthCheck({
    title: longTitle,
    markdown: CLEAN_BODY,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(report.status, 'warn');
  assert.ok(report.items.some((item) => item.id === 'long-title'));
});

test('detects empty image URLs, local/base64 unhosted images, and anti-hotlink hosts', () => {
  const markdown = [
    CLEAN_BODY,
    '![空图]()',
    '![本地图](./images/local.png)',
    '![内嵌图](data:image/png;base64,iVBORw0KGgo=)',
    '![微信图](https://mmbiz.qpic.cn/mmbiz_png/abc/0)',
    '![知乎图](https://pic1.zhimg.com/v2-abc.jpg)',
  ].join('\n\n');

  const report = runPublishHealthCheck({
    title: '图片校验测试文章',
    markdown,
    coverImage: 'data:image/jpeg;base64,/9j/4AAQ', // uploaded local cover should NOT trigger body image warning
  });

  assert.equal(report.status, 'error');
  const emptyItem = report.items.find((item) => item.id === 'empty-image-url');
  const unhostedItem = report.items.find((item) => item.id === 'unhosted-images');
  const hotlinkItem = report.items.find((item) => item.id === 'hotlink-images');

  assert.ok(emptyItem && emptyItem.title.includes('1 处'));
  assert.ok(unhostedItem && unhostedItem.title.includes('2 张'));
  assert.ok(hotlinkItem && hotlinkItem.title.includes('2 张'));
});

test('flags wide tables (>= 5 columns) and unsupported media tags while ignoring fenced code blocks', () => {
  const codeOnlyMarkdown = [
    CLEAN_BODY,
    '```html',
    '<iframe src="https://example.com"></iframe>',
    '<video src="demo.mp4"></video>',
    '| A | B | C | D | E | F |',
    '|---|---|---|---|---|---|',
    '![broken]()',
    '```',
  ].join('\n\n');

  const cleanWithCode = runPublishHealthCheck({
    title: '包含代码示例的技术文章',
    markdown: codeOnlyMarkdown,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(cleanWithCode.status, 'pass');
  assert.equal(cleanWithCode.items.length, 0);

  const riskyMarkdown = [
    CLEAN_BODY,
    '| 列1 | 列2 | 列3 | 列4 | 列5 |',
    '| --- | --- | --- | --- | --- |',
    '| 1 | 2 | 3 | 4 | 5 |',
    '',
    '<iframe src="https://player.example.com/v1"></iframe>',
  ].join('\n');

  const risky = runPublishHealthCheck({
    title: '含宽表和内嵌框架的文章',
    markdown: riskyMarkdown,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(risky.status, 'warn');
  assert.ok(risky.items.some((item) => item.id === 'wide-table' && item.title.includes('5 列')));
  assert.ok(risky.items.some((item) => item.id === 'unsupported-tags' && item.detail.includes('<iframe>')));
});

test('reports non-WeChat external links as info notice while ignoring mp.weixin.qq.com links', () => {
  const markdown = [
    CLEAN_BODY,
    '参考 [官方文档](https://docs.example.com/guide) 以及 [公众号历史文章](https://mp.weixin.qq.com/s/xyz)。',
  ].join('\n\n');

  const report = runPublishHealthCheck({
    title: '外部链接检测测试',
    markdown,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.infoCount, 1);
  assert.equal(report.summary, '1 项提示');
  const linkItem = report.items.find((item) => item.id === 'external-links');
  assert.ok(linkItem && linkItem.title.includes('1 处'));
});

test('ignores rendered Markdown task-list checkbox inputs while flagging raw form inputs', () => {
  const taskListHtml = '<ul><li class="task-list-item"><input class="task-list-item-checkbox" type="checkbox" disabled checked> 已完成项</li></ul>';
  const cleanReport = runPublishHealthCheck({
    title: '任务清单测试文章',
    markdown: `${CLEAN_BODY}\n\n- [x] 已完成项\n- [ ] 待办项`,
    html: taskListHtml,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(cleanReport.status, 'pass');
  assert.ok(!cleanReport.items.some((item) => item.id === 'unsupported-tags'));

  const formReport = runPublishHealthCheck({
    title: '含表单输入框的文章',
    markdown: `${CLEAN_BODY}\n\n<input type="text" placeholder="姓名">`,
    coverImage: 'https://cdn.example.com/cover.jpg',
  });

  assert.equal(formReport.status, 'warn');
  assert.ok(formReport.items.some((item) => item.id === 'unsupported-tags' && item.detail.includes('<input>')));
});

test('stripCodeFromMarkdown removes fenced and inline code cleanly', () => {
  const stripped = stripCodeFromMarkdown('正文 `<iframe>` 结束\n```md\n![x]()\n```\n尾部');
  assert.ok(!stripped.includes('<iframe>'));
  assert.ok(!stripped.includes('![x]()'));
  assert.ok(stripped.includes('正文'));
  assert.ok(stripped.includes('尾部'));
});
