import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ZHUQUE_ENDPOINT,
  normalizeZhuqueEndpoint,
  extractDetectableTextWithMap,
  normalizeZhuqueCategory,
  normalizeZhuqueResponse,
  buildDonutChartArcs,
  filterZhuqueSegments
} from './zhuqueDetect';

test('normalizeZhuqueEndpoint resolves full URLs and EdgeOne baseURLs cleanly', () => {
  assert.equal(normalizeZhuqueEndpoint(''), DEFAULT_ZHUQUE_ENDPOINT);
  assert.equal(
    normalizeZhuqueEndpoint('https://ai-gateway.edgeone.link/v1'),
    DEFAULT_ZHUQUE_ENDPOINT
  );
  assert.equal(
    normalizeZhuqueEndpoint('https://ai-gateway.edgeone.link'),
    DEFAULT_ZHUQUE_ENDPOINT
  );
  assert.equal(
    normalizeZhuqueEndpoint('https://custom.gateway.example.com/v1/providers/zhuque-text/classify'),
    'https://custom.gateway.example.com/v1/providers/zhuque-text/classify'
  );
});

test('extractDetectableTextWithMap skips front matter, code fences, images, and maps prose offsets accurately', () => {
  const md = [
    '---',
    'title: 测试文章',
    '---',
    '',
    '# 标题一',
    '',
    '这是**第一段**包含[链接文字](https://example.com)的正文。',
    '',
    '![封面图](https://cdn.example.com/a.png)',
    '',
    '```js',
    'const hidden = 123;',
    '```',
    '',
    '第二段继续写作。'
  ].join('\n');

  const extracted = extractDetectableTextWithMap(md, { skipCodeAndFrontMatter: true });
  assert.ok(!extracted.plainText.includes('title: 测试文章'));
  assert.ok(!extracted.plainText.includes('const hidden = 123;'));
  assert.ok(!extracted.plainText.includes('https://example.com'));
  assert.ok(!extracted.plainText.includes('cdn.example.com'));
  assert.ok(extracted.plainText.includes('标题一'));
  assert.ok(extracted.plainText.includes('第一段'));
  assert.ok(extracted.plainText.includes('链接文字'));
  assert.ok(extracted.plainText.includes('第二段继续写作。'));
  assert.equal(extracted.plainText.length, extracted.map.length);

  // Verify every mapped character points to the exact same character in source Markdown
  for (let i = 0; i < extracted.plainText.length; i += 1) {
    const ch = extracted.plainText[i];
    if (ch !== '\n') {
      assert.equal(md[extracted.map[i]], ch);
    }
  }
});

test('normalizeZhuqueCategory handles numeric 0/1/2 and Chinese/English labels', () => {
  assert.equal(normalizeZhuqueCategory(0), 'human');
  assert.equal(normalizeZhuqueCategory('1'), 'suspected');
  assert.equal(normalizeZhuqueCategory(2), 'ai');
  assert.equal(normalizeZhuqueCategory('人工特征'), 'human');
  assert.equal(normalizeZhuqueCategory('疑似AI'), 'suspected');
  assert.equal(normalizeZhuqueCategory('AI特征'), 'ai');
});

test('normalizeZhuqueResponse maps Zhuque segment_labels and labels_ratio to exact Markdown ranges', () => {
  const md = '# 标题\n\n第一段由人工撰写，口语化表达自然。\n\n第二段可能存在辅助润色的痕迹。\n\n第三段具有非常典型的结构化AI生成特征。';
  const extraction = extractDetectableTextWithMap(md, { skipCodeAndFrontMatter: true });

  const idx1 = extraction.plainText.indexOf('第一段');
  const end1 = idx1 + '第一段由人工撰写，口语化表达自然。'.length;
  const idx2 = extraction.plainText.indexOf('第二段');
  const end2 = idx2 + '第二段可能存在辅助润色的痕迹。'.length;
  const idx3 = extraction.plainText.indexOf('第三段');
  const end3 = idx3 + '第三段具有非常典型的结构化AI生成特征。'.length;

  const result = normalizeZhuqueResponse(
    {
      status: 'success',
      softmax_confidence: 0.4801,
      labels_ratio: { '0': 0.2631, '1': 0.2568, '2': 0.4801 },
      segment_labels: [
        { order: 1, position: [idx1, end1], text: '第一段由人工撰写，口语化表达自然。', label: 0, conf: 0.91 },
        { order: 2, position: [idx2, end2], text: '第二段可能存在辅助润色的痕迹。', label: 1, conf: 0.68 },
        { order: 3, position: [idx3, end3], text: '第三段具有非常典型的结构化AI生成特征。', label: 2, conf: 0.95 }
      ]
    },
    md,
    extraction
  );

  assert.equal(result.ratios.human, 26.31);
  assert.equal(result.ratios.suspected, 25.68);
  assert.equal(result.ratios.ai, 48.01);
  assert.equal(result.segments.length, 3);
  assert.equal(md.slice(result.segments[0].from, result.segments[0].to), '第一段由人工撰写，口语化表达自然。');
  assert.equal(md.slice(result.segments[1].from, result.segments[1].to), '第二段可能存在辅助润色的痕迹。');
  assert.equal(md.slice(result.segments[2].from, result.segments[2].to), '第三段具有非常典型的结构化AI生成特征。');
  assert.equal(result.counts.human, 1);
  assert.equal(result.counts.suspected, 1);
  assert.equal(result.counts.ai, 1);

  assert.equal(filterZhuqueSegments(result.segments, 'risk').length, 2);
  assert.equal(filterZhuqueSegments(result.segments, 'ai').length, 1);

  const arcs = buildDonutChartArcs(result.ratios, 42);
  assert.equal(arcs.length, 3);
  assert.equal(arcs[0].percentText, '26.31%');
  assert.equal(arcs[1].percentText, '25.68%');
  assert.equal(arcs[2].percentText, '48.01%');
});
