/**
 * Pure nested folder-hierarchy & GitHub repository path mapping utilities.
 * Keeps GitHub directory structure aligned with multi-level EasyMD group trees.
 */

export const GITHUB_META_DIR = '.nicemd';

export interface SyncGroupLike {
  id: string;
  name?: string;
  parentId?: string | null;
  collapsed?: boolean;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface SyncDocLike {
  id: string;
  title?: string;
  groupId?: string | null;
  isDeleted?: boolean;
  is_deleted?: boolean;
  createdAt?: number;
  updatedAt?: number;
  filePath?: string | null;
}

export function sanitizePathSegment(rawName: unknown, fallback: string): string {
  let cleaned = String(rawName || '')
    // Intentional: strip control characters (incl. NUL) from file/folder names.
    // eslint-disable-next-line no-control-regex
    .replace(/[/\\:*?"<>|\x00-\x1F]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .replace(/\.+$/, '')
    .trim();

  if (!cleaned || cleaned === GITHUB_META_DIR || cleaned === '_trash') {
    cleaned = fallback;
  }
  if (cleaned.length > 80) {
    cleaned = cleaned.slice(0, 80).trim();
  }
  return cleaned || fallback;
}

/**
 * Resolve a valid, cycle-free parentId for a group, or null if root/invalid/cyclic.
 */
export function resolveValidParentId(
  group: SyncGroupLike | null | undefined,
  groupById: Map<string, SyncGroupLike>
): string | null {
  if (!group || !group.parentId) return null;
  const pid = String(group.parentId);
  if (pid === String(group.id) || !groupById.has(pid)) return null;

  const visited = new Set<string>([String(group.id)]);
  let curr = groupById.get(pid);
  while (curr) {
    const currId = String(curr.id);
    if (visited.has(currId)) return null;
    visited.add(currId);
    curr = curr.parentId ? groupById.get(String(curr.parentId)) : undefined;
  }
  return pid;
}

/**
 * Compute deterministic nested relative folder paths for all groups.
 * Example: parent "辛如因-未发布" + child "已写好" -> "辛如因-未发布/已写好".
 * Siblings under different parents may share identical folder names without collision suffixes.
 */
export function buildGroupFolderMap(groups: SyncGroupLike[] = []): Map<string, string> {
  const validGroups = (groups || []).filter((g): g is SyncGroupLike => Boolean(g && g.id));
  const groupById = new Map<string, SyncGroupLike>(validGroups.map(g => [String(g.id), g]));

  // Group children by validated parentId
  const childrenByParent = new Map<string | null, SyncGroupLike[]>();
  for (const g of validGroups) {
    const pid = resolveValidParentId(g, groupById);
    const list = childrenByParent.get(pid) || [];
    list.push(g);
    childrenByParent.set(pid, list);
  }

  const sortDeterministic = (list: SyncGroupLike[]) =>
    [...list].sort(
      (a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0) || String(a.id).localeCompare(String(b.id))
    );

  const pathMap = new Map<string, string>();
  const usedFullPaths = new Set<string>();

  const walk = (parentId: string | null, parentPath: string) => {
    const siblings = sortDeterministic(childrenByParent.get(parentId) || []);
    const usedSegments = new Set<string>();

    for (const g of siblings) {
      const base = sanitizePathSegment(g.name, '新建分组');
      let segment = base;
      let fullPath = parentPath ? `${parentPath}/${segment}` : segment;

      if (usedSegments.has(segment.toLowerCase()) || usedFullPaths.has(fullPath.toLowerCase())) {
        segment = `${base}-${String(g.id).slice(-4)}`;
        fullPath = parentPath ? `${parentPath}/${segment}` : segment;
      }

      let disambig = 2;
      while (usedSegments.has(segment.toLowerCase()) || usedFullPaths.has(fullPath.toLowerCase())) {
        segment = `${base}-${String(g.id).slice(-4)}-${disambig++}`;
        fullPath = parentPath ? `${parentPath}/${segment}` : segment;
      }

      usedSegments.add(segment.toLowerCase());
      usedFullPaths.add(fullPath.toLowerCase());
      pathMap.set(g.id, fullPath);

      walk(String(g.id), fullPath);
    }
  };

  walk(null, '');
  return pathMap;
}

/**
 * Compute deterministic nested repository file paths for all active documents.
 * Strips redundant trailing ".md" from document titles to avoid ".md.md" filenames.
 */
export function buildDocFilePathMap(
  docs: SyncDocLike[] = [],
  groups: SyncGroupLike[] = [],
  basePath = ''
): Map<string, string> {
  const groupFolderMap = buildGroupFolderMap(groups);
  const pathMap = new Map<string, string>();
  const usedPaths = new Set<string>();

  const activeDocs = [...(docs || [])]
    .filter((d): d is SyncDocLike => Boolean(d && d.id && !d.isDeleted && !d.is_deleted))
    .sort(
      (a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0) || String(a.id).localeCompare(String(b.id))
    );

  for (const doc of activeDocs) {
    const folderPath = doc.groupId && groupFolderMap.has(doc.groupId) ? groupFolderMap.get(doc.groupId)! : '';
    const strippedTitle = String(doc.title || '').trim().replace(/\.md$/i, '').trim();
    const titlePart = sanitizePathSegment(strippedTitle, '无标题文档');
    const dirPrefix = [basePath, folderPath].filter(Boolean).join('/');

    let filename = `${titlePart}.md`;
    let fullPath = dirPrefix ? `${dirPrefix}/${filename}` : filename;
    if (usedPaths.has(fullPath.toLowerCase())) {
      filename = `${titlePart}-${String(doc.id).slice(-5)}.md`;
      fullPath = dirPrefix ? `${dirPrefix}/${filename}` : filename;
    }
    let counter = 2;
    while (usedPaths.has(fullPath.toLowerCase())) {
      filename = `${titlePart}-${String(doc.id).slice(-5)}-${counter++}.md`;
      fullPath = dirPrefix ? `${dirPrefix}/${filename}` : filename;
    }
    usedPaths.add(fullPath.toLowerCase());
    pathMap.set(doc.id, fullPath);
  }

  return pathMap;
}

/**
 * Resolve or lazily create a nested group chain matching a GitHub directory path
 * (e.g. ["辛如因-未发布", "已写好"]) when pulling externally added Markdown files.
 */
export function ensureNestedGroupsForPath(
  folderSegments: string[],
  groups: SyncGroupLike[],
  nowTs: number,
  deterministicIdFn: (pathKey: string) => string
): string | null {
  const segments = (folderSegments || []).map(s => String(s || '').trim()).filter(Boolean);
  if (segments.length === 0) return null;

  let currentParentId: string | null = null;
  let accumulatedPath = '';

  for (const seg of segments) {
    const normalizedSeg = sanitizePathSegment(seg, '新建分组').toLowerCase();
    accumulatedPath = accumulatedPath ? `${accumulatedPath}/${seg}` : seg;

    const existing = groups.find(g => {
      const gParent = g.parentId ? String(g.parentId) : null;
      return gParent === currentParentId && sanitizePathSegment(g.name, '新建分组').toLowerCase() === normalizedSeg;
    });

    if (existing) {
      currentParentId = existing.id;
    } else {
      const newGroupId = `gh-grp-${deterministicIdFn(accumulatedPath)}`;
      const newGroup: SyncGroupLike = {
        id: newGroupId,
        name: seg,
        parentId: currentParentId,
        collapsed: false,
        sortOrder: groups.length,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      groups.push(newGroup);
      currentParentId = newGroupId;
    }
  }

  return currentParentId;
}

/**
 * Determine whether the remote GitHub repo needs a migration commit even if entity
 * timestamps match (e.g. upgrading flat v1 manifest/folders to nested subfolder paths).
 */
export function needsHierarchyOrPathMigration(
  mergedGroups: SyncGroupLike[] = [],
  mergedDocs: SyncDocLike[] = [],
  remoteGroups: SyncGroupLike[] = [],
  remoteManifestDocs: SyncDocLike[] = [],
  basePath = ''
): boolean {
  const remoteGroupMap = new Map(remoteGroups.filter(Boolean).map(g => [g.id, g]));
  for (const g of mergedGroups) {
    if (!g || !g.id) continue;
    const remoteG = remoteGroupMap.get(g.id);
    if (!remoteG) continue;
    const desiredParent = g.parentId || null;
    const remoteParent = remoteG.parentId || null;
    if (desiredParent !== remoteParent) {
      return true;
    }
  }

  const desiredPaths = buildDocFilePathMap(mergedDocs, mergedGroups, basePath);
  const remoteDocPathMap = new Map(
    remoteManifestDocs.filter(Boolean).map(d => [d.id, d.filePath || null])
  );

  for (const [docId, desiredPath] of desiredPaths.entries()) {
    const remotePath = remoteDocPathMap.get(docId);
    if (remotePath && remotePath !== desiredPath) {
      return true;
    }
  }

  return false;
}
