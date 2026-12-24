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
export function computeNextPaneVisibility(current, targetPane, { isEmpty = false } = {}) {
  if (isEmpty) {
    return { editorVisible: true, previewVisible: false };
  }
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

export function isMarkdownContentEmpty(content = '') {
  return !String(content ?? '').trim();
}

/**
 * Resolve split-pane visibility when opening or switching to a document.
 * Empty documents hide the right preview pane by default without overwriting
 * the user's persisted preview preference for non-empty documents.
 */
export function resolvePaneVisibilityForDocument({
  content = '',
  currentEditorVisible = true,
  userPreviewPreference = true
} = {}) {
  if (isMarkdownContentEmpty(content)) {
    return {
      editorVisible: true,
      previewVisible: false,
      autoHiddenForEmpty: true,
      closeThemePanel: true
    };
  }
  const normalized = normalizePaneVisibility({
    editorVisible: currentEditorVisible,
    previewVisible: userPreviewPreference !== false
  });
  return {
    ...normalized,
    autoHiddenForEmpty: false,
    closeThemePanel: false
  };
}

/**
 * Reveal the preview pane automatically when an empty document whose preview
 * was auto-hidden receives non-empty content (respecting user preference),
 * and immediately close preview & theme customizer if content becomes empty.
 */
export function resolvePaneVisibilityOnContentChange({
  content = '',
  editorVisible = true,
  previewVisible = false,
  autoHiddenForEmpty = false,
  userPreviewPreference = true,
  themePanelVisible = false
} = {}) {
  if (isMarkdownContentEmpty(content)) {
    if (previewVisible || themePanelVisible || !editorVisible) {
      return {
        editorVisible: true,
        previewVisible: false,
        autoHiddenForEmpty: true,
        closeThemePanel: true,
        changed: true
      };
    }
    return {
      editorVisible: true,
      previewVisible: false,
      autoHiddenForEmpty: true,
      closeThemePanel: false,
      changed: false
    };
  }
  if (autoHiddenForEmpty && !previewVisible && userPreviewPreference !== false) {
    return {
      editorVisible,
      previewVisible: true,
      autoHiddenForEmpty: false,
      closeThemePanel: false,
      changed: true
    };
  }
  return {
    editorVisible,
    previewVisible,
    autoHiddenForEmpty,
    closeThemePanel: false,
    changed: false
  };
}

/**
 * Resolve editor/preview visibility when opening or closing the Theme Customizer.
 * - Opening on an empty document is blocked.
 * - Opening on a non-empty document snapshots current pane visibility and hides ONLY
 *   the editor pane while ensuring preview is visible.
 * - Closing restores the saved pane snapshot (or keeps current panes if cleared).
 */
export function resolvePaneVisibilityForThemePanel({
  opening = true,
  currentEditorVisible = true,
  currentPreviewVisible = true,
  savedPaneState = null,
  isEmpty = false
} = {}) {
  if (isEmpty) {
    return {
      allowOpen: false,
      editorVisible: true,
      previewVisible: false,
      savedPaneState: null
    };
  }

  if (opening) {
    const snapshot = savedPaneState
      ? normalizePaneVisibility(savedPaneState)
      : normalizePaneVisibility({
          editorVisible: currentEditorVisible,
          previewVisible: currentPreviewVisible
        });
    return {
      allowOpen: true,
      editorVisible: false,
      previewVisible: true,
      savedPaneState: snapshot
    };
  }

  const restored = savedPaneState
    ? normalizePaneVisibility(savedPaneState)
    : normalizePaneVisibility({
        editorVisible: currentEditorVisible,
        previewVisible: currentPreviewVisible
      });

  return {
    allowOpen: false,
    editorVisible: restored.editorVisible,
    previewVisible: restored.previewVisible,
    savedPaneState: null
  };
}
