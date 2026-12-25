import test from 'node:test';
import assert from 'node:assert/strict';
import { themes, groupThemesByCategory, isBuiltInTheme, getThemeDefaultStyles } from './themePresets.js';
import { buildThemeTypoCss, buildWechatTypo } from './themeTypography.js';

test('groupThemesByCategory puts all built-in presets into builtIn when no custom themes exist', () => {
  const { builtIn, custom } = groupThemesByCategory([
    { id: 'classic-indigo', name: '山海 · 经典' },
    { id: 'typora-dark', name: 'Typora · 深色夜间' }
  ]);
  assert.deepEqual(builtIn.map(t => t.id), ['classic-indigo', 'typora-dark']);
  assert.deepEqual(custom, []);
});

test('groupThemesByCategory separates user custom themes from built-in themes and deduplicates ids', () => {
  const { builtIn, custom } = groupThemesByCategory([
    { id: 'classic-indigo', name: '山海 · 经典' },
    { id: 'custom-123', name: '我的极简蓝', isCustom: true },
    { id: 'mountain-warm', name: '山海 · 暖沙' },
    { id: 'custom-123', name: 'Duplicate' },
    { id: 'user-saved-without-prefix', name: '未加前缀自定义' }
  ]);
  assert.deepEqual(builtIn.map(t => t.id), ['classic-indigo', 'mountain-warm']);
  assert.deepEqual(custom.map(t => t.id), ['custom-123', 'user-saved-without-prefix']);
});

test('groupThemesByCategory classifies default exported themes as built-in with raw-markdown first', () => {
  const { builtIn } = groupThemesByCategory(themes);
  assert.ok(builtIn.length >= 14);
  assert.equal(themes[0].id, 'raw-markdown');
  assert.equal(builtIn[0].id, 'raw-markdown');
  assert.ok(builtIn.some(t => t.id === 'classic-indigo'));
});

test('all 5 couture built-in themes have distinct architectural variants across web + WeChat', () => {
  const expected = {
    'atelier-monocle': { h1: 'broadsheet', quote: 'pullquote-mark', table: 'booktabs', dark: false },
    'atelier-songti': { h1: 'washi-seal', quote: 'washi-card', table: 'striped-soft', dark: false },
    'atelier-prussian': { h1: 'swiss-block', quote: 'swiss-offset', table: 'swiss-grid', dark: false },
    'atelier-cinnabar': { h1: 'salon-crest', quote: 'salon-frame', table: 'salon-soft', dark: false },
    'atelier-obsidian': { h1: 'obsidian-gold', quote: 'obsidian-velvet', table: 'obsidian-gallery', dark: true }
  };

  const seenH1 = new Set();
  const seenQuotes = new Set();
  const seenTables = new Set();

  for (const [id, spec] of Object.entries(expected)) {
    assert.equal(isBuiltInTheme(id), true, `${id} should be a built-in theme`);
    const theme = themes.find(t => t.id === id);
    assert.ok(theme, `${id} should exist in themes`);
    assert.equal(Boolean(theme.dark), spec.dark, `${id} dark flag should match`);
    assert.equal(theme.typography?.h1?.variant, spec.h1, `${id} h1 variant`);
    assert.equal(theme.typography?.blockquote?.variant, spec.quote, `${id} blockquote variant`);
    assert.equal(theme.typography?.table?.variant, spec.table, `${id} table variant`);

    seenH1.add(theme.typography?.h1?.variant);
    seenQuotes.add(theme.typography?.blockquote?.variant);
    seenTables.add(theme.typography?.table?.variant);

    const css = buildThemeTypoCss(theme);
    assert.ok(css.includes(`[data-theme="${id}"]`), `${id} CSS should scope to data-theme`);
    assert.ok(!css.includes('.markdown-body .markdown-body'), `${id} should not emit nested markdown-body selector`);

    const colors = {
      primary: theme.styles['--accent-color'],
      secondary: theme.styles['--accent-hover'],
      accentBg: theme.styles['--accent-bg'],
      border: theme.styles['--border-color'],
      text: theme.styles['--text-main'],
      muted: theme.styles['--text-muted'],
      codeBg: theme.styles['--code-bg'],
      codeText: theme.styles['--code-text']
    };
    const wechat = buildWechatTypo(theme, colors);
    assert.ok(wechat.h1, `${id} should produce WeChat h1 style`);
    assert.ok(wechat.blockquote, `${id} should produce WeChat blockquote style`);
    assert.equal(wechat.tableVariant, spec.table, `${id} WeChat tableVariant should match`);

    const defaults = getThemeDefaultStyles(id);
    assert.equal(defaults.body.backgroundColor, theme.styles['--bg-preview']);
    if (id === 'atelier-prussian') {
      assert.equal(defaults.h1.color, '#ffffff', 'Swiss block H1 should preserve white text on Klein blue');
    }
    if (id === 'atelier-obsidian') {
      assert.equal(defaults.body.backgroundColor, '#141416', 'Obsidian paper must be true dark');
      assert.equal(defaults.p.color, theme.styles['--text-main'], 'Obsidian body text must be high-contrast ivory');
    }
  }

  assert.equal(seenH1.size, 5, 'all 5 couture themes must have unique h1 architectures');
  assert.equal(seenQuotes.size, 5, 'all 5 couture themes must have unique blockquote architectures');
  assert.equal(seenTables.size, 5, 'all 5 couture themes must have unique table architectures');
});

test('morandi-editorial built-in theme faithfully encodes 3-tier sage palette, typography, half-highlight, and 3-dot ornaments', () => {
  assert.equal(isBuiltInTheme('morandi-editorial'), true);
  const theme = themes.find(t => t.id === 'morandi-editorial');
  assert.ok(theme, 'morandi-editorial should exist in themes');
  assert.equal(theme.name, '莫兰迪编辑');
  assert.equal(theme.dark, false);

  // 01 深浅: #6B8576 / #DFE5E1 / #F4F6F4
  assert.equal(theme.typography.h3.color.toLowerCase(), '#6b8576');
  assert.equal(theme.typography.blockquote.borderColor.toLowerCase(), '#6b8576');
  assert.equal(theme.typography.h2.borderColor.toLowerCase(), '#dfe5e1');
  assert.equal(theme.typography.blockquote.bg.toLowerCase(), '#f4f6f4');

  // 02 重点: #222222 bold + bottom-half #DFE5E1 wash
  assert.equal(theme.typography.strong.color.toLowerCase(), '#222222');
  assert.equal(theme.typography.strong.weight, 700);
  assert.equal(theme.typography.strong.highlightBg.toLowerCase(), '#dfe5e1');

  // 03 正文: 15px, 1.86 line-height, #222222
  assert.equal(theme.typography.p.size, '15px');
  assert.equal(theme.typography.p.lineHeight, 1.86);
  assert.equal(theme.typography.p.color.toLowerCase(), '#222222');

  // 细节补充: 开头与分隔线由浅到深三个圆点
  assert.equal(theme.typography.h1.variant, 'morandi-dots');
  assert.equal(theme.typography.hr.variant, 'morandi-dots');

  const css = buildThemeTypoCss(theme);
  assert.ok(css.includes('[data-theme="morandi-editorial"]'));
  assert.ok(css.includes('linear-gradient(180deg, transparent 56%, #dfe5e1 56%'));
  assert.ok(css.includes('%23F4F6F4') && css.includes('%23DFE5E1') && css.includes('%236B8576'));

  const wechat = buildWechatTypo(theme, {
    primary: theme.styles['--accent-color'],
    secondary: theme.styles['--accent-hover'],
    accentBg: theme.styles['--accent-bg'],
    border: theme.styles['--border-color'],
    text: theme.styles['--text-main'],
    muted: theme.styles['--text-muted'],
    codeBg: theme.styles['--code-bg'],
    codeText: theme.styles['--code-text']
  });
  assert.equal(wechat.hrVariant, 'morandi-dots');
  assert.deepEqual(wechat.hrDots, ['#f4f6f4', '#dfe5e1', '#6b8576']);
  assert.ok(wechat.strong.includes('#222222') && wechat.strong.includes('#dfe5e1'));
  assert.ok(wechat.h1.includes('%236B8576'));
});

test('all 8 classic Typora themes are registered with correct dark flags and compile CSS + WeChat styles', () => {
  const expected = {
    'typora-github': false,
    'typora-vue': false,
    'typora-dark': true,
    'typora-newsprint': false,
    'typora-gothic': false,
    'typora-pixyll': false,
    'typora-whitey': false,
    'typora-night': true
  };

  for (const [id, isDark] of Object.entries(expected)) {
    assert.equal(isBuiltInTheme(id), true, `${id} should be built-in`);
    const theme = themes.find(t => t.id === id);
    assert.ok(theme, `${id} should exist in themes`);
    assert.equal(Boolean(theme.dark), isDark, `${id} dark flag mismatch`);
    const css = buildThemeTypoCss(theme);
    assert.ok(css.includes(`[data-theme="${id}"]`), `${id} CSS should scope to data-theme`);
    const wechat = buildWechatTypo(theme, {
      primary: theme.styles['--accent-color'],
      secondary: theme.styles['--accent-hover'],
      accentBg: theme.styles['--accent-bg'],
      border: theme.styles['--border-color'],
      text: theme.styles['--text-main'],
      muted: theme.styles['--text-muted'],
      codeBg: theme.styles['--code-bg'],
      codeText: theme.styles['--code-text']
    });
    assert.ok(wechat.h1 && wechat.p && wechat.blockquote, `${id} should build valid WeChat styles`);
  }
});
