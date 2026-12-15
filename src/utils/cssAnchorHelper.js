/**
 * CSS Source Editor quick anchor definitions and pure cursor-tracking helpers.
 */

export const CSS_ANCHOR_DEFS = [
  { key: 'root', label: '#easymd', sub: '全局正文', group: 'base', regex: /(?:^|\n)\s*(?:#(?:easymd|nice)|body|\.markdown-body)\s*\{/i, template: '#easymd {\n  font-size: 16px;\n  color: #3f3f3f;\n}' },
  { key: 'p', label: 'P', sub: '正文段落', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?p\b/i, template: 'p {\n  font-size: 15px;\n  line-height: 1.8;\n  color: #3f3f3f;\n}' },
  { key: 'h1', label: 'H1', sub: '一级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h1\b/i, template: 'h1 {\n  font-size: 24px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h2', label: 'H2', sub: '二级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h2\b/i, template: 'h2 {\n  font-size: 20px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h3', label: 'H3', sub: '三级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h3\b/i, template: 'h3 {\n  font-size: 17px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h4', label: 'H4', sub: '四级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h4\b/i, template: 'h4 {\n  font-size: 15px;\n  font-weight: bold;\n  color: #2b2b2b;\n}' },
  { key: 'blockquote', label: 'Quote', sub: '引用块', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?blockquote\b/i, template: 'blockquote {\n  border-left: 4px solid #2775b6;\n  background-color: #f8f9fa;\n  padding: 10px 14px;\n}' },
  { key: 'callout', label: 'Callout', sub: '提示卡片', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?(?:section\[data-container\]|(?:\.md-container|callout)\b)/i, template: 'section[data-container] {\n  border-top: 2.5px solid #2775b6;\n  background-color: #f8fafc;\n}' },
  {
    key: 'code',
    label: 'Code',
    sub: '代码块',
    group: 'block',
    regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?(?:pre|code)\b/i,
    regexes: [
      /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?pre\b/i,
      /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?code\b/i
    ],
    template: 'pre {\n  background-color: #282c34;\n  color: #abb2bf;\n  border-radius: 8px;\n}'
  },
  { key: 'inlineCode', label: '`Code`', sub: '行内代码', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?code\s*\{/i, template: 'code {\n  background-color: rgba(27, 31, 35, 0.05);\n  color: #d14;\n  padding: 2px 4px;\n}' },
  { key: 'table', label: 'Table', sub: '数据表格', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?table\b/i, template: 'table {\n  width: 100%;\n  border-collapse: collapse;\n}' },
  { key: 'img', label: 'Img', sub: '文章配图', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?img\b/i, template: 'img {\n  border-radius: 8px;\n  max-width: 100%;\n}' },
  { key: 'list', label: 'List', sub: '有序无序', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?(?:ul|ol|li)\b/i, template: 'ul, ol {\n  padding-left: 20px;\n}' },
  { key: 'hr', label: 'HR', sub: '分割线', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?hr\b/i, template: 'hr {\n  border: none;\n  border-top: 1px solid #e1e4e8;\n  margin: 24px 0;\n}' },
  { key: 'strong', label: 'Bold', sub: '文本加粗', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?strong\b/i, template: 'strong {\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'mark', label: 'Mark', sub: '高亮标记', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?mark\b/i, template: 'mark {\n  background-color: #fff566;\n  color: #000;\n}' },
  { key: 'a', label: 'Link', sub: '超链接', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?a\b/i, template: 'a {\n  color: #2775b6;\n  text-decoration: none;\n}' }
];

function buildTagSelectorRegex(tagName) {
  return new RegExp(`(?:^|\\n|,)\\s*(?:#(?:easymd|nice)\\s+|xiaofu\\s+|\\.markdown-body\\s+)?${tagName}\\b`, 'i');
}

const EXTRA_CSS_TEMPLATES = {
  h5: 'h5 {\n  font-size: 14px;\n  font-weight: bold;\n  color: #2b2b2b;\n}',
  h6: 'h6 {\n  font-size: 13px;\n  font-weight: bold;\n  color: #6b7280;\n}',
  em: 'em {\n  font-style: italic;\n}',
  del: 'del {\n  text-decoration: line-through;\n}',
  u: 'u {\n  text-decoration: underline;\n}',
  kbd: 'kbd {\n  border: 1px solid #d1d5da;\n  padding: 2px 5px;\n  border-radius: 3px;\n  font-size: 12px;\n}',
  sub: 'sub {\n  font-size: 11px;\n  vertical-align: sub;\n}',
  sup: 'sup {\n  font-size: 11px;\n  vertical-align: super;\n}'
};

/**
 * Find the character position of the first matching CSS selector rule for an anchor.
 */
export function findCssAnchorMatch(docText = '', anchor = null) {
  if (!docText || !anchor) return null;
  const patterns = Array.isArray(anchor.regexes) && anchor.regexes.length
    ? anchor.regexes
    : (anchor.regex ? [anchor.regex] : []);

  for (const rx of patterns) {
    if (!rx) continue;
    const match = docText.match(rx);
    if (match && typeof match.index === 'number') {
      const leadingOffset = Math.max(0, match[0].search(/\S/));
      return {
        from: match.index + leadingOffset,
        index: match.index,
        matchedText: match[0]
      };
    }
  }
  return null;
}

/**
 * Determine whether the CSS text already defines a rule for the given anchor.
 */
export function hasCssAnchorRule(docText = '', anchor = null) {
  return Boolean(findCssAnchorMatch(docText, anchor));
}

/**
 * Resolve a preview element / inspect key to the matching CSS anchor target.
 */
export function resolveCssAnchorForInspectKey(rawKey = '', docText = '', anchors = CSS_ANCHOR_DEFS) {
  const list = Array.isArray(anchors) && anchors.length ? anchors : CSS_ANCHOR_DEFS;
  const key = String(rawKey || '').trim().toLowerCase();
  const findByKey = (k) => list.find((a) => a.key === k) || null;

  if (!key || key === 'body' || key === 'root') {
    return findByKey('root');
  }

  if (key === 'inline-code' || key === 'inlinecode' || key === 'inline_code') {
    return findByKey('inlineCode');
  }

  if (key === 'code' || key === 'pre') {
    return findByKey('code');
  }

  if (key === 'global-widgets') {
    const widgetRegex = /(?:^|\n)\s*\/\*\s*@(?:header|footer)_widget:[^\n]*/i;
    const rootAnchor = findByKey('root');
    if (docText && widgetRegex.test(docText)) {
      return {
        key: 'global-widgets',
        chipKey: 'root',
        label: '挂件指令',
        sub: '文章头尾挂件',
        regex: widgetRegex,
        template: rootAnchor?.template || '#easymd {\n  font-size: 16px;\n}'
      };
    }
    return rootAnchor;
  }

  if (key === 'ul' || key === 'ol' || key === 'li') {
    const listAnchor = findByKey('list');
    const tagRegex = buildTagSelectorRegex(key);
    return {
      key,
      chipKey: 'list',
      label: key.toUpperCase(),
      sub: listAnchor?.sub || '列表',
      regex: tagRegex,
      regexes: listAnchor?.regex ? [tagRegex, listAnchor.regex] : [tagRegex],
      template: listAnchor?.template || 'ul, ol {\n  padding-left: 20px;\n}'
    };
  }

  if (key === 'th' || key === 'td') {
    const tableAnchor = findByKey('table');
    const tagRegex = buildTagSelectorRegex(key);
    return {
      key,
      chipKey: 'table',
      label: key.toUpperCase(),
      sub: tableAnchor?.sub || '数据表格',
      regex: tagRegex,
      regexes: tableAnchor?.regex ? [tagRegex, tableAnchor.regex] : [tagRegex],
      template: tableAnchor?.template || 'table {\n  width: 100%;\n  border-collapse: collapse;\n}'
    };
  }

  if (key === 'thead' || key === 'tbody' || key === 'tr' || key === 'tables') {
    return findByKey('table');
  }

  const direct = findByKey(key);
  if (direct) return direct;

  if (EXTRA_CSS_TEMPLATES[key]) {
    return {
      key,
      chipKey: key,
      label: key.toUpperCase(),
      sub: key,
      regex: buildTagSelectorRegex(key),
      template: EXTRA_CSS_TEMPLATES[key]
    };
  }

  return findByKey('root');
}

/**
 * Resolve which CSS anchor selector owns the current caret offset in CodeMirror.
 */
export function resolveActiveCssAnchorKey(docText = '', cursorOffset = 0, anchors = CSS_ANCHOR_DEFS) {
  if (!docText || !Array.isArray(anchors) || anchors.length === 0) return '';
  const safeOffset = Math.max(0, Math.min(cursorOffset, docText.length));
  let bestKey = '';
  let bestIndex = -1;

  for (const anchor of anchors) {
    const matched = findCssAnchorMatch(docText, anchor);
    if (!matched) continue;
    if (matched.from <= safeOffset && matched.from >= bestIndex) {
      bestIndex = matched.from;
      bestKey = anchor.key;
    }
  }

  return bestKey || anchors[0].key;
}
