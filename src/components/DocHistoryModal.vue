<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import {
  History,
  Clock,
  Check,
  X,
  Trash2,
  Pencil,
  Copy,
  RotateCcw,
  Plus,
  Search,
  Split,
  FileText,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Eye,
  SlidersHorizontal
} from '@lucide/vue';
import {
  MAX_SNAPSHOTS_PER_DOC,
  getDocSnapshots,
  createSnapshot,
  renameSnapshot,
  deleteSnapshot,
  clearDocSnapshots,
  formatRelativeTime,
  getStats
} from '../utils/docHistory';
import { computeLineDiff } from '../utils/diffUtils';
import { soundEngine } from '../utils/synthAudio';
import { showConfirm } from '../utils/confirmDialog';
import { logger } from '../utils/logger.js';

const props = defineProps({
  visible: { type: Boolean, default: false },
  doc: { type: Object, default: () => ({}) },
  currentContent: { type: String, default: '' },
  currentCustomStyles: { type: Object, default: () => ({}) }
});

const emit = defineEmits(['close', 'restore-version']);

// State
const snapshots = ref([]);
const selectedSnapshotId = ref(null);
const viewMode = ref('split'); // 'split' | 'unified' | 'preview'
const searchQuery = ref('');
const renamingId = ref(null);
const renameInputVal = ref('');
const renameInputRef = ref(null);
const copyToastVisible = ref(false);
const isCreatingManual = ref(false);
const manualSnapshotName = ref('');
const manualInputRef = ref(null);

// Load snapshots on open / doc change
function loadSnapshots() {
  if (!props.doc?.id) {
    snapshots.value = [];
    selectedSnapshotId.value = null;
    return;
  }
  const list = getDocSnapshots(props.doc.id);
  snapshots.value = list;
  if (list.length > 0) {
    if (!selectedSnapshotId.value || !list.some(s => s.id === selectedSnapshotId.value)) {
      selectedSnapshotId.value = list[0].id;
    }
  } else {
    selectedSnapshotId.value = null;
  }
}

watch([() => props.visible, () => props.doc?.id], ([vis]) => {
  if (vis) {
    if (typeof window !== 'undefined' && window.innerWidth <= 680) {
      viewMode.value = 'unified';
    }
    loadSnapshots();
  }
}, { immediate: true });

// Filtered snapshots
const filteredSnapshots = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return snapshots.value;
  return snapshots.value.filter(s =>
    (s.name || '').toLowerCase().includes(q) ||
    (s.title || '').toLowerCase().includes(q)
  );
});

// Selected snapshot object
const selectedSnapshot = computed(() => {
  return snapshots.value.find(s => s.id === selectedSnapshotId.value) || null;
});

// Current text vs historical text
const oldText = computed(() => selectedSnapshot.value?.content || '');
const newText = computed(() => props.currentContent || '');

// Computed Diff
const diffResult = computed(() => {
  if (!selectedSnapshot.value) return null;
  return computeLineDiff(oldText.value, newText.value);
});

// Select a snapshot
function selectSnapshot(snap) {
  soundEngine.playClick();
  selectedSnapshotId.value = snap.id;
}

// Start manual snapshot creation
function startCreateManual() {
  isCreatingManual.value = true;
  manualSnapshotName.value = `快照 ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  nextTick(() => manualInputRef.value?.focus());
}

// Confirm manual snapshot creation
function confirmCreateManual() {
  const name = manualSnapshotName.value.trim() || '手动快照';
  const newSnap = createSnapshot(
    props.doc.id,
    props.doc.title,
    props.currentContent,
    props.currentCustomStyles,
    'manual',
    name
  );
  isCreatingManual.value = false;
  soundEngine.playChime();
  loadSnapshots();
  if (newSnap) {
    selectedSnapshotId.value = newSnap.id;
  }
}

// Start renaming a snapshot
function startRename(snap) {
  renamingId.value = snap.id;
  renameInputVal.value = snap.name || '';
  nextTick(() => renameInputRef.value?.focus());
}

// Confirm rename
function confirmRename(snap) {
  if (renamingId.value) {
    renameSnapshot(props.doc.id, snap.id, renameInputVal.value);
    renamingId.value = null;
    loadSnapshots();
  }
}

// Delete a single snapshot
async function handleDeleteSnapshot(snap) {
  const ok = await showConfirm({
    title: '删除历史版本',
    message: `确定要删除版本「${snap.name} (${formatRelativeTime(snap.createdAt)})」吗？`,
    confirmText: '删除',
    danger: true
  });
  if (!ok) return;

  deleteSnapshot(props.doc.id, snap.id);
  soundEngine.playClick();
  loadSnapshots();
}

// Clear all history for this doc
async function handleClearAll() {
  const ok = await showConfirm({
    title: '清空历史版本',
    message: `确定要清空文档「${props.doc?.title}」的全部历史版本记录吗？此操作无法撤销。`,
    confirmText: '全部清空',
    danger: true
  });
  if (!ok) return;

  clearDocSnapshots(props.doc.id);
  soundEngine.playClick();
  loadSnapshots();
}

// Restore selected version to editor
async function handleRestore() {
  if (!selectedSnapshot.value) return;
  const ok = await showConfirm({
    title: '恢复历史版本',
    message: `确定要将文档内容恢复至「${selectedSnapshot.value.name} (${formatRelativeTime(selectedSnapshot.value.createdAt)})」吗？当前未保存的临时改动将被覆盖。`,
    confirmText: '确认恢复',
    danger: false
  });
  if (!ok) return;

  soundEngine.playChime();
  emit('restore-version', {
    docId: props.doc.id,
    content: selectedSnapshot.value.content,
    customStyles: selectedSnapshot.value.customStyles
  });
  emit('close');
}

// Copy historical content
async function copyHistoricalContent() {
  if (!selectedSnapshot.value) return;
  try {
    await navigator.clipboard.writeText(selectedSnapshot.value.content || '');
    soundEngine.playChime();
    copyToastVisible.value = true;
    setTimeout(() => {
      copyToastVisible.value = false;
    }, 2000);
  } catch (e) {
    logger.error('Copy failed:', e);
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="nx-modal-lg">
      <div v-if="visible" class="history-modal-mask" @click.self="emit('close')">
        <div class="history-modal-container nx-modal-card">
        <!-- 1. Header Toolbar -->
        <header class="history-header">
          <div class="header-left">
            <div class="header-icon-box">
              <History size="18" />
            </div>
            <div class="header-title-info">
              <h2 class="modal-title">
                <span>历史版本与内容比对</span>
              </h2>
              <p class="modal-subtitle">
                <span class="doc-name-inline">{{ props.doc?.title || '当前文档' }}</span>
                <span class="subtitle-sep" aria-hidden="true">·</span>
                <span class="subtitle-desc">逐行对比差异并支持一键回滚（自动保留最近 {{ MAX_SNAPSHOTS_PER_DOC }} 个快照）</span>
              </p>
            </div>
          </div>

          <!-- Center: View Mode Switcher -->
          <div class="view-mode-tabs">
            <button
              class="mode-tab-btn"
              :class="{ active: viewMode === 'split' }"
              @click="viewMode = 'split'"
            >
              <Split size="14" />
              <span>双栏对比</span>
            </button>
            <button
              class="mode-tab-btn"
              :class="{ active: viewMode === 'unified' }"
              @click="viewMode = 'unified'"
            >
              <SlidersHorizontal size="14" />
              <span>单栏合并</span>
            </button>
            <button
              class="mode-tab-btn"
              :class="{ active: viewMode === 'preview' }"
              @click="viewMode = 'preview'"
            >
              <Eye size="14" />
              <span>历史原文</span>
            </button>
          </div>

          <!-- Right: Save manual snapshot & Close -->
          <div class="header-right">
            <button type="button" class="btn-create-snap" @click="startCreateManual">
              <Plus size="14" />
              <span>保存当前快照</span>
            </button>
            <button type="button" class="btn-close-modal" aria-label="关闭历史版本弹窗" @click="emit('close')">
              <X size="16" />
            </button>
          </div>
        </header>

        <!-- 2. Main Body: Left Timeline + Right Diff Content -->
        <div class="history-body">
          <!-- ── Left Timeline Column ── -->
          <aside class="history-sidebar">
            <!-- Search & Count Bar -->
            <div class="sidebar-top">
              <div class="search-box">
                <Search size="13" class="search-icon" />
                <input
                  v-model="searchQuery"
                  type="text"
                  placeholder="搜索历史版本..."
                  class="search-input"
                />
              </div>
            </div>

            <!-- Manual snapshot creation inline input -->
            <div v-if="isCreatingManual" class="manual-create-card">
              <div class="manual-input-row">
                <input
                  ref="manualInputRef"
                  v-model="manualSnapshotName"
                  type="text"
                  placeholder="输入版本备注名称..."
                  class="manual-name-input"
                  @keyup.enter="confirmCreateManual"
                  @keyup.escape="isCreatingManual = false"
                />
                <button class="btn-manual-confirm" @click="confirmCreateManual" aria-label="保存">
                  <Check size="13" />
                </button>
                <button class="btn-manual-cancel" @click="isCreatingManual = false" aria-label="取消">
                  <X size="13" />
                </button>
              </div>
            </div>

            <!-- Snapshots Timeline List -->
            <div class="timeline-list">
              <div
                v-if="filteredSnapshots.length === 0"
                class="empty-history-box"
              >
                <Clock size="32" class="empty-icon" />
                <p class="empty-title">暂无历史版本记录</p>
                <p class="empty-desc">在编辑器中输入内容时系统将自动生成快照，或点击右上角「保存当前快照」。</p>
              </div>

              <div
                v-for="(snap, index) in filteredSnapshots"
                :key="snap.id"
                class="timeline-card"
                :class="{
                  'is-active': snap.id === selectedSnapshotId,
                  'is-manual': snap.type === 'manual'
                }"
                @click="selectSnapshot(snap)"
              >
                <!-- Timeline Node dot -->
                <div class="timeline-node">
                  <span class="node-dot" :class="{ 'is-manual': snap.type === 'manual' }"></span>
                  <span v-if="index < filteredSnapshots.length - 1" class="node-line"></span>
                </div>

                <!-- Card Content -->
                <div class="card-main">
                  <!-- Name & Tag Row -->
                  <div class="card-header-row">
                    <span v-if="renamingId !== snap.id" class="snap-name" :data-tooltip="snap.name" data-tooltip-truncated="true">
                      {{ snap.name || (snap.type === 'manual' ? '手动快照' : '自动保存') }}
                    </span>
                    <input
                      v-else
                      ref="renameInputRef"
                      v-model="renameInputVal"
                      class="rename-snap-input"
                      @blur="confirmRename(snap)"
                      @keyup.enter="confirmRename(snap)"
                      @keyup.escape="renamingId = null"
                      @click.stop
                    />

                    <span class="snap-badge" :class="snap.type === 'manual' ? 'badge-manual' : 'badge-auto'">
                      {{ snap.type === 'manual' ? '手动' : '自动' }}
                    </span>
                  </div>

                  <!-- Time & Stats Row -->
                  <div class="card-meta-row">
                    <span class="snap-time">
                      {{ formatRelativeTime(snap.createdAt) }}
                    </span>
                    <span class="snap-stats">
                      {{ snap.charCount || 0 }} 字 · {{ snap.lineCount || 0 }} 行
                    </span>
                  </div>

                  <!-- Hover Action Buttons -->
                  <div class="card-hover-actions" @click.stop>
                    <button class="mini-action-btn" @click="startRename(snap)" title="重命名">
                      <Pencil size="11" />
                    </button>
                    <button class="mini-action-btn btn-del" @click="handleDeleteSnapshot(snap)" title="删除">
                      <Trash2 size="11" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Sidebar Footer -->
            <div class="sidebar-footer">
              <span class="history-count">共 {{ snapshots.length }} 个版本记录</span>
              <button
                v-if="snapshots.length > 0"
                class="btn-clear-history"
                @click="handleClearAll"
              >
                <Trash2 size="12" />
                <span>清空历史</span>
              </button>
            </div>
          </aside>

          <!-- ── Right Diff & Comparison Viewport ── -->
          <main class="history-diff-viewport">
            <div v-if="!selectedSnapshot" class="no-selection-box">
              <AlertCircle size="36" class="no-selection-icon" />
              <h3>未选择历史版本</h3>
              <p>请在左侧时间轴中点击选择一个历史快照以进行差异比对。</p>
            </div>

            <template v-else>
              <!-- Diff Overview Control Bar -->
              <div class="diff-control-bar">
                <div class="diff-summary-left">
                  <div class="summary-target-info">
                    <span class="summary-name">{{ selectedSnapshot.name }}</span>
                    <span class="summary-time">{{ new Date(selectedSnapshot.createdAt).toLocaleString() }}</span>
                  </div>

                  <!-- Clean Unboxed Tabular Diff Counters -->
                  <div v-if="diffResult" class="diff-stat-metrics">
                    <span class="stat-metric stat-added">+{{ diffResult.stats.additions }} 行</span>
                    <span class="metric-sep" aria-hidden="true">·</span>
                    <span class="stat-metric stat-deleted">-{{ diffResult.stats.deletions }} 行</span>
                    <span class="metric-sep" aria-hidden="true">·</span>
                    <span class="stat-metric stat-unchanged">{{ diffResult.stats.unchanged }} 行无变化</span>
                  </div>
                </div>

                <!-- Action Buttons: Copy & Restore -->
                <div class="diff-actions-right">
                  <button type="button" class="btn-copy-history" @click="copyHistoricalContent">
                    <Copy size="13" />
                    <span>{{ copyToastVisible ? '已复制' : '复制此版' }}</span>
                  </button>
                  <button type="button" class="btn-restore-version" @click="handleRestore">
                    <RotateCcw size="13" />
                    <span>恢复为此版本</span>
                  </button>
                </div>
              </div>

              <!-- ── 1. Split Side-by-Side View ── -->
              <div v-if="viewMode === 'split'" class="diff-split-container">
                <!-- Column Headers -->
                <div class="split-headers-row">
                  <div class="split-col-header header-left-col">
                    <span class="col-title">历史版本快照</span>
                    <span class="col-sub">{{ formatRelativeTime(selectedSnapshot.createdAt) }}</span>
                  </div>
                  <div class="split-col-header header-right-col">
                    <span class="col-title">当前编辑内容</span>
                    <span class="col-sub">实时对照</span>
                  </div>
                </div>

                <!-- Split Diff Body Table -->
                <div class="split-diff-scroll">
                  <table class="split-diff-table">
                    <tbody>
                      <tr
                        v-for="(row, rIdx) in diffResult?.sideBySide || []"
                        :key="rIdx"
                        class="diff-row"
                        :class="`row-${row.type}`"
                      >
                        <!-- Left Side: Old Version -->
                        <td class="line-num line-num-left">
                          {{ row.left.lineNum || '' }}
                        </td>
                        <td class="line-code line-code-left" :class="`cell-${row.type === 'added' ? 'empty' : row.type}`">
                          <template v-if="row.left.inlineDiff">
                            <span
                              v-for="(seg, sIdx) in row.left.inlineDiff"
                              :key="sIdx"
                              :class="{ 'inline-del': seg.type === 'del' }"
                            >{{ seg.text }}</span>
                          </template>
                          <template v-else>
                            {{ row.left.text }}
                          </template>
                        </td>

                        <!-- Right Side: Current New Version -->
                        <td class="line-num line-num-right">
                          {{ row.right.lineNum || '' }}
                        </td>
                        <td class="line-code line-code-right" :class="`cell-${row.type === 'deleted' ? 'empty' : row.type}`">
                          <template v-if="row.right.inlineDiff">
                            <span
                              v-for="(seg, sIdx) in row.right.inlineDiff"
                              :key="sIdx"
                              :class="{ 'inline-add': seg.type === 'add' }"
                            >{{ seg.text }}</span>
                          </template>
                          <template v-else>
                            {{ row.right.text }}
                          </template>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- ── 2. Unified Inline View ── -->
              <div v-else-if="viewMode === 'unified'" class="diff-unified-container">
                <div class="unified-diff-scroll">
                  <table class="unified-diff-table">
                    <tbody>
                      <tr
                        v-for="(item, uIdx) in diffResult?.raw || []"
                        :key="uIdx"
                        class="unified-row"
                        :class="`unified-${item.type}`"
                      >
                        <td class="line-num line-old-num">{{ item.oldLineNum || '' }}</td>
                        <td class="line-num line-new-num">{{ item.newLineNum || '' }}</td>
                        <td class="line-sign">
                          <span v-if="item.type === 'added'">+</span>
                          <span v-else-if="item.type === 'deleted'">-</span>
                          <span v-else>&nbsp;</span>
                        </td>
                        <td class="line-code">
                          {{ item.type === 'added' ? item.newLine : item.oldLine }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- ── 3. Plain Preview View ── -->
              <div v-else-if="viewMode === 'preview'" class="diff-preview-container">
                <div class="preview-text-scroll">
                  <pre class="preview-raw-content"><code>{{ selectedSnapshot.content }}</code></pre>
                </div>
              </div>
            </template>
          </main>
        </div>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* ── Mask & Modal Backdrop ── */
.history-modal-mask {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  width: 100vw;
  height: calc(100vh - var(--desktop-titlebar-offset, 0px));
  height: calc(100dvh - var(--desktop-titlebar-offset, 0px));
  background: rgba(15, 23, 42, 0.42);
  z-index: 999999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
}

html.dark .history-modal-mask,
html[data-color-mode="dark"] .history-modal-mask {
  background: rgba(2, 6, 23, 0.64);
}

.history-modal-container {
  position: relative;
  width: 96vw;
  max-width: 1460px;
  height: min(90vh, calc(100% - 8px));
  max-height: min(880px, calc(100% - 8px));
  background: var(--glass-modal-bg);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  backdrop-filter: var(--glass-modal-blur);
  border: 1px solid var(--glass-modal-border);
  border-radius: 16px;
  box-shadow: var(--glass-modal-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: var(--font-sans);
}

html.dark .history-modal-container,
html[data-color-mode="dark"] .history-modal-container {
  background: var(--glass-modal-bg);
  border-color: var(--glass-modal-border);
  box-shadow: var(--glass-modal-shadow);
}

/* ── 1. Header Toolbar ── */
.history-header {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 18px;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.08));
  background: rgba(255, 255, 255, 0.56);
  flex-shrink: 0;
}

html.dark .history-header,
html[data-color-mode="dark"] .history-header {
  background: rgba(255, 255, 255, 0.03);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 0;
  min-width: 0;
}

.header-icon-box {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.055);
  border: 1px solid rgba(15, 23, 42, 0.08);
  color: var(--text-main, #0f172a);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

html.dark .header-icon-box,
html[data-color-mode="dark"] .header-icon-box {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.12);
  color: #f1f5f9;
}

.header-title-info {
  min-width: 0;
}

.modal-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-main, #0f172a);
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-subtitle {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--text-muted, #64748b);
  white-space: nowrap;
  overflow: hidden;
}

.doc-name-inline {
  font-weight: 500;
  color: var(--text-main, #334155);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

.subtitle-sep {
  opacity: 0.5;
  flex-shrink: 0;
}

.subtitle-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* View mode switcher tabs (Unified Matte Raised Tile) */
.view-mode-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: var(--tile-track-bg);
  border: 1px solid var(--tile-track-border);
  box-shadow: var(--tile-track-shadow);
  border-radius: 10px;
  flex: 0 0 auto;
}

html.dark .view-mode-tabs,
html[data-color-mode="dark"] .view-mode-tabs {
  background: var(--tile-track-bg);
  border-color: var(--tile-track-border);
  box-shadow: var(--tile-track-shadow);
}

.mode-tab-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 7.5px;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748b);
  font-size: 12.5px;
  font-weight: 400;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.mode-tab-btn:active {
  transform: scale(0.97);
}

.mode-tab-btn:hover:not(.active) {
  color: var(--text-main, #0f172a);
}

.mode-tab-btn.active {
  background: var(--tile-thumb-bg);
  color: var(--tile-text);
  font-weight: 500;
  box-shadow: var(--tile-thumb-shadow);
}

html.dark .mode-tab-btn:hover:not(.active),
html[data-color-mode="dark"] .mode-tab-btn:hover:not(.active) {
  color: var(--text-main);
}

html.dark .mode-tab-btn.active,
html[data-color-mode="dark"] .mode-tab-btn.active {
  background: var(--tile-thumb-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-thumb-shadow);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.btn-create-snap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 9px;
  border: none;
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease, box-shadow 150ms ease, color 150ms ease;
}

.btn-create-snap:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
}

html.dark .btn-create-snap,
html[data-color-mode="dark"] .btn-create-snap {
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
}

html.dark .btn-create-snap:hover,
html[data-color-mode="dark"] .btn-create-snap:hover {
  background: var(--tile-hover-bg);
  color: #ffffff;
  box-shadow: var(--tile-hover-shadow);
}

.btn-close-modal {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--modal-close-fg, #64748b);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
}

.btn-close-modal:hover {
  background: var(--modal-close-bg-hover, rgba(15, 23, 42, 0.06));
  border-color: rgba(15, 23, 42, 0.08);
  color: var(--modal-close-fg-hover, #0f172a);
}

html.dark .btn-close-modal:hover,
html[data-color-mode="dark"] .btn-close-modal:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
  color: #f8fafc;
}

/* ── 2. Body Grid Layout ── */
.history-body {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 278px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ── Left Sidebar Timeline ── */
.history-sidebar {
  border-right: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  background: rgba(246, 248, 252, 0.72);
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

html.dark .history-sidebar,
html[data-color-mode="dark"] .history-sidebar {
  background: var(--surface-canvas, #1c1c1a);
  border-right-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

.sidebar-top {
  padding: 12px 12px 10px;
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.06));
}

.search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 10px;
  color: var(--text-muted, #94a3b8);
  pointer-events: none;
}

.search-input {
  width: 100%;
  height: 32px;
  padding: 0 10px 0 30px;
  font-size: 12.5px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.88);
  color: var(--text-main, #0f172a);
  outline: none;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.search-input:focus {
  border-color: rgba(15, 118, 110, 0.55);
  background: #ffffff;
}

html.dark .search-input,
html[data-color-mode="dark"] .search-input {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.11);
  color: #f1f5f9;
}

html.dark .search-input:focus,
html[data-color-mode="dark"] .search-input:focus {
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.55));
  background: var(--surface-input-focus, rgba(255, 255, 255, 0.09));
}

/* Manual snapshot inline create */
.manual-create-card {
  padding: 10px 12px;
  background: rgba(15, 118, 110, 0.07);
  border-bottom: 1px solid rgba(15, 118, 110, 0.14);
}

html.dark .manual-create-card,
html[data-color-mode="dark"] .manual-create-card {
  background: var(--brand-primary-subtle, rgba(45, 212, 191, 0.08));
  border-bottom-color: var(--brand-primary-border, rgba(45, 212, 191, 0.16));
}

.manual-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.manual-name-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  font-size: 12px;
  border: 1px solid rgba(15, 118, 110, 0.45);
  border-radius: 6px;
  background: var(--bg-editor, #ffffff);
  color: var(--text-main, #0f172a);
  outline: none;
}

html.dark .manual-name-input,
html[data-color-mode="dark"] .manual-name-input {
  background: var(--surface-input, #181816);
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.45));
  color: var(--text-main, #f5f4f0);
}

.btn-manual-confirm {
  width: 28px;
  height: 28px;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border: none;
  border-radius: 7px;
  box-shadow: var(--btn-primary-shadow);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

html.dark .btn-manual-confirm,
html[data-color-mode="dark"] .btn-manual-confirm {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

.btn-manual-cancel {
  width: 28px;
  height: 28px;
  background: transparent;
  color: var(--text-muted, #64748b);
  border: 1px solid var(--border-color, #cbd5e1);
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

/* Timeline List */
.timeline-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
}

.empty-history-box {
  padding: 40px 16px;
  text-align: center;
  color: var(--text-muted, #94a3b8);
}

.empty-icon {
  margin-bottom: 8px;
  opacity: 0.5;
}

.empty-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-main, #334155);
  margin: 0 0 4px 0;
}

.empty-desc {
  font-size: 12px;
  line-height: 1.6;
  margin: 0;
}

/* Timeline Card */
.timeline-card {
  position: relative;
  display: flex;
  gap: 10px;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: 10px;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
  margin-bottom: 3px;
}

.timeline-card:hover {
  background: rgba(15, 23, 42, 0.035);
}

html.dark .timeline-card:hover,
html[data-color-mode="dark"] .timeline-card:hover {
  background: rgba(255, 255, 255, 0.045);
}

.timeline-card.is-active {
  background: rgba(255, 255, 255, 0.94);
  border-color: rgba(15, 23, 42, 0.11);
  box-shadow: 0 2px 8px -2px rgba(15, 23, 42, 0.07);
}

html.dark .timeline-card.is-active,
html[data-color-mode="dark"] .timeline-card.is-active {
  background: rgba(255, 255, 255, 0.085);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.35);
}

/* Timeline Node */
.timeline-node {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 12px;
  padding-top: 5px;
  flex-shrink: 0;
}

.node-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #94a3b8;
  transition: background-color 150ms ease;
}

.node-dot.is-manual {
  background: #0f766e;
}

html.dark .node-dot.is-manual,
html[data-color-mode="dark"] .node-dot.is-manual {
  background: var(--brand-primary, #2dd4bf);
}

.timeline-card.is-active .node-dot {
  background: #0f766e;
}

html.dark .timeline-card.is-active .node-dot,
html[data-color-mode="dark"] .timeline-card.is-active .node-dot {
  background: var(--brand-primary, #2dd4bf);
}

.node-line {
  position: absolute;
  top: 15px;
  bottom: -15px;
  width: 1px;
  background: var(--border-color, #e2e8f0);
}

html.dark .node-line,
html[data-color-mode="dark"] .node-line {
  background: rgba(255, 255, 255, 0.1);
}

/* Card Main */
.card-main {
  flex: 1;
  min-width: 0;
  position: relative;
}

.card-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
}

.snap-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main, #1e293b);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rename-snap-input {
  font-size: 12px;
  height: 22px;
  padding: 0 6px;
  border: 1px solid rgba(15, 118, 110, 0.5);
  border-radius: 5px;
  width: 124px;
}

.snap-badge {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted, #64748b);
  flex-shrink: 0;
}

.badge-manual {
  color: #0f766e;
  font-weight: 600;
}

html.dark .badge-manual,
html[data-color-mode="dark"] .badge-manual {
  color: var(--brand-primary, #2dd4bf);
}

.card-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted, #94a3b8);
  font-variant-numeric: tabular-nums;
}

.card-hover-actions {
  position: absolute;
  right: 0;
  top: -1px;
  display: none;
  gap: 3px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(15, 23, 42, 0.08);
  padding: 2px 3px;
  border-radius: 6px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
}

html.dark .card-hover-actions,
html[data-color-mode="dark"] .card-hover-actions {
  background: #232834;
  border-color: rgba(255, 255, 255, 0.12);
}

.timeline-card:hover .card-hover-actions {
  display: flex;
}

.mini-action-btn {
  width: 20px;
  height: 20px;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: #64748b;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.mini-action-btn:hover {
  background: rgba(15, 23, 42, 0.08);
  color: #0f172a;
}

html.dark .mini-action-btn:hover,
html[data-color-mode="dark"] .mini-action-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f8fafc;
}

.mini-action-btn.btn-del:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

/* Sidebar Footer */
.sidebar-footer {
  padding: 10px 14px;
  border-top: 1px solid var(--border-color, rgba(15, 23, 42, 0.06));
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--text-muted, #94a3b8);
  font-variant-numeric: tabular-nums;
}

.btn-clear-history {
  display: flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--text-muted, #94a3b8);
  font-size: 11.5px;
  cursor: pointer;
  transition: color 0.15s ease;
}

.btn-clear-history:hover {
  color: #ef4444;
}

/* ── Right Diff Viewport ── */
.history-diff-viewport {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--bg-editor, #ffffff);
}

html.dark .history-diff-viewport,
html[data-color-mode="dark"] .history-diff-viewport {
  background: #171b24;
}

.no-selection-box {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted, #94a3b8);
  padding: 40px;
  text-align: center;
}

.no-selection-icon {
  margin-bottom: 12px;
  opacity: 0.4;
}

/* Diff Control Bar */
.diff-control-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  background: rgba(248, 250, 252, 0.85);
  flex-shrink: 0;
}

html.dark .diff-control-bar,
html[data-color-mode="dark"] .diff-control-bar {
  background: #1d222c;
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.diff-summary-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}

.summary-target-info {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.summary-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main, #0f172a);
}

.summary-time {
  font-size: 12px;
  color: var(--text-muted, #64748b);
  font-variant-numeric: tabular-nums;
}

.diff-stat-metrics {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.metric-sep {
  color: var(--text-muted, #94a3b8);
  opacity: 0.5;
}

.stat-metric.stat-added {
  color: #15803d;
  font-weight: 600;
}

.stat-metric.stat-deleted {
  color: #b91c1c;
  font-weight: 600;
}

.stat-metric.stat-unchanged {
  color: var(--text-muted, #64748b);
}

html.dark .stat-metric.stat-added,
html[data-color-mode="dark"] .stat-metric.stat-added {
  color: #4ade80;
}

html.dark .stat-metric.stat-deleted,
html[data-color-mode="dark"] .stat-metric.stat-deleted {
  color: #f87171;
}

html.dark .stat-metric.stat-unchanged,
html[data-color-mode="dark"] .stat-metric.stat-unchanged {
  color: #94a3b8;
}

.diff-actions-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.btn-copy-history {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  font-size: 12px;
  font-weight: 500;
  border-radius: 8px;
  border: none;
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease, box-shadow 150ms ease, color 150ms ease;
}

.btn-copy-history:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
}

html.dark .btn-copy-history,
html[data-color-mode="dark"] .btn-copy-history {
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
}

html.dark .btn-copy-history:hover,
html[data-color-mode="dark"] .btn-copy-history:hover {
  background: var(--tile-hover-bg);
  color: #ffffff;
  box-shadow: var(--tile-hover-shadow);
}

.btn-restore-version {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 13px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 9px;
  border: none;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease, box-shadow 150ms ease;
}

.btn-restore-version:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

html.dark .btn-restore-version,
html[data-color-mode="dark"] .btn-restore-version {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

html.dark .btn-restore-version:hover,
html[data-color-mode="dark"] .btn-restore-version:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

/* ── Split Diff View ── */
.diff-split-container {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.split-headers-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: rgba(248, 250, 252, 0.72);
  border-bottom: 1px solid var(--border-color, #e2e8f0);
  font-size: 12px;
  font-weight: 600;
}

html.dark .split-headers-row,
html[data-color-mode="dark"] .split-headers-row {
  background: #1a1f29;
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.split-col-header {
  padding: 7px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-left-col {
  border-right: 1px solid var(--border-color, #e2e8f0);
  color: var(--text-main, #334155);
}

.header-right-col {
  color: var(--text-main, #0f172a);
}

html.dark .header-left-col,
html[data-color-mode="dark"] .header-left-col {
  border-right-color: rgba(255, 255, 255, 0.08);
  color: #cbd5e1;
}

html.dark .header-right-col,
html[data-color-mode="dark"] .header-right-col {
  color: #f1f5f9;
}

.col-sub {
  font-weight: 400;
  color: var(--text-muted, #94a3b8);
  font-size: 11px;
}

.split-diff-scroll {
  flex: 1;
  overflow: auto;
  font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.55;
}

.split-diff-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.diff-row td {
  padding: 1px 6px;
  vertical-align: top;
  white-space: pre-wrap;
  word-break: normal;
  overflow-wrap: anywhere;
}

.line-num {
  width: 38px;
  text-align: right;
  user-select: none;
  font-size: 11px;
  color: var(--text-muted, #94a3b8);
  background: var(--bg-sidebar, #f8fafc);
  padding-right: 8px !important;
  border-right: 1px solid var(--border-color, #e2e8f0);
}

html.dark .line-num,
html[data-color-mode="dark"] .line-num {
  background: #1b202a;
  border-right-color: rgba(255, 255, 255, 0.06);
}

.line-code-left {
  border-right: 1px solid var(--border-color, #e2e8f0);
}

html.dark .line-code-left,
html[data-color-mode="dark"] .line-code-left {
  border-right-color: rgba(255, 255, 255, 0.08);
}

/* Diff Status Colors */
.row-deleted .line-code-left {
  background: rgba(239, 68, 68, 0.12);
  color: #991b1b;
}

html.dark .row-deleted .line-code-left,
html[data-color-mode="dark"] .row-deleted .line-code-left {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

.row-added .line-code-right {
  background: rgba(34, 197, 94, 0.12);
  color: #14532d;
}

html.dark .row-added .line-code-right,
html[data-color-mode="dark"] .row-added .line-code-right {
  background: rgba(34, 197, 94, 0.2);
  color: #86efac;
}

.row-modified .line-code-left {
  background: rgba(239, 68, 68, 0.08);
  color: #7f1d1d;
}

.row-modified .line-code-right {
  background: rgba(34, 197, 94, 0.08);
  color: #14532d;
}

html.dark .row-modified .line-code-left,
html[data-color-mode="dark"] .row-modified .line-code-left {
  background: rgba(239, 68, 68, 0.18);
  color: #fca5a5;
}

html.dark .row-modified .line-code-right,
html[data-color-mode="dark"] .row-modified .line-code-right {
  background: rgba(34, 197, 94, 0.18);
  color: #86efac;
}

.cell-empty {
  background: var(--bg-sidebar, #f8fafc);
}

html.dark .cell-empty,
html[data-color-mode="dark"] .cell-empty {
  background: #141821;
}

/* Intra-line character highlight */
.inline-del {
  background: #fecaca;
  color: #7f1d1d;
  border-radius: 2px;
  padding: 0 1px;
  text-decoration: line-through;
}

.inline-add {
  background: #bbf7d0;
  color: #14532d;
  border-radius: 2px;
  padding: 0 1px;
}

html.dark .inline-del,
html[data-color-mode="dark"] .inline-del {
  background: rgba(239, 68, 68, 0.45);
  color: #ffffff;
}

html.dark .inline-add,
html[data-color-mode="dark"] .inline-add {
  background: rgba(34, 197, 94, 0.45);
  color: #ffffff;
}

/* ── 2. Unified Inline View ── */
.diff-unified-container {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
}

.unified-diff-scroll {
  flex: 1;
  overflow: auto;
  font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
  font-size: 12.5px;
  line-height: 1.6;
}

.unified-diff-table {
  width: 100%;
  border-collapse: collapse;
}

.unified-row td {
  padding: 1px 6px;
  white-space: pre-wrap;
  word-break: break-all;
}

.line-sign {
  width: 20px;
  text-align: center;
  user-select: none;
  font-weight: bold;
}

.unified-added {
  background: rgba(34, 197, 94, 0.12);
  color: #14532d;
}

.unified-added .line-sign { color: #16a34a; }

.unified-deleted {
  background: rgba(239, 68, 68, 0.12);
  color: #991b1b;
}

.unified-deleted .line-sign { color: #dc2626; }

html.dark .unified-added,
html[data-color-mode="dark"] .unified-added {
  background: rgba(34, 197, 94, 0.2);
  color: #86efac;
}

html.dark .unified-deleted,
html[data-color-mode="dark"] .unified-deleted {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

/* ── 3. Plain Preview View ── */
.diff-preview-container {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 20px 24px;
}

.preview-text-scroll {
  height: 100%;
}

.preview-raw-content {
  margin: 0;
  font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-main, #1e293b);
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 980px) {
  .history-modal-mask {
    padding: 12px;
  }

  .history-header {
    flex-wrap: wrap;
    gap: 10px 14px;
  }

  .header-left {
    flex-basis: calc(100% - 1px);
  }

  .view-mode-tabs {
    margin-left: 44px;
  }

  .history-body {
    grid-template-columns: 240px minmax(0, 1fr);
  }
}

@media (max-width: 680px) {
  .history-modal-mask {
    padding: 0;
  }

  .history-modal-container {
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-height: 100vh;
    max-height: 100dvh;
    border-radius: 0;
    background: #F2F5F8;
    border: none;
  }

  html.dark .history-modal-container,
  html[data-color-mode="dark"] .history-modal-container {
    background: #141821;
  }

  .history-header {
    padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px;
    gap: 8px;
    background: rgba(255, 255, 255, 0.9);
    -webkit-backdrop-filter: blur(22px) saturate(160%);
    backdrop-filter: blur(22px) saturate(160%);
    border-bottom-color: rgba(15, 23, 42, 0.07);
  }

  html.dark .history-header,
  html[data-color-mode="dark"] .history-header {
    background: rgba(22, 27, 36, 0.92);
    border-bottom-color: rgba(255, 255, 255, 0.08);
  }

  .header-icon-box {
    width: 30px;
    height: 30px;
    border-radius: 8px;
  }

  .modal-title {
    font-size: 14.5px;
    color: #0F172A;
  }

  html.dark .modal-title,
  html[data-color-mode="dark"] .modal-title {
    color: #F4F6F9;
  }

  .modal-subtitle {
    font-size: 11px;
    flex-wrap: wrap;
    gap: 4px 6px;
  }

  .doc-name-inline {
    max-width: calc(100vw - 90px);
  }

  .subtitle-sep,
  .subtitle-desc {
    display: none;
  }

  .view-mode-tabs {
    margin-left: 0;
    border-radius: 9px;
    background: rgba(15, 23, 42, 0.055);
  }

  html.dark .view-mode-tabs,
  html[data-color-mode="dark"] .view-mode-tabs {
    background: rgba(255, 255, 255, 0.08);
  }

  .mode-tab-btn {
    padding: 6px 10px;
    font-size: 11.5px;
    border-radius: 7px;
  }

  .btn-create-snap span {
    display: none;
  }

  .history-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }

  .history-sidebar {
    border-right: 0;
    border-bottom: 1px solid rgba(24, 24, 27, 0.08);
    max-height: 28dvh;
    background: #f6f7fa;
  }

  html.dark .history-sidebar,
  html[data-color-mode="dark"] .history-sidebar {
    background: #171b24;
    border-bottom-color: rgba(255, 255, 255, 0.08);
  }

  .sidebar-top {
    padding: 8px 12px;
  }

  .timeline-list {
    padding: 6px 10px;
    flex: 0 1 auto;
  }

  .timeline-card {
    padding: 8px 10px;
    border-radius: 10px;
  }

  .timeline-card.is-active {
    border-color: rgba(24, 24, 27, 0.16);
    background: #ffffff;
  }

  html.dark .timeline-card.is-active,
  html[data-color-mode="dark"] .timeline-card.is-active {
    border-color: rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.09);
  }

  .sidebar-footer {
    padding: 6px 12px;
  }

  .diff-control-bar {
    align-items: flex-start;
    flex-wrap: wrap;
    padding: 8px 12px;
  }

  .diff-summary-left {
    gap: 6px;
  }

  .summary-time {
    display: none;
  }

  .diff-actions-right {
    width: 100%;
    justify-content: flex-end;
  }

  .split-col-header {
    padding: 6px 8px;
    font-size: 10px;
  }
}
</style>
