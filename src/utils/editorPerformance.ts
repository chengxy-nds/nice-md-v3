/**
 * Adaptive scheduling thresholds that keep editor typing smooth on both
 * short notes and large multi-tens-of-thousands-character Markdown documents.
 */

export const LARGE_DOC_PREVIEW_CONTENT_VISIBILITY_THRESHOLD = 12000;
export const HEAVY_EDITOR_EXTENSIONS_THRESHOLD = 50000;

/**
 * Coalesces CodeMirror -> Vue v-model propagation on large documents so
 * every keystroke does not copy the full document string or fan out
 * reactive watchers across App / Sidebar / Preview.
 */
export function computeAdaptiveModelSyncMs(docLength: number): number {
  const len = Math.max(0, Number(docLength) || 0);
  if (len <= 6000) return 0;
  if (len <= 20000) return 60;
  if (len <= 60000) return 120;
  return 180;
}

/**
 * Scales preview re-compilation debounce by document size so normal typing
 * (100–250ms between keystrokes) is never interrupted mid-word by a heavy
 * Markdown + WeChat DOM inlining pass.
 */
export function computeAdaptivePreviewDebounceMs(docLength: number): number {
  const len = Math.max(0, Number(docLength) || 0);
  if (len <= 3000) return 90;
  if (len <= 10000) return 220;
  if (len <= 30000) return 380;
  if (len <= 80000) return 550;
  return 800;
}

/**
 * Scales status-bar word/char/image stats recalculation delay so typing stays
 * completely decoupled from regex / segmentation passes.
 */
export function computeAdaptiveStatsDelayMs(docLength: number): number {
  const len = Math.max(0, Number(docLength) || 0);
  if (len <= 3000) return 120;
  if (len <= 15000) return 280;
  if (len <= 60000) return 480;
  return 750;
}

/**
 * Scales local auto-save debounce delay slightly on large documents to avoid
 * synchronous JSON serialization right after brief typing pauses.
 */
export function computeAdaptiveAutoSaveMs(docLength: number): number {
  const len = Math.max(0, Number(docLength) || 0);
  if (len <= 25000) return 800;
  if (len <= 80000) return 1400;
  return 2000;
}

/**
 * Returns whether full-document selection match highlighting should stay active.
 * Very large docs skip it to keep cursor movement and edits instant.
 */
export function shouldEnableSelectionMatchHighlight(docLength: number): boolean {
  return (Math.max(0, Number(docLength) || 0)) <= HEAVY_EDITOR_EXTENSIONS_THRESHOLD;
}
