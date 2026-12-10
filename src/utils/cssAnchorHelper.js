/**
 * CSS Source Editor quick anchor definitions and pure cursor-tracking helpers.
 */

export const CSS_ANCHOR_DEFS = [
  { key: 'root', label: '#easymd', sub: '全局正文', group: 'base', regex: /(?:^|\n)\s*#(?:easymd|nice)\s*\{/i, template: '#easymd {\n  font-size: 16px;\n  color: #3f3f3f;\n}' },
  { key: 'p', label: 'P', sub: '正文段落', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?p\b/i, template: 'p {\n  font-size: 15px;\n  line-height: 1.8;\n  color: #3f3f3f;\n}' },
  { key: 'h1', label: 'H1', sub: '一级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h1\b/i, template: 'h1 {\n  font-size: 24px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h2', label: 'H2', sub: '二级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h2\b/i, template: 'h2 {\n  font-size: 20px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h3', label: 'H3', sub: '三级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h3\b/i, template: 'h3 {\n  font-size: 17px;\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'h4', label: 'H4', sub: '四级标题', group: 'base', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?h4\b/i, template: 'h4 {\n  font-size: 15px;\n  font-weight: bold;\n  color: #2b2b2b;\n}' },
  { key: 'blockquote', label: 'Quote', sub: '引用块', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?blockquote\b/i, template: 'blockquote {\n  border-left: 4px solid #2775b6;\n  background-color: #f8f9fa;\n  padding: 10px 14px;\n}' },
  { key: 'code', label: 'Code', sub: '代码块', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?(?:pre|code)\b/i, template: 'pre {\n  background-color: #282c34;\n  color: #abb2bf;\n  border-radius: 8px;\n}' },
  { key: 'inlineCode', label: '`Code`', sub: '行内代码', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?code\s*\{/i, template: 'code {\n  background-color: rgba(27, 31, 35, 0.05);\n  color: #d14;\n  padding: 2px 4px;\n}' },
  { key: 'table', label: 'Table', sub: '数据表格', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?table\b/i, template: 'table {\n  width: 100%;\n  border-collapse: collapse;\n}' },
  { key: 'img', label: 'Img', sub: '文章配图', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?img\b/i, template: 'img {\n  border-radius: 8px;\n  max-width: 100%;\n}' },
  { key: 'list', label: 'List', sub: '有序无序', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?(?:ul|ol|li)\b/i, template: 'ul, ol {\n  padding-left: 20px;\n}' },
  { key: 'hr', label: 'HR', sub: '分割线', group: 'block', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?hr\b/i, template: 'hr {\n  border: none;\n  border-top: 1px solid #e1e4e8;\n  margin: 24px 0;\n}' },
  { key: 'strong', label: 'Bold', sub: '文本加粗', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?strong\b/i, template: 'strong {\n  font-weight: bold;\n  color: #2775b6;\n}' },
  { key: 'mark', label: 'Mark', sub: '高亮标记', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?mark\b/i, template: 'mark {\n  background-color: #fff566;\n  color: #000;\n}' },
  { key: 'a', label: 'Link', sub: '超链接', group: 'inline', regex: /(?:^|\n|,)\s*(?:#(?:easymd|nice)\s+|xiaofu\s+|\.markdown-body\s+)?a\b/i, template: 'a {\n  color: #2775b6;\n  text-decoration: none;\n}' }
];

/**
 * Determine whether the CSS text already defines a rule for the given anchor.
 */
export function hasCssAnchorRule(docText = '', anchor = null) {
  if (!docText || !anchor || !anchor.regex) return false;
  return anchor.regex.test(docText);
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
    if (!anchor?.regex) continue;
    const match = docText.match(anchor.regex);
    if (!match || typeof match.index !== 'number') continue;
    const leadingOffset = Math.max(0, match[0].search(/\S/));
    const ruleStart = match.index + leadingOffset;
    if (ruleStart <= safeOffset && ruleStart >= bestIndex) {
      bestIndex = ruleStart;
      bestKey = anchor.key;
    }
  }

  return bestKey || anchors[0].key;
}
