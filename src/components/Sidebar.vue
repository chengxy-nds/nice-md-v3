<script setup>
import { ref, computed, nextTick, watch, onMounted, onUnmounted } from 'vue';
/* P1-2: 图标语义修正（均已核对 @lucide/vue 存在）。
   - 删 Cloud（同步按钮统一用 RefreshCw，状态靠颜色/转速/绿点区分）
     与 FolderUp/FolderDown（易误读为移动文件夹，改 Upload/Download）
     与 ChevronsUpDown/ChevronsDownUp（两个方向几乎一样，改
     FoldVertical/UnfoldVertical）。
   - Folder/FolderOpen 现在真的用上了（替代手绘 CSS 文件夹）；
     GripVertical 留着，手动排序模式时用它表示可拖拽顺序。 */
import {
  Plus,
  FolderPlus,
  Search,
  Folder,
  FolderOpen,
  ChevronRight,
  Pencil,
  Trash2,
  Trash,
  GripVertical,
  Check,
  X,
  RotateCcw,
  RefreshCw,
  ArrowDownWideNarrow,
  ChevronsUpDown,
  ChevronsDownUp,
  HardDrive
} from '@lucide/vue';
import { showConfirm, showConfirmActions } from '../utils/confirmDialog';
import { attachCompactDragGhost } from '../utils/dragGhost';
import {
  isGroupOrDescendant,
  resolveFolderDropPosition,
  computeGroupExpansionState,
  applyGroupExpansionAction,
  collapseGroupWithDescendants
} from '../utils/groupTreeOrder';
import {
  hasExternalFilesInDataTransfer,
  readDroppedMarkdownFiles
} from '../utils/sidebarFileDrop';
import SidebarDocItem from './SidebarDocItem.vue';

onMounted(() => {
  loadSavedSidebarWidth();
  window.addEventListener('dragend', resetDragState);
});

onUnmounted(() => {
  if (cleanupResizeListeners) {
    cleanupResizeListeners();
    cleanupResizeListeners = null;
  }
  if (saveExpandedTimer) {
    clearTimeout(saveExpandedTimer);
    saveExpandedTimer = null;
  }
  if (expandScrollRaf) {
    cancelAnimationFrame(expandScrollRaf);
    expandScrollRaf = 0;
  }
  for (const timer of closingGroupTimers.values()) {
    clearTimeout(timer);
  }
  closingGroupTimers.clear();
  window.removeEventListener('dragend', resetDragState);
});

const props = defineProps({
  documents: { type: Array, required: true },
  groups: { type: Array, required: true },
  activeDocId: { type: String, default: null },
  currentView: { type: String, default: 'editor' },
  isBootSyncing: { type: Boolean, default: false },
  localFolderActive: { type: Boolean, default: false },
  localFolderName: { type: String, default: '' }
});

const emit = defineEmits([
  'select-doc', 'create-doc', 'rename-doc', 'delete-doc',
  'restore-doc', 'permanent-delete-doc', 'empty-recycle-bin',
  'create-group', 'rename-group', 'delete-group',
  'move-doc', 'reorder-docs', 'reorder-groups', 'toggle-collapse',
  'open-templates', 'open-materials', 'open-doc-history', 'go-home',
  'duplicate-doc', 'toggle-pin', 'copy-doc-title',
  'cloud-sync-action', 'open-cloud-settings', 'swipe-close', 'close-drawer',
  'width-change', 'resize-state', 'import-dropped-files', 'open-local-folder'
]);

// ── Search, Filter & Sort State ──
const searchQuery = ref('');
const showSearchInput = ref(false);
// Opening a document must never change its position. Start with persisted order;
// explicit sort modes are only applied after the user chooses them.
const SORT_STORAGE_KEY = 'nicemd_doc_sort_v2';
const sortBy = ref(localStorage.getItem(SORT_STORAGE_KEY) || 'manual');
const lastSortMode = ref(sortBy.value === 'manual' ? 'updatedAt' : sortBy.value);

function toggleSorting() {
  if (sortBy.value === 'manual') {
    sortBy.value = lastSortMode.value;
    localStorage.setItem(SORT_STORAGE_KEY, lastSortMode.value);
    return;
  }
  lastSortMode.value = sortBy.value;
  sortBy.value = 'manual';
  localStorage.setItem(SORT_STORAGE_KEY, 'manual');
}

// 手机抽屉左滑关闭：只认“横向为主、左滑 >70px”的手势，竖向滚动不受影响；
// 不 preventDefault，所以抽屉里的竖滑、点按都照常。桌面端没有触摸，不触发。
// 父组件收到 swipe-close 后关抽屉（mobileSidebarOpen = false），桌面端它本来就是 false。
let drawerTouchStart = null;
function onDrawerTouchStart(e) {
  if (!e.touches || e.touches.length !== 1) return;
  drawerTouchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}
function onDrawerTouchEnd(e) {
  if (!drawerTouchStart || !e.changedTouches || e.changedTouches.length !== 1) {
    drawerTouchStart = null;
    return;
  }
  const dx = e.changedTouches[0].clientX - drawerTouchStart.x;
  const dy = e.changedTouches[0].clientY - drawerTouchStart.y;
  drawerTouchStart = null;
  if (dx < -70 && Math.abs(dx) > Math.abs(dy) * 1.5) emit('swipe-close');
}

const expandableGroupIds = computed(() => {
  if (props.groups.length === 0) return [];
  return props.groups.map(group => group.id);
});

const groupExpansionState = computed(() =>
  computeGroupExpansionState(expandableGroupIds.value, expandedGroups.value)
);

const areAllGroupsExpanded = computed(() => groupExpansionState.value.allExpanded);
const areAllGroupsCollapsed = computed(() => groupExpansionState.value.allCollapsed);

function expandAllGroups() {
  if (searchQuery.value.trim() || areAllGroupsExpanded.value) return;
  expandedGroups.value = applyGroupExpansionAction(
    expandedGroups.value,
    expandableGroupIds.value,
    'expandAll'
  );
  saveExpandedGroups();
}

function collapseAllGroups() {
  if (searchQuery.value.trim() || areAllGroupsCollapsed.value) return;
  expandedGroups.value = applyGroupExpansionAction(
    expandedGroups.value,
    expandableGroupIds.value,
    'collapseAll'
  );
  saveExpandedGroups();
}

function isDocPinned(doc) {
  return Boolean(doc && (doc.isPinned === true || doc.isPinned === 1 || doc.isPinned === 'true'));
}

function sortDocList(list) {
  const pinned = [];
  const unpinned = [];
  for (const doc of list) {
    if (isDocPinned(doc)) pinned.push(doc);
    else unpinned.push(doc);
  }
  if (sortBy.value === 'manual') {
    return [...pinned, ...unpinned];
  }
  const compareDocs = (a, b) => {
    if (sortBy.value === 'updatedAt') {
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    }
    if (sortBy.value === 'createdAt') {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }
    if (sortBy.value === 'title') {
      return (a.title || '').localeCompare(b.title || '', 'zh-CN');
    }
    return 0;
  };
  return [...pinned.sort(compareDocs), ...unpinned.sort(compareDocs)];
}

function toggleSearch() {
  showSearchInput.value = !showSearchInput.value;
  if (!showSearchInput.value) {
    searchQuery.value = '';
  }
}

// ── New Group / Subfolder Inline State ──
const isCreatingGroup = ref(false);
const creatingParentGroupId = ref(null);
const newGroupName = ref('');
const newGroupInputRef = ref(null);
const sidebarBodyRef = ref(null);

function focusNewGroupInput() {
  nextTick(() => {
    let el = newGroupInputRef.value;
    if (Array.isArray(el)) el = el[0];
    el?.focus();
  });
}

function handleCreateGroupClick() {
  creatingParentGroupId.value = null;
  isCreatingGroup.value = true;
  newGroupName.value = '';
  focusNewGroupInput();
}

function handleCreateSubGroupClick(parentGroupId) {
  if (!parentGroupId) return;
  expandGroupAndAncestors(parentGroupId);
  creatingParentGroupId.value = parentGroupId;
  isCreatingGroup.value = true;
  newGroupName.value = '';
  focusNewGroupInput();
}

function handleSaveNewGroup() {
  if (!isCreatingGroup.value) return;
  const name = newGroupName.value.trim();
  const parentId = creatingParentGroupId.value || null;
  if (name) {
    if (parentId) expandGroupAndAncestors(parentId);
    emit('create-group', { name, parentId });
  }
  isCreatingGroup.value = false;
  creatingParentGroupId.value = null;
  newGroupName.value = '';
}

function handleCancelNewGroup() {
  isCreatingGroup.value = false;
  creatingParentGroupId.value = null;
  newGroupName.value = '';
}

// ── Folder Hierarchy (Parent / Subfolder Tree) ──
const groupById = computed(() => {
  const map = new Map();
  for (const g of props.groups) {
    if (g && g.id) map.set(g.id, g);
  }
  return map;
});

function getValidParentId(group) {
  if (!group || !group.parentId) return null;
  const pid = group.parentId;
  if (pid === group.id || !groupById.value.has(pid)) return null;
  // Prevent cycles
  const visited = new Set([group.id]);
  let curr = groupById.value.get(pid);
  while (curr) {
    if (visited.has(curr.id)) return null;
    visited.add(curr.id);
    curr = curr.parentId ? groupById.value.get(curr.parentId) : null;
  }
  return pid;
}

const childrenByParentId = computed(() => {
  const map = new Map();
  for (const g of props.groups) {
    const pid = getValidParentId(g);
    if (!map.has(pid)) map.set(pid, []);
    map.get(pid).push(g);
  }
  return map;
});

const rootGroups = computed(() => childrenByParentId.value.get(null) || []);

function childGroupsOf(groupId) {
  return childrenByParentId.value.get(groupId) || [];
}

const visibleDescendantsByRoot = computed(() => {
  const map = new Map();
  for (const root of rootGroups.value) {
    const result = [];
    const walk = (parentId, depth) => {
      const children = childGroupsOf(parentId);
      for (const child of children) {
        result.push({ group: child, depth });
        if (isGroupExpanded(child.id)) {
          walk(child.id, depth + 1);
        }
      }
    };
    walk(root.id, 1);
    map.set(root.id, result);
  }
  return map;
});

function visibleDescendantsOfRoot(rootGroupId) {
  return visibleDescendantsByRoot.value.get(rootGroupId) || [];
}

// ── Group Expansion Persistence ──
const STORAGE_KEY_EXPANDED = 'nicemd_expanded_groups';
function loadExpandedGroups() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXPANDED);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter(id => id && id !== '__ungrouped__'));
      }
    }
  } catch (e) {}
  return new Set();
}

const expandedGroups = ref(loadExpandedGroups());
const closingGroups = ref(new Set());
const closingGroupTimers = new Map();
let saveExpandedTimer = null;
let expandScrollRaf = 0;

function saveExpandedGroups() {
  if (saveExpandedTimer) clearTimeout(saveExpandedTimer);
  saveExpandedTimer = setTimeout(() => {
    saveExpandedTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY_EXPANDED, JSON.stringify([...expandedGroups.value]));
    } catch (e) {}
  }, 120);
}

function clearGroupClosing(groupId) {
  const timer = closingGroupTimers.get(groupId);
  if (timer) {
    clearTimeout(timer);
    closingGroupTimers.delete(groupId);
  }
  if (closingGroups.value.has(groupId)) {
    const next = new Set(closingGroups.value);
    next.delete(groupId);
    closingGroups.value = next;
  }
}

function markGroupClosing(groupId) {
  const prevTimer = closingGroupTimers.get(groupId);
  if (prevTimer) clearTimeout(prevTimer);
  if (!closingGroups.value.has(groupId)) {
    const next = new Set(closingGroups.value);
    next.add(groupId);
    closingGroups.value = next;
  }
  const timer = setTimeout(() => {
    closingGroupTimers.delete(groupId);
    if (closingGroups.value.has(groupId)) {
      const next = new Set(closingGroups.value);
      next.delete(groupId);
      closingGroups.value = next;
    }
  }, 185);
  closingGroupTimers.set(groupId, timer);
}

function ensureGroupExpanded(groupKey) {
  if (!groupKey || groupKey === '__ungrouped__' || groupKey === '__root__') return;
  if (!expandedGroups.value.has(groupKey)) {
    clearGroupClosing(groupKey);
    const s = new Set(expandedGroups.value);
    s.add(groupKey);
    expandedGroups.value = s;
    saveExpandedGroups();
  }
}

function expandGroupAndAncestors(groupId) {
  if (!groupId || groupId === '__ungrouped__' || groupId === '__root__') {
    return;
  }
  const s = new Set(expandedGroups.value);
  let changed = false;
  let currId = groupId;
  const visited = new Set();
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    if (!s.has(currId)) {
      clearGroupClosing(currId);
      s.add(currId);
      changed = true;
    }
    const g = groupById.value.get(currId);
    currId = g ? getValidParentId(g) : null;
  }
  if (changed) {
    expandedGroups.value = s;
    saveExpandedGroups();
  }
}

watch(() => props.groups.length, (newLen, oldLen) => {
  if (newLen > (oldLen || 0)) {
    const newest = props.groups[props.groups.length - 1];
    if (newest?.id) {
      expandGroupAndAncestors(newest.id);
    }
  }
});

function handleCreateDoc(explicitGroupId = null) {
  const targetGroupId = explicitGroupId || null;
  if (targetGroupId) {
    expandGroupAndAncestors(targetGroupId);
  }
  emit('create-doc', targetGroupId);
}

function handleCreateRootDoc() {
  handleCreateDoc(null);
}

function expandActiveGroup() {
  if (!props.activeDocId) return;
  const doc = props.documents.find(d => d.id === props.activeDocId);
  if (doc?.groupId) {
    expandGroupAndAncestors(doc.groupId);
  }
  if (expandScrollRaf) {
    cancelAnimationFrame(expandScrollRaf);
    expandScrollRaf = 0;
  }
  nextTick(() => {
    expandScrollRaf = requestAnimationFrame(() => {
      expandScrollRaf = 0;
      const container = sidebarBodyRef.value;
      const activeEl = container?.querySelector('.file-row.selected');
      if (!container || !activeEl) return;
      const cRect = container.getBoundingClientRect();
      const eRect = activeEl.getBoundingClientRect();
      if (eRect.top < cRect.top || eRect.bottom > cRect.bottom) {
        activeEl.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      }
    });
  });
}

watch(() => props.activeDocId, (newId) => {
  if (newId) {
    expandActiveGroup();
  }
}, { immediate: true });

defineExpose({
  expandActiveGroup
});
const renamingGroupId = ref(null);
const renameGroupValue = ref('');
const renameGroupInputRef = ref(null);

function toggleGroup(groupId) {
  if (groupId === '__trash__' && deletedDocs.value.length === 0) return;
  if (expandedGroups.value.has(groupId)) {
    if (groupId === '__trash__') {
      const s = new Set(expandedGroups.value);
      s.delete(groupId);
      expandedGroups.value = s;
    } else {
      const { nextExpanded, collapsedIds } = collapseGroupWithDescendants(
        expandedGroups.value,
        props.groups,
        groupId
      );
      expandedGroups.value = nextExpanded;
      for (const id of collapsedIds) {
        if (id !== groupId) clearGroupClosing(id);
      }
      markGroupClosing(groupId);
    }
  } else {
    clearGroupClosing(groupId);
    const s = new Set(expandedGroups.value);
    s.add(groupId);
    expandedGroups.value = s;
  }
  saveExpandedGroups();
}

function isGroupExpanded(groupId) {
  if (groupId === '__trash__' && deletedDocs.value.length === 0) return false;
  const q = searchQuery.value.trim();
  if (q) {
    if (groupId === '__trash__') return filteredDeletedDocs.value.length > 0;
    return totalDocsInGroupTree(groupId) > 0;
  }
  return expandedGroups.value.has(groupId);
}

function isGroupContentMounted(groupId) {
  return (
    isGroupExpanded(groupId) ||
    closingGroups.value.has(groupId) ||
    (isCreatingGroup.value && creatingParentGroupId.value === groupId) ||
    dragOverGroupId.value === groupId
  );
}

function focusRenameInput() {
  nextTick(() => {
    let el = renameGroupInputRef.value;
    if (Array.isArray(el)) el = el[0];
    if (el) {
      el.focus();
      el.select();
    }
  });
}

function startRenameGroup(group) {
  renamingGroupId.value = group.id;
  renameGroupValue.value = group.name;
  focusRenameInput();
}

function confirmRenameGroup() {
  if (renamingGroupId.value) {
    const name = renameGroupValue.value.trim() || '未命名分组';
    emit('rename-group', { id: renamingGroupId.value, name });
  }
  renamingGroupId.value = null;
}

async function handleDeleteGroup(group) {
  const hasChildren = childGroupsOf(group.id).length > 0;
  const docCount = totalDocsInGroupTree(group.id);

  if (docCount === 0) {
    const ok = await showConfirm({
      title: '删除文件夹',
      message: hasChildren
        ? `确定要删除「${group.name}」及其子文件夹吗？`
        : `确定要删除「${group.name}」吗？`,
      confirmText: '删除',
      danger: true
    });
    if (ok) emit('delete-group', { id: group.id, deleteDocs: false });
    return;
  }

  const choice = await showConfirmActions({
    title: '删除文件夹',
    message: hasChildren
      ? `「${group.name}」及子文件夹内含 ${docCount} 篇文档。仅删文件夹会将文档移至根目录，连同删除会将文档移入回收站。`
      : `「${group.name}」内含 ${docCount} 篇文档。仅删文件夹会将文档移至根目录，连同删除会将文档移入回收站。`,
    cancelText: '取消',
    danger: true,
    actions: [
      { label: '仅删文件夹', value: 'folder-only', variant: 'secondary' },
      { label: '连同文档删除', value: 'with-docs', variant: 'danger' }
    ]
  });

  if (choice === 'folder-only') {
    emit('delete-group', { id: group.id, deleteDocs: false });
  } else if (choice === 'with-docs') {
    emit('delete-group', { id: group.id, deleteDocs: true });
  }
}

function isDocDeleted(d) {
  if (!d) return false;
  return Boolean(
    d.isDeleted === true ||
    d.isDeleted === 1 ||
    d.isDeleted === '1' ||
    d.isDeleted === 'true' ||
    d.is_deleted === 1 ||
    d.is_deleted === true ||
    d.is_deleted === '1' ||
    d.is_deleted === 'true'
  );
}

function matchesSearch(doc, q) {
  if (!q) return true;
  const titleMatch = (doc.title || '').toLowerCase().includes(q);
  const contentMatch = (doc.content || '').toLowerCase().includes(q);
  return titleMatch || contentMatch;
}

// ── Computed Filtered Lists ──
const validGroupIds = computed(() => new Set(props.groups.map(g => g.id)));

const filteredUngroupedDocs = computed(() => {
  const groupIds = validGroupIds.value;
  const all = props.documents.filter(d => !isDocDeleted(d) && (!d.groupId || !groupIds.has(d.groupId)));
  const q = searchQuery.value.trim().toLowerCase();
  const matched = q ? all.filter(d => matchesSearch(d, q)) : all;
  return sortDocList(matched);
});

// P0-4: 按 groupId 缓存的分组文档表。模板里每组原来调 3–4 次
// docsInGroup()，每次都全量 filter + 排序；现在一次 computed 建表，
// 模板只读缓存，documents / searchQuery / sortBy 变化时才重算。
const docsByGroup = computed(() => {
  const map = new Map();
  const q = searchQuery.value.trim().toLowerCase();
  for (const doc of props.documents) {
    if (isDocDeleted(doc)) continue;
    const gid = doc.groupId || null;
    if (!map.has(gid)) map.set(gid, []);
    map.get(gid).push(doc);
  }
  for (const [gid, list] of map) {
    const matched = q ? list.filter(d => matchesSearch(d, q)) : list;
    map.set(gid, sortDocList(matched));
  }
  return map;
});

function docsInGroup(groupId) {
  return docsByGroup.value.get(groupId) || [];
}

const totalDocsCountByGroupId = computed(() => {
  const cache = new Map();
  const calc = (groupId, visiting) => {
    if (!groupId) return 0;
    if (cache.has(groupId)) return cache.get(groupId);
    if (visiting.has(groupId)) return 0;
    visiting.add(groupId);
    let total = docsInGroup(groupId).length;
    for (const child of childGroupsOf(groupId)) {
      total += calc(child.id, visiting);
    }
    visiting.delete(groupId);
    cache.set(groupId, total);
    return total;
  };
  for (const group of props.groups) {
    if (group?.id) calc(group.id, new Set());
  }
  return cache;
});

function totalDocsInGroupTree(groupId) {
  return totalDocsCountByGroupId.value.get(groupId) || 0;
}

const deletedDocs = computed(() => props.documents.filter(d => isDocDeleted(d)));

watch(() => deletedDocs.value.length, (len) => {
  if (len === 0 && expandedGroups.value.has('__trash__')) {
    const s = new Set(expandedGroups.value);
    s.delete('__trash__');
    expandedGroups.value = s;
    saveExpandedGroups();
  }
}, { immediate: true });

function formatTrashDocTime(doc) {
  const timestamp = doc.updatedAt || doc.createdAt;
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.toDateString() === now.toDateString()) return `今天 ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `昨天 ${time}`;
  if (date.getFullYear() === now.getFullYear()) return `${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${time}`;
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
}

function trashDocCharCount(doc) {
  const raw = doc.content || '';
  if (!raw) return 0;
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/```[\s\S]*?```/g, match => match.replace(/```\w*\n?/g, ''))
    .replace(/[#*`~>\-[\]()!|]/g, '')
    .replace(/\s+/g, '').length;
}

const filteredDeletedDocs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const matched = q ? deletedDocs.value.filter(d => matchesSearch(d, q)) : deletedDocs.value;
  return sortDocList(matched);
});

async function handleSelectTrashDoc(doc) {
  const ok = await showConfirm({
    title: '恢复文档',
    message: `「${doc.title || '未命名文档'}」当前位于回收站中，是否立即恢复并打开编辑？`,
    confirmText: '恢复并打开',
    danger: false
  });
  if (ok) {
    emit('restore-doc', doc.id);
  }
}

function handleRestoreDoc(doc) {
  emit('restore-doc', doc.id);
}

async function handlePermanentDeleteDoc(doc) {
  const ok = await showConfirm({
    title: '彻底删除文档',
    message: `确定要彻底删除「${doc.title || '未命名文档'}」吗？此操作无法撤销！`,
    confirmText: '彻底删除',
    danger: true
  });
  if (ok) {
    emit('permanent-delete-doc', doc.id);
  }
}

async function handleEmptyTrashClick() {
  const ok = await showConfirm({
    title: '清空回收站',
    message: `确定要永久清空回收站中的 ${deletedDocs.value.length} 篇文档吗？此操作无法撤销！`,
    confirmText: '清空回收站',
    danger: true
  });
  if (ok) {
    emit('empty-recycle-bin');
  }
}

// ── Drag & Drop ──
const dragOverGroupId = ref(null);
const folderDropPosition = ref(null); // 'before' | 'inside' | 'after' | null
const dragOverTrash = ref(false);
const draggingDoc = ref(null);
const draggingGroupId = ref(null);
const isExternalFileDragging = ref(false);

const isDraggingGroupedDoc = computed(() => Boolean(draggingDoc.value?.groupId));

const externalDropTargetLabel = computed(() => {
  if (!isExternalFileDragging.value) return '';
  if (dragOverGroupId.value && dragOverGroupId.value !== '__root__') {
    const grp = groupById.value.get(dragOverGroupId.value);
    if (grp?.name) return `松开导入到「${grp.name}」`;
  }
  return '松开导入 Markdown 文档';
});

function resetDragState() {
  dragOverGroupId.value = null;
  folderDropPosition.value = null;
  dragOverTrash.value = false;
  draggingDoc.value = null;
  draggingGroupId.value = null;
  isExternalFileDragging.value = false;
}

function handleDocDragStart(doc) {
  draggingGroupId.value = null;
  draggingDoc.value = doc || null;
}

function handleDocDragEnd() {
  resetDragState();
}

function handleDocRowDragHover() {
  // Keep a single clean indicator: hide folder highlight while positioning between doc items
  dragOverGroupId.value = null;
  folderDropPosition.value = null;
}

function isDocDragEvent(e) {
  return Boolean(draggingDoc.value || e.dataTransfer?.types?.includes('application/nicemd-doc'));
}

function isGroupDragEvent(e) {
  return Boolean(draggingGroupId.value || e.dataTransfer?.types?.includes('application/nicemd-group'));
}

function isExternalFileDragEvent(e) {
  if (isDocDragEvent(e) || isGroupDragEvent(e)) return false;
  return hasExternalFilesInDataTransfer(e.dataTransfer);
}

async function handleExternalFileDrop(fileList, targetGroupId) {
  const result = await readDroppedMarkdownFiles(fileList);
  emit('import-dropped-files', {
    groupId: targetGroupId,
    ...result,
  });
}

function normalizeGroupId(groupId) {
  return (!groupId || groupId === '__root__' || groupId === '__ungrouped__' || groupId === '__default__') ? null : groupId;
}

function getActiveDocsInContainer(targetGroupId) {
  return props.documents.filter(d =>
    !isDocDeleted(d) && (targetGroupId === null ? !d.groupId : d.groupId === targetGroupId)
  );
}

function onListDragOver(e, groupId) {
  if (isExternalFileDragEvent(e)) {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    dragOverTrash.value = false;
    isExternalFileDragging.value = true;
    const targetNorm = normalizeGroupId(groupId);
    dragOverGroupId.value = targetNorm || '__root__';
    folderDropPosition.value = 'inside';
    return;
  }
  if (!isDocDragEvent(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  dragOverTrash.value = false;
  const targetNorm = normalizeGroupId(groupId);
  const currentNorm = normalizeGroupId(draggingDoc.value?.groupId);
  if (draggingDoc.value && targetNorm === currentNorm) {
    dragOverGroupId.value = null;
    folderDropPosition.value = null;
    return;
  }
  dragOverGroupId.value = targetNorm || '__root__';
  folderDropPosition.value = 'inside';
}

async function onListDrop(e, groupId) {
  if (isExternalFileDragEvent(e)) {
    e.preventDefault();
    e.stopPropagation();
    const targetGroupId = normalizeGroupId(groupId);
    const droppedFiles = Array.from(e.dataTransfer?.files || []);
    resetDragState();
    if (targetGroupId) ensureGroupExpanded(targetGroupId);
    if (droppedFiles.length > 0) {
      await handleExternalFileDrop(droppedFiles, targetGroupId);
    }
    return;
  }
  if (!isDocDragEvent(e)) {
    resetDragState();
    return;
  }
  const docId = e.dataTransfer.getData('application/nicemd-doc');
  if (!docId) {
    resetDragState();
    return;
  }
  e.preventDefault();
  e.stopPropagation();

  const targetGroupId = normalizeGroupId(groupId);
  if (targetGroupId) ensureGroupExpanded(targetGroupId);
  const listDocs = sortDocList(getActiveDocsInContainer(targetGroupId));
  const lastDoc = listDocs[listDocs.length - 1];
  if (lastDoc && lastDoc.id !== docId) {
    emit('reorder-docs', { docId, targetDocId: lastDoc.id, position: 'after' });
  } else {
    emit('move-doc', { docId, groupId: targetGroupId });
  }
  resetDragState();
}

function handleDocMove({ docId, targetDocId, position }) {
  emit('reorder-docs', { docId, targetDocId, position });
  resetDragState();
}

function onGroupHeaderDragOver(e, groupId) {
  if (isExternalFileDragEvent(e)) {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    dragOverTrash.value = false;
    isExternalFileDragging.value = true;
    dragOverGroupId.value = groupId;
    folderDropPosition.value = 'inside';
    return;
  }
  if (isDocDragEvent(e)) {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    dragOverTrash.value = false;
    const targetNorm = normalizeGroupId(groupId);
    const currentNorm = normalizeGroupId(draggingDoc.value?.groupId);
    if (draggingDoc.value && targetNorm === currentNorm) {
      dragOverGroupId.value = null;
      folderDropPosition.value = null;
      return;
    }
    dragOverGroupId.value = groupId;
    folderDropPosition.value = 'inside';
  } else if (isGroupDragEvent(e)) {
    if (draggingGroupId.value && isGroupOrDescendant(props.groups, draggingGroupId.value, groupId)) {
      dragOverGroupId.value = null;
      folderDropPosition.value = null;
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    dragOverTrash.value = false;
    const rect = e.currentTarget?.getBoundingClientRect();
    const pos = rect ? resolveFolderDropPosition(e.clientY - rect.top, rect.height) : 'inside';
    dragOverGroupId.value = groupId;
    folderDropPosition.value = pos;
  }
}

function onGroupDragLeave(e) {
  if (!e.relatedTarget || !e.currentTarget?.contains(e.relatedTarget)) {
    dragOverGroupId.value = null;
    folderDropPosition.value = null;
    if (e.currentTarget === sidebarBodyRef.value) {
      isExternalFileDragging.value = false;
    }
  }
}

async function onGroupHeaderDrop(e, groupId) {
  if (isExternalFileDragEvent(e)) {
    e.preventDefault();
    e.stopPropagation();
    const targetGroupId = normalizeGroupId(groupId);
    const droppedFiles = Array.from(e.dataTransfer?.files || []);
    resetDragState();
    if (targetGroupId) ensureGroupExpanded(targetGroupId);
    if (droppedFiles.length > 0) {
      await handleExternalFileDrop(droppedFiles, targetGroupId);
    }
    return;
  }
  const docId = e.dataTransfer?.getData('application/nicemd-doc');
  if (docId) {
    e.preventDefault();
    e.stopPropagation();
    const targetGroupId = normalizeGroupId(groupId);
    if (targetGroupId) ensureGroupExpanded(targetGroupId);
    emit('move-doc', { docId, groupId: targetGroupId });
    resetDragState();
    return;
  }
  const dropPos = folderDropPosition.value || 'before';
  const draggedGroupId = e.dataTransfer?.getData('application/nicemd-group') || draggingGroupId.value;
  resetDragState();
  if (draggedGroupId && draggedGroupId !== groupId && !isGroupOrDescendant(props.groups, draggedGroupId, groupId)) {
    e.preventDefault();
    e.stopPropagation();
    if (dropPos === 'inside') {
      ensureGroupExpanded(groupId);
    }
    emit('reorder-groups', { groupId: draggedGroupId, targetGroupId: groupId, position: dropPos });
  }
}

function onGroupDragStart(e, groupId) {
  draggingDoc.value = null;
  draggingGroupId.value = groupId;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('application/nicemd-group', groupId);
  const grp = groupById.value.get(groupId);
  attachCompactDragGhost(e, grp?.name || '新建分组', 'folder');
}

function onGroupDragEnd() {
  resetDragState();
}

function onTrashDragOver(e) {
  if (!isDocDragEvent(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  dragOverGroupId.value = null;
  dragOverTrash.value = true;
}

function onTrashDragLeave(e) {
  if (!e.relatedTarget || !e.currentTarget?.contains(e.relatedTarget)) {
    dragOverTrash.value = false;
  }
}

function onTrashDrop(e) {
  dragOverTrash.value = false;
  if (!isDocDragEvent(e)) {
    resetDragState();
    return;
  }
  const docId = e.dataTransfer.getData('application/nicemd-doc') || e.dataTransfer.getData('text/plain');
  resetDragState();
  if (!docId) return;
  const doc = props.documents.find(d => d.id === docId);
  if (!doc || isDocDeleted(doc)) return;
  e.preventDefault();
  e.stopPropagation();
  emit('delete-doc', docId);
}

// ── Sidebar Resizing & Responsive Width ──
const SIDEBAR_WIDTH_KEY = 'nicemd_sidebar_custom_width_v2';
const MIN_SIDEBAR_WIDTH = 165;
const MAX_SIDEBAR_WIDTH = 480;

const sidebarContainerRef = ref(null);
const customSidebarWidth = ref(null);
const isResizing = ref(false);
const resizeDragDir = ref(0); // -1 left, 0 idle, 1 right
const resizeHitBound = ref(null); // 'min' | 'max' | null
let resizeDirResetTimer = null;

function loadSavedSidebarWidth() {
  try {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (saved) {
      const val = parseInt(saved, 10);
      if (!isNaN(val) && val >= MIN_SIDEBAR_WIDTH && val <= MAX_SIDEBAR_WIDTH) {
        customSidebarWidth.value = val;
        emit('width-change', val);
      }
    }
  } catch (err) {
    // Ignore storage errors in restricted contexts
  }
}

let cleanupResizeListeners = null;

function startResizing(e) {
  if (window.innerWidth <= 960) return;
  isResizing.value = true;
  resizeDragDir.value = 0;
  resizeHitBound.value = null;
  emit('resize-state', true);
  const startX = e.clientX;
  let lastX = startX;
  const initialWidth = customSidebarWidth.value || sidebarContainerRef.value?.offsetWidth || 280;

  const onMouseMove = (moveEvent) => {
    if (!isResizing.value) return;
    const dx = moveEvent.clientX - lastX;
    if (Math.abs(dx) >= 1) {
      resizeDragDir.value = dx > 0 ? 1 : -1;
      lastX = moveEvent.clientX;
      if (resizeDirResetTimer) clearTimeout(resizeDirResetTimer);
      resizeDirResetTimer = setTimeout(() => {
        if (isResizing.value) resizeDragDir.value = 0;
      }, 140);
    }
    const delta = moveEvent.clientX - startX;
    const maxAllowed = Math.min(MAX_SIDEBAR_WIDTH, Math.round(window.innerWidth * 0.45));
    const rawNext = initialWidth + delta;
    const nextWidth = Math.round(Math.min(Math.max(rawNext, MIN_SIDEBAR_WIDTH), maxAllowed));
    resizeHitBound.value = rawNext <= MIN_SIDEBAR_WIDTH ? 'min' : rawNext >= maxAllowed ? 'max' : null;
    customSidebarWidth.value = nextWidth;
    emit('width-change', nextWidth);
  };

  const onMouseUp = () => {
    isResizing.value = false;
    resizeDragDir.value = 0;
    resizeHitBound.value = null;
    if (resizeDirResetTimer) {
      clearTimeout(resizeDirResetTimer);
      resizeDirResetTimer = null;
    }
    emit('resize-state', false);
    if (cleanupResizeListeners) {
      cleanupResizeListeners();
      cleanupResizeListeners = null;
    }
    if (customSidebarWidth.value) {
      try {
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(customSidebarWidth.value));
      } catch (err) {
        // Ignore storage errors
      }
    }
  };

  cleanupResizeListeners = () => {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    document.body.style.removeProperty('cursor');
    document.body.style.removeProperty('user-select');
  };

  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
}

function resetSidebarWidth() {
  customSidebarWidth.value = null;
  emit('width-change', null);
  try {
    localStorage.removeItem(SIDEBAR_WIDTH_KEY);
  } catch (err) {
    // Ignore storage errors
  }
}
</script>

<template>
  <aside
    ref="sidebarContainerRef"
    class="sidebar-container select-none"
    :class="{ 'is-resizing': isResizing }"
    :style="customSidebarWidth ? { width: `${customSidebarWidth}px`, flex: `0 0 ${customSidebarWidth}px` } : undefined"
    @touchstart.passive="onDrawerTouchStart"
    @touchend.passive="onDrawerTouchEnd"
  >
    <!-- Split Resizer Handle -->
    <div
      class="sidebar-resizer"
      :class="{
        'is-dragging-left': resizeDragDir === -1,
        'is-dragging-right': resizeDragDir === 1,
        'is-at-bound': Boolean(resizeHitBound)
      }"
      role="separator"
      aria-orientation="vertical"
      aria-label="调整文档列表宽度"
      data-no-tooltip
      @mousedown.prevent="startResizing"
      @dblclick="resetSidebarWidth"
    >
      <span class="sidebar-resizer-grip" aria-hidden="true">
        <svg class="sidebar-resizer-arrow is-left" width="6" height="8" viewBox="0 0 6 8" fill="none">
          <path d="M4.5 1.25L1.75 4L4.5 6.75" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="sidebar-resizer-pill">
          <span class="sidebar-resizer-bar"></span>
        </span>
        <svg class="sidebar-resizer-arrow is-right" width="6" height="8" viewBox="0 0 6 8" fill="none">
          <path d="M1.5 1.25L4.25 4L1.5 6.75" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
    </div>
    <!-- Header Band 1 (42px): aligns with Brand Logo & Tab Bar -->
    <div class="toolbar">
      <div class="toolbar-meta">
        <span class="sidebar-section-title">文档列表</span>
      </div>
      <div class="toolbar-actions">
        <button
          v-if="groups.length > 0"
          class="sidebar-toolbar-btn"
          @click="expandAllGroups"
          title="全部展开"
          aria-label="全部展开"
          :disabled="Boolean(searchQuery.trim()) || areAllGroupsExpanded"
        >
          <ChevronsUpDown size="14" stroke-width="1.95" />
        </button>
        <button
          v-if="groups.length > 0"
          class="sidebar-toolbar-btn"
          @click="collapseAllGroups"
          title="全部折叠"
          aria-label="全部折叠"
          :disabled="Boolean(searchQuery.trim()) || areAllGroupsCollapsed"
        >
          <ChevronsDownUp size="14" stroke-width="1.95" />
        </button>
        <button
          class="sidebar-toolbar-btn"
          :class="{ 'is-active': sortBy !== 'manual' }"
          @click="toggleSorting"
          :title="sortBy === 'manual' ? '按时间排序' : '手动排序'"
          :aria-label="sortBy === 'manual' ? '按时间排序' : '手动排序'"
          :aria-pressed="sortBy !== 'manual'"
        >
          <component :is="sortBy === 'manual' ? GripVertical : ArrowDownWideNarrow" size="14" stroke-width="1.85" />
        </button>
        <button class="sidebar-toolbar-btn" @click="handleCreateGroupClick" title="新建文件夹" aria-label="新建文件夹">
          <FolderPlus size="14" stroke-width="1.85" />
        </button>
        <button
          class="sidebar-toolbar-btn sidebar-local-folder-btn"
          :class="{ 'is-local-connected': localFolderActive }"
          @click="emit('open-local-folder')"
          :title="localFolderActive ? `本地文件夹：${localFolderName || '已连接'}（点击切换）` : '打开本地文件夹'"
          :aria-label="localFolderActive ? `切换本地文件夹（当前：${localFolderName || '已连接'}）` : '打开本地文件夹'"
        >
          <HardDrive size="13.5" stroke-width="1.85" />
          <span v-if="localFolderActive" class="local-folder-dot" aria-hidden="true"></span>
        </button>
        <span class="toolbar-actions-sep" aria-hidden="true"></span>
        <button
          class="sidebar-toolbar-btn drawer-close-btn is-close"
          @click="emit('close-drawer')"
          aria-label="关闭文档列表"
        >
          <X size="14" stroke-width="2" />
        </button>
      </div>
    </div>

    <!-- Header Band 2 (46px): aligns with Workspace Toolbar & continuous 88px hairline -->
    <div class="search-row">
      <label class="search">
        <Search size="13.5" stroke-width="2" class="search-icon-inside" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索文档..."
        />
        <Transition name="search-clear-pop">
          <button
            v-if="searchQuery"
            type="button"
            class="search-clear-btn"
            @click="searchQuery = ''"
            aria-label="清空搜索"
          >
            <X size="11.5" />
          </button>
        </Transition>
      </label>
      <button
        type="button"
        class="sidebar-search-create-btn"
        @click="handleCreateRootDoc"
        title="新建文档"
        aria-label="新建文档"
      >
        <Plus size="15" stroke-width="2.3" class="sidebar-search-create-icon" />
      </button>
    </div>

    <!-- Sidebar Body / Document Tree -->
    <div
      class="sidebar-body-wrap"
      :class="{ 'is-external-file-drop': isExternalFileDragging }"
    >
      <div
        class="sidebar-body"
        ref="sidebarBodyRef"
        @dragover="onListDragOver($event, null)"
        @dragleave="onGroupDragLeave"
        @drop="onListDrop($event, null)"
      >
      <!-- Group Creation Inline Row (at top of list when creating root folder) -->
      <div v-if="isCreatingGroup && !creatingParentGroupId" class="create-group-row">
        <Folder size="16" stroke-width="2" class="folder-lucide create-icon" />
        <input
          v-model="newGroupName"
          ref="newGroupInputRef"
          type="text"
          placeholder="输入文件夹名称回车新建..."
          class="create-group-input"
          @blur="handleSaveNewGroup"
          @keyup.enter="handleSaveNewGroup"
          @keyup.escape="handleCancelNewGroup"
        />
        <div class="create-group-actions">
          <button class="action-btn confirm-btn" @mousedown.prevent="handleSaveNewGroup" aria-label="确认">
            <Check size="13" stroke-width="2" />
          </button>
          <button class="action-btn cancel-btn" @mousedown.prevent="handleCancelNewGroup" aria-label="取消">
            <X size="13" stroke-width="2" />
          </button>
        </div>
      </div>

      <!-- Boot Cloud Hydration Skeleton (when local cache is empty and cloud sync is enabled) -->
      <div
        v-if="isBootSyncing && documents.length === 0"
        class="sidebar-boot-skeleton"
        role="status"
        aria-live="polite"
      >
        <div class="sidebar-boot-skeleton-head">
          <RefreshCw size="12" stroke-width="2" class="sidebar-sync-spin" />
          <span>正在从云端拉取文档…</span>
        </div>
        <div v-for="n in 4" :key="n" class="sidebar-skeleton-row">
          <span class="sidebar-skeleton-title" :style="{ width: `${68 + ((n * 11) % 24)}%` }"></span>
          <span class="sidebar-skeleton-meta"></span>
        </div>
      </div>

      <!-- Mode A: 无自定义分组时平铺展示文档 -->
      <div
        v-else-if="groups.length === 0"
        class="doc-list flat-doc-list"
        @dragover="onListDragOver($event, null)"
        @drop="onListDrop($event, null)"
      >
        <div>
          <SidebarDocItem
            v-for="doc in filteredUngroupedDocs"
            :key="doc.id"
            :doc="doc"
            :isActive="doc.id === activeDocId"
            :searchQuery="searchQuery"
            @select="id => $emit('select-doc', id)"
            @rename="payload => $emit('rename-doc', payload)"
            @delete="id => $emit('delete-doc', id)"
            @move-doc="handleDocMove"
            @history="doc => $emit('open-doc-history', doc)"
            @duplicate="doc => $emit('duplicate-doc', doc)"
            @toggle-pin="doc => $emit('toggle-pin', doc)"
            @copy-title="payload => $emit('copy-doc-title', payload)"
            @drag-start="handleDocDragStart"
            @drag-end="handleDocDragEnd"
          />
        </div>
        <div v-if="filteredUngroupedDocs.length === 0" class="empty-group-drop-hint">
          <span>{{ searchQuery ? '无匹配文档' : '暂无文档，点击「+」开始写作' }}</span>
        </div>
      </div>

      <!-- Mode B: 存在自定义分组时显示文件夹层级树与根目录文档 -->
      <template v-else>
        <!-- 顶层文件夹及子文件夹树 -->
        <section
          v-for="group in rootGroups"
          :key="group.id"
          class="folder"
        >
          <div
            class="folder-row"
            :class="{ 
              'is-drag-source': draggingGroupId === group.id,
              'is-drop-inside': dragOverGroupId === group.id && folderDropPosition === 'inside',
              'is-drop-before': dragOverGroupId === group.id && folderDropPosition === 'before',
              'is-drop-after': dragOverGroupId === group.id && folderDropPosition === 'after',
              'is-renaming': renamingGroupId === group.id
            }"
            :draggable="renamingGroupId !== group.id"
            @click="renamingGroupId === group.id ? null : toggleGroup(group.id)"
            @dragstart="onGroupDragStart($event, group.id)"
            @dragend="onGroupDragEnd"
            @dragover="onGroupHeaderDragOver($event, group.id)"
            @dragenter="onGroupHeaderDragOver($event, group.id)"
            @dragleave="onGroupDragLeave"
            @drop="onGroupHeaderDrop($event, group.id)"
          >
            <span class="chevron" :class="{ 'is-open': isGroupExpanded(group.id) }">
              <ChevronRight size="12.5" stroke-width="2.1" />
            </span>
            <FolderOpen v-if="isGroupExpanded(group.id)" size="14.5" stroke-width="1.95" class="folder-lucide" />
            <Folder v-else size="14.5" stroke-width="1.95" class="folder-lucide" />

            <!-- group name display -->
            <span
              v-if="renamingGroupId !== group.id"
              class="folder-name"
              @dblclick.stop="startRenameGroup(group)"
              :data-tooltip="group.name"
              data-tooltip-truncated="true"
              data-placement="top"
            >{{ group.name }}</span>

            <!-- group name edit -->
            <input
              v-else
              v-model="renameGroupValue"
              class="group-rename-input"
              ref="renameGroupInputRef"
              @blur="confirmRenameGroup"
              @keyup.enter="confirmRenameGroup"
              @keyup.escape="renamingGroupId = null"
              @click.stop
              @mousedown.stop
              @dblclick.stop
            />

            <div v-show="renamingGroupId !== group.id" class="folder-right">
              <span v-if="dragOverGroupId === group.id && folderDropPosition === 'inside'" class="folder-drop-hint">
                {{ isExternalFileDragging ? '导入至此' : (draggingGroupId ? '设为子目录' : '移入') }}
              </span>
              <span v-else class="count">{{ totalDocsInGroupTree(group.id) }}</span>
              <div class="folder-actions" @click.stop>
                <button class="mini-btn" @click="handleCreateDoc(group.id)" title="新建文档" aria-label="新建文档">
                  <Plus size="13.5" stroke-width="2" />
                </button>
                <button class="mini-btn" @click="handleCreateSubGroupClick(group.id)" title="新建子文件夹" aria-label="新建子文件夹">
                  <FolderPlus size="13.5" stroke-width="2" />
                </button>
                <button class="mini-btn" @click="startRenameGroup(group)" title="重命名" aria-label="重命名">
                  <Pencil size="13.5" stroke-width="2" />
                </button>
                <button class="mini-btn" @click="handleDeleteGroup(group)" title="删除" aria-label="删除">
                  <Trash2 size="13.5" stroke-width="2" />
                </button>
              </div>
            </div>
          </div>

          <div
            class="children"
            :class="{ 'is-expanded': isGroupExpanded(group.id) }"
            @dragover="onListDragOver($event, group.id)"
            @dragleave="onGroupDragLeave"
            @drop="onListDrop($event, group.id)"
          >
            <div v-if="isGroupContentMounted(group.id)" class="children-inner">
              <!-- 在当前顶层文件夹下内联新建子文件夹 -->
              <div v-if="isCreatingGroup && creatingParentGroupId === group.id" class="create-group-row is-subfolder-create">
                <Folder size="15" stroke-width="2" class="folder-lucide create-icon" />
                <input
                  v-model="newGroupName"
                  ref="newGroupInputRef"
                  type="text"
                  placeholder="输入子文件夹名称回车新建..."
                  class="create-group-input"
                  @blur="handleSaveNewGroup"
                  @keyup.enter="handleSaveNewGroup"
                  @keyup.escape="handleCancelNewGroup"
                />
                <div class="create-group-actions">
                  <button class="action-btn confirm-btn" @mousedown.prevent="handleSaveNewGroup" aria-label="确认">
                    <Check size="13" stroke-width="2" />
                  </button>
                  <button class="action-btn cancel-btn" @mousedown.prevent="handleCancelNewGroup" aria-label="取消">
                    <X size="13" stroke-width="2" />
                  </button>
                </div>
              </div>

              <!-- 子文件夹层级（支持任意级嵌套） -->
              <div
                v-for="subNode in visibleDescendantsOfRoot(group.id)"
                :key="subNode.group.id"
                class="subfolder-block"
                :style="subNode.depth > 1 ? { marginLeft: `${(subNode.depth - 1) * 14}px` } : undefined"
              >
                <div
                  class="folder-row is-subfolder-row"
                  :class="{
                    'is-drag-source': draggingGroupId === subNode.group.id,
                    'is-drop-inside': dragOverGroupId === subNode.group.id && folderDropPosition === 'inside',
                    'is-drop-before': dragOverGroupId === subNode.group.id && folderDropPosition === 'before',
                    'is-drop-after': dragOverGroupId === subNode.group.id && folderDropPosition === 'after',
                    'is-renaming': renamingGroupId === subNode.group.id
                  }"
                  :draggable="renamingGroupId !== subNode.group.id"
                  @click="renamingGroupId === subNode.group.id ? null : toggleGroup(subNode.group.id)"
                  @dragstart="onGroupDragStart($event, subNode.group.id)"
                  @dragend="onGroupDragEnd"
                  @dragover="onGroupHeaderDragOver($event, subNode.group.id)"
                  @dragenter="onGroupHeaderDragOver($event, subNode.group.id)"
                  @dragleave="onGroupDragLeave"
                  @drop="onGroupHeaderDrop($event, subNode.group.id)"
                >
                  <span class="chevron" :class="{ 'is-open': isGroupExpanded(subNode.group.id) }">
                    <ChevronRight size="12.5" stroke-width="2.2" />
                  </span>
                  <FolderOpen v-if="isGroupExpanded(subNode.group.id)" size="14.5" stroke-width="1.95" class="folder-lucide" />
                  <Folder v-else size="14.5" stroke-width="1.95" class="folder-lucide" />

                  <span
                    v-if="renamingGroupId !== subNode.group.id"
                    class="folder-name"
                    @dblclick.stop="startRenameGroup(subNode.group)"
                    :data-tooltip="subNode.group.name"
                    data-tooltip-truncated="true"
                    data-placement="top"
                  >{{ subNode.group.name }}</span>

                  <input
                    v-else
                    v-model="renameGroupValue"
                    class="group-rename-input"
                    ref="renameGroupInputRef"
                    @blur="confirmRenameGroup"
                    @keyup.enter="confirmRenameGroup"
                    @keyup.escape="renamingGroupId = null"
                    @click.stop
                    @mousedown.stop
                    @dblclick.stop
                  />

                  <div v-show="renamingGroupId !== subNode.group.id" class="folder-right">
                    <span v-if="dragOverGroupId === subNode.group.id && folderDropPosition === 'inside'" class="folder-drop-hint">
                      {{ isExternalFileDragging ? '导入至此' : (draggingGroupId ? '设为子目录' : '移入') }}
                    </span>
                    <span v-else class="count">{{ totalDocsInGroupTree(subNode.group.id) }}</span>
                    <div class="folder-actions" @click.stop>
                      <button class="mini-btn" @click="handleCreateDoc(subNode.group.id)" title="新建文档" aria-label="新建文档">
                        <Plus size="13.5" stroke-width="2" />
                      </button>
                      <button class="mini-btn" @click="handleCreateSubGroupClick(subNode.group.id)" title="新建子文件夹" aria-label="新建子文件夹">
                        <FolderPlus size="13.5" stroke-width="2" />
                      </button>
                      <button class="mini-btn" @click="startRenameGroup(subNode.group)" title="重命名" aria-label="重命名">
                        <Pencil size="13.5" stroke-width="2" />
                      </button>
                      <button class="mini-btn" @click="handleDeleteGroup(subNode.group)" title="删除" aria-label="删除">
                        <Trash2 size="13.5" stroke-width="2" />
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  class="children is-subfolder-children"
                  :class="{ 'is-expanded': isGroupExpanded(subNode.group.id) }"
                  @dragover="onListDragOver($event, subNode.group.id)"
                  @dragleave="onGroupDragLeave"
                  @drop="onListDrop($event, subNode.group.id)"
                >
                  <div v-if="isGroupContentMounted(subNode.group.id)" class="children-inner">
                    <div v-if="isCreatingGroup && creatingParentGroupId === subNode.group.id" class="create-group-row is-subfolder-create">
                      <Folder size="15" stroke-width="2" class="folder-lucide create-icon" />
                      <input
                        v-model="newGroupName"
                        ref="newGroupInputRef"
                        type="text"
                        placeholder="输入子文件夹名称回车新建..."
                        class="create-group-input"
                        @blur="handleSaveNewGroup"
                        @keyup.enter="handleSaveNewGroup"
                        @keyup.escape="handleCancelNewGroup"
                      />
                      <div class="create-group-actions">
                        <button class="action-btn confirm-btn" @mousedown.prevent="handleSaveNewGroup" aria-label="确认">
                          <Check size="13" stroke-width="2" />
                        </button>
                        <button class="action-btn cancel-btn" @mousedown.prevent="handleCancelNewGroup" aria-label="取消">
                          <X size="13" stroke-width="2" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <SidebarDocItem
                        v-for="doc in docsInGroup(subNode.group.id)"
                        :key="doc.id"
                        :doc="doc"
                        :isActive="doc.id === activeDocId"
                        :searchQuery="searchQuery"
                        @select="id => $emit('select-doc', id)"
                        @rename="payload => $emit('rename-doc', payload)"
                        @delete="id => $emit('delete-doc', id)"
                        @move-doc="handleDocMove"
                        @history="doc => $emit('open-doc-history', doc)"
                        @duplicate="doc => $emit('duplicate-doc', doc)"
                        @toggle-pin="doc => $emit('toggle-pin', doc)"
                        @copy-title="payload => $emit('copy-doc-title', payload)"
                        @drag-start="handleDocDragStart"
                        @drag-end="handleDocDragEnd"
                        @drag-hover="handleDocRowDragHover"
                      />
                    </div>
                    <div
                      v-if="docsInGroup(subNode.group.id).length === 0 && childGroupsOf(subNode.group.id).length === 0 && !(isCreatingGroup && creatingParentGroupId === subNode.group.id)"
                      class="empty-group-drop-hint"
                    >
                      <span>{{ searchQuery ? '无匹配文档' : '暂无文档，可拖拽至此' }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 当前顶层文件夹的直属文档 -->
              <div>
                <SidebarDocItem
                  v-for="doc in docsInGroup(group.id)"
                  :key="doc.id"
                  :doc="doc"
                  :isActive="doc.id === activeDocId"
                  :searchQuery="searchQuery"
                  @select="id => $emit('select-doc', id)"
                  @rename="payload => $emit('rename-doc', payload)"
                  @delete="id => $emit('delete-doc', id)"
                  @move-doc="handleDocMove"
                  @history="doc => $emit('open-doc-history', doc)"
                  @duplicate="doc => $emit('duplicate-doc', doc)"
                  @toggle-pin="doc => $emit('toggle-pin', doc)"
                  @copy-title="payload => $emit('copy-doc-title', payload)"
                  @drag-start="handleDocDragStart"
                  @drag-end="handleDocDragEnd"
                  @drag-hover="handleDocRowDragHover"
                />
              </div>
              <div
                v-if="docsInGroup(group.id).length === 0 && childGroupsOf(group.id).length === 0 && !(isCreatingGroup && creatingParentGroupId === group.id)"
                class="empty-group-drop-hint"
              >
                <span>{{ searchQuery ? '无匹配文档' : '暂无文档，可拖拽至此' }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 根目录文档（直接平铺在根下，无默认「未分组」容器） -->
        <div
          v-if="filteredUngroupedDocs.length > 0 || isDraggingGroupedDoc"
          class="doc-list root-doc-list"
          :class="{
            'has-root-folders': rootGroups.length > 0,
            'is-root-drop-target': dragOverGroupId === '__root__' && isDraggingGroupedDoc
          }"
          @dragover="onListDragOver($event, null)"
          @dragleave="onGroupDragLeave"
          @drop="onListDrop($event, null)"
        >
          <div>
            <SidebarDocItem
              v-for="doc in filteredUngroupedDocs"
              :key="doc.id"
              :doc="doc"
              :isActive="doc.id === activeDocId"
              :searchQuery="searchQuery"
              @select="id => $emit('select-doc', id)"
              @rename="payload => $emit('rename-doc', payload)"
              @delete="id => $emit('delete-doc', id)"
              @move-doc="handleDocMove"
              @history="doc => $emit('open-doc-history', doc)"
              @duplicate="doc => $emit('duplicate-doc', doc)"
              @toggle-pin="doc => $emit('toggle-pin', doc)"
              @copy-title="payload => $emit('copy-doc-title', payload)"
              @drag-start="handleDocDragStart"
              @drag-end="handleDocDragEnd"
              @drag-hover="handleDocRowDragHover"
            />
          </div>
          <div
            v-if="isDraggingGroupedDoc"
            class="root-drop-hint"
            :class="{ 'is-active': dragOverGroupId === '__root__' }"
          >
            <span>松开移至根目录</span>
          </div>
        </div>
      </template>
      </div>

      <Transition name="external-drop-fade">
        <div v-if="isExternalFileDragging" class="sidebar-external-drop-bar" aria-live="polite">
          <span>{{ externalDropTargetLabel }}</span>
        </div>
      </Transition>

      <!-- 手机端悬浮十字圆按钮（位于文档列表右下角，不遮挡底部回收站） -->
      <button
        type="button"
        class="sidebar-fab-create"
        @click="handleCreateRootDoc"
        aria-label="新建文档"
      >
        <Plus size="22" stroke-width="2.4" />
      </button>
    </div>

    <!-- ── 底部固定回收站 ── -->
    <div
      class="bottom"
      :class="{
        'is-doc-dragging': Boolean(draggingDoc),
        'is-trash-drop-target': dragOverTrash
      }"
      @dragover="onTrashDragOver"
      @dragenter="onTrashDragOver"
      @dragleave="onTrashDragLeave"
      @drop="onTrashDrop"
    >
      <div
        class="trash"
        :class="{ 'is-empty': deletedDocs.length === 0 }"
        @click="toggleGroup('__trash__')"
      >
        <span v-if="deletedDocs.length > 0" class="chevron" :class="{ 'is-open': isGroupExpanded('__trash__') }">
          <ChevronRight size="13" stroke-width="2.2" />
        </span>
        <Trash2 size="15" stroke-width="1.8" class="trash-icon" />
        <span class="trash-name">回收站</span>
        <span v-if="dragOverTrash" class="trash-drop-badge">松开移入</span>
        <span v-if="deletedDocs.length > 0" class="count">{{ deletedDocs.length }}</span>
        <button
          v-if="deletedDocs.length > 0"
          type="button"
          class="trash-clear-btn"
          @click.stop="handleEmptyTrashClick"
        >
          <!-- P1-2: 清空是永久删除，用 Trash（张开的垃圾桶）与
               “移至回收站”的 Trash2 区分开，且本身已是红色。 -->
          <Trash size="14" stroke-width="2" />
          <span>清空</span>
        </button>
      </div>

      <div
        v-if="deletedDocs.length > 0 && isGroupExpanded('__trash__')"
        class="trash-doc-list"
      >
        <div
          v-for="doc in filteredDeletedDocs"
          :key="doc.id"
          class="trash-doc-item"
          :class="{ 'selected': doc.id === activeDocId }"
          @click="handleSelectTrashDoc(doc)"
        >
          <div class="file-copy">
            <span class="file-name" :data-tooltip="doc.title || '未命名文档'" data-tooltip-truncated="true">{{ doc.title || '未命名文档' }}</span>
            <div class="meta">{{ formatTrashDocTime(doc) }} · {{ trashDocCharCount(doc) }}字</div>
          </div>
          <div class="trash-item-actions" @click.stop>
            <button class="trash-action-btn restore-btn" @click="handleRestoreDoc(doc)" aria-label="恢复文档">
              <RotateCcw size="14" stroke-width="2" />
              <span>恢复</span>
            </button>
            <button class="trash-action-btn delete-btn" @click="handlePermanentDeleteDoc(doc)" title="彻底删除">
              <Trash size="14" stroke-width="2" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.mobile-drawer-quick-nav {
  display: none;
}

.sidebar-container {
  position: relative;
  width: var(--sidebar-width, clamp(14.25rem, 16.5vw, 18.5rem));
  min-width: 10.3125rem;
  container: docs-sidebar / inline-size;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-sidebar, #F5F3EE);
  border-right: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.72);
  padding: 0;
  overflow: visible;
  z-index: 4;
  box-sizing: border-box;
  transition: background 0.16s ease-out, border-color 0.16s ease-out;
}

.sidebar-container.is-resizing {
  transition: none !important;
  user-select: none !important;
}

/* 骑在 border-right 1px 接缝正中央的拖拽热区 */
.sidebar-resizer {
  position: absolute;
  top: 0;
  right: -8px;
  width: 15px;
  height: 100%;
  cursor: col-resize;
  z-index: 50;
  background: transparent;
}

.sidebar-resizer::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1.5px;
  z-index: 0;
  transform: translateX(-50%) scaleX(0.66);
  background: rgba(24, 24, 27, 0.22);
  opacity: 0;
  transition:
    opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    background-color 0.18s ease;
}

.sidebar-resizer:hover::after {
  opacity: 1;
  transform: translateX(-50%) scaleX(1);
}

.sidebar-container.is-resizing .sidebar-resizer::after {
  opacity: 1;
  width: 2px;
  transform: translateX(-50%) scaleX(1);
  background: rgba(24, 24, 27, 0.42);
}

.sidebar-container.is-resizing .sidebar-resizer.is-at-bound::after {
  background: #d97706;
}

/* 骑在边框中线上的极简握把（双侧微箭头 + 居中细胶囊） */
.sidebar-resizer-grip {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: none;
  color: rgba(24, 24, 27, 0.56);
  transition:
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    color 0.16s ease;
}

.sidebar-resizer-pill {
  position: relative;
  width: 8px;
  height: 26px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-sidebar, #F5F3EE);
  border: 1px solid rgba(24, 24, 27, 0.16);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  transition:
    width 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    background-color 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.18s ease,
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.sidebar-resizer-bar {
  width: 2px;
  height: 10px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.34);
  transition:
    height 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    background-color 0.16s ease;
}

.sidebar-resizer-arrow {
  opacity: 0;
  color: rgba(24, 24, 27, 0.52);
  transition:
    opacity 0.18s ease,
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    color 0.16s ease;
}

.sidebar-resizer-arrow.is-left {
  transform: translateX(3px);
}

.sidebar-resizer-arrow.is-right {
  transform: translateX(-3px);
}

.sidebar-resizer:hover .sidebar-resizer-pill {
  width: 10px;
  height: 30px;
  background: #ffffff;
  border-color: rgba(24, 24, 27, 0.26);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.09);
}

.sidebar-resizer:hover .sidebar-resizer-bar {
  height: 13px;
  background: rgba(24, 24, 27, 0.62);
}

.sidebar-resizer:hover .sidebar-resizer-arrow {
  opacity: 0.72;
  transform: translateX(0);
}

.sidebar-container.is-resizing .sidebar-resizer-pill {
  width: 10px;
  height: 34px;
  background: #ffffff;
  border-color: rgba(24, 24, 27, 0.34);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.13);
}

.sidebar-container.is-resizing .sidebar-resizer-bar {
  height: 16px;
  background: rgba(24, 24, 27, 0.82);
}

.sidebar-container.is-resizing .sidebar-resizer-arrow {
  opacity: 0.86;
  transform: translateX(0);
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-left .sidebar-resizer-grip {
  transform: translate(calc(-50% - 1.5px), -50%);
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-left .sidebar-resizer-arrow.is-left {
  opacity: 1;
  transform: translateX(-1.5px);
  color: rgba(24, 24, 27, 0.92);
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-left .sidebar-resizer-arrow.is-right {
  opacity: 0.32;
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-right .sidebar-resizer-grip {
  transform: translate(calc(-50% + 1.5px), -50%);
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-right .sidebar-resizer-arrow.is-right {
  opacity: 1;
  transform: translateX(1.5px);
  color: rgba(24, 24, 27, 0.92);
}

.sidebar-container.is-resizing .sidebar-resizer.is-dragging-right .sidebar-resizer-arrow.is-left {
  opacity: 0.32;
}

.sidebar-container.is-resizing .sidebar-resizer.is-at-bound .sidebar-resizer-pill {
  border-color: rgba(217, 119, 6, 0.55);
}

.sidebar-container.is-resizing .sidebar-resizer.is-at-bound .sidebar-resizer-bar {
  background: #d97706;
}

html.dark .sidebar-resizer::after {
  background: rgba(255, 255, 255, 0.24);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer::after {
  background: rgba(255, 255, 255, 0.42);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer.is-at-bound::after {
  background: #f59e0b;
}

html.dark .sidebar-resizer-pill {
  background: var(--bg-sidebar, #1E1E1C);
  border-color: rgba(255, 255, 255, 0.18);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.36);
}

html.dark .sidebar-resizer-bar {
  background: rgba(244, 243, 239, 0.42);
}

html.dark .sidebar-resizer-arrow {
  color: rgba(244, 243, 239, 0.58);
}

html.dark .sidebar-resizer:hover .sidebar-resizer-pill {
  background: #2c2c29;
  border-color: rgba(255, 255, 255, 0.32);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.46);
}

html.dark .sidebar-resizer:hover .sidebar-resizer-bar {
  background: rgba(244, 243, 239, 0.78);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer-pill {
  background: #33332f;
  border-color: rgba(255, 255, 255, 0.42);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer-bar {
  background: rgba(244, 243, 239, 0.92);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer.is-dragging-left .sidebar-resizer-arrow.is-left,
html.dark .sidebar-container.is-resizing .sidebar-resizer.is-dragging-right .sidebar-resizer-arrow.is-right {
  color: #f4f3ef;
}

html.dark .sidebar-container.is-resizing .sidebar-resizer.is-at-bound .sidebar-resizer-pill {
  border-color: rgba(245, 158, 11, 0.65);
}

html.dark .sidebar-container.is-resizing .sidebar-resizer.is-at-bound .sidebar-resizer-bar {
  background: #f59e0b;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-resizer::after,
  .sidebar-resizer-grip,
  .sidebar-resizer-pill,
  .sidebar-resizer-bar,
  .sidebar-resizer-arrow {
    transition: none !important;
  }
}

@media (max-width: 960px) {
  .sidebar-container {
    overflow: hidden;
  }
  .sidebar-resizer {
    display: none !important;
  }
  .toolbar {
    height: 48px;
    padding: 0 10px 0 14px;
  }
  .drawer-close-btn {
    display: flex !important;
    width: 34px;
    height: 34px;
  }
}

html.dark .sidebar-container {
  background: var(--bg-sidebar, #1E1E1C);
  border-right-color: var(--border-color, rgba(255, 255, 255, 0.08));
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.04);
}

.sidebar-create-btn {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 15px;
  width: 100%;
  height: 40px;
  margin: 0 0 10px;
  padding: 0 16px 0 20px;
  border: none;
  border-radius: 6px;
  box-shadow: none;
  background: var(--btn-primary-bg, #18181B);
  color: var(--btn-primary-text, #FAFAF9);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.2s var(--ease-glide), transform 0.12s var(--ease-glide);
}

.sidebar-create-btn:hover {
  background: var(--btn-primary-hover-bg, #27272A);
}

.sidebar-create-btn:active {
  transform: scale(0.98);
}

.sidebar-body-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.sidebar-fab-create {
  display: none;
  position: absolute;
  right: 14px;
  bottom: 14px;
  z-index: 25;
  width: 48px;
  height: 48px;
  border-radius: 999px;
  border: none;
  padding: 0;
  align-items: center;
  justify-content: center;
  background: var(--btn-primary-bg, #18181B);
  color: var(--btn-primary-text, #FAFAF9);
  box-shadow: var(--btn-primary-shadow, 0 8px 20px -4px rgba(24, 24, 27, 0.24));
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease, background 0.18s ease;
}

.sidebar-fab-create:hover {
  background: var(--btn-primary-hover-bg, #27272A);
  box-shadow: var(--btn-primary-hover-shadow, 0 10px 24px -4px rgba(24, 24, 27, 0.3));
  transform: translateY(-1px);
}

.sidebar-fab-create:active {
  transform: scale(0.92);
}

html.dark .sidebar-fab-create {
  background: var(--btn-primary-bg, #F4F3EF);
  color: var(--btn-primary-text, #141413);
  box-shadow: var(--btn-primary-shadow, 0 10px 26px -6px rgba(0, 0, 0, 0.42));
}

/* ── 1.5 品牌 + 宽栏导航（CapCut 式）── */
.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 4px 0;
  flex-shrink: 0;
}
.sidebar-brand-name {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-main);
}
.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 4px 0 8px;
  flex-shrink: 0;
}
.sidebar-nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: none;
  border-radius: var(--btn-radius, 8px);
  background: transparent;
  color: var(--text-main);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s var(--ease-glide);
}
.sidebar-nav-item:hover {
  background: var(--sidebar-hover, #F2F4F7);
}
.sidebar-nav-item.is-active {
  background: var(--sidebar-selected, #F0F2F5);
  font-weight: 500;
}
.sidebar-nav-item svg {
  flex-shrink: 0;
  color: var(--text-secondary, #64748b);
}
.sidebar-nav-item.is-active svg {
  color: var(--text-main);
}

/* ── Boot Hydration Skeleton ── */
.sidebar-sync-spin {
  flex-shrink: 0;
  color: var(--brand-primary, #00B8C9);
  animation: sidebarSyncSpin 1s linear infinite;
}

@keyframes sidebarSyncSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.sidebar-boot-skeleton {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 2px 2px 8px;
}

.sidebar-boot-skeleton-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 6px;
  font-size: 12px;
  color: var(--text-muted, #64748B);
}

html.dark .sidebar-boot-skeleton-head {
  color: #94A3B8;
}

.sidebar-skeleton-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 10px;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.025);
}

html.dark .sidebar-skeleton-row {
  background: rgba(255, 255, 255, 0.035);
}

.sidebar-skeleton-title,
.sidebar-skeleton-meta {
  display: block;
  border-radius: 4px;
  background: linear-gradient(90deg, rgba(148, 163, 184, 0.14) 25%, rgba(148, 163, 184, 0.24) 50%, rgba(148, 163, 184, 0.14) 75%);
  background-size: 200% 100%;
  animation: sidebarSkeletonShimmer 1.4s ease-in-out infinite;
}

.sidebar-skeleton-title {
  height: 12px;
}

.sidebar-skeleton-meta {
  width: 34%;
  height: 9px;
  opacity: 0.72;
}

@keyframes sidebarSkeletonShimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-sync-spin,
  .sidebar-skeleton-title,
  .sidebar-skeleton-meta {
    animation: none;
  }
}

/* ── 1.6 宽栏底部：设置 / 发布 ── */
.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border-color, #E8EAED);
  flex-shrink: 0;
}

/* ── 2. Toolbar (.toolbar — 42px Band 1 aligned with Tab Bar) ── */
.toolbar {
  position: relative;
  z-index: 20;
  height: 42px;
  padding: 0 10px 0 14px;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-shrink: 0;
  box-sizing: border-box;
}

.toolbar-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sidebar-section-title {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1;
  color: var(--text-main, #0F172A);
  white-space: nowrap;
  user-select: none;
}

html.dark .sidebar-section-title {
  color: #DFDDD7;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
  flex: 0 0 auto;
}

.sidebar-local-folder-btn {
  position: relative;
}

.sidebar-local-folder-btn.is-local-connected {
  color: var(--accent-color, #2563eb);
}

.local-folder-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: #10b981;
  box-shadow: 0 0 0 1.5px var(--bg-sidebar, #F5F3EE);
}

html.dark .local-folder-dot {
  box-shadow: 0 0 0 1.5px var(--bg-sidebar, #1E1E1C);
}

.toolbar-actions-sep {
  width: 1px;
  height: 12px;
  margin: 0 3px;
  background: rgba(15, 23, 42, 0.1);
  flex-shrink: 0;
}

html.dark .toolbar-actions-sep {
  background: rgba(255, 255, 255, 0.12);
}

.sync-menu-container {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.sync-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 4.5px;
  height: 30px;
  padding: 0 7px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: #52647d;
  font-family: inherit;
  font-size: 0.78125rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide), color 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
}

.sync-trigger-btn:hover:not(:disabled),
.sync-trigger-btn.is-menu-open {
  background: #f0f5fb;
  color: #1e293b;
  /* 同步状态是信息区，滑过只轻微上浮，不变色、不放大。 */
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.sync-trigger-btn.is-configured {
  color: #475569;
}

.sync-trigger-btn.is-active {
  color: #334155;
}

.sync-trigger-btn.is-syncing {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
}

.sync-trigger-btn:disabled {
  opacity: 0.8;
  cursor: wait;
}

.sync-label {
  line-height: 1;
}

.sync-time-sub {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-muted, #64748B);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  margin-left: -1px;
}

.sync-trigger-btn:hover .sync-time-sub,
.sync-trigger-btn.is-menu-open .sync-time-sub {
  color: var(--text-secondary, #334155);
}

.sync-icon {
  flex-shrink: 0;
  color: var(--text-muted, #64748B);
  transition: transform var(--motion-base) var(--ease-out);
}

.sync-trigger-btn.is-syncing .sync-icon {
  color: var(--brand-primary);
}

.sync-icon.is-spinning {
  animation: sync-spin 0.9s linear infinite;
}

@keyframes sync-spin {
  to { transform: rotate(360deg); }
}

.sync-chevron {
  color: #94a3b8;
  margin-left: -1px;
  transition: transform 0.16s ease, color 0.12s var(--ease-glide);
}

.sync-trigger-btn:hover .sync-icon:not(.is-spinning) {
  transform: rotate(45deg);
}

.sync-trigger-btn:hover .sync-chevron,
.sync-trigger-btn.is-menu-open .sync-chevron {
  color: #64748b;
}

.sync-chevron.is-open {
  transform: rotate(180deg);
}

.dot {
  width: 7px;
  height: 7px;
  background: #10b981;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15);
  /* E. 同步完成轻反馈：绿点出现时脉冲一次，不弹 Toast */
  animation: nx-dot-pulse 900ms var(--ease-out) 1;
}

/* Sync Dropdown Menu */
.sync-dropdown-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  width: min(232px, calc(100cqw - 24px));
  min-width: 192px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 5px;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.05);
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sync-dropdown-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 6px;
  border-bottom: 1px solid #f1f5f9;
  margin-bottom: 2px;
}

.sync-channel-meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.sync-channel-name {
  font-size: 11px;
  font-weight: 500;
  color: #64748b;
}

.sync-channel-time {
  font-size: 10px;
  font-weight: 400;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}

.sync-settings-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 0;
  background: transparent;
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--brand-primary, #00B8C9);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide);
}

.sync-settings-link:hover {
  background: var(--brand-primary-subtle);
}

.sync-dropdown-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide);
}

.sync-dropdown-item:hover {
  background: #f8fafc;
}

.sync-item-icon {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sync-item-icon.icon-blue {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
}

.sync-item-icon.icon-green {
  background: rgba(16, 185, 129, 0.12);
  color: #059669;
}

.sync-item-icon.icon-purple {
  background: rgba(139, 92, 246, 0.12);
  color: #7c3aed;
}

.sync-item-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sync-item-copy strong {
  font-size: 12px;
  font-weight: 500;
  color: #1e293b;
  line-height: 1.25;
}

.sync-item-copy small {
  font-size: 10px;
  color: #64748b;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sync-dropdown-enter-active,
.sync-dropdown-leave-active {
  /* B. 同步下拉按触发角（左上）缩放长出，入场弹簧、出场 150ms 快收 */
  transition: opacity var(--motion-base) var(--ease-enter), transform var(--motion-base) var(--ease-enter);
  transform-origin: top left;
}

.sync-dropdown-leave-active {
  transition: opacity 150ms var(--ease-exit), transform 150ms var(--ease-exit);
}

.sync-dropdown-enter-from,
.sync-dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(.96);
}

html.dark .sync-trigger-btn {
  background: transparent;
  color: #94a3b8;
}

html.dark .sync-trigger-btn:hover:not(:disabled),
html.dark .sync-trigger-btn.is-menu-open {
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
}

html.dark .sync-trigger-btn.is-configured,
html.dark .sync-trigger-btn.is-active {
  color: #cbd5e1;
}

html.dark .sync-trigger-btn.is-syncing {
  background: var(--brand-primary-tint, rgba(0, 200, 215, 0.15));
  color: var(--brand-primary-light, #C9F2F6);
}

html.dark .sync-trigger-btn .sync-icon {
  color: #94a3b8;
}

html.dark .sync-trigger-btn.is-syncing .sync-icon {
  color: var(--brand-primary-light, #C9F2F6);
}

html.dark .sync-dropdown-menu {
  background: var(--surface-popover-solid, #262624);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
}

html.dark .sync-dropdown-header {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

html.dark .sync-dropdown-item:hover {
  background: rgba(255, 255, 255, 0.07);
}

html.dark .sync-item-copy strong {
  color: #f1f5f9;
}

html.dark .sync-item-copy small,
html.dark .sync-channel-name {
  color: #94a3b8;
}

.sidebar-toolbar-btn,
.icon-btn {
  width: 26px;
  height: 26px;
  border: 0;
  background: transparent;
  color: var(--text-muted, #64748B);
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.14s ease, color 0.14s ease;
}

.sidebar-toolbar-btn:hover,
.icon-btn:hover {
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-main, #0F172A);
}

.sidebar-toolbar-btn.is-close:hover {
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-main, #0F172A);
}

.sidebar-toolbar-btn:active,
.icon-btn:active {
  background: rgba(15, 23, 42, 0.1);
}

.sidebar-toolbar-btn.is-active,
.icon-btn.is-active {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
}

.sidebar-toolbar-btn:disabled,
.icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.sidebar-toolbar-btn:disabled:hover,
.icon-btn:disabled:hover {
  background: transparent;
  color: var(--text-muted, #64748B);
}

html.dark .sidebar-toolbar-btn,
html.dark .icon-btn {
  color: #B5B2AA;
}

html.dark .sidebar-toolbar-btn:hover,
html.dark .icon-btn:hover {
  background: rgba(255, 255, 255, 0.11);
  color: #ECEAE4;
}

html.dark .sidebar-toolbar-btn.is-active,
html.dark .icon-btn.is-active {
  background: rgba(235, 233, 227, 0.16);
  color: #ECEAE4;
}

/* ── 3. Search Bar Row (.search-row — 46px Band 2 aligned with Workspace Toolbar) ── */
.search-row {
  height: 46px;
  padding: 0 12px;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.065));
  box-sizing: border-box;
}

html.dark .search-row {
  border-bottom-color: rgba(255, 255, 255, 0.065);
}

.search {
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 11px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.03);
  margin-bottom: 0;
  box-sizing: border-box;
  transition:
    background 220ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 220ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.sidebar-search-create-btn {
  position: relative;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: 9px;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 160ms ease,
    box-shadow 160ms ease,
    color 160ms ease,
    transform 140ms ease;
}

.sidebar-search-create-icon {
  position: relative;
  z-index: 1;
  transition: transform 240ms cubic-bezier(0.22, 1.25, 0.36, 1);
}

.sidebar-search-create-btn:hover {
  background: var(--tile-hover-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-hover-shadow);
}

.sidebar-search-create-btn:hover .sidebar-search-create-icon {
  transform: rotate(90deg);
}

.sidebar-search-create-btn:active {
  transform: scale(0.95);
}

.sidebar-search-create-btn:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: 2px;
}

html.dark .sidebar-search-create-btn,
html[data-color-mode="dark"] .sidebar-search-create-btn {
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
}

html.dark .sidebar-search-create-btn:hover,
html[data-color-mode="dark"] .sidebar-search-create-btn:hover {
  background: var(--tile-hover-bg);
  color: #ffffff;
  box-shadow: var(--tile-hover-shadow);
}

@media (max-width: 960px) {
  .sidebar-search-create-btn {
    display: inline-flex;
  }
}

.search:hover {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, rgba(245, 243, 238, 0.92) 100%);
  border-color: rgba(24, 24, 27, 0.14);
}

.search:focus-within {
  background: #FFFFFF;
  border-color: var(--brand-primary, #18181B);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 0 0 3px var(--brand-primary-ring, rgba(24, 24, 27, 0.12)),
    0 4px 12px -4px rgba(24, 24, 27, 0.08);
}

.search:focus-within .search-icon-inside {
  color: var(--brand-primary, #18181B);
  transform: scale(1.1) rotate(-8deg);
}

html.dark .search {
  background: var(--surface-input, #181816);
  border-color: var(--border-color, rgba(255, 255, 255, 0.13));
  box-shadow:
    inset 0 1.5px 3px rgba(0, 0, 0, 0.30),
    inset 0 -1px 0 rgba(255, 255, 255, 0.05);
}

html.dark .search:hover {
  background: var(--surface-input-focus, #1D1D1B);
  border-color: rgba(255, 255, 255, 0.20);
}

html.dark .search:focus-within {
  background: var(--surface-input-focus, #1C1C1A);
  border-color: var(--brand-primary-border, rgba(235, 233, 227, 0.38));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 0 0 3px var(--brand-primary-subtle, rgba(235, 233, 227, 0.14)),
    0 4px 14px -4px rgba(0, 0, 0, 0.42);
}

.search-icon-inside {
  color: #94A3B8;
  flex: none;
  transition: color 200ms ease, transform 280ms cubic-bezier(0.22, 1.4, 0.36, 1);
}

html.dark .search-icon-inside {
  color: #9E9B93;
}

.search input {
  width: 0;
  min-width: 0;
  flex: 1 1 auto;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 12.5px;
  color: var(--text-main, #0F172A);
  font-family: inherit;
}

.search input::placeholder {
  color: #94A3B8;
  transition: color 180ms ease;
}

.search:focus-within input::placeholder {
  color: #B0BEC5;
}

html.dark .search input {
  color: #DCDAD4;
}

html.dark .search input::placeholder {
  color: #8A877F;
}

html.dark .search:focus-within input::placeholder {
  color: #A8A59D;
}

.search-clear-btn {
  background: rgba(15, 23, 42, 0.06);
  border: none;
  color: #64748B;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  flex-shrink: 0;
  transition: background 160ms ease, color 160ms ease, transform 200ms cubic-bezier(0.22, 1.35, 0.36, 1);
}

.search-clear-btn:hover {
  background: rgba(15, 23, 42, 0.12);
  color: #0F172A;
  transform: scale(1.08);
}

.search-clear-btn:active {
  transform: scale(0.9);
}

html.dark .search-clear-btn {
  background: rgba(255, 255, 255, 0.1);
  color: #94A3B8;
}

html.dark .search-clear-btn:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #F1F5F9;
}

.search-clear-pop-enter-active,
.search-clear-pop-leave-active {
  transition: opacity 160ms ease, transform 220ms cubic-bezier(0.22, 1.35, 0.36, 1);
}

.search-clear-pop-enter-from,
.search-clear-pop-leave-to {
  opacity: 0;
  transform: scale(0.65);
}

@media (prefers-reduced-motion: reduce) {
  .search,
  .search-icon-inside,
  .sidebar-search-create-btn,
  .sidebar-search-create-btn::after,
  .sidebar-search-create-icon,
  .search-clear-btn {
    transition: none !important;
  }
  .sidebar-search-create-btn:hover,
  .sidebar-search-create-btn:active,
  .search:focus-within .search-icon-inside {
    transform: none !important;
  }
}

/* ── 4. Inline Create Group Row ── */
.create-group-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 8px;
  margin: 4px 0 6px;
  border: 1px solid var(--brand-primary, #00C8D7);
  border-radius: 8px;
  background: #ffffff;
  box-sizing: border-box;
}

html.dark .create-group-row {
  background: var(--surface-input, #181816);
}

.create-icon {
  flex-shrink: 0;
}

.create-group-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  font-size: 0.8125rem;
  font-weight: 500;
  border: none;
  background: transparent;
  color: #1e293b;
  outline: none;
  font-family: inherit;
}

html.dark .create-group-input {
  color: #f1f5f9;
}

.create-group-input::placeholder {
  color: #94a3b8;
  font-size: 0.75rem;
}

.create-group-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.action-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: #71839d;
  border-radius: var(--sidebar-radius-sm, 8px);
  cursor: pointer;
  transition: background 0.12s var(--ease-glide), color 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
  flex-shrink: 0;
}

.action-btn:hover {
  background: #edf1f6;
  color: #1e293b;
}

.action-btn.confirm-btn:hover {
  background: var(--brand-primary-subtle, rgba(24, 24, 27, 0.07));
  color: var(--brand-primary, #18181B);
}

html.dark .action-btn {
  color: #B2AFA7;
}

html.dark .action-btn:hover {
  background: rgba(255, 255, 255, 0.11);
  color: #ECEAE4;
}

html.dark .action-btn.confirm-btn:hover {
  background: rgba(229, 227, 221, 0.15);
  color: #F0EEE8;
}

/* ── 5. Tree & Folders ── */
.sidebar-body-wrap.is-external-file-drop::after {
  content: '';
  position: absolute;
  inset: 4px 6px;
  border-radius: 10px;
  border: 1.5px dashed rgba(24, 24, 27, 0.34);
  background: rgba(24, 24, 27, 0.025);
  pointer-events: none;
  z-index: 8;
}

html.dark .sidebar-body-wrap.is-external-file-drop::after {
  border-color: rgba(244, 243, 239, 0.36);
  background: rgba(244, 243, 239, 0.04);
}

.sidebar-external-drop-bar {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #18181B;
  color: #FAFAF9;
  font-size: 12px;
  font-weight: 500;
  text-align: center;
  box-shadow: 0 6px 16px -4px rgba(15, 23, 42, 0.24);
  pointer-events: none;
  z-index: 12;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

html.dark .sidebar-external-drop-bar {
  background: #F4F3EF;
  color: #181817;
  box-shadow: 0 8px 20px -4px rgba(0, 0, 0, 0.5);
}

.external-drop-fade-enter-active,
.external-drop-fade-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.external-drop-fade-enter-from,
.external-drop-fade-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

.sidebar-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 5px 8px 6px 8px;
  display: flex;
  flex-direction: column;
}

@media (max-width: 960px) {
  .sidebar-fab-create {
    display: none !important;
  }
  .sidebar-body {
    padding-bottom: 10px;
    scrollbar-width: thin;
  }
  .sidebar-body::-webkit-scrollbar {
    width: 3px;
  }
}

.sidebar-body::-webkit-scrollbar {
  width: 5px;
}
.sidebar-body::-webkit-scrollbar-track {
  background: transparent;
}
.sidebar-body::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
  border-radius: 4px;
}
.sidebar-body::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

.folder {
  margin-top: 2px;
  border-radius: 8px;
}

.folder-row {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 0 7px;
  gap: 6px;
  font-size: 0.875rem;
  color: #1e293b;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.16s var(--ease-glide), box-shadow 0.16s var(--ease-glide), opacity 0.16s ease;
  background: transparent;
  user-select: none;
  box-sizing: border-box;
}

/* P0-2: hover 只改背景色。原来的 translateX(1.5px) 会让整行在鼠标
   滑过时横移，悬停边缘反复进出 hover；:active 的 scale 同理去掉。 */
.folder-row:hover {
  background: rgba(15, 23, 42, 0.045);
}

.folder-row:focus-visible,
.trash:focus-visible,
.sidebar-toolbar-btn:focus-visible,
.icon-btn:focus-visible {
  outline: 2px solid var(--brand-primary, #18181B);
  outline-offset: 1px;
}

.folder-row.is-drag-source {
  opacity: 0.36;
}

.folder-row.is-drag-source .folder-actions {
  opacity: 0 !important;
  pointer-events: none;
}

.folder-row.is-drop-inside {
  background: var(--brand-primary-subtle, rgba(24, 24, 27, 0.07));
  box-shadow: inset 0 0 0 1px var(--brand-primary-border, rgba(24, 24, 27, 0.28));
}

.folder-row.is-drop-inside .folder-lucide {
  color: var(--brand-primary, #18181B);
}

.folder-row.is-drop-inside .folder-actions {
  opacity: 0 !important;
  pointer-events: none;
}

.folder-drop-hint {
  font-size: 11px;
  font-weight: 500;
  color: var(--brand-primary, #18181B);
  letter-spacing: 0.01em;
  white-space: nowrap;
  flex-shrink: 0;
}

/* Crisp Linear/Notion-style insertion rail with left anchor ring dot (matches SidebarDocItem) */
.folder-row.is-drop-before::before,
.folder-row.is-drop-after::before {
  content: '';
  position: absolute;
  left: 14px;
  right: 8px;
  height: 2px;
  border-radius: 1px;
  background: var(--brand-primary, #18181B);
  pointer-events: none;
  z-index: 12;
}

.folder-row.is-drop-before::after,
.folder-row.is-drop-after::after {
  content: '';
  position: absolute;
  left: 7px;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #FFFFFF;
  border: 2px solid var(--brand-primary, #18181B);
  box-sizing: border-box;
  pointer-events: none;
  z-index: 13;
}

.folder-row.is-drop-before::before {
  top: -1px;
}

.folder-row.is-drop-before::after {
  top: -3.5px;
}

.folder-row.is-drop-after::before {
  bottom: -1px;
}

.folder-row.is-drop-after::after {
  bottom: -3.5px;
}

html.dark .folder-row {
  color: #f1f5f9;
}

html.dark .folder-row:hover {
  background: rgba(255, 255, 255, 0.05);
}

html.dark .folder-row.is-drop-inside {
  background: var(--brand-primary-subtle, rgba(244, 243, 239, 0.1));
  box-shadow: inset 0 0 0 1px var(--brand-primary-border, rgba(244, 243, 239, 0.3));
}

html.dark .folder-row.is-drop-inside .folder-lucide,
html.dark .folder-drop-hint {
  color: var(--brand-primary, #F4F3EF);
}

html.dark .folder-row.is-drop-before::before,
html.dark .folder-row.is-drop-after::before {
  background: var(--brand-primary, #F4F3EF);
}

html.dark .folder-row.is-drop-before::after,
html.dark .folder-row.is-drop-after::after {
  background: var(--surface-canvas, #181817);
  border-color: var(--brand-primary, #F4F3EF);
}

.chevron {
  width: 14px;
  color: #72849e;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: transform 0.16s cubic-bezier(0.2, 0, 0, 1);
}

/* P1-5: 单个 ChevronRight 旋转 90° 表示展开。 */
.chevron.is-open {
  transform: rotate(90deg);
}

.folder-lucide {
  color: #64748B;
  flex: none;
  display: flex;
  align-items: center;
}

html.dark .folder-lucide {
  color: #94A3B8;
}

.folder-lucide.gray {
  color: #94A3B8;
}

html.dark .folder-lucide.gray {
  color: #64748B;
}

.folder-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  color: var(--sidebar-text, #4B5563);
  transition: color 0.14s ease;
}

.folder-row:hover .folder-name {
  color: var(--text-main, #1E293B);
}

html.dark .folder-name {
  color: var(--sidebar-text, #CECCC4);
}

html.dark .folder-row:hover .folder-name {
  color: var(--text-main, #E8E6E0);
}

/* 仅在 hover / 按钮聚焦时为右侧 4 个操作按钮留出空间，常态下名字可直达数字角标旁，不再提前截断 */
.folder-row:hover:not(.is-renaming) .folder-name,
.folder-row:focus-within:not(.is-renaming) .folder-name {
  padding-right: 68px;
}

.group-rename-input {
  flex: 1;
  min-width: 0;
  height: 24px;
  font-size: 0.8125rem;
  font-weight: 500;
  padding: 0 5px;
  border: 1px solid var(--brand-primary, #18181B);
  border-radius: 4px;
  background: #ffffff;
  color: #18181B;
  outline: none;
  box-sizing: border-box;
}

html.dark .group-rename-input {
  background: var(--surface-input, #1C1C1B);
  color: var(--text-main, #F5F4F0);
}

/* 常态下按计数角标宽度自适应，hover 时操作按钮右对齐浮现并由 .folder-name padding-right 防碰撞 */
.folder-right {
  margin-left: auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 20px;
  height: 28px;
  flex-shrink: 0;
}

.folder-right .count {
  transition: opacity 0.12s var(--ease-glide), visibility 0.12s var(--ease-glide);
}

.folder-right .folder-actions {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  transition: opacity 0.12s var(--ease-glide), visibility 0.12s var(--ease-glide);
}

/* CapCut 风格轻量计数角标 (如 CapCut 的 Trending 5) */
.count {
  margin-left: auto;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.055);
  color: #64748B;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.folder-right .count,
.trash > .count {
  margin-left: 0;
}

html.dark .count {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.65);
}

.folder-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.folder-row:hover .count,
.folder-row:focus-within .count {
  opacity: 0;
  visibility: hidden;
}

.folder-row:hover .folder-actions,
.folder-row:focus-within .folder-actions {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

@media (hover: none) {
  /* 触屏没有 hover，操作按钮常显，并预留按钮宽度。 */
  .folder-right {
    min-width: 102px;
  }
  .folder-row:hover:not(.is-renaming) .folder-name,
  .folder-row:focus-within:not(.is-renaming) .folder-name {
    padding-right: 0;
  }
  .folder-right .folder-actions {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .folder-right .count {
    opacity: 0;
    visibility: hidden;
  }
}

.mini-btn {
  background: transparent;
  border: none;
  box-shadow: none;
  color: #78879b;
  width: 24px;
  height: 24px;
  border-radius: var(--sidebar-radius-sm, 7px);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide), color 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
  padding: 0;
}

/* E. 按钮按压 scale(.97)，只给工具栏/操作按钮，不给文字链接 */
.sidebar-toolbar-btn:active,
.icon-btn:active,
.mini-btn:active,
.action-btn:active {
  transform: scale(.97);
}

.mini-btn:hover {
  background: #edf1f6;
  color: #1e293b;
}

html.dark .mini-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

/* Children tree indentation line */
.folder {
  contain: layout style;
}

.children {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  visibility: hidden;
  margin-left: 14px;
  padding-left: 14px;
  border-left: 1px solid rgba(24, 24, 27, 0.08);
  min-height: 0;
  transition: grid-template-rows 0.16s cubic-bezier(0.2, 0, 0, 1), opacity 0.12s ease-out, visibility 0s linear 0.16s;
}

html.dark .children {
  border-left-color: rgba(255, 255, 255, 0.08);
}

.children.is-expanded {
  grid-template-rows: 1fr;
  opacity: 1;
  visibility: visible;
  padding-bottom: 1px;
  transition: grid-template-rows 0.16s cubic-bezier(0.2, 0, 0, 1), opacity 0.14s ease-out, visibility 0s;
}

.children-inner {
  overflow: hidden;
  min-height: 0;
  padding: 1px 0 2px;
  contain: layout style;
}

/* 子文件夹层级样式 */
.subfolder-block {
  margin-top: 1px;
}

.folder-row.is-subfolder-row {
  min-height: 32px;
  padding: 0 7px;
  gap: 6px;
}

.folder-row.is-subfolder-row .folder-name {
  font-size: 13px;
}

.children.is-subfolder-children {
  margin-left: 13px;
  padding-left: 12px;
}

.create-group-row.is-subfolder-create {
  height: 30px;
  margin: 2px 0 4px;
  padding: 0 7px;
}

.flat-doc-list {
  padding: 0;
  min-height: 14px;
}

.root-doc-list {
  padding: 0;
  margin-top: 3px;
  min-height: 14px;
  border-radius: 8px;
  transition: background-color 0.14s var(--ease-glide);
}

/* 当根目录下存在文件夹时，根目录文档左边缘与根文件夹展开箭头对齐（11px），卡片内部保持常规 10px 左内边距 */
.root-doc-list.has-root-folders {
  padding-left: 11px;
}

.root-doc-list.has-root-folders :deep(.file-row:not(.is-renaming)) {
  padding-left: 10px;
  border-radius: 8px;
}

.root-doc-list.is-root-drop-target {
  background: rgba(0, 169, 184, 0.05);
}

.root-drop-hint {
  margin-top: 6px;
  padding: 8px 10px;
  font-size: 12px;
  color: #64748b;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  text-align: center;
  user-select: none;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.root-drop-hint.is-active {
  border-color: var(--brand-primary, #18181B);
  background: var(--brand-primary-subtle, rgba(24, 24, 27, 0.06));
  color: var(--brand-primary, #18181B);
}

html.dark .root-doc-list.is-root-drop-target {
  background: rgba(244, 243, 239, 0.06);
}

html.dark .root-drop-hint {
  color: #9c9890;
  border-color: rgba(255, 255, 255, 0.14);
}

html.dark .root-drop-hint.is-active {
  border-color: var(--brand-primary, #F4F3EF);
  background: rgba(244, 243, 239, 0.10);
  color: #F5F4F0;
}

/* ── 5b. 搜索过滤原位过渡（nx-search-filter / TransitionGroup）──
   不重建 DOM：匹配行淡入+缩放进入，不匹配行淡出+缩放离开，剩余行
   FLIP 平移；只用 opacity / transform。搜索框本身已有 focus-within
   3px 光圈（.search:focus-within），保持不变。
   另：分组计数用的 docsInGroup().length 本来就是过滤后的长度（见
   docsByGroup），搜索时自动显示过滤后计数，无需再改。 */
.nx-search-filter-enter-active {
  transition: opacity .25s var(--ease-spring), transform .25s var(--ease-spring);
}
.nx-search-filter-leave-active {
  transition: opacity .2s var(--ease-exit), transform .2s var(--ease-exit);
}
.nx-search-filter-enter-from,
.nx-search-filter-leave-to {
  opacity: 0;
  transform: scale(.96) translateY(2px);
}
.nx-search-filter-move {
  transition: transform .25s var(--ease-spring);
}

.empty-group-drop-hint {
  padding: 7px 10px;
  margin: 3px 0 5px;
  font-size: 0.75rem;
  color: #94a3b8;
  border: 1px dashed #dce5f0;
  background: transparent;
  border-radius: 8px;
  text-align: center;
  user-select: none;
  transition: background 0.12s var(--ease-glide), color 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
  /* 无结果提示淡入（搜索切到“无匹配文档”时不再生硬出现） */
  animation: nx-empty-fade-in .25s var(--ease-out) both;
}
@keyframes nx-empty-fade-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

html.dark .empty-group-drop-hint {
  background: transparent;
  border-color: rgba(255, 255, 255, 0.1);
}

/* ── 6. Bottom / Recycle Bin (.bottom / .trash) ── */
.bottom {
  border-top: 1px solid var(--border-subtle, rgba(24, 24, 27, 0.08));
  padding: 8px 10px 10px 10px;
  margin-top: 0;
  flex-shrink: 0;
  transition: border-color 0.12s var(--ease-glide);
}

html.dark .bottom {
  border-top-color: rgba(255, 255, 255, 0.085);
}

.trash {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 9px;
  color: #52647d;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide), box-shadow 0.12s var(--ease-glide), color 0.12s var(--ease-glide);
  user-select: none;
}

.trash:hover {
  background: #f5f8fc;
}

.trash.is-empty {
  cursor: default;
}

.trash.is-empty:hover {
  background: transparent;
}

.bottom.is-doc-dragging .trash {
  border-style: dashed;
  border-color: #cbd5e1;
}

.bottom.is-trash-drop-target .trash {
  background: #fff1f2;
  border-style: solid;
  border-color: #ef4444;
  box-shadow: inset 0 0 0 1px rgba(239, 68, 68, 0.2);
  color: #dc2626;
}

.bottom.is-trash-drop-target .trash-icon {
  color: #ef4444;
}

html.dark .trash {
  color: #94a3b8;
}

html.dark .trash:hover {
  background: rgba(255, 255, 255, 0.05);
}

html.dark .trash.is-empty:hover {
  background: transparent;
}

html.dark .bottom.is-doc-dragging .trash {
  border-color: rgba(255, 255, 255, 0.14);
}

html.dark .bottom.is-trash-drop-target .trash {
  background: rgba(239, 68, 68, 0.14);
  border-color: rgba(248, 113, 113, 0.65);
  box-shadow: inset 0 0 0 1px rgba(248, 113, 113, 0.25);
  color: #fca5a5;
}

html.dark .bottom.is-trash-drop-target .trash-icon {
  color: #f87171;
}

.trash-drop-badge {
  font-size: 0.6875rem;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
  white-space: nowrap;
}

html.dark .trash-drop-badge {
  background: rgba(248, 113, 113, 0.2);
  color: #fca5a5;
}

.trash-icon {
  color: #94a3b8;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.trash-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trash .count {
  margin-left: auto;
  transition: opacity 0.12s var(--ease-glide), visibility 0.12s var(--ease-glide);
}

.trash-clear-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 24px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #ef4444;
  font: inherit;
  font-size: 0.6875rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.15s var(--ease-glide), visibility 0.15s var(--ease-glide), background 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
}

.trash:hover:not(.is-empty) .count,
.trash:focus-within:not(.is-empty) .count {
  opacity: 0;
  visibility: hidden;
}

.trash:hover .trash-clear-btn,
.trash:focus-within .trash-clear-btn {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

@media (hover: none) {
  .trash-clear-btn {
    position: static;
    transform: none;
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
}

.trash-clear-btn:hover {
  background: rgba(239, 68, 68, 0.08);
  border-color: transparent;
}

.trash-clear-btn:focus-visible {
  outline: 2px solid #dc6464;
  outline-offset: 1px;
}

html.dark .trash-clear-btn {
  color: #f28b8b;
}

html.dark .trash-clear-btn:hover {
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.2);
}

.trash-doc-list {
  margin-top: 3px;
  padding: 2px 0 2px 21px;
  max-height: 200px;
  overflow-y: auto;
}

html.dark .trash-doc-list {
  background: transparent;
}

.trash-doc-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 9px;
  min-height: 52px;
  border-radius: 10px;
  cursor: pointer;
  margin: 2px 0;
  transition: background 0.12s var(--ease-glide), box-shadow 0.12s var(--ease-glide);
  min-width: 0;
  box-sizing: border-box;
}

.trash-doc-item:hover {
  background: var(--sidebar-hover, #f5f8fc);
}

.trash-doc-item.selected {
  background: var(--sidebar-selected, #EBE8E0);
  box-shadow: inset 2px 0 0 var(--brand-primary, #18181B), inset 0 0 0 1px rgba(24, 24, 27, 0.10);
}

html.dark .trash-doc-item:hover {
  background: var(--sidebar-hover, rgba(255, 255, 255, 0.06));
}

html.dark .trash-doc-item.selected {
  background: var(--sidebar-selected, rgba(244, 243, 239, 0.11));
  box-shadow: inset 2px 0 0 var(--brand-primary, #F4F3EF), inset 0 0 0 1px rgba(244, 243, 239, 0.16);
}

.trash-doc-item .file-name {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.35;
  color: #1e293b;
}

html.dark .trash-doc-item .file-name {
  color: #f1f5f9;
}

.trash-doc-item .file-copy {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}

.trash-doc-item .file-name {
  display: block;
}

.trash-doc-item .meta {
  margin-top: 3px;
  color: #718198;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

html.dark .trash-doc-item .meta {
  color: #94a3b8;
}

/* P0-1 同理：回收站操作区常驻布局，只切换透明度。原来 hover 才
   display: flex，文件名会被突然出现的按钮挤压。 */
.trash-item-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex: 0 0 auto;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.12s var(--ease-glide), visibility 0.12s var(--ease-glide);
}

.trash-doc-item:hover .trash-item-actions,
.trash-doc-item:focus-within .trash-item-actions {
  opacity: 1;
  visibility: visible;
}

@media (hover: none) {
  .trash-item-actions {
    opacity: 1;
    visibility: visible;
  }
}

.trash-action-btn {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  font-size: 0.6875rem;
  border-radius: var(--sidebar-radius-sm, 8px);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: background 0.12s var(--ease-glide), color 0.12s var(--ease-glide), border-color 0.12s var(--ease-glide);
  flex: 0 0 auto;
  white-space: nowrap;
}

.trash-action-btn.restore-btn {
  color: #10b981;
  background: transparent;
  min-height: 28px;
}

.trash-action-btn.restore-btn:hover {
  background: rgba(16, 185, 129, 0.1);
}

.trash-action-btn.delete-btn {
  color: #ef4444;
  padding: 3px 5px;
}

.trash-action-btn.delete-btn:hover {
  background: rgba(239, 68, 68, 0.12);
}

.text-danger {
  color: #ef4444 !important;
}

.text-danger:hover {
  background: rgba(239, 68, 68, 0.1) !important;
}

@container docs-sidebar (max-width: 215px) {
  .toolbar {
    padding: 0 8px 0 10px;
    gap: 4px;
  }

  .toolbar-actions {
    gap: 1px;
  }

  .toolbar-actions-sep {
    margin: 0 2px;
  }

  .sidebar-toolbar-btn,
  .icon-btn {
    width: 24px;
    height: 24px;
  }

  .search-row {
    padding: 0 10px;
    gap: 6px;
  }
}

@container docs-sidebar (max-width: 280px) {
  .trash {
    gap: 6px;
    padding: 7px 6px;
  }

  .trash-clear-btn {
    min-height: 24px;
    padding-inline: 6px;
  }

  .trash-doc-list {
    max-height: 150px;
  }

  .trash-doc-item {
    gap: 6px;
    padding: 6px 4px;
  }

  .trash-item-actions {
    gap: 2px;
  }

  .trash-action-btn {
    padding-inline: 4px;
    font-size: 0.625rem;
  }

  .trash-action-btn.delete-btn {
    width: 22px;
    height: 24px;
    justify-content: center;
    padding: 3px 4px;
  }
}

/* ── iOS 26 Liquid Glass drawer interiors (mobile only, ≤960px) ──
   Tokens: src/style.css :root (--ios-*). Brand stays CapCut cyan #00C8D7.
   Drawer SHELL (.sidebar-container positioning/transform/backdrop) is owned
   by App.css — nothing here touches it. backdrop-filter is used statically
   on the close-button platter only, never animated. */
@media (max-width: 960px) {
  /* 1. Nav-bar row: 48px (this later rule also wins over the 42px base,
     which the earlier ≤960 block at ~1483 could not override), 17 semibold
     title, hairline separator, 16px leading inset aligned with the body. */
  .toolbar {
    height: 48px;
    padding: 0 8px 0 16px;
    border-bottom: 0.5px solid var(--ios-separator);
  }
  .sidebar-section-title {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: rgba(0, 0, 0, 0.88);
  }
  .toolbar-actions-sep {
    background: var(--ios-separator);
  }
  /* iOS bar-item glass platter: 34px circle. Visibility unchanged
     (display:flex here, as before — the × also closes the resident
     sidebar on desktop by design, see App.vue closeSidebarList). */
  .drawer-close-btn {
    display: flex !important;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: var(--ios-glass-bg);
    -webkit-backdrop-filter: var(--ios-glass-blur);
    backdrop-filter: var(--ios-glass-blur);
    box-shadow: inset 0 0 0 1px var(--ios-glass-stroke);
    color: rgba(0, 0, 0, 0.88);
    transition: background var(--ios-duration-press) var(--ios-ease-standard), transform var(--ios-duration-press) var(--ios-ease-standard);
  }
  .sidebar-toolbar-btn {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    color: #3f3f46;
    transition: background 180ms ease, color 180ms ease, transform 280ms var(--ios-ease-droplet);
  }
  .sidebar-toolbar-btn:active {
    transform: scale(0.88);
  }
  .sidebar-toolbar-btn.drawer-close-btn.is-close:hover {
    background: var(--ios-glass-bg);
    color: #18181b;
  }
  .sidebar-toolbar-btn.drawer-close-btn:active {
    transform: scale(0.88);
  }

  /* 2. Search: smoked stone frosted glass input + Dark Titanium + Orb */
  .search-row {
    height: auto;
    padding: 10px 14px 8px;
    border-bottom: none;
  }
  .search {
    height: 38px;
    border-radius: 15px;
    border: 1px solid rgba(24, 24, 27, 0.07);
    background: rgba(24, 24, 27, 0.045);
    box-shadow: inset 0 1.5px 3px rgba(24, 24, 27, 0.05);
    transition: background 200ms ease, border-color 200ms ease, box-shadow 220ms ease;
  }
  .search:focus-within {
    background: rgba(255, 255, 255, 0.92);
    border-color: var(--brand-primary-border);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.96),
      0 0 0 3px var(--brand-primary-subtle);
  }
  .sidebar-search-create-btn {
    width: 38px;
    height: 38px;
    flex-basis: 38px;
    border-radius: 999px;
    color: #ffffff;
    background: var(--btn-primary-bg);
    border: 1px solid var(--btn-primary-border);
    box-shadow: var(--btn-primary-shadow);
    transition: transform 320ms var(--ios-ease-droplet), box-shadow 200ms ease;
  }
  .sidebar-search-create-btn:active {
    transform: scale(0.88) rotate(90deg);
  }
  html.dark .sidebar-search-create-btn,
  html[data-color-mode="dark"] .sidebar-search-create-btn {
    background: var(--btn-primary-bg);
    color: #ffffff;
    border-color: var(--btn-primary-border);
    box-shadow: var(--btn-primary-shadow);
  }

  /* 抽屉展开时内部元素错峰液态滑入 */
  .sidebar-container.mobile-drawer-open .search-row {
    animation: sidebar-liquid-cascade 360ms var(--ios-ease-liquid-out) 40ms both;
  }
  .sidebar-container.mobile-drawer-open .sidebar-body {
    animation: sidebar-liquid-cascade 400ms var(--ios-ease-liquid-out) 80ms both;
  }
  .sidebar-container.mobile-drawer-open .bottom {
    animation: sidebar-liquid-cascade 420ms var(--ios-ease-liquid-out) 120ms both;
  }
  @keyframes sidebar-liquid-cascade {
    from {
      opacity: 0;
      transform: translateX(-10px) scale(0.985);
    }
    to {
      opacity: 1;
      transform: translateX(0) scale(1);
    }
  }

  /* 3. Inset grouped-list ground: 16px inset; doc-list sections become
     radius-24 cards. Rows themselves are styled in SidebarDocItem.vue
     (mobile .file-row) and below for trash. */
  .sidebar-body {
    padding: 8px 16px 10px;
  }
  .root-doc-list,
  .flat-doc-list,
  .trash-doc-list {
    border-radius: var(--ios-radius-4xl);
  }

  /* 4. Folder rows: smoked stone icon tile + quiet-luxury graphite ink. */
  .folder-row {
    min-height: 36px;
    border-radius: 12px;
    transition: background 180ms ease, transform 260ms var(--ios-ease-droplet);
  }
  .folder-row:active {
    transform: scale(0.975);
  }
  .folder-name {
    font-size: 14px;
    color: #18181b;
  }
  .folder-row .folder-lucide {
    width: 30px;
    height: 30px;
    padding: 7px;
    box-sizing: border-box;
    flex-shrink: 0;
    color: #52525b;
    background: rgba(24, 24, 27, 0.055);
    border-radius: 10px;
  }

  /* Trash row: sleek monochrome graphite tile matching folder-lucide */
  .trash {
    min-height: 38px;
    border-radius: 13px;
    font-size: 13.5px;
    font-weight: 500;
    color: #3f3f46;
    transition: background 180ms ease, color 180ms ease, transform 260ms var(--ios-ease-droplet);
  }
  .trash:active {
    transform: scale(0.975);
  }
  .trash-icon {
    width: 30px;
    height: 30px;
    padding: 7px;
    box-sizing: border-box;
    flex-shrink: 0;
    color: #52525b;
    background: rgba(24, 24, 27, 0.055);
    border-radius: 10px;
  }
  .trash-doc-item {
    min-height: 44px;
    padding: 11px 14px;
    margin: 2px 0;
    border-radius: 14px;
    border-bottom: none;
    transition: background 180ms ease, box-shadow 200ms ease, transform 260ms var(--ios-ease-droplet);
  }
  .trash-doc-item:active {
    transform: scale(0.975);
  }
  .trash-doc-item.selected {
    background: linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 247, 243, 0.88) 100%);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 1),
      inset 0 0 0 1px rgba(24, 24, 27, 0.065),
      0 6px 16px -6px rgba(24, 24, 27, 0.12);
  }

  /* Dark variants (html.dark & html[data-color-mode="dark"]). */
  html.dark .toolbar,
  html[data-color-mode="dark"] .toolbar {
    border-bottom-color: var(--ios-separator-dark);
  }
  html.dark .sidebar-section-title,
  html[data-color-mode="dark"] .sidebar-section-title {
    color: rgba(255, 255, 255, 0.92);
  }
  html.dark .sidebar-toolbar-btn,
  html[data-color-mode="dark"] .sidebar-toolbar-btn {
    color: #d4d4d8;
  }
  .toolbar-actions-sep,
  html.dark .toolbar-actions-sep,
  html[data-color-mode="dark"] .toolbar-actions-sep {
    display: none;
  }
  html.dark .drawer-close-btn,
  html[data-color-mode="dark"] .drawer-close-btn {
    background: var(--ios-glass-bg-dark);
    box-shadow: inset 0 0 0 1px var(--ios-glass-stroke-dark);
    color: rgba(255, 255, 255, 0.92);
  }
  html.dark .sidebar-toolbar-btn.drawer-close-btn.is-close:hover,
  html[data-color-mode="dark"] .sidebar-toolbar-btn.drawer-close-btn.is-close:hover {
    background: var(--ios-glass-bg-dark);
    color: rgba(255, 255, 255, 0.92);
  }
  html.dark .search,
  html[data-color-mode="dark"] .search {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.12);
  }
  html.dark .search input,
  html[data-color-mode="dark"] .search input {
    color: #f4f4f5;
  }
  html.dark .search input::placeholder,
  html[data-color-mode="dark"] .search input::placeholder {
    color: #71717a;
  }
  html.dark .folder-name,
  html[data-color-mode="dark"] .folder-name {
    color: var(--sidebar-text, #CECCC4);
  }
  html.dark .folder-row .folder-lucide,
  html[data-color-mode="dark"] .folder-row .folder-lucide {
    background: rgba(255, 255, 255, 0.09);
    color: #d4d4d8;
  }
  html.dark .trash,
  html[data-color-mode="dark"] .trash {
    color: #d4d4d8;
  }
  html.dark .trash-icon,
  html[data-color-mode="dark"] .trash-icon {
    background: rgba(255, 255, 255, 0.09);
    color: #d4d4d8;
  }
  html.dark .trash-doc-item .file-name,
  html[data-color-mode="dark"] .trash-doc-item .file-name {
    color: #f4f4f5;
  }
  html.dark .trash-doc-item .meta,
  html[data-color-mode="dark"] .trash-doc-item .meta {
    color: #a1a1aa;
  }
  html.dark .trash-doc-item.selected,
  html[data-color-mode="dark"] .trash-doc-item.selected {
    background: rgba(255, 255, 255, 0.11);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.2),
      inset 0 0 0 1px rgba(255, 255, 255, 0.12);
  }
}

/* Reduced motion (mobile): kill transitions on restyled elements.
   backdrop-filter is never in a transition list anywhere here. */
@media (max-width: 960px) and (prefers-reduced-motion: reduce) {
  .drawer-close-btn,
  .search,
  .sidebar-search-create-btn,
  .folder-row,
  .folder-row .folder-lucide,
  .chevron,
  .trash,
  .trash-doc-item {
    transition: none !important;
  }
  .sidebar-toolbar-btn.drawer-close-btn:active {
    transform: none;
  }
}

@media (max-width: 768px) {
  .folder-name,
  .folder-row.is-subfolder-row .folder-name {
    font-size: 13px;
  }

  .trash-doc-item .file-name {
    font-size: 12.5px;
  }

  .trash-doc-item .meta {
    font-size: 10.5px;
  }
}
</style>
