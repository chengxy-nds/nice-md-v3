<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import {
  Upload,
  ArrowRight,
  SlidersHorizontal,
  Link2,
  Layers,
  Send,
  Palette,
} from '@lucide/vue';
import BrandLogo from './BrandLogo.vue';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';

const emit = defineEmits([
  'enter-editor',
  'open-customizer',
  'extract-url',
  'open-templates',
  'open-materials',
  'open-launchpad',
  'import-file',
  'insert-sample',
]);

// Hero entry composer state: 'write' | 'extract'
const entryMode = ref('write');
const promptText = ref('');
const extractUrlText = ref('');
const extractPreserveLayout = ref(true);
const extractInputRef = ref(null);
const fileInputRef = ref(null);
const selectedCategoryIndex = ref(0);
const activePresetId = ref('tech');

// Live interactive style customizer state inside Hero Workbench
const styleColorSwatches = [
  { id: 'teal', name: '松石青', hex: '#0d9488' },
  { id: 'cobalt', name: '钴蓝', hex: '#2563eb' },
  { id: 'amber', name: '琥珀金', hex: '#d97706' },
  { id: 'crimson', name: '朱砂红', hex: '#dc2626' },
  { id: 'slate', name: '曜石墨', hex: '#334155' },
];
const activeAccentHex = ref('#0d9488');
const activeHeadingStyle = ref('underline'); // 'underline' | 'leftbar' | 'center'
const activeUnderlineMode = ref('solid'); // 'solid' | 'dashed' | 'highlight'
const activeFontSize = ref(14); // 13 | 14 | 15

const studioPresets = [
  {
    id: 'tech',
    label: '技术专栏',
    themeLabel: '曜石极客 · 自定义样式',
    accent: '#0d9488',
    headingStyle: 'underline',
    underlineMode: 'solid',
    title: '从零构建高性能富文本编译引擎',
    markdownLines: [
      { kind: 'h1', text: '# 从零构建高性能富文本编译引擎' },
      { kind: 'quote', text: '> 支持可视化自定义样式，采集与排版一次完成。' },
      { kind: 'p', text: '通过 AST 解析与 `CSS 行内内联`，关键术语如 ==答案A== 在微信粘贴时依然稳固。' },
      { kind: 'code', text: 'const html = compileToWeChatHtml(ast, customTheme);' },
    ],
    excerptBefore: '自由调节标题、主题色与着重线，重点标注 ',
    highlightText: '答案A',
    excerptAfter: ' 在复制至公众号及 23+ 平台后依旧保持一致。',
    codeSnippet: 'const html = compileToWeChatHtml(ast, customTheme);',
  },
  {
    id: 'weekly',
    label: '产品周报',
    themeLabel: '琥珀编辑部 · 自定义样式',
    accent: '#d97706',
    headingStyle: 'leftbar',
    underlineMode: 'dashed',
    title: 'Q3 全网内容采集与分发流水线',
    markdownLines: [
      { kind: 'h1', text: '# Q3 全网内容采集与分发流水线' },
      { kind: 'quote', text: '> 粘贴公众号链接一键采集封面与配图，同步 23+ 渠道。' },
      { kind: 'p', text: '支持保留原样排版或转为纯净 Markdown，图片自动转存自有图床。' },
      { kind: 'code', text: 'syncDrafts({ targets: ["wechat", "zhihu", "juejin"] });' },
    ],
    excerptBefore: '一键切换编辑部视觉规范，',
    highlightText: '虚线着重标记',
    excerptAfter: ' 与多级卡片在手机明暗模式下都清晰易读。',
    codeSnippet: 'syncDrafts({ targets: ["wechat", "zhihu", "juejin"] });',
  },
  {
    id: 'essay',
    label: '深度长文',
    themeLabel: '素笺人文 · 自定义样式',
    accent: '#334155',
    headingStyle: 'center',
    underlineMode: 'highlight',
    title: '技术写作中的克制与视觉秩序',
    markdownLines: [
      { kind: 'h1', text: '# 技术写作中的克制与视觉秩序' },
      { kind: 'quote', text: '> 好排版隐于文字之后，让读者专注论证本身。' },
      { kind: 'p', text: '自定义字号、行高与留白比例，沉淀专属个人专栏视觉体系。' },
      { kind: 'code', text: 'export const theme = { fontSize: 15, accent: "#334155" };' },
    ],
    excerptBefore: '克制的字距与行高设定，让 ',
    highlightText: '长文核心观点',
    excerptAfter: ' 在桌面端与手机暗色阅读环境中都维持舒适观感。',
    codeSnippet: 'export const theme = { fontSize: 15, accent: "#334155" };',
  },
];

function selectStudioPreset(preset) {
  activePresetId.value = preset.id;
  activeAccentHex.value = preset.accent;
  activeHeadingStyle.value = preset.headingStyle;
  activeUnderlineMode.value = preset.underlineMode;
}

const activePreset = computed(
  () => studioPresets.find((p) => p.id === activePresetId.value) || studioPresets[0]
);

const livePreviewTitle = computed(() => {
  const raw = promptText.value.trim();
  if (!raw) return activePreset.value.title;
  const firstLine = raw.split(/\r?\n/)[0].replace(/^#+\s*/, '').trim();
  return firstLine || activePreset.value.title;
});

const livePreviewBody = computed(() => {
  const raw = promptText.value.trim();
  if (!raw) return null;
  const lines = raw.split(/\r?\n/).slice(1).join(' ').trim();
  return lines || raw;
});

const liveHeadingComputedStyle = computed(() => {
  const accent = activeAccentHex.value;
  if (activeHeadingStyle.value === 'leftbar') {
    return {
      borderBottom: 'none',
      borderLeft: `3.5px solid ${accent}`,
      paddingLeft: '10px',
      paddingBottom: '0px',
      textAlign: 'left',
    };
  }
  if (activeHeadingStyle.value === 'center') {
    return {
      borderBottom: `1.5px solid ${accent}`,
      borderLeft: 'none',
      paddingLeft: '0px',
      paddingBottom: '8px',
      textAlign: 'center',
    };
  }
  return {
    borderBottom: `2px solid ${accent}`,
    borderLeft: 'none',
    paddingLeft: '0px',
    paddingBottom: '8px',
    textAlign: 'left',
  };
});

const liveUnderlineComputedStyle = computed(() => {
  const accent = activeAccentHex.value;
  if (activeUnderlineMode.value === 'dashed') {
    return {
      borderBottom: `2px dashed ${accent}`,
      paddingBottom: '2px',
      fontWeight: 600,
    };
  }
  if (activeUnderlineMode.value === 'highlight') {
    return {
      background: `color-mix(in srgb, ${accent} 18%, transparent)`,
      borderBottom: `1.5px solid ${accent}`,
      padding: '1px 4px',
      borderRadius: '3px',
      fontWeight: 600,
    };
  }
  return {
    borderBottom: `2px solid ${accent}`,
    paddingBottom: '2px',
    fontWeight: 600,
  };
});

const heroChannelLogos = [
  { id: 'wechat', name: '微信公众号', icon: '/svg/微信.svg' },
  { id: 'zhihu', name: '知乎', icon: '/svg/知乎.svg' },
  { id: 'juejin', name: '稀土掘金', icon: '/svg/juejin.svg' },
  { id: 'csdn', name: 'CSDN', icon: '/svg/csdn.svg' },
  { id: 'yuque', name: '语雀', icon: '/svg/语雀.svg' },
];

const channelCategories = [
  {
    name: '自媒体与主流专栏',
    channels: [
      { id: 'wechat', name: '微信公众号', icon: '/svg/微信.svg', tag: '无损富文本复制', desc: 'CSS 全行内编译，下划线、代码块与公式贴入即用' },
      { id: 'zhihu', name: '知乎专栏', icon: '/svg/知乎.svg', tag: '公式与代码块', desc: '兼容知乎长文排版与专业技术内容渲染' },
      { id: 'toutiao', name: '今日头条', icon: '/svg/今日头条.svg', tag: '静默草稿装载', desc: '自动填装标题、封面与正文至头条草稿箱' },
      { id: 'baijiahao', name: '百家号', icon: '/svg/百家号.svg', tag: '搜索生态同步', desc: '同步内容至百度创作平台，保持段落与图片清晰' },
      { id: 'jianshu', name: '简书', icon: '/svg/简书.svg', tag: 'Markdown 原生', desc: '保留简洁结构化语法，快速提交长文草稿' },
      { id: 'bilibili', name: '哔哩哔哩专栏', icon: '/svg/哔哩哔哩.svg', tag: '图文长专栏', desc: '适配 B 站图文专栏样式与多图混排节奏' },
      { id: 'weibo', name: '微博头条文章', icon: '/svg/微博.svg', tag: '社交长图排版', desc: '适应信息流阅读的紧凑段落与配图规范' },
      { id: 'douban', name: '豆瓣日记', icon: '/svg/豆瓣网.svg', tag: '随笔与长评', desc: '适合书影音评论与长篇随笔的清晰排版输出' },
    ],
  },
  {
    name: '技术极客与开发者社区',
    channels: [
      { id: 'juejin', name: '稀土掘金', icon: '/svg/juejin.svg', tag: 'Markdown 直出', desc: '适配掘金技术专栏与代码高亮块结构' },
      { id: 'csdn', name: 'CSDN 博客', icon: '/svg/csdn.svg', tag: '双模编辑器', desc: '自动装载博客正文并支持快速整理专栏分类' },
      { id: 'cnblogs', name: '博客园', icon: '/svg/博客园.svg', tag: '纯技术随笔', desc: '保持经典极客社区代码块与引用清晰度' },
      { id: 'segmentfault', name: '思否 SegmentFault', icon: '/svg/思否.svg', tag: '专栏与问答', desc: '针对工程实践与代码片段的友好排版' },
      { id: 'oschina', name: '开源中国', icon: '/svg/开源中国.svg', tag: '开源资讯博客', desc: '适合开源项目发布与技术深度总结' },
      { id: '51cto', name: '51CTO 博客', icon: '/svg/51.svg', tag: '企业架构实践', desc: '兼容系统架构图、表格与长段代码说明' },
      { id: 'infoq', name: 'InfoQ 写作平台', icon: '/svg/infoq.svg', tag: '架构深度观察', desc: '满足工程团队分享与专业技术专栏标准' },
      { id: 'imooc', name: '慕课网手记', icon: '/svg/慕课网.svg', tag: '实战教程沉淀', desc: '步骤清单与命令行示例直观呈现' },
    ],
  },
  {
    name: '云厂商与知识协作平台',
    channels: [
      { id: 'aliyun', name: '阿里云开发者', icon: '/svg/aliyun.svg', tag: '云原生实战', desc: '适配云架构实践指南与技术专题同步' },
      { id: 'tencentcloud', name: '腾讯云开发者', icon: '/svg/tencentcloud.svg', tag: '开发者专栏', desc: '一键携带完整代码与图注同步至专栏草稿' },
      { id: 'yuque', name: '语雀知识库', icon: '/svg/语雀.svg', tag: '结构化文档', desc: '兼容语雀文档层级、高亮提示块与目录结构' },
      { id: 'nowcoder', name: '牛客网', icon: '/svg/nowcoder.svg', tag: '面经与笔记', desc: '保持面试复盘清单与算法解析清晰可读' },
      { id: 'leetcode', name: '力扣 LeetCode', icon: '/svg/leetcode.svg', tag: '算法题解', desc: '公式、复杂度表格与多语言代码块完整保留' },
      { id: 'woshipm', name: '人人都是产品经理', icon: '/svg/woshipm.svg', tag: '产品与运营', desc: '聚焦逻辑框架拆解与业务复盘图文呈现' },
      { id: 'xueqiu', name: '雪球财经', icon: '/svg/xueqiu.svg', tag: '研报长文', desc: '数据对比表格与观点着重标注清晰呈现' },
    ],
  },
];

const totalChannelCount = computed(() =>
  channelCategories.reduce((sum, c) => sum + c.channels.length, 0)
);

function triggerFileUpload() {
  fileInputRef.value?.click();
}

function handleFileChange(e) {
  const file = e.target.files?.[0];
  if (file) {
    emit('import-file', file);
    emit('enter-editor');
  }
}

function handleStartCreate() {
  emit('enter-editor', promptText.value);
}

function handleStartExtract() {
  const url = extractUrlText.value.trim();
  emit('extract-url', {
    url,
    preserveLayout: extractPreserveLayout.value,
    autoMigrate: true,
    autoStart: Boolean(url),
  });
}

function focusExtractEntry() {
  entryMode.value = 'extract';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  nextTick(() => {
    extractInputRef.value?.focus();
  });
}

function scrollToChannels() {
  const el = document.getElementById('supported-channels-section');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' });
  }
}

const isDark = ref(false);
let rootObserver = null;

function syncDarkState() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  isDark.value =
    root.classList.contains('dark') ||
    root.getAttribute('data-color-mode') === 'dark';
}

onMounted(() => {
  syncDarkState();
  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkState);
  if (typeof MutationObserver !== 'undefined') {
    rootObserver = new MutationObserver(syncDarkState);
    rootObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode'],
    });
  }
});

onBeforeUnmount(() => {
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkState);
  if (rootObserver) {
    rootObserver.disconnect();
    rootObserver = null;
  }
});
</script>

<template>
  <div class="landing-shell" :class="{ 'is-dark': isDark }">
    <!-- Background architectural hairline grid -->
    <div class="landing-grid-backdrop" aria-hidden="true"></div>

    <!-- Top Navigation Bar (Strict 3-zone contract) -->
    <header class="landing-topbar">
      <div class="topbar-inner">
        <!-- Zone 1: Brand wordmark -->
        <button
          type="button"
          class="topbar-brand"
          @click="emit('enter-editor')"
          aria-label="进入 EASY MD 编辑器"
        >
          <BrandLogo :size="28" />
          <span class="topbar-wordmark">EASY MD</span>
        </button>

        <!-- Zone 2: Single-line navigation links -->
        <nav class="topbar-nav" aria-label="主导航">
          <button type="button" class="topbar-link" @click="emit('open-customizer')">样式编辑</button>
          <button type="button" class="topbar-link" @click="focusExtractEntry">文章采集</button>
          <button type="button" class="topbar-link" @click="emit('open-materials')">素材中心</button>
          <button type="button" class="topbar-link" @click="scrollToChannels">{{ totalChannelCount }}+ 平台</button>
        </nav>

        <!-- Zone 3: Single primary action -->
        <div class="topbar-cta-wrap">
          <button type="button" class="topbar-primary-btn" @click="emit('enter-editor')">
            进入工作台
          </button>
        </div>
      </div>
    </header>

    <main class="landing-main">
      <!-- Hero Split Viewport -->
      <section class="ld-hero-section">
        <div class="hero-grid">
          <!-- Left Column: Proposition + Dual-Mode Composer (Write / URL Extract) -->
          <div class="hero-copy-col">
            <p class="hero-kicker">可视化自定义样式 · 公众号/网页文章采集 · {{ totalChannelCount }}+ 平台一键分发</p>
            <h1 class="hero-headline">
              自由定制样式，
              <br />
              采集、一稿发全网。
            </h1>
            <p class="hero-subcopy">
              可视化精调标题、主题色、字号、素材与 CSS 源码；粘贴公众号或网页链接一键采集正文与封面（图片自动转存自有图床），成稿直接同步至 {{ totalChannelCount }}+ 创作平台。
            </p>

            <!-- Dual-Mode Entry Card: Quick Draft OR Article URL Extraction -->
            <div class="composer-surface">
              <div class="composer-head">
                <div class="composer-mode-tabs" role="tablist" aria-label="入口模式切换">
                  <button
                    type="button"
                    role="tab"
                    class="composer-mode-btn"
                    :class="{ 'is-active': entryMode === 'write' }"
                    :aria-selected="entryMode === 'write'"
                    @click="entryMode = 'write'"
                  >
                    快速写稿
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="composer-mode-btn"
                    :class="{ 'is-active': entryMode === 'extract' }"
                    :aria-selected="entryMode === 'extract'"
                    @click="entryMode = 'extract'"
                  >
                    <Link2 size="13" />
                    <span>文章采集</span>
                  </button>
                </div>
                <span class="composer-meta">
                  {{ entryMode === 'write' ? '.md / .docx / 纯文本' : '公众号 / 网页链接' }}
                </span>
              </div>

              <!-- Mode A: Quick Write -->
              <template v-if="entryMode === 'write'">
                <textarea
                  v-model="promptText"
                  class="composer-textarea"
                  rows="3"
                  aria-label="快速输入创作大纲或 Markdown 内容"
                  placeholder="输入文章标题或 Markdown 片段，右侧实时联动样式预览……"
                ></textarea>

                <div class="composer-footer">
                  <div class="composer-secondary-actions">
                    <input
                      ref="fileInputRef"
                      type="file"
                      accept=".md,.markdown,.docx,.txt"
                      class="hidden-file-input"
                      aria-label="导入本地文档"
                      @change="handleFileChange"
                    />
                    <button
                      type="button"
                      class="btn-composer-ghost"
                      @click="triggerFileUpload"
                      title="导入 Markdown / Word / TXT 文档"
                    >
                      <Upload size="14" />
                      <span>导入文档</span>
                    </button>
                    <button
                      type="button"
                      class="btn-composer-ghost"
                      @click="emit('insert-sample'); emit('enter-editor');"
                    >
                      <span>示例文档</span>
                    </button>
                  </div>

                  <button type="button" class="btn-composer-primary" @click="handleStartCreate">
                    <span>进入编辑器</span>
                    <ArrowRight size="15" />
                  </button>
                </div>
              </template>

              <!-- Mode B: Article URL Extraction -->
              <template v-else>
                <div class="extract-input-wrap">
                  <input
                    ref="extractInputRef"
                    v-model="extractUrlText"
                    type="url"
                    class="extract-url-input"
                    aria-label="粘贴微信公众号或网页文章链接"
                    placeholder="粘贴 https://mp.weixin.qq.com/s/... 或任意网页文章链接"
                    @keydown.enter.prevent="handleStartExtract"
                  />
                  <div class="extract-options-row">
                    <label class="extract-check-label">
                      <input v-model="extractPreserveLayout" type="checkbox" />
                      <span>保留公众号原样排版</span>
                    </label>
                    <span class="extract-hint-text">自动提取封面并转存配图到图床</span>
                  </div>
                </div>

                <div class="composer-footer">
                  <button
                    type="button"
                    class="btn-composer-ghost"
                    @click="emit('extract-url', { url: '', preserveLayout: extractPreserveLayout, autoStart: false })"
                  >
                    <span>在编辑器中打开采集器</span>
                  </button>

                  <button type="button" class="btn-composer-primary" @click="handleStartExtract">
                    <span>立即采集文章</span>
                    <ArrowRight size="15" />
                  </button>
                </div>
              </template>
            </div>

            <!-- Quiet unboxed proof line -->
            <div class="hero-proof-row">
              <span class="proof-muted">一键分发 {{ totalChannelCount }}+ 平台</span>
              <span class="proof-sep" aria-hidden="true">·</span>
              <span class="proof-text">微信公众号 · 知乎 · 稀土掘金 · CSDN · 头条 · 百家号 · 语雀</span>
              <span class="proof-sep" aria-hidden="true">·</span>
              <button type="button" class="proof-anchor" @click="scrollToChannels">
                全部渠道
              </button>
            </div>
          </div>

          <!-- Right Column: Live Interactive Style Customizer + Split Preview Workbench -->
          <div class="hero-studio-col">
            <div class="studio-frame">
              <div class="studio-toolbar">
                <div class="studio-tabs" role="tablist" aria-label="排版风格预览切换">
                  <button
                    v-for="preset in studioPresets"
                    :key="preset.id"
                    type="button"
                    role="tab"
                    class="studio-tab-btn"
                    :class="{ 'is-active': activePresetId === preset.id }"
                    :aria-selected="activePresetId === preset.id"
                    @click="selectStudioPreset(preset)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
                <button
                  type="button"
                  class="studio-customizer-link"
                  @click="emit('open-customizer')"
                >
                  <Palette size="13" />
                  <span>进入完整样式自定义</span>
                </button>
              </div>

              <!-- Live Style Customizer Bar (Interactive Right Inside Hero) -->
              <div class="studio-style-bar" aria-label="实时样式自定义体验条">
                <div class="style-control-group">
                  <span class="style-control-label">主题色</span>
                  <div class="style-swatches">
                    <button
                      v-for="swatch in styleColorSwatches"
                      :key="swatch.id"
                      type="button"
                      class="style-swatch-btn"
                      :class="{ 'is-active': activeAccentHex === swatch.hex }"
                      :style="{ '--swatch': swatch.hex }"
                      :title="`切换主题色：${swatch.name}`"
                      :aria-label="`切换主题色：${swatch.name}`"
                      :aria-pressed="activeAccentHex === swatch.hex"
                      @click="activeAccentHex = swatch.hex"
                    ></button>
                  </div>
                </div>

                <div class="style-divider" aria-hidden="true"></div>

                <div class="style-control-group">
                  <span class="style-control-label">标题</span>
                  <div class="style-mini-seg">
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeHeadingStyle === 'underline' }"
                      @click="activeHeadingStyle = 'underline'"
                    >底线</button>
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeHeadingStyle === 'leftbar' }"
                      @click="activeHeadingStyle = 'leftbar'"
                    >左标</button>
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeHeadingStyle === 'center' }"
                      @click="activeHeadingStyle = 'center'"
                    >居中</button>
                  </div>
                </div>

                <div class="style-divider" aria-hidden="true"></div>

                <div class="style-control-group">
                  <span class="style-control-label">强调</span>
                  <div class="style-mini-seg">
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeUnderlineMode === 'solid' }"
                      @click="activeUnderlineMode = 'solid'"
                    >实线</button>
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeUnderlineMode === 'dashed' }"
                      @click="activeUnderlineMode = 'dashed'"
                    >虚线</button>
                    <button
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeUnderlineMode === 'highlight' }"
                      @click="activeUnderlineMode = 'highlight'"
                    >荧光</button>
                  </div>
                </div>

                <div class="style-divider" aria-hidden="true"></div>

                <div class="style-control-group">
                  <span class="style-control-label">字号</span>
                  <div class="style-mini-seg">
                    <button
                      v-for="sz in [13, 14, 15]"
                      :key="sz"
                      type="button"
                      class="mini-seg-btn"
                      :class="{ 'is-active': activeFontSize === sz }"
                      @click="activeFontSize = sz"
                    >{{ sz }}</button>
                  </div>
                </div>
              </div>

              <div class="studio-panes">
                <!-- Left Pane: Markdown Syntax -->
                <div class="studio-pane studio-pane-source">
                  <div class="pane-label">Markdown 源码</div>
                  <div v-if="promptText.trim()" class="source-code-block source-user-live">
                    <pre class="source-pre">{{ promptText }}</pre>
                  </div>
                  <div v-else class="source-code-block">
                    <div
                      v-for="(line, i) in activePreset.markdownLines"
                      :key="i"
                      class="source-line"
                      :class="`line-${line.kind}`"
                    >
                      <span class="line-num">{{ i + 1 }}</span>
                      <span class="line-text">{{ line.text }}</span>
                    </div>
                  </div>
                </div>

                <!-- Right Pane: Compiled WeChat Rich Output -->
                <div class="studio-pane studio-pane-preview">
                  <div class="pane-label">
                    <span>实时自定义样式预览</span>
                    <span class="pane-compat">明暗双模兼容</span>
                  </div>
                  <article class="preview-sheet" :style="{ fontSize: `${activeFontSize}px` }">
                    <h2
                      class="preview-sheet-title"
                      :style="liveHeadingComputedStyle"
                    >
                      {{ livePreviewTitle }}
                    </h2>

                    <p v-if="livePreviewBody" class="preview-sheet-para">
                      {{ livePreviewBody }}
                    </p>
                    <template v-else>
                      <blockquote
                        class="preview-sheet-quote"
                        :style="{ borderLeftColor: activeAccentHex }"
                      >
                        {{ activePreset.markdownLines[1].text.replace(/^>\s*/, '') }}
                      </blockquote>
                      <p class="preview-sheet-para">
                        {{ activePreset.excerptBefore }}<span :style="liveUnderlineComputedStyle">{{ activePreset.highlightText }}</span>{{ activePreset.excerptAfter }}
                      </p>
                      <div class="preview-sheet-code">
                        <div class="code-chrome" aria-hidden="true">
                          <span></span><span></span><span></span>
                        </div>
                        <code>{{ activePreset.codeSnippet }}</code>
                      </div>
                    </template>
                  </article>
                </div>
              </div>

              <!-- Studio bottom live ecosystem strip -->
              <div class="studio-bottom-bar">
                <div class="studio-logos-wrap">
                  <div class="studio-logos">
                    <button
                      v-for="logo in heroChannelLogos"
                      :key="logo.id"
                      type="button"
                      class="studio-logo-btn"
                      :title="`分发至${logo.name}`"
                      :aria-label="`分发至${logo.name}`"
                      @click="emit('open-launchpad')"
                    >
                      <img
                        :src="logo.icon"
                        :alt="logo.name"
                        referrerpolicy="no-referrer"
                        class="studio-logo-img"
                      />
                      <span>{{ logo.name }}</span>
                    </button>
                  </div>
                  <span class="studio-more-count">+{{ totalChannelCount - heroChannelLogos.length }} 平台</span>
                </div>
                <button type="button" class="studio-action-link" @click="emit('open-launchpad')">
                  <span>一键多平台分发</span>
                  <ArrowRight size="13" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Workflow Architecture Section (Asymmetric 12-col Bento showcasing the 3 core pillars) -->
      <section class="ld-workflow-section" aria-label="核心工作流">
        <div class="section-intro">
          <p class="section-kicker">核心工作流</p>
          <h2 class="section-heading">样式自由编辑、链接一键采集、全网 {{ totalChannelCount }}+ 平台直发</h2>
        </div>

        <div class="bento-grid">
          <article class="bento-card bento-span-7">
            <div class="bento-card-head">
              <span class="bento-index">01</span>
              <SlidersHorizontal size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">可视化自定义样式编辑 &amp; 源码级 CSS 精调</h3>
            <p class="bento-desc">
              每一级标题、引用框、正文行距、强调下划线、代码块皮肤、导读头卡与文末名片都可按需自由搭配；支持实时预览并保存专属主题，自动编译为公众号兼容的行内样式。
            </p>
            <div class="bento-card-footer-row">
              <div class="bento-inline-meta">
                <span>标题/字号/配色可视化调节</span>
                <span aria-hidden="true">·</span>
                <span>自定义 CSS</span>
                <span aria-hidden="true">·</span>
                <span>微信无损行内内联</span>
              </div>
              <button type="button" class="bento-text-cta" @click="emit('open-customizer')">
                <span>打开样式自定义</span>
                <ArrowRight size="14" />
              </button>
            </div>
          </article>

          <article class="bento-card bento-span-5">
            <div class="bento-card-head">
              <span class="bento-index">02</span>
              <Send size="18" class="bento-icon" />
            </div>
            <div class="bento-metric-row">
              <span class="bento-metric">{{ totalChannelCount }}+</span>
              <span class="bento-metric-unit">编辑完一键发布至主流创作平台</span>
            </div>
            <h3 class="bento-title">全网多平台草稿自动同步</h3>
            <p class="bento-desc">
              一稿写完，一键装载草稿至微信公众号、知乎、稀土掘金、CSDN、今日头条、百家号、语雀、InfoQ、B站专栏等平台，无需重复排版。
            </p>
            <button type="button" class="bento-text-cta" @click="emit('open-launchpad')">
              <span>打开多平台分发面板</span>
              <ArrowRight size="14" />
            </button>
          </article>

          <article class="bento-card bento-span-7">
            <div class="bento-card-head">
              <span class="bento-index">03</span>
              <Link2 size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">公众号与网页文章链接采集，图片自动转图床</h3>
            <p class="bento-desc">
              粘贴微信公众号（mp.weixin.qq.com）或外部网页链接，一键提取正文与封面图；支持切换「纯净 Markdown」或「保留原样排版」，并将文中图片批量转存到阿里云 OSS、Cloudflare R2 或 GitHub 图床，彻底告别防盗链。
            </p>
            <div class="bento-card-footer-row">
              <div class="bento-inline-meta">
                <span>封面原图提取</span>
                <span aria-hidden="true">·</span>
                <span>保留原样排版</span>
                <span aria-hidden="true">·</span>
                <span>图片自动转存图床</span>
              </div>
              <button type="button" class="bento-text-cta" @click="focusExtractEntry">
                <span>立即粘贴链接采集</span>
                <ArrowRight size="14" />
              </button>
            </div>
          </article>

          <article class="bento-card bento-span-5">
            <div class="bento-card-head">
              <span class="bento-index">04</span>
              <Layers size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">暗色兼容素材库与跨端云同步</h3>
            <p class="bento-desc">
              内置 140+ 手机端暗色模式原生兼容的标题、金句、要点卡、时间轴与底纹素材；文稿默认本地实时落盘，可随时绑定云端数据库跨设备同步。
            </p>
            <div class="bento-dual-links">
              <button type="button" class="bento-text-cta" @click="emit('open-materials')">
                <span>浏览素材中心</span>
                <ArrowRight size="14" />
              </button>
              <button type="button" class="bento-text-cta" @click="emit('open-templates')">
                <span>精选模板</span>
                <ArrowRight size="14" />
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- Supported Channels Matrix -->
      <section id="supported-channels-section" class="channels-section">
        <div class="channels-header-row">
          <div class="section-intro">
            <p class="section-kicker">多平台分发矩阵</p>
            <h2 class="section-heading">编辑完成，一键发布至 {{ totalChannelCount }} 个主流创作与技术平台</h2>
          </div>

          <!-- Interactive Filter Segmented Tabs -->
          <div class="channels-tablist" role="tablist" aria-label="渠道分类筛选">
            <button
              v-for="(cat, idx) in channelCategories"
              :key="cat.name"
              type="button"
              role="tab"
              class="channels-tab-btn"
              :class="{ 'is-active': selectedCategoryIndex === idx }"
              :aria-selected="selectedCategoryIndex === idx"
              @click="selectedCategoryIndex = idx"
            >
              <span>{{ cat.name }}</span>
              <span class="channels-tab-count">{{ cat.channels.length }}</span>
            </button>
          </div>
        </div>

        <div class="channels-matrix-grid">
          <button
            v-for="c in channelCategories[selectedCategoryIndex].channels"
            :key="c.id"
            type="button"
            class="channel-row-card"
            @click="emit('open-launchpad')"
          >
            <div class="channel-icon-frame">
              <img
                :src="c.icon"
                :alt="c.name"
                referrerpolicy="no-referrer"
                class="channel-icon-img"
              />
            </div>
            <div class="channel-info">
              <div class="channel-title-line">
                <span class="channel-title-text">{{ c.name }}</span>
                <span class="channel-sep" aria-hidden="true">·</span>
                <span class="channel-tag-text">{{ c.tag }}</span>
              </div>
              <p class="channel-summary">{{ c.desc }}</p>
            </div>
          </button>
        </div>
      </section>
    </main>

    <!-- Quiet Architectural Footer -->
    <footer class="landing-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <BrandLogo :size="22" />
          <span class="footer-wordmark">EASY MD</span>
          <span class="footer-copy">© 2026 EASY MD · 样式自定义 · 文章采集 · 全网分发</span>
        </div>

        <nav class="footer-nav" aria-label="底部导航">
          <button type="button" class="footer-nav-link" @click="emit('enter-editor')">排版工作台</button>
          <button type="button" class="footer-nav-link" @click="emit('open-customizer')">样式自定义</button>
          <button type="button" class="footer-nav-link" @click="focusExtractEntry">文章采集</button>
          <button type="button" class="footer-nav-link" @click="emit('open-launchpad')">多平台分发</button>
          <button type="button" class="footer-nav-link" @click="emit('open-materials')">素材中心</button>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* ─── Design Tokens: Crisp Editorial Studio (Light default + Dark optical pair) ─── */
.landing-shell {
  --ld-bg: #faf9f6;
  --ld-surface: #ffffff;
  --ld-surface-muted: #f2f0eb;
  --ld-surface-code: #f5f3ee;
  --ld-border: rgba(24, 24, 27, 0.085);
  --ld-border-strong: rgba(24, 24, 27, 0.16);
  --ld-ink: #18181b;
  --ld-ink-secondary: #3f3f46;
  --ld-ink-muted: #71717a;
  --ld-accent: #0f766e;
  --ld-accent-soft: rgba(15, 118, 110, 0.08);
  --ld-cta-bg: #18181b;
  --ld-cta-ink: #fafaf9;
  --ld-cta-hover: #27272a;
  --ld-grid-line: rgba(24, 24, 27, 0.04);
  --ld-shadow-card: 0 1px 2px rgba(24, 24, 27, 0.04), 0 12px 32px -16px rgba(24, 24, 27, 0.08);
  --ld-nav-bg: rgba(250, 249, 246, 0.88);

  position: relative;
  height: 100%;
  min-height: 100vh;
  width: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background-color: var(--ld-bg);
  color: var(--ld-ink);
  font-family: 'Plus Jakarta Sans', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', 'Noto Sans CJK SC', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.landing-shell.is-dark,
:global(html.dark) .landing-shell,
:global(html[data-color-mode='dark']) .landing-shell {
  --ld-bg: #141413;
  --ld-surface: #1e1e1c;
  --ld-surface-muted: #262624;
  --ld-surface-code: #181817;
  --ld-border: rgba(255, 255, 255, 0.09);
  --ld-border-strong: rgba(255, 255, 255, 0.17);
  --ld-ink: #f5f4f0;
  --ld-ink-secondary: #d6d3cd;
  --ld-ink-muted: #9c9890;
  --ld-accent: #5eead4;
  --ld-accent-soft: rgba(94, 234, 212, 0.12);
  --ld-cta-bg: #f4f3ef;
  --ld-cta-ink: #141413;
  --ld-cta-hover: #ffffff;
  --ld-grid-line: rgba(255, 255, 255, 0.04);
  --ld-shadow-card: 0 1px 0 rgba(255, 255, 255, 0.05) inset, 0 20px 44px -20px rgba(0, 0, 0, 0.48);
  --ld-nav-bg: rgba(20, 20, 19, 0.88);
}

.landing-grid-backdrop {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background-image:
    linear-gradient(to right, var(--ld-grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--ld-grid-line) 1px, transparent 1px);
  background-size: 64px 64px;
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.25) 48%, transparent 88%);
}

/* ─── Top Bar (Strict 1-row 3-zone Contract) ─── */
.landing-topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  width: 100%;
  background: var(--ld-nav-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--ld-border);
}

.topbar-inner {
  max-width: 1280px;
  margin: 0 auto;
  height: 60px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
}

.topbar-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--ld-ink);
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.topbar-wordmark {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.topbar-nav {
  display: flex;
  align-items: center;
  gap: 28px;
}

.topbar-link {
  position: relative;
  border: none;
  background: transparent;
  padding: 6px 2px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ld-ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.topbar-link:hover {
  color: var(--ld-ink);
}

.topbar-link::after {
  content: '';
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  height: 1.5px;
  border-radius: 999px;
  background: var(--ld-accent);
  transform: scaleX(0);
  transform-origin: center;
  transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.topbar-link:hover::after {
  transform: scaleX(1);
}

.topbar-link:focus-visible,
.topbar-brand:focus-visible,
.topbar-primary-btn:focus-visible,
.btn-composer-ghost:focus-visible,
.btn-composer-primary:focus-visible,
.composer-mode-btn:focus-visible,
.studio-tab-btn:focus-visible,
.studio-customizer-link:focus-visible,
.style-swatch-btn:focus-visible,
.mini-seg-btn:focus-visible,
.channels-tab-btn:focus-visible,
.channel-row-card:focus-visible,
.bento-text-cta:focus-visible {
  outline: 2px solid var(--ld-accent);
  outline-offset: 2px;
}

.topbar-cta-wrap {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.topbar-primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--ld-cta-bg);
  color: var(--ld-cta-ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 160ms ease, opacity 160ms ease;
}

.topbar-primary-btn:hover {
  background: var(--ld-cta-hover);
}

/* ─── Main Content Container ─── */
.landing-main {
  position: relative;
  z-index: 1;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 28px;
}

/* ─── Hero Split Section ─── */
.ld-hero-section {
  padding: 46px 0 60px;
  text-align: left;
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 32px;
  align-items: stretch;
}

.hero-copy-col {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  text-align: left;
  min-width: 0;
}

.hero-kicker {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ld-accent);
  letter-spacing: 0.015em;
  text-align: left;
}

.hero-headline {
  margin: 0 0 14px;
  font-size: clamp(2.15rem, 3.35vw, 3rem);
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -0.015em;
  color: var(--ld-ink);
  text-align: left;
  text-wrap: balance;
}

.hero-subcopy {
  margin: 0 0 22px;
  font-size: 14.5px;
  line-height: 1.68;
  color: var(--ld-ink-secondary);
  max-width: 50ch;
  text-align: left;
}

/* Integrated Dual-Mode Composer Surface */
.composer-surface {
  width: 100%;
  box-sizing: border-box;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 14px;
  padding: 14px 16px 16px;
  box-shadow: var(--ld-shadow-card);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.composer-mode-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 8px;
  background: var(--ld-surface-muted);
  border: 1px solid var(--ld-border);
}

.composer-mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  padding: 5px 11px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ld-ink-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 150ms ease, color 150ms ease;
}

.composer-mode-btn:hover:not(.is-active) {
  color: var(--ld-ink);
}

.composer-mode-btn.is-active {
  background: var(--ld-surface);
  color: var(--ld-ink);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.composer-meta {
  font-size: 12px;
  color: var(--ld-ink-muted);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
}

.composer-textarea {
  width: 100%;
  min-height: 88px;
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
  padding: 11px 13px;
  color: var(--ld-ink);
  font-family: 'JetBrains Mono', 'PingFang SC', ui-monospace, monospace;
  font-size: 13px;
  line-height: 1.6;
  outline: none;
  box-sizing: border-box;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.composer-textarea:focus,
.extract-url-input:focus {
  border-color: var(--ld-accent);
  background: var(--ld-surface);
}

.composer-textarea::placeholder,
.extract-url-input::placeholder {
  color: var(--ld-ink-muted);
}

.extract-input-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.extract-url-input {
  width: 100%;
  height: 44px;
  border-radius: 10px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
  padding: 0 13px;
  color: var(--ld-ink);
  font-family: 'JetBrains Mono', 'PingFang SC', ui-monospace, monospace;
  font-size: 13px;
  outline: none;
  box-sizing: border-box;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.extract-options-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  min-height: 28px;
}

.extract-check-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ld-ink-secondary);
  cursor: pointer;
  user-select: none;
}

.extract-check-label input[type='checkbox'] {
  accent-color: var(--ld-accent);
  width: 14px;
  height: 14px;
  margin: 0;
  cursor: pointer;
}

.extract-hint-text {
  font-size: 12px;
  color: var(--ld-ink-muted);
}

.composer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.composer-secondary-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hidden-file-input {
  display: none;
}

.btn-composer-ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--ld-border);
  background: transparent;
  color: var(--ld-ink-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

.btn-composer-ghost:hover {
  border-color: var(--ld-border-strong);
  color: var(--ld-ink);
  background: var(--ld-surface-muted);
}

.btn-composer-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 18px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--ld-cta-bg);
  color: var(--ld-cta-ink);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 160ms ease;
}

.btn-composer-primary:hover {
  background: var(--ld-cta-hover);
}

.hero-proof-row {
  margin-top: 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 12.5px;
  color: var(--ld-ink-muted);
}

.proof-muted {
  color: var(--ld-ink-secondary);
  font-weight: 600;
}

.proof-sep {
  opacity: 0.45;
}

.proof-anchor {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--ld-accent);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.proof-anchor:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ─── Right Column: Interactive Style Customizer + Split Workbench Frame ─── */
.hero-studio-col {
  min-width: 0;
  display: flex;
}

.studio-frame {
  width: 100%;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 14px;
  box-shadow: var(--ld-shadow-card);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.studio-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
  flex-wrap: wrap;
}

.studio-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
}

.studio-tab-btn {
  border: none;
  background: transparent;
  padding: 5px 11px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ld-ink-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 150ms ease, color 150ms ease;
}

.studio-tab-btn:hover:not(.is-active) {
  color: var(--ld-ink);
}

.studio-tab-btn.is-active {
  background: var(--ld-cta-bg);
  color: var(--ld-cta-ink);
  font-weight: 600;
}

.studio-customizer-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  padding: 4px 2px;
  color: var(--ld-accent);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.studio-customizer-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* Live Interactive Custom Style Control Bar */
.studio-style-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--ld-border);
  background: var(--ld-surface);
}

.style-control-group {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.style-control-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ld-ink-muted);
  white-space: nowrap;
}

.style-swatches {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.style-swatch-btn {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid transparent;
  background: var(--swatch);
  cursor: pointer;
  padding: 0;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14);
  transition: transform 140ms ease, box-shadow 140ms ease;
}

.style-swatch-btn:hover {
  transform: scale(1.12);
}

.style-swatch-btn.is-active {
  box-shadow: 0 0 0 2px var(--ld-surface), 0 0 0 3.5px var(--swatch);
}

.style-divider {
  width: 1px;
  height: 14px;
  background: var(--ld-border-strong);
}

.style-mini-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--ld-surface-muted);
}

.mini-seg-btn {
  border: none;
  background: transparent;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ld-ink-muted);
  cursor: pointer;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  transition: background-color 140ms ease, color 140ms ease;
}

.mini-seg-btn:hover:not(.is-active) {
  color: var(--ld-ink);
}

.mini-seg-btn.is-active {
  background: var(--ld-surface);
  color: var(--ld-ink);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.studio-panes {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 0.96fr) minmax(0, 1.12fr);
  min-height: 294px;
}

.studio-pane {
  padding: 15px 17px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  min-width: 0;
}

.studio-pane-source {
  background: var(--ld-surface-code);
  border-right: 1px solid var(--ld-border);
}

.pane-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ld-ink-muted);
  letter-spacing: 0.02em;
}

.pane-compat {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  color: var(--ld-accent);
  font-weight: 500;
}

.source-code-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-family: 'JetBrains Mono', 'PingFang SC', ui-monospace, monospace;
  font-size: 12px;
  line-height: 1.65;
}

.source-pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--ld-ink-secondary);
  font-family: inherit;
}

.source-line {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.line-num {
  flex-shrink: 0;
  width: 16px;
  text-align: right;
  color: var(--ld-ink-muted);
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
  user-select: none;
}

.line-text {
  color: var(--ld-ink-secondary);
  word-break: break-word;
}

.line-h1 .line-text {
  color: var(--ld-ink);
  font-weight: 600;
}

.line-code .line-text {
  color: var(--ld-accent);
}

/* Compiled WeChat Output Sheet */
.preview-sheet {
  display: flex;
  flex-direction: column;
  gap: 11px;
  line-height: 1.72;
  color: var(--ld-ink);
  transition: font-size 150ms ease;
}

.preview-sheet-title {
  margin: 0;
  font-size: 1.16em;
  font-weight: 700;
  line-height: 1.35;
  color: var(--ld-ink);
  transition: border-color 150ms ease, padding 150ms ease;
}

.preview-sheet-quote {
  margin: 0;
  padding: 8px 12px;
  border-radius: 0 6px 6px 0;
  background: var(--ld-surface-muted);
  border: 1px solid var(--ld-border);
  border-left-width: 3px;
  font-size: 0.9em;
  color: var(--ld-ink-secondary);
  transition: border-left-color 150ms ease;
}

.preview-sheet-para {
  margin: 0;
  font-size: 0.94em;
  color: var(--ld-ink-secondary);
}

.preview-sheet-code {
  border-radius: 8px;
  background: #161a23;
  color: #e2e8f0;
  padding: 10px 12px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11.5px;
  overflow-x: auto;
}

.code-chrome {
  display: flex;
  gap: 5px;
  margin-bottom: 8px;
}

.code-chrome span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.22);
}

/* Studio Footer Bar */
.studio-bottom-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-top: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
}

.studio-logos-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.studio-logos {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  min-width: 0;
}

.studio-logos::-webkit-scrollbar {
  display: none;
}

.studio-logo-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface);
  color: var(--ld-ink-secondary);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: border-color 150ms ease, color 150ms ease;
}

.studio-logo-btn:hover {
  border-color: var(--ld-border-strong);
  color: var(--ld-ink);
}

.studio-logo-img {
  width: 14px;
  height: 14px;
  object-fit: contain;
  border-radius: 3px;
  background: #ffffff;
  padding: 1px;
}

.studio-more-count {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ld-ink-muted);
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.studio-action-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  padding: 4px 2px;
  color: var(--ld-accent);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.studio-action-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ─── Section 2: Workflow Bento Grid ─── */
.ld-workflow-section {
  padding: 48px 0 64px;
  border-top: 1px solid var(--ld-border);
  text-align: left;
}

.section-intro {
  margin-bottom: 28px;
  text-align: left;
}

.section-kicker {
  margin: 0 0 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ld-accent);
  text-align: left;
}

.section-heading {
  margin: 0;
  font-size: clamp(1.5rem, 2.35vw, 2rem);
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.28;
  color: var(--ld-ink);
  text-align: left;
  text-wrap: balance;
}

.bento-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}

.bento-span-7 {
  grid-column: span 7;
}

.bento-span-5 {
  grid-column: span 5;
}

.bento-card {
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 14px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bento-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.bento-index {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 12px;
  font-weight: 600;
  color: var(--ld-ink-muted);
  font-variant-numeric: tabular-nums;
}

.bento-icon {
  color: var(--ld-ink-muted);
}

.bento-metric-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.bento-metric {
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1;
  color: var(--ld-ink);
  font-variant-numeric: tabular-nums;
}

.bento-metric-unit {
  font-size: 13px;
  color: var(--ld-ink-muted);
}

.bento-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
  letter-spacing: -0.015em;
  color: var(--ld-ink);
}

.bento-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ld-ink-secondary);
}

.bento-card-footer-row {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--ld-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
}

.bento-inline-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 12px;
  color: var(--ld-ink-muted);
}

.bento-dual-links {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  align-items: center;
  gap: 18px;
}

.bento-text-cta {
  margin-top: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  padding: 2px 0;
  color: var(--ld-accent);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.bento-card-footer-row .bento-text-cta {
  margin-top: 0;
}

.bento-text-cta:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ─── Section 3: Supported Channels Matrix ─── */
.channels-section {
  padding: 48px 0 72px;
  border-top: 1px solid var(--ld-border);
}

.channels-header-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  margin-bottom: 24px;
}

.channels-header-row .section-intro {
  margin-bottom: 0;
}

.channels-tablist {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  max-width: 100%;
  overflow-x: auto;
}

.channels-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 13px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--ld-ink-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 150ms ease, color 150ms ease;
}

.channels-tab-btn:hover:not(.is-active) {
  color: var(--ld-ink);
}

.channels-tab-btn.is-active {
  background: var(--ld-cta-bg);
  color: var(--ld-cta-ink);
  font-weight: 600;
}

.channels-tab-count {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.channels-matrix-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.channel-row-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.channel-row-card:hover {
  border-color: var(--ld-border-strong);
  background: var(--ld-surface-muted);
}

.channel-icon-frame {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5px;
  box-sizing: border-box;
  flex-shrink: 0;
}

.channel-icon-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.channel-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.channel-title-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px;
}

.channel-title-text {
  font-size: 14px;
  font-weight: 600;
  color: var(--ld-ink);
}

.channel-sep {
  color: var(--ld-ink-muted);
  font-size: 12px;
}

.channel-tag-text {
  font-size: 12px;
  color: var(--ld-accent);
  font-weight: 500;
}

.channel-summary {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ld-ink-muted);
}

/* ─── Quiet Footer ─── */
.landing-footer {
  position: relative;
  z-index: 1;
  border-top: 1px solid var(--ld-border);
  background: var(--ld-bg);
}

.footer-inner {
  max-width: 1280px;
  margin: 0 auto;
  padding: 24px 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.footer-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.footer-wordmark {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ld-ink);
  letter-spacing: -0.01em;
}

.footer-copy {
  font-size: 12.5px;
  color: var(--ld-ink-muted);
}

.footer-nav {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

.footer-nav-link {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 13px;
  color: var(--ld-ink-secondary);
  cursor: pointer;
  white-space: nowrap;
}

.footer-nav-link:hover {
  color: var(--ld-ink);
}

/* ─── Responsive Breakpoints ─── */
@media (max-width: 1120px) {
  .hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }

  .channels-matrix-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .topbar-inner {
    height: 54px;
    padding: 0 16px;
    gap: 12px;
  }

  .topbar-nav {
    display: none;
  }

  .landing-main {
    padding: 0 16px;
  }

  .ld-hero-section {
    padding: 26px 0 40px;
  }

  .studio-panes {
    grid-template-columns: minmax(0, 1fr);
  }

  .studio-pane-source {
    border-right: none;
    border-bottom: 1px solid var(--ld-border);
  }

  .style-divider {
    display: none;
  }

  .bento-span-7,
  .bento-span-5 {
    grid-column: span 12;
  }

  .channels-matrix-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .footer-inner {
    padding: 20px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .topbar-link,
  .topbar-primary-btn,
  .btn-composer-ghost,
  .btn-composer-primary,
  .composer-mode-btn,
  .studio-tab-btn,
  .style-swatch-btn,
  .mini-seg-btn,
  .studio-logo-btn,
  .channels-tab-btn,
  .channel-row-card {
    transition: none;
  }
}
</style>
