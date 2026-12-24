/**
 * Category grouping & clean display metadata for ThemeCustomizer inspector.
 * Keeps the visual editor focused and scannable instead of dumping 27 sections at once.
 */

export const INSPECTOR_GROUPS = [
  { id: 'base', label: '基础', keys: ['body', 'p', 'h1', 'h2'] },
  { id: 'headings', label: '标题', keys: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] },
  { id: 'blocks', label: '模块', keys: ['blockquote', 'callout', 'code', 'table', 'ul', 'ol', 'li', 'img', 'hr'] },
  { id: 'inline', label: '行内', keys: ['strong', 'em', 'inline-code', 'a', 'u', 'mark', 'del', 'kbd', 'sub', 'sup'] },
  { id: 'widgets', label: '挂件', keys: ['global-widgets'] }
];

export const ELEMENT_DISPLAY_NAMES = {
  body: '页面画布',
  p: '正文段落',
  h1: '一级标题 H1',
  h2: '二级标题 H2',
  h3: '三级标题 H3',
  h4: '四级标题 H4',
  h5: '五级标题 H5',
  h6: '六级标题 H6',
  code: '代码块',
  'inline-code': '行内代码',
  strong: '加粗强调',
  em: '斜体',
  del: '删除线',
  u: '下划线',
  mark: '高亮标记',
  kbd: '键盘按键',
  sub: '下标',
  sup: '上标',
  blockquote: '引用块',
  callout: '提示卡片',
  ul: '无序列表',
  ol: '有序列表',
  li: '列表项',
  table: '表格',
  hr: '分割线',
  a: '超链接',
  img: '图片',
  'global-widgets': '文章头尾挂件'
};

export const DEFAULT_EXPANDED_BY_GROUP = {
  base: ['body'],
  headings: ['h1'],
  blocks: ['blockquote'],
  inline: ['strong'],
  widgets: ['global-widgets']
};

/**
 * Normalize preview click targets (e.g. pre -> code, th/td -> table) to canonical element keys.
 */
export function normalizeInspectorTargetKey(rawKey) {
  const key = String(rawKey || '').trim().toLowerCase();
  if (!key) return 'body';
  if (key === 'inline-code' || key === 'inlinecode' || key === 'inline_code') return 'inline-code';
  if (key === 'pre' || key === 'code') return 'code';
  if (['th', 'td', 'thead', 'tbody', 'tr', 'tables'].includes(key)) return 'table';
  return key;
}

/**
 * Resolve which inspector tab contains a given element key.
 * Prefers 'base' for body/p, 'headings' for h1-h6 when jumping directly to headings, etc.
 */
export function resolveGroupForElement(rawKey, currentGroup = 'base') {
  const key = normalizeInspectorTargetKey(rawKey);
  if (key === 'global-widgets') return 'widgets';

  // If the target already exists in the current group, stay there to avoid jarring tab jumps
  const activeDef = INSPECTOR_GROUPS.find((g) => g.id === currentGroup);
  if (activeDef && activeDef.keys.includes(key)) {
    return currentGroup;
  }

  // Otherwise pick the primary semantic group for the element
  if (key === 'body' || key === 'p') return 'base';
  if (/^h[1-6]$/.test(key)) return 'headings';

  const matched = INSPECTOR_GROUPS.find((g) => g.keys.includes(key));
  return matched ? matched.id : 'base';
}

/**
 * Filter element definitions for a given group id, preserving the group's priority ordering.
 */
export function selectElementsForGroup(visibleElements = [], groupId = 'base') {
  const group = INSPECTOR_GROUPS.find((g) => g.id === groupId);
  if (!group || groupId === 'widgets') return [];
  const byKey = new Map((Array.isArray(visibleElements) ? visibleElements : []).map((el) => [el.key, el]));
  const result = [];
  for (const key of group.keys) {
    const found = byKey.get(key);
    if (found) result.push(found);
  }
  return result;
}

/**
 * Get concise display title for an element key without noisy syntax parentheses.
 */
export function getElementDisplayName(key, fallbackLabel = '') {
  return ELEMENT_DISPLAY_NAMES[key] || fallbackLabel || key;
}

/**
 * Strict accordion toggle: opening a section closes all others;
 * clicking an already-expanded section collapses it.
 */
export function toggleAccordionSection(currentExpanded, key) {
  const isAlreadyOpen = currentExpanded instanceof Set
    ? currentExpanded.has(key)
    : Array.isArray(currentExpanded) && currentExpanded.includes(key);
  if (isAlreadyOpen) {
    return new Set();
  }
  return key ? new Set([key]) : new Set();
}

/**
 * Strict accordion open: always keeps only the single target section expanded.
 */
export function openAccordionSection(key) {
  return key ? new Set([key]) : new Set();
}
