import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePaneVisibility, computeNextPaneVisibility } from './paneLayout';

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
