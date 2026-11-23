export interface ImportedArticlePayload {
  title?: string;
  markdown?: string;
  html?: string;
  sourceUrl?: string;
  timestamp?: number;
}

export interface RootDocRecord {
  id: string;
  title: string;
  content: string;
  groupId: null;
  themeId: string;
  codeThemeId: string;
  createdAt: number;
  updatedAt: number;
  customStyles: Record<string, unknown>;
}

/**
 * Derive a clean document title from an extension-imported article payload.
 */
export function resolveImportedDocTitle(article: ImportedArticlePayload | null | undefined): string {
  const explicitTitle = String(article?.title || '').trim();
  if (explicitTitle) return explicitTitle;

  const md = String(article?.markdown || '');
  const h1Match = md.match(/^\s*#\s+([^\r\n]+)/m);
  if (h1Match && h1Match[1].trim()) {
    return h1Match[1].trim();
  }
  return '网页导入文档';
}

/**
 * Create a new root-level document record for an imported article without
 * mutating any existing document in the workspace.
 */
export function buildImportedRootDocument(
  article: ImportedArticlePayload | null | undefined,
  options: { id: string; now?: number }
): RootDocRecord {
  const now = typeof options.now === 'number' ? options.now : Date.now();
  const title = resolveImportedDocTitle(article);
  const rawMarkdown = String(article?.markdown || '');
  const content = rawMarkdown.trim() ? rawMarkdown : `# ${title}\n\n`;

  return {
    id: options.id,
    title,
    content,
    groupId: null,
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    createdAt: now,
    updatedAt: now,
    customStyles: {}
  };
}

/**
 * Prepend a new root-level imported document onto a document list immutably,
 * preserving all existing documents and their contents.
 */
export function prependImportedRootDocument<T extends { id: string; title?: string; content?: string; groupId?: string | null }>(
  existingDocs: readonly T[],
  article: ImportedArticlePayload | null | undefined,
  options: { id: string; now?: number }
): { nextDocs: Array<T | RootDocRecord>; newDoc: RootDocRecord } {
  const newDoc = buildImportedRootDocument(article, options);
  const nextDocs: Array<T | RootDocRecord> = [newDoc, ...(Array.isArray(existingDocs) ? existingDocs : [])];
  return { nextDocs, newDoc };
}
