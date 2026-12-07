import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFormatEdit,
  stripMarkdownFormatting,
  FLOAT_BAR_TEXT_COLORS
} from './editorFormatting';

function applyEdit(doc: string, from: number, to: number, type: string, option?: string) {
  const res = computeFormatEdit(doc, from, to, type, option);
  assert.ok(res, `Expected edit result for type "${type}"`);
  return {
    doc: doc.slice(0, res.from) + res.insert + doc.slice(res.to),
    res
  };
}

test('inline wrappers wrap selected text and toggle off when already wrapped', () => {
  const { doc: bolded } = applyEdit('hello world', 0, 5, 'bold');
  assert.equal(bolded, '**hello** world');

  const { doc: unbolded } = applyEdit('**hello** world', 0, 9, 'bold');
  assert.equal(unbolded, 'hello world');

  const { doc: underlined } = applyEdit('核心结论', 0, 4, 'underline');
  assert.equal(underlined, '++核心结论++');

  const { doc: highlighted } = applyEdit('关键词', 0, 3, 'highlight');
  assert.equal(highlighted, '==关键词==');

  const { doc: sup } = applyEdit('2', 0, 1, 'sup');
  assert.equal(sup, '^2^');

  const { doc: sub } = applyEdit('2', 0, 1, 'sub');
  assert.equal(sub, '~2~');

  const { doc: kbd } = applyEdit('Cmd', 0, 3, 'kbd');
  assert.equal(kbd, '<kbd>Cmd</kbd>');

  const { doc: math } = applyEdit('E=mc^2', 0, 6, 'mathInline');
  assert.equal(math, '$E=mc^2$');
});

test('headings replace existing heading level and toggle off on same level', () => {
  const { doc: h2 } = applyEdit('章节标题', 0, 4, 'h2');
  assert.equal(h2, '## 章节标题');

  const { doc: h4 } = applyEdit('## 章节标题', 3, 7, 'h4');
  assert.equal(h4, '#### 章节标题');

  const { doc: cleared } = applyEdit('#### 章节标题', 0, 9, 'h4');
  assert.equal(cleared, '章节标题');
});

test('multi-line selection prefixes every selected line for ul, ol, tasklist, and quote', () => {
  const source = '第一项\n第二项\n第三项';

  const { doc: ulDoc } = applyEdit(source, 0, source.length, 'ul');
  assert.equal(ulDoc, '- 第一项\n- 第二项\n- 第三项');

  const { doc: olDoc } = applyEdit(ulDoc, 0, ulDoc.length, 'ol');
  assert.equal(olDoc, '1. 第一项\n2. 第二项\n3. 第三项');

  const { doc: taskDoc } = applyEdit(olDoc, 0, olDoc.length, 'tasklist');
  assert.equal(taskDoc, '- [ ] 第一项\n- [ ] 第二项\n- [ ] 第三项');

  const { doc: quoteDoc } = applyEdit('引用一\n引用二', 0, 7, 'quote');
  assert.equal(quoteDoc, '> 引用一\n> 引用二');
});

test('text color wraps cleanly and replaces previous font color tag', () => {
  assert.ok(FLOAT_BAR_TEXT_COLORS.length >= 6);
  const { doc: colored } = applyEdit('重点强调', 0, 4, 'color', '#dc2626');
  assert.equal(colored, '<font color="#dc2626">重点强调</font>');

  const { doc: recolored } = applyEdit(colored, 0, colored.length, 'color', '#2563eb');
  assert.equal(recolored, '<font color="#2563eb">重点强调</font>');
});

test('extended blocks (callouts, details, ruby, footnote, alignment, toc, math, mermaid)', () => {
  const { doc: tip } = applyEdit('写文章先列大纲', 0, 7, 'calloutTip');
  assert.ok(tip.includes('::: tip 效率技巧\n写文章先列大纲\n:::'));

  const { doc: details } = applyEdit('展开详情内容', 0, 6, 'details');
  assert.ok(details.includes('::: details 点击展开查看详情\n展开详情内容\n:::'));

  const { doc: ruby } = applyEdit('山海', 0, 2, 'ruby');
  assert.equal(ruby, '{山海}^(pīn yīn)');

  const { doc: fn } = applyEdit('正文[^1]\n\n补充句', 8, 11, 'footnote');
  assert.ok(fn.includes('补充句[^2]') && fn.includes('[^2]: 脚注来源说明'));

  const { doc: centered } = applyEdit('居中标题', 0, 4, 'alignCenter');
  assert.equal(centered, '<p align="center">居中标题</p>');

  const { doc: dl } = applyEdit('EasyMD', 0, 6, 'dl');
  assert.ok(dl.includes('\nEasyMD\n: '));

  const { doc: toc } = applyEdit('', 0, 0, 'toc');
  assert.equal(toc, '\n[TOC]\n');

  const { doc: flow } = applyEdit('用户登录', 0, 4, 'mermaidFlow');
  assert.ok(flow.includes('```mermaid') && flow.includes('A[用户登录]'));
});

test('clearFormat strips inline and block Markdown formatting cleanly', () => {
  const messy = '## **重点** ++下划线++ ==高亮== <font color="#dc2626">红字</font> {山海}^(shān hǎi) [官网](https://a.com)';
  const cleaned = stripMarkdownFormatting(messy);
  assert.equal(cleaned, '重点 下划线 高亮 红字 山海 官网');
});
