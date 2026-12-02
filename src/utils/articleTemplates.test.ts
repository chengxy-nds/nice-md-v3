import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTICLE_TEMPLATE_CATEGORIES,
  articleTemplates,
  filterArticleTemplates,
  getArticleTemplateById,
  getArticleTemplateCategoryCounts
} from './articleTemplates.js';
import { builtInThemeIds } from './themePresets.js';

test('articleTemplates defines at least 10 unique structured templates with valid categories and themes', () => {
  assert.ok(articleTemplates.length >= 10, `expected >= 10 templates, got ${articleTemplates.length}`);

  const validCategoryIds = new Set(ARTICLE_TEMPLATE_CATEGORIES.map((c) => c.id).filter((id) => id !== 'all'));
  const seenIds = new Set();

  for (const tpl of articleTemplates) {
    assert.ok(tpl.id && typeof tpl.id === 'string', 'template must have id');
    assert.ok(!seenIds.has(tpl.id), `duplicate template id: ${tpl.id}`);
    seenIds.add(tpl.id);

    assert.ok(validCategoryIds.has(tpl.category), `invalid category "${tpl.category}" on ${tpl.id}`);
    assert.ok(tpl.title && tpl.title.trim().length >= 4, `title too short on ${tpl.id}`);
    assert.ok(tpl.summary && tpl.summary.trim().length >= 8, `summary too short on ${tpl.id}`);
    assert.ok(Array.isArray(tpl.sections) && tpl.sections.length >= 3, `sections outline missing on ${tpl.id}`);
    assert.ok(
      builtInThemeIds.has(tpl.recommendedThemeId),
      `recommendedThemeId "${tpl.recommendedThemeId}" must reference a built-in theme`
    );
    assert.ok(
      typeof tpl.content === 'string' && tpl.content.includes('# ') && tpl.content.includes('## '),
      `template ${tpl.id} must contain structured H1 + H2 markdown content`
    );
  }
});

test('articleTemplates covers key requested genres: tech postmortem, book review, weekly report, interview', () => {
  assert.ok(getArticleTemplateById('tech-postmortem'));
  assert.ok(getArticleTemplateById('editorial-book-review'));
  assert.ok(getArticleTemplateById('work-weekly'));
  assert.ok(getArticleTemplateById('editorial-interview'));
  assert.ok(getArticleTemplateById('full-syntax-guide'));
});

test('filterArticleTemplates filters accurately by category, title, summary, and section outline', () => {
  const all = filterArticleTemplates(articleTemplates, { category: 'all', query: '' });
  assert.equal(all.length, articleTemplates.length);

  const eng = filterArticleTemplates(articleTemplates, { category: 'engineering' });
  assert.ok(eng.length >= 3);
  assert.ok(eng.every((t) => t.category === 'engineering'));

  const interviewHits = filterArticleTemplates(articleTemplates, { query: '访谈' });
  assert.ok(interviewHits.some((t) => t.id === 'editorial-interview'));

  const sectionHits = filterArticleTemplates(articleTemplates, { query: '时间线' });
  assert.ok(sectionHits.some((t) => t.id === 'tech-postmortem'));

  const empty = filterArticleTemplates(articleTemplates, { category: 'editorial', query: 'SQL索引不存在词' });
  assert.equal(empty.length, 0);
});

test('getArticleTemplateCategoryCounts matches filtered totals', () => {
  const counts = getArticleTemplateCategoryCounts(articleTemplates);
  assert.equal(counts.all, articleTemplates.length);
  const sum = Object.entries(counts)
    .filter(([k]) => k !== 'all')
    .reduce((acc, [, v]) => acc + v, 0);
  assert.equal(sum, articleTemplates.length);
});
