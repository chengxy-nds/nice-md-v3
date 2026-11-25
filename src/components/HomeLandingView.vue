<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import {
  Upload,
  ArrowRight,
  FileCode2,
  Layers,
  Send,
  ShieldCheck,
} from '@lucide/vue';
import BrandLogo from './BrandLogo.vue';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';

const emit = defineEmits([
  'enter-editor',
  'open-templates',
  'open-materials',
  'open-launchpad',
  'import-file',
  'insert-sample',
]);

const promptText = ref('');
const fileInputRef = ref(null);
const selectedCategoryIndex = ref(0);
const activePresetId = ref('tech');

const studioPresets = [
  {
    id: 'tech',
    label: '技术专栏',
    themeLabel: '曜石极客 · 公众号兼容',
    accent: '#0d9488',
    underlineStyle: 'border-bottom: 2px solid #0d9488; padding-bottom: 2px; font-weight: 600;',
    title: '从零构建高性能富文本编译引擎',
    markdownLines: [
      { kind: 'h1', text: '# 从零构建高性能富文本编译引擎' },
      { kind: 'quote', text: '> 一次写作，全网渠道保持像素级排版一致。' },
      { kind: 'p', text: '通过 AST 解析与 `CSS 行内内联`，关键术语如 ==答案A== 在微信粘贴时依然稳固。' },
      { kind: 'code', text: 'const html = compileToWeChatHtml(ast, theme);' },
    ],
    excerptBefore: '通过 AST 解析与样式内联，重点标注 ',
    highlightText: '答案A',
    excerptAfter: ' 在复制至公众号编辑器后依旧保留边框与字色。',
    codeSnippet: 'const html = compileToWeChatHtml(ast, theme);',
  },
  {
    id: 'weekly',
    label: '产品周报',
    themeLabel: '琥珀编辑部 · 公众号兼容',
    accent: '#b45309',
    underlineStyle: 'border-bottom: 2px dashed #d97706; padding-bottom: 2px; font-weight: 600;',
    title: 'Q3 内容分发流水线迭代纪要',
    markdownLines: [
      { kind: 'h1', text: '# Q3 内容分发流水线迭代纪要' },
      { kind: 'quote', text: '> 覆盖公众号、知乎与掘金 23 个核心创作渠道。' },
      { kind: 'p', text: '本周上线样式直出器，重点修复下划线与代码块高亮兼容问题。' },
      { kind: 'code', text: 'syncDrafts({ targets: ["wechat", "zhihu", "juejin"] });' },
    ],
    excerptBefore: '本周上线全渠道排版直出器，',
    highlightText: '虚线着重标记',
    excerptAfter: ' 与多级列表缩进在移动端阅读器中保持完全一致。',
    codeSnippet: 'syncDrafts({ targets: ["wechat", "zhihu", "juejin"] });',
  },
  {
    id: 'essay',
    label: '深度长文',
    themeLabel: '素笺人文 · 公众号兼容',
    accent: '#334155',
    underlineStyle: 'border-bottom: 2px dotted #475569; padding-bottom: 2px; font-weight: 600;',
    title: '技术写作中的克制与信息密度',
    markdownLines: [
      { kind: 'h1', text: '# 技术写作中的克制与信息密度' },
      { kind: 'quote', text: '> 好排版隐于文字之后，让读者专注论证本身。' },
      { kind: 'p', text: '删去冗余装饰，以清晰层级与留白构建阅读节奏。' },
      { kind: 'code', text: 'export const layout = { measure: "68ch", leading: 1.75 };' },
    ],
    excerptBefore: '克制的字距与行高设定，让 ',
    highlightText: '长文核心观点',
    excerptAfter: ' 在不同分辨率屏幕下维持稳定的阅读呼吸感。',
    codeSnippet: 'export const layout = { measure: "68ch", leading: 1.75 };',
  },
];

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

const heroChannelLogos = [
  { id: 'wechat', name: '微信公众号', icon: '/svg/微信.svg' },
  { id: 'zhihu', name: '知乎', icon: '/svg/知乎.svg' },
  { id: 'juejin', name: '稀土掘金', icon: '/svg/juejin.svg' },
  { id: 'csdn', name: 'CSDN', icon: '/svg/csdn.svg' },
  { id: 'yuque', name: '语雀', icon: '/svg/语雀.svg' },
  { id: 'infoq', name: 'InfoQ', icon: '/svg/infoq.svg' },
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
          <button type="button" class="topbar-link" @click="scrollToChannels">支持渠道</button>
          <button type="button" class="topbar-link" @click="emit('open-templates')">精选模板</button>
          <button type="button" class="topbar-link" @click="emit('open-materials')">素材中心</button>
          <button type="button" class="topbar-link" @click="emit('open-launchpad')">多平台分发</button>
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
          <!-- Left Column: Proposition + Integrated Composer -->
          <div class="hero-copy-col">
            <p class="hero-kicker">Markdown 排版编译 · 多平台草稿同步</p>
            <h1 class="hero-headline">
              写好一篇文章，
              <br />
              全网无损排版。
            </h1>
            <p class="hero-subcopy">
              专注 Markdown 纯粹写作，自动将主题样式编译为微信公众号及主流平台兼容的行内富文本，并一键装载至常用创作平台。
            </p>

            <!-- Integrated Writing Entry Card (Single-elevation surface) -->
            <div class="composer-surface">
              <div class="composer-head">
                <span class="composer-title">快速草稿入口</span>
                <span class="composer-meta">支持 .md / .docx / 纯文本</span>
              </div>

              <textarea
                v-model="promptText"
                class="composer-textarea"
                rows="4"
                aria-label="快速输入创作大纲或 Markdown 内容"
                placeholder="输入文章标题或 Markdown 片段，点击右侧进入工作台即可开始排版……"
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
            </div>

            <!-- Quiet unboxed proof line -->
            <div class="hero-proof-row">
              <span class="proof-muted">兼容平台</span>
              <span class="proof-sep" aria-hidden="true">·</span>
              <span class="proof-text">微信公众号 · 知乎 · 稀土掘金 · CSDN · 语雀 · InfoQ</span>
              <span class="proof-sep" aria-hidden="true">·</span>
              <button type="button" class="proof-anchor" @click="scrollToChannels">
                全部渠道
              </button>
            </div>
          </div>

          <!-- Right Column: Live Split Studio Workbench Showcase -->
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
                    @click="activePresetId = preset.id"
                  >
                    {{ preset.label }}
                  </button>
                </div>
                <span class="studio-mode-caption">{{ activePreset.themeLabel }}</span>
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
                    <span>行内样式直出预览</span>
                    <span class="pane-compat">span 兼容</span>
                  </div>
                  <article class="preview-sheet">
                    <h2
                      class="preview-sheet-title"
                      :style="{ borderBottomColor: activePreset.accent }"
                    >
                      {{ livePreviewTitle }}
                    </h2>

                    <p v-if="livePreviewBody" class="preview-sheet-para">
                      {{ livePreviewBody }}
                    </p>
                    <template v-else>
                      <blockquote class="preview-sheet-quote">
                        {{ activePreset.markdownLines[1].text.replace(/^>\s*/, '') }}
                      </blockquote>
                      <p class="preview-sheet-para">
                        {{ activePreset.excerptBefore }}<span :style="activePreset.underlineStyle">{{ activePreset.highlightText }}</span>{{ activePreset.excerptAfter }}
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
                <button type="button" class="studio-action-link" @click="emit('open-launchpad')">
                  <span>一键同步</span>
                  <ArrowRight size="13" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Workflow Architecture Section (Asymmetric 12-col Bento) -->
      <section class="ld-workflow-section" aria-label="核心工作流">
        <div class="section-intro">
          <p class="section-kicker">排版与分发引擎</p>
          <h2 class="section-heading">从 Markdown 草稿到全网成稿，去除繁琐中间步骤</h2>
        </div>

        <div class="bento-grid">
          <article class="bento-card bento-span-7">
            <div class="bento-card-head">
              <span class="bento-index">01</span>
              <FileCode2 size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">微信公众号行内样式无损编译</h3>
            <p class="bento-desc">
              自动展开 CSS 变量并将所有样式精确写入元素行内属性，同步转译下划线、波浪着重线与代码块高亮，避免粘贴到公众平台后格式丢失。
            </p>
            <div class="bento-inline-spec">
              <span>转译规范：</span>
              <code>&lt;span style="border-bottom: ..."&gt;</code>
              <span aria-hidden="true">·</span>
              <span>零外部依赖</span>
            </div>
          </article>

          <article class="bento-card bento-span-5">
            <div class="bento-card-head">
              <span class="bento-index">02</span>
              <Send size="18" class="bento-icon" />
            </div>
            <div class="bento-metric-row">
              <span class="bento-metric">23+</span>
              <span class="bento-metric-unit">内置内容分发渠道</span>
            </div>
            <h3 class="bento-title">多平台草稿自动同步</h3>
            <p class="bento-desc">
              关联浏览器扩展后，一键打开并填装知乎、掘金、CSDN、头条、InfoQ 等平台编辑器草稿，无需逐个复制调整。
            </p>
            <button type="button" class="bento-text-cta" @click="emit('open-launchpad')">
              <span>打开分发面板</span>
              <ArrowRight size="14" />
            </button>
          </article>

          <article class="bento-card bento-span-5">
            <div class="bento-card-head">
              <span class="bento-index">03</span>
              <Layers size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">主题系统与视觉素材库</h3>
            <p class="bento-desc">
              内置多套文章主题、Mac 代码配色与开头导读 / 文末名片组件，支持可视化调节与源码级 CSS 自定义。
            </p>
            <div class="bento-dual-links">
              <button type="button" class="bento-text-cta" @click="emit('open-templates')">
                <span>浏览精选模板</span>
                <ArrowRight size="14" />
              </button>
              <button type="button" class="bento-text-cta" @click="emit('open-materials')">
                <span>素材中心</span>
                <ArrowRight size="14" />
              </button>
            </div>
          </article>

          <article class="bento-card bento-span-7">
            <div class="bento-card-head">
              <span class="bento-index">04</span>
              <ShieldCheck size="18" class="bento-icon" />
            </div>
            <h3 class="bento-title">本地优先编辑与多端云同步</h3>
            <p class="bento-desc">
              所有文稿、历史快照、自定义主题与自建分发平台配置默认即时保存于本地，支持随时绑定 TiDB、Neon 或 GitHub 仓库实现跨设备加密备份。
            </p>
            <div class="bento-inline-spec">
              <span>实时本地落盘</span>
              <span aria-hidden="true">·</span>
              <span>历史版本回溯</span>
              <span aria-hidden="true">·</span>
              <span>自定义渠道扩展</span>
            </div>
          </article>
        </div>
      </section>

      <!-- Supported Channels Matrix -->
      <section id="supported-channels-section" class="channels-section">
        <div class="channels-header-row">
          <div class="section-intro">
            <p class="section-kicker">分发矩阵</p>
            <h2 class="section-heading">覆盖全网主流写作与技术社区</h2>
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
          <span class="footer-copy">© 2026 EASY MD · 让优质内容自由流动</span>
        </div>

        <nav class="footer-nav" aria-label="底部导航">
          <button type="button" class="footer-nav-link" @click="emit('enter-editor')">排版工作台</button>
          <button type="button" class="footer-nav-link" @click="emit('open-launchpad')">多平台分发</button>
          <button type="button" class="footer-nav-link" @click="emit('open-templates')">精选模板</button>
          <button type="button" class="footer-nav-link" @click="emit('open-materials')">素材中心</button>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* ─── Design Tokens: Crisp Editorial Studio (Light default + Dark optical pair) ─── */
.landing-shell {
  --ld-bg: #f6f7f9;
  --ld-surface: #ffffff;
  --ld-surface-muted: #f0f2f5;
  --ld-surface-code: #f3f5f8;
  --ld-border: rgba(15, 23, 42, 0.09);
  --ld-border-strong: rgba(15, 23, 42, 0.16);
  --ld-ink: #111318;
  --ld-ink-secondary: #475569;
  --ld-ink-muted: #64748b;
  --ld-accent: #0f766e;
  --ld-accent-soft: rgba(15, 118, 110, 0.08);
  --ld-cta-bg: #111318;
  --ld-cta-ink: #ffffff;
  --ld-cta-hover: #272b36;
  --ld-grid-line: rgba(15, 23, 42, 0.045);
  --ld-shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -16px rgba(15, 23, 42, 0.09);
  --ld-nav-bg: rgba(246, 247, 249, 0.86);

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
  --ld-bg: #171b22;
  --ld-surface: #1f242e;
  --ld-surface-muted: #262c38;
  --ld-surface-code: #161a22;
  --ld-border: rgba(255, 255, 255, 0.09);
  --ld-border-strong: rgba(255, 255, 255, 0.17);
  --ld-ink: #f1f5f9;
  --ld-ink-secondary: #cbd5e1;
  --ld-ink-muted: #94a3b8;
  --ld-accent: #22d3ee;
  --ld-accent-soft: rgba(34, 211, 238, 0.12);
  --ld-cta-bg: #f1f5f9;
  --ld-cta-ink: #0f172a;
  --ld-cta-hover: #ffffff;
  --ld-grid-line: rgba(255, 255, 255, 0.045);
  --ld-shadow-card: 0 1px 0 rgba(255, 255, 255, 0.05) inset, 0 20px 44px -20px rgba(0, 0, 0, 0.45);
  --ld-nav-bg: rgba(23, 27, 34, 0.86);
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
.studio-tab-btn:focus-visible,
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
  padding: 52px 0 68px;
  text-align: left;
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 36px;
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
  margin: 0 0 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ld-accent);
  letter-spacing: 0.015em;
  text-align: left;
}

.hero-headline {
  margin: 0 0 16px;
  font-size: clamp(2.25rem, 3.6vw, 3.2rem);
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -0.012em;
  color: var(--ld-ink);
  text-align: left;
  text-wrap: balance;
}

.hero-subcopy {
  margin: 0 0 26px;
  font-size: 15px;
  line-height: 1.68;
  color: var(--ld-ink-secondary);
  max-width: 48ch;
  text-align: left;
}

/* Integrated Composer Surface */
.composer-surface {
  width: 100%;
  box-sizing: border-box;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 14px;
  padding: 16px;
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
}

.composer-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ld-ink);
}

.composer-meta {
  font-size: 12px;
  color: var(--ld-ink-muted);
  font-family: 'JetBrains Mono', ui-monospace, monospace;
}

.composer-textarea {
  width: 100%;
  min-height: 92px;
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
  padding: 12px 14px;
  color: var(--ld-ink);
  font-family: 'JetBrains Mono', 'PingFang SC', ui-monospace, monospace;
  font-size: 13px;
  line-height: 1.6;
  outline: none;
  box-sizing: border-box;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.composer-textarea:focus {
  border-color: var(--ld-accent);
  background: var(--ld-surface);
}

.composer-textarea::placeholder {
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
  margin-top: 18px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ld-ink-muted);
}

.proof-muted {
  color: var(--ld-ink-secondary);
  font-weight: 500;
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

/* ─── Right Column: Interactive Split Workbench Frame ─── */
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
  padding: 12px 16px;
  border-bottom: 1px solid var(--ld-border);
  background: var(--ld-surface-muted);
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

.studio-mode-caption {
  font-size: 12px;
  color: var(--ld-ink-muted);
  white-space: nowrap;
}

.studio-panes {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
  min-height: 312px;
}

.studio-pane {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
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
  gap: 12px;
  font-size: 13.5px;
  line-height: 1.72;
  color: var(--ld-ink);
}

.preview-sheet-title {
  margin: 0;
  padding-bottom: 8px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  border-bottom: 2px solid var(--ld-accent);
  color: var(--ld-ink);
}

.preview-sheet-quote {
  margin: 0;
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--ld-surface-muted);
  border: 1px solid var(--ld-border);
  font-size: 12.5px;
  color: var(--ld-ink-secondary);
}

.preview-sheet-para {
  margin: 0;
  font-size: 13px;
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

.studio-logos {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
}

.studio-logos::-webkit-scrollbar {
  display: none;
}

.studio-logo-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--ld-border);
  background: var(--ld-surface);
  color: var(--ld-ink-secondary);
  font-size: 12px;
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
  width: 15px;
  height: 15px;
  object-fit: contain;
  border-radius: 3px;
  background: #ffffff;
  padding: 1px;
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
  font-size: clamp(1.5rem, 2.4vw, 2rem);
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

.bento-inline-spec {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--ld-border);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--ld-ink-muted);
}

.bento-inline-spec code {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11.5px;
  color: var(--ld-ink-secondary);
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
    padding: 28px 0 40px;
  }

  .studio-panes {
    grid-template-columns: minmax(0, 1fr);
  }

  .studio-pane-source {
    border-right: none;
    border-bottom: 1px solid var(--ld-border);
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
  .studio-tab-btn,
  .studio-logo-btn,
  .channels-tab-btn,
  .channel-row-card {
    transition: none;
  }
}
</style>
