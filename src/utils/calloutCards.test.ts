import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTAINER_CONFIGS } from './markdownExtensions';
import { calloutTemplates } from './materialTemplates';
import { adaptInlineHtmlStylesForDarkPreview, parseCssColor, relativeLuminance } from './darkPreviewContrast';

test('CONTAINER_CONFIGS uses crisp editorial tokens without raw emojis or muddy colored body text', () => {
  const requiredTypes = ['note', 'info', 'tip', 'important', 'warning', 'danger', 'caution'];
  for (const type of requiredTypes) {
    const cfg = CONTAINER_CONFIGS[type];
    assert.ok(cfg, `Missing config for ${type}`);
    assert.ok(cfg.label && !/[💡📌⚠️🛑ℹ️()]/.test(cfg.label), `${type} label should be concise without emoji or parenthetical suffix`);
    assert.equal(cfg.bg, '#ffffff', `${type} body background should be crisp white`);
    assert.equal(cfg.textColor, '#27272a', `${type} body ink should use high-contrast dark neutral`);
    assert.ok(cfg.headerBg && cfg.divider && cfg.border && cfg.accent && cfg.titleColor, `${type} missing editorial color tokens`);
    assert.ok(cfg.svgBody && cfg.svgBody.includes('<path') || cfg.svgBody.includes('<circle'), `${type} must provide inline SVG geometry`);
  }
});

test('calloutTemplates avoid thick left accent borders and floating icon gutters', () => {
  for (const tpl of calloutTemplates) {
    const htmlSources = [tpl.previewHtml || ''];
    if (typeof tpl.render === 'function') {
      const rendered = tpl.render('<p>正文示例内容</p>', '示例标题');
      if (rendered) htmlSources.push(rendered);
    }

    for (const html of htmlSources) {
      assert.ok(
        !/border-left\s*:\s*(?:3(?:\.5)?|4)px\s+solid/i.test(html),
        `${tpl.id} must not use thick border-left accent stripes`
      );
      assert.ok(
        !/[💡📌⚠️🛑ℹ️]/u.test(html),
        `${tpl.id} must not use raw system emojis in card chrome`
      );
    }
  }

  const noneTpl = calloutTemplates.find((t) => t.id === 'none');
  assert.ok(noneTpl?.previewHtml.includes('border-top: 2.5px solid #059669'));

  for (const id of ['c-notion-info', 'c-notion-tip', 'c-notion-warning', 'c-notion-danger']) {
    const tpl = calloutTemplates.find((t) => t.id === id);
    assert.ok(tpl, `Missing ${id}`);
    const rendered = tpl!.render('测试内容', '测试标题');
    assert.ok(rendered && !rendered.includes('align-items: flex-start'), `${id} should stack header horizontally above body`);
    assert.ok(rendered.includes('color: #27272a'), `${id} body ink should be crisp #27272a`);
  }
});

test('darkPreviewContrast preserves legibility of redesigned default callout cards', () => {
  const tipCfg = CONTAINER_CONFIGS.tip;
  const sampleHtml = `<section data-material="true" data-tag="callout" style="margin: 20px 0; background-color: ${tipCfg.bg}; border-top: 2.5px solid ${tipCfg.accent}; border-right: 1px solid ${tipCfg.border}; border-bottom: 1px solid ${tipCfg.border}; border-left: 1px solid ${tipCfg.border}; border-radius: 8px;"><section style="padding: 9px 16px; background-color: ${tipCfg.headerBg}; border-bottom: 1px solid ${tipCfg.divider}; display: flex; align-items: center;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none">${tipCfg.svgBody}</svg><strong style="font-size: 13.5px; color: ${tipCfg.titleColor};">实用技巧</strong></section><section style="padding: 13px 16px 14px 16px; background-color: ${tipCfg.bg}; color: ${tipCfg.textColor};">示例文本内容</section></section>`;

  const adapted = adaptInlineHtmlStylesForDarkPreview(sampleHtml);
  assert.ok(!adapted.includes('background-color: #ffffff'), 'White card surface should adapt in dark mode');
  assert.ok(!adapted.includes(`color: ${tipCfg.textColor}`), 'Dark #27272a body ink should lift for dark canvas');
  assert.ok(!adapted.includes(`color: ${tipCfg.titleColor}`), 'Dark emerald header title should lift for dark canvas');
  assert.ok(adapted.includes(`border-top: 2.5px solid ${tipCfg.accent}`), 'Emerald top rule should stay visible');

  const accentLum = relativeLuminance(parseCssColor(tipCfg.accent)!);
  assert.ok(accentLum >= 0.14, `Accent ${tipCfg.accent} luminance (${accentLum}) should remain clearly visible on dark canvas`);
});
