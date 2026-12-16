<script setup>
import { ref, computed } from 'vue';
import {
  ScanSearch,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Minimize2,
  X
} from '@lucide/vue';
import {
  ZHUQUE_CATEGORY_META,
  buildDonutChartArcs,
  filterZhuqueSegments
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
  }
});

const emit = defineEmits([
  'update:filter',
  'select-segment',
  'prev-segment',
  'next-segment',
  'redetect',
  'collapse',
  'clear'
]);

const listExpanded = ref(false);

const donutArcs = computed(() => buildDonutChartArcs(props.result?.ratios, 42));

const visibleSegments = computed(() =>
  filterZhuqueSegments(props.result?.segments || [], props.filter)
);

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
</script>

<template>
  <aside
    class="zhuque-floating-card"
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

    <!-- Expandable Segment List -->
    <div class="zhuque-segments-footer" v-if="visibleSegments.length > 0">
      <button
        type="button"
        class="zhuque-segments-toggle"
        @click="listExpanded = !listExpanded"
      >
        <span>分段明细（{{ visibleSegments.length }}）</span>
        <ChevronUp v-if="listExpanded" :size="13" />
        <ChevronDown v-else :size="13" />
      </button>

      <div v-if="listExpanded" class="zhuque-segment-list">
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
    </div>
  </aside>
</template>

<style scoped>
.zhuque-floating-card {
  position: absolute;
  top: 14px;
  right: 16px;
  z-index: 28;
  width: 284px;
  max-width: calc(100% - 28px);
  border-radius: 12px;
  background: var(--bg-card, #ffffff);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.1));
  box-shadow:
    0 12px 32px -8px rgba(15, 23, 42, 0.14),
    0 2px 6px rgba(15, 23, 42, 0.05);
  color: var(--text-main);
  overflow: hidden;
  user-select: none;
}

html.dark .zhuque-floating-card,
html[data-color-mode="dark"] .zhuque-floating-card {
  background: #262624;
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow:
    0 16px 38px -10px rgba(0, 0, 0, 0.56),
    0 2px 8px rgba(0, 0, 0, 0.32);
}

.zhuque-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-card-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.zhuque-title-icon {
  color: var(--text-secondary);
}

.zhuque-card-title {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-main);
}

.zhuque-card-header-actions {
  display: flex;
  align-items: center;
  gap: 2px;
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
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 12px 10px;
}

.zhuque-donut-wrap {
  position: relative;
  width: 92px;
  height: 92px;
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
  stroke: rgba(255, 255, 255, 0.06);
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
  gap: 5px;
}

.zhuque-legend-item {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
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
  text-align: left;
  color: var(--text-secondary);
  white-space: nowrap;
}

.zhuque-legend-item.is-active .zhuque-legend-name {
  color: var(--text-main);
}

.zhuque-legend-pct {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  font-size: 11.5px;
  color: var(--text-main);
}

.zhuque-control-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
}

.zhuque-nav-counter {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  margin-right: 2px;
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
}

.zhuque-segments-footer {
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.zhuque-segments-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 7px 12px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.zhuque-segments-toggle:hover {
  color: var(--text-main);
  background: var(--sidebar-hover);
}

.zhuque-segment-list {
  max-height: 164px;
  overflow-y: auto;
  padding: 0 6px 6px;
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
}
</style>
