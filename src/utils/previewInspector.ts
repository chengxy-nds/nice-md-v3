/**
 * Pure selector & label mapping helpers for the preview element inspector overlay.
 */
import { getElementDisplayName, normalizeInspectorTargetKey } from './themeInspectorGroups';

export interface PreviewInspectMatch {
  key: string;
  label: string;
  selector: string;
  isCanvas?: boolean;
}

const INSPECT_PRIORITY_RULES: Array<{ key: string; selector: string }> = [
  { key: 'code', selector: '[data-code-block="true"], .code-snippet__fix, pre, .hljs' },
  { key: 'inline-code', selector: 'code, [data-tag="code"]' },
  { key: 'mark', selector: 'mark, [data-tag="mark"]' },
  { key: 'kbd', selector: 'kbd, [data-tag="kbd"]' },
  { key: 'del', selector: 'del, s, strike, [data-tag="del"]' },
  { key: 'u', selector: 'u, ins, [data-tag="u"]' },
  { key: 'strong', selector: 'strong, b' },
  { key: 'em', selector: 'em, i' },
  { key: 'sub', selector: 'sub, [data-tag="sub"]' },
  { key: 'sup', selector: 'sup, [data-tag="sup"]' },
  { key: 'a', selector: 'a' },
  { key: 'img', selector: 'img' },
  { key: 'h1', selector: 'h1, [data-heading="h1"], [data-tag="h1"]' },
  { key: 'h2', selector: 'h2, [data-heading="h2"], [data-tag="h2"]' },
  { key: 'h3', selector: 'h3, [data-heading="h3"], [data-tag="h3"]' },
  { key: 'h4', selector: 'h4, [data-heading="h4"], [data-tag="h4"]' },
  { key: 'h5', selector: 'h5, [data-heading="h5"], [data-tag="h5"]' },
  { key: 'h6', selector: 'h6, [data-heading="h6"], [data-tag="h6"]' },
  { key: 'callout', selector: '[data-tag="callout"], section[data-container], .md-container' },
  { key: 'blockquote', selector: 'blockquote, [data-tag="blockquote"]' },
  { key: 'table', selector: 'table, .table-container, [data-table-material], [data-tag="table"]' },
  { key: 'li', selector: 'li, [data-tag="li"]' },
  { key: 'ul', selector: 'ul' },
  { key: 'ol', selector: 'ol' },
  { key: 'hr', selector: 'hr, [data-tag="hr"]' },
  { key: 'p', selector: 'p, [data-tag="p"]' }
];

const INLINE_INSPECT_KEYS = new Set([
  'code',
  'inline-code',
  'mark',
  'kbd',
  'del',
  'u',
  'strong',
  'em',
  'sub',
  'sup',
  'a',
  'img'
]);

function getAncestorDepth(target: any, ancestor: any): number {
  if (!target || !ancestor) return Number.POSITIVE_INFINITY;
  let cur = target;
  let depth = 0;
  while (cur && depth < 64) {
    if (cur === ancestor) return depth;
    cur = cur.parentElement || cur.parent || null;
    depth += 1;
  }
  return Number.POSITIVE_INFINITY;
}

export function getPreviewInspectLabel(rawKey: string): string {
  const key = normalizeInspectorTargetKey(rawKey);
  if (key === 'global-widgets') return '文章头尾挂件';
  return getElementDisplayName(key, key.toUpperCase());
}

export function getInspectSelectorForKey(rawKey: string): string {
  const key = normalizeInspectorTargetKey(rawKey);
  const found = INSPECT_PRIORITY_RULES.find((r) => r.key === key);
  return found ? found.selector : '';
}

export function resolvePreviewInspectMatch(
  target: any,
  boundaryEl?: any
): { key: string; label: string; el: any } | null {
  if (!target || typeof target.closest !== 'function') return null;

  // Check if hovering/clicking inside a [data-material="true"] wrapper
  const materialNode = target.closest('[data-material="true"]');
  if (materialNode) {
    // 1. Explicit header/footer widget slots
    if (materialNode.hasAttribute?.('data-widget-slot')) {
      return {
        key: 'global-widgets',
        label: getPreviewInspectLabel('global-widgets'),
        el: materialNode
      };
    }

    // 2. Code blocks carry data-material="true" for style isolation — always treat as code block
    if (
      materialNode.hasAttribute?.('data-code-block') ||
      materialNode.classList?.contains?.('code-snippet__fix') ||
      (typeof materialNode.querySelector === 'function' && Boolean(materialNode.querySelector('pre, .hljs')))
    ) {
      return { key: 'code', label: getPreviewInspectLabel('code'), el: materialNode };
    }

    // 3. Heading/table/blockquote/callout/hr materials
    const headingTag = materialNode.getAttribute?.('data-heading');
    if (headingTag && /^h[1-6]$/i.test(headingTag)) {
      const key = headingTag.toLowerCase();
      return { key, label: getPreviewInspectLabel(key), el: materialNode };
    }
    if (materialNode.hasAttribute?.('data-table-material')) {
      return { key: 'table', label: getPreviewInspectLabel('table'), el: materialNode };
    }
    if (materialNode.tagName?.toLowerCase() === 'blockquote') {
      return { key: 'blockquote', label: getPreviewInspectLabel('blockquote'), el: materialNode };
    }
    if (materialNode.hasAttribute?.('data-container') || materialNode.getAttribute?.('data-tag') === 'callout') {
      return { key: 'callout', label: getPreviewInspectLabel('callout'), el: materialNode };
    }
    if (materialNode.tagName?.toLowerCase() === 'hr' || materialNode.getAttribute?.('data-tag') === 'hr') {
      return { key: 'hr', label: getPreviewInspectLabel('hr'), el: materialNode };
    }
  }

  let bestBlockMatch: { key: string; label: string; el: any; depth: number } | null = null;

  for (const rule of INSPECT_PRIORITY_RULES) {
    const matched = target.closest(rule.selector);
    if (!matched) continue;
    if (boundaryEl && !boundaryEl.contains(matched)) continue;

    if (INLINE_INSPECT_KEYS.has(rule.key)) {
      // Prefer outer code-block wrapper / pre so the whole code card highlights cleanly
      if (rule.key === 'code') {
        const codeHost = matched.closest('[data-code-block="true"], .code-snippet__fix, pre');
        if (codeHost && (!boundaryEl || boundaryEl.contains(codeHost))) {
          return { key: 'code', label: getPreviewInspectLabel('code'), el: codeHost };
        }
      }
      if (rule.key === 'inline-code') {
        const parentCodeHost = matched.closest('[data-code-block="true"], .code-snippet__fix, pre, .hljs');
        if (parentCodeHost) {
          return { key: 'code', label: getPreviewInspectLabel('code'), el: parentCodeHost };
        }
      }
      return {
        key: rule.key,
        label: getPreviewInspectLabel(rule.key),
        el: matched
      };
    }

    // Keep p as fallback only when no enclosing block container matched
    if (rule.key === 'p') {
      if (bestBlockMatch) {
        return { key: bestBlockMatch.key, label: bestBlockMatch.label, el: bestBlockMatch.el };
      }
      return {
        key: rule.key,
        label: getPreviewInspectLabel(rule.key),
        el: matched
      };
    }

    const depth = getAncestorDepth(target, matched);
    if (!bestBlockMatch || depth < bestBlockMatch.depth) {
      bestBlockMatch = {
        key: rule.key,
        label: getPreviewInspectLabel(rule.key),
        el: matched,
        depth
      };
    }
  }

  if (bestBlockMatch) {
    return { key: bestBlockMatch.key, label: bestBlockMatch.label, el: bestBlockMatch.el };
  }

  return null;
}

export function computeOverlayBoxRect(
  targetRect: { left: number; top: number; width: number; height: number },
  wrapperRect: { left: number; top: number; width: number; height: number },
  pad = 3
) {
  return {
    left: Math.round(targetRect.left - wrapperRect.left - pad),
    top: Math.round(targetRect.top - wrapperRect.top - pad),
    width: Math.max(8, Math.round(targetRect.width + pad * 2)),
    height: Math.max(8, Math.round(targetRect.height + pad * 2))
  };
}
