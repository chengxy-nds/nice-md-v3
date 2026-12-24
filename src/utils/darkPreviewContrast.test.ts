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

test('adaptBorderColorForDarkPreview softens harsh light-gray and pastel borders in dark mode', () => {
  assert.equal(adaptBorderColorForDarkPreview('#d8dee4'), 'rgba(255, 255, 255, 0.14)');
  assert.equal(adaptBorderColorForDarkPreview('#dfe2e5', true), 'rgba(255, 255, 255, 0.28)');
  const pastelBlue = adaptBorderColorForDarkPreview('#bfdbfe');
  assert.ok(pastelBlue.startsWith('rgba(') && pastelBlue.endsWith('0.32)'), `Expected translucent pastel blue border, got ${pastelBlue}`);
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

test('adaptInlineHtmlStylesForDarkPreview adapts pastel/neutral material cards, preserves vivid badges and <pre>', () => {
  const html = [
    '<section id="nice" style="background-color: #ffffff; color: #1f2328;">',
    '<h1 style="color: #24292e; border-bottom: 1px solid #eaecef;">RRCS 文档</h1>',
    '<blockquote style="border-left: 3px solid #d0d7de; color: #57606a;"><p style="color: #57606a;"><strong style="color: #1f2328;">说明：</strong>内容</p></blockquote>',
    '<section data-material="true" style="background: #fefce8; border: 1px solid #fde68a; color: #854d0e;"><p style="color: #854d0e;">暖黄提示卡片</p></section>',
    '<section data-material="true" style="background: #ffffff; border: 1px solid #e2e8f0;"><p style="color: #0f172a;">素白卡片</p></section>',
    '<section data-material="true"><span style="background: #f5c249; color: #18181b;"><span style="color: #18181b;">01</span></span></section>',
    '<section data-material="true" style="height: 2.5px; background: #0f172a;"></section>',
    '<pre style="background-color: #282c34; color: #abb2bf;"><code style="color: #1f2328;">const x = 1;</code></pre>',
    '</section>',
  ].join('');

  const adapted = adaptInlineHtmlStylesForDarkPreview(html);

  // Root section bg becomes transparent, heading/blockquote/strong ink lifted
  assert.ok(adapted.includes('background-color: transparent'));
  assert.ok(!adapted.includes('color: #24292e'));
  assert.ok(!adapted.includes('color: #57606a'));
  assert.ok(adapted.includes('border-left: 3px solid rgba(255, 255, 255, 0.28)'));

  // Pastel material card converts to hue-preserving dark translucent surface and lifts ink
  assert.ok(!adapted.includes('background: #fefce8'), 'Pastel yellow card bg should adapt for dark canvas');
  assert.ok(!adapted.includes('color: #854d0e'), 'Dark brown ink inside adapted pastel card should lift');

  // White material card converts to elevated dark card and lifts ink
  assert.ok(adapted.includes('background: rgba(255, 255, 255, 0.05)'));
  assert.ok(!adapted.includes('color: #0f172a'));

  // Vivid bright badge keeps its vivid yellow bg AND dark ink inside it
  assert.ok(adapted.includes('background: #f5c249; color: #18181b;'));
  assert.ok(adapted.includes('<span style="color: #18181b;">01</span>'));

  // Thin dark horizontal rule lifts to visible translucent light rule
  assert.ok(adapted.includes('height: 2.5px; background: rgba(255, 255, 255, 0.34)'));

  // <pre> code block stays completely untouched
  assert.ok(adapted.includes('<code style="color: #1f2328;">const x = 1;</code>'));
});

test('adaptInlineHtmlStylesForDarkPreview adapts dark neutral SVG icons while keeping vivid-backdrop SVGs intact', () => {
  const darkIconSvg = '<svg width="16" height="16"><path d="M0 0h16" stroke="#0f172a"/></svg>';
  const signpostSvg = '<svg width="80" height="34"><path fill="#6ee7b7" stroke="#0f172a"/><text fill="#0f172a">TOP 1</text></svg>';

  const adaptedIcon = adaptInlineHtmlStylesForDarkPreview(darkIconSvg);
  assert.ok(!adaptedIcon.includes('stroke="#0f172a"'), 'Dark neutral SVG stroke should lift in dark mode');

  const adaptedSignpost = adaptInlineHtmlStylesForDarkPreview(signpostSvg);
  assert.ok(adaptedSignpost.includes('fill="#0f172a"'), 'Dark text on vivid #6ee7b7 SVG shape must stay dark');
});

test('adaptInlineHtmlStylesForDarkPreview adapts highlighter gradients, dark background textures, and slate SVG dividers', () => {
  const underlineHtml = '<span style="background-image: linear-gradient(180deg, transparent 58%, rgba(254, 240, 138, 0.78) 58%);" data-material="true">重点句</span>';
  const adaptedUnderline = adaptInlineHtmlStylesForDarkPreview(underlineHtml);
  assert.ok(!adaptedUnderline.includes('rgba(254, 240, 138, 0.78)'), 'Bright yellow highlighter should tone down for dark mode');

  const textureHtml = '<section id="nice" style="background-color: #f4f1ea; background-image: radial-gradient(rgba(53, 89, 73, 0.14) 1px, transparent 1px);"></section>';
  const adaptedTexture = adaptInlineHtmlStylesForDarkPreview(textureHtml);
  assert.ok(adaptedTexture.includes('background-color: transparent'), 'Root paper background should become transparent');
  assert.ok(!adaptedTexture.includes('rgba(53, 89, 73, 0.14)'), 'Dark subtle texture dots should lift for dark canvas visibility');

  const blueprintHeading = '<section style="background-color: #1e3a5f; background-image: linear-gradient(rgba(255, 255, 255, 0.11) 1px, transparent 1px);"><span style="color: #ffffff;">标题</span></section>';
  const adaptedBlueprint = adaptInlineHtmlStylesForDarkPreview(blueprintHeading);
  assert.ok(adaptedBlueprint.includes('rgba(255, 255, 255, 0.11)'), 'Subtle white blueprint gridlines should stay intact');

  const scissorsSvg = '<svg width="16" height="16"><circle cx="6" cy="6" r="2.5" stroke="#64748b" stroke-width="1.8"/></svg>';
  const adaptedScissors = adaptInlineHtmlStylesForDarkPreview(scissorsSvg);
  assert.ok(!adaptedScissors.includes('stroke="#64748b"'), 'Dark slate SVG stroke (#64748b) should lift for dark canvas visibility');
});

