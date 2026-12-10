/**
 * Schema, defaults, HTML escaping, and image URL validation
 * for article header and footer widgets.
 * Pure isomorphic module (safe in Node tests and browser).
 */

export function escapeWidgetHtml(value) {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeWidgetMultiline(value) {
  return escapeWidgetHtml(value).replace(/\r?\n/g, '<br/>');
}

export function sanitizeWidgetImageUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/[^\s"'<>]*$/.test(trimmed) && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function sanitizeWidgetHref(href) {
  if (typeof href !== 'string') return '#';
  const trimmed = href.trim();
  if (!trimmed) return '#';
  if (trimmed === '#') return '#';
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  if (/^\/[^\s"'<>]*$/.test(trimmed) && !trimmed.startsWith('//')) return trimmed;
  return '#';
}

export const DEFAULT_PREVIOUS_ARTICLES_TEXT = [
  '如何建立可持续的知识库体系 | #',
  '长文排版的视觉呼吸感与字距控制 | #',
  '从零搭建高效内容工作流 | #'
].join('\n');

export function parsePreviousArticlesText(rawText, fallbackText = DEFAULT_PREVIOUS_ARTICLES_TEXT) {
  const source = typeof rawText === 'string' && rawText.trim() ? rawText : fallbackText;
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6);

  if (!lines.length) {
    return [
      { title: '如何建立可持续的知识库体系', href: '#' },
      { title: '长文排版的视觉呼吸感与字距控制', href: '#' },
      { title: '从零搭建高效内容工作流', href: '#' }
    ];
  }

  return lines.map((line) => {
    const sepIdx = line.indexOf('|');
    if (sepIdx === -1) {
      return { title: line, href: '#' };
    }
    const title = line.slice(0, sepIdx).trim() || '未命名文章';
    const href = sanitizeWidgetHref(line.slice(sepIdx + 1));
    return { title, href };
  });
}

export function parseSocialChannelsText(
  rawText,
  fallbackText = '微信公众号 / 知乎专栏 / 稀土掘金 / GitHub'
) {
  const source = typeof rawText === 'string' && rawText.trim() ? rawText : fallbackText;
  const items = source
    .split(/[/|、,\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
  return items.length ? items : ['微信公众号', '知乎专栏', '稀土掘金', 'GitHub'];
}

export const WIDGET_SCHEMAS = {
  'hdr-135-guide-card': {
    fields: [
      { key: 'headerBadge', label: '栏目眉题', type: 'text', defaultValue: '专栏导读', placeholder: '如：专栏导读' },
      { key: 'headerReadTime', label: '阅读时长', type: 'text', defaultValue: '5 分钟', placeholder: '如：5 分钟' },
      {
        key: 'headerSummary',
        label: '导读正文',
        type: 'textarea',
        rows: 3,
        defaultValue: '本文系统梳理了从底层逻辑到实操落地的完整方法，建议收藏后结合实际场景对照阅读。',
        placeholder: '输入文章开篇导读摘要'
      }
    ],
    image: {
      key: 'headerImage',
      label: '卡片配图',
      hint: '支持本地上传或图片链接，显示在导读卡右侧',
      shape: 'square'
    }
  },
  'hw-tldr-summary': {
    fields: [
      { key: 'headerTitle', label: '卡片标题', type: 'text', defaultValue: '核心要点', placeholder: '如：核心要点' },
      { key: 'headerReadTime', label: '右上角标', type: 'text', defaultValue: '1 分钟速览', placeholder: '如：1 分钟速览' },
      {
        key: 'headerSummary',
        label: '要点正文',
        type: 'textarea',
        rows: 3,
        defaultValue: '通过结构化排版与统一视觉规范，减少多平台发布时的重复调整成本，让阅读焦点回到内容本身。',
        placeholder: '提炼 1~3 句全文核心结论'
      }
    ],
    image: {
      key: 'headerImage',
      label: '刊首配图',
      hint: '可选上传横图或栏目徽标',
      shape: 'landscape'
    }
  },
  'hdr-simple-indigo': {
    fields: [
      { key: 'headerBadge', label: '提示标签', type: 'text', defaultValue: '阅读提示', placeholder: '如：阅读提示' },
      {
        key: 'headerGuideText',
        label: '提示文案',
        type: 'textarea',
        rows: 2,
        defaultValue: '本文已收录至专栏合集，建议配合文末参考清单一起阅读。',
        placeholder: '输入简短阅读提示'
      }
    ],
    image: {
      key: 'headerImage',
      label: '栏目徽标',
      hint: '可选小图或专栏图标',
      shape: 'square'
    }
  },
  'hw-atelier-masthead': {
    fields: [
      { key: 'headerTitle', label: '刊首主标', type: 'text', defaultValue: '卷首导读', placeholder: '如：卷首导读' },
      { key: 'headerIssueLabel', label: '期号栏目', type: 'text', defaultValue: '第一期 · 专论', placeholder: '如：第一期 · 专论' },
      { key: 'headerReadTime', label: '阅读时长', type: 'text', defaultValue: '约 6 分钟', placeholder: '如：约 6 分钟' },
      {
        key: 'headerGuideText',
        label: '导读正文',
        type: 'textarea',
        rows: 3,
        defaultValue: '本期聚焦内容结构与出版物级视觉秩序，建议留出片刻安静时光完整阅读。',
        placeholder: '输入刊首导读语'
      }
    ],
    image: {
      key: 'headerImage',
      label: '刊首题图',
      hint: '可选版画或横向刊头图',
      shape: 'landscape'
    }
  },
  'f-135-triple-like': {
    fields: [
      { key: 'footerTip', label: '互动导语', type: 'text', defaultValue: '如果这篇内容对你有帮助', placeholder: '输入结尾互动提示' },
      { key: 'footerSubTitle', label: '补充说明', type: 'text', defaultValue: '欢迎点赞、在看或转发给需要的朋友', placeholder: '可选副标题' }
    ],
    image: {
      key: 'footerImage',
      label: '作者印章 / 配图',
      hint: '可选小图或手写签名图',
      shape: 'square'
    }
  },
  'f-135-qrcode-card': {
    fields: [
      { key: 'footerBadge', label: '栏目角标', type: 'text', defaultValue: '公众号 · 持续更新', placeholder: '如：公众号 · 持续更新' },
      { key: 'footerTitle', label: '主标题', type: 'text', defaultValue: '扫码关注公众号', placeholder: '如：扫码关注公众号' },
      {
        key: 'footerSubTitle',
        label: '引导文案',
        type: 'textarea',
        rows: 2,
        defaultValue: '每周更新实用内容与深度复盘',
        placeholder: '介绍账号更新频率与内容方向'
      }
    ],
    image: {
      key: 'footerQrImage',
      label: '二维码图片',
      hint: '上传你的公众号或个人二维码（建议 1:1 方图）',
      shape: 'square'
    }
  },
  'f-author-cta': {
    fields: [
      { key: 'footerBadge', label: '身份标签', type: 'text', defaultValue: '作者专栏', placeholder: '如：作者专栏' },
      { key: 'footerAuthor', label: '作者名称', type: 'text', defaultValue: '程序员小富', placeholder: '输入作者或品牌名' },
      { key: 'footerCtaText', label: '右侧行动词', type: 'text', defaultValue: '关注专栏', placeholder: '如：关注专栏' },
      {
        key: 'footerDesc',
        label: '作者简介',
        type: 'textarea',
        rows: 3,
        defaultValue: '专注分享后端架构、实用工具与创作经验。',
        placeholder: '输入一句话作者介绍'
      }
    ],
    image: {
      key: 'footerAvatarImage',
      label: '作者头像',
      hint: '自动裁切为圆形头像展示',
      shape: 'circle'
    }
  },
  'fw-social-matrix': {
    fields: [
      { key: 'footerTitle', label: '主标题', type: 'text', defaultValue: '在其他平台找到我', placeholder: '如：在其他平台找到我' },
      { key: 'footerSubTitle', label: '副标题', type: 'text', defaultValue: '技术文章与创作动态持续更新', placeholder: '输入一句话补充说明' },
      {
        key: 'footerSocialChannels',
        label: '平台列表（斜杠 / 分隔）',
        type: 'text',
        defaultValue: '微信公众号 / 知乎专栏 / 稀土掘金 / GitHub',
        placeholder: '如：公众号 / 知乎 / 掘金 / GitHub'
      }
    ],
    image: {
      key: 'footerImage',
      label: '主页徽标 / 二维码',
      hint: '可选小图标或联系方式二维码',
      shape: 'square'
    }
  },
  'f-previous-articles': {
    fields: [
      { key: 'footerTitle', label: '区块标题', type: 'text', defaultValue: '往期推荐', placeholder: '如：往期推荐' },
      { key: 'footerCtaText', label: '右上角提示', type: 'text', defaultValue: '查看全部', placeholder: '如：查看全部' },
      {
        key: 'footerArticles',
        label: '推荐列表（每行：标题 | 链接）',
        type: 'textarea',
        rows: 4,
        defaultValue: DEFAULT_PREVIOUS_ARTICLES_TEXT,
        placeholder: '标题 | https://...'
      }
    ],
    image: {
      key: 'footerImage',
      label: '专栏头图',
      hint: '可选横版专栏封面图',
      shape: 'landscape'
    }
  },
  'fw-atelier-colophon': {
    fields: [
      { key: 'footerBadge', label: '尾签眉题', type: 'text', defaultValue: '编后记', placeholder: '如：编后记' },
      { key: 'footerEdition', label: '期号年份', type: 'text', defaultValue: '二零二六', placeholder: '如：二零二六' },
      {
        key: 'footerNote',
        label: '编后正文',
        type: 'textarea',
        rows: 3,
        defaultValue: '感谢读至此处。我们持续关注深度思考、设计秩序与长期主义，欢迎星标或分享给同路人。',
        placeholder: '输入典藏尾签正文'
      },
      { key: 'footerAuthor', label: '落款署名', type: 'text', defaultValue: '编辑部出品', placeholder: '如：编辑部出品' }
    ],
    image: {
      key: 'footerAvatarImage',
      label: '落款印章 / 头像',
      hint: '可选方章或作者头像',
      shape: 'circle'
    }
  }
};

export function getWidgetSchema(widgetId) {
  if (!widgetId || widgetId === 'none') return null;
  return WIDGET_SCHEMAS[widgetId] || null;
}

export function getWidgetEditableKeys(widgetId) {
  const schema = getWidgetSchema(widgetId);
  if (!schema) return [];
  const keys = schema.fields.map((f) => f.key);
  if (schema.image?.key) keys.push(schema.image.key);
  return keys;
}

export function mapGlobalWidgetsToHeaderRenderOptions(globalWidgets = {}) {
  const gw = globalWidgets && typeof globalWidgets === 'object' ? globalWidgets : {};
  return {
    title: gw.headerTitle,
    badge: gw.headerBadge,
    summary: gw.headerSummary,
    readTime: gw.headerReadTime,
    guideText: gw.headerGuideText,
    issueLabel: gw.headerIssueLabel,
    imageUrl: gw.headerImage
  };
}

export function mapGlobalWidgetsToFooterRenderOptions(globalWidgets = {}) {
  const gw = globalWidgets && typeof globalWidgets === 'object' ? globalWidgets : {};
  return {
    badge: gw.footerBadge,
    author: gw.footerAuthor,
    desc: gw.footerDesc,
    tip: gw.footerTip,
    title: gw.footerTitle,
    subTitle: gw.footerSubTitle,
    ctaText: gw.footerCtaText,
    note: gw.footerNote,
    edition: gw.footerEdition,
    socialChannels: gw.footerSocialChannels,
    articlesText: gw.footerArticles,
    qrImageUrl: gw.footerQrImage,
    avatarUrl: gw.footerAvatarImage,
    imageUrl: gw.footerImage
  };
}
