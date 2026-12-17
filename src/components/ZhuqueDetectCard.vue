<script setup>
import { ref, computed } from 'vue';
import {
  ScanSearch,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  History,
  Minimize2,
  X
} from '@lucide/vue';
import {
  ZHUQUE_CATEGORY_META,
  buildDonutChartArcs,
  filterZhuqueSegments,
  computeZhuqueAiDelta,
  formatZhuqueHistoryTime
} from '../utils/zhuqueDetect';

const props = defineProps({
  result: {
    type: Object,
    required: true
  },
  filter: {
    type: String,
    default: 'all'
  },
  activeSegmentId: {
    type: String,
    default: ''
  },
  loading: {
    type: Boolean,
    default: false
  },
  history: {
    type: Array,
    default: () => []
  },
  minimapVisible: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits([
  'update:filter',
  'select-segment',
  'prev-segment',
  'next-segment',
  'redetect',
  'collapse',
  'clear',
  'clear-history'
]);

const activeDrawer = ref(null);

const donutArcs = computed(() => buildDonutChartArcs(props.result?.ratios, 42));

const visibleSegments = computed(() =>
  filterZhuqueSegments(props.result?.segments || [], props.filter)
);

const historyEntries = computed(() => (Array.isArray(props.history) ? props.history : []));

const latestAiDelta = computed(() => computeZhuqueAiDelta(historyEntries.value));

const latestDeltaBadge = computed(() => {
  const delta = latestAiDelta.value;
  if (delta === null || Math.abs(delta) < 0.05) return null;
  const arrow = delta < 0 ? '↓' : '↑';
  return {
    text: `${arrow}${Math.abs(delta).toFixed(1)}%`,
    tone: delta < 0 ? 'is-improved' : 'is-worsened',
    title: `较上次 AI 特征${delta < 0 ? '下降' : '上升'} ${Math.abs(delta).toFixed(1)}%`
  };
});

const navSegments = computed(() => {
  const segs = visibleSegments.value;
  if (props.filter === 'all') {
    const risk = segs.filter((s) => s.category === 'ai' || s.category === 'suspected');
    return risk.length > 0 ? risk : segs;
  }
  return segs;
});

const activeNavIndex = computed(() => {
  if (!props.activeSegmentId) return -1;
  return navSegments.value.findIndex((s) => s.id === props.activeSegmentId);
});

const aiPercentShort = computed(() => {
  const val = Number(props.result?.ratios?.ai ?? 0);
  return `${val.toFixed(1)}%`;
});

const showFooter = computed(() => visibleSegments.value.length > 0 || historyEntries.value.length > 0);

function toggleDrawer(kind) {
  activeDrawer.value = activeDrawer.value === kind ? null : kind;
}

function toggleCategoryFilter(category) {
  emit('update:filter', props.filter === category ? 'all' : category);
}

function toggleRiskOnly() {
  emit('update:filter', props.filter === 'risk' ? 'all' : 'risk');
}

function getCategoryMeta(category) {
  return ZHUQUE_CATEGORY_META[category] || ZHUQUE_CATEGORY_META.human;
}

function truncateExcerpt(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
}

function formatShortPct(val) {
  const n = Number(val);
  return Number.isFinite(n) ? `${Math.max(0, Math.min(100, n)).toFixed(1)}%` : '0.0%';
}

function getHistoryRowDelta(index) {
  const list = historyEntries.value;
  if (index < 0 || index + 1 >= list.length) return null;
  const cur = Number(list[index]?.ratios?.ai ?? 0);
  const prev = Number(list[index + 1]?.ratios?.ai ?? 0);
  if (!Number.isFinite(cur) || !Number.isFinite(prev)) return null;
  const diff = Math.round((cur - prev) * 10) / 10;
  if (Math.abs(diff) < 0.05) return null;
  return {
    text: `${diff < 0 ? '↓' : '↑'}${Math.abs(diff).toFixed(1)}%`,
    tone: diff < 0 ? 'is-improved' : 'is-worsened'
  };
}
</script>

<template>
  <aside
    class="zhuque-floating-card"
    :class="{ 'has-minimap': minimapVisible }"
    role="region"
    aria-label="朱雀 AI 检测结果"
    @click.stop
  >
    <div class="zhuque-card-header">
      <div class="zhuque-card-title-group">
        <ScanSearch :size="14" class="zhuque-title-icon" aria-hidden="true" />
        <span class="zhuque-card-title">朱雀 AI 检测</span>
      </div>
      <div class="zhuque-card-header-actions">
        <button
          type="button"
          class="zhuque-icon-btn"
          title="重新检测"
          aria-label="重新检测"
          :disabled="loading"
          @click="emit('redetect')"
        >
          <RefreshCw :size="13" :class="{ 'is-spinning': loading }" />
        </button>
        <button
          type="button"
          class="zhuque-icon-btn"
          title="收起浮窗"
          aria-label="收起浮窗"
          @click="emit('collapse')"
        >
          <Minimize2 :size="13" />
        </button>
        <button
          type="button"
          class="zhuque-icon-btn"
          title="清除标注并关闭"
          aria-label="清除标注并关闭"
          @click="emit('clear')"
        >
          <X :size="13.5" />
        </button>
      </div>
    </div>

    <!-- 3-color Donut Chart -->
    <div class="zhuque-donut-section">
      <div class="zhuque-donut-wrap">
        <svg class="zhuque-donut-svg" viewBox="0 0 120 120" aria-hidden="true">
          <circle
            class="zhuque-donut-track"
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke-width="17"
          />
          <circle
            v-for="arc in donutArcs"
            :key="arc.category"
            class="zhuque-donut-arc"
            :class="{
              'is-dimmed':
                (filter !== 'all' && filter !== 'risk' && filter !== arc.category) ||
                (filter === 'risk' && arc.category === 'human')
            }"
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke-width="17"
            :stroke="arc.color"
            :stroke-dasharray="arc.dashArray"
            :stroke-dashoffset="arc.dashOffset"
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div class="zhuque-donut-center">
          <span class="zhuque-donut-value">{{ aiPercentShort }}</span>
          <span class="zhuque-donut-sub">AI特征</span>
        </div>
      </div>

      <div class="zhuque-legend-list" role="group" aria-label="按类型筛选标注">
        <button
          v-for="arc in donutArcs"
          :key="arc.category"
          type="button"
          class="zhuque-legend-item"
          :class="{
            'is-active': filter === arc.category,
            'is-dimmed':
              (filter !== 'all' && filter !== 'risk' && filter !== arc.category) ||
              (filter === 'risk' && arc.category === 'human')
          }"
          :title="`点击仅高亮${arc.label}`"
          @click="toggleCategoryFilter(arc.category)"
        >
          <span class="zhuque-legend-swatch" :style="{ backgroundColor: arc.color }"></span>
          <span class="zhuque-legend-name">{{ arc.label }}</span>
          <span class="zhuque-legend-pct">{{ arc.percentText }}</span>
        </button>
      </div>
    </div>

    <!-- Filter & Segment Jump Controls -->
    <div class="zhuque-control-bar">
      <button
        type="button"
        class="zhuque-risk-toggle"
        :class="{ 'is-active': filter === 'risk' }"
        @click="toggleRiskOnly"
      >
        仅标需修改
      </button>

      <div class="zhuque-nav-group" v-if="navSegments.length > 0">
        <span class="zhuque-nav-counter">
          {{ activeNavIndex >= 0 ? activeNavIndex + 1 : 0 }}/{{ navSegments.length }}
        </span>
        <button
          type="button"
          class="zhuque-nav-btn"
          title="上一处"
          aria-label="跳转到上一处标注"
          @click="emit('prev-segment')"
        >
          <ChevronLeft :size="13" />
        </button>
        <button
          type="button"
          class="zhuque-nav-btn"
          title="下一处"
          aria-label="跳转到下一处标注"
          @click="emit('next-segment')"
        >
          <ChevronRight :size="13" />
        </button>
      </div>
      <span v-else class="zhuque-nav-empty">无匹配段落</span>
    </div>

    <!-- Compact Dual Footer Bar: Segment Details & Per-Doc Detection History (zero extra height when collapsed) -->
    <div class="zhuque-segments-footer" v-if="showFooter">
      <div class="zhuque-footer-tabs">
        <button
          v-if="visibleSegments.length > 0"
          type="button"
          class="zhuque-footer-tab"
          :class="{ 'is-open': activeDrawer === 'segments' }"
          :aria-expanded="activeDrawer === 'segments'"
          @click="toggleDrawer('segments')"
        >
          <span class="zhuque-footer-tab-label">分段明细（{{ visibleSegments.length }}）</span>
          <ChevronUp v-if="activeDrawer === 'segments'" :size="12.5" class="zhuque-footer-chevron" />
          <ChevronDown v-else :size="12.5" class="zhuque-footer-chevron" />
        </button>

        <span
          v-if="visibleSegments.length > 0 && historyEntries.length > 0"
          class="zhuque-footer-divider"
          aria-hidden="true"
        ></span>

        <button
          v-if="historyEntries.length > 0"
          type="button"
          class="zhuque-footer-tab zhuque-history-tab"
          :class="{ 'is-open': activeDrawer === 'history' }"
          :aria-expanded="activeDrawer === 'history'"
          :title="latestDeltaBadge ? latestDeltaBadge.title : '查看本文档历史检测指标'"
          @click="toggleDrawer('history')"
        >
          <History :size="11.5" class="zhuque-history-icon" aria-hidden="true" />
          <span class="zhuque-footer-tab-label">历史（{{ historyEntries.length }}）</span>
          <span
            v-if="latestDeltaBadge"
            class="zhuque-delta-tag"
            :class="latestDeltaBadge.tone"
          >
            {{ latestDeltaBadge.text }}
          </span>
          <ChevronUp v-if="activeDrawer === 'history'" :size="12.5" class="zhuque-footer-chevron" />
          <ChevronDown v-else :size="12.5" class="zhuque-footer-chevron" />
        </button>
      </div>

      <!-- Segments Drawer -->
      <div v-if="activeDrawer === 'segments' && visibleSegments.length > 0" class="zhuque-segment-list">
        <button
          v-for="seg in visibleSegments"
          :key="seg.id"
          type="button"
          class="zhuque-segment-row"
          :class="{ 'is-selected': seg.id === activeSegmentId }"
          @click="emit('select-segment', seg)"
        >
          <span
            class="zhuque-segment-dot"
            :style="{ backgroundColor: getCategoryMeta(seg.category).color }"
          ></span>
          <span class="zhuque-segment-text">{{ truncateExcerpt(seg.text) }}</span>
          <span class="zhuque-segment-tag">{{ getCategoryMeta(seg.category).shortLabel }}</span>
        </button>
      </div>

      <!-- History Drawer -->
      <div v-else-if="activeDrawer === 'history' && historyEntries.length > 0" class="zhuque-history-panel">
        <div class="zhuque-history-list">
          <div
            v-for="(entry, idx) in historyEntries"
            :key="entry.id"
            class="zhuque-history-row"
            :class="{ 'is-latest': idx === 0 }"
          >
            <div class="zhuque-history-row-top">
              <span class="zhuque-history-time">{{ formatZhuqueHistoryTime(entry.detectedAt) }}</span>
              <span class="zhuque-history-ai">
                AI {{ formatShortPct(entry.ratios?.ai) }}
                <span
                  v-if="getHistoryRowDelta(idx)"
                  class="zhuque-delta-tag"
                  :class="getHistoryRowDelta(idx).tone"
                >
                  {{ getHistoryRowDelta(idx).text }}
                </span>
              </span>
              <span class="zhuque-history-sub">
                疑 {{ formatShortPct(entry.ratios?.suspected) }} · 人 {{ formatShortPct(entry.ratios?.human) }}
              </span>
            </div>
            <div class="zhuque-history-bar" aria-hidden="true">
              <span
                class="zhuque-history-bar-seg is-human"
                :style="{ width: `${Math.max(0, Number(entry.ratios?.human || 0))}%` }"
              ></span>
              <span
                class="zhuque-history-bar-seg is-suspected"
                :style="{ width: `${Math.max(0, Number(entry.ratios?.suspected || 0))}%` }"
              ></span>
              <span
                class="zhuque-history-bar-seg is-ai"
                :style="{ width: `${Math.max(0, Number(entry.ratios?.ai || 0))}%` }"
              ></span>
            </div>
          </div>
        </div>
        <div class="zhuque-history-footer">
          <span class="zhuque-history-cap">近 {{ historyEntries.length }} 次检测</span>
          <button
            type="button"
            class="zhuque-history-clear-btn"
            @click="emit('clear-history')"
          >
            清空
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.zhuque-floating-card {
  position: absolute;
  top: 12px;
  right: 20px;
  z-index: 28;
  display: flex;
  flex-direction: column;
  width: min(296px, calc(100% - 28px));
  max-height: calc(100% - 54px);
  container-type: inline-size;
  border-radius: 12px;
  background: var(--bg-card, #ffffff);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.1));
  box-shadow:
    0 12px 32px -8px rgba(15, 23, 42, 0.14),
    0 2px 6px rgba(15, 23, 42, 0.05);
  color: var(--text-main);
  overflow: hidden;
  user-select: none;
  box-sizing: border-box;
  transition: right 0.2s ease;
}

.zhuque-floating-card.has-minimap {
  right: 96px;
}

html.dark .zhuque-floating-card,
html[data-color-mode="dark"] .zhuque-floating-card {
  background: var(--bg-popover, #2e2e2b);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  box-shadow:
    0 16px 38px -10px rgba(0, 0, 0, 0.50),
    0 2px 8px rgba(0, 0, 0, 0.28);
}

.zhuque-card-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-card-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.zhuque-title-icon {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.zhuque-card-title {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zhuque-card-header-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.zhuque-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.zhuque-icon-btn:hover:not(:disabled) {
  background: var(--sidebar-hover, rgba(15, 23, 42, 0.06));
  color: var(--text-main);
}

.zhuque-icon-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.is-spinning {
  animation: zhuque-spin 0.85s linear infinite;
}

@keyframes zhuque-spin {
  to {
    transform: rotate(360deg);
  }
}

.zhuque-donut-section {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 12px 10px;
}

.zhuque-donut-wrap {
  position: relative;
  width: 88px;
  height: 88px;
  flex-shrink: 0;
}

.zhuque-donut-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.zhuque-donut-track {
  stroke: var(--bg-app, #f1f5f9);
}

html.dark .zhuque-donut-track,
html[data-color-mode="dark"] .zhuque-donut-track {
  stroke: rgba(255, 255, 255, 0.07);
}

.zhuque-donut-arc {
  transition: opacity 0.18s ease, stroke-dasharray 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.zhuque-donut-arc.is-dimmed {
  opacity: 0.26;
}

.zhuque-donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.zhuque-donut-value {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);
}

.zhuque-donut-sub {
  margin-top: 2px;
  font-size: 10px;
  color: var(--text-muted);
}

.zhuque-legend-list {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.zhuque-legend-item {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  min-width: 0;
  padding: 4px 7px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-main);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}

.zhuque-legend-item:hover {
  background: var(--sidebar-hover, rgba(15, 23, 42, 0.05));
}

.zhuque-legend-item.is-active {
  background: var(--bg-app, #f4f5f7);
  border-color: var(--border-color);
  font-weight: 600;
}

.zhuque-legend-item.is-dimmed {
  opacity: 0.45;
}

.zhuque-legend-swatch {
  width: 12px;
  height: 8px;
  border-radius: 2.5px;
  flex-shrink: 0;
}

.zhuque-legend-name {
  flex: 1;
  min-width: 0;
  text-align: left;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zhuque-legend-item.is-active .zhuque-legend-name {
  color: var(--text-main);
}

.zhuque-legend-pct {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  font-size: 11.5px;
  color: var(--text-main);
  white-space: nowrap;
}

.zhuque-control-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 8px 12px 10px;
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-risk-toggle {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.zhuque-risk-toggle:hover {
  color: var(--text-main);
  background: var(--sidebar-hover);
}

.zhuque-risk-toggle.is-active {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border-color: var(--btn-primary-border);
}

.zhuque-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.zhuque-nav-counter {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  margin-right: 2px;
  white-space: nowrap;
}

.zhuque-nav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.zhuque-nav-btn:hover {
  background: var(--sidebar-hover);
  color: var(--text-main);
}

.zhuque-nav-empty {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
}

.zhuque-segments-footer {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 0 1 auto;
  overflow: hidden;
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-footer-tabs {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  min-height: 32px;
}

.zhuque-footer-tab {
  flex: 1 1 auto;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 32px;
  padding: 0 9px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.zhuque-footer-tab:hover {
  color: var(--text-main);
  background: var(--sidebar-hover);
}

.zhuque-footer-tab.is-open {
  color: var(--text-main);
  background: var(--sidebar-hover);
}

.zhuque-footer-tab-label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.zhuque-footer-chevron {
  flex-shrink: 0;
  opacity: 0.72;
}

.zhuque-history-icon {
  flex-shrink: 0;
  opacity: 0.85;
}

.zhuque-footer-divider {
  width: 1px;
  height: 14px;
  background: var(--border-subtle, rgba(15, 23, 42, 0.08));
  flex-shrink: 0;
}

.zhuque-delta-tag {
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: -0.01em;
}

.zhuque-delta-tag.is-improved {
  color: #16a34a;
}

.zhuque-delta-tag.is-worsened {
  color: #dc2626;
}

html.dark .zhuque-delta-tag.is-improved,
html[data-color-mode="dark"] .zhuque-delta-tag.is-improved {
  color: #6ee7b7;
}

html.dark .zhuque-delta-tag.is-worsened,
html[data-color-mode="dark"] .zhuque-delta-tag.is-worsened {
  color: #fca5a5;
}

.zhuque-segment-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: min(192px, 32vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 6px 6px;
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.zhuque-segment-row {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 5px 7px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.zhuque-segment-row:hover {
  background: var(--sidebar-hover);
  color: var(--text-main);
}

.zhuque-segment-row.is-selected {
  background: var(--sidebar-selected);
  color: var(--text-main);
  font-weight: 500;
}

.zhuque-segment-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.zhuque-segment-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.zhuque-segment-tag {
  flex-shrink: 0;
  font-size: 10.5px;
  color: var(--text-muted);
  white-space: nowrap;
}

/* ── Compact Per-Document Detection History Panel ── */
.zhuque-history-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-history-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: min(176px, 30vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 5px 8px 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.zhuque-history-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px 7px;
  border-radius: 7px;
  background: transparent;
  transition: background-color 0.14s ease;
}

.zhuque-history-row:hover {
  background: var(--sidebar-hover);
}

.zhuque-history-row.is-latest {
  background: var(--sidebar-hover);
}

.zhuque-history-row-top {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

.zhuque-history-time {
  flex-shrink: 0;
  font-size: 10.5px;
  color: var(--text-muted);
}

.zhuque-history-ai {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
}

.zhuque-history-sub {
  margin-left: auto;
  font-size: 10px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zhuque-history-bar {
  display: flex;
  width: 100%;
  height: 3px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(128, 128, 128, 0.14);
}

.zhuque-history-bar-seg {
  display: block;
  height: 100%;
}

.zhuque-history-bar-seg.is-human {
  background: #BFE3B4;
}

.zhuque-history-bar-seg.is-suspected {
  background: #F5D8A9;
}

.zhuque-history-bar-seg.is-ai {
  background: #F8C4C4;
}

.zhuque-history-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px 6px;
  font-size: 10.5px;
  color: var(--text-muted);
}

.zhuque-history-clear-btn {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 10.5px;
  padding: 2px 5px;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.14s ease, background-color 0.14s ease;
}

.zhuque-history-clear-btn:hover {
  color: var(--text-main);
  background: var(--sidebar-hover);
}

/* ── Container Queries: adapt smoothly when editor pane is narrowed (split / theme panel / zoom) ── */
@container (max-width: 274px) {
  .zhuque-card-header {
    padding: 8px 10px 7px;
  }

  .zhuque-card-title {
    font-size: 12px;
  }

  .zhuque-donut-section {
    gap: 9px;
    padding: 9px 10px 8px;
  }

  .zhuque-donut-wrap {
    width: 74px;
    height: 74px;
  }

  .zhuque-donut-value {
    font-size: 12.5px;
  }

  .zhuque-donut-sub {
    font-size: 9.5px;
  }

  .zhuque-legend-item {
    gap: 5px;
    padding: 3px 5px;
    font-size: 11.5px;
  }

  .zhuque-legend-swatch {
    width: 10px;
    height: 7px;
  }

  .zhuque-legend-pct {
    font-size: 11px;
  }

  .zhuque-control-bar {
    padding: 7px 10px 8px;
  }

  .zhuque-risk-toggle {
    height: 24px;
    padding: 0 7px;
    font-size: 11px;
  }

  .zhuque-footer-tab {
    padding: 0 6px;
    font-size: 11px;
  }

  .zhuque-history-sub {
    display: none;
  }
}

@container (max-width: 226px) {
  .zhuque-donut-section {
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 8px 9px;
  }

  .zhuque-donut-wrap {
    width: 68px;
    height: 68px;
  }

  .zhuque-legend-list {
    width: 100%;
  }

  .zhuque-control-bar {
    justify-content: space-between;
  }
}

/* ── Wide / 2K / 4K Displays ── */
@media (min-width: 1680px) {
  .zhuque-floating-card {
    top: 16px;
    right: 24px;
    width: min(316px, calc(100% - 36px));
    max-height: calc(100% - 64px);
  }

  .zhuque-floating-card.has-minimap {
    right: 100px;
  }

  .zhuque-donut-wrap {
    width: 94px;
    height: 94px;
  }
}

/* ── Compact Laptop / Narrow Desktop ── */
@media (max-width: 1280px) {
  .zhuque-floating-card {
    top: 10px;
    right: 14px;
    width: min(276px, calc(100% - 22px));
    max-height: calc(100% - 48px);
  }

  .zhuque-floating-card.has-minimap {
    right: 94px;
  }
}

@media (max-width: 1023px) {
  .zhuque-floating-card.has-minimap {
    right: 82px;
  }
}

/* ── Short Viewport Heights (720p / Split Horizontal / Landscape) ── */
@media (max-height: 700px) {
  .zhuque-card-header {
    padding: 7px 10px 6px;
  }

  .zhuque-donut-section {
    padding: 8px 10px 7px;
    gap: 10px;
  }

  .zhuque-donut-wrap {
    width: 74px;
    height: 74px;
  }

  .zhuque-donut-value {
    font-size: 13px;
  }

  .zhuque-control-bar {
    padding: 6px 10px 7px;
  }

  .zhuque-segment-list,
  .zhuque-history-list {
    max-height: min(130px, 24vh);
  }
}

@media (max-height: 520px) {
  .zhuque-floating-card {
    overflow-y: auto;
    overscroll-behavior: contain;
    max-height: calc(100% - 40px);
  }

  .zhuque-donut-wrap {
    width: 64px;
    height: 64px;
  }
}

/* ── Tablet & Mobile: dock cleanly above the editor footer so top writing area stays clear ── */
@media (max-width: 768px) {
  .zhuque-floating-card,
  .zhuque-floating-card.has-minimap {
    top: auto;
    left: 10px;
    right: 10px;
    bottom: calc(46px + env(safe-area-inset-bottom, 0px));
    width: auto;
    max-width: 440px;
    margin-left: auto;
    max-height: min(52dvh, calc(100% - 58px));
    border-radius: 14px;
  }

  .zhuque-icon-btn,
  .zhuque-nav-btn {
    width: 28px;
    height: 28px;
  }

  .zhuque-risk-toggle {
    height: 28px;
    padding: 0 10px;
    font-size: 12px;
  }

  .zhuque-segment-row {
    padding: 7px 8px;
    font-size: 12px;
  }

  .zhuque-segment-list,
  .zhuque-history-list {
    max-height: min(176px, 26dvh);
  }
}

@media (max-width: 400px) {
  .zhuque-floating-card {
    left: 8px;
    right: 8px;
    bottom: calc(44px + env(safe-area-inset-bottom, 0px));
  }

  .zhuque-donut-section {
    gap: 10px;
    padding: 10px;
  }

  .zhuque-donut-wrap {
    width: 78px;
    height: 78px;
  }
}
</style>
