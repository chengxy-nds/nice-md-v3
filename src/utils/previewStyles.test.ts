import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEffectivePreviewStyles, resolveEffectiveCustomCss } from './previewStyles';

test('untouched raw-markdown document resolves to empty styles and empty customCss', () => {
  const rawTheme = { id: 'raw-markdown' };
  const merged = resolveEffectivePreviewStyles({}, rawTheme);
  assert.deepEqual(merged, {});
  assert.equal(resolveEffectiveCustomCss(merged, rawTheme), '');
});

test('raw-markdown preserves clicked preview material templates and customizer edits', () => {
  const rawTheme = { id: 'raw-markdown' };
  const docStyles = {
    h1: { materialTemplateId: 'h-atelier-monocle-double', color: '#00a9b8' },
    p: { fontSize: '17px', color: '#334155' },
    customCss: 'h1 { color: #00a9b8; }'
  };
  const merged = resolveEffectivePreviewStyles(docStyles, rawTheme);
  assert.equal(merged.h1.materialTemplateId, 'h-atelier-monocle-double');
  assert.equal(merged.h1.color, '#00a9b8');
  assert.equal(merged.p.fontSize, '17px');
  assert.equal(resolveEffectiveCustomCss(merged, rawTheme), 'h1 { color: #00a9b8; }');
});

test('styled theme merges base customStyles with document overrides without losing siblings', () => {
  const styledTheme = {
    id: 'custom-brand',
    customCss: 'p { line-height: 1.9; }',
    customStyles: {
      h1: { color: '#2775b6', fontSize: '24px' },
      blockquote: { backgroundColor: '#f8fafc', borderLeftColor: '#2775b6' }
    }
  };
  const merged = resolveEffectivePreviewStyles(
    { h1: { materialTemplateId: 'h-pill-duotone' } },
    styledTheme
  );
  assert.equal(merged.h1.color, '#2775b6');
  assert.equal(merged.h1.materialTemplateId, 'h-pill-duotone');
  assert.equal(merged.blockquote.borderLeftColor, '#2775b6');
  assert.equal(resolveEffectiveCustomCss(merged, styledTheme), 'p { line-height: 1.9; }');
});
