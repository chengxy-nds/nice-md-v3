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
