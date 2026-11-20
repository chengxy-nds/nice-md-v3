export interface ThemePresetLike {
  id?: string;
  customCss?: string;
  customStyles?: Record<string, any>;
}

/**
 * Merges a theme preset's base customStyles with a document's own style overrides.
 * Works identically for `raw-markdown` and styled themes: an untouched `raw-markdown`
 * document resolves to `{}` (pristine Markdown), while any user customizations
 * (clicked preview materials, ThemeCustomizer edits, or custom CSS) are preserved.
 */
export function resolveEffectivePreviewStyles(
  docStyles?: Record<string, any> | null,
  themeObj?: ThemePresetLike | null
): Record<string, any> {
  const baseStyles = themeObj?.customStyles || {};
  const userStyles = docStyles || {};
  const merged: Record<string, any> = { ...baseStyles };

  for (const key of Object.keys(userStyles)) {
    const userVal = userStyles[key];
    const baseVal = baseStyles[key];
    if (
      userVal &&
      typeof userVal === 'object' &&
      !Array.isArray(userVal) &&
      baseVal &&
      typeof baseVal === 'object' &&
      !Array.isArray(baseVal)
    ) {
      merged[key] = { ...baseVal, ...userVal };
    } else {
      merged[key] = userVal;
    }
  }

  if (!merged.customCss && (themeObj?.customCss || baseStyles?.customCss)) {
    merged.customCss = themeObj?.customCss || baseStyles?.customCss;
  }

  return merged;
}

export function resolveEffectiveCustomCss(
  effectiveStyles?: Record<string, any> | null,
  themeObj?: ThemePresetLike | null
): string {
  const css = effectiveStyles?.customCss || themeObj?.customCss || themeObj?.customStyles?.customCss || '';
  return typeof css === 'string' ? css : '';
}
