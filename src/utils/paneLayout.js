/**
 * Pure split-pane visibility helpers for the Editor (left) and Preview (right) panes.
 * Guarantees at least one pane always remains visible so the workspace is never blank.
 */

export function normalizePaneVisibility({ editorVisible = true, previewVisible = true } = {}) {
  const editor = Boolean(editorVisible);
  const preview = Boolean(previewVisible);
  if (!editor && !preview) {
    return { editorVisible: true, previewVisible: true };
  }
  return { editorVisible: editor, previewVisible: preview };
}

/**
 * Compute next visibility state when the user clicks either the left (editor)
 * or right (preview) pane toggle button.
 *
 * - Both open -> clicking one closes it (single-pane mode).
 * - Single pane open -> clicking the closed one opens both (split mode).
 * - Single pane open -> clicking the only open one swaps to the other pane so
 *   the workspace never becomes empty.
 *
 * @param {{ editorVisible: boolean, previewVisible: boolean }} current
 * @param {'editor' | 'preview'} targetPane
 */
export function computeNextPaneVisibility(current, targetPane) {
  const { editorVisible, previewVisible } = normalizePaneVisibility(current);

  if (targetPane === 'editor') {
    const nextEditor = !editorVisible;
    if (!nextEditor && !previewVisible) {
      return { editorVisible: false, previewVisible: true };
    }
    return { editorVisible: nextEditor, previewVisible };
  }

  if (targetPane === 'preview') {
    const nextPreview = !previewVisible;
    if (!nextPreview && !editorVisible) {
      return { editorVisible: true, previewVisible: false };
    }
    return { editorVisible, previewVisible: nextPreview };
  }

  return { editorVisible, previewVisible };
}
