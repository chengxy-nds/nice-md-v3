import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePaneVisibility,
  computeNextPaneVisibility,
  isMarkdownContentEmpty,
  resolvePaneVisibilityForDocument,
  resolvePaneVisibilityOnContentChange
} from './paneLayout';

test('normalizePaneVisibility restores both panes if both are false', () => {
  assert.deepEqual(
    normalizePaneVisibility({ editorVisible: false, previewVisible: false }),
    { editorVisible: true, previewVisible: true }
  );
  assert.deepEqual(
    normalizePaneVisibility({ editorVisible: true, previewVisible: false }),
    { editorVisible: true, previewVisible: false }
  );
});

test('computeNextPaneVisibility toggles between split and single-pane modes', () => {
  const split = { editorVisible: true, previewVisible: true };

  // Closing left (editor) leaves right (preview) open
  const previewOnly = computeNextPaneVisibility(split, 'editor');
  assert.deepEqual(previewOnly, { editorVisible: false, previewVisible: true });

  // Clicking left again restores split view
  assert.deepEqual(computeNextPaneVisibility(previewOnly, 'editor'), split);

  // Closing right (preview) leaves left (editor) open
  const editorOnly = computeNextPaneVisibility(split, 'preview');
  assert.deepEqual(editorOnly, { editorVisible: true, previewVisible: false });

  // Clicking right again restores split view
  assert.deepEqual(computeNextPaneVisibility(editorOnly, 'preview'), split);
});

test('computeNextPaneVisibility never leaves both panes hidden', () => {
  // When only editor is visible, clicking editor swaps to preview
  assert.deepEqual(
    computeNextPaneVisibility({ editorVisible: true, previewVisible: false }, 'editor'),
    { editorVisible: false, previewVisible: true }
  );

  // When only preview is visible, clicking preview swaps to editor
  assert.deepEqual(
    computeNextPaneVisibility({ editorVisible: false, previewVisible: true }, 'preview'),
    { editorVisible: true, previewVisible: false }
  );
});

test('resolvePaneVisibilityForDocument hides preview by default when content is empty', () => {
  assert.equal(isMarkdownContentEmpty(''), true);
  assert.equal(isMarkdownContentEmpty('   \n\t '), true);
  assert.equal(isMarkdownContentEmpty('# Hello'), false);

  assert.deepEqual(
    resolvePaneVisibilityForDocument({ content: '', currentEditorVisible: true, userPreviewPreference: true }),
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: true }
  );

  // Switching to a non-empty document restores user preview preference
  assert.deepEqual(
    resolvePaneVisibilityForDocument({ content: '# Heading', currentEditorVisible: true, userPreviewPreference: true }),
    { editorVisible: true, previewVisible: true, autoHiddenForEmpty: false }
  );

  // Respects user explicitly hiding preview on non-empty docs
  assert.deepEqual(
    resolvePaneVisibilityForDocument({ content: '# Heading', currentEditorVisible: true, userPreviewPreference: false }),
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: false }
  );
});

test('resolvePaneVisibilityOnContentChange reveals preview when typing into an auto-hidden empty document', () => {
  assert.deepEqual(
    resolvePaneVisibilityOnContentChange({
      content: '# First line',
      editorVisible: true,
      previewVisible: false,
      autoHiddenForEmpty: true,
      userPreviewPreference: true
    }),
    { editorVisible: true, previewVisible: true, autoHiddenForEmpty: false, changed: true }
  );

  // Does not override when user explicitly disabled preview
  assert.deepEqual(
    resolvePaneVisibilityOnContentChange({
      content: '# First line',
      editorVisible: true,
      previewVisible: false,
      autoHiddenForEmpty: true,
      userPreviewPreference: false
    }),
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: true, changed: false }
  );
});
