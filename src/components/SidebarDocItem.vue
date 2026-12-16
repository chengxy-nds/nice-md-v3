<script>
let closeActiveDocMenu = null;
</script>

<script setup>
import { ref, computed, nextTick, onUnmounted } from 'vue';
import { Pencil, Trash2, History, Copy, ClipboardCopy, Pin, MoreHorizontal } from '@lucide/vue';
import { showConfirm } from '../utils/confirmDialog';
import { attachCompactDragGhost } from '../utils/dragGhost';
import { writeTextToClipboard } from '../utils/clipboard';
import { resolveDocCopyTitle } from '../utils/groupTreeOrder';

const props = defineProps({
  doc: { type: Object, required: true },
  isActive: { type: Boolean, default: false },
  searchQuery: { type: String, default: '' }
});

const emit = defineEmits(['select', 'rename', 'delete', 'move-doc', 'history', 'duplicate', 'toggle-pin', 'copy-title', 'drag-start', 'drag-end', 'drag-hover']);

const isRenaming = ref(false);
const renameValue = ref('');
const renameInputRef = ref(null);
const isDragOver = ref(false);
const isDraggingSelf = ref(false);
const dragPosition = ref('before'); // 'before' | 'after'
const elRef = ref(null);

const isMenuOpen = ref(false);
const menuRef = ref(null);
const moreBtnRef = ref(null);
const menuPlacement = ref('bottom');
const menuStyle = ref({
  top: '-9999px',
  left: '-9999px',
  visibility: 'hidden'
});

function formatDocTimeFull(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const pad = (n) => String(n).padStart(2, '0');
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());

  if (isToday) {
    return `今天 ${hours}:${minutes}`;
  } else if (isYesterday) {
    return `昨天 ${hours}:${minutes}`;
  } else if (date.getFullYear() === now.getFullYear()) {
    return `${month}/${day} ${hours}:${minutes}`;
  } else {
    return `${date.getFullYear()}/${month}/${day} ${hours}:${minutes}`;
  }
}

function formatDocTimeCompact(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const pad = (n) => String(n).padStart(2, '0');
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());

  if (isToday) {
    return `${hours}:${minutes}`;
  } else if (isYesterday) {
    return '昨天';
  } else if (date.getFullYear() === now.getFullYear()) {
    return `${month}/${day}`;
  } else {
    return `${String(date.getFullYear()).slice(-2)}/${month}/${day}`;
  }
}

const docTimestamp = computed(() => props.doc.updatedAt || props.doc.createdAt || Date.now());
const docTimeCompact = computed(() => formatDocTimeCompact(docTimestamp.value));
const docTimeFull = computed(() => formatDocTimeFull(docTimestamp.value));

const isPinned = computed(() =>
  props.doc.isPinned === true || props.doc.isPinned === 1 || props.doc.isPinned === 'true'
);

// 标题匹配高亮：把标题按搜索词切成片段渲染（纯文本插值，无 v-html，
// 避免标题里的 HTML 被执行）。无搜索词时只有一个片段，渲染与原来一致。
const titleParts = computed(() => {
  const title = props.doc.title || '';
  const q = (props.searchQuery || '').trim();
  if (!q) return [{ text: title, isMatch: false }];
  const lower = title.toLowerCase();
  const needle = q.toLowerCase();
  const parts = [];
  let idx = 0;
  for (;;) {
    const found = lower.indexOf(needle, idx);
    if (found === -1) {
      if (idx < title.length) parts.push({ text: title.slice(idx), isMatch: false });
      break;
    }
    if (found > idx) parts.push({ text: title.slice(idx, found), isMatch: false });
    parts.push({ text: title.slice(found, found + needle.length), isMatch: true });
    idx = found + needle.length;
  }
  return parts.length ? parts : [{ text: title, isMatch: false }];
});

const searchSnippet = computed(() => {
  const q = (props.searchQuery || '').trim().toLowerCase();
  if (!q) return '';
  const content = props.doc.content || '';
  const idx = content.toLowerCase().indexOf(q);
  if (idx === -1) return '';
  const start = Math.max(0, idx - 10);
  const end = Math.min(content.length, idx + q.length + 24);
  const slice = content.slice(start, end).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '…' : '') + slice + (end < content.length ? '…' : '');
});

function startRename() {
  renameValue.value = props.doc.title;
  isRenaming.value = true;
  nextTick(() => renameInputRef.value?.focus());
}

function confirmRename() {
  const trimmed = renameValue.value.trim();
  if (trimmed && trimmed !== props.doc.title) {
    emit('rename', { id: props.doc.id, title: trimmed });
  }
  isRenaming.value = false;
}

function cancelRename() {
  isRenaming.value = false;
}

const MENU_VIEWPORT_PADDING = 8;
const MENU_GAP = 4;

function handleOutsidePointerDown(e) {
  if (!isMenuOpen.value) return;
  if (menuRef.value?.contains(e.target) || moreBtnRef.value?.contains(e.target)) return;
  closeMenu();
}

function handleMenuKeyDown(e) {
  if (e.key === 'Escape' && isMenuOpen.value) {
    closeMenu();
  }
}

function handleViewportScroll(e) {
  if (!isMenuOpen.value) return;
  if (menuRef.value?.contains(e.target)) return;
  closeMenu();
}

function attachMenuGlobalListeners() {
  window.addEventListener('mousedown', handleOutsidePointerDown, true);
  window.addEventListener('keydown', handleMenuKeyDown);
  window.addEventListener('scroll', handleViewportScroll, true);
  window.addEventListener('resize', closeMenu);
}

function detachMenuGlobalListeners() {
  window.removeEventListener('mousedown', handleOutsidePointerDown, true);
  window.removeEventListener('keydown', handleMenuKeyDown);
  window.removeEventListener('scroll', handleViewportScroll, true);
  window.removeEventListener('resize', closeMenu);
}

async function openMenuAt({ source = 'button', clientX = 0, clientY = 0 } = {}) {
  if (closeActiveDocMenu && closeActiveDocMenu !== closeMenu) {
    closeActiveDocMenu();
  }
  closeActiveDocMenu = closeMenu;
  menuStyle.value = { top: '-9999px', left: '-9999px', visibility: 'hidden' };
  isMenuOpen.value = true;
  attachMenuGlobalListeners();

  await nextTick();
  if (!isMenuOpen.value || !menuRef.value) return;

  const menuRect = menuRef.value.getBoundingClientRect();
  const maxLeft = Math.max(MENU_VIEWPORT_PADDING, window.innerWidth - menuRect.width - MENU_VIEWPORT_PADDING);
  const maxTop = Math.max(MENU_VIEWPORT_PADDING, window.innerHeight - menuRect.height - MENU_VIEWPORT_PADDING);

  let preferredLeft;
  let anchorTop;
  let anchorBottom;

  if (source === 'context' && (clientX > 0 || clientY > 0)) {
    preferredLeft = clientX + menuRect.width > window.innerWidth - MENU_VIEWPORT_PADDING
      ? clientX - menuRect.width
      : clientX;
    anchorTop = clientY;
    anchorBottom = clientY;
  } else {
    const anchorRect = (moreBtnRef.value || elRef.value)?.getBoundingClientRect();
    if (!anchorRect) {
      closeMenu();
      return;
    }
    preferredLeft = anchorRect.right - menuRect.width;
    anchorTop = anchorRect.top;
    anchorBottom = anchorRect.bottom;
  }

  const spaceBelow = window.innerHeight - anchorBottom - MENU_VIEWPORT_PADDING;
  const spaceAbove = anchorTop - MENU_VIEWPORT_PADDING;
  const flipUp = spaceBelow < menuRect.height + MENU_GAP && spaceAbove > spaceBelow;
  menuPlacement.value = flipUp ? 'top' : 'bottom';

  const top = flipUp
    ? Math.max(MENU_VIEWPORT_PADDING, anchorTop - menuRect.height - MENU_GAP)
    : Math.min(anchorBottom + MENU_GAP, maxTop);
  const left = Math.min(Math.max(preferredLeft, MENU_VIEWPORT_PADDING), maxLeft);

  menuStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    visibility: 'visible'
  };
}

function toggleMenu(e) {
  e?.stopPropagation();
  if (isMenuOpen.value) {
    closeMenu();
    return;
  }
  openMenuAt({ source: 'button' });
}

function closeMenu() {
  isMenuOpen.value = false;
  detachMenuGlobalListeners();
  if (closeActiveDocMenu === closeMenu) {
    closeActiveDocMenu = null;
  }
}

function openContextMenu(e) {
  e.preventDefault();
  e.stopPropagation();
  openMenuAt({ source: 'context', clientX: e.clientX, clientY: e.clientY });
}

function handleTogglePin() {
  closeMenu();
  emit('toggle-pin', props.doc);
}

function startRenameFromMenu() {
  closeMenu();
  startRename();
}

async function handleCopyTitle() {
  closeMenu();
  const title = resolveDocCopyTitle(props.doc);
  try {
    await writeTextToClipboard(title);
    emit('copy-title', { doc: props.doc, title, ok: true });
  } catch {
    emit('copy-title', { doc: props.doc, title, ok: false });
  }
}

function handleDuplicate() {
  closeMenu();
  emit('duplicate', props.doc);
}

function handleHistory() {
  closeMenu();
  emit('history', props.doc);
}

async function handleDelete() {
  closeMenu();
  const ok = await showConfirm({
    title: '移至回收站',
    message: `确定要将「${props.doc.title || '未命名文档'}」移至回收站吗？您可随时在回收站中恢复。`,
    confirmText: '移至回收站',
    danger: true
  });
  if (ok) emit('delete', props.doc.id);
}

function isDraggingDocTransfer(e) {
  return Boolean(e.dataTransfer?.types?.includes('application/nicemd-doc'));
}

function onDragStart(e) {
  closeMenu();
  isDraggingSelf.value = true;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('application/nicemd-doc', props.doc.id);
  e.dataTransfer.setData('text/plain', props.doc.id);
  attachCompactDragGhost(e, props.doc.title || '未命名文档', 'doc');
  emit('drag-start', props.doc);
}

function onDragEnd() {
  isDraggingSelf.value = false;
  isDragOver.value = false;
  emit('drag-end');
}

function onDragOver(e) {
  if (!isDraggingDocTransfer(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  emit('drag-hover');
  if (isDraggingSelf.value) {
    isDragOver.value = false;
    return;
  }
  isDragOver.value = true;
  if (elRef.value) {
    const rect = elRef.value.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    dragPosition.value = relY > rect.height / 2 ? 'after' : 'before';
  }
}

function onDragEnter(e) {
  if (!isDraggingDocTransfer(e)) return;
  e.preventDefault();
  e.stopPropagation();
  emit('drag-hover');
  if (isDraggingSelf.value) {
    isDragOver.value = false;
    return;
  }
  isDragOver.value = true;
}

function onDragLeave(e) {
  if (!e.relatedTarget || !e.currentTarget?.contains(e.relatedTarget)) {
    isDragOver.value = false;
  }
}

function onDrop(e) {
  isDragOver.value = false;
  if (!isDraggingDocTransfer(e)) return;
  const docId = e.dataTransfer.getData('application/nicemd-doc') || e.dataTransfer.getData('text/plain');
  if (!docId) return;
  e.preventDefault();
  e.stopPropagation();
  if (docId !== props.doc.id) {
    emit('move-doc', { docId, targetDocId: props.doc.id, position: dragPosition.value });
  }
  emit('drag-end');
}

onUnmounted(() => {
  closeMenu();
});
</script>

<template>
  <div
    class="file-row"
    ref="elRef"
    :class="{ 
      'selected': isActive,
      'is-renaming': isRenaming,
      'is-menu-open': isMenuOpen,
      'is-drag-source': isDraggingSelf,
      'is-drop-before': isDragOver && dragPosition === 'before',
      'is-drop-after': isDragOver && dragPosition === 'after'
    }"
    :draggable="!isRenaming"
    @click="$emit('select', props.doc.id)"
    @contextmenu="openContextMenu"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
    @dragover="onDragOver"
    @dragenter="onDragEnter"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- Content column -->
    <div class="file-copy">
      <div class="file-head-row">
        <!-- Title -->
        <div
          v-if="!isRenaming"
          class="file-name"
          @dblclick.stop="startRename"
          :data-tooltip="doc.title || '未命名文档'"
          data-tooltip-truncated="true"
          data-placement="top"
        >
          <button
            v-if="isPinned"
            type="button"
            class="pin-badge-btn"
            title="取消置顶"
            aria-label="取消置顶"
            @click.stop="$emit('toggle-pin', doc)"
          >
            <Pin size="12" stroke-width="2.1" class="pin-badge" />
          </button>
          <span class="title-text"><span v-for="(part, i) in titleParts" :key="i" :class="{ 'search-match': part.isMatch }">{{ part.text }}</span></span>
        </div>

        <input
          v-else
          v-model="renameValue"
          class="rename-input"
          ref="renameInputRef"
          @blur="confirmRename"
          @keyup.enter="confirmRename"
          @keyup.escape="cancelRename"
          @click.stop
        />

        <!-- Meta Row (Hidden by default to give title full width; fades in on hover/selected) -->
        <div v-if="!isRenaming" class="meta" :title="docTimeFull">
          {{ docTimeCompact }}
        </div>
      </div>

      <!-- Content Search Match Snippet -->
      <div v-if="searchSnippet && !isRenaming" class="doc-search-snippet">
        {{ searchSnippet }}
      </div>
    </div>

    <!-- More button (···) -->
    <button
      ref="moreBtnRef"
      class="more"
      :class="{ 'is-active': isMenuOpen }"
      aria-label="文档更多操作"
      @click.stop="toggleMenu"
    >
      <!-- P1-3/P1-4: “···”按钮 16px，按钮本身 28px（见 .more 样式）。 -->
      <MoreHorizontal size="16" />
    </button>

    <!-- Floating Context Dropdown Menu (teleported lazily only when open) -->
    <Teleport v-if="isMenuOpen" to="body">
      <div
        class="doc-menu-dropdown"
        :class="{ 'is-flip-up': menuPlacement === 'top' }"
        :style="menuStyle"
        ref="menuRef"
        role="menu"
        @click.stop
      >
          <button class="menu-item" role="menuitem" @click="handleTogglePin">
            <Pin size="14" stroke-width="2" class="menu-item-icon" :class="{ 'is-pinned-icon': isPinned }" />
            <span>{{ isPinned ? '取消置顶' : '置顶文档' }}</span>
          </button>
          <button class="menu-item" role="menuitem" @click="startRenameFromMenu">
            <Pencil size="14" stroke-width="2" class="menu-item-icon" />
            <span>重命名 (双击)</span>
          </button>
          <button class="menu-item" role="menuitem" @click="handleCopyTitle">
            <ClipboardCopy size="14" stroke-width="2" class="menu-item-icon" />
            <span>复制名称</span>
          </button>
          <button class="menu-item" role="menuitem" @click="handleDuplicate">
            <Copy size="14" stroke-width="2" class="menu-item-icon" />
            <span>创建副本</span>
          </button>
          <button class="menu-item" role="menuitem" @click="handleHistory">
            <History size="14" stroke-width="2" class="menu-item-icon" />
            <span>历史版本与比对</span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item text-danger" role="menuitem" @click="handleDelete">
            <Trash2 size="14" stroke-width="2" class="menu-item-icon" />
            <span>移至回收站</span>
          </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.file-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0;
  padding: 4.5px 9px;
  min-height: 30px;
  margin: 1px 0;
  border-radius: 8px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 110ms ease-out,
              border-color 110ms ease-out,
              box-shadow 110ms ease-out;
  background: transparent;
  user-select: none;
  box-sizing: border-box;
}

.file-row:hover {
  background: rgba(15, 23, 42, 0.04);
}

html.dark .file-row:hover {
  background: rgba(255, 255, 255, 0.05);
}

.file-row.selected {
  background: var(--sidebar-selected, #EBE8E0);
  border-color: rgba(24, 24, 27, 0.12);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 1px 3px -1px rgba(24, 24, 27, 0.06);
}

.file-row.selected:hover {
  background: #E4E0D6;
  border-color: rgba(24, 24, 27, 0.16);
}

html.dark .file-row.selected {
  background: rgba(244, 243, 239, 0.12);
  border-color: rgba(244, 243, 239, 0.22);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 3px 10px -3px rgba(0, 0, 0, 0.36);
}

html.dark .file-row.selected:hover {
  background: rgba(244, 243, 239, 0.16);
  border-color: rgba(244, 243, 239, 0.28);
}

html.dark[data-dark-style="idea"] .file-row.selected {
  background: rgba(53, 116, 240, 0.22);
  border-color: rgba(84, 138, 247, 0.42);
  box-shadow:
    inset 0 1px 0 rgba(128, 174, 255, 0.14),
    0 2px 8px -3px rgba(0, 0, 0, 0.36);
}

html.dark[data-dark-style="idea"] .file-row.selected:hover {
  background: rgba(53, 116, 240, 0.28);
  border-color: rgba(84, 138, 247, 0.54);
}

.file-row.is-drag-source {
  opacity: 0.36;
}

.file-row.is-drag-source .more {
  opacity: 0 !important;
  pointer-events: none;
}

/* Crisp Linear/Notion-style insertion rail with left anchor ring dot */
.file-row.is-drop-before::before,
.file-row.is-drop-after::before {
  content: '';
  position: absolute;
  left: 14px;
  right: 8px;
  height: 2px;
  border-radius: 1px;
  background: var(--brand-primary, #00C8D7);
  pointer-events: none;
  z-index: 12;
}

.file-row.is-drop-before::after,
.file-row.is-drop-after::after {
  content: '';
  position: absolute;
  left: 7px;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #FFFFFF;
  border: 2px solid var(--brand-primary, #00C8D7);
  box-sizing: border-box;
  pointer-events: none;
  z-index: 13;
}

.file-row.is-drop-before::before {
  top: -2px;
}

.file-row.is-drop-before::after {
  top: -4.5px;
}

.file-row.is-drop-after::before {
  bottom: -2px;
}

.file-row.is-drop-after::after {
  bottom: -4.5px;
}

html.dark .file-row.is-drop-before::before,
html.dark .file-row.is-drop-after::before {
  background: var(--brand-primary, #1FD1E0);
}

html.dark .file-row.is-drop-before::after,
html.dark .file-row.is-drop-after::after {
  background: #20201e;
  border-color: var(--brand-primary, #1FD1E0);
}

.file-copy {
  min-width: 0;
  flex: 1;
}

.file-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0;
  min-width: 0;
}

.file-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--sidebar-text, #4B5563);
  line-height: 1.35;
  display: flex;
  align-items: center;
  gap: 4px;
}

.file-name > .title-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 搜索匹配高亮（只在搜索时出现，纯文本片段，无 v-html） */
.search-match {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
  border-radius: 3px;
  padding: 0 2px;
}

html.dark .search-match {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
}

.file-row.selected .file-name {
  color: var(--brand-primary, #18181B);
  font-weight: 500;
}

html.dark .file-name {
  color: var(--sidebar-text, #C5C2BA);
}

html.dark .file-row.selected .file-name {
  color: #E5E3DD;
}

.pin-badge-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #f05123;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 120ms ease, color 120ms ease, transform 120ms ease;
}

.pin-badge-btn:hover {
  background: rgba(240, 81, 35, 0.12);
  color: #dc3e14;
}

.pin-badge-btn:active {
  transform: scale(0.9);
}

.pin-badge {
  flex-shrink: 0;
  color: inherit;
  fill: rgba(240, 81, 35, 0.16);
}

html.dark .pin-badge-btn {
  color: #ff6b3d;
}

html.dark .pin-badge-btn:hover {
  background: rgba(255, 107, 61, 0.16);
  color: #ff825c;
}

html.dark .pin-badge {
  fill: rgba(255, 107, 61, 0.2);
}

.meta {
  flex: 0 0 auto;
  max-width: 0;
  margin-left: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  color: #94A3B8;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  line-height: 1.25;
  text-align: right;
  transition:
    opacity 140ms ease,
    max-width 160ms cubic-bezier(0.16, 1, 0.3, 1),
    margin-left 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.file-row.selected .meta {
  max-width: 60px;
  margin-left: 6px;
  opacity: 1;
  pointer-events: auto;
  color: #64748B;
}

html.dark .meta {
  color: #78736B;
}

html.dark .file-row.selected .meta {
  color: #A8A298;
}

.more {
  /* 默认收起宽度，让标题完整占满整行；悬停/焦点/菜单打开时在时间右侧平滑展开 */
  position: static;
  transform: none;
  width: 0;
  height: 24px;
  margin-left: 0;
  padding: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  color: #475569;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: var(--sidebar-radius-sm, 7px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition:
    opacity 140ms ease,
    width 160ms cubic-bezier(0.16, 1, 0.3, 1),
    margin-left 160ms cubic-bezier(0.16, 1, 0.3, 1),
    background 140ms ease,
    color 140ms ease;
}

.file-row:hover .meta,
.file-row:focus-within .meta,
.file-row.is-menu-open .meta {
  max-width: 60px;
  margin-left: 6px;
  opacity: 1;
  pointer-events: auto;
}

.file-row:hover .more,
.file-row:focus-within .more,
.file-row.is-menu-open .more,
.more.is-active {
  width: 24px;
  margin-left: 2px;
  opacity: 1;
  pointer-events: auto;
}

html.dark .more {
  color: #94a3b8;
}

/* 触屏及手机窄屏无 hover：“···”常驻，未选中行保持隐藏时间给标题最大宽度，选中行展示精简时间 */
@media (hover: none), (max-width: 960px) {
  .more {
    width: 30px;
    height: 30px;
    margin-left: 4px;
    margin-right: -4px;
    opacity: 1;
    pointer-events: auto;
  }

  .file-row:hover .meta,
  .file-row:focus-within .meta,
  .file-row.is-menu-open .meta {
    max-width: 0;
    margin-left: 0;
    opacity: 0;
    pointer-events: none;
  }

  .file-row.selected .meta {
    max-width: 60px;
    margin-left: 6px;
    opacity: 1;
    pointer-events: auto;
  }
}

.more:hover,
.more.is-active {
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-main, #0F172A);
}

/* Search match snippet */
.doc-search-snippet {
  font-size: 11px;
  color: var(--brand-primary);
  background: var(--brand-primary-subtle);
  padding: 1px 5px;
  border-radius: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
  margin-top: 2px;
}

.file-row.is-renaming {
  padding: 1px;
}

.file-row.is-renaming .more {
  display: none;
}

/* Inline rename input */
.rename-input {
  position: relative;
  z-index: 2;
  display: block;
  width: 100%;
  height: 32px;
  min-width: 0;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 30px;
  padding: 0 9px;
  border: 1px solid #CBD5E1;
  border-radius: 7px;
  background: #fff;
  color: #0F172A;
  outline: none;
  box-sizing: border-box;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.12s var(--ease-glide), box-shadow 0.12s var(--ease-glide), background 0.12s var(--ease-glide);
}

.rename-input:focus {
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 2px var(--brand-primary-subtle);
}

html.dark .rename-input {
  border-color: rgba(255, 255, 255, 0.14);
  background: #181816;
  color: #F5F4F0;
  box-shadow: none;
}

html.dark .rename-input:focus {
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 2px var(--brand-primary-subtle);
}

/* Floating Dropdown Context Menu (Liquid Glass Droplet) */
.doc-menu-dropdown {
  position: fixed;
  z-index: 1500;
  min-width: 148px;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 14px;
  padding: 5px;
  box-shadow: var(--glass-popover-shadow);
  transform-origin: top right;
  animation: menuFadeIn 340ms cubic-bezier(0.20, 1.24, 0.32, 1) both;
  will-change: transform, opacity;
  user-select: none;
  box-sizing: border-box;
}

.doc-menu-dropdown.is-flip-up {
  transform-origin: bottom right;
  animation-name: menuFadeInUp;
}

@keyframes menuFadeIn {
  0% { opacity: 0; transform: translateY(-8px) scale(0.82, 0.74); }
  58% { opacity: 1; transform: translateY(1.5px) scale(1.022, 1.014); }
  100% { opacity: 1; transform: translateY(0) scale(1, 1); }
}

@keyframes menuFadeInUp {
  0% { opacity: 0; transform: translateY(8px) scale(0.82, 0.74); }
  58% { opacity: 1; transform: translateY(-1.5px) scale(1.022, 1.014); }
  100% { opacity: 1; transform: translateY(0) scale(1, 1); }
}

.menu-item {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  font-size: 0.75rem;
  font-weight: 500;
  color: #334155;
  background: transparent;
  border: none;
  border-radius: var(--sidebar-radius-sm, 8px);
  cursor: pointer;
  text-align: left;
  transition: background 0.14s var(--ease-glide), color 0.14s var(--ease-glide), transform 0.12s var(--ease-spring);
  box-sizing: border-box;
}

.menu-item:active {
  transform: scale(0.96, 0.98);
}

.menu-item:hover {
  background: #F1F5F9;
  color: #0F172A;
}

.menu-item.text-danger {
  color: #dc2626;
}

.menu-item.text-danger:hover {
  background: rgba(220, 38, 38, 0.08);
  color: #b91c1c;
}

.menu-item-icon {
  flex-shrink: 0;
  opacity: 0.78;
}

.menu-item-icon.is-pinned-icon {
  color: #f05123;
  opacity: 1;
}

.menu-divider {
  height: 1px;
  background: var(--border-subtle, #EEF2F6);
  margin: 3px 0;
}

html.dark .doc-menu-dropdown {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
}

html.dark .menu-item {
  color: #cbd5e1;
}

html.dark .menu-item:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}

html.dark .menu-divider {
  background: rgba(255, 255, 255, 0.08);
}

/* ── iOS 26 inset grouped-list rows (mobile only, ≤960px) ──
   Container (radius 24 card) lives in Sidebar.vue (.root-doc-list /
   .flat-doc-list). Rows here: ≥44px, 11×16 padding, .5px separators
   (var(--ios-separator)), first/last rows carry the card's 24px corners.
   No leading icon element exists in this component's template, so there
   is no icon tile to style — adding one would be a template change.
   Selected = iOS sidebar selection (.1) + cyan indicator bar (brand
   stays CapCut cyan #00C8D7). Click/drag behavior untouched. */
@media (max-width: 960px) {
  .file-row {
    min-height: 44px;
    padding: 9px 14px;
    margin: 2px 0;
    border-radius: 16px;
    border-bottom: none;
    transition:
      background 220ms var(--ios-ease-standard),
      box-shadow 220ms var(--ios-ease-standard),
      transform 260ms var(--ios-ease-droplet);
  }
  .file-row:active {
    transform: scale(0.975);
  }
  .file-row.selected {
    background: #EBE8E0;
    border-color: rgba(24, 24, 27, 0.14);
    box-shadow:
      0 2px 8px rgba(24, 24, 27, 0.06),
      0 1px 2px rgba(24, 24, 27, 0.04);
  }
  .file-row.selected:not(.is-drop-before):not(.is-drop-after)::before {
    display: none;
  }
  .file-row.selected .file-name {
    color: #18181B;
    font-weight: 500;
  }
  .file-row .meta {
    color: #71717A;
  }
  .file-row .more {
    color: #71717A;
    border-radius: 999px;
    transition: background 180ms ease, color 180ms ease, transform 260ms var(--ios-ease-droplet);
  }
  .file-row.selected .more {
    color: #18181B;
  }
  .file-row .more:active {
    transform: scale(0.86);
  }
  .file-row.selected:hover {
    background: #E4E0D6;
  }
  html.dark .file-row.selected,
  html[data-color-mode="dark"] .file-row.selected {
    background: rgba(244, 243, 239, 0.10);
    border-color: rgba(244, 243, 239, 0.18);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.36);
  }
  html.dark .file-row.selected .file-name,
  html[data-color-mode="dark"] .file-row.selected .file-name {
    color: #F5F4F0;
  }
  html.dark .file-row .meta,
  html[data-color-mode="dark"] .file-row .meta,
  html.dark .file-row .more,
  html[data-color-mode="dark"] .file-row .more {
    color: #9C9890;
  }
  html.dark .file-row.selected .more,
  html[data-color-mode="dark"] .file-row.selected .more {
    color: #F5F4F0;
  }
  html.dark .file-row.selected:hover,
  html[data-color-mode="dark"] .file-row.selected:hover {
    background: rgba(244, 243, 239, 0.15);
  }
  .file-row .more:hover,
  .file-row .more.is-active {
    background: var(--brand-primary-subtle);
    color: var(--brand-primary-hover);
  }
  html.dark .file-row .more:hover,
  html[data-color-mode="dark"] .file-row .more:hover,
  html.dark .file-row .more.is-active,
  html[data-color-mode="dark"] .file-row .more.is-active {
    background: var(--brand-primary-subtle);
    color: var(--brand-primary);
  }
  .doc-search-snippet {
    color: var(--brand-primary-hover);
    background: var(--brand-primary-subtle);
  }
  html.dark .doc-search-snippet,
  html[data-color-mode="dark"] .doc-search-snippet {
    color: var(--brand-primary);
    background: var(--brand-primary-subtle);
  }
  .doc-menu-dropdown {
    min-width: 164px;
    padding: 6px;
    border-radius: 18px;
    background: var(--glass-popover-bg);
    border: 1px solid var(--glass-popover-border);
    box-shadow: var(--glass-popover-shadow);
  }
  .doc-menu-dropdown .menu-item {
    min-height: 36px;
    padding: 8px 11px;
    border-radius: 12px;
    font-size: 13px;
    color: #0f172a;
  }
  .doc-menu-dropdown .menu-item:hover,
  .doc-menu-dropdown .menu-item:active {
    background: var(--brand-primary-subtle);
    color: var(--brand-primary-hover);
  }
  .doc-menu-dropdown .menu-item.text-danger {
    color: #dc2626;
  }
  .doc-menu-dropdown .menu-divider {
    background: rgba(15, 23, 42, 0.07);
    margin: 4px 6px;
  }
  html.dark .doc-menu-dropdown,
  html[data-color-mode="dark"] .doc-menu-dropdown {
    background: var(--glass-popover-bg);
    border-color: var(--glass-popover-border);
    box-shadow: var(--glass-popover-shadow);
  }
  html.dark .doc-menu-dropdown .menu-item,
  html[data-color-mode="dark"] .doc-menu-dropdown .menu-item {
    color: #e2e8f0;
  }
  html.dark .doc-menu-dropdown .menu-item:hover,
  html[data-color-mode="dark"] .doc-menu-dropdown .menu-item:hover,
  html.dark .doc-menu-dropdown .menu-item:active,
  html[data-color-mode="dark"] .doc-menu-dropdown .menu-item:active {
    background: var(--brand-primary-subtle);
    color: var(--brand-primary);
  }
  html.dark .doc-menu-dropdown .menu-item.text-danger,
  html[data-color-mode="dark"] .doc-menu-dropdown .menu-item.text-danger {
    color: #f87171;
  }
}

@media (max-width: 960px) and (prefers-reduced-motion: reduce) {
  .file-row {
    transition: none !important;
  }
}

@media (max-width: 960px) {
  .file-row.is-renaming {
    padding: 3px;
  }

  .rename-input {
    height: 36px;
    line-height: 34px;
    padding: 0 11px;
    border-radius: 13px;
  }
}

@media (max-width: 768px) {
  .file-name {
    font-size: 11.5px;
  }

  .meta {
    font-size: 10.5px;
  }
}
</style>
