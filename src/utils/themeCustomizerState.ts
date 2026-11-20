export interface NormalizeStylesOptions {
  ignoreCodeThemeId?: boolean;
  autoInjectedCodeThemeId?: string;
}

export interface ThemeDirtyCheckInput {
  isCustomTheme: boolean;
  currentStyles?: Record<string, any> | null;
  savedStyles?: Record<string, any> | null;
  currentCss?: string | null;
  savedCss?: string | null;
  baselineCss?: string | null;
  ignoreCodeThemeId?: boolean;
  autoInjectedCodeThemeId?: string;
}

export function normalizeCssForCompare(css: string | null | undefined): string {
  if (!css || typeof css !== 'string') return '';
  return css
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .join('\n')
    .trim();
}

function normalizeMaterialRef(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'none' || trimmed === 'clean' || trimmed === 'bg-clean-none') {
    return undefined;
  }
  if (trimmed === 'bg-dot-matrix') return 'dots';
  if (trimmed === 'bg-grid-classic') return 'grid';
  if (trimmed.startsWith('bg-')) return trimmed.slice(3);
  return trimmed;
}

function sortAndPrune(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => sortAndPrune(item)).filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      const pruned = sortAndPrune(obj[key]);
      if (pruned !== undefined) {
        sorted[key] = pruned;
      }
    }
    if (Object.keys(sorted).length === 0) return undefined;
    return sorted;
  }
  return value;
}

export function normalizeStylesObject(
  styles: Record<string, any> | null | undefined,
  options: NormalizeStylesOptions = {}
): Record<string, any> {
  if (!styles || typeof styles !== 'object') return {};
  const clone: Record<string, any> = JSON.parse(JSON.stringify(styles));
  delete clone.customCss;

  if (clone.body && typeof clone.body === 'object') {
    const bgTex = normalizeMaterialRef(clone.body.backgroundTexture ?? clone.body.materialTemplateId);
    if (bgTex) {
      clone.body.backgroundTexture = bgTex;
      clone.body.materialTemplateId = bgTex;
    } else {
      delete clone.body.backgroundTexture;
      delete clone.body.materialTemplateId;
    }
  }

  if (clone.globalWidgets && typeof clone.globalWidgets === 'object') {
    if (!clone.globalWidgets.headerWidgetId || clone.globalWidgets.headerWidgetId === 'none') {
      delete clone.globalWidgets.headerWidgetId;
    }
    if (!clone.globalWidgets.footerWidgetId || clone.globalWidgets.footerWidgetId === 'none') {
      delete clone.globalWidgets.footerWidgetId;
    }
  }

  for (const key of Object.keys(clone)) {
    const section = clone[key];
    if (section && typeof section === 'object' && !Array.isArray(section)) {
      if (key !== 'body') {
        const mat = normalizeMaterialRef(section.materialTemplateId);
        if (mat) {
          section.materialTemplateId = mat;
        } else {
          delete section.materialTemplateId;
        }
      }
      if (section.materialPrefix === '') delete section.materialPrefix;
      if (section.materialTitle === '') delete section.materialTitle;
    }
  }

  if (clone.code && typeof clone.code === 'object') {
    if (options.ignoreCodeThemeId) {
      delete clone.code.codeThemeId;
    } else if (
      options.autoInjectedCodeThemeId &&
      clone.code.codeThemeId === options.autoInjectedCodeThemeId
    ) {
      delete clone.code.codeThemeId;
    }
  }

  return (sortAndPrune(clone) as Record<string, any>) || {};
}

export function hasThemeCustomizerUnsavedChanges(input: ThemeDirtyCheckInput): boolean {
  if (!input.isCustomTheme) return false;

  const savedHasCodeTheme = Boolean(input.savedStyles?.code?.codeThemeId);
  const normOpts: NormalizeStylesOptions = {
    ignoreCodeThemeId: Boolean(input.ignoreCodeThemeId),
    autoInjectedCodeThemeId: savedHasCodeTheme ? undefined : input.autoInjectedCodeThemeId
  };

  const currentNorm = normalizeStylesObject(input.currentStyles, normOpts);
  const savedNorm = normalizeStylesObject(input.savedStyles, normOpts);

  if (JSON.stringify(currentNorm) !== JSON.stringify(savedNorm)) {
    return true;
  }

  const targetCss = normalizeCssForCompare(
    input.savedCss || input.baselineCss || ''
  );
  const currentCss = normalizeCssForCompare(input.currentCss);

  return currentCss !== targetCss;
}
