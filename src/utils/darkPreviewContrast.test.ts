import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCssColor,
  relativeLuminance,
  adaptTextColorForDarkPreview,
  adaptBorderColorForDarkPreview,
  adaptCssForDarkPreview,
  adaptInlineHtmlStylesForDarkPreview,
} from './darkPreviewContrast';

test('adaptTextColorForDarkPreview lifts black and dark gray ink to readable light ink', () => {
  const liftedH1 = adaptTextColorForDarkPreview('#1f2328');
  const liftedGitHub = adaptTextColorForDarkPreview('#24292e');
  const liftedMuted = adaptTextColorForDarkPreview('#57606a');

  const h1Lum = relativeLuminance(parseCssColor(liftedH1)!);
  const ghLum = relativeLuminance(parseCssColor(liftedGitHub)!);
  const mutedLum = relativeLuminance(parseCssColor(liftedMuted)!);

  assert.ok(h1Lum > 0.75, `Expected bright off-white for #1f2328, got ${liftedH1} (L=${h1Lum})`);
  assert.ok(ghLum > 0.75, `Expected bright off-white for #24292e, got ${liftedGitHub} (L=${ghLum})`);
  assert.ok(mutedLum > 0.45, `Expected legible slate for #57606a, got ${liftedMuted} (L=${mutedLum})`);
});

test('adaptTextColorForDarkPreview preserves already-light colors and lifts dark brand hues', () => {
  assert.equal(adaptTextColorForDarkPreview('#f1f5f9'), '#f1f5f9');
  assert.equal(adaptTextColorForDarkPreview('#38bdf8'), '#38bdf8');

  const liftedIndigo = adaptTextColorForDarkPreview('#2775b6');
  const liftedForest = adaptTextColorForDarkPreview('#0d6848');
  assert.ok(relativeLuminance(parseCssColor(liftedIndigo)!) > 0.4);
  assert.ok(relativeLuminance(parseCssColor(liftedForest)!) > 0.4);
});

test('adaptBorderColorForDarkPreview softens harsh light-gray borders in dark mode', () => {
  assert.equal(adaptBorderColorForDarkPreview('#d8dee4'), 'rgba(255, 255, 255, 0.14)');
  assert.equal(adaptBorderColorForDarkPreview('#dfe2e5', true), 'rgba(255, 255, 255, 0.28)');
});

test('adaptCssForDarkPreview transforms customCss dark text and harsh borders while preserving !important', () => {
  const inputCss = `
    .preview-body h1 { color: #1f2328 !important; border-bottom: 1px solid #d8dee4 !important; }
    .preview-body blockquote { color: #57606a !important; border-left: 4px solid #dfe2e5 !important; background-color: #f6f8fa !important; }
  `;
  const output = adaptCssForDarkPreview(inputCss);

  assert.ok(!output.includes('#1f2328'), 'Dark heading ink must be lifted');
  assert.ok(!output.includes('#57606a'), 'Dark blockquote ink must be lifted');
  assert.ok(!output.includes('#d8dee4'), 'Harsh light heading border must be softened');
  assert.ok(!output.includes('#f6f8fa'), 'Bright light blockquote background must be adapted');
  assert.ok(output.includes('!important'), 'Must preserve !important priority');
});

test('adaptInlineHtmlStylesForDarkPreview lifts dark inline text while preserving <pre> and opaque material cards', () => {
  const html = [
    '<section id="nice" style="background-color: #ffffff; color: #1f2328;">',
    '<h1 style="color: #24292e; border-bottom: 1px solid #eaecef;">RRCS 文档</h1>',
    '<blockquote style="border-left: 3px solid #d0d7de; color: #57606a;"><p style="color: #57606a;"><strong style="color: #1f2328;">说明：</strong>内容</p></blockquote>',
    '<section data-material="true" style="background: #fefce8; color: #854d0e;"><p style="color: #854d0e;">保留亮色卡片</p></section>',
    '<pre style="background-color: #282c34; color: #abb2bf;"><code style="color: #1f2328;">const x = 1;</code></pre>',
    '</section>',
  ].join('');

  const adapted = adaptInlineHtmlStylesForDarkPreview(html);

  // Root section bg becomes transparent, heading/blockquote/strong ink lifted
  assert.ok(adapted.includes('background-color: transparent'));
  assert.ok(!adapted.includes('color: #24292e'));
  assert.ok(!adapted.includes('color: #57606a'));
  assert.ok(adapted.includes('border-left: 3px solid rgba(255, 255, 255, 0.28)'));

  // Opaque light material card keeps its light bg and dark ink intact
  assert.ok(adapted.includes('background: #fefce8; color: #854d0e;'));
  assert.ok(adapted.includes('<p style="color: #854d0e;">保留亮色卡片</p>'));

  // <pre> code block stays completely untouched
  assert.ok(adapted.includes('<code style="color: #1f2328;">const x = 1;</code>'));
});
