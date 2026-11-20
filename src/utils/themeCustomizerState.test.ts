import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCssForCompare,
  normalizeStylesObject,
  hasThemeCustomizerUnsavedChanges
} from './themeCustomizerState';

test('built-in themes never report custom-theme unsaved state', () => {
  assert.equal(
    hasThemeCustomizerUnsavedChanges({
      isCustomTheme: false,
      currentStyles: { h1: { color: '#ff0000' } },
      savedStyles: { h1: { color: '#000000' } },
      currentCss: 'h1 { color: #ff0000; }',
      savedCss: 'h1 { color: #000000; }'
    }),
    false
  );
});

test('clean custom theme with equivalent defaults and no edits reports clean', () => {
  const savedStyles = {
    body: { backgroundColor: '#ffffff', backgroundTexture: 'clean', materialTemplateId: 'none' },
    h1: { color: '#2563eb', materialTemplateId: 'none' },
    globalWidgets: { headerWidgetId: 'none', footerWidgetId: 'none' }
  };
  const currentStyles = {
    body: { backgroundColor: '#ffffff' },
    h1: { color: '#2563eb' },
    code: { codeThemeId: 'atom-one-dark' }
  };

  assert.equal(
    hasThemeCustomizerUnsavedChanges({
      isCustomTheme: true,
      currentStyles,
      savedStyles,
      currentCss: 'h1 { color: #2563eb; }\r\n',
      savedCss: '',
      baselineCss: 'h1 { color: #2563eb; }',
      autoInjectedCodeThemeId: 'atom-one-dark'
    }),
    false
  );
});

test('custom theme reports dirty on property edits or CSS edits and clears after save', () => {
  const savedStyles = {
    body: { backgroundColor: '#ffffff' },
    h1: { color: '#2563eb', fontSize: '24px' },
    customCss: 'h1 { color: #2563eb; font-size: 24px; }'
  };

  // Property edit makes it dirty
  assert.equal(
    hasThemeCustomizerUnsavedChanges({
      isCustomTheme: true,
      currentStyles: {
        body: { backgroundColor: '#ffffff' },
        h1: { color: '#ef4444', fontSize: '24px' }
      },
      savedStyles,
      currentCss: savedStyles.customCss,
      savedCss: savedStyles.customCss
    }),
    true
  );

  // CSS edit makes it dirty
  assert.equal(
    hasThemeCustomizerUnsavedChanges({
      isCustomTheme: true,
      currentStyles: savedStyles,
      savedStyles,
      currentCss: 'h1 { color: #2563eb; font-size: 28px; }',
      savedCss: savedStyles.customCss
    }),
    true
  );

  // Saved state matches again -> clean
  assert.equal(
    hasThemeCustomizerUnsavedChanges({
      isCustomTheme: true,
      currentStyles: savedStyles,
      savedStyles,
      currentCss: normalizeCssForCompare(savedStyles.customCss),
      savedCss: savedStyles.customCss
    }),
    false
  );
});

test('normalizeStylesObject treats bg-dot-matrix and dots as identical', () => {
  const a = normalizeStylesObject({ body: { backgroundTexture: 'bg-dot-matrix' } });
  const b = normalizeStylesObject({ body: { backgroundTexture: 'dots', materialTemplateId: 'dots' } });
  assert.deepEqual(a, b);
});
