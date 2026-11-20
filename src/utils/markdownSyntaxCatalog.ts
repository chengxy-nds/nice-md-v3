export type MarkdownSyntaxGroupId = 'basic' | 'extended';

export interface MarkdownSyntaxVariant {
  id: string;
  label: string;
  markdown: string;
}

export interface MarkdownSyntaxItem {
  id: string;
  group: MarkdownSyntaxGroupId;
  title: string;
  syntaxHint: string;
  description: string;
  keywords: string[];
  variants: MarkdownSyntaxVariant[];
}

export const MARKDOWN_SYNTAX_GROUPS: { id: MarkdownSyntaxGroupId; label: string }[] = [
  { id: 'basic', label: '基础排版语法' },
  { id: 'extended', label: '扩展与专业语法' }
];

export const MARKDOWN_SYNTAX_CATALOG: MarkdownSyntaxItem[] = [
  {
    id: 'headings',
    group: 'basic',
    title: '多级标题 (H1–H6)',
    syntaxHint: '# ~ ######',
    description: '支持 1 到 6 级标准标题，点击预览区标题可直接替换精美排版样式。',
    keywords: ['标题', 'heading', 'h1', 'h2', 'h3', '大纲'],
    variants: [
      {
        id: 'h1-h3',
        label: '常用三级 (H1–H3)',
        markdown: `# 一级主标题\n\n## 二级章节标题\n\n### 三级小节标题`
      },
      {
        id: 'h1-h6',
        label: '完整六级 (H1–H6)',
        markdown: `# 一级标题 H1\n## 二级标题 H2\n### 三级标题 H3\n#### 四级标题 H4\n##### 五级标题 H5\n###### 六级标题 H6`
      }
    ]
  },
  {
    id: 'text-emphasis',
    group: 'basic',
    title: '粗体、斜体与删除线',
    syntaxHint: '**粗体** *斜体*',
    description: '常用行内强调语法，支持组合嵌套使用，适配公众号与富文本导出。',
    keywords: ['粗体', '斜体', '删除线', 'bold', 'italic', 'del', '强调'],
    variants: [
      {
        id: 'combo',
        label: '组合示例',
        markdown: `**粗体强调**：用于突出核心结论。\n\n*斜体文本*：用于补充说明或引用概念。\n\n***粗斜体组合***：用于最高优先级提醒。\n\n~~删除线文本~~：用于标记已变更或废弃的内容。`
      }
    ]
  },
  {
    id: 'inline-extensions',
    group: 'extended',
    title: '下划线、高亮与上下标',
    syntaxHint: '++ == ^2^ ~2~',
    description: '双加号绘制下划线、双等号荧光高亮，以及化学式下标与数学幂次上标。',
    keywords: ['下划线', '高亮', '上标', '下标', 'mark', 'sup', 'sub', 'highlight'],
    variants: [
      {
        id: 'all-inline',
        label: '全套行内标记',
        markdown: `* **双加号下划线**：++使用双加号绘制重点下划线++（亦兼容 <u>原生下划线</u>）\n* **荧光高亮标记**：==使用双等号高亮核心关键词==\n* **上标与下标**：水的分子式是 H~2~O，勾股定理 X^2^ + Y^2^ = Z^2^`
      }
    ]
  },
  {
    id: 'lists',
    group: 'basic',
    title: '无序、有序与任务清单',
    syntaxHint: '* / 1. / - [x]',
    description: '支持多级缩进列表、步骤编号列表及 GFM 待办复选框清单。',
    keywords: ['列表', '无序', '有序', '任务', 'checklist', 'todo', 'list'],
    variants: [
      {
        id: 'unordered-ordered',
        label: '无序与有序',
        markdown: `* **第一级要点 A**\n  * 缩进二级要点 A-1\n  * 缩进二级要点 A-2\n* **第一级要点 B**\n\n1. 第一步：梳理文章核心结构\n2. 第二步：选择主题并微调间距\n3. 第三步：一键复制到公众号草稿箱`
      },
      {
        id: 'checklist',
        label: '任务清单',
        markdown: `- [x] **已完成**：确认文章大纲与配图素材\n- [x] **已完成**：应用自定义排版主题\n- [ ] **待办**：校对文末脚注与外链`
      }
    ]
  },
  {
    id: 'blockquote',
    group: 'basic',
    title: '引用块与多级嵌套',
    syntaxHint: '> / >> / >>>',
    description: '支持单层金句引用以及多层嵌套引用，可一键替换为精选引用卡片。',
    keywords: ['引用', '金句', 'blockquote', 'quote', '嵌套'],
    variants: [
      {
        id: 'single-quote',
        label: '基础引用',
        markdown: `> 优秀的排版不是堆砌装饰，而是用克制的留白与清晰的层级，把读者顺滑地带到文章末尾。`
      },
      {
        id: 'nested-quote',
        label: '多级嵌套引用',
        markdown: `> 📌 **一级观点**：现代内容创作的三要素\n>> 💡 **二级展开**：清晰结构、视觉节奏与精准表达\n>>> 🚀 **三级总结**：工具越顺手，创作越专注`
      }
    ]
  },
  {
    id: 'callout',
    group: 'extended',
    title: '提示卡片容器',
    syntaxHint: '::: tip / warning',
    description: '支持 note、info、tip、important、warning、danger、caution 七种语义提示箱，自动转为微信内联卡片。',
    keywords: ['提示', '卡片', '容器', 'callout', 'tip', 'warning', 'danger', 'note', 'important'],
    variants: [
      {
        id: 'tip',
        label: 'Tip 技巧',
        markdown: `::: tip 效率提升技巧\n使用 **\`[TOC]\`** 自动目录、**\`==高亮==\`** 与 **\`:rocket:\`** 短代码，无需手写 HTML 即可排出一篇层次分明的长文。\n:::`
      },
      {
        id: 'important',
        label: 'Important 要点',
        markdown: `::: important 关键核心要点\n提示卡片内部支持完整 Markdown 嵌套，包括**加粗文本**、\`行内代码\`与列表条目。\n:::`
      },
      {
        id: 'warning-danger',
        label: 'Warning / Danger',
        markdown: `::: warning 重点注意\n建议保持段落简短，每 3–4 行适当留白以提升手机端阅读体验。\n:::\n\n::: danger 高危提醒\n闭合容器时请确保首尾 \`:::\` 均独占一行，避免后续段落被包裹。\n:::`
      }
    ]
  },
  {
    id: 'details',
    group: 'extended',
    title: '折叠详情块',
    syntaxHint: '::: details / <details>',
    description: '支持纯 Markdown `::: details` 语法及原生 HTML `<details>`，导出公众号时自动展开为静态卡片。',
    keywords: ['折叠', '详情', 'details', 'summary', '展开'],
    variants: [
      {
        id: 'md-details',
        label: 'Markdown 语法',
        markdown: `::: details 点击展开查看详细配置说明\n内部支持 **加粗强调**、\`行内代码\` 与列表说明；一键复制到公众号时会自动转为静态可读卡片。\n:::`
      },
      {
        id: 'html-details',
        label: 'HTML 原生写法',
        markdown: `<details>\n  <summary>🔍 点击展开查看高阶技术细节</summary>\n  <p>支持在 Markdown 中直接混排原生 HTML 折叠块与自定义行内样式。</p>\n</details>`
      }
    ]
  },
  {
    id: 'table',
    group: 'basic',
    title: '数据表格',
    syntaxHint: '| 表头 | 内容 |',
    description: '标准 GFM 表格，支持左/中/右列对齐，可在预览区点击替换为卡片式表格模板。',
    keywords: ['表格', 'table', '对齐', '对比'],
    variants: [
      {
        id: 'basic-table',
        label: '对比表格',
        markdown: `| 语法功能 | Markdown 写法 | 适用场景 |\n| :--- | :--- | :--- |\n| **自动目录** | \`[TOC]\` | 长文导航跳转 |\n| **荧光高亮** | \`==关键词==\` | 核心概念标注 |\n| **中文注音** | \`{山海}^(shān hǎi)\` | 生僻字与注释 |\n| **数学公式** | \`$E=mc^2$\` | 技术与理工推导 |`
      }
    ]
  },
  {
    id: 'code-block',
    group: 'extended',
    title: '代码块与行内代码',
    syntaxHint: '```lang / `code`',
    description: '支持多语言语法高亮、Mac 风格窗口顶栏以及行内代码片段。',
    keywords: ['代码', 'code', 'pre', '高亮', 'javascript', 'sql', 'yaml'],
    variants: [
      {
        id: 'fenced-js',
        label: '多语言代码块',
        markdown: `行内使用 \`getEarlyBeanReference()\` 标记函数名。\n\n\`\`\`javascript\nfunction publishArticle(title, themeId = 'wechat-classic') {\n  const payload = { title, themeId, timestamp: Date.now() };\n  return payload;\n}\n\`\`\``
      },
      {
        id: 'sql-code',
        label: 'SQL 查询',
        markdown: `\`\`\`sql\nSELECT id, title, author, views_count\nFROM articles\nWHERE status = 'PUBLISHED' AND is_deleted = 0\nORDER BY created_at DESC\nLIMIT 10;\n\`\`\``
      }
    ]
  },
  {
    id: 'mermaid',
    group: 'extended',
    title: 'Mermaid 全系图表',
    syntaxHint: '```mermaid',
    description: '支持流程图、时序图、类图、状态图、ER图、甘特图、饼图、思维导图、时间线、Git图、C4、桑基图、XY图、看板等全系 Mermaid 图形语法。',
    keywords: [
      'mermaid', '流程图', '时序图', '类图', '状态图', 'er', '甘特图', '饼图',
      '思维导图', '时间线', 'git', '旅程图', '象限图', '需求图', 'c4',
      '桑基图', '柱状图', '块图', '数据包', '看板', '架构图', '雷达图', '树图',
      'flowchart', 'sequence', 'class', 'state', 'gantt', 'pie', 'mindmap',
      'timeline', 'gitgraph', 'journey', 'quadrant', 'requirement', 'sankey',
      'xychart', 'block', 'packet', 'kanban', 'architecture', 'radar', 'treemap'
    ],
    variants: [
      {
        id: 'flowchart',
        label: '流程图',
        markdown: `\`\`\`mermaid\nflowchart TD\n    A[撰写 Markdown] --> B[实时主题渲染]\n    B --> C{选择导出渠道}\n    C -- 微信公众号 --> D[一键复制或同步草稿]\n    C -- 离线归档 --> E[导出 PDF / Word / PNG]\n\`\`\``
      },
      {
        id: 'sequence',
        label: '时序图',
        markdown: `\`\`\`mermaid\nsequenceDiagram\n    autonumber\n    actor U as 创作者\n    participant E as EasyMD 编辑器\n    participant W as 公众号草稿箱\n    U->>E: 编写内容并套用主题\n    E->>W: 推送内联排版 HTML\n    W-->>U: 返回同步成功状态\n\`\`\``
      },
      {
        id: 'class',
        label: '类图',
        markdown: `\`\`\`mermaid\nclassDiagram\n    class Document {\n      +String id\n      +String title\n      +compile() String\n    }\n    class ThemePreset {\n      +String name\n      +applyStyles()\n    }\n    Document --> ThemePreset : uses\n\`\`\``
      },
      {
        id: 'state',
        label: '状态图',
        markdown: `\`\`\`mermaid\nstateDiagram-v2\n    [*] --> 草稿编写\n    草稿编写 --> 预览校对 : 实时编译\n    预览校对 --> 已发布 : 同步草稿箱\n    预览校对 --> 草稿编写 : 继续修改\n    已发布 --> [*]\n\`\`\``
      },
      {
        id: 'er',
        label: 'ER 实体图',
        markdown: `\`\`\`mermaid\nerDiagram\n    ARTICLE ||--o{ TAG_REL : has\n    THEME ||--o{ ARTICLE : styles\n    ARTICLE {\n      string id PK\n      string title\n      datetime updated_at\n    }\n    THEME {\n      string id PK\n      string name\n    }\n\`\`\``
      },
      {
        id: 'gantt',
        label: '甘特图',
        markdown: `\`\`\`mermaid\ngantt\n    title 内容发布排期计划\n    dateFormat YYYY-MM-DD\n    section 选题策划\n    大纲整理 :done, a1, 2026-08-01, 2d\n    技术调研 :active, a2, after a1, 3d\n    section 撰写与排版\n    初稿写作 :a3, after a2, 3d\n    配图终审 :a4, after a3, 2d\n\`\`\``
      },
      {
        id: 'pie',
        label: '饼图',
        markdown: `\`\`\`mermaid\npie showData\n    title 文章分发渠道占比\n    "微信公众号" : 48\n    "掘金 / 知乎" : 27\n    "独立博客" : 15\n    "PDF 归档" : 10\n\`\`\``
      },
      {
        id: 'mindmap',
        label: '思维导图',
        markdown: `\`\`\`mermaid\nmindmap\n  root((EasyMD 排版))\n    核心语法\n      标准 Markdown\n      数学公式 KaTeX\n      全系 Mermaid\n    分发导出\n      微信公众号\n      Word / PDF / PNG\n\`\`\``
      },
      {
        id: 'timeline',
        label: '时间线',
        markdown: `\`\`\`mermaid\ntimeline\n    title 版本演进里程碑\n    2025 Q4 : 实时双栏引擎上线\n    2026 Q1 : 素材中心与主题可视化\n    2026 Q2 : 跨端云同步与扩展语法\n    2026 Q3 : 全系 Mermaid 与矢量公式\n\`\`\``
      },
      {
        id: 'gitGraph',
        label: 'Git 分支图',
        markdown: `\`\`\`mermaid\ngitGraph\n    commit id: "init"\n    branch feat/theme\n    checkout feat/theme\n    commit id: "add presets"\n    checkout main\n    merge feat/theme tag: "v1.2"\n    commit id: "release"\n\`\`\``
      },
      {
        id: 'journey',
        label: '用户旅程图',
        markdown: `\`\`\`mermaid\njourney\n    title 创作者日常发文旅程\n    section 撰写阶段\n      打开编辑器: 5: 创作者\n      编写正文与公式: 4: 创作者\n    section 排版阶段\n      切换主题配色: 5: 创作者\n      同步到公众号: 5: 创作者\n\`\`\``
      },
      {
        id: 'quadrantChart',
        label: '四象限图',
        markdown: `\`\`\`mermaid\nquadrantChart\n    title 选题价值评估矩阵\n    x-axis 制作成本低 --> 制作成本高\n    y-axis 传播潜力低 --> 传播潜力高\n    quadrant-1 重点深耕\n    quadrant-2 高性价比爆款\n    quadrant-3 谨慎投入\n    quadrant-4 长尾储备\n    深度教程: [0.75, 0.85]\n    效率清单: [0.25, 0.82]\n    版本简讯: [0.22, 0.35]\n\`\`\``
      },
      {
        id: 'requirementDiagram',
        label: '需求图',
        markdown: `\`\`\`mermaid\nrequirementDiagram\n    requirement req_render {\n      id: "REQ-01"\n      text: "支持全部 Mermaid 与 KaTeX 公式"\n      risk: low\n      verifymethod: test\n    }\n    element preview_engine {\n      type: Module\n    }\n    preview_engine - satisfies -> req_render\n\`\`\``
      },
      {
        id: 'C4Context',
        label: 'C4 架构图',
        markdown: `\`\`\`mermaid\nC4Context\n    title EasyMD 内容发布系统上下文\n    Person(author, "创作者", "编写 Markdown 文档")\n    System(easymd, "EasyMD", "实时排版与导出工作台")\n    System_Ext(wechat, "公众号后台", "接收图文草稿")\n    Rel(author, easymd, "撰写并预览")\n    Rel(easymd, wechat, "同步内联 HTML")\n\`\`\``
      },
      {
        id: 'sankey',
        label: '桑基图',
        markdown: `\`\`\`mermaid\nsankey-beta\nOrganic Search,Article Read,62\nOrganic Search,Bounce,18\nSocial Share,Article Read,35\nArticle Read,Like & Save,28\nArticle Read,Subscribe,14\n\`\`\``
      },
      {
        id: 'xychart',
        label: 'XY 图表',
        markdown: `\`\`\`mermaid\nxychart-beta\n    title "月度阅读与互动趋势"\n    x-axis ["1月", "2月", "3月", "4月", "5月"]\n    y-axis "阅读量" 0 --> 12000\n    bar [4200, 5800, 7400, 9100, 10800]\n    line [3800, 5100, 6900, 8600, 10200]\n\`\`\``
      },
      {
        id: 'block',
        label: '模块框图',
        markdown: `\`\`\`mermaid\nblock-beta\n    columns 3\n    A["Markdown 输入"] B["样式编译引擎"] C["多平台导出"]\n    A --> B\n    B --> C\n\`\`\``
      },
      {
        id: 'packet',
        label: '数据包图',
        markdown: `\`\`\`mermaid\npacket-beta\n    0-15: "Source Port"\n    16-31: "Destination Port"\n    32-63: "Sequence Number"\n    64-95: "Acknowledgment Number"\n\`\`\``
      },
      {
        id: 'kanban',
        label: '敏捷看板',
        markdown: `\`\`\`mermaid\nkanban\n    待策划\n      task1[选题调研]\n    撰写中\n      task2[绘制架构图]\n    已发布\n      task3[排版终稿上线]\n\`\`\``
      },
      {
        id: 'architecture',
        label: '云架构图',
        markdown: `\`\`\`mermaid\narchitecture-beta\n    group app(cloud)[EasyMD Cloud]\n    service web(server)[Web App] in app\n    service store(database)[Cloud Sync] in app\n    web:R -- L:store\n\`\`\``
      },
      {
        id: 'radar',
        label: '雷达图',
        markdown: `\`\`\`mermaid\nradar-beta\n    title 排版引擎能力评估\n    axis speed["渲染速度"], theme["主题定制"], math["公式精度"], chart["图表兼容"], exp["导出稳定"]\n    curve v1["EasyMD"]{92, 95, 96, 98, 94}\n\`\`\``
      },
      {
        id: 'treemap',
        label: '矩形树图',
        markdown: `\`\`\`mermaid\ntreemap-beta\n    "文章模块构成"\n      "正文与标题": 45\n      "流程图与图表": 25\n      "代码片段": 20\n      "公式与引用": 10\n\`\`\``
      }
    ]
  },
  {
    id: 'math',
    group: 'extended',
    title: 'LaTeX 数学公式',
    syntaxHint: '$...$ / $$...$$',
    description: '支持行内公式与独立居中公式块，实时渲染为高清矢量公式。',
    keywords: ['数学', '公式', 'latex', 'math', 'katex'],
    variants: [
      {
        id: 'math-both',
        label: '行内 + 独立公式',
        markdown: `行内嵌入质能方程 $E = mc^2$ 与欧拉恒等式 $e^{i\\pi} + 1 = 0$。\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}, \\quad f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi)\\,e^{2\\pi i \\xi x}\\,d\\xi\n$$`
      },
      {
        id: 'math-matrix',
        label: '矩阵与分段函数',
        markdown: `线性变换矩阵 $A = \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$ 与激活函数：\n\n$$\n\\text{ReLU}(x) = \\begin{cases} x, & x > 0 \\\\ 0, & x \\le 0 \\end{cases}\n$$`
      }
    ]
  },
  {
    id: 'links-images',
    group: 'basic',
    title: '链接与指定尺寸图片',
    syntaxHint: '[](url) / =260xauto',
    description: '支持标准超链接与扩展图片尺寸语法 `=宽x高`，外部链接分发时自动转为文末脚注。',
    keywords: ['链接', '图片', '尺寸', 'link', 'img', 'image', '宽高'],
    variants: [
      {
        id: 'link-and-sized-img',
        label: '链接与定宽图片',
        markdown: `* 外部参考链接：[EasyMD 官网](https://github.com)\n* 指定宽度图片：\`=260xauto\`\n\n![指定宽度示例图 (=260xauto)](https://firebook.oss-cn-beijing.aliyuncs.com/2026/08/841876a55a964959.png =260xauto)`
      }
    ]
  },
  {
    id: 'toc',
    group: 'extended',
    title: '自动目录导航',
    syntaxHint: '[TOC]',
    description: '独占一行放置 `[TOC]`，自动汇总全文标题并生成可点击跳转的层级目录。',
    keywords: ['目录', 'toc', '导航', '大纲'],
    variants: [
      {
        id: 'toc-sample',
        label: '目录示例',
        markdown: `## 目录导航\n\n[TOC]\n\n### 第一章 背景介绍\n### 第二章 核心方案`
      }
    ]
  },
  {
    id: 'definition-list',
    group: 'extended',
    title: '定义列表 (术语释义)',
    syntaxHint: '术语 + : 释义',
    description: '使用名词行紧接 `: 释义内容`，适合编写术语表、参数字典或 FAQ 问答。',
    keywords: ['定义', '术语', '解释', 'definition', 'dl'],
    variants: [
      {
        id: 'dl-sample',
        label: '术语释义',
        markdown: `Markdown\n: 轻量级标记语言，用纯文本即可编写结构清晰、易读易写的富排版内容。\n\nEasyMD 排版引擎\n: 自动解析 \`[TOC]\`、定义列表、注音与 \`:::\` 提示卡片，并实时转为微信兼容的内联样式。`
      }
    ]
  },
  {
    id: 'ruby-abbr-kbd',
    group: 'extended',
    title: '中文注音、缩写与按键',
    syntaxHint: '{字}^(音) / <kbd>',
    description: '支持 `{文字}^(拼音)` 注音标注、`*[ABBR]: 释义` 术语提示以及 `<kbd>` 键盘按键标签。',
    keywords: ['注音', '拼音', 'ruby', '缩写', 'abbr', '键盘', 'kbd', '按键'],
    variants: [
      {
        id: 'ruby-kbd',
        label: '注音、缩写与按键',
        markdown: `支持中文注音标注：{山海}^(shān hǎi) 与 {排版}^(pái bǎn)。\n\n快捷键提示：按 <kbd>Ctrl</kbd> + <kbd>C</kbd> 复制，按 <kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴。\n\n术语悬停释义：如 HTML、API 与 SVG 会在悬停时显示完整解释。\n\n*[HTML]: Hyper Text Markup Language（超文本标记语言）\n*[API]: Application Programming Interface（应用程序编程接口）\n*[SVG]: Scalable Vector Graphics（可缩放矢量图形）`
      }
    ]
  },
  {
    id: 'footnotes',
    group: 'extended',
    title: '文末脚注引用',
    syntaxHint: '[^1] / [^1]:',
    description: '在正文中插入 `[^1]`，并在文档末尾定义来源说明，导出时自动编号并生成参考文献列表。',
    keywords: ['脚注', '引用', '参考文献', 'footnote'],
    variants: [
      {
        id: 'fn-sample',
        label: '多条脚注',
        markdown: `带有文献说明的句子[^1]，以及更多排版扩展细节[^2]。\n\n[^1]: 脚注常用于长文或技术文章的文献来源标注。\n[^2]: 支持多条脚注自动按引用顺序编号。`
      }
    ]
  },
  {
    id: 'emoji',
    group: 'extended',
    title: 'Emoji 短代码',
    syntaxHint: ':rocket: :sparkles:',
    description: '内置常见表情短代码自动解析，无需切换输入法即可快速点缀标题与段落。',
    keywords: ['emoji', '表情', '短代码', 'rocket', 'fire'],
    variants: [
      {
        id: 'emoji-sample',
        label: '常用短代码',
        markdown: `:rocket: 效率翻倍 | :sparkles: 质感排版 | :bulb: 灵感记录 | :fire: 热门推荐 | :100: 满分完成 | :white_check_mark: 校验通过`
      }
    ]
  },
  {
    id: 'divider',
    group: 'basic',
    title: '水平分割线',
    syntaxHint: '---',
    description: '用于分隔不同章节或内容模块，可在预览区点击替换为波浪线、星标线等装饰分割线。',
    keywords: ['分割线', '分隔线', 'hr', 'divider'],
    variants: [
      {
        id: 'hr-sample',
        label: '章节分隔',
        markdown: `第一部分正文内容。\n\n---\n\n第二部分正文内容。`
      }
    ]
  },
  {
    id: 'html-frontmatter',
    group: 'extended',
    title: '对齐、彩色文字与 Front Matter',
    syntaxHint: '<p align> / --- yaml',
    description: '支持原生 `<font color>`、`<p align="center|right">` 段落对齐与文档顶部 YAML 元信息（预览自动隐藏）。',
    keywords: ['对齐', '居中', '右对齐', '彩色', 'html', 'yaml', 'front matter'],
    variants: [
      {
        id: 'align-color',
        label: '彩色文字与对齐',
        markdown: `<font color="#2563eb">蓝色强调</font> | <font color="#dc2626">红色警示</font> | <font color="#059669">绿色成功</font>\n\n<p align="center"><b>【居中展示】</b> 极简多平台排版工作台</p>\n\n<p align="right">—— 撰稿于 2026 年</p>`
      },
      {
        id: 'front-matter',
        label: 'YAML 元信息头',
        markdown: `---\ntitle: 文章标题\nauthor: 作者署名\ntags: [Markdown, 微信公众号, 排版]\n---`
      }
    ]
  }
];

export function filterMarkdownSyntaxCatalog(query: string): MarkdownSyntaxItem[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return MARKDOWN_SYNTAX_CATALOG;
  return MARKDOWN_SYNTAX_CATALOG.filter((item) => {
    if (item.title.toLowerCase().includes(q)) return true;
    if (item.syntaxHint.toLowerCase().includes(q)) return true;
    if (item.description.toLowerCase().includes(q)) return true;
    return item.keywords.some((kw) => kw.toLowerCase().includes(q));
  });
}

export function getMarkdownSyntaxById(id: string | null | undefined): MarkdownSyntaxItem {
  return (
    MARKDOWN_SYNTAX_CATALOG.find((item) => item.id === id) ||
    MARKDOWN_SYNTAX_CATALOG[0]
  );
}

export function getAdjacentSyntaxId(currentId: string, delta: number): string {
  const idx = MARKDOWN_SYNTAX_CATALOG.findIndex((item) => item.id === currentId);
  const safeIdx = idx === -1 ? 0 : idx;
  const nextIdx =
    (safeIdx + delta + MARKDOWN_SYNTAX_CATALOG.length) %
    MARKDOWN_SYNTAX_CATALOG.length;
  return MARKDOWN_SYNTAX_CATALOG[nextIdx].id;
}
