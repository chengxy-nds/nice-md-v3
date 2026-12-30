<script setup>
import { ref, watch, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import {
  X,
  RotateCcw,
  Check,
  Layers,
  Pencil,
  ChevronDown,
  Upload,
  Image as ImageIcon,
  Undo2,
  Redo2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  PanelRightClose
} from '@lucide/vue';
import { themes, getThemeDefaultStyles, getThemeSavedStyles, isBuiltInTheme } from '../utils/themePresets';
import { allMaterialTemplatesMap, getMaterialTemplatesForKey, normalizeBackgroundTemplateId } from '../utils/materialTemplates';
import {
  INSPECTOR_GROUPS,
  DEFAULT_EXPANDED_BY_GROUP,
  normalizeInspectorTargetKey,
  resolveGroupForElement,
  selectElementsForGroup,
  getElementDisplayName,
  toggleAccordionSection,
  openAccordionSection
} from '../utils/themeInspectorGroups';
import {
  CSS_ANCHOR_DEFS,
  hasCssAnchorRule,
  findCssAnchorMatch,
  resolveCssAnchorForInspectKey,
  resolveActiveCssAnchorKey
} from '../utils/cssAnchorHelper';
import {
  getWidgetSchema,
  getWidgetEditableKeys,
  sanitizeWidgetImageUrl
} from '../utils/widgetSchema';
import {
  openWidgetImagePicker,
  processWidgetImageFile
} from '../utils/widgetImageUpload';
import {
  extractThemePaletteSwatches,
  countModifiedStyleItems,
  createThemeHistoryManager
} from '../utils/themeInspectorHelpers';
import MaterialPopup from './MaterialPopup.vue';
import ThemeColorField from './ThemeColorField.vue';
import ThemeUnitField from './ThemeUnitField.vue';
import ThemeComboField from './ThemeComboField.vue';
import { codeThemes } from '../utils/codeThemes';

const IMG_SHADOW_OPTIONS = [
  { label: '无', value: 'none' },
  { label: '浅阴影', value: '0 4px 12px rgba(0,0,0,0.08)' },
  { label: '卡片', value: '0 8px 24px rgba(0,0,0,0.15)' },
  { label: '悬浮', value: '0 12px 32px rgba(0,0,0,0.22)' },
  { label: '细描边', value: '0 0 0 1px rgba(0,0,0,0.08)' }
];

const IMG_BORDER_OPTIONS = [
  { label: '无', value: 'none' },
  { label: '细灰 1px', value: '1px solid #e1e4e8' },
  { label: '主题色 2px', value: '2px solid var(--accent-color, #2775b6)' },
  { label: '白框 4px', value: '4px solid #ffffff' },
  { label: '虚线 2px', value: '2px dashed #cccccc' }
];
import { EditorView, basicSetup } from 'codemirror';
import { css } from '@codemirror/lang-css';
import { Compartment } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { createCssColorGutterExtension } from '../utils/cssColorGutter';
import {
  countDocImageOverrides,
  hasImageOverride,
  mergeImageStyle,
  removeSingleImageOverride,
  setSingleImageStyleProp
} from '../utils/imageOverrides';

const props = defineProps({
  modelValue: { type: Object, default: () => ({}) },
  imageOverrides: { type: Object, default: () => ({}) },
  selectedImageTarget: { type: Object, default: null },
  themeId: { type: String, default: 'raw-markdown' },
  themeName: { type: String, default: '' },
  codeThemeId: { type: String, default: 'atom-one-dark' },
  activeInspectKey: { type: String, default: '' },
  open: { type: Boolean, default: false },
  embedded: { type: Boolean, default: false }
});

const emit = defineEmits([
  'update:modelValue',
  'update:imageOverrides',
  'update:codeThemeId',
  'update:open',
  'save-custom-styles',
  'save-theme',
  'save-custom-theme',
  'rename-custom-theme',
  'section-focus',
  'close'
]);

const isCustomTheme = computed(() => !isBuiltInTheme(props.themeId));
const savedCustomThemeName = ref('');
const customThemeNameDraft = ref('');
const isEditingThemeName = ref(false);
const themeNameInputRef = ref(null);
const isThemeNameDirty = computed(() => {
  if (!isCustomTheme.value) return false;
  const trimmed = customThemeNameDraft.value.trim();
  return trimmed.length > 0 && trimmed !== savedCustomThemeName.value.trim();
});

const displayThemeName = computed(() => {
  const customDraft = (customThemeNameDraft.value || savedCustomThemeName.value || '').trim();
  if (isCustomTheme.value && customDraft) return customDraft;
  if (props.themeName && props.themeName.trim()) return props.themeName.trim();
  const matched = themes.find(t => t.id === props.themeId);
  return matched?.name || '极简原稿';
});

function syncCustomThemeName(themeId = props.themeId) {
  isEditingThemeName.value = false;
  if (!isBuiltInTheme(themeId)) {
    const matched = themes.find(t => t.id === themeId);
    const resolved = (props.themeName || matched?.name || '').trim();
    savedCustomThemeName.value = resolved;
    customThemeNameDraft.value = resolved;
  } else {
    savedCustomThemeName.value = '';
    customThemeNameDraft.value = '';
  }
}

watch(
  () => props.themeName,
  (nextName) => {
    if (!isCustomTheme.value) return;
    const resolved = (nextName || '').trim();
    if (resolved && resolved !== savedCustomThemeName.value) {
      savedCustomThemeName.value = resolved;
      customThemeNameDraft.value = resolved;
    }
  }
);

function focusThemeNameInput() {
  isEditingThemeName.value = true;
  nextTick(() => {
    const el = themeNameInputRef.value;
    if (el) {
      el.focus();
      el.select();
    }
  });
}

function commitThemeNameRename(shouldBlur = false) {
  if (!isCustomTheme.value) {
    isEditingThemeName.value = false;
    return;
  }
  const trimmed = customThemeNameDraft.value.trim();
  if (!trimmed) {
    customThemeNameDraft.value = savedCustomThemeName.value;
    isEditingThemeName.value = false;
    if (shouldBlur) themeNameInputRef.value?.blur();
    return;
  }
  if (trimmed === savedCustomThemeName.value.trim()) {
    customThemeNameDraft.value = trimmed;
    isEditingThemeName.value = false;
    if (shouldBlur) themeNameInputRef.value?.blur();
    return;
  }
  savedCustomThemeName.value = trimmed;
  customThemeNameDraft.value = trimmed;
  isEditingThemeName.value = false;
  emit('rename-custom-theme', {
    themeId: props.themeId,
    name: trimmed
  });
  scheduleHistoryRecord();
  if (shouldBlur) themeNameInputRef.value?.blur();
}

function cancelThemeNameRename() {
  customThemeNameDraft.value = savedCustomThemeName.value;
  isEditingThemeName.value = false;
  themeNameInputRef.value?.blur();
}

// Tab Mode: 'form' (配置) | 'code' (CSS)
const activeTab = ref('form');
// Visual Inspector Category Group: 'base' | 'headings' | 'blocks' | 'inline' | 'widgets'
const activeGroup = ref('base');
const activeGroupIndex = computed(() => {
  const idx = INSPECTOR_GROUPS.findIndex((g) => g.id === activeGroup.value);
  return idx >= 0 ? idx : 0;
});
const expandedSections = ref(new Set(DEFAULT_EXPANDED_BY_GROUP.base));
const showMoreParagraph = ref(false);

function isSectionExpanded(key) {
  return expandedSections.value.has(key);
}

function toggleSection(key) {
  const opening = !expandedSections.value.has(key);
  expandedSections.value = toggleAccordionSection(expandedSections.value, key);
  if (opening) {
    emit('section-focus', key);
  }
}

function selectInspectorGroup(groupId) {
  activeGroup.value = groupId;
  const defaults = DEFAULT_EXPANDED_BY_GROUP[groupId] || [];
  expandedSections.value = openAccordionSection(defaults[0] || '');
  const focusKey = groupId === 'widgets' ? 'global-widgets' : (defaults[0] || '');
  if (focusKey) {
    emit('section-focus', focusKey);
  }
  nextTick(() => {
    if (customizerBodyRef.value) {
      customizerBodyRef.value.scrollTop = 0;
    }
  });
}

function sectionDisplayTitle(el) {
  return getElementDisplayName(el?.key, el?.label);
}

const FONT_SHORT_LABELS = {
  '山海经典': '山海经典',
  '现代黑体': '现代黑体',
  '微软雅黑': '微软雅黑',
  '典雅宋体': '典雅宋体',
  '温润楷体': '温润楷体',
  '优雅衬线': '优雅衬线'
};

function resolveShortFontName(fontFamily = '') {
  if (!fontFamily) return '默认字体';
  if (fontFamily.includes('PingFang SC') && fontFamily.includes('Hiragino Sans GB')) return '山海经典';
  if (fontFamily.includes('Inter')) return '现代黑体';
  if (fontFamily.includes('Microsoft YaHei')) return '微软雅黑';
  if (fontFamily.includes('Songti')) return '典雅宋体';
  if (fontFamily.includes('Kaiti')) return '温润楷体';
  if (fontFamily.includes('Georgia')) return '优雅衬线';
  return FONT_SHORT_LABELS[fontFamily] || '自定义字体';
}

function getSectionSwatch(key) {
  const s = getStyle(key);
  if (key === 'body') return s.backgroundColor || '';
  if (key === 'blockquote' || key === 'callout') return s.borderLeftColor || s.borderColor || s.backgroundColor || '';
  if (key === 'mark') return s.backgroundColor || '';
  if (key === 'inline-code') return getStyle('code').color || getStyle('code').backgroundColor || '';
  if (key === 'table') return s.headerBg || getStyle('th').backgroundColor || '';
  return s.color || '';
}

function getSectionSummary(key) {
  const s = getStyle(key);
  if (hasMaterialSupport(key) && s.materialTemplateId && s.materialTemplateId !== 'none') {
    return getMaterialTemplateName(s.materialTemplateId);
  }
  if (key === 'body') {
    return `${resolveShortFontName(s.fontFamily)} · ${s.padding || '5px'}`;
  }
  if (key === 'p') {
    return `${s.fontSize || defaultPFontSize.value} · ${s.lineHeight || '1.8'}`;
  }
  if (/^h[1-6]$/.test(key)) {
    const defaultSize = key === 'h1' ? '22px' : key === 'h2' ? '18px' : key === 'h3' ? '16px' : key === 'h4' ? '15px' : '14px';
    return `${s.fontSize || defaultSize}`;
  }
  if (key === 'code') {
    const ct = codeThemes.find(t => t.id === (s.codeThemeId || props.codeThemeId));
    return ct ? ct.name : (s.fontSize || '13px');
  }
  if (key === 'inline-code') {
    return getStyle('code').color || '';
  }
  if (key === 'img') {
    if (isEditingSingleImage.value) {
      return `图 #${selectedImageIndex.value + 1} · ${activeImgStyle.value.maxWidth}`;
    }
    const baseSummary = `${s.borderRadius || '8px'} · ${s.maxWidth || '100%'}`;
    const count = totalImageOverridesCount.value;
    return count > 0 ? `${baseSummary} · ${count}处单独` : baseSummary;
  }
  return s.fontSize || s.color || '';
}

const activeGroupElements = computed(() =>
  selectElementsForGroup(visibleElements.value, activeGroup.value)
);

const localStyles = ref({});
const rawCssText = ref('');
const saveToastVisible = ref(false);
const codemirrorContainerRef = ref(null);
let cmView = null;
let isUpdatingFromCodeMirror = false;

// Material Template Replacement Modal state & helpers
const materialModalOpen = ref(false);
const currentModalKey = ref('h1');

function hasMaterialSupport(key) {
  return ['body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'callout', 'hr', 'u', 'ul', 'ol', 'li', 'table', 'tables', 'header_widget', 'footer_widget'].includes(key);
}

function getMaterialTypeLabel(key) {
  const map = {
    body: '整体背景底纹',
    h1: 'H1 一级标题',
    h2: 'H2 二级标题',
    h3: 'H3 三级标题',
    h4: 'H4 四级标题',
    h5: 'H5 五级标题',
    h6: 'H6 六级标题',
    blockquote: '引用 / 引入',
    callout: '提示卡片容器',
    u: '下划线文本修饰',
    hr: '分割线',
    ul: '无序列表 (UL)',
    ol: '有序列表 (OL)',
    li: '列表项 (LI)',
    table: '表格 / 数据对照',
    tables: '表格 / 数据对照',
    header_widget: '文章头部导读挂件',
    footer_widget: '文末三连/作者名片'
  };
  return map[key] || '素材';
}

function openMaterialModal(key) {
  currentModalKey.value = key;
  materialModalOpen.value = true;
}

function selectMaterialTemplate(templateId) {
  const key = currentModalKey.value;
  if (key === 'header_widget') {
    updateGlobalWidget('headerWidgetId', templateId);
  } else if (key === 'footer_widget') {
    updateGlobalWidget('footerWidgetId', templateId);
  } else if (key === 'body') {
    updateStyle('body', 'backgroundTexture', templateId);
    updateStyle('body', 'materialTemplateId', templateId);
  } else if (key === 'table' || key === 'tables') {
    if (!localStyles.value) localStyles.value = {};
    if (!localStyles.value.table) localStyles.value.table = {};
    if (!localStyles.value.th) localStyles.value.th = {};
    if (!localStyles.value.td) localStyles.value.td = {};

    localStyles.value.table.materialTemplateId = templateId;
    const tablePresets = getTableMaterialPresets(templateId);
    if (tablePresets) {
      localStyles.value.table.materialTitle = tablePresets.materialTitle;
      localStyles.value.table.borderColor = tablePresets.borderColor;
      localStyles.value.th.backgroundColor = tablePresets.thBg;
      localStyles.value.th.color = tablePresets.thColor;
      localStyles.value.th.fontWeight = tablePresets.thFontWeight;
      localStyles.value.td.color = tablePresets.tdColor;
      localStyles.value.td.borderColor = tablePresets.borderColor;
    }
    syncFormToCssText(true);
    emitUpdate();
    scheduleHistoryRecord();
  } else if (key === 'blockquote') {
    updateStyle('blockquote', 'materialTemplateId', templateId);
    const bqPresets = {
      'quote-cyberpunk-neon': { backgroundColor: '#0f172a', borderLeftColor: '#00f0ff', color: '#e2e8f0' },
      'quote-fresh-green': { backgroundColor: '#f0fdf4', borderLeftColor: '#16a34a', color: '#15803d' },
      'quote-morandi-card': { backgroundColor: '#f4ede4', borderLeftColor: '#b89f88', color: '#4a3b32' },
      'quote-amber-sunset': { backgroundColor: '#fffbeb', borderLeftColor: '#f59e0b', color: '#78350f' },
      'quote-purple-dream': { backgroundColor: '#faf5ff', borderLeftColor: '#a855f7', color: '#581c87' },
      'quote-glass-modern': { backgroundColor: '#f8fafc', borderLeftColor: '#3b82f6', color: '#334155' },
      'quote-minimal-gray': { backgroundColor: '#f9fafb', borderLeftColor: '#6b7280', color: '#374151' }
    }[templateId];
    if (bqPresets) {
      if (bqPresets.backgroundColor) updateStyle('blockquote', 'backgroundColor', bqPresets.backgroundColor);
      if (bqPresets.borderLeftColor) updateStyle('blockquote', 'borderLeftColor', bqPresets.borderLeftColor);
      if (bqPresets.color) updateStyle('blockquote', 'color', bqPresets.color);
    }
  } else {
    updateStyle(key, 'materialTemplateId', templateId);
  }
  materialModalOpen.value = false;
}

function syncWidgetDirectivesInCss() {
  const gWidgets = localStyles.value?.globalWidgets || {};
  let cssText = rawCssText.value || localStyles.value?.customCss || '';
  if (!cssText.trim()) {
    syncFormToCssText(true);
    return;
  }

  cssText = cssText
    .replace(/\/\*\s*@header_widget:[^*]*\*\/\s*\n?/gi, '')
    .replace(/\/\*\s*@footer_widget:[^*]*\*\/\s*\n?/gi, '');

  const directiveLines = [];
  if (gWidgets.headerWidgetId && gWidgets.headerWidgetId !== 'none') {
    directiveLines.push(`/* @header_widget: ${gWidgets.headerWidgetId} */`);
  }
  if (gWidgets.footerWidgetId && gWidgets.footerWidgetId !== 'none') {
    directiveLines.push(`/* @footer_widget: ${gWidgets.footerWidgetId} */`);
  }

  if (directiveLines.length) {
    const codeAnchor = cssText.match(/\/\*\s*@code_theme:/i);
    if (codeAnchor && codeAnchor.index !== undefined) {
      cssText =
        cssText.slice(0, codeAnchor.index) +
        directiveLines.join('\n') +
        '\n' +
        cssText.slice(codeAnchor.index);
    } else {
      cssText = directiveLines.join('\n') + '\n\n' + cssText.trimStart();
    }
  }

  rawCssText.value = cssText;
  if (!localStyles.value) localStyles.value = {};
  localStyles.value.customCss = cssText;
  if (cmView && !isUpdatingFromCodeMirror) {
    const curDoc = cmView.state.doc.toString();
    if (curDoc !== cssText) {
      cmView.dispatch({
        changes: { from: 0, to: curDoc.length, insert: cssText }
      });
    }
  }
}

function updateGlobalWidget(prop, value) {
  if (!localStyles.value) localStyles.value = {};
  if (!localStyles.value.globalWidgets) {
    localStyles.value.globalWidgets = {};
  }
  if (value === undefined || value === null || value === '') {
    delete localStyles.value.globalWidgets[prop];
  } else {
    localStyles.value.globalWidgets[prop] = value;
  }
  if (prop === 'headerWidgetId' || prop === 'footerWidgetId') {
    if (value === 'none') {
      delete localStyles.value.globalWidgets[prop];
    }
    syncWidgetDirectivesInCss();
  }
  emitUpdate();
  scheduleHistoryRecord();
}

const activeHeaderWidgetId = computed(() => localStyles.value?.globalWidgets?.headerWidgetId || 'none');
const activeFooterWidgetId = computed(() => localStyles.value?.globalWidgets?.footerWidgetId || 'none');
const activeHeaderWidgetSchema = computed(() => getWidgetSchema(activeHeaderWidgetId.value));
const activeFooterWidgetSchema = computed(() => getWidgetSchema(activeFooterWidgetId.value));

const widgetImageUploadingKey = ref('');
const widgetImageErrorMap = ref({});

function getWidgetFieldValue(field) {
  const val = localStyles.value?.globalWidgets?.[field.key];
  return val !== undefined ? val : (field.defaultValue || '');
}

function getWidgetImageUrl(imageKey) {
  return sanitizeWidgetImageUrl(localStyles.value?.globalWidgets?.[imageKey] || '');
}

function hasCustomWidgetContent(widgetId) {
  const gw = localStyles.value?.globalWidgets || {};
  return getWidgetEditableKeys(widgetId).some((k) => {
    const val = gw[k];
    return typeof val === 'string' && val.length > 0;
  });
}

function resetWidgetContent(widgetId) {
  if (!localStyles.value?.globalWidgets) return;
  for (const k of getWidgetEditableKeys(widgetId)) {
    delete localStyles.value.globalWidgets[k];
  }
  widgetImageErrorMap.value = { ...widgetImageErrorMap.value, [widgetId]: '' };
  emitUpdate();
  scheduleHistoryRecord();
}

function handleWidgetImageUrlInput(imageKey, rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    widgetImageErrorMap.value = { ...widgetImageErrorMap.value, [imageKey]: '' };
    updateGlobalWidget(imageKey, '');
    return;
  }
  const safe = sanitizeWidgetImageUrl(trimmed);
  if (!safe) {
    widgetImageErrorMap.value = {
      ...widgetImageErrorMap.value,
      [imageKey]: '请输入有效图片链接（https://...）'
    };
    return;
  }
  widgetImageErrorMap.value = { ...widgetImageErrorMap.value, [imageKey]: '' };
  updateGlobalWidget(imageKey, safe);
}

function triggerWidgetImageUpload(imageKey) {
  widgetImageErrorMap.value = { ...widgetImageErrorMap.value, [imageKey]: '' };
  openWidgetImagePicker(async (file) => {
    widgetImageUploadingKey.value = imageKey;
    try {
      const { url } = await processWidgetImageFile(file);
      updateGlobalWidget(imageKey, url);
    } catch (err) {
      widgetImageErrorMap.value = {
        ...widgetImageErrorMap.value,
        [imageKey]: err?.message || '图片处理失败'
      };
    } finally {
      if (widgetImageUploadingKey.value === imageKey) {
        widgetImageUploadingKey.value = '';
      }
    }
  });
}

function getMaterialTemplateName(id) {
  const t = allMaterialTemplatesMap[id];
  return t ? t.name : '经典素材';
}

function hasPrefixOption(id) {
  return Boolean(allMaterialTemplatesMap[id]?.hasCustomPrefix);
}

function hasTableTitleOption(id) {
  return [
    'tbl-handdrawn-planner-card',
    'tbl-retro-window-size',
    'tbl-terminal-dark-metrics',
    'tbl-apricot-star-card',
    'tbl-macaron-faq-qa',
    'tbl-redbook-checkin-routine'
  ].includes(id);
}

function getDefaultTableTitle(id) {
  const map = {
    'tbl-handdrawn-planner-card': '✨ 本周打卡清单计划表 ✨',
    'tbl-retro-window-size': '品牌尺码参照表',
    'tbl-terminal-dark-metrics': 'cluster_metrics.log',
    'tbl-apricot-star-card': '⭐ 超详细的考研全程攻略 ⭐',
    'tbl-macaron-faq-qa': '💡 常见核心疑问速查指南 (FAQ)',
    'tbl-redbook-checkin-routine': '🥗 超自律 7 天掉秤食谱打卡 💖'
  };
  return map[id] || '表格标题';
}

function getTableMaterialPresets(id) {
  const map = {
    'tbl-slate-movie-rank': {
      thBg: '#f0f4f6',
      thColor: '#475569',
      thFontWeight: 'bold',
      tdColor: '#334155',
      borderColor: '#ffffff',
      materialTitle: ''
    },
    'tbl-apricot-star-card': {
      thBg: '#faece1',
      thColor: '#1c1917',
      thFontWeight: '800',
      tdColor: '#1c1917',
      borderColor: '#292524',
      materialTitle: '⭐ 超详细的考研全程攻略 ⭐'
    },
    'tbl-retro-window-size': {
      thBg: '#181818',
      thColor: '#ffffff',
      thFontWeight: '800',
      tdColor: '#1a1a1a',
      borderColor: '#1a1a1a',
      materialTitle: '品牌尺码参照表'
    },
    'tbl-morandi-blush-size': {
      thBg: '#ebe0e0',
      thColor: '#4a3838',
      thFontWeight: 'bold',
      tdColor: '#5c4848',
      borderColor: '#ffffff',
      materialTitle: ''
    },
    'tbl-milktea-apricot-schedule': {
      thBg: '#f3ece5',
      thColor: '#4a3a30',
      thFontWeight: 'bold',
      tdColor: '#5c4a3e',
      borderColor: '#ffffff',
      materialTitle: ''
    },
    'tbl-amber-schedule': {
      thBg: '#fbf0e4',
      thColor: '#633806',
      thFontWeight: 'bold',
      tdColor: '#633806',
      borderColor: '#ffffff',
      materialTitle: ''
    },
    'tbl-modern-striped': {
      thBg: '#f1f5f9',
      thColor: '#334155',
      thFontWeight: 'bold',
      tdColor: '#475569',
      borderColor: '#f1f5f9',
      materialTitle: ''
    },
    'tbl-tier-comparison': {
      thBg: '#2563eb',
      thColor: '#ffffff',
      thFontWeight: 'bold',
      tdColor: '#334155',
      borderColor: '#e2e8f0',
      materialTitle: ''
    },
    'tbl-business-blue-compare': {
      thBg: '#1e3a8a',
      thColor: '#ffffff',
      thFontWeight: 'bold',
      tdColor: '#1e293b',
      borderColor: '#cbd5e1',
      materialTitle: ''
    },
    'tbl-terminal-dark-metrics': {
      thBg: '#0f172a',
      thColor: '#38bdf8',
      thFontWeight: 'bold',
      tdColor: '#cbd5e1',
      borderColor: '#1e293b',
      materialTitle: 'cluster_metrics.log'
    },
    'tbl-matcha-green-progress': {
      thBg: '#ecfdf5',
      thColor: '#065f46',
      thFontWeight: 'bold',
      tdColor: '#047857',
      borderColor: '#a7f3d0',
      materialTitle: ''
    },
    'tbl-guofeng-crimson-classic': {
      thBg: '#7f1d1d',
      thColor: '#fef08a',
      thFontWeight: 'bold',
      tdColor: '#7f1d1d',
      borderColor: '#b91c1c',
      materialTitle: ''
    },
    'tbl-handdrawn-planner-card': {
      thBg: '#fffbeb',
      thColor: '#18181b',
      thFontWeight: '800',
      tdColor: '#18181b',
      borderColor: '#18181b',
      materialTitle: '✨ 本周打卡清单计划表 ✨'
    },
    'tbl-minimal-luxury-clean': {
      thBg: '#fafafa',
      thColor: '#18181b',
      thFontWeight: 'bold',
      tdColor: '#3f3f46',
      borderColor: '#f4f4f5',
      materialTitle: ''
    },
    'tbl-aurora-gradient-eval': {
      thBg: '#090d16',
      thColor: '#f8fafc',
      thFontWeight: 'bold',
      tdColor: '#cbd5e1',
      borderColor: '#1e293b',
      materialTitle: ''
    },
    'tbl-macaron-faq-qa': {
      thBg: '#fef3c7',
      thColor: '#92400e',
      thFontWeight: '800',
      tdColor: '#1e293b',
      borderColor: '#fde68a',
      materialTitle: '💡 常见核心疑问速查指南 (FAQ)'
    },
    'tbl-redbook-checkin-routine': {
      thBg: '#ffe4e6',
      thColor: '#881337',
      thFontWeight: '800',
      tdColor: '#881337',
      borderColor: '#fb7185',
      materialTitle: '🥗 超自律 7 天掉秤食谱打卡 💖'
    }
  };
  return map[id] || null;
}

// Full list of all 27 Markdown syntax element definitions
const elements = [
  { key: 'body', label: '整体背景 ( body )', icon: '◻' },
  { key: 'p', label: '正文段落 ( p )', icon: 'P' },
  { key: 'h1', label: '标题 H1 ( # )', icon: 'H1' },
  { key: 'h2', label: '标题 H2 ( ## )', icon: 'H2' },
  { key: 'h3', label: '标题 H3 ( ### )', icon: 'H3' },
  { key: 'h4', label: '标题 H4 ( #### )', icon: 'H4' },
  { key: 'h5', label: '标题 H5 ( ##### )', icon: 'H5' },
  { key: 'h6', label: '标题 H6 ( ###### )', icon: 'H6' },
  { key: 'code', label: '代码块设置 ( code / pre )', icon: '</>' },
  { key: 'inline-code', label: '行内代码 ( `code` )', icon: '`' },
  { key: 'strong', label: '加粗强调 ( **bold** )', icon: 'B' },
  { key: 'em', label: '斜体文本 ( *italic* )', icon: 'I' },
  { key: 'del', label: '删除线 ( ~~del~~ )', icon: '~' },
  { key: 'u', label: '下划线 ( <u>u</u> )', icon: 'U' },
  { key: 'mark', label: '高亮标记 ( ==mark== )', icon: 'M' },
  { key: 'kbd', label: '按键标签 ( <kbd>Ctrl</kbd> )', icon: 'K' },
  { key: 'sub', label: '下标 ( H<sub>2</sub>O )', icon: 'sub' },
  { key: 'sup', label: '上标 ( X<sup>2</sup> )', icon: 'sup' },
  { key: 'blockquote', label: '引用块 ( > quote )', icon: '❝' },
  { key: 'callout', label: '提示卡片 ( ::: tip )', icon: '▣' },
  { key: 'ul', label: '无序列表 ( - / * )', icon: '•' },
  { key: 'ol', label: '有序列表 ( 1. 2. )', icon: '1.' },
  { key: 'li', label: '列表项 ( li )', icon: '—' },
  { key: 'table', label: '表格样式设置 ( table / th / td )', icon: '田' },
  { key: 'hr', label: '分割线 ( --- )', icon: '―' },
  { key: 'a', label: '超链接 ( [link](url) )', icon: '↗' },
  { key: 'img', label: '图片 ( ![img](url) )', icon: '▧' }
];

// Merge theme base defaults with material template defaults and user document overrides
const effectiveStyles = computed(() => {
  const defaults = getThemeDefaultStyles(props.themeId);
  const userStyles = localStyles.value || {};
  const merged = {};

  // If table has a material template active, blend in the material's preset signature colors
  const tblMatId = userStyles.table?.materialTemplateId || defaults.table?.materialTemplateId;
  let tableMaterialDefaults = {};
  if (tblMatId && tblMatId !== 'none') {
    const p = getTableMaterialPresets(tblMatId);
    if (p) {
      tableMaterialDefaults = {
        th: { backgroundColor: p.thBg, color: p.thColor, fontWeight: p.thFontWeight },
        td: { color: p.tdColor, borderColor: p.borderColor },
        table: { borderColor: p.borderColor, materialTitle: p.materialTitle }
      };
    }
  }

  // If blockquote has a material template active, blend in its signature colors
  const bqMatId = userStyles.blockquote?.materialTemplateId || defaults.blockquote?.materialTemplateId;
  let bqMaterialDefaults = {};
  if (bqMatId && bqMatId !== 'none') {
    const bqMap = {
      'quote-cyberpunk-neon': { backgroundColor: '#0f172a', borderLeftColor: '#00f0ff', textColor: '#e2e8f0' },
      'quote-fresh-green': { backgroundColor: '#f0fdf4', borderLeftColor: '#16a34a', textColor: '#15803d' },
      'quote-morandi-card': { backgroundColor: '#f4ede4', borderLeftColor: '#b89f88', textColor: '#4a3b32' },
      'quote-amber-sunset': { backgroundColor: '#fffbeb', borderLeftColor: '#f59e0b', textColor: '#78350f' },
      'quote-purple-dream': { backgroundColor: '#faf5ff', borderLeftColor: '#a855f7', textColor: '#581c87' },
      'quote-glass-modern': { backgroundColor: '#f8fafc', borderLeftColor: '#3b82f6', textColor: '#334155' },
      'quote-minimal-gray': { backgroundColor: '#f9fafb', borderLeftColor: '#6b7280', textColor: '#374151' }
    };
    if (bqMap[bqMatId]) {
      bqMaterialDefaults = { blockquote: bqMap[bqMatId] };
    }
  }

  // Ensure defaults exist for all elements
  const allKeys = [...elements.map(e => e.key), 'pre', 'th', 'td'];
  for (const k of allKeys) {
    merged[k] = {
      ...(defaults[k] || {}),
      ...(tableMaterialDefaults[k] || {}),
      ...(bqMaterialDefaults[k] || {}),
      ...(userStyles[k] || {})
    };
  }
  return merged;
});

const themePaletteSwatches = computed(() => extractThemePaletteSwatches(effectiveStyles.value, 12));

// Undo / Redo & Modified Count History Manager (declared before immediate watchers)
const historyManager = createThemeHistoryManager(40);
const canUndo = ref(false);
const canRedo = ref(false);
const baselineStylesSnapshot = ref({});
const footerMenuOpen = ref(false);
const footerDropdownRef = ref(null);
let isRestoringHistory = false;
let historyRecordTimer = null;

// Sync props.modelValue, themeId & codeThemeId into localState
watch([() => props.modelValue, () => props.themeId, () => props.codeThemeId], ([val, themeId, codeThemeId]) => {
  if (isRestoringHistory) return;
  localStyles.value = JSON.parse(JSON.stringify(val || {}));
  if (codeThemeId) {
    if (!localStyles.value.code) localStyles.value.code = {};
    if (!localStyles.value.code.codeThemeId) {
      localStyles.value.code.codeThemeId = codeThemeId;
    }
  }
  syncFormToCssText();
}, { immediate: true, deep: true });

function captureHistorySnapshot() {
  return {
    stylesJson: JSON.stringify(localStyles.value || {}),
    cssText: rawCssText.value || '',
    themeName: customThemeNameDraft.value || ''
  };
}

function syncHistoryFlags() {
  canUndo.value = historyManager.canUndo();
  canRedo.value = historyManager.canRedo();
}

function flushPendingHistoryRecord() {
  if (historyRecordTimer) {
    clearTimeout(historyRecordTimer);
    historyRecordTimer = null;
    if (!isRestoringHistory) {
      historyManager.push(captureHistorySnapshot());
      syncHistoryFlags();
    }
  }
}

function scheduleHistoryRecord(immediate = false) {
  if (isRestoringHistory) return;
  if (historyRecordTimer) {
    clearTimeout(historyRecordTimer);
    historyRecordTimer = null;
  }
  if (immediate) {
    historyManager.push(captureHistorySnapshot());
    syncHistoryFlags();
    return;
  }
  historyRecordTimer = setTimeout(() => {
    historyRecordTimer = null;
    if (!isRestoringHistory) {
      historyManager.push(captureHistorySnapshot());
      syncHistoryFlags();
    }
  }, 220);
}

function applyHistorySnapshot(snap) {
  if (!snap) return;
  isRestoringHistory = true;
  try {
    localStyles.value = JSON.parse(snap.stylesJson || '{}');
    rawCssText.value = snap.cssText || '';
    if (!localStyles.value.customCss && snap.cssText) {
      localStyles.value.customCss = snap.cssText;
    }
    if (isCustomTheme.value && typeof snap.themeName === 'string' && snap.themeName.trim()) {
      customThemeNameDraft.value = snap.themeName;
    }
    if (cmView) {
      const curDoc = cmView.state.doc.toString();
      if (curDoc !== rawCssText.value) {
        isUpdatingFromCodeMirror = true;
        cmView.dispatch({
          changes: { from: 0, to: curDoc.length, insert: rawCssText.value }
        });
        isUpdatingFromCodeMirror = false;
      }
    }
    if (localStyles.value?.code?.codeThemeId && localStyles.value.code.codeThemeId !== props.codeThemeId) {
      emit('update:codeThemeId', localStyles.value.code.codeThemeId);
    }
    emitUpdate();
  } finally {
    nextTick(() => {
      isRestoringHistory = false;
      syncHistoryFlags();
    });
  }
}

function handleUndo() {
  flushPendingHistoryRecord();
  const snap = historyManager.undo();
  if (snap) applyHistorySnapshot(snap);
}

function handleRedo() {
  flushPendingHistoryRecord();
  const snap = historyManager.redo();
  if (snap) applyHistorySnapshot(snap);
}

let openBaselineTimer = null;

watch(
  [() => props.themeId, () => props.open],
  ([themeId, isOpen]) => {
    if (openBaselineTimer) {
      clearTimeout(openBaselineTimer);
      openBaselineTimer = null;
    }
    if (!isOpen) {
      footerMenuOpen.value = false;
      materialModalOpen.value = false;
      return;
    }
    syncCustomThemeName(themeId);
    openBaselineTimer = setTimeout(() => {
      openBaselineTimer = null;
      if (!props.open) return;
      baselineStylesSnapshot.value = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
      historyManager.reset(captureHistorySnapshot());
      syncHistoryFlags();
    }, 220);
  },
  { immediate: true }
);

const modifiedCount = computed(() =>
  countModifiedStyleItems(effectiveStyles.value, baselineStylesSnapshot.value, isThemeNameDirty.value)
);

watch(() => props.codeThemeId, (newCodeThemeId) => {
  if (isRestoringHistory) return;
  if (newCodeThemeId) {
    if (!localStyles.value) localStyles.value = {};
    if (!localStyles.value.code) localStyles.value.code = {};
    if (localStyles.value.code.codeThemeId !== newCodeThemeId) {
      localStyles.value.code.codeThemeId = newCodeThemeId;
      syncFormToCssText(true);
      emitUpdate();
    }
  }
});

function getStyle(category) {
  return effectiveStyles.value[category] || {};
}

function defaultHeadingSize(key) {
  const map = { h1: '22px', h2: '18px', h3: '16px', h4: '15px', h5: '14px', h6: '14px' };
  return map[key] || '16px';
}

function headingFontPresets(key) {
  if (key === 'h1') return [20, 22, 24, 28];
  if (key === 'h2') return [17, 18, 20];
  if (key === 'h3') return [15, 16, 18];
  return [];
}

function hasActiveMaterial(key) {
  const matId = getStyle(key)?.materialTemplateId;
  return Boolean(matId && matId !== 'none');
}

const defaultPFontSize = computed(() => getThemeDefaultStyles(props.themeId)?.p?.fontSize || '16px');

function hasEditableControls(category) {
  if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'code', 'pre', 'inline-code', 'table', 'img'].includes(category)) return true;
  const style = getStyle(category);
  const editableProps = [
    'color', 'backgroundColor', 'borderLeftColor', 'borderColor', 'headerBg',
    'textColor', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign',
    'paddingLeft', 'borderLeft', 'margin'
  ];
  return editableProps.some(prop => style[prop] !== undefined) || otherProps(category).length > 0;
}

const visibleElements = computed(() =>
  elements.filter(el => hasMaterialSupport(el.key) || hasEditableControls(el.key))
);

const knownProps = ['color', 'backgroundColor', 'borderLeftColor', 'borderColor', 'textColor', 'headerBg', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'paddingLeft', 'borderLeft', 'margin', 'borderRadius', 'maxWidth', 'boxShadow', 'border', 'display', 'materialTemplateId', 'materialPrefix', 'materialTitle', 'codeThemeId', 'macStyle', 'showLang', 'letterSpacing', 'fontFamily', 'padding', 'backgroundTexture'];

function clearMaterial(key) {
  updateStyle(key, 'materialTemplateId', 'none');
  if (key === 'body') {
    updateStyle('body', 'backgroundTexture', 'clean');
  }
  if (key === 'table' || key === 'tables') {
    if (localStyles.value) {
      if (localStyles.value.table) {
        localStyles.value.table.materialTitle = '';
        delete localStyles.value.table.borderColor;
        delete localStyles.value.table.headerBg;
      }
      delete localStyles.value.th;
      delete localStyles.value.td;
    }
    syncFormToCssText(true);
    emitUpdate();
  }
}

function otherProps(category) {
  const style = getStyle(category);
  return Object.keys(style).filter(p => !knownProps.includes(p) && p !== 'icon');
}

const propLabels = {
  borderRadius: '圆角',
  borderWidth: '边框宽度',
  borderColor: '边框色',
  opacity: '不透明度',
  marginTop: '上边距',
  marginBottom: '下边距',
  boxShadow: '阴影',
  listStyleType: '列表标记类型',
  textAlign: '对齐方式',
  paddingLeft: '左内边距',
  borderLeft: '左边框',
  borderBottom: '底边框',
  paddingBottom: '底内边距',
  textIndent: '首行缩进'
};

function propLabel(prop) {
  return propLabels[prop] || prop.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
}

function updateStyle(category, prop, value) {
  if (!localStyles.value) localStyles.value = {};
  if (!localStyles.value[category]) {
    localStyles.value[category] = {};
  }
  localStyles.value[category][prop] = value;
  syncFormToCssText(true);
  emitUpdate();
  scheduleHistoryRecord();
}

// ── Per-Image Independent Styling & "Apply to All" ──
const appliedAllImgFeedback = ref(false);
let appliedAllImgTimer = null;
const localImageOverrides = ref({});

watch(
  () => props.imageOverrides,
  (val) => {
    localImageOverrides.value = val && typeof val === 'object' ? { ...val } : {};
  },
  { immediate: true, deep: true }
);

const selectedImageIndex = computed(() => {
  const idx = props.selectedImageTarget?.index;
  return Number.isInteger(idx) && idx >= 0 ? idx : null;
});

const isEditingSingleImage = computed(() => selectedImageIndex.value !== null);

const currentImageOverride = computed(() => {
  if (selectedImageIndex.value === null) return null;
  return localImageOverrides.value?.[String(selectedImageIndex.value)] || null;
});

const currentImageHasOverride = computed(() =>
  selectedImageIndex.value !== null && hasImageOverride(localImageOverrides.value, selectedImageIndex.value)
);

const totalImageOverridesCount = computed(() =>
  countDocImageOverrides(localImageOverrides.value)
);

const activeImgStyle = computed(() => {
  const base = getStyle('img');
  return isEditingSingleImage.value
    ? mergeImageStyle(base, currentImageOverride.value)
    : mergeImageStyle(base, null);
});

function updateImageControl(prop, value) {
  if (isEditingSingleImage.value) {
    const next = setSingleImageStyleProp(
      localImageOverrides.value,
      selectedImageIndex.value,
      prop,
      value,
      getStyle('img')
    );
    localImageOverrides.value = next;
    emit('update:imageOverrides', next);
    return;
  }
  updateStyle('img', prop, value);
}

const appliedAllSectionKey = ref('');
let appliedAllSectionTimer = null;

function markSectionAppliedFeedback(key) {
  appliedAllSectionKey.value = key;
  if (appliedAllSectionTimer) clearTimeout(appliedAllSectionTimer);
  appliedAllSectionTimer = setTimeout(() => {
    if (appliedAllSectionKey.value === key) {
      appliedAllSectionKey.value = '';
    }
  }, 1600);
}

function applyCurrentImageToAll() {
  const target = activeImgStyle.value;
  if (!localStyles.value) localStyles.value = {};
  localStyles.value.img = {
    ...(localStyles.value.img || {}),
    margin: target.margin,
    borderRadius: target.borderRadius,
    maxWidth: target.maxWidth,
    boxShadow: target.boxShadow,
    border: target.border
  };
  syncFormToCssText(true);
  emitUpdate();
  scheduleHistoryRecord();
  localImageOverrides.value = {};
  emit('update:imageOverrides', {});
  appliedAllImgFeedback.value = true;
  markSectionAppliedFeedback('img');
  if (appliedAllImgTimer) clearTimeout(appliedAllImgTimer);
  appliedAllImgTimer = setTimeout(() => {
    appliedAllImgFeedback.value = false;
  }, 1600);
}

function applySectionToAll(category) {
  if (category === 'img') {
    if (isEditingSingleImage.value) {
      applyCurrentImageToAll();
      return;
    }
    if (totalImageOverridesCount.value > 0) {
      clearAllImageOverrides();
      markSectionAppliedFeedback('img');
      return;
    }
  }

  const effective = getStyle(category);
  if (!localStyles.value) localStyles.value = {};

  if (category === 'inline-code') {
    const nextCode = { ...(localStyles.value.code || {}) };
    for (const k of INLINE_CODE_STYLE_KEYS) {
      if (effective?.[k] !== undefined && effective[k] !== '') {
        nextCode[k] = effective[k];
      }
    }
    if (Object.keys(nextCode).length > 0) {
      localStyles.value.code = nextCode;
    }
  } else if (category === 'code') {
    const nextCode = { ...(localStyles.value.code || {}) };
    if (effective && typeof effective === 'object') {
      for (const [k, v] of Object.entries(effective)) {
        if (!INLINE_CODE_STYLE_KEYS.includes(k) && v !== undefined && v !== '') {
          nextCode[k] = v;
        }
      }
    }
    if (Object.keys(nextCode).length > 0) {
      localStyles.value.code = nextCode;
    }
  } else if (effective && typeof effective === 'object') {
    localStyles.value[category] = {
      ...(localStyles.value[category] || {}),
      ...effective
    };
  }

  syncFormToCssText(true);
  emitUpdate();
  scheduleHistoryRecord(true);
  markSectionAppliedFeedback(category);
}

function getApplyAllLabel(category) {
  if (appliedAllSectionKey.value === category || (category === 'img' && appliedAllImgFeedback.value)) {
    return '已应用';
  }
  if (category === 'img' && !isEditingSingleImage.value && totalImageOverridesCount.value > 0) {
    return '统一全部';
  }
  return '应用全部';
}

function getApplyAllTitle(category) {
  if (category === 'img') {
    if (isEditingSingleImage.value) {
      return `应用到全部图片`;
    }
    if (totalImageOverridesCount.value > 0) {
      return '统一全部图片';
    }
    return '应用到全部图片';
  }
  return '应用到全部同类';
}

function resetCurrentImageToGlobal() {
  if (selectedImageIndex.value === null) return;
  const next = removeSingleImageOverride(localImageOverrides.value, selectedImageIndex.value);
  localImageOverrides.value = next;
  emit('update:imageOverrides', next);
}

function clearAllImageOverrides() {
  localImageOverrides.value = {};
  emit('update:imageOverrides', {});
}

const INLINE_CODE_STYLE_KEYS = ['color', 'backgroundColor', 'borderRadius'];

function hasSectionOverrides(category) {
  if (category === 'inline-code') {
    const c = localStyles.value?.code;
    return Boolean(c && INLINE_CODE_STYLE_KEYS.some(k => c[k] !== undefined));
  }
  if (category === 'code') {
    const c = localStyles.value?.code;
    return Boolean(c && Object.keys(c).some(k => !INLINE_CODE_STYLE_KEYS.includes(k)));
  }
  return Boolean(localStyles.value?.[category]);
}

function resetCategory(category) {
  if (localStyles.value) {
    if (category === 'inline-code') {
      if (localStyles.value.code) {
        for (const k of INLINE_CODE_STYLE_KEYS) {
          delete localStyles.value.code[k];
        }
        if (Object.keys(localStyles.value.code).length === 0) {
          delete localStyles.value.code;
        }
      }
    } else if (category === 'code') {
      if (localStyles.value.code) {
        for (const k of Object.keys(localStyles.value.code)) {
          if (!INLINE_CODE_STYLE_KEYS.includes(k)) {
            delete localStyles.value.code[k];
          }
        }
        if (Object.keys(localStyles.value.code).length === 0) {
          delete localStyles.value.code;
        }
      }
    } else {
      delete localStyles.value[category];
      if (category === 'table') {
        delete localStyles.value.th;
        delete localStyles.value.td;
      }
    }
  }
  syncFormToCssText(true);
  emitUpdate();
  scheduleHistoryRecord(true);
}

function resetAll() {
  handleResetToThemeDefault();
}

const resetToastVisible = ref(false);
const resetToastMsg = ref('已恢复默认');

function handleResetToThemeDefault() {
  if (isCustomTheme.value) {
    // User custom theme -> Restore to last saved state
    const saved = getThemeSavedStyles(props.themeId);
    localStyles.value = JSON.parse(JSON.stringify(saved || {}));
    rawCssText.value = localStyles.value.customCss || generateCssFromStyles(localStyles.value);
    if (!localStyles.value.customCss) localStyles.value.customCss = rawCssText.value;
    if (cmView) {
      cmView.dispatch({
        changes: { from: 0, to: cmView.state.doc.length, insert: rawCssText.value }
      });
    }
    syncCustomThemeName(props.themeId);
    emitUpdate();
    nextTick(() => {
      baselineStylesSnapshot.value = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
      scheduleHistoryRecord(true);
    });
    resetToastMsg.value = '已恢复至保存状态';
    resetToastVisible.value = true;
    setTimeout(() => {
      resetToastVisible.value = false;
    }, 2000);
  } else {
    // Built-in theme -> Reset to official preset pure styles
    localStyles.value = {};
    if (props.themeId === 'raw-markdown') {
      rawCssText.value = '';
    } else {
      const defaults = getThemeDefaultStyles(props.themeId);
      rawCssText.value = generateCssFromStyles(defaults);
      localStyles.value.customCss = rawCssText.value;
    }
    if (cmView) {
      cmView.dispatch({
        changes: { from: 0, to: cmView.state.doc.length, insert: rawCssText.value }
      });
    }
    emitUpdate();
    nextTick(() => {
      baselineStylesSnapshot.value = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
      scheduleHistoryRecord(true);
    });
    resetToastMsg.value = '已恢复系统默认';
    resetToastVisible.value = true;
    setTimeout(() => {
      resetToastVisible.value = false;
    }, 2000);
  }
}

function handleSaveCustomTheme() {
  const merged = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
  const local = JSON.parse(JSON.stringify(localStyles.value || {}));
  for (const k of Object.keys(local)) {
    if (typeof local[k] === 'object' && local[k] !== null) {
      merged[k] = { ...(merged[k] || {}), ...local[k] };
    } else {
      merged[k] = local[k];
    }
  }
  merged.customCss = rawCssText.value || local.customCss || '';
  if (local.globalWidgets) {
    merged.globalWidgets = local.globalWidgets;
  }
  const nextName = customThemeNameDraft.value.trim() || savedCustomThemeName.value;
  if (nextName) {
    savedCustomThemeName.value = nextName;
    customThemeNameDraft.value = nextName;
  }
  emit('save-custom-theme', {
    themeId: props.themeId,
    name: nextName,
    styles: merged,
    css: rawCssText.value
  });
  baselineStylesSnapshot.value = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
  saveToastVisible.value = true;
  setTimeout(() => {
    saveToastVisible.value = false;
  }, 1800);
}

function handleSaveThemeAs() {
  const merged = JSON.parse(JSON.stringify(effectiveStyles.value || {}));
  const local = JSON.parse(JSON.stringify(localStyles.value || {}));
  for (const k of Object.keys(local)) {
    if (typeof local[k] === 'object' && local[k] !== null) {
      merged[k] = { ...(merged[k] || {}), ...local[k] };
    } else {
      merged[k] = local[k];
    }
  }
  merged.customCss = rawCssText.value || local.customCss || '';
  if (local.globalWidgets) {
    merged.globalWidgets = local.globalWidgets;
  }
  emit('save-theme', merged);
}

function emitUpdate() {
  const payload = JSON.parse(JSON.stringify(localStyles.value));
  payload.customCss = rawCssText.value;
  emit('update:modelValue', payload);
}

// Safely merges visual form changes into existing raw CSS, preserving user's custom CSS rules & unsupported properties
function mergeIncrementalCss(existingCss, styles) {
  if (!existingCss || typeof existingCss !== 'string' || !existingCss.trim()) {
    return generateCssFromStyles(styles);
  }

  let updatedCss = existingCss;
  const S = styles || {};

  const updateRuleBlock = (tagPattern, newProps, meta = {}) => {
    const reg = new RegExp(`((?:^|\\n|,)\\s*(?:#(?:easymd|nice)|xiaofu|\\.markdown-body)?\\s*${tagPattern}[^{]*?\\{)([^}]+)(\\})`, 'i');
    const match = updatedCss.match(reg);
    if (match) {
      const prefix = match[1];
      let body = match[2];
      const suffix = match[3];

      if (meta.material !== undefined) {
        body = body.replace(/\/\*\s*@material:[^*]+\*\/\s*\n?/gi, '');
        if (meta.material && meta.material !== 'none') {
          body = `\n  /* @material: ${meta.material} */` + body;
        }
      }
      if (meta.prefix !== undefined) {
        body = body.replace(/\/\*\s*@prefix:[^*]+\*\/\s*\n?/gi, '');
        if (meta.prefix) {
          body = `\n  /* @prefix: ${meta.prefix} */` + body;
        }
      }
      if (meta.title !== undefined) {
        body = body.replace(/\/\*\s*@title:[^*]+\*\/\s*\n?/gi, '');
        if (meta.title) {
          body = `\n  /* @title: ${meta.title} */` + body;
        }
      }

      for (const [k, v] of Object.entries(newProps)) {
        if (v !== undefined && v !== null && v !== '') {
          const cssProp = k.replace(/([A-Z])/g, '-$1').toLowerCase();
          const propReg = new RegExp(`(^|;\\s*|\\n\\s*)${cssProp}\\s*:[^;\\n]+;?`, 'i');
          if (propReg.test(body)) {
            body = body.replace(propReg, `$1${cssProp}: ${v};`);
          } else {
            body += `\n  ${cssProp}: ${v};`;
          }
        }
      }

      updatedCss = updatedCss.replace(match[0], `${prefix}${body}${suffix}`);
    }
  };

  if (S.body) {
    updateRuleBlock('(?:#(?:easymd|nice)|body|\\.markdown-body)', {
      color: S.body.color,
      backgroundColor: S.body.backgroundColor,
      padding: S.body.padding,
      fontSize: S.body.fontSize,
      lineHeight: S.body.lineHeight,
      letterSpacing: S.body.letterSpacing,
      fontFamily: S.body.fontFamily
    }, {
      material: S.body.backgroundTexture || S.body.materialTemplateId
    });
  }

  ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(h => {
    if (S[h]) {
      updateRuleBlock(h, {
        color: S[h].color,
        fontSize: S[h].fontSize,
        fontWeight: S[h].fontWeight,
        backgroundColor: S[h].backgroundColor,
        padding: S[h].padding,
        borderRadius: S[h].borderRadius,
        borderLeft: S[h].borderLeft,
        paddingLeft: S[h].paddingLeft,
        textAlign: S[h].textAlign,
        display: S[h].display
      }, {
        material: S[h].materialTemplateId,
        prefix: S[h].materialPrefix
      });
    }
  });

  if (S.p) {
    updateRuleBlock('p', {
      color: S.p.color,
      fontSize: S.p.fontSize,
      lineHeight: S.p.lineHeight
    });
  }

  if (S.blockquote) {
    updateRuleBlock('blockquote', {
      borderLeft: S.blockquote.borderLeftColor ? `4px solid ${S.blockquote.borderLeftColor}` : undefined,
      backgroundColor: S.blockquote.backgroundColor,
      color: S.blockquote.textColor
    }, {
      material: S.blockquote.materialTemplateId
    });
  }

  if (S.callout) {
    updateRuleBlock('(?:section\\[data-container\\]|callout)', {
      borderTop: S.callout.borderLeftColor ? `2.5px solid ${S.callout.borderLeftColor}` : undefined,
      backgroundColor: S.callout.backgroundColor,
      color: S.callout.textColor
    }, {
      material: S.callout.materialTemplateId
    });
  }

  if (S.table) {
    updateRuleBlock('table', {
      borderColor: S.table.borderColor
    }, {
      material: S.table.materialTemplateId,
      title: S.table.materialTitle
    });
  }

  if (S.th) {
    updateRuleBlock('th', {
      backgroundColor: S.th.backgroundColor,
      color: S.th.color,
      fontWeight: S.th.fontWeight
    });
  }

  if (S.td) {
    updateRuleBlock('td', {
      borderColor: S.td.borderColor,
      color: S.td.color
    });
  }

  if (S.hr) {
    updateRuleBlock('hr', {
      borderTop: S.hr.borderColor ? `1px solid ${S.hr.borderColor}` : undefined
    }, {
      material: S.hr.materialTemplateId
    });
  }

  if (S.code) {
    updateRuleBlock('code', {
      color: S.code.color,
      backgroundColor: S.code.backgroundColor,
      borderRadius: S.code.borderRadius
    });
  }

  if (S.img) {
    updateRuleBlock('img', {
      borderRadius: S.img.borderRadius,
      margin: S.img.margin,
      maxWidth: S.img.maxWidth,
      boxShadow: S.img.boxShadow,
      border: S.img.border
    });
  }

  return updatedCss;
}

// Convert all Markdown syntax element styles and material directives into standard CSS
function generateCssFromStyles(styles) {
  const S = styles || {};
  let css = `/* ============================================================ */\n`;
  css += `/* EasyMD 文章全量 Markdown 模版 CSS 规则 (标准 CSS 语法)          */\n`;
  css += `/* 支持 #nice、xiaofu 或 .markdown-body 等全局选择器            */\n`;
  css += `/* ============================================================ */\n\n`;

  // Global widgets & Code themes directives
  const gWidgets = localStyles.value?.globalWidgets || {};
  if (gWidgets.headerWidgetId && gWidgets.headerWidgetId !== 'none') {
    css += `/* @header_widget: ${gWidgets.headerWidgetId} */\n`;
  }
  if (gWidgets.footerWidgetId && gWidgets.footerWidgetId !== 'none') {
    css += `/* @footer_widget: ${gWidgets.footerWidgetId} */\n`;
  }
  const codeThemeVal = S.code?.codeThemeId || localStyles.value?.code?.codeThemeId || props.codeThemeId || 'atom-one-dark';
  const codeMacStyleVal = (S.code?.macStyle !== false && localStyles.value?.code?.macStyle !== false);
  const codeShowLangVal = (S.code?.showLang === true || localStyles.value?.code?.showLang === true);
  css += `/* @code_theme: ${codeThemeVal} */\n`;
  css += `/* @code_mac_style: ${codeMacStyleVal} */\n`;
  css += `/* @code_show_lang: ${codeShowLangVal} */\n\n`;

  const cleanColor = (c, fallback) => {
    if (!c || typeof c !== 'string') return fallback;
    const v = c.trim();
    if (v === 'xiaofu' || v === '#nice' || v.includes('markdown-body')) return fallback;
    return v;
  };

  const addRule = (selectors, propsMap, meta = {}) => {
    const lines = [];
    if (meta.material && meta.material !== 'none') {
      lines.push(`  /* @material: ${meta.material} */`);
    }
    if (meta.prefix) {
      lines.push(`  /* @prefix: ${meta.prefix} */`);
    }
    for (const [k, v] of Object.entries(propsMap)) {
      if (v !== undefined && v !== null && v !== '') {
        const cssKey = k.replace(/([A-Z])/g, '-$1').toLowerCase();
        lines.push(`  ${cssKey}: ${v};`);
      }
    }
    if (lines.length) {
      return `${selectors} {\n${lines.join('\n')}\n}\n\n`;
    }
    return '';
  };

  // Body (Global container #easymd)
  if (S.body) {
    const bgTexture = S.body.backgroundTexture || S.body.materialTemplateId;
    const meta = (bgTexture && bgTexture !== 'none') ? { material: bgTexture } : {};
    css += addRule('#easymd', {
      color: cleanColor(S.p?.color || S.body?.color, '#2b2b2b'),
      backgroundColor: S.body.backgroundColor,
      padding: S.body.padding || '5px',
      fontFamily: S.body.fontFamily
    }, meta);
  }

  // Headings H1 ~ H6
  const headings = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
  headings.forEach(h => {
    if (S[h]) {
      const matId = S[h].materialTemplateId || 'none';
      const meta = {};
      if (matId && matId !== 'none') {
        meta.material = matId;
        if (S[h].materialPrefix) meta.prefix = S[h].materialPrefix;
      }
      const hColor = cleanColor(S[h].color, '#2775b6');
      css += addRule(h, {
        color: (hColor === '#ffffff' && !S[h].backgroundColor) ? '#2775b6' : hColor,
        fontSize: S[h].fontSize,
        fontWeight: S[h].fontWeight,
        backgroundColor: S[h].backgroundColor,
        padding: S[h].padding,
        borderRadius: S[h].borderRadius,
        borderLeft: S[h].borderLeft,
        paddingLeft: S[h].paddingLeft,
        textAlign: S[h].textAlign,
        display: S[h].display
      }, meta);
    }
  });

  // Paragraph
  if (S.p) {
    css += addRule('p', {
      color: S.p.color,
      fontSize: S.p.fontSize,
      lineHeight: S.p.lineHeight,
      letterSpacing: S.p.letterSpacing,
      textIndent: S.p.textIndent,
      textAlign: S.p.textAlign,
      marginBottom: S.p.marginBottom
    });
  }

  // Blockquote
  if (S.blockquote) {
    const matId = S.blockquote.materialTemplateId || 'none';
    const meta = matId && matId !== 'none' ? { material: matId } : {};
    css += addRule('blockquote', {
      borderLeft: S.blockquote.borderLeftColor ? `4px solid ${S.blockquote.borderLeftColor}` : undefined,
      backgroundColor: S.blockquote.backgroundColor,
      color: S.blockquote.textColor
    }, meta);
  }

  // Callout
  if (S.callout) {
    const matId = S.callout.materialTemplateId || 'none';
    const meta = matId && matId !== 'none' ? { material: matId } : {};
    css += addRule('section[data-container]', {
      borderTop: S.callout.borderLeftColor ? `2.5px solid ${S.callout.borderLeftColor}` : undefined,
      backgroundColor: S.callout.backgroundColor,
      color: S.callout.textColor
    }, meta);
  }

  // HR
  if (S.hr) {
    const matId = S.hr.materialTemplateId || 'none';
    const meta = matId && matId !== 'none' ? { material: matId } : {};
    css += addRule('hr', {
      borderTop: '1px solid ' + (S.hr.borderColor || '#eaeef2'),
      margin: '24px 0'
    }, meta);
  }

  // List (UL, OL, LI)
  if (S.ul || S.ol || S.li) {
    const listMatId = S.li?.materialTemplateId || S.ul?.materialTemplateId || S.ol?.materialTemplateId || 'none';
    const meta = listMatId && listMatId !== 'none' ? { material: listMatId } : {};
    if (S.ul) css += addRule('ul', { listStyleType: S.ul.listStyleType || 'disc', paddingLeft: '18px' }, meta);
    if (S.ol) css += addRule('ol', { listStyleType: S.ol.listStyleType || 'decimal', paddingLeft: '18px' });
    if (S.li) css += addRule('li', { color: S.li.color, fontSize: S.li.fontSize, lineHeight: S.li.lineHeight });
  }

  // Inline styling
  if (S.strong) css += addRule('strong', { color: S.strong.color, fontWeight: S.strong.fontWeight });
  if (S.em) css += addRule('em', { color: S.em.color, fontStyle: S.em.fontStyle || 'italic' });
  if (S.del) css += addRule('del', { color: S.del.color, textDecoration: S.del.textDecoration || 'line-through' });
  if (S.u) css += addRule('u', { color: S.u.color, textDecoration: 'underline' });
  if (S.mark) css += addRule('mark', { backgroundColor: S.mark.backgroundColor, color: S.mark.color, padding: '2px 5px', borderRadius: '3px' });
  if (S.kbd) css += addRule('kbd', { backgroundColor: S.kbd.backgroundColor, color: S.kbd.color, border: '1px solid ' + (S.kbd.borderColor || '#d1d5da'), padding: '2px 5px', borderRadius: '3px', fontSize: '12px' });
  if (S.sub) css += addRule('sub', { fontSize: S.sub.fontSize || '11px', verticalAlign: 'sub' });
  if (S.sup) css += addRule('sup', { fontSize: S.sup.fontSize || '11px', verticalAlign: 'super' });

  // Code blocks & Inline code
  if (S.code || S.pre) {
    css += addRule('pre', {
      fontSize: S.code?.fontSize || S.pre?.fontSize || '13px',
      lineHeight: S.code?.lineHeight || S.pre?.lineHeight || '1.6',
      letterSpacing: S.code?.letterSpacing || S.pre?.letterSpacing || '0px',
      fontFamily: S.code?.fontFamily || S.pre?.fontFamily || '"SF Mono", Consolas, Monaco, monospace'
    });
    css += addRule('code', {
      color: S.code?.color || '#bb2243',
      backgroundColor: S.code?.backgroundColor || 'rgba(27, 31, 35, 0.05)',
      fontSize: S.code?.fontSize || '13px',
      fontFamily: S.code?.fontFamily || '"SF Mono", Consolas, Monaco, monospace',
      padding: '2px 5px',
      borderRadius: S.code?.borderRadius || '4px'
    });
  }

  // Table
  if (S.table) {
    const matId = S.table.materialTemplateId || 'none';
    const meta = {};
    if (matId && matId !== 'none') {
      meta.material = matId;
      if (S.table.materialTitle) meta.title = S.table.materialTitle;
    }
    css += addRule('table', { borderColor: S.table.borderColor, width: '100%' }, meta);
  }
  if (S.th) css += addRule('th', { backgroundColor: S.th.backgroundColor, color: S.th.color, fontWeight: S.th.fontWeight });
  if (S.td) css += addRule('td', { borderColor: S.td.borderColor, color: S.td.color });

  // Links & Images
  if (S.a) css += addRule('a', { color: S.a.color, textDecoration: S.a.textDecoration || 'none' });
  if (S.img) {
    css += addRule('img', {
      borderRadius: S.img.borderRadius,
      display: S.img.display || 'block',
      margin: S.img.margin || '0 auto',
      maxWidth: S.img.maxWidth || '100%',
      boxShadow: S.img.boxShadow || 'none',
      border: S.img.border || 'none'
    });
  }

  return css;
}

function syncFormToCssText(forceRegenerate = false) {
  if (forceRegenerate || !localStyles.value?.customCss) {
    rawCssText.value = generateCssFromStyles(effectiveStyles.value);
  } else if (activeTab.value === 'form') {
    rawCssText.value = mergeIncrementalCss(localStyles.value.customCss, effectiveStyles.value);
  } else {
    rawCssText.value = localStyles.value.customCss;
  }
  if (!localStyles.value) localStyles.value = {};
  localStyles.value.customCss = rawCssText.value;

  if (cmView && !isUpdatingFromCodeMirror) {
    const curDoc = cmView.state.doc.toString();
    if (curDoc !== rawCssText.value) {
      cmView.dispatch({
        changes: { from: 0, to: curDoc.length, insert: rawCssText.value }
      });
    }
  }
}

// When user types in CSS Source Mode, update customCss and sync back to visual state
function handleCssTextChange(val) {
  rawCssText.value = val;
  if (!localStyles.value) localStyles.value = {};
  localStyles.value.customCss = val;

  // 1. Parse Global Widgets
  const hwMatch = val.match(/@header_widget:\s*([a-zA-Z0-9_-]+)/i);
  if (!localStyles.value.globalWidgets) localStyles.value.globalWidgets = {};
  localStyles.value.globalWidgets.headerWidgetId = hwMatch ? hwMatch[1].trim() : 'none';

  const fwMatch = val.match(/@footer_widget:\s*([a-zA-Z0-9_-]+)/i);
  localStyles.value.globalWidgets.footerWidgetId = fwMatch ? fwMatch[1].trim() : 'none';

  // 2. Parse Code Theme & Mac Style
  const ctMatch = val.match(/@code_theme:\s*([a-zA-Z0-9_-]+)/i);
  if (ctMatch) {
    if (!localStyles.value.code) localStyles.value.code = {};
    localStyles.value.code.codeThemeId = ctMatch[1].trim();
    emit('update:codeThemeId', ctMatch[1].trim());
  }
  const macMatch = val.match(/@code_mac_style:\s*(true|false)/i);
  if (macMatch) {
    if (!localStyles.value.code) localStyles.value.code = {};
    localStyles.value.code.macStyle = macMatch[1].toLowerCase() === 'true';
  }
  const showLangMatch = val.match(/@code_show_lang:\s*(true|false)/i);
  if (showLangMatch) {
    if (!localStyles.value.code) localStyles.value.code = {};
    localStyles.value.code.showLang = showLangMatch[1].toLowerCase() === 'true';
  }

  // 3. Helper to extract CSS rule block and properties
  const extractBlock = (tagPattern) => {
    const reg = new RegExp(`(?:^|\\n|,)\\s*(?:#(?:easymd|nice)|xiaofu|\\.markdown-body)?\\s*${tagPattern}[^{]*?\\{([^}]+)\\}`, 'i');
    const m = val.match(reg);
    return m ? m[1] : '';
  };

  const getPropFromBlock = (block, prop) => {
    const reg = new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;\\n]+)`, 'i');
    const m = block.match(reg);
    return m ? m[1].trim() : null;
  };

  const getMetaFromBlock = (block, metaKey) => {
    const reg = new RegExp(`@${metaKey}:\\s*([^\\s*;]+)`, 'i');
    const m = block.match(reg);
    return m ? m[1].trim() : null;
  };

  // 4. Update tags with material template support & CSS properties
  const tagsWithMaterial = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'callout', 'hr', 'ul', 'ol', 'li', 'table'];
  tagsWithMaterial.forEach(tag => {
    const block = extractBlock(tag === 'callout' ? '(?:section\\[data-container\\]|callout)' : tag);
    if (!localStyles.value[tag]) localStyles.value[tag] = {};
    
    // Material ID: if @material is specified, apply it only if it belongs to this tag's category
    const matId = getMetaFromBlock(block, 'material');
    if (matId && matId !== 'none') {
      const validTemplates = getMaterialTemplatesForKey(tag);
      if (validTemplates.some(t => t.id === matId)) {
        localStyles.value[tag].materialTemplateId = matId;
      } else {
        localStyles.value[tag].materialTemplateId = 'none';
      }
    } else if (block) {
      localStyles.value[tag].materialTemplateId = 'none';
    }

    const prefix = getMetaFromBlock(block, 'prefix');
    if (prefix) {
      localStyles.value[tag].materialPrefix = prefix;
    }

    const matTitle = getMetaFromBlock(block, 'title');
    if (matTitle) {
      localStyles.value[tag].materialTitle = matTitle;
    }

    if (block) {
      const color = getPropFromBlock(block, 'color');
      if (color) localStyles.value[tag].color = color;

      const bg = getPropFromBlock(block, 'background-color') || getPropFromBlock(block, 'background');
      if (bg) localStyles.value[tag].backgroundColor = bg;

      const fs = getPropFromBlock(block, 'font-size');
      if (fs) localStyles.value[tag].fontSize = fs;

      const fw = getPropFromBlock(block, 'font-weight');
      if (fw) localStyles.value[tag].fontWeight = fw;

      const lh = getPropFromBlock(block, 'line-height');
      if (lh) localStyles.value[tag].lineHeight = lh;

      const ls = getPropFromBlock(block, 'letter-spacing');
      if (ls) localStyles.value[tag].letterSpacing = ls;
    }
  });

  // Body block parsing (#easymd, #nice, body, .markdown-body)
  const bodyBlock = extractBlock('(?:#(?:easymd|nice)|body|\\.markdown-body)');
  if (bodyBlock) {
    if (!localStyles.value.body) localStyles.value.body = {};
    const color = getPropFromBlock(bodyBlock, 'color');
    if (color) localStyles.value.body.color = color;
    const bg = getPropFromBlock(bodyBlock, 'background-color') || getPropFromBlock(bodyBlock, 'background');
    if (bg) localStyles.value.body.backgroundColor = bg;
    const pad = getPropFromBlock(bodyBlock, 'padding');
    if (pad) localStyles.value.body.padding = pad;
    const matId = getMetaFromBlock(bodyBlock, 'material');
    if (matId) {
      localStyles.value.body.backgroundTexture = matId;
      localStyles.value.body.materialTemplateId = matId;
    } else {
      localStyles.value.body.backgroundTexture = 'clean';
      localStyles.value.body.materialTemplateId = 'none';
    }
    const fs = getPropFromBlock(bodyBlock, 'font-size');
    if (fs) localStyles.value.body.fontSize = fs;
    const lh = getPropFromBlock(bodyBlock, 'line-height');
    if (lh) localStyles.value.body.lineHeight = lh;
    const ls = getPropFromBlock(bodyBlock, 'letter-spacing');
    if (ls) localStyles.value.body.letterSpacing = ls;
    const ff = getPropFromBlock(bodyBlock, 'font-family');
    if (ff) localStyles.value.body.fontFamily = ff;
  }

  // Paragraph, Code, & Other Tags
  const otherTags = ['p', 'strong', 'em', 'del', 'u', 'mark', 'kbd', 'code', 'pre', 'img', 'table', 'th', 'td', 'a'];
  otherTags.forEach(tag => {
    const block = extractBlock(tag);
    if (block) {
      if (!localStyles.value[tag]) localStyles.value[tag] = {};
      const color = getPropFromBlock(block, 'color');
      if (color) localStyles.value[tag].color = color;
      const bg = getPropFromBlock(block, 'background-color') || getPropFromBlock(block, 'background');
      if (bg) localStyles.value[tag].backgroundColor = bg;
      const fs = getPropFromBlock(block, 'font-size');
      if (fs) localStyles.value[tag].fontSize = fs;
      const fw = getPropFromBlock(block, 'font-weight');
      if (fw) localStyles.value[tag].fontWeight = fw;
      const lh = getPropFromBlock(block, 'line-height');
      if (lh) localStyles.value[tag].lineHeight = lh;
      const ls = getPropFromBlock(block, 'letter-spacing');
      if (ls) localStyles.value[tag].letterSpacing = ls;
      const ff = getPropFromBlock(block, 'font-family');
      if (ff) localStyles.value[tag].fontFamily = ff;
      const br = getPropFromBlock(block, 'border-radius');
      if (br) localStyles.value[tag].borderRadius = br;
      const m = getPropFromBlock(block, 'margin');
      if (m) localStyles.value[tag].margin = m;
    }
  });

  emitUpdate();
  scheduleHistoryRecord();
}

const cmThemeCompartment = new Compartment();
let themeClassObserver = null;

function isDarkModeActive() {
  if (typeof document === 'undefined') return false;
  return (
    document.documentElement.classList.contains('dark') ||
    document.documentElement.getAttribute('data-color-mode') === 'dark'
  );
}

const lightCmHighlight = HighlightStyle.define([
  { tag: tags.comment, color: '#8b949e', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.operator, tags.tagName], color: '#cf222e' },
  { tag: [tags.className, tags.propertyName], color: '#0550ae' },
  { tag: [tags.number, tags.unit, tags.atom, tags.color], color: '#8250df' },
  { tag: [tags.string, tags.attributeValue], color: '#0a3069' },
  { tag: tags.variableName, color: '#953800' }
]);

const darkCmHighlight = HighlightStyle.define([
  { tag: tags.comment, color: '#71717a', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.operator, tags.tagName], color: '#fca5a5' },
  { tag: [tags.className, tags.propertyName], color: '#93c5fd' },
  { tag: [tags.number, tags.unit, tags.atom, tags.color], color: '#d8b4fe' },
  { tag: [tags.string, tags.attributeValue], color: '#86efac' },
  { tag: tags.variableName, color: '#fdba74' }
]);

function buildCmThemeExtension(isDark) {
  const surfaceTheme = EditorView.theme({
    '&': {
      height: '100%',
      fontSize: '12px',
      fontFamily: '"SF Mono", Consolas, Monaco, "Liberation Mono", Menlo, monospace',
      backgroundColor: 'transparent',
      color: isDark ? '#e4e4e7' : '#1f2328'
    },
    '.cm-content': {
      padding: '10px 6px 14px 4px',
      caretColor: isDark ? '#f4f4f5' : '#18181b'
    },
    '.cm-gutters': {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(24, 24, 27, 0.028)',
      color: isDark ? '#71717a' : '#a1a1aa',
      borderRight: isDark ? '1px solid rgba(255, 255, 255, 0.07)' : '1px solid rgba(24, 24, 27, 0.06)',
      paddingRight: '4px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(24, 24, 27, 0.055)',
      color: isDark ? '#f4f4f5' : '#18181b'
    },
    '.cm-activeLine': {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(24, 24, 27, 0.032)'
    },
    '.cm-line': {
      lineHeight: '1.62'
    },
    '.cm-cursor': {
      borderLeftColor: isDark ? '#f4f4f5' : '#18181b'
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.16) !important' : 'rgba(24, 24, 27, 0.12) !important'
    },
    '.cm-tooltip-autocomplete': {
      backgroundColor: isDark ? 'var(--surface-popover-solid, #1e1e1c) !important' : '#ffffff !important',
      border: isDark ? '1px solid rgba(255,255,255,0.14) !important' : '1px solid rgba(24,24,27,0.12) !important',
      borderRadius: '8px !important',
      boxShadow: '0 8px 24px rgba(0,0,0,0.16) !important'
    },
    '.cm-tooltip-autocomplete > ul > li': {
      color: isDark ? '#e4e4e7' : '#18181b',
      padding: '4px 8px'
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.08)',
      color: isDark ? '#ffffff' : '#18181b'
    }
  }, { dark: isDark });

  return [surfaceTheme, syntaxHighlighting(isDark ? darkCmHighlight : lightCmHighlight)];
}

function initCodeMirror() {
  if (!codemirrorContainerRef.value || cmView) return;

  let debounceTimer = null;
  const updateListener = EditorView.updateListener.of((update) => {
    if (update.selectionSet || update.docChanged) {
      const head = update.state.selection.main.head;
      const detected = resolveActiveCssAnchorKey(update.state.doc.toString(), head, cssAnchors);
      if (detected) {
        activeCssAnchor.value = detected;
      }
    }
    if (update.docChanged) {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        isUpdatingFromCodeMirror = true;
        const text = update.state.doc.toString();
        handleCssTextChange(text);
        isUpdatingFromCodeMirror = false;
      }, 80);
    }
  });

  cmView = new EditorView({
    doc: rawCssText.value || '',
    extensions: [
      basicSetup,
      createCssColorGutterExtension(),
      css(),
      EditorView.lineWrapping,
      cmThemeCompartment.of(buildCmThemeExtension(isDarkModeActive())),
      keymap.of([indentWithTab]),
      updateListener
    ],
    parent: codemirrorContainerRef.value
  });

  activeCssAnchor.value = resolveActiveCssAnchorKey(rawCssText.value || '', 0, cssAnchors);

  if (!themeClassObserver && typeof MutationObserver !== 'undefined') {
    themeClassObserver = new MutationObserver(() => {
      if (!cmView) return;
      cmView.dispatch({
        effects: cmThemeCompartment.reconfigure(buildCmThemeExtension(isDarkModeActive()))
      });
    });
    themeClassObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode']
    });
  }
}

// ── CSS Source Mode Anchors Navigation ──
const activeCssAnchor = ref('root');
const anchorPopoverOpen = ref(false);
const cssJumpBarRef = ref(null);
const cssAnchors = CSS_ANCHOR_DEFS;

const activeCssAnchorForMaterial = computed(() => {
  const key = activeCssAnchor.value;
  if (key === 'root') return 'body';
  if (key === 'list') return 'ul';
  if (hasMaterialSupport(key)) return key;
  return 'h1';
});

function handleGlobalOutsideClick(e) {
  if (anchorPopoverOpen.value && cssJumpBarRef.value && !cssJumpBarRef.value.contains(e.target)) {
    anchorPopoverOpen.value = false;
  }
  if (footerMenuOpen.value && footerDropdownRef.value && !footerDropdownRef.value.contains(e.target)) {
    footerMenuOpen.value = false;
  }
}

function handleGlobalEscape(e) {
  if (e.key === 'Escape') {
    if (anchorPopoverOpen.value) anchorPopoverOpen.value = false;
    if (footerMenuOpen.value) footerMenuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleGlobalOutsideClick);
  document.addEventListener('keydown', handleGlobalEscape);
});

function scrollToCssAnchor(anchor) {
  if (!anchor) return;
  activeCssAnchor.value = anchor.chipKey || anchor.key;
  if (!cmView) return;

  const docText = cmView.state.doc.toString();
  const matched = findCssAnchorMatch(docText, anchor);

  if (matched) {
    const from = matched.from;
    const line = cmView.state.doc.lineAt(from);

    cmView.dispatch({
      selection: { anchor: from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      scrollIntoView: true
    });
    cmView.focus();
  } else {
    const textToInsert = `\n\n${anchor.template}\n`;
    const docLength = cmView.state.doc.length;
    cmView.dispatch({
      changes: { from: docLength, to: docLength, insert: textToInsert },
      selection: { anchor: docLength + textToInsert.length - 2 },
      effects: EditorView.scrollIntoView(docLength, { y: 'center' }),
      scrollIntoView: true
    });
    cmView.focus();
  }
}

watch(activeTab, (tab) => {
  anchorPopoverOpen.value = false;
  if (tab === 'code') {
    nextTick(() => {
      if (!cmView) {
        initCodeMirror();
      } else {
        const currentDoc = cmView.state.doc.toString();
        if (currentDoc !== rawCssText.value) {
          cmView.dispatch({
            changes: { from: 0, to: currentDoc.length, insert: rawCssText.value || '' }
          });
        }
        cmView.dispatch({
          effects: cmThemeCompartment.reconfigure(buildCmThemeExtension(isDarkModeActive()))
        });
      }
    });
  }
});

watch(rawCssText, (newVal) => {
  if (cmView && !isUpdatingFromCodeMirror) {
    const currentDoc = cmView.state.doc.toString();
    if (currentDoc !== newVal) {
      cmView.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: newVal || '' }
      });
    }
  }
});

onBeforeUnmount(() => {
  if (openBaselineTimer) {
    clearTimeout(openBaselineTimer);
    openBaselineTimer = null;
  }
  if (historyRecordTimer) clearTimeout(historyRecordTimer);
  if (appliedAllImgTimer) clearTimeout(appliedAllImgTimer);
  if (appliedAllSectionTimer) clearTimeout(appliedAllSectionTimer);
  document.removeEventListener('mousedown', handleGlobalOutsideClick);
  document.removeEventListener('keydown', handleGlobalEscape);
  if (themeClassObserver) {
    themeClassObserver.disconnect();
    themeClassObserver = null;
  }
  if (cmView) {
    cmView.destroy();
    cmView = null;
  }
});

function close() {
  emit('close');
}

const customizerBodyRef = ref(null);
const highlightedKey = ref('');
const inspectedSectionKey = computed(() =>
  props.activeInspectKey ? normalizeInspectorTargetKey(props.activeInspectKey) : ''
);

function scrollToSection(key) {
  const targetKey = normalizeInspectorTargetKey(key);
  emit('section-focus', targetKey);

  if (activeTab.value === 'code') {
    anchorPopoverOpen.value = false;
    nextTick(() => {
      if (!cmView) {
        initCodeMirror();
      }
      const docText = cmView ? cmView.state.doc.toString() : (rawCssText.value || '');
      const anchor = resolveCssAnchorForInspectKey(key, docText, cssAnchors);
      if (anchor) {
        scrollToCssAnchor(anchor);
      }
    });
    return;
  }

  activeTab.value = 'form';
  const targetGroup = resolveGroupForElement(targetKey, activeGroup.value);
  activeGroup.value = targetGroup;
  expandedSections.value = openAccordionSection(targetKey);

  const doScroll = () => {
    if (!customizerBodyRef.value) return false;
    const el = customizerBodyRef.value.querySelector(`[data-section="${targetKey}"]`);
    if (el) {
      const container = customizerBodyRef.value;
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();

      const relativeTop = elRect.top - containerRect.top + container.scrollTop;
      const targetScrollTop = relativeTop - 16;

      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'smooth'
      });

      highlightedKey.value = targetKey;
      setTimeout(() => {
        if (highlightedKey.value === targetKey) {
          highlightedKey.value = '';
        }
      }, 1600);
      return true;
    }
    return false;
  };

  nextTick(() => {
    if (!doScroll()) {
      setTimeout(doScroll, 100);
    }
  });
}

defineExpose({ scrollToSection });
</script>

<template>
  <aside class="theme-customizer-panel" :class="{ 'is-embedded': embedded }">
    <!-- Single-Row Compact Header -->
    <div class="customizer-header">
      <div class="header-theme-identity">
        <button
          v-if="embedded"
          type="button"
          class="header-collapse-btn"
          aria-label="收起样式编辑"
          title="收起样式编辑"
          @click="close"
        >
          <PanelRightClose :size="14" :stroke-width="1.85" />
        </button>
        <span
          v-else
          class="header-theme-dot"
          aria-hidden="true"
        ></span>
        <template v-if="isCustomTheme && isEditingThemeName">
          <input
            ref="themeNameInputRef"
            v-model="customThemeNameDraft"
            type="text"
            class="header-name-input"
            maxlength="40"
            placeholder="主题名称"
            aria-label="自定义主题名称"
            @keydown.enter.prevent="commitThemeNameRename(true)"
            @keydown.esc.prevent="cancelThemeNameRename"
            @blur="commitThemeNameRename(false)"
          />
          <button
            type="button"
            class="header-rename-btn is-confirm"
            aria-label="确认重命名"
            @mousedown.prevent="commitThemeNameRename(true)"
          >
            <Check :size="12" />
          </button>
        </template>
        <template v-else>
          <span
            class="header-theme-name"
            :title="displayThemeName"
            @dblclick="isCustomTheme && focusThemeNameInput()"
          >{{ displayThemeName }}</span>
          <button
            v-if="isCustomTheme"
            type="button"
            class="header-rename-btn"
            aria-label="修改主题名称"
            title="修改主题名称"
            @click="focusThemeNameInput"
          >
            <Pencil :size="12" />
          </button>
        </template>
      </div>

      <div class="customizer-header-right">
        <div class="compact-mode-switch" role="tablist" aria-label="编辑模式">
          <span
            class="compact-mode-glider"
            :class="activeTab === 'code' ? 'is-right' : 'is-left'"
            aria-hidden="true"
          ></span>
          <button
            type="button"
            role="tab"
            class="compact-mode-btn"
            :class="{ 'is-active': activeTab === 'form' }"
            :aria-selected="activeTab === 'form'"
            @click="activeTab = 'form'"
          >配置</button>
          <button
            type="button"
            role="tab"
            class="compact-mode-btn"
            :class="{ 'is-active': activeTab === 'code' }"
            :aria-selected="activeTab === 'code'"
            title="CSS 代码"
            aria-label="CSS 代码"
            @click="activeTab = 'code'"
          >CSS</button>
        </div>

        <button
          v-if="!embedded"
          type="button"
          class="close-btn"
          @click="close"
          aria-label="关闭主题编辑"
        >
          <X :size="15" />
        </button>
      </div>
    </div>

    <!-- Inspector Category Scope Bar (only in Visual Form Mode) -->
    <nav
      v-show="activeTab === 'form'"
      class="inspector-group-bar"
      role="tablist"
      aria-label="样式分类"
    >
      <span
        class="inspector-group-glider"
        :style="{ transform: `translate3d(${activeGroupIndex * 100}%, 0, 0)` }"
        aria-hidden="true"
      ></span>
      <button
        v-for="group in INSPECTOR_GROUPS"
        :key="group.id"
        type="button"
        role="tab"
        class="inspector-group-tab"
        :class="{ 'is-active': activeGroup === group.id }"
        :aria-selected="activeGroup === group.id"
        @click="selectInspectorGroup(group.id)"
      >
        {{ group.label }}
      </button>
    </nav>

    <!-- Mode 1: Form View (可视化配置) -->
    <div v-show="activeTab === 'form'" class="customizer-body" ref="customizerBodyRef">
      <!-- Dedicated Widgets Tab (文章头尾挂件：独立两张层级清晰的卡片) -->
      <template v-if="activeGroup === 'widgets'">
        <!-- Card 1: Header Widget -->
        <div
          class="style-section widget-slot-card"
          :class="{ 'has-widget': activeHeaderWidgetId !== 'none' }"
          data-section="global-widgets"
          data-widget-slot="header"
        >
          <div class="widget-slot-header">
            <div class="widget-slot-title-col">
              <span class="widget-slot-title">文章开头导读卡</span>
              <span v-if="activeHeaderWidgetId === 'none'" class="widget-slot-desc">正文顶部导读与栏目名片</span>
            </div>
            <button type="button" class="widget-choose-btn" @click="openMaterialModal('header_widget')">
              {{ activeHeaderWidgetId !== 'none' ? '更换' : '选择素材' }}
            </button>
          </div>

          <div v-if="activeHeaderWidgetId !== 'none'" class="widget-selected-bar">
            <span class="widget-selected-label">已选</span>
            <span class="widget-active-name">{{ getMaterialTemplateName(activeHeaderWidgetId) }}</span>
            <div class="widget-banner-actions">
              <button
                v-if="hasCustomWidgetContent(activeHeaderWidgetId)"
                type="button"
                class="reset-btn"
                @click="resetWidgetContent(activeHeaderWidgetId)"
              >重置文案</button>
              <button
                type="button"
                class="clear-widget-btn"
                aria-label="清除头部挂件"
                title="移除挂件"
                @click="updateGlobalWidget('headerWidgetId', 'none')"
              >
                <X :size="12" />
              </button>
            </div>
          </div>

          <div v-if="activeHeaderWidgetSchema" class="widget-editor-panel">
            <label
              v-for="field in activeHeaderWidgetSchema.fields"
              :key="field.key"
              class="style-field style-field-wide"
            >
              <span class="field-label">{{ field.label }}</span>
              <textarea
                v-if="field.type === 'textarea'"
                :rows="field.rows || 2"
                :value="getWidgetFieldValue(field)"
                :placeholder="field.placeholder || ''"
                class="widget-textarea"
                @input="updateGlobalWidget(field.key, $event.target.value)"
              ></textarea>
              <input
                v-else
                type="text"
                :value="getWidgetFieldValue(field)"
                :placeholder="field.placeholder || ''"
                class="widget-text-input"
                @input="updateGlobalWidget(field.key, $event.target.value)"
              />
            </label>

            <div v-if="activeHeaderWidgetSchema.image" class="widget-image-field">
              <span class="field-label">{{ activeHeaderWidgetSchema.image.label }}</span>
              <div class="widget-image-row">
                <div
                  class="widget-image-thumb"
                  :class="`is-${activeHeaderWidgetSchema.image.shape || 'square'}`"
                >
                  <img
                    v-if="getWidgetImageUrl(activeHeaderWidgetSchema.image.key)"
                    :src="getWidgetImageUrl(activeHeaderWidgetSchema.image.key)"
                    :alt="activeHeaderWidgetSchema.image.label"
                  />
                  <ImageIcon v-else :size="16" class="widget-image-placeholder-icon" />
                </div>
                <div class="widget-image-meta">
                  <span class="widget-image-hint">{{ activeHeaderWidgetSchema.image.hint }}</span>
                  <div class="widget-image-actions">
                    <button
                      type="button"
                      class="widget-upload-btn"
                      :disabled="widgetImageUploadingKey === activeHeaderWidgetSchema.image.key"
                      @click="triggerWidgetImageUpload(activeHeaderWidgetSchema.image.key)"
                    >
                      <Upload :size="12" />
                      <span>{{ widgetImageUploadingKey === activeHeaderWidgetSchema.image.key ? '上传中...' : (getWidgetImageUrl(activeHeaderWidgetSchema.image.key) ? '更换图片' : '上传图片') }}</span>
                    </button>
                    <button
                      v-if="getWidgetImageUrl(activeHeaderWidgetSchema.image.key)"
                      type="button"
                      class="widget-remove-img-btn"
                      @click="handleWidgetImageUrlInput(activeHeaderWidgetSchema.image.key, '')"
                    >移除</button>
                  </div>
                </div>
              </div>
              <input
                type="text"
                :value="getWidgetImageUrl(activeHeaderWidgetSchema.image.key).startsWith('data:') ? '' : getWidgetImageUrl(activeHeaderWidgetSchema.image.key)"
                :placeholder="getWidgetImageUrl(activeHeaderWidgetSchema.image.key).startsWith('data:') ? '已使用本地上传图片（也可粘贴图片 URL 替换）' : '或粘贴图片链接 https://...'"
                class="widget-text-input widget-url-input"
                @change="handleWidgetImageUrlInput(activeHeaderWidgetSchema.image.key, $event.target.value)"
              />
              <span v-if="widgetImageErrorMap[activeHeaderWidgetSchema.image.key]" class="widget-field-error">
                {{ widgetImageErrorMap[activeHeaderWidgetSchema.image.key] }}
              </span>
            </div>
          </div>
        </div>

        <!-- Card 2: Footer Widget -->
        <div
          class="style-section widget-slot-card"
          :class="{ 'has-widget': activeFooterWidgetId !== 'none' }"
          data-widget-slot="footer"
        >
          <div class="widget-slot-header">
            <div class="widget-slot-title-col">
              <span class="widget-slot-title">文末名片 / 关注引导</span>
              <span v-if="activeFooterWidgetId === 'none'" class="widget-slot-desc">文末点赞关注、署名或往期推荐</span>
            </div>
            <button type="button" class="widget-choose-btn" @click="openMaterialModal('footer_widget')">
              {{ activeFooterWidgetId !== 'none' ? '更换' : '选择素材' }}
            </button>
          </div>

          <div v-if="activeFooterWidgetId !== 'none'" class="widget-selected-bar">
            <span class="widget-selected-label">已选</span>
            <span class="widget-active-name">{{ getMaterialTemplateName(activeFooterWidgetId) }}</span>
            <div class="widget-banner-actions">
              <button
                v-if="hasCustomWidgetContent(activeFooterWidgetId)"
                type="button"
                class="reset-btn"
                @click="resetWidgetContent(activeFooterWidgetId)"
              >重置文案</button>
              <button
                type="button"
                class="clear-widget-btn"
                aria-label="清除文末挂件"
                title="移除挂件"
                @click="updateGlobalWidget('footerWidgetId', 'none')"
              >
                <X :size="12" />
              </button>
            </div>
          </div>

          <div v-if="activeFooterWidgetSchema" class="widget-editor-panel">
            <label
              v-for="field in activeFooterWidgetSchema.fields"
              :key="field.key"
              class="style-field style-field-wide"
            >
              <span class="field-label">{{ field.label }}</span>
              <textarea
                v-if="field.type === 'textarea'"
                :rows="field.rows || 2"
                :value="getWidgetFieldValue(field)"
                :placeholder="field.placeholder || ''"
                class="widget-textarea"
                @input="updateGlobalWidget(field.key, $event.target.value)"
              ></textarea>
              <input
                v-else
                type="text"
                :value="getWidgetFieldValue(field)"
                :placeholder="field.placeholder || ''"
                class="widget-text-input"
                @input="updateGlobalWidget(field.key, $event.target.value)"
              />
            </label>

            <div v-if="activeFooterWidgetSchema.image" class="widget-image-field">
              <span class="field-label">{{ activeFooterWidgetSchema.image.label }}</span>
              <div class="widget-image-row">
                <div
                  class="widget-image-thumb"
                  :class="`is-${activeFooterWidgetSchema.image.shape || 'square'}`"
                >
                  <img
                    v-if="getWidgetImageUrl(activeFooterWidgetSchema.image.key)"
                    :src="getWidgetImageUrl(activeFooterWidgetSchema.image.key)"
                    :alt="activeFooterWidgetSchema.image.label"
                  />
                  <ImageIcon v-else :size="16" class="widget-image-placeholder-icon" />
                </div>
                <div class="widget-image-meta">
                  <span class="widget-image-hint">{{ activeFooterWidgetSchema.image.hint }}</span>
                  <div class="widget-image-actions">
                    <button
                      type="button"
                      class="widget-upload-btn"
                      :disabled="widgetImageUploadingKey === activeFooterWidgetSchema.image.key"
                      @click="triggerWidgetImageUpload(activeFooterWidgetSchema.image.key)"
                    >
                      <Upload :size="12" />
                      <span>{{ widgetImageUploadingKey === activeFooterWidgetSchema.image.key ? '上传中...' : (getWidgetImageUrl(activeFooterWidgetSchema.image.key) ? '更换图片' : '上传图片') }}</span>
                    </button>
                    <button
                      v-if="getWidgetImageUrl(activeFooterWidgetSchema.image.key)"
                      type="button"
                      class="widget-remove-img-btn"
                      @click="handleWidgetImageUrlInput(activeFooterWidgetSchema.image.key, '')"
                    >移除</button>
                  </div>
                </div>
              </div>
              <input
                type="text"
                :value="getWidgetImageUrl(activeFooterWidgetSchema.image.key).startsWith('data:') ? '' : getWidgetImageUrl(activeFooterWidgetSchema.image.key)"
                :placeholder="getWidgetImageUrl(activeFooterWidgetSchema.image.key).startsWith('data:') ? '已使用本地上传图片（也可粘贴图片 URL 替换）' : '或粘贴图片链接 https://...'"
                class="widget-text-input widget-url-input"
                @change="handleWidgetImageUrlInput(activeFooterWidgetSchema.image.key, $event.target.value)"
              />
              <span v-if="widgetImageErrorMap[activeFooterWidgetSchema.image.key]" class="widget-field-error">
                {{ widgetImageErrorMap[activeFooterWidgetSchema.image.key] }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Focused Element Sections for Current Group -->
      <div
        v-for="el in activeGroupElements"
        :key="el.key"
        class="style-section"
        :class="{
          'is-inspected': inspectedSectionKey === el.key,
          'is-highlighted': highlightedKey === el.key,
          'is-collapsed': !isSectionExpanded(el.key)
        }"
        :data-section="el.key"
      >
        <div class="section-header-row" :class="{ 'has-collapsed-material': hasActiveMaterial(el.key) && !isSectionExpanded(el.key) }">
          <button
            type="button"
            class="section-toggle-btn"
            :aria-expanded="isSectionExpanded(el.key)"
            @click="toggleSection(el.key)"
          >
            <ChevronDown
              :size="13"
              class="section-chevron"
              :class="{ 'is-collapsed': !isSectionExpanded(el.key) }"
            />
            <span class="section-title-stack">
              <span class="section-title-line">
                <span class="section-title-text">{{ sectionDisplayTitle(el) }}</span>
                <span
                  v-if="el.key === 'img' && selectedImageIndex !== null"
                  class="section-instance-index"
                >#{{ selectedImageIndex + 1 }}</span>
                <span
                  v-if="inspectedSectionKey === el.key"
                  class="section-inspected-tag"
                >
                  当前
                </span>
                <span
                  v-if="el.key === 'img' && selectedImageIndex === null && totalImageOverridesCount > 0 && isSectionExpanded(el.key)"
                  class="section-scope-count"
                >{{ totalImageOverridesCount }}张单独</span>
                <span
                  v-if="!hasActiveMaterial(el.key) && !isSectionExpanded(el.key)"
                  class="section-inline-preview"
                >
                  <span
                    v-if="getSectionSwatch(el.key)"
                    class="section-preview-dot"
                    :style="{ backgroundColor: getSectionSwatch(el.key) }"
                    aria-hidden="true"
                  ></span>
                  <span class="section-preview-meta">{{ getSectionSummary(el.key) }}</span>
                </span>
              </span>
              <span
                v-if="hasActiveMaterial(el.key) && !isSectionExpanded(el.key)"
                class="section-collapsed-material"
                :title="getMaterialTemplateName(getStyle(el.key).materialTemplateId)"
              >
                <span class="section-collapsed-material-dot" aria-hidden="true"></span>
                <span class="section-collapsed-material-name">{{ getMaterialTemplateName(getStyle(el.key).materialTemplateId) }}</span>
              </span>
            </span>
          </button>

          <div class="header-action-group">
            <button
              v-if="hasMaterialSupport(el.key) && !(hasActiveMaterial(el.key) && isSectionExpanded(el.key))"
              type="button"
              class="section-magic-btn"
              :class="{ 'has-material': hasActiveMaterial(el.key) }"
              @click.stop="openMaterialModal(el.key)"
              :title="`选择${getMaterialTypeLabel(el.key)}素材模版`"
            >
              <span>素材</span>
            </button>
            <button
              v-if="el.key === 'img' && currentImageHasOverride && isSectionExpanded(el.key)"
              type="button"
              class="section-scope-link-btn"
              title="取消此图单独样式，跟随统一设置"
              @click.stop="resetCurrentImageToGlobal"
            >还原</button>
            <button
              type="button"
              class="section-apply-all-btn"
              :class="{ 'is-done': appliedAllSectionKey === el.key || (el.key === 'img' && appliedAllImgFeedback) }"
              :title="getApplyAllTitle(el.key)"
              @click.stop="applySectionToAll(el.key)"
            >{{ getApplyAllLabel(el.key) }}</button>
            <button
              v-if="hasSectionOverrides(el.key)"
              type="button"
              class="section-reset-icon-btn"
              title="重置此项"
              aria-label="重置此项"
              @click.stop="resetCategory(el.key)"
            >
              <RotateCcw :size="12" />
            </button>
          </div>
        </div>

        <div v-show="isSectionExpanded(el.key)" class="section-content">
          <!-- Active Material Strip — sleek single-line property bar -->
          <div
            v-if="hasMaterialSupport(el.key) && getStyle(el.key).materialTemplateId && getStyle(el.key).materialTemplateId !== 'none'"
            class="active-material-banner"
          >
            <div class="active-material-header">
              <button
                type="button"
                class="active-material-trigger"
                :title="`当前素材：${getMaterialTemplateName(getStyle(el.key).materialTemplateId)}（点击更换）`"
                @click="openMaterialModal(el.key)"
              >
                <Layers :size="12" class="active-material-icon" aria-hidden="true" />
                <span class="banner-name">{{ getMaterialTemplateName(getStyle(el.key).materialTemplateId) }}</span>
                <span class="banner-swap-hint">更换</span>
              </button>
              <button
                type="button"
                class="clear-material-btn"
                title="清除素材"
                aria-label="清除素材"
                @click="clearMaterial(el.key)"
              >
                <X :size="12" />
              </button>
            </div>
            <div v-if="hasPrefixOption(getStyle(el.key).materialTemplateId)" class="material-prefix-row">
              <span class="prefix-label">标牌前缀</span>
              <input
                type="text"
                :value="getStyle(el.key).materialPrefix || (el.key === 'h1' ? 'PART' : 'SECTION')"
                @input="updateStyle(el.key, 'materialPrefix', $event.target.value)"
                placeholder="如 PART / SECTION"
                class="prefix-input-field"
              />
            </div>
            <div v-if="hasTableTitleOption(getStyle(el.key).materialTemplateId)" class="material-prefix-row">
              <span class="prefix-label">表头文案</span>
              <input
                type="text"
                :value="getStyle(el.key).materialTitle !== undefined ? getStyle(el.key).materialTitle : getDefaultTableTitle(getStyle(el.key).materialTemplateId)"
                @input="updateStyle(el.key, 'materialTitle', $event.target.value)"
                :placeholder="getDefaultTableTitle(getStyle(el.key).materialTemplateId)"
                class="prefix-input-field"
              />
            </div>
          </div>

          <!-- Dedicated Body Customizer Section (页面画布) -->
          <div v-if="el.key === 'body'" class="style-controls">
            <div class="style-field">
              <span class="field-label">页面底色</span>
              <ThemeColorField
                :modelValue="getStyle('body').backgroundColor || '#ffffff'"
                fallback="#ffffff"
                :swatches="themePaletteSwatches"
                ariaLabel="页面底色"
                @update:modelValue="v => updateStyle('body', 'backgroundColor', v)"
              />
            </div>

            <div class="style-field">
              <ThemeUnitField
                label="页边距"
                :modelValue="getStyle('body').padding || '5px'"
                defaultUnit="px"
                placeholder="5px"
                :presets="[5, 12, 20]"
                :min="0"
                :max="64"
                :step="1"
                @update:modelValue="v => updateStyle('body', 'padding', v)"
              />
            </div>

            <label class="style-field style-field-wide">
              <span class="field-label">字体</span>
              <select
                :value="getStyle('body').fontFamily || '-apple-system, BlinkMacSystemFont, \'PingFang SC\', \'Hiragino Sans GB\', \'Microsoft YaHei\', sans-serif'"
                @change="updateStyle('body', 'fontFamily', $event.target.value)"
                class="style-select"
              >
                <option value="-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif">山海经典</option>
                <option value="'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">现代黑体</option>
                <option value="'PingFang SC', 'Microsoft YaHei', sans-serif">微软雅黑</option>
                <option value="'Songti SC', 'SimSun', STSong, serif">典雅宋体</option>
                <option value="'Kaiti SC', 'KaiTi', STKaiti, serif">温润楷体</option>
                <option value="Georgia, 'Times New Roman', serif">优雅衬线</option>
              </select>
            </label>
          </div>

          <!-- Dedicated Paragraph Customizer (正文段落) -->
          <div v-else-if="el.key === 'p'" class="style-controls">
            <div class="style-field">
              <span class="field-label">文字色</span>
              <ThemeColorField
                :modelValue="getStyle('p').color || getStyle('body').color || '#2b2b2b'"
                fallback="#2b2b2b"
                :swatches="themePaletteSwatches"
                ariaLabel="正文文字色"
                @update:modelValue="v => updateStyle('p', 'color', v)"
              />
            </div>

            <div class="style-field">
              <span class="field-label">对齐</span>
              <div class="segmented-align-group" role="group" aria-label="段落对齐方式">
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': (getStyle('p').textAlign || 'left') === 'left' }"
                  title="左对齐"
                  aria-label="左对齐"
                  @click="updateStyle('p', 'textAlign', 'left')"
                ><AlignLeft :size="13" /></button>
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': getStyle('p').textAlign === 'center' }"
                  title="居中对齐"
                  aria-label="居中对齐"
                  @click="updateStyle('p', 'textAlign', 'center')"
                ><AlignCenter :size="13" /></button>
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': getStyle('p').textAlign === 'right' }"
                  title="右对齐"
                  aria-label="右对齐"
                  @click="updateStyle('p', 'textAlign', 'right')"
                ><AlignRight :size="13" /></button>
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': getStyle('p').textAlign === 'justify' }"
                  title="两端对齐"
                  aria-label="两端对齐"
                  @click="updateStyle('p', 'textAlign', 'justify')"
                ><AlignJustify :size="13" /></button>
              </div>
            </div>

            <div class="style-field">
              <ThemeUnitField
                label="字号"
                :modelValue="getStyle('p').fontSize || defaultPFontSize"
                defaultUnit="px"
                :placeholder="defaultPFontSize"
                :presets="[14, 15, 16, 17]"
                :min="12"
                :max="28"
                :step="1"
                @update:modelValue="v => updateStyle('p', 'fontSize', v)"
              />
            </div>

            <div class="style-field">
              <ThemeUnitField
                label="行高"
                :modelValue="getStyle('p').lineHeight || '1.75'"
                defaultUnit=""
                displayUnit="倍"
                placeholder="1.75"
                :presets="[1.5, 1.75, 2.0]"
                :min="1.1"
                :max="3.0"
                :step="0.05"
                :precision="2"
                @update:modelValue="v => updateStyle('p', 'lineHeight', v)"
              />
            </div>

            <div class="style-field-wide advanced-disclosure-row">
              <button
                type="button"
                class="advanced-disclosure-btn"
                :aria-expanded="showMoreParagraph"
                @click="showMoreParagraph = !showMoreParagraph"
              >
                <span>{{ showMoreParagraph ? '收起间距微调' : '字间距与首行缩进' }}</span>
                <ChevronDown :size="12" class="advanced-disclosure-chevron" :class="{ 'is-open': showMoreParagraph }" />
              </button>
            </div>

            <template v-if="showMoreParagraph">
              <label class="style-field">
                <span class="field-label">字间距</span>
                <input
                  type="text"
                  :value="getStyle('p').letterSpacing || '0.05em'"
                  @input="updateStyle('p', 'letterSpacing', $event.target.value)"
                  placeholder="0.05em"
                  class="value-input"
                />
              </label>

              <label class="style-field">
                <span class="field-label">首行缩进</span>
                <input
                  type="text"
                  :value="getStyle('p').textIndent || '0'"
                  @input="updateStyle('p', 'textIndent', $event.target.value)"
                  placeholder="0"
                  class="value-input"
                />
              </label>
            </template>
          </div>

          <div
            v-else
            class="style-controls"
            :class="{
              'table-style-controls': el.key === 'table',
              'heading-style-controls': ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(el.key)
            }"
          >
          <!-- 1. Dedicated Code Block Customizer (只支持代码主题、Mac风格、字号、行高、字间距、字体族、行内代码配色) -->
          <template v-if="el.key === 'code' || el.key === 'pre'">
            <!-- Code Theme Selector (Full-width hero control so long theme names stay readable) -->
            <label class="style-field style-field-wide">
              <span class="field-label">高亮主题</span>
              <select
                :value="localStyles.code?.codeThemeId || props.codeThemeId || 'mdnice-classic'"
                @change="e => { updateStyle('code', 'codeThemeId', e.target.value); emit('update:codeThemeId', e.target.value); }"
                class="style-select"
              >
                <option v-for="ct in codeThemes" :key="ct.id" :value="ct.id">
                  {{ ct.name }}
                </option>
              </select>
            </label>

            <!-- Mac Style Terminal Dots Toggle (Compact 1-column switch) -->
            <label class="style-field">
              <span class="field-label">Mac 顶栏</span>
              <div class="mac-style-toggle-row">
                <button
                  type="button"
                  class="mac-toggle-btn"
                  :class="{ 'is-active': localStyles.code?.macStyle !== false }"
                  :aria-pressed="localStyles.code?.macStyle !== false"
                  @click="updateStyle('code', 'macStyle', !(localStyles.code?.macStyle !== false))"
                >
                  <span class="mac-dots-preview" aria-hidden="true">
                    <span class="mac-dot red"></span>
                    <span class="mac-dot yellow"></span>
                    <span class="mac-dot green"></span>
                  </span>
                  <span>{{ (localStyles.code?.macStyle !== false) ? '启用' : '关闭' }}</span>
                </button>
              </div>
            </label>

            <!-- Language Badge Toggle (Compact 1-column switch paired with Mac bar) -->
            <label class="style-field">
              <span class="field-label">语言标签</span>
              <div class="mac-style-toggle-row">
                <button
                  type="button"
                  class="mac-toggle-btn"
                  :class="{ 'is-active': localStyles.code?.showLang === true }"
                  :aria-pressed="localStyles.code?.showLang === true"
                  @click="updateStyle('code', 'showLang', !(localStyles.code?.showLang === true))"
                >
                  <span class="lang-badge-chip" aria-hidden="true">JS</span>
                  <span>{{ (localStyles.code?.showLang === true) ? '显示' : '隐藏' }}</span>
                </button>
              </div>
            </label>

            <!-- Code Font Size -->
            <div class="style-field">
              <ThemeUnitField
                label="字号"
                :modelValue="getStyle('code').fontSize || '13px'"
                defaultUnit="px"
                placeholder="13px"
                :presets="[12, 13, 14]"
                :min="10"
                :max="22"
                :step="1"
                @update:modelValue="v => updateStyle('code', 'fontSize', v)"
              />
            </div>

            <!-- Code Line Height -->
            <div class="style-field">
              <ThemeUnitField
                label="行高"
                :modelValue="getStyle('code').lineHeight || '1.6'"
                defaultUnit=""
                displayUnit="倍"
                placeholder="1.6"
                :presets="[1.4, 1.6, 1.8]"
                :min="1.0"
                :max="3.0"
                :step="0.1"
                :precision="1"
                @update:modelValue="v => updateStyle('code', 'lineHeight', v)"
              />
            </div>

            <!-- Code Letter Spacing -->
            <div class="style-field">
              <ThemeUnitField
                label="字距"
                :modelValue="getStyle('code').letterSpacing || '0px'"
                defaultUnit="px"
                placeholder="0px"
                :presets="[0, 0.5, 1]"
                :min="-1"
                :max="6"
                :step="0.5"
                :precision="1"
                @update:modelValue="v => updateStyle('code', 'letterSpacing', v)"
              />
            </div>

            <!-- Code Font Family (Paired side-by-side with letterSpacing) -->
            <label class="style-field">
              <span class="field-label">字体</span>
              <select
                :value="getStyle('code').fontFamily || '&quot;SF Mono&quot;, Consolas, Monaco, monospace'"
                @change="updateStyle('code', 'fontFamily', $event.target.value)"
                class="style-select"
              >
                <option value="&quot;SF Mono&quot;, Consolas, Monaco, monospace">SF Mono (苹果风格)</option>
                <option value="&quot;Fira Code&quot;, Menlo, monospace">Fira Code (编程连字)</option>
                <option value="&quot;JetBrains Mono&quot;, monospace">JetBrains Mono (极客字体)</option>
                <option value="Consolas, Monaco, monospace">Consolas (经典 Windows)</option>
              </select>
            </label>
          </template>

          <!-- 1b. Dedicated Inline Code Customizer (行内代码) -->
          <template v-else-if="el.key === 'inline-code'">
            <div class="style-field">
              <span class="field-label">文字色</span>
              <ThemeColorField
                :modelValue="getStyle('code').color || '#bb2243'"
                fallback="#bb2243"
                :swatches="themePaletteSwatches"
                ariaLabel="行内代码文字色"
                @update:modelValue="v => updateStyle('code', 'color', v)"
              />
            </div>

            <div class="style-field">
              <span class="field-label">背景色</span>
              <ThemeColorField
                :modelValue="getStyle('code').backgroundColor || '#f5f7fa'"
                fallback="#f5f7fa"
                :swatches="themePaletteSwatches"
                ariaLabel="行内代码背景色"
                @update:modelValue="v => updateStyle('code', 'backgroundColor', v)"
              />
            </div>

            <div class="style-field">
              <ThemeUnitField
                label="圆角"
                :modelValue="getStyle('code').borderRadius || '5px'"
                defaultUnit="px"
                placeholder="5px"
                :presets="[0, 4, 6]"
                :min="0"
                :max="16"
                :step="1"
                @update:modelValue="v => updateStyle('code', 'borderRadius', v)"
              />
            </div>
          </template>

          <!-- 2. Dedicated Unified Table Customizer (合并表格 table / th / td 统一设置) -->
          <template v-else-if="el.key === 'table'">
            <div class="table-customizer-grid">
              <!-- Subsection 1: 表头样式 (th) -->
              <div class="table-sub-group">
                <span class="table-sub-title">表头样式 (th)</span>
                <div class="table-sub-fields">
                  <div class="style-field">
                    <span class="field-label">表头背景</span>
                    <ThemeColorField
                      :modelValue="getStyle('th').backgroundColor || getStyle('table').headerBg || '#f8fafc'"
                      fallback="#f8fafc"
                      :swatches="themePaletteSwatches"
                      ariaLabel="表头背景色"
                      @update:modelValue="v => { updateStyle('th', 'backgroundColor', v); updateStyle('table', 'headerBg', v); }"
                    />
                  </div>

                  <div class="style-field">
                    <span class="field-label">表头文字</span>
                    <ThemeColorField
                      :modelValue="getStyle('th').color || '#18181b'"
                      fallback="#18181b"
                      :swatches="themePaletteSwatches"
                      ariaLabel="表头文字色"
                      @update:modelValue="v => updateStyle('th', 'color', v)"
                    />
                  </div>

                  <label class="style-field">
                    <span class="field-label">表头字重</span>
                    <input
                      type="text"
                      :value="getStyle('th').fontWeight || '700'"
                      @input="updateStyle('th', 'fontWeight', $event.target.value)"
                      class="value-input"
                      placeholder="700 / bold"
                    />
                  </label>
                </div>
              </div>

              <!-- Subsection 2: 内容单元格 (td) 与边框 -->
              <div class="table-sub-group">
                <span class="table-sub-title">内容单元格与边框 (td / table)</span>
                <div class="table-sub-fields">
                  <div class="style-field">
                    <span class="field-label">单元格文字</span>
                    <ThemeColorField
                      :modelValue="getStyle('td').color || '#27272a'"
                      fallback="#27272a"
                      :swatches="themePaletteSwatches"
                      ariaLabel="单元格文字色"
                      @update:modelValue="v => updateStyle('td', 'color', v)"
                    />
                  </div>

                  <div class="style-field">
                    <span class="field-label">网格边框色</span>
                    <ThemeColorField
                      :modelValue="getStyle('td').borderColor || getStyle('table').borderColor || '#e4e4e7'"
                      fallback="#e4e4e7"
                      :swatches="themePaletteSwatches"
                      ariaLabel="表格网格边框色"
                      @update:modelValue="v => { updateStyle('td', 'borderColor', v); updateStyle('table', 'borderColor', v); }"
                    />
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- 3. Standard Element Controls (For headings, blockquote, inline, img, etc.) -->
          <template v-else>
            <!-- Color (文字色 / 标题色) -->
            <div class="style-field" v-if="getStyle(el.key).color !== undefined || /^h[1-6]$/.test(el.key)">
              <span class="field-label">{{ /^h[1-6]$/.test(el.key) ? '标题色' : '文字色' }}</span>
              <ThemeColorField
                :modelValue="getStyle(el.key).color || '#2775b6'"
                fallback="#2775b6"
                :swatches="themePaletteSwatches"
                :ariaLabel="`${sectionDisplayTitle(el)}颜色`"
                @update:modelValue="v => updateStyle(el.key, 'color', v)"
              />
            </div>

            <!-- Background -->
            <div class="style-field" v-if="getStyle(el.key).backgroundColor !== undefined">
              <span class="field-label">{{ el.key === 'mark' ? '高亮底色' : '背景色' }}</span>
              <ThemeColorField
                :modelValue="getStyle(el.key).backgroundColor || '#f8fafc'"
                fallback="#f8fafc"
                :swatches="themePaletteSwatches"
                :ariaLabel="`${sectionDisplayTitle(el)}背景色`"
                @update:modelValue="v => updateStyle(el.key, 'backgroundColor', v)"
              />
            </div>

            <!-- Border color -->
            <div class="style-field" v-if="getStyle(el.key).borderLeftColor !== undefined || getStyle(el.key).borderColor !== undefined">
              <span class="field-label">{{ el.key === 'hr' ? '线条色' : '边框色' }}</span>
              <ThemeColorField
                :modelValue="getStyle(el.key).borderLeftColor || getStyle(el.key).borderColor || '#d0d7de'"
                fallback="#d0d7de"
                :swatches="themePaletteSwatches"
                :ariaLabel="`${sectionDisplayTitle(el)}边框色`"
                @update:modelValue="v => updateStyle(el.key, getStyle(el.key).borderLeftColor !== undefined ? 'borderLeftColor' : 'borderColor', v)"
              />
            </div>

            <!-- Table Header / Accent Background -->
            <div class="style-field" v-if="getStyle(el.key).headerBg !== undefined">
              <span class="field-label">表头底色</span>
              <ThemeColorField
                :modelValue="getStyle(el.key).headerBg || '#f8fafc'"
                fallback="#f8fafc"
                :swatches="themePaletteSwatches"
                ariaLabel="表头底色"
                @update:modelValue="v => updateStyle(el.key, 'headerBg', v)"
              />
            </div>

            <!-- Blockquote text color -->
            <div class="style-field" v-if="getStyle(el.key).textColor !== undefined">
              <span class="field-label">文字色</span>
              <ThemeColorField
                :modelValue="getStyle(el.key).textColor || '#57606a'"
                fallback="#57606a"
                :swatches="themePaletteSwatches"
                ariaLabel="引用文字色"
                @update:modelValue="v => updateStyle(el.key, 'textColor', v)"
              />
            </div>

            <!-- Font size -->
            <div class="style-field" v-if="getStyle(el.key).fontSize !== undefined || /^h[1-6]$/.test(el.key)">
              <ThemeUnitField
                label="字号"
                :modelValue="getStyle(el.key).fontSize || defaultHeadingSize(el.key)"
                defaultUnit="px"
                :placeholder="defaultHeadingSize(el.key)"
                :presets="headingFontPresets(el.key)"
                :min="11"
                :max="42"
                :step="1"
                @update:modelValue="v => updateStyle(el.key, 'fontSize', v)"
              />
            </div>

            <!-- Font weight -->
            <label class="style-field" v-if="getStyle(el.key).fontWeight !== undefined || /^h[1-6]$/.test(el.key)">
              <span class="field-label">字重</span>
              <input
                type="text"
                :value="getStyle(el.key).fontWeight || '700'"
                @input="updateStyle(el.key, 'fontWeight', $event.target.value)"
                class="value-input"
                placeholder="700 / bold"
              />
            </label>

            <!-- Line height -->
            <div class="style-field" v-if="getStyle(el.key).lineHeight !== undefined || /^h[1-6]$/.test(el.key)">
              <ThemeUnitField
                label="行高"
                :modelValue="getStyle(el.key).lineHeight || '1.5'"
                defaultUnit=""
                displayUnit="倍"
                placeholder="1.5"
                :min="1.0"
                :max="3.0"
                :step="0.05"
                :precision="2"
                @update:modelValue="v => updateStyle(el.key, 'lineHeight', v)"
              />
            </div>

            <!-- Text alignment (compact 1-column icon segmented control matching paragraph alignment) -->
            <div class="style-field" v-if="getStyle(el.key).textAlign !== undefined || /^h[1-6]$/.test(el.key)">
              <span class="field-label">对齐</span>
              <div class="segmented-align-group" role="group" :aria-label="`${sectionDisplayTitle(el)}对齐方式`">
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': (getStyle(el.key).textAlign || 'left') === 'left' }"
                  title="左对齐"
                  aria-label="左对齐"
                  @click="updateStyle(el.key, 'textAlign', 'left')"
                ><AlignLeft :size="13" /></button>
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': getStyle(el.key).textAlign === 'center' }"
                  title="居中对齐"
                  aria-label="居中对齐"
                  @click="updateStyle(el.key, 'textAlign', 'center')"
                ><AlignCenter :size="13" /></button>
                <button
                  type="button"
                  class="segmented-align-btn"
                  :class="{ 'is-active': getStyle(el.key).textAlign === 'right' }"
                  title="右对齐"
                  aria-label="右对齐"
                  @click="updateStyle(el.key, 'textAlign', 'right')"
                ><AlignRight :size="13" /></button>
              </div>
            </div>

            <!-- Image controls (for img element) -->
            <template v-if="el.key === 'img'">
              <!-- Image alignment -->
              <div class="style-field style-field-wide">
                <span class="field-label">对齐</span>
                <div class="segmented-align-group" role="group" aria-label="图片对齐">
                  <button
                    type="button"
                    class="segmented-align-btn is-labeled"
                    :class="{ 'is-active': activeImgStyle.margin === '0 auto 0 0' }"
                    @click="updateImageControl('margin', '0 auto 0 0')"
                  >居左</button>
                  <button
                    type="button"
                    class="segmented-align-btn is-labeled"
                    :class="{ 'is-active': activeImgStyle.margin === '0 auto' }"
                    @click="updateImageControl('margin', '0 auto')"
                  >居中</button>
                  <button
                    type="button"
                    class="segmented-align-btn is-labeled"
                    :class="{ 'is-active': activeImgStyle.margin === '0 0 0 auto' }"
                    @click="updateImageControl('margin', '0 0 0 auto')"
                  >居右</button>
                </div>
              </div>

              <!-- Image border radius (free input + presets + px/% toggle) -->
              <div class="style-field">
                <ThemeUnitField
                  label="圆角"
                  :modelValue="activeImgStyle.borderRadius || '0px'"
                  defaultUnit="px"
                  :units="['px', '%']"
                  placeholder="0px"
                  :presets="[0, 8, 16]"
                  :min="0"
                  :max="100"
                  :step="1"
                  @update:modelValue="v => updateImageControl('borderRadius', v || '0px')"
                />
              </div>

              <!-- Image max width (free input + presets + %/px toggle) -->
              <div class="style-field">
                <ThemeUnitField
                  label="宽度"
                  :modelValue="activeImgStyle.maxWidth || '100%'"
                  defaultUnit="%"
                  :units="['%', 'px']"
                  placeholder="100%"
                  :presets="[50, 80, 100]"
                  :min="10"
                  :max="1200"
                  :step="5"
                  @update:modelValue="v => updateImageControl('maxWidth', v || '100%')"
                />
              </div>

              <!-- Image box shadow (free CSS input + presets) -->
              <div class="style-field">
                <ThemeComboField
                  label="阴影"
                  :modelValue="activeImgStyle.boxShadow || 'none'"
                  :options="IMG_SHADOW_OPTIONS"
                  placeholder="0 6px 20px rgba(0,0,0,.12)"
                  @update:modelValue="v => updateImageControl('boxShadow', v || 'none')"
                />
              </div>

              <!-- Image border (free CSS input + presets) -->
              <div class="style-field">
                <ThemeComboField
                  label="边框"
                  :modelValue="activeImgStyle.border || 'none'"
                  :options="IMG_BORDER_OPTIONS"
                  placeholder="1px solid #e1e4e8"
                  @update:modelValue="v => updateImageControl('border', v || 'none')"
                />
              </div>
            </template>

            <!-- Generic custom properties -->
            <label
              v-for="prop in otherProps(el.key)"
              :key="prop"
              class="style-field"
            >
              <span class="field-label">{{ propLabel(prop) }}</span>
              <div class="color-row">
                <input
                  type="text"
                  :value="getStyle(el.key)[prop]"
                  @input="updateStyle(el.key, prop, $event.target.value)"
                  class="value-input"
                />
              </div>
            </label>
          </template>
        </div>
        </div>
      </div>
    </div>

    <!-- Mode 2: CSS Source Code Editor (源码编辑) -->
    <div v-show="activeTab === 'code'" class="css-source-container">
      <!-- Top-Docked Compact Symbol Jump Bar -->
      <div class="css-jump-bar" ref="cssJumpBarRef">
        <div class="css-quick-strip" role="navigation" aria-label="CSS 选择器快速跳转">
          <button
            v-for="anchor in cssAnchors"
            :key="anchor.key"
            type="button"
            class="css-quick-chip"
            :class="{
              'is-active': activeCssAnchor === anchor.key,
              'is-missing': !hasCssAnchorRule(rawCssText, anchor)
            }"
            :title="`${anchor.label} · ${anchor.sub}`"
            @click="scrollToCssAnchor(anchor)"
          >{{ anchor.label }}</button>
        </div>

        <div class="css-jump-actions">
          <button
            type="button"
            class="css-all-anchors-btn"
            :class="{ 'is-open': anchorPopoverOpen }"
            :aria-expanded="anchorPopoverOpen"
            aria-label="展开全部 CSS 锚点"
            @click.stop="anchorPopoverOpen = !anchorPopoverOpen"
          >
            <span>全部</span>
            <ChevronDown :size="12" class="css-all-chevron" />
          </button>

          <button
            type="button"
            class="css-material-btn"
            aria-label="打开素材库"
            @click="openMaterialModal(activeCssAnchorForMaterial)"
          >
            <Layers :size="12" />
            <span>素材</span>
          </button>
        </div>

        <Transition name="css-popover-fade">
          <div v-if="anchorPopoverOpen" class="css-symbol-popover" role="dialog" aria-label="CSS 选择器面板">
            <div class="css-popover-header">
              <span class="css-popover-title">快速跳转</span>
              <span class="css-popover-hint">点击定位 · + 插入</span>
            </div>
            <div class="css-symbol-grid">
              <button
                v-for="anchor in cssAnchors"
                :key="anchor.key"
                type="button"
                class="css-symbol-tile"
                :class="{
                  'is-active': activeCssAnchor === anchor.key,
                  'is-missing': !hasCssAnchorRule(rawCssText, anchor)
                }"
                @click="scrollToCssAnchor(anchor); anchorPopoverOpen = false"
              >
                <span class="css-tile-top">
                  <span class="css-tile-code">{{ anchor.label }}</span>
                  <span v-if="!hasCssAnchorRule(rawCssText, anchor)" class="css-tile-plus">+</span>
                </span>
                <span class="css-tile-sub">{{ anchor.sub }}</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>

      <div class="css-source-body">
        <div class="codemirror-editor-wrapper" ref="codemirrorContainerRef"></div>
      </div>
    </div>

    <!-- Sticky Bottom Action Dock -->
    <div class="customizer-footer">
      <span v-if="resetToastVisible" class="reset-toast-tip">{{ resetToastMsg }}</span>

      <div class="history-btn-group" role="group" aria-label="撤销与重做">
        <button
          type="button"
          class="history-icon-btn"
          :disabled="!canUndo"
          title="撤销"
          aria-label="撤销上一步修改"
          @click="handleUndo"
        >
          <Undo2 :size="14" />
        </button>
        <button
          type="button"
          class="history-icon-btn"
          :disabled="!canRedo"
          title="重做"
          aria-label="重做下一步修改"
          @click="handleRedo"
        >
          <Redo2 :size="14" />
        </button>
      </div>

      <div class="split-save-group" ref="footerDropdownRef">
        <button
          v-if="isCustomTheme"
          type="button"
          class="split-save-main"
          @click="handleSaveCustomTheme"
        >
          <Check :size="14" />
          <span>{{ saveToastVisible ? '已保存' : (modifiedCount > 0 ? `保存主题 · ${modifiedCount}项修改` : '保存主题') }}</span>
        </button>
        <button
          v-else
          type="button"
          class="split-save-main"
          @click="handleSaveThemeAs"
        >
          <Check :size="14" />
          <span>{{ modifiedCount > 0 ? `另存为主题 · ${modifiedCount}项修改` : '另存为主题' }}</span>
        </button>

        <button
          type="button"
          class="split-save-caret"
          :class="{ 'is-open': footerMenuOpen }"
          :aria-expanded="footerMenuOpen"
          aria-label="更多主题操作"
          @click.stop="footerMenuOpen = !footerMenuOpen"
        >
          <ChevronDown :size="14" class="split-save-caret-icon" />
        </button>

        <Transition name="footer-pop-fade">
          <div v-if="footerMenuOpen" class="footer-dropdown-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              class="footer-menu-item"
              @click="footerMenuOpen = false; handleSaveThemeAs()"
            >
              <span>另存为新主题</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="footer-menu-item is-danger"
              @click="footerMenuOpen = false; resetAll()"
            >
              <span>{{ isCustomTheme ? '恢复未保存' : '恢复默认' }}</span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </aside>

  <!-- Material Template Picker Modal (Unified with Material Center) -->
  <MaterialPopup
    :visible="materialModalOpen"
    :element-key="currentModalKey"
    :current-material-id="currentModalKey === 'header_widget' ? (localStyles?.globalWidgets?.headerWidgetId || 'none') : (currentModalKey === 'footer_widget' ? (localStyles?.globalWidgets?.footerWidgetId || 'none') : (currentModalKey === 'body' ? normalizeBackgroundTemplateId(localStyles?.body?.materialTemplateId || localStyles?.body?.backgroundTexture || 'none') : (localStyles?.[currentModalKey]?.materialTemplateId || 'none')))"
    @select="({ templateId }) => selectMaterialTemplate(templateId)"
    @close="materialModalOpen = false"
  />
</template>

<style scoped src="./ThemeCustomizer.css"></style>
