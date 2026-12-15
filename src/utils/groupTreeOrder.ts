/**
 * Pure folder tree drag-and-drop reorder & reparent helpers.
 * Supports moving a folder before, after, or inside another folder with cycle protection.
 */

export interface TreeGroup {
  id: string;
  name?: string;
  parentId?: string | null;
  updatedAt?: number;
  [key: string]: unknown;
}

export type FolderDropPosition = 'before' | 'inside' | 'after';

/**
 * Returns true if candidateDescendantId equals ancestorId or is nested inside ancestorId.
 */
export function isGroupOrDescendant(
  groups: TreeGroup[],
  ancestorId: string,
  candidateDescendantId: string | null | undefined
): boolean {
  if (!ancestorId || !candidateDescendantId) return false;
  if (ancestorId === candidateDescendantId) return true;

  const byId = new Map(groups.filter(Boolean).map(g => [g.id, g]));
  const visited = new Set<string>([candidateDescendantId]);
  let curr = byId.get(candidateDescendantId);

  while (curr && curr.parentId) {
    const pid = String(curr.parentId);
    if (pid === ancestorId) return true;
    if (visited.has(pid)) return false;
    visited.add(pid);
    curr = byId.get(pid);
  }
  return false;
}

/**
 * Compute drop zone ('before' | 'inside' | 'after') from vertical pointer offset inside a folder row.
 */
export function resolveFolderDropPosition(relY: number, rowHeight: number): FolderDropPosition {
  if (rowHeight <= 0) return 'inside';
  const ratio = relY / rowHeight;
  if (ratio < 0.28) return 'before';
  if (ratio > 0.72) return 'after';
  return 'inside';
}

/**
 * Reorder and/or reparent a folder relative to a target folder.
 * Returns a new groups array (or null if the move is invalid / no-op).
 */
export function applyFolderDrop(
  groups: TreeGroup[],
  draggedGroupId: string,
  targetGroupId: string,
  position: FolderDropPosition = 'before',
  nowTs = Date.now()
): { groups: TreeGroup[]; movedGroup: TreeGroup; newParentId: string | null } | null {
  if (!draggedGroupId || !targetGroupId || draggedGroupId === targetGroupId) return null;
  if (isGroupOrDescendant(groups, draggedGroupId, targetGroupId)) return null;

  const srcIdx = groups.findIndex(g => g.id === draggedGroupId);
  const tgtGroup = groups.find(g => g.id === targetGroupId);
  if (srcIdx === -1 || !tgtGroup) return null;

  const nextParentId = position === 'inside'
    ? targetGroupId
    : (tgtGroup.parentId || null);

  const nextGroups = groups.map(g => ({ ...g }));
  const [moved] = nextGroups.splice(srcIdx, 1);
  moved.parentId = nextParentId;
  moved.updatedAt = nowTs;

  const targetIdxAfterRemoval = nextGroups.findIndex(g => g.id === targetGroupId);
  if (targetIdxAfterRemoval === -1) return null;

  if (position === 'before') {
    nextGroups.splice(targetIdxAfterRemoval, 0, moved);
  } else if (position === 'after') {
    nextGroups.splice(targetIdxAfterRemoval + 1, 0, moved);
  } else {
    // 'inside': append at the end of target's direct children (or right after target if empty)
    let insertIdx = targetIdxAfterRemoval + 1;
    for (let i = nextGroups.length - 1; i >= 0; i--) {
      if ((nextGroups[i].parentId || null) === targetGroupId) {
        insertIdx = i + 1;
        break;
      }
    }
    nextGroups.splice(insertIdx, 0, moved);
  }

  return { groups: nextGroups, movedGroup: moved, newParentId: nextParentId };
}

export interface GroupExpansionState {
  allExpanded: boolean;
  allCollapsed: boolean;
}

/**
 * Compute whether all given group IDs are expanded or collapsed.
 */
export function computeGroupExpansionState(
  groupIds: string[],
  expandedIds: Set<string>
): GroupExpansionState {
  if (!Array.isArray(groupIds) || groupIds.length === 0) {
    return { allExpanded: false, allCollapsed: false };
  }
  let expandedCount = 0;
  for (const id of groupIds) {
    if (expandedIds.has(id)) expandedCount++;
  }
  return {
    allExpanded: expandedCount === groupIds.length,
    allCollapsed: expandedCount === 0
  };
}

/**
 * Return a new Set of expanded group IDs after applying 'expandAll' or 'collapseAll'.
 */
export function applyGroupExpansionAction(
  currentExpanded: Set<string>,
  groupIds: string[],
  action: 'expandAll' | 'collapseAll'
): Set<string> {
  const next = new Set(currentExpanded);
  if (action === 'expandAll') {
    for (const id of groupIds) next.add(id);
  } else {
    for (const id of groupIds) next.delete(id);
  }
  return next;
}

/**
 * Collapse a folder and all of its descendant subfolders.
 * Returns the updated expanded Set and the list of IDs that were removed.
 */
export function collapseGroupWithDescendants(
  currentExpanded: Set<string>,
  groups: TreeGroup[],
  groupId: string
): { nextExpanded: Set<string>; collapsedIds: string[] } {
  const nextExpanded = new Set(currentExpanded);
  const collapsedIds: string[] = [];
  if (!groupId) {
    return { nextExpanded, collapsedIds };
  }

  const list = Array.isArray(groups) ? groups : [];
  if (nextExpanded.delete(groupId)) {
    collapsedIds.push(groupId);
  }
  for (const g of list) {
    if (!g || !g.id || g.id === groupId) continue;
    if (isGroupOrDescendant(list, groupId, g.id) && nextExpanded.delete(g.id)) {
      collapsedIds.push(g.id);
    }
  }
  return { nextExpanded, collapsedIds };
}

/**
 * Resolve a clean document title string for copying to the clipboard.
 */
export function resolveDocCopyTitle(doc?: { title?: string | null } | null): string {
  const title = typeof doc?.title === 'string' ? doc.title.trim() : '';
  return title || '未命名文档';
}

export interface SidebarDocRecord {
  id: string;
  groupId?: string | null;
  isPinned?: boolean;
  updatedAt?: number;
  [key: string]: unknown;
}

/**
 * Move a document into a target folder (or root when targetGroupId is null).
 * Clears `isPinned` whenever the document crosses into a different folder.
 */
export function moveDocToGroup<T extends SidebarDocRecord>(
  docs: T[],
  docId: string,
  targetGroupId: string | null | undefined,
  nowTs = Date.now()
): { docs: T[]; movedDoc: T; groupChanged: boolean } | null {
  if (!Array.isArray(docs) || !docId) return null;
  const idx = docs.findIndex((d) => d && d.id === docId);
  if (idx === -1) return null;

  const nextDocs = docs.map((d) => ({ ...d }));
  const [movedDoc] = nextDocs.splice(idx, 1);
  const prevGroupId = movedDoc.groupId || null;
  const nextGroupId = targetGroupId || null;
  const groupChanged = prevGroupId !== nextGroupId;

  movedDoc.groupId = nextGroupId;
  movedDoc.updatedAt = nowTs;
  if (groupChanged && movedDoc.isPinned) {
    movedDoc.isPinned = false;
  }

  nextDocs.push(movedDoc);
  return { docs: nextDocs, movedDoc, groupChanged };
}

/**
 * Reorder a document before/after a target document (possibly in another folder).
 * Clears `isPinned` when the move transfers the document into a different folder.
 */
export function reorderDocRelativeToTarget<T extends SidebarDocRecord>(
  docs: T[],
  docId: string,
  targetDocId: string,
  position: 'before' | 'after' = 'before',
  nowTs = Date.now()
): { docs: T[]; movedDoc: T; groupChanged: boolean } | null {
  if (!Array.isArray(docs) || !docId || !targetDocId || docId === targetDocId) return null;
  const srcIdx = docs.findIndex((d) => d && d.id === docId);
  const targetExists = docs.some((d) => d && d.id === targetDocId);
  if (srcIdx === -1 || !targetExists) return null;

  const nextDocs = docs.map((d) => ({ ...d }));
  const [movedDoc] = nextDocs.splice(srcIdx, 1);
  const targetDoc = nextDocs.find((d) => d && d.id === targetDocId);
  if (!targetDoc) return null;

  const prevGroupId = movedDoc.groupId || null;
  const nextGroupId = targetDoc.groupId || null;
  const groupChanged = prevGroupId !== nextGroupId;

  movedDoc.groupId = nextGroupId;
  movedDoc.updatedAt = nowTs;
  if (groupChanged && movedDoc.isPinned) {
    movedDoc.isPinned = false;
  }

  const tgtIdx = nextDocs.findIndex((d) => d && d.id === targetDocId);
  const insertIdx = position === 'after' ? tgtIdx + 1 : tgtIdx;
  nextDocs.splice(insertIdx, 0, movedDoc);
  return { docs: nextDocs, movedDoc, groupChanged };
}

