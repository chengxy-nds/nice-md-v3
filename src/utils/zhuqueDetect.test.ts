import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ZHUQUE_ENDPOINT,
  MAX_ZHUQUE_HISTORY_PER_DOC,
  normalizeZhuqueEndpoint,
  extractDetectableTextWithMap,
  normalizeZhuqueCategory,
  normalizeZhuqueResponse,
  sanitizeNonOverlappingZhuqueSegments,
  buildDonutChartArcs,
  filterZhuqueSegments,
  loadZhuqueHistory,
  appendZhuqueHistory,
  clearZhuqueHistory,
  computeZhuqueAiDelta,
  formatZhuqueHistoryTime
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

test('sanitizeNonOverlappingZhuqueSegments and normalizeZhuqueResponse prevent overlapping or out-of-order highlights', () => {
  const sanitized = sanitizeNonOverlappingZhuqueSegments(
    [
      { id: 'b', from: 10, to: 30, category: 'suspected' },
      { id: 'a', from: 0, to: 15, category: 'human' },
      { id: 'c', from: 12, to: 20, category: 'ai' },
      { id: 'd', from: 25, to: 50, category: 'ai' }
    ],
    45
  );
  assert.deepEqual(sanitized, [
    { id: 'a', from: 0, to: 15, category: 'human' },
    { id: 'b', from: 15, to: 30, category: 'suspected' },
    { id: 'd', from: 30, to: 45, category: 'ai' }
  ]);
  for (let i = 1; i < sanitized.length; i += 1) {
    assert.ok(sanitized[i].from >= sanitized[i - 1].to);
  }

  const md = '第一段人工内容。\n\n第二段疑似内容。\n\n第三段AI特征内容。';
  const extraction = extractDetectableTextWithMap(md, { skipCodeAndFrontMatter: true });
  const p1 = extraction.plainText.indexOf('第一段');
  const p2 = extraction.plainText.indexOf('第二段');
  const p3 = extraction.plainText.indexOf('第三段');

  const result = normalizeZhuqueResponse(
    {
      status: 'success',
      segment_labels: [
        // Deliberately out-of-order and overlapping positions
        { order: 3, position: [p3 - 2, extraction.plainText.length], text: '第三段AI特征内容。', label: 2, conf: 0.92 },
        { order: 1, position: [p1, p2 + 3], text: '第一段人工内容。', label: 0, conf: 0.88 },
        { order: 2, position: [p2, p3 + 2], text: '第二段疑似内容。', label: 1, conf: 0.72 }
      ]
    },
    md,
    extraction
  );

  assert.equal(result.segments.length, 3);
  for (let i = 1; i < result.segments.length; i += 1) {
    assert.ok(
      result.segments[i].from >= result.segments[i - 1].to,
      `Segment ${i} overlapped previous segment`
    );
  }
});

test('per-document Zhuque detection history persists, caps at 12, computes AI delta, and formats timestamps', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => (backing.has(key) ? backing.get(key)! : null),
    setItem: (key: string, val: string) => {
      backing.set(key, val);
    }
  };

  assert.deepEqual(loadZhuqueHistory('doc-a', mockStorage), []);
  assert.equal(computeZhuqueAiDelta([]), null);

  const first = appendZhuqueHistory(
    'doc-a',
    {
      ratios: { human: 50, suspected: 8, ai: 42 },
      detectedAt: 1700000000000,
      plainLength: 800,
      counts: { total: 12 }
    },
    mockStorage
  );
  assert.equal(first.length, 1);
  assert.equal(computeZhuqueAiDelta(first), null);

  const second = appendZhuqueHistory(
    'doc-a',
    {
      ratios: { human: 66.55, suspected: 3.42, ai: 30.03 },
      detectedAt: 1700000600000,
      plainLength: 820,
      counts: { total: 14 }
    },
    mockStorage
  );
  assert.equal(second.length, 2);
  assert.equal(second[0].ratios.ai, 30.03);
  assert.equal(computeZhuqueAiDelta(second), -12);

  // Separate doc remains isolated
  appendZhuqueHistory(
    'doc-b',
    {
      ratios: { human: 80, suspected: 5, ai: 15 },
      detectedAt: 1700000700000,
      plainLength: 500
    },
    mockStorage
  );
  assert.equal(loadZhuqueHistory('doc-b', mockStorage).length, 1);
  assert.equal(loadZhuqueHistory('doc-a', mockStorage).length, 2);

  // Capped at MAX_ZHUQUE_HISTORY_PER_DOC
  for (let i = 0; i < MAX_ZHUQUE_HISTORY_PER_DOC + 5; i += 1) {
    appendZhuqueHistory(
      'doc-a',
      {
        ratios: { human: 70, suspected: 5, ai: 25 - i * 0.5 },
        detectedAt: 1700001000000 + i * 1000,
        plainLength: 900
      },
      mockStorage
    );
  }
  assert.equal(loadZhuqueHistory('doc-a', mockStorage).length, MAX_ZHUQUE_HISTORY_PER_DOC);

  clearZhuqueHistory('doc-a', mockStorage);
  assert.deepEqual(loadZhuqueHistory('doc-a', mockStorage), []);
  assert.equal(loadZhuqueHistory('doc-b', mockStorage).length, 1);

  const now = new Date(2026, 4, 15, 16, 30).getTime();
  const todayTs = new Date(2026, 4, 15, 9, 5).getTime();
  const prevDayTs = new Date(2026, 4, 14, 18, 42).getTime();
  assert.equal(formatZhuqueHistoryTime(todayTs, now), '09:05');
  assert.equal(formatZhuqueHistoryTime(prevDayTs, now), '05/14 18:42');
});
