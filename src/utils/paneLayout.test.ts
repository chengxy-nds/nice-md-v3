import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePaneVisibility,
  computeNextPaneVisibility,
  isMarkdownContentEmpty,
  resolvePaneVisibilityForDocument,
  resolvePaneVisibilityOnContentChange,
  resolvePaneVisibilityForThemePanel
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

test('computeNextPaneVisibility blocks opening preview when document is empty', () => {
  assert.deepEqual(
    computeNextPaneVisibility({ editorVisible: true, previewVisible: false }, 'preview', { isEmpty: true }),
    { editorVisible: true, previewVisible: false }
  );
  assert.deepEqual(
    computeNextPaneVisibility({ editorVisible: true, previewVisible: false }, 'editor', { isEmpty: true }),
    { editorVisible: true, previewVisible: false }
  );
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
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: true, closeThemePanel: true }
  );

  // Switching to a non-empty document restores user preview preference
  assert.deepEqual(
    resolvePaneVisibilityForDocument({ content: '# Heading', currentEditorVisible: true, userPreviewPreference: true }),
    { editorVisible: true, previewVisible: true, autoHiddenForEmpty: false, closeThemePanel: false }
  );

  // Respects user explicitly hiding preview on non-empty docs
  assert.deepEqual(
    resolvePaneVisibilityForDocument({ content: '# Heading', currentEditorVisible: true, userPreviewPreference: false }),
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: false, closeThemePanel: false }
  );
});

test('resolvePaneVisibilityOnContentChange reveals preview on input and closes preview/theme when cleared to empty', () => {
  assert.deepEqual(
    resolvePaneVisibilityOnContentChange({
      content: '# First line',
      editorVisible: true,
      previewVisible: false,
      autoHiddenForEmpty: true,
      userPreviewPreference: true
    }),
    { editorVisible: true, previewVisible: true, autoHiddenForEmpty: false, closeThemePanel: false, changed: true }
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
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: true, closeThemePanel: false, changed: false }
  );

  // Clearing content closes preview & theme panel immediately
  assert.deepEqual(
    resolvePaneVisibilityOnContentChange({
      content: '   ',
      editorVisible: false,
      previewVisible: true,
      autoHiddenForEmpty: false,
      userPreviewPreference: true,
      themePanelVisible: true
    }),
    { editorVisible: true, previewVisible: false, autoHiddenForEmpty: true, closeThemePanel: true, changed: true }
  );
});

test('resolvePaneVisibilityForThemePanel hides only editor on open and restores prior panes on close', () => {
  // Blocked when document is empty
  assert.deepEqual(
    resolvePaneVisibilityForThemePanel({
      opening: true,
      currentEditorVisible: true,
      currentPreviewVisible: false,
      isEmpty: true
    }),
    { allowOpen: false, editorVisible: true, previewVisible: false, savedPaneState: null }
  );

  // Opening from split view hides editor and saves split snapshot
  const opened = resolvePaneVisibilityForThemePanel({
    opening: true,
    currentEditorVisible: true,
    currentPreviewVisible: true,
    isEmpty: false
  });
  assert.deepEqual(opened, {
    allowOpen: true,
    editorVisible: false,
    previewVisible: true,
    savedPaneState: { editorVisible: true, previewVisible: true }
  });

  // Closing restores split view
  const closed = resolvePaneVisibilityForThemePanel({
    opening: false,
    currentEditorVisible: opened.editorVisible,
    currentPreviewVisible: opened.previewVisible,
    savedPaneState: opened.savedPaneState,
    isEmpty: false
  });
  assert.deepEqual(closed, {
    allowOpen: false,
    editorVisible: true,
    previewVisible: true,
    savedPaneState: null
  });

  // Opening from editor-only view hides editor, shows preview, and restores editor-only on close
  const openedFromEditorOnly = resolvePaneVisibilityForThemePanel({
    opening: true,
    currentEditorVisible: true,
    currentPreviewVisible: false,
    isEmpty: false
  });
  assert.deepEqual(openedFromEditorOnly, {
    allowOpen: true,
    editorVisible: false,
    previewVisible: true,
    savedPaneState: { editorVisible: true, previewVisible: false }
  });
  const closedBackToEditorOnly = resolvePaneVisibilityForThemePanel({
    opening: false,
    currentEditorVisible: false,
    currentPreviewVisible: true,
    savedPaneState: openedFromEditorOnly.savedPaneState,
    isEmpty: false
  });
  assert.deepEqual(closedBackToEditorOnly, {
    allowOpen: false,
    editorVisible: true,
    previewVisible: false,
    savedPaneState: null
  });
});
