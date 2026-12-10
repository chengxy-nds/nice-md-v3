/**
 * Pure folder-tree deletion helpers.
 * Supports deleting only the folder (moving contained docs to root)
 * or deleting the folder together with all contained docs (moving docs to trash).
 */

function isDocSoftDeleted(doc) {
  if (!doc) return false;
  return Boolean(
    doc.isDeleted === true ||
    doc.isDeleted === 1 ||
    doc.isDeleted === '1' ||
    doc.isDeleted === 'true' ||
    doc.is_deleted === 1 ||
    doc.is_deleted === true ||
    doc.is_deleted === '1' ||
    doc.is_deleted === 'true'
  );
}

/**
 * Collect the target group ID and all descendant subfolder IDs.
 * @param {Array<{ id: string, parentId?: string | null }>} groups
 * @param {string} rootGroupId
 * @returns {Set<string>}
 */
export function collectDescendantGroupIds(groups, rootGroupId) {
  const ids = new Set();
  if (!rootGroupId) return ids;
  ids.add(rootGroupId);

  const list = Array.isArray(groups) ? groups : [];
  let added = true;
  while (added) {
    added = false;
    for (const g of list) {
      if (g && g.parentId && ids.has(g.parentId) && !ids.has(g.id)) {
        ids.add(g.id);
        added = true;
      }
    }
  }
  return ids;
}

/**
 * Apply folder deletion in either mode:
 * - deleteDocs = false: remove folder(s), move contained docs to root (groupId = null).
 * - deleteDocs = true: remove folder(s), soft-delete contained active docs into recycle bin.
 *
 * Returns new arrays and affected doc lists so callers can persist & sync cleanly.
 */
export function applyGroupDeletion({
  groups = [],
  documents = [],
  groupId,
  deleteDocs = false,
  now = Date.now()
}) {
  const removedGroupIds = collectDescendantGroupIds(groups, groupId);
  const nextGroups = (Array.isArray(groups) ? groups : []).filter(
    g => g && !removedGroupIds.has(g.id)
  );

  const movedDocs = [];
  const deletedDocs = [];
  const nextDocuments = (Array.isArray(documents) ? documents : []).map(doc => {
    if (!doc || !doc.groupId || !removedGroupIds.has(doc.groupId)) {
      return doc;
    }

    const alreadyDeleted = isDocSoftDeleted(doc);
    if (deleteDocs && !alreadyDeleted) {
      const updated = {
        ...doc,
        groupId: null,
        isDeleted: true,
        updatedAt: now
      };
      deletedDocs.push(updated);
      return updated;
    }

    const updated = {
      ...doc,
      groupId: null,
      updatedAt: alreadyDeleted ? doc.updatedAt : now
    };
    if (!alreadyDeleted) {
      movedDocs.push(updated);
    }
    return updated;
  });

  return {
    nextGroups,
    nextDocuments,
    removedGroupIds: Array.from(removedGroupIds),
    movedDocs,
    deletedDocs,
    deletedDocIds: deletedDocs.map(d => d.id)
  };
}
