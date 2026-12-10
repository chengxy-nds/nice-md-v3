/** WeChat material catalog (item 8).
 * The browseable material list shown by MaterialCenter. Imported only by the
 * lazily loaded MaterialCenter, deriving HTML directly from materialTemplates
 * and materialBuilders to guarantee 100% visual & WeChat-compatibility parity. */

import {
  buildTripleLikeFooter,
  buildQrFollowFooter,
  buildAuthorFooter,
  buildSocialMatrixFooter,
  buildPreviousArticlesFooter
} from './materialBuilders';
import {
  allMaterialTemplatesMap,
  backgroundTemplatesMap,
  listTemplatesMap
} from './materialTemplates';

const renderTpl = (id, ...args) => allMaterialTemplatesMap[id].render(...args);

const buildBgSwatch = (tplId, bgColor = '#ffffff', extraStyle = '') => {
  const tpl = backgroundTemplatesMap[tplId];
  const parts = [
    'margin: 0',
    'width: 100%',
    'height: 100%',
    'min-height: 100px',
    `background-color: ${bgColor}`
  ];
  if (tpl?.bgImage && tpl.bgImage !== 'none') {
    parts.push(`background-image: ${tpl.bgImage}`);
    if (tpl.bgSize && tpl.bgSize !== 'auto') parts.push(`background-size: ${tpl.bgSize}`);
    if (tpl.bgPosition) parts.push(`background-position: ${tpl.bgPosition}`);
  }
  parts.push('border-radius: 8px', 'box-sizing: border-box');
  if (extraStyle) parts.push(extraStyle);
  return `<section style="${parts.join('; ')};" data-material="true"></section>`;
};

const buildListDemo = (id, items) => {
  const tpl = listTemplatesMap[id];
  return `<ul style="margin: 20px 0; padding: 0; list-style: none;" data-material="true">\n${items
    .map((item, i) => tpl.render(item, i + 1))
    .join('\n')}\n</ul>`;
};

export const materials = [
  // ── 背景底纹精选素材 ──
  {
    id: 'bg-grid-classic',
    category: 'backgrounds',
    tag: '经典网格',
    styleCategory: 'minimal',
    title: '经典淡雅网格',
    description: '20px 细腻纸面方格，适合长文精读',
    tags: ['经典网格', '山海风', '底纹'],
    html: buildBgSwatch('grid', '#ffffff')
  },
  {
    id: 'bg-dot-matrix',
    category: 'backgrounds',
    tag: '波点矩阵',
    styleCategory: 'business',
    title: '波点矩阵底纹',
    description: '18px 规整微点阵，清爽现代',
    tags: ['波点矩阵', '现代设计', '科技感'],
    html: buildBgSwatch('dots', '#ffffff')
  },
  {
    id: 'bg-grid-dense',
    category: 'backgrounds',
    tag: '坐标纸',
    styleCategory: 'tech',
    title: '密集坐标纸底纹',
    description: '10px 紧凑坐标微格，严谨克制',
    tags: ['坐标纸', '工程', '严谨'],
    html: buildBgSwatch('grid-dense', '#ffffff')
  },
  {
    id: 'bg-stripes-diag',
    category: 'backgrounds',
    tag: '极简斜纹',
    styleCategory: 'minimal',
    title: '极简斜线纹理',
    description: '45° 细腻斜纹，保留纸张触感',
    tags: ['斜纹', '纸质感', '高级'],
    html: buildBgSwatch('stripes-diag', '#ffffff')
  },
  {
    id: 'bg-paper-lines',
    category: 'backgrounds',
    tag: '信笺横格',
    styleCategory: 'fresh',
    title: '信笺横格本',
    description: '28px 温润纸质信笺横线',
    tags: ['信笺', '横格', '手账'],
    html: buildBgSwatch('paper-lines', '#fcfbf8')
  },
  {
    id: 'bg-blueprint',
    category: 'backgrounds',
    tag: '蓝调科技',
    styleCategory: 'tech',
    title: '蓝调工程方阵',
    description: '24px 蓝图工程网格，理性克制',
    tags: ['蓝图', '科技', '蓝调'],
    html: buildBgSwatch('blueprint', '#f8fafc')
  },
  {
    id: 'bg-cross',
    category: 'backgrounds',
    tag: '星位矩阵',
    styleCategory: 'minimal',
    title: '微十字星位矩阵',
    description: '24px 精密微十字坐标点，疏朗留白',
    tags: ['十字', '矩阵', '留白'],
    html: buildBgSwatch('cross', '#ffffff')
  },
  {
    id: 'bg-clean-none',
    category: 'backgrounds',
    tag: '极简纯色',
    styleCategory: 'minimal',
    title: '极简纯色',
    description: '纯色背景无叠加纹理',
    tags: ['纯色', '极简', '纯净'],
    html: buildBgSwatch('none', '#ffffff', 'border: 1px dashed rgba(15, 23, 42, 0.12)')
  },

  // ── 标题/序号素材 ──
  {
    id: 'h-cyan-signpost-top',
    category: 'headings',
    tag: '指路标牌',
    styleCategory: 'fresh',
    title: '碧绿指路牌 TOP 标牌',
    description: '高级碧绿路牌 + TOP 序号 + 精致星芒标点',
    tags: ['路标', 'TOP', '箭头', '指路牌', '青绿', '爆款'],
    html: renderTpl('h-cyan-signpost-top', '以简为序享从容', 1)
  },
  {
    id: 'h-135-part01-leaf',
    category: 'headings',
    tag: '夏风绿叶',
    styleCategory: 'fresh',
    title: '森绿夏风标牌标题',
    description: '森绿 PART.01 标牌 + 弧形小箭头 + 矢量青叶点缀',
    tags: ['夏风', 'PART.01', '绿叶'],
    html: renderTpl('h-135-part01-leaf', '八月拾夏，静待秋风', 1)
  },
  {
    id: 'h-135-part02-peach',
    category: 'headings',
    tag: '玫瑰陶粉',
    styleCategory: 'fresh',
    title: '玫瑰陶粉章节标题',
    description: '玫瑰陶粉标牌 + 矢量菱星 + 雅致底线修饰',
    tags: ['蜜桃', 'PART.02', '浪漫'],
    html: renderTpl('h-135-part02-peach', '关于生活中的温柔复苏', 2)
  },
  {
    id: 'h-135-part03-purple',
    category: 'headings',
    tag: '暮紫星夜',
    styleCategory: 'fresh',
    title: '暮紫星夜章节标题',
    description: '低饱和暮紫标牌 + 矢量弯月 + 细腻下划线',
    tags: ['香草紫', 'PART.03', '星空'],
    html: renderTpl('h-135-part03-purple', '晚风拂过，枕着星河入梦', 3)
  },
  {
    id: 'h-135-yellow-marker-num',
    category: 'headings',
    tag: '荧光序号',
    styleCategory: 'fresh',
    title: '暖黄笔刷大号序号标题',
    description: '居中大号序号 + 柔和暖黄笔刷衬底 + 清晰主标题',
    tags: ['简单序号', '大号数字', '荧光黄', '居中标题'],
    html: renderTpl('h-135-yellow-marker-num', '梳理清晰的文章脉络', 1)
  },
  {
    id: 'h-135-yellow-sun-wave',
    category: 'headings',
    tag: '月影暖黄',
    styleCategory: 'fresh',
    title: '月影暖黄双斜线标题',
    description: '暖黄柔光圆形序号 + 居中标题 + 底部双笔触修饰',
    tags: ['简单通用', '渐变序号', '双斜线', '暖黄', '居中'],
    html: renderTpl('h-135-yellow-sun-wave', '从细节建立阅读节奏', 1)
  },
  {
    id: 'h-135-blueprint-grid',
    category: 'headings',
    tag: '蓝图网格',
    styleCategory: 'tech',
    title: '蓝图坐标网格标牌',
    description: '工科蓝图网格底板 + 对角裁切斜线 + 纯白标题',
    tags: ['蓝图', '网格', '科技', '深蓝', '裁切线', '标牌'],
    html: renderTpl('h-135-blueprint-grid', '高可用架构演进路径', 1)
  },
  {
    id: 'h-yellow-shadow-cube',
    category: 'headings',
    tag: '明黄立体',
    styleCategory: 'fresh',
    title: '明黄立体方块序号标题',
    description: '明黄复古方块序号 + 加粗主标题 + 克制英文眉标',
    tags: ['简约标题', '立体方块', '明黄', '黑边', '双语', '英文副标'],
    html: renderTpl('h-yellow-shadow-cube', '构建可复用的内容体系', 1)
  },
  {
    id: 'h-dots-apricot-box',
    category: 'headings',
    tag: '手账便签',
    styleCategory: 'fresh',
    title: '暖杏三点手账便签标题',
    description: '极简细框白卡 + 暖杏三点装饰 + 柔和侧影',
    tags: ['手账便签', '圆角卡片', '暖杏', '波点', '节日祝福', '清新'],
    html: renderTpl('h-dots-apricot-box', '把日常写成值得收藏的笔记', 1)
  },
  {
    id: 'h-135-bubble-01',
    category: 'headings',
    tag: '气泡序号',
    styleCategory: 'business',
    title: '钴蓝双环气泡序号标题',
    description: '外浅内深双环圆形序号，搭配沉稳商务主标',
    tags: ['气泡序号', '序号标题', '蓝色'],
    html: renderTpl('h-135-bubble-01', '用结构化思维做关键取舍', 1)
  },
  {
    id: 'h-135-yellow-3d',
    category: 'headings',
    tag: '暖黄浮雕',
    styleCategory: 'fresh',
    title: '暖黄浮雕色块标题',
    description: '柔和暖黄浮雕块 + 琥珀竖条引导，醒目克制',
    tags: ['明黄', '立体风', '浮雕'],
    html: renderTpl('h-135-yellow-3d', '如何搭好一篇深度长文的骨架', 1)
  },
  {
    id: 'h-135-3d-mint-num',
    category: 'headings',
    tag: '薄荷绿立体',
    styleCategory: 'fresh',
    title: '薄荷绿立体序号标题',
    description: '薄荷绿立体序号方块 + 沉稳森林绿标题',
    tags: ['薄荷绿', '序号', '立体'],
    html: renderTpl('h-135-3d-mint-num', '突破认知瓶颈的三个阶段', 2)
  },
  {
    id: 'h-135-morandi-block',
    category: 'headings',
    tag: '莫兰迪',
    styleCategory: 'minimal',
    title: '莫兰迪双色拼接标题',
    description: '低饱和灰绿色块拼接，沉静耐看，适合文化随笔',
    tags: ['莫兰迪', '高级感', '拼接'],
    html: renderTpl('h-135-morandi-block', '发现日常里的秩序感', 1)
  },
  {
    id: 'h-135-guofeng-cloud',
    category: 'headings',
    tag: '国风',
    styleCategory: 'guofeng',
    title: '国风古韵朱砂横线标题',
    description: '朱砂上下双线 + 宣纸底纹 + 经典宋体居中排布',
    tags: ['国风', '朱红', '宋体'],
    html: renderTpl('h-135-guofeng-cloud', '闲情记趣 · 岁时节气', 1)
  },
  {
    id: 'h-bar-emerald',
    category: 'headings',
    tag: '极简',
    styleCategory: 'fresh',
    title: '极简翡翠绿包边标题',
    description: '柔和绿底与左侧色条修饰，清新简洁',
    tags: ['包边标题', '绿色', '极简'],
    html: renderTpl('h-bar-emerald', '构建持续交付标准流程', 1)
  },
  {
    id: 'h-135-tech-cyber',
    category: 'headings',
    tag: '科技感',
    styleCategory: 'tech',
    title: '黑金极客棱角标题',
    description: '深曜石底板 + 琥珀金边 + 几何矢量图标',
    tags: ['黑金', '科技感', '数码'],
    html: renderTpl('h-135-tech-cyber', '工程落地的核心取舍', 1)
  },
  {
    id: 'h-editorial-roman',
    category: 'headings',
    tag: '杂志社论',
    styleCategory: 'minimal',
    title: '大刊社论·半透罗马序号大标题',
    description: '超大淡雅衬线序号 + 加粗主标 + 纯黑下划线',
    tags: ['大刊', '社论', '罗马序号', '叠压', '极简'],
    html: renderTpl('h-editorial-roman', '在信息过载时代重塑深度阅读', 1)
  },
  {
    id: 'h-orange-big-num',
    category: 'headings',
    tag: '橙色序号',
    styleCategory: 'fresh',
    title: '橙色大号序号标题',
    description: '上方大号橙色序号 + 渐变装饰线，下方独立换行加粗标题',
    tags: ['橙色', '大号数字', '序号', '醒目', '上下结构'],
    html: renderTpl('h-orange-big-num', '把 Switch 游戏移植到苹果设备上', 1)
  },
  {
    id: 'h-oriental-seal',
    category: 'headings',
    tag: '国风水墨',
    styleCategory: 'guofeng',
    title: '国风朱砂·印章雅宋标题',
    description: '朱砂方印章次 + 雅致宋体字标 + 细线底托',
    tags: ['国风', '水墨', '印章', '宋体', '文学'],
    html: renderTpl('h-oriental-seal', '水墨流转 · 文气自华', 1)
  },
  {
    id: 'h-cyber-terminal',
    category: 'headings',
    tag: '极客终端',
    styleCategory: 'tech',
    title: '极客终端·命令行章节标题',
    description: '深色终端底板 + 清晰等宽编号 + 矢量光标',
    tags: ['极客', '终端', '代码', '赛博', '命令行'],
    html: renderTpl('h-cyber-terminal', '高并发链路与架构基建', 1)
  },
  {
    id: 'h-handdrawn-pin',
    category: 'headings',
    tag: '手账便签',
    styleCategory: 'fresh',
    title: '手账便签·矢量图钉标题',
    description: '柔和鹅黄纸条 + 矢量图钉图标 + 温暖边框',
    tags: ['手账', '便签', '图钉', '手绘', '活泼'],
    html: renderTpl('h-handdrawn-pin', '今日灵感清单与实操笔记', 1)
  },
  {
    id: 'h-pill-duotone',
    category: 'headings',
    tag: '现代双色',
    styleCategory: 'business',
    title: '现代双色·编号胶囊标题',
    description: '钴蓝步骤序号 + 浅蓝底托，清晰明了',
    tags: ['双色', '胶囊', '药丸', '现代', '清爽'],
    html: renderTpl('h-pill-duotone', '系统环境初始化与脚手架搭建', 1)
  },
  {
    id: 'h-micro-badge-indigo',
    category: 'headings',
    tag: '小标题精选',
    styleCategory: 'business',
    title: '极简青黛序号微标牌',
    description: '轻量小标题标牌，自带 01/02 精致序号标签',
    tags: ['小标题', '微标牌', '青黛', '序号', '商务'],
    html: renderTpl('h-micro-badge-indigo', '核心实现方案', 1)
  },
  {
    id: 'h-micro-leaf',
    category: 'headings',
    tag: '小清新',
    styleCategory: 'fresh',
    title: '清新草木小标题',
    description: '矢量绿叶修饰的清新细线小标题',
    tags: ['小标题', '小清新', '绿叶', '草木'],
    html: renderTpl('h-micro-leaf', '关键设计原则', 1)
  },

  // ── 引用/金句素材 ──
  {
    id: 'q-135-big-quote',
    category: 'quotes',
    tag: '双引号金句',
    styleCategory: 'business',
    title: '经典对称双引号金句框',
    description: '对称矢量双引号与柔和虚线卡片，单行多行皆工整',
    tags: ['经典金句', '双引号', '名言'],
    html: renderTpl(
      'q-135-big-quote',
      '能力增长并不是斜率不变的直线，而是呈现指数级上升的复利曲线。认准方向并持续做对的事，时间会给出最好的答复。'
    )
  },
  {
    id: 'q-135-speech-bubble',
    category: 'quotes',
    tag: '对话气泡',
    styleCategory: 'fresh',
    title: '极简对话气泡金句框',
    description: '带矢量底部尖角的对话气泡框，清爽亲切',
    tags: ['对话气泡', '气泡框', '金句'],
    html: renderTpl(
      'q-135-speech-bubble',
      '把时间留给真正重要的事，把精力投入能产生长期复利的方向。'
    )
  },
  {
    id: 'q-135-paper-fold',
    category: 'quotes',
    tag: '便签风',
    styleCategory: 'fresh',
    title: '折角暖纸便签引用框',
    description: '温润米黄纸面与右上矢量折角，适合随笔摘录',
    tags: ['便签', '温暖', '随笔'],
    html: renderTpl(
      'q-135-paper-fold',
      '生活原本沉闷，但跑起来就有风。把注意力放在可控的行动上，不必为远方的焦虑提前透支精力。'
    )
  },
  {
    id: 'q-gradient-bar',
    category: 'quotes',
    tag: '推荐',
    styleCategory: 'business',
    title: '渐变竖条优雅导读框',
    description: '左侧钴蓝至青绿渐变竖条，干净利落',
    tags: ['渐变边条', '高颜值', '经典'],
    html: renderTpl(
      'q-gradient-bar',
      '真正的高手，都在用结构化思考做取舍，而不是在低水平的重复劳动中消耗精力。'
    )
  },
  {
    id: 'q-dark-slate',
    category: 'quotes',
    tag: '黑金极简',
    styleCategory: 'tech',
    title: '深曜石黑金引言框',
    description: '深色纸面与克制琥珀细线，适合深度观点沉淀',
    tags: ['极简', '暗色', '冷峻'],
    html: renderTpl(
      'q-dark-slate',
      '不要为了设计而设计。好的架构是在业务交付速度与系统可维护性之间找到恰如其分的平衡。'
    )
  },
  {
    id: 'q-terminal-log',
    category: 'quotes',
    tag: '极客终端',
    styleCategory: 'tech',
    title: '极客终端·等宽注释引用框',
    description: '深色等宽终端风格 + 克制单色顶栏，适合技术随笔',
    tags: ['极客', '终端', 'macOS', '代码', '金句'],
    html: renderTpl(
      'q-terminal-log',
      '软件工程的本质不是制造复杂，而是在充满不确定性的现实世界里建立清晰的抽象与秩序。'
    )
  },
  {
    id: 'q-ancient-scroll',
    category: 'quotes',
    tag: '古风宣纸',
    styleCategory: 'guofeng',
    title: '古风典籍·宣纸双线古卷引用',
    description: '宣纸米黄底色 + 细密内框 + 宋体排版',
    tags: ['古风', '宣纸', '水墨', '金句', '国风'],
    html: renderTpl(
      'q-ancient-scroll',
      '博学之，审问之，慎思之，明辨之，笃行之。天下之事，闻之不若见之，见之不若知之，知之不若行之。'
    )
  },
  {
    id: 'q-magazine-bigquote',
    category: 'quotes',
    tag: '大刊金句',
    styleCategory: 'minimal',
    title: '大刊社论·沉静大引号金句',
    description: '杂志社论级大引号与墨黑左竖线，留白克制',
    tags: ['大刊', '双引号', '名言', '杂志', '高级'],
    html: renderTpl(
      'q-magazine-bigquote',
      '真正优秀的设计不是把所有东西堆砌完整，而是直到没有任何一件多余的东西可以再被拿走。'
    )
  },
  {
    id: 'q-highlighter-marker',
    category: 'quotes',
    tag: '荧光涂抹',
    styleCategory: 'fresh',
    title: '手绘胶带·暖黄涂抹金句卡',
    description: '顶部半透胶带贴纸 + 暖黄底衬高亮，轻松亲切',
    tags: ['荧光笔', '胶带', '手绘', '便签', '金句'],
    html: renderTpl(
      'q-highlighter-marker',
      '保持对未知的好奇，把每一次挑战当成认知的升级。做长期有价值的事，时间会成为最可靠的盟友。'
    )
  },

  // ── 提示/卡片素材 ──
  {
    id: 'c-135-orange-fire',
    category: 'callouts',
    tag: '暖橙提示卡',
    styleCategory: 'business',
    title: '暖橙重点提示框',
    description: '顶部琥珀橙色条 + 极简线性图标，重点突出不刺眼',
    tags: ['暖橙', '提示卡片', '干货'],
    html: renderTpl(
      'c-135-orange-fire',
      '文末附完整可复用的实操清单与配置参考，建议收藏后结合项目逐项对照。',
      '核心要点'
    )
  },
  {
    id: 'c-135-keypoints-cards',
    category: 'callouts',
    tag: '要点组合卡',
    styleCategory: 'business',
    title: '三要点结构化避坑卡',
    description: '清晰编号三行要点对照，适合总结核心原则与避坑建议',
    tags: ['要点总结', '彩色色块', '卡片'],
    html: `<section style="margin: 22px 0; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #ffffff; box-sizing: border-box;" data-material="true" data-tag="callout">
  <div style="background: #f8fafc; padding: 11px 18px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; color: #0f172a;">
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-right: 8px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/></svg>
    <span style="font-size: 14px; font-weight: 700; color: #0f172a; letter-spacing: 0.3px;">本章核心避坑指南</span>
  </div>
  <div style="padding: 14px 16px;">
    <div style="background: #fff5f5; border: 1px solid #fecaca; border-radius: 7px; padding: 9px 13px; color: #7f1d1d; font-size: 13.5px; line-height: 1.65; margin-bottom: 8px; word-break: break-word;">
      <strong style="color: #b91c1c; margin-right: 6px; font-variant-numeric: tabular-nums;">01 · 一忌</strong>盲目追求全量微服务拆分，徒增跨服务运维与排障成本。
    </div>
    <div style="background: #fffaf0; border: 1px solid #fed7aa; border-radius: 7px; padding: 9px 13px; color: #7c2d12; font-size: 13.5px; line-height: 1.65; margin-bottom: 8px; word-break: break-word;">
      <strong style="color: #c2410c; margin-right: 6px; font-variant-numeric: tabular-nums;">02 · 二忌</strong>缺少统一的可观测性监控与关键链路追踪告警。
    </div>
    <div style="background: #f2fbf6; border: 1px solid #bbf7d0; border-radius: 7px; padding: 9px 13px; color: #14532d; font-size: 13.5px; line-height: 1.65; word-break: break-word;">
      <strong style="color: #047857; margin-right: 6px; font-variant-numeric: tabular-nums;">03 · 三宜</strong>保持演进式架构，随业务体量与团队规模按需拆分。
    </div>
  </div>
</section>`
  },
  {
    id: 'c-note-blue',
    category: 'callouts',
    tag: '提示',
    styleCategory: 'business',
    title: '纯白蓝标提示卡片',
    description: '纯净白底 + 蓝色几何色块标识，轻盈不抢正文视线',
    tags: ['提示卡片', '蓝色', 'Note'],
    html: renderTpl(
      'c-note-blue',
      '在日常工作中，尽量把重复性任务沉淀为标准 SOP 或脚本工具，从而释放精力投入核心思考。',
      '温馨提示'
    )
  },
  {
    id: 'c-warning-red',
    category: 'callouts',
    tag: '警告',
    styleCategory: 'minimal',
    title: '纯白红标注意卡片',
    description: '纯净白底 + 绯红几何标识，醒目标注关键边界条件',
    tags: ['警告卡片', '红色', 'Warning'],
    html: renderTpl(
      'c-warning-red',
      '切勿直接在主线程中执行耗时的同步 I/O 操作，否则会导致界面卡顿与交互无响应。',
      '注意事项'
    )
  },
  {
    id: 'c-success-green',
    category: 'callouts',
    tag: '推荐',
    styleCategory: 'fresh',
    title: '纯白绿标推荐卡片',
    description: '纯净白底 + 翠绿几何标识，用于最佳实践与结论推荐',
    tags: ['成功卡片', '绿色', 'Success'],
    html: renderTpl(
      'c-success-green',
      '推荐采用同城双活加异地容灾部署架构，确保单可用区故障时核心服务平滑切换。',
      '推荐方案'
    )
  },
  {
    id: 'c-notion-info',
    category: 'callouts',
    tag: '极简彩卡',
    styleCategory: 'business',
    title: '极简彩卡·天蓝信息提示盒',
    description: '极简浅蓝底色 + 线性信息图标 + 清晰层级排版',
    tags: ['Notion', 'Info', '信息', '提示', '蓝调'],
    html: renderTpl(
      'c-notion-info',
      '系统默认在每周一凌晨 03:00 自动执行冷数据归档与索引重建，期间只读请求不受影响。',
      '核心信息提示'
    )
  },
  {
    id: 'c-notion-tip',
    category: 'callouts',
    tag: '极简彩卡',
    styleCategory: 'fresh',
    title: '极简彩卡·薄荷绿技巧贴士',
    description: '清爽薄荷绿底色 + 线性技巧图标 + 实操建议',
    tags: ['Notion', 'Tip', '技巧', '小贴士', '绿色'],
    html: renderTpl(
      'c-notion-tip',
      '使用快捷键 <code style="background:#dcfce7;color:#15803d;padding:2px 6px;border-radius:4px;font-family:monospace;font-size:12px;">Cmd + K</code> 可以快速调出全局命令面板，减少鼠标切换成本。',
      '效率提升技巧'
    )
  },
  {
    id: 'c-notion-warning',
    category: 'callouts',
    tag: '极简彩卡',
    styleCategory: 'business',
    title: '极简彩卡·暖橙警示指南',
    description: '暖橙浅底 + 线性三角警示图标 + 避坑要点',
    tags: ['Notion', 'Warning', '警告', '避坑', '橙色'],
    html: renderTpl(
      'c-notion-warning',
      '在修改生产环境核心配置前，请先在预发环境完成压测回归并保留完整数据库快照。',
      '重点注意要点'
    )
  },
  {
    id: 'c-notion-danger',
    category: 'callouts',
    tag: '极简彩卡',
    styleCategory: 'minimal',
    title: '极简彩卡·绯红高危警示箱',
    description: '绯红浅底 + 线性禁止图标 + 高危红线提示',
    tags: ['Notion', 'Danger', '危险', '红线', '禁止'],
    html: renderTpl(
      'c-notion-danger',
      '严禁在未经脱敏的代码仓库中硬编码生产 API Key、密码或私钥，务必通过环境变量注入。',
      '高危红线警示'
    )
  },
  {
    id: 'c-folded-memo',
    category: 'callouts',
    tag: '立体便签',
    styleCategory: 'fresh',
    title: '立体折角·暖黄备忘便签卡',
    description: '右上矢量折角 + 浅鹅黄温馨底色 + 精致备忘图标',
    tags: ['便签', '折角', '3D', '手账', '卡片'],
    html: renderTpl(
      'c-folded-memo',
      '在文章结尾附上简明的互动提问或思考题，有助于提升读者的停留时长与留言讨论度。',
      '备忘速记'
    )
  },
  {
    id: 'c-metric-kpi-card',
    category: 'callouts',
    tag: '数据看板',
    styleCategory: 'business',
    title: '核心指标·三列成果数据看板卡',
    description: '3 列核心指标大数字 + 等宽对齐增长率 + 冷静刊物风顶线',
    tags: ['数据', '看板', '指标', 'KPI', '增长'],
    html: `<section style="margin: 24px 0; padding: 16px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-top: 2.5px solid #0f172a; border-radius: 0 0 10px 10px; display: flex; text-align: center; font-variant-numeric: tabular-nums; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="flex: 1; min-width: 0; padding: 12px 8px; margin-right: 10px; background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">
    <div style="font-size: 11.5px; color: #64748b; font-weight: 600;">月均阅读量</div>
    <div style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 5px 0 3px;">12.8W</div>
    <div style="font-size: 11px; color: #059669; font-weight: 600;">↑ 24.5% 环比</div>
  </section>
  <section style="flex: 1; min-width: 0; padding: 12px 8px; margin-right: 10px; background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">
    <div style="font-size: 11.5px; color: #64748b; font-weight: 600;">平均排版耗时</div>
    <div style="font-size: 20px; font-weight: 800; color: #1d4ed8; margin: 5px 0 3px;">11.2m</div>
    <div style="font-size: 11px; color: #059669; font-weight: 600;">↓ 38.0% 提效</div>
  </section>
  <section style="flex: 1; min-width: 0; padding: 12px 8px; background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">
    <div style="font-size: 11.5px; color: #64748b; font-weight: 600;">读者完读率</div>
    <div style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 5px 0 3px;">68.4%</div>
    <div style="font-size: 11px; color: #059669; font-weight: 600;">+6.2 pt 提升</div>
  </section>
</section>`
  },

  // ── 分割线素材 ──
  {
    id: 'd-135-scissors',
    category: 'dividers',
    tag: '剪刀裁剪线',
    styleCategory: 'minimal',
    title: '矢量剪刀·虚线裁剪分割线',
    description: '精致线性矢量剪刀 + 匀称虚线切割',
    tags: ['剪刀', '裁剪', '趣味'],
    html: renderTpl('d-135-scissors')
  },
  {
    id: 'd-135-double-wave',
    category: 'dividers',
    tag: '平行双波浪',
    styleCategory: 'fresh',
    title: '暖金平行双波浪分割线',
    description: '真·双轨平行波浪曲线，柔和灵动',
    tags: ['波浪', '暖黄', '优雅'],
    html: renderTpl('d-135-double-wave')
  },
  {
    id: 'd-dots',
    category: 'dividers',
    tag: '极简',
    styleCategory: 'minimal',
    title: '极简三圆点居中分割线',
    description: '矢量三圆点由大到小疏朗排列，干净克制',
    tags: ['点状', '居中', '优雅'],
    html: renderTpl('d-dots')
  },
  {
    id: 'd-dashed-blue',
    category: 'dividers',
    tag: '蓝色',
    styleCategory: 'business',
    title: '钴蓝细密虚线分割线',
    description: '居中菱点搭配轻盈浅蓝虚线',
    tags: ['虚线', '蓝色', '淡雅'],
    html: renderTpl('d-dashed-blue')
  },
  {
    id: 'd-sparkle-diamond',
    category: 'dividers',
    tag: '星芒分割',
    styleCategory: 'minimal',
    title: '星芒微光·渐隐细线分割线',
    description: '居中矢量三枚四芒星 + 双侧渐隐细线',
    tags: ['分割线', '星芒', '极简', '装饰', '优雅'],
    html: renderTpl('d-sparkle-diamond')
  },
  {
    id: 'd-scissors-coupon',
    category: 'dividers',
    tag: '票券裁切',
    styleCategory: 'minimal',
    title: '优惠券·双端缺口裁切线',
    description: '左右半圆票券缺口 + 居中剪刀虚线，清晰区分普通剪刀线',
    tags: ['分割线', '剪刀', '打孔', '虚线', '活动'],
    html: renderTpl('d-scissors-coupon')
  },
  {
    id: 'd-wave-marker-yellow',
    category: 'dividers',
    tag: '手绘笔触',
    styleCategory: 'fresh',
    title: '暖黄手绘·单笔有机波浪线',
    description: '单条有机手绘笔触曲线，适合轻松随笔过渡',
    tags: ['分割线', '荧光', '手绘', '波浪', '马克笔', '清新'],
    html: renderTpl('d-wave-marker-yellow')
  },
  {
    id: 'd-cyber-neon-pulse',
    category: 'dividers',
    tag: '极客脉冲',
    styleCategory: 'tech',
    title: '极客工程·青蓝光轨分割线',
    description: '双侧渐隐青蓝细轨 + 居中精密节点几何符',
    tags: ['分割线', '极客', '赛博', '霓虹', '脉冲', '科技'],
    html: renderTpl('d-cyber-neon-pulse')
  },
  {
    id: 'd-guofeng-cloud-knot',
    category: 'dividers',
    tag: '国风水墨',
    styleCategory: 'guofeng',
    title: '国风朱砂·云纹双线分割线',
    description: '朱砂红渐隐细线 + 矢量古典回纹印记',
    tags: ['分割线', '国风', '水墨', '朱砂', '古风', '祥云'],
    html: renderTpl('d-guofeng-cloud-knot')
  },
  {
    id: 'd-editorial-double-rail',
    category: 'dividers',
    tag: '杂志社论',
    styleCategory: 'minimal',
    title: '大刊社论·纯黑双轨极简线',
    description: '经典大刊双轨线（2.5px 粗线 + 0.75px 细线），充满呼吸感',
    tags: ['分割线', '杂志', '社论', '极简', '双轨', '黑白'],
    html: renderTpl('d-editorial-double-rail')
  },
  {
    id: 'd-leaf-sprout-green',
    category: 'dividers',
    tag: '森系草木',
    styleCategory: 'fresh',
    title: '森系草木·矢量双叶分割线',
    description: '双侧柔和浅绿渐隐细线 + 居中线性植物叶片',
    tags: ['分割线', '草木', '绿叶', '清新', '自然', '萌芽'],
    html: renderTpl('d-leaf-sprout-green')
  },
  {
    id: 'd-golden-gradient-lux',
    category: 'dividers',
    tag: '黑金轻奢',
    styleCategory: 'business',
    title: '鎏金微光·居中菱星分割线',
    description: '琥珀暖金渐隐光束 + 矢量精致四芒星',
    tags: ['分割线', '黑金', '轻奢', '四芒星', '金色', '渐变'],
    html: renderTpl('d-golden-gradient-lux')
  },
  {
    id: 'd-stamp-ticket-tear',
    category: 'dividers',
    tag: '手账便签',
    styleCategory: 'fresh',
    title: '手账撕票·双孔虚线分割线',
    description: '左右圆孔点缀 + 细密票据虚线',
    tags: ['分割线', '手账', '撕票', '锯齿', '虚线', '优惠券'],
    html: renderTpl('d-stamp-ticket-tear')
  },
  {
    id: 'd-rhombus-morandi',
    category: 'dividers',
    tag: '莫兰迪',
    styleCategory: 'minimal',
    title: '莫兰迪·豆沙灰绿双菱细线',
    description: '低饱和灰绿渐隐细线 + 对称矢量双菱形',
    tags: ['分割线', '莫兰迪', '菱形', '极简', '雅致', '高级感'],
    html: renderTpl('d-rhombus-morandi')
  },

  // ── 步骤/列表素材 ──
  {
    id: 'l-135-timeline',
    category: 'lists',
    tag: '里程碑',
    styleCategory: 'business',
    title: '实心节点·卡片式时间轴列表',
    description: '实心钴蓝圆点连线 + 浅灰卡片内容块，层次清晰',
    tags: ['时间轴', '里程碑', '流程'],
    html: buildListDemo('l-135-timeline', [
      '<strong>阶段一 · 架构重构与模块解耦</strong><br/><span style="color:#64748b;font-size:13px;">清理历史冗余代码，统一接口定义与数据契约</span>',
      '<strong>阶段二 · 性能调优与容量评估</strong><br/><span style="color:#64748b;font-size:13px;">引入多级缓存机制，核心接口 P99 延迟下降 45%</span>'
    ])
  },
  {
    id: 'l-step-numbers',
    category: 'lists',
    tag: '双位编号',
    styleCategory: 'business',
    title: '描边芯片·01/02 步骤列表',
    description: '浅蓝描边双位序号芯片 + 柔和底部分割线',
    tags: ['步骤列表', '数字', '教程'],
    html: buildListDemo('l-step-numbers', [
      '<strong>导入或撰写 Markdown 正文</strong>，按章节划分标题层级',
      '<strong>选择排版主题与代码高亮</strong>，实时预览最终呈现效果'
    ])
  },
  {
    id: 'l-timeline-milestone',
    category: 'lists',
    tag: '空心时间轴',
    styleCategory: 'business',
    title: '空心双环·大事记里程碑时间轴',
    description: '纵向细线 + 精致空心双环节点 + 极简无底框文字排布',
    tags: ['时间轴', '里程碑', '步骤', '发展历程', '节点'],
    html: buildListDemo('l-timeline-milestone', [
      '<strong style="color:#1d4ed8;">阶段一 · 需求洞察与立项</strong><br/><span style="color:#475569;font-size:13.5px;">完成竞品分析与用户痛点访谈，确定核心功能边界。</span>',
      '<strong style="color:#1d4ed8;">阶段二 · 核心引擎敏捷迭代</strong><br/><span style="color:#475569;font-size:13.5px;">搭建语法树解析器与公众号内联样式渲染管线。</span>',
      '<strong style="color:#1d4ed8;">阶段三 · 灰度验证与正式发布</strong><br/><span style="color:#475569;font-size:13.5px;">上线多平台分发网关并持续收集创作者反馈。</span>'
    ])
  },
  {
    id: 'l-task-checklist',
    category: 'lists',
    tag: '任务清单',
    styleCategory: 'fresh',
    title: '极简方格·发布前自查清单',
    description: '矢量方形复选框 + 已完成与待处理状态清晰对照',
    tags: ['清单', 'Checklist', '待办', 'Notion', '任务'],
    html: `<section style="margin: 22px 0; padding: 16px 20px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; box-sizing: border-box;" data-material="true">
  <div style="font-size: 13.5px; font-weight: 700; color: #0f172a; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 1px solid #f1f5f9; letter-spacing: 0.3px;">发布前自查清单</div>
  <div style="display: flex; align-items: flex-start; margin-bottom: 9px;">
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" style="flex-shrink: 0; margin-top: 3px; margin-right: 10px; display: block;"><rect x="1" y="1" width="16" height="16" rx="4" fill="#059669"/><path d="M5 9.2L7.8 12L13 6.5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span style="font-size: 13.5px; color: #64748b; line-height: 1.65; text-decoration: line-through;">核对封面图比例是否符合 2.35:1 公众号推荐规范</span>
  </div>
  <div style="display: flex; align-items: flex-start; margin-bottom: 9px;">
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" style="flex-shrink: 0; margin-top: 3px; margin-right: 10px; display: block;"><rect x="1" y="1" width="16" height="16" rx="4" fill="#059669"/><path d="M5 9.2L7.8 12L13 6.5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span style="font-size: 13.5px; color: #64748b; line-height: 1.65; text-decoration: line-through;">校对代码块高亮、中英文间距与表格列宽</span>
  </div>
  <div style="display: flex; align-items: flex-start;">
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" style="flex-shrink: 0; margin-top: 3px; margin-right: 10px; display: block;"><rect x="1.5" y="1.5" width="15" height="15" rx="3.5" stroke="#94a3b8" stroke-width="1.6"/></svg>
    <span style="font-size: 13.5px; color: #1e293b; font-weight: 600; line-height: 1.65;">确认文末导流卡片与原创声明设置无误</span>
  </div>
</section>`
  },
  {
    id: 'l-pros-cons-grid',
    category: 'lists',
    tag: '红绿对比',
    styleCategory: 'minimal',
    title: '红绿对比·优缺点双栏卡',
    description: '左侧松绿优势清单与右侧绯红局限清单并排对照',
    tags: ['对比', '优缺点', 'Pros', 'Cons', '选型'],
    html: `<section style="margin: 24px 0; display: flex; box-sizing: border-box;" data-material="true">
  <section style="flex: 1; min-width: 0; padding: 15px 16px; margin-right: 12px; background: #f2fbf6; border: 1px solid #bbf7d0; border-radius: 10px; box-sizing: border-box;">
    <div style="display: flex; align-items: center; margin-bottom: 9px;">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-right: 7px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="8.5" fill="#dcfce7" stroke="#059669" stroke-width="1.5"/><path d="M10 6.5v7M6.5 10h7" stroke="#059669" stroke-width="1.8" stroke-linecap="round"/></svg>
      <span style="font-size: 13.5px; font-weight: 700; color: #047857;">核心优势</span>
    </div>
    <ul style="margin: 0; padding-left: 16px; font-size: 13px; color: #14532d; line-height: 1.75;">
      <li>实时预览，样式稳定还原</li>
      <li>支持多渠道批量同步草稿</li>
      <li>可按品牌规范自由定制</li>
    </ul>
  </section>
  <section style="flex: 1; min-width: 0; padding: 15px 16px; background: #fff5f5; border: 1px solid #fecaca; border-radius: 10px; box-sizing: border-box;">
    <div style="display: flex; align-items: center; margin-bottom: 9px;">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-right: 7px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="8.5" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5"/><path d="M6.5 10h7" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/></svg>
      <span style="font-size: 13.5px; font-weight: 700; color: #b91c1c;">潜在局限</span>
    </div>
    <ul style="margin: 0; padding-left: 16px; font-size: 13px; color: #7f1d1d; line-height: 1.75;">
      <li>需熟悉基础 Markdown 语法</li>
      <li>部分平台需定期校验登录态</li>
    </ul>
  </section>
</section>`
  },
  {
    id: 'list-badge-step',
    category: 'lists',
    tag: '实心圆徽章',
    styleCategory: 'business',
    title: '钴蓝实心圆序号列表',
    description: '实心圆形数字序号搭配清爽正文，适合操作步骤',
    tags: ['列表', '数字徽章', '序号', '步骤'],
    html: buildListDemo('list-badge-step', [
      '梳理文章核心论点，确立一级与二级标题节奏',
      '选定主色调与代码高亮主题，完成全文终审导出'
    ])
  },
  {
    id: 'list-leaf-bullet',
    category: 'lists',
    tag: '小清新',
    styleCategory: 'fresh',
    title: '森系矢量绿叶列表',
    description: '精致线性植物绿叶替代圆点，清雅耐看',
    tags: ['列表', '绿叶', '小清新', '清单'],
    html: buildListDemo('list-leaf-bullet', [
      '控制单段字数在三至四行以内，保留舒适的阅读留白',
      '用克制的重点色标记关键结论，避免全篇五颜六色'
    ])
  },
  {
    id: 'list-check-card',
    category: 'lists',
    tag: '待办清单',
    styleCategory: 'fresh',
    title: '翠绿对勾细条清单卡',
    description: '浅灰卡片 + 左侧翠绿细条 + 矢量圆角对勾图标',
    tags: ['列表', '对勾', '待办', 'Checklist', '卡片'],
    html: buildListDemo('list-check-card', [
      '已完成标题层级与关键词高亮核验',
      '已确认配图比例与文末导流名片显示正常'
    ])
  },

  // ── 顶部导读素材 ──
  {
    id: 'hdr-135-guide-card',
    category: 'header_widgets',
    tag: '绿色导读卡',
    styleCategory: 'fresh',
    title: '静谧青竹·专栏导读卡',
    description: '淡雅青绿底纹与清晰元信息眉行，适合深度专栏开篇',
    tags: ['头部导读', '关注头卡', '精选爆款'],
    html: renderTpl('hdr-135-guide-card', {})
  },
  {
    id: 'hdr-simple-indigo',
    category: 'header_widgets',
    tag: '极简导读',
    styleCategory: 'business',
    title: '上下细线·极简阅读提示栏',
    description: '轻盈上下细线夹排，克制低调，适合随笔与专栏前言',
    tags: ['极简导读', '商务', '青黛'],
    html: renderTpl('hdr-simple-indigo', {})
  },
  {
    id: 'hw-tldr-summary',
    category: 'header_widgets',
    tag: '要点导读',
    styleCategory: 'business',
    title: '墨韵刊首·核心要点速览',
    description: '顶部墨黑实线 + 浅灰阅读区，直切文章核心结论',
    tags: ['导读', 'TLDR', '摘要', '要点', '开头'],
    html: renderTpl('hw-tldr-summary', {})
  },

  // ── 文末组件素材 ──
  {
    id: 'f-135-triple-like',
    category: 'footer_widgets',
    tag: '文末互动',
    styleCategory: 'minimal',
    title: '文末互动引导',
    description: '简洁的点赞、在看与分享提示，适合文章结尾',
    tags: ['互动三连', '点赞在看', '精选爆款'],
    html: buildTripleLikeFooter()
  },
  {
    id: 'f-135-qrcode-card',
    category: 'footer_widgets',
    tag: '二维码关注卡',
    styleCategory: 'minimal',
    title: '公众号二维码卡',
    description: '简洁的公众号关注引导与二维码替换位',
    tags: ['关注卡片', '二维码', '精选爆款'],
    html: buildQrFollowFooter()
  },
  {
    id: 'f-author-cta',
    category: 'footer_widgets',
    tag: '作者介绍',
    styleCategory: 'minimal',
    title: '作者简介卡',
    description: '作者简介与公众号关注入口，适合作为文章署名',
    tags: ['关注卡片', '作者介绍', 'CTA'],
    html: buildAuthorFooter()
  },
  {
    id: 'f-previous-articles',
    category: 'footer_widgets',
    tag: '往期推荐',
    styleCategory: 'minimal',
    title: '往期文章推荐',
    description: '文末往期文章列表，标题和链接替换后即用',
    tags: ['往期推荐', '相关文章', '文末', '精选爆款'],
    html: buildPreviousArticlesFooter()
  },
  {
    id: 'fw-social-matrix',
    category: 'footer_widgets',
    tag: '多平台关注',
    styleCategory: 'minimal',
    title: '多平台关注引导',
    description: '用简洁文字列出公众号、知乎、掘金与 GitHub',
    tags: ['文末', '关注', '社交矩阵', '微信', '知乎', '掘金'],
    html: buildSocialMatrixFooter()
  },

  // ── 代码/极客素材 ──
  {
    id: 'tech-macos-window',
    category: 'tech_cards',
    tag: '系统终端',
    styleCategory: 'tech',
    title: '系统终端·代码展示窗口',
    description: '深曜石代码窗口 + 文件名与语言元信息栏',
    tags: ['代码', 'macOS', '终端', '开发', '极客'],
    html: `<section style="margin: 24px 0; background: #18181f; border-radius: 10px; overflow: hidden; border: 1px solid #2e2e3a; box-sizing: border-box;" data-material="true">
  <div style="display: flex; align-items: center; justify-content: space-between; padding: 9px 14px; background: #22222c; border-bottom: 1px solid #2e2e3a;">
    <svg width="42" height="10" viewBox="0 0 42 10" style="display: block; flex-shrink: 0;"><circle cx="5" cy="5" r="4" fill="#ef4444" fill-opacity="0.85"/><circle cx="19" cy="5" r="4" fill="#f59e0b" fill-opacity="0.85"/><circle cx="33" cy="5" r="4" fill="#10b981" fill-opacity="0.85"/></svg>
    <span style="color: #cbd5e1; font-size: 11.5px; font-family: 'JetBrains Mono', Consolas, monospace;">ServerEngine.ts</span>
    <span style="color: #64748b; font-size: 11px; font-family: 'JetBrains Mono', Consolas, monospace;">TypeScript</span>
  </div>
  <pre style="margin: 0; padding: 16px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 13px; line-height: 1.65; color: #f8fafc; overflow-x: auto; background: transparent;"><code style="color:#f8fafc;"><span style="color:#c678dd;">export async function</span> <span style="color:#61afef;">publishArticle</span>(doc: <span style="color:#e5c07b;">ArticlePayload</span>) {
  <span style="color:#64748b;font-style:italic;">// 并行分发至目标内容平台</span>
  <span style="color:#c678dd;">const</span> res = <span style="color:#c678dd;">await</span> <span style="color:#e5c07b;">Promise</span>.<span style="color:#61afef;">all</span>([
    <span style="color:#61afef;">syncToWeChat</span>(doc),
    <span style="color:#61afef;">syncToZhihu</span>(doc)
  ]);
  <span style="color:#c678dd;">return</span> { <span style="color:#e06c75;">success</span>: <span style="color:#d19a66;">true</span>, <span style="color:#e06c75;">data</span>: res };
}</code></pre>
</section>`
  },
  {
    id: 'tech-api-endpoint',
    category: 'tech_cards',
    tag: '接口文档',
    styleCategory: 'tech',
    title: '接口路由与参数规范卡',
    description: '等宽方法徽章 + 请求路径 + 请求头说明',
    tags: ['API', 'RESTful', '接口', '后端', '架构'],
    html: `<section style="margin: 22px 0; padding: 16px 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; box-sizing: border-box;" data-material="true">
  <div style="display: flex; align-items: center; margin-bottom: 10px;">
    <span style="background: #059669; color: #ffffff; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; font-family: 'JetBrains Mono', Consolas, monospace; margin-right: 10px; flex-shrink: 0; letter-spacing: 0.4px;">POST</span>
    <code style="font-family: 'JetBrains Mono', Consolas, monospace; font-size: 13px; font-weight: 700; color: #0f172a;">/api/v2/articles/sync</code>
  </div>
  <div style="font-size: 13px; color: #475569; margin-bottom: 10px; line-height: 1.6;">传入 Markdown 正文并指定目标同步渠道与鉴权令牌。</div>
  <div style="background: #ffffff; padding: 8px 12px; border-radius: 6px; border: 1px solid #e2e8f0; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 12px; color: #334155;">Content-Type: application/json; charset=utf-8</div>
</section>`
  },
  {
    id: 'tech-kbd-shortcuts',
    category: 'tech_cards',
    tag: '快捷键',
    styleCategory: 'tech',
    title: '立体按键·键盘快捷键展示栏',
    description: '线性快捷键图标 + 立体 KBD 按键组合说明',
    tags: ['快捷键', 'KBD', '键盘', '效率', '工具'],
    html: `<section style="margin: 20px 0; padding: 13px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; box-sizing: border-box;" data-material="true">
  <span style="display: inline-flex; align-items: center; font-size: 13.5px; font-weight: 600; color: #0f172a; margin-right: 12px;">
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-right: 8px; flex-shrink: 0; display: block;"><rect x="2" y="4.5" width="16" height="11" rx="2.2" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 8.5h1M9.5 8.5h1M13.5 8.5h1M6 12h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
    <span>切换专注预览模式</span>
  </span>
  <div style="display: inline-flex; align-items: center;">
    <kbd style="display: inline-block; padding: 3px 8px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 11px; font-weight: 600; color: #1e293b; background: #ffffff; border: 1px solid #cbd5e1; border-bottom: 2px solid #94a3b8; border-radius: 5px;">Ctrl</kbd>
    <span style="color: #94a3b8; font-weight: 600; margin: 0 5px; font-size: 12px;">+</span>
    <kbd style="display: inline-block; padding: 3px 8px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 11px; font-weight: 600; color: #1e293b; background: #ffffff; border: 1px solid #cbd5e1; border-bottom: 2px solid #94a3b8; border-radius: 5px;">Shift</kbd>
    <span style="color: #94a3b8; font-weight: 600; margin: 0 5px; font-size: 12px;">+</span>
    <kbd style="display: inline-block; padding: 3px 8px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 11px; font-weight: 600; color: #1e293b; background: #ffffff; border: 1px solid #cbd5e1; border-bottom: 2px solid #94a3b8; border-radius: 5px;">F</kbd>
  </div>
</section>`
  },

  // ── 表格/对比素材 ──
  {
    id: 'tbl-slate-movie-rank',
    category: 'tables',
    tag: '雾霾蓝排行',
    styleCategory: 'business',
    title: '雾霾蓝·首列高光榜单表',
    description: '首列沉稳雾霾蓝序号 + 素雅灰蓝表头 + 细腻浅灰分割线',
    tags: ['表格', '排行', '电影', '雾霾蓝', '数据', 'Top'],
    html: renderTpl('tbl-slate-movie-rank')
  },
  {
    id: 'tbl-apricot-star-card',
    category: 'tables',
    tag: '暖杏卡片',
    styleCategory: 'fresh',
    title: '暖杏亚麻·双列攻略清单卡',
    description: '温润暖杏表头 + 柔和亚麻外框 + 清晰双列实操清单',
    tags: ['表格', '备考', '攻略', '清单', '暖杏', '卡片'],
    html: renderTpl('tbl-apricot-star-card')
  },
  {
    id: 'tbl-retro-window-size',
    category: 'tables',
    tag: '黑白尺码',
    styleCategory: 'tech',
    title: '极简窗口·黑白对照尺码表',
    description: '极简黑白窗口标题栏 + 清晰内格细线 + 等宽数字对齐',
    tags: ['表格', '尺码', '复古', '黑金', '对照', '服装'],
    html: renderTpl('tbl-retro-window-size')
  },
  {
    id: 'tbl-morandi-blush-size',
    category: 'tables',
    tag: '莫兰迪藕粉',
    styleCategory: 'minimal',
    title: '莫兰迪藕粉·虚线分割优雅尺码表',
    description: '低饱和藕粉表头 + 柔和细边框 + 细腻横向虚线分割',
    tags: ['表格', '尺码', '莫兰迪', '藕粉', '虚线', '优雅'],
    html: renderTpl('tbl-morandi-blush-size')
  },
  {
    id: 'tbl-milktea-apricot-schedule',
    category: 'tables',
    tag: '奶茶日程',
    styleCategory: 'fresh',
    title: '燕麦奶茶·清爽双列考试日程表',
    description: '燕麦奶茶底色表头 + 柔和细线排期表 + 舒适字重层次',
    tags: ['表格', '日程', '考试', '排期', '奶茶', '双列'],
    html: renderTpl('tbl-milktea-apricot-schedule')
  },
  {
    id: 'tbl-amber-schedule',
    category: 'tables',
    tag: '琥珀日程',
    styleCategory: 'fresh',
    title: '琥珀暖金·年度节点里程碑表',
    description: '琥珀浅金表头 + 奶油斑马行 + 清晰阶段状态标识',
    tags: ['表格', '日程', '考试', '对比', '亮黄', '排期'],
    html: renderTpl('tbl-amber-schedule')
  },
  {
    id: 'tbl-modern-striped',
    category: 'tables',
    tag: '斑马表格',
    styleCategory: 'minimal',
    title: '现代无界·斑马交替行对比表',
    description: '深曜石表头 + 浅灰交替底色 + 优雅圆角外框',
    tags: ['表格', '斑马纹', '数据', '对比', '现代'],
    html: renderTpl('tbl-modern-striped')
  },
  {
    id: 'tbl-tier-comparison',
    category: 'tables',
    tag: '方案对比',
    styleCategory: 'business',
    title: '版本矩阵·标准与专业版对比',
    description: '结构化方案权益对照表，重点列浅蓝底色区分',
    tags: ['版本对比', '功能矩阵', '方案', '表格'],
    html: renderTpl('tbl-tier-comparison')
  },
  {
    id: 'tbl-business-blue-compare',
    category: 'tables',
    tag: '商务深蓝',
    styleCategory: 'business',
    title: '深蓝智见·多维度商务方案比对表',
    description: '经典深蓝商务表头 + 企业列高对比高亮 + 干净细线分割',
    tags: ['表格', '商务', '对比', '矩阵', '深蓝', '权益'],
    html: renderTpl('tbl-business-blue-compare')
  },
  {
    id: 'tbl-terminal-dark-metrics',
    category: 'tables',
    tag: '代码终端',
    styleCategory: 'tech',
    title: '极客终端·暗色监控指标表',
    description: '深曜石等宽终端表格 + 克制单色状态指示 + 等宽数字对齐',
    tags: ['表格', '极客', '代码', '终端', '监控', '指标'],
    html: renderTpl('tbl-terminal-dark-metrics')
  },
  {
    id: 'tbl-matcha-green-progress',
    category: 'tables',
    tag: '抹茶清风',
    styleCategory: 'fresh',
    title: '森系抹茶·阶段计划进度表',
    description: '深森林绿表头 + 清淡浅绿斑马行 + 等宽进度指标',
    tags: ['表格', '抹茶', '计划', '进度', '清新', '周报'],
    html: renderTpl('tbl-matcha-green-progress')
  },
  {
    id: 'tbl-guofeng-crimson-classic',
    category: 'tables',
    tag: '朱砂古韵',
    styleCategory: 'guofeng',
    title: '朱砂古韵·国风典籍文史对照表',
    description: '朱砂红双重外框 + 经典宋体排版 + 典籍名句对照',
    tags: ['表格', '国风', '古风', '文史', '典籍', '朱砂'],
    html: renderTpl('tbl-guofeng-crimson-classic')
  },
  {
    id: 'tbl-handdrawn-planner-card',
    category: 'tables',
    tag: '暖黄手账',
    styleCategory: 'fresh',
    title: '暖杏手账·周习惯打卡记录表',
    description: '柔和暖黄表头 + 干净浅石格线 + 统一几何打卡符号',
    tags: ['表格', '手账', '打卡', '习惯', '自律', '日程'],
    html: renderTpl('tbl-handdrawn-planner-card')
  },
  {
    id: 'tbl-minimal-luxury-clean',
    category: 'tables',
    tag: '大刊极简',
    styleCategory: 'minimal',
    title: '极简大刊·无纵线三线数据表',
    description: '学术与刊物经典三线表 + 宽裕留白 + 等宽数字右对齐',
    tags: ['表格', '极简', '轻奢', '数据', '无纵线', '大刊'],
    html: renderTpl('tbl-minimal-luxury-clean')
  },
  {
    id: 'tbl-aurora-gradient-eval',
    category: 'tables',
    tag: '多维评测',
    styleCategory: 'business',
    title: '深石钴蓝·多维产品评测打分表',
    description: '深石板表头 + 钴蓝高光推荐列 + 精确数字评分对齐',
    tags: ['表格', '渐变', '测评', '打分', '对比', '科技'],
    html: renderTpl('tbl-aurora-gradient-eval')
  },
  {
    id: 'tbl-macaron-faq-qa',
    category: 'tables',
    tag: '问答速查',
    styleCategory: 'fresh',
    title: '素灰分栏·Q&A 常见问答速查表',
    description: '统一浅灰提问列 + 纯白解答列 + 编号索引清晰易扫读',
    tags: ['表格', '问答', 'FAQ', '马卡龙', '卡片', '帮助'],
    html: renderTpl('tbl-macaron-faq-qa')
  },
  {
    id: 'tbl-redbook-checkin-routine',
    category: 'tables',
    tag: '轻盈食谱',
    styleCategory: 'fresh',
    title: '玫瑰陶粉·轻盈每日餐单表',
    description: '低饱和玫瑰淡粉表头 + 清爽热量右对齐 + 杂志感食谱排布',
    tags: ['表格', '小红书', '食谱', '打卡', '减脂', '日程'],
    html: renderTpl('tbl-redbook-checkin-routine')
  },

  // ── 下划线精选素材 ──
  {
    id: 'u-amber-cream',
    category: 'underlines',
    tag: '暖阳微光',
    styleCategory: 'fresh',
    title: '暖阳米黄·柔和荧光马克笔',
    description: '温润米黄半高底衬，舒适耐看，重点标注首选',
    tags: ['下划线', '暖阳', '米黄', '马克笔', '低饱和', '重点'],
    html: renderTpl('u-amber-cream', '暖阳米黄柔和划重点')
  },
  {
    id: 'u-sage-green',
    category: 'underlines',
    tag: '莫兰迪绿',
    styleCategory: 'fresh',
    title: '鼠尾草绿·低饱和清新微衬',
    description: '清晰护眼的鼠尾草浅绿底衬，适合干货科普',
    tags: ['下划线', '鼠尾草绿', '莫兰迪', '清新', '护眼', '干货'],
    html: renderTpl('u-sage-green', '鼠尾草绿清新划重点')
  },
  {
    id: 'u-morandi-blue',
    category: 'underlines',
    tag: '极简双轨',
    styleCategory: 'tech',
    title: '雾霾灰蓝·极简双轨科技线',
    description: '莫兰迪雾霾灰蓝双层细线，克制严谨',
    tags: ['下划线', '双轨', '灰蓝', '莫兰迪', '科技', '极简'],
    html: renderTpl('u-morandi-blue', '雾霾灰蓝双轨科技线')
  },
  {
    id: 'u-kraft-coffee',
    category: 'underlines',
    tag: '复古暖咖',
    styleCategory: 'minimal',
    title: '复古暖咖·牛皮纸质感微衬',
    description: '复古牛皮纸暖咖底衬 + 雅致细线，人文阅读质感',
    tags: ['下划线', '暖咖', '牛皮纸', '复古', '质感', '人文'],
    html: renderTpl('u-kraft-coffee', '复古暖咖牛皮纸微衬')
  },
  {
    id: 'u-slate-wavy',
    category: 'underlines',
    tag: '手绘波浪',
    styleCategory: 'minimal',
    title: '低调炭灰·手绘波浪细线',
    description: '低饱和炭灰手绘波浪线，不突兀，轻盈灵动',
    tags: ['下划线', '波浪', '炭灰', '手绘', '低饱和', '极简'],
    html: renderTpl('u-slate-wavy', '低调炭灰手绘波浪强调')
  },
  {
    id: 'u-apricot-wavy',
    category: 'underlines',
    tag: '温润暖杏',
    styleCategory: 'fresh',
    title: '温润暖杏·柔和手绘波浪',
    description: '暖杏焦橙波浪细线，温暖清晰，适合生活与观点强调',
    tags: ['下划线', '暖杏', '波浪', '温暖', '小红书', '生活'],
    html: renderTpl('u-apricot-wavy', '温润暖杏柔和波浪强调')
  },
  {
    id: 'u-green-wavy',
    category: 'underlines',
    tag: '翠绿大波浪',
    styleCategory: 'fresh',
    title: '青翠生机·大波浪绿色细线',
    description: '清新松绿大波浪细线，舒展灵动，护眼醒目',
    tags: ['下划线', '大波浪', '绿色', '细线', '清新', '手绘', '护眼'],
    html: renderTpl('u-green-wavy', '青翠生机大波浪绿色细线')
  },
  {
    id: 'u-green-wavy-regular',
    category: 'underlines',
    tag: '不加粗',
    styleCategory: 'fresh',
    title: '清翠绿·波浪细线（不加粗）',
    description: '清新绿色波浪下划线，保持正文常规字重不加粗',
    tags: ['下划线', '波浪', '绿色', '不加粗', '常规', '细线', '清新'],
    html: renderTpl('u-green-wavy-regular', '绿色波浪常规字重下划线')
  },
  {
    id: 'u-editorial-minimal',
    category: 'underlines',
    tag: '杂志大刊',
    styleCategory: 'minimal',
    title: '大刊社论·1.5px 沉静底线',
    description: '杂志社论风 1.5px 纯净炭黑细线，极简高级',
    tags: ['下划线', '大刊', '杂志', '极简', '沉静', '高端'],
    html: renderTpl('u-editorial-minimal', '大刊社论沉静极简底线')
  },
  {
    id: 'u-notion-pill',
    category: 'underlines',
    tag: 'Notion风',
    styleCategory: 'minimal',
    title: '晨雾浅灰·极简胶囊底衬',
    description: '浅灰胶囊微衬 + 细底边，结构清晰现代',
    tags: ['下划线', 'Notion', '胶囊', '浅灰', '极简', '现代'],
    html: renderTpl('u-notion-pill', '极简胶囊高亮标记')
  },
  {
    id: 'u-fine-dotted',
    category: 'underlines',
    tag: '点阵印线',
    styleCategory: 'minimal',
    title: '复古印品·细密微墨点阵线',
    description: '1.5px 极细点阵墨滴印线，细腻精致，书籍印刷质感',
    tags: ['下划线', '点阵', '印品', '虚线', '复古', '墨滴'],
    html: renderTpl('u-fine-dotted', '复古书籍细密微墨点阵')
  },
  {
    id: 'u-indigo-silk',
    category: 'underlines',
    tag: '国风雅致',
    styleCategory: 'guofeng',
    title: '沉香藏青·国风宋韵细线',
    description: '沉香藏青细线 + 典雅宋体加粗，古雅沉稳',
    tags: ['下划线', '国风', '藏青', '宋韵', '雅致', '水墨'],
    html: renderTpl('u-indigo-silk', '沉香藏青宋韵雅致下划线')
  },
  {
    id: 'u-terracotta-dash',
    category: 'underlines',
    tag: '陶土大地',
    styleCategory: 'minimal',
    title: '陶土赭石·精致断点虚线',
    description: '1.5px 低饱和陶土暖赭断点虚线，质朴温暖',
    tags: ['下划线', '陶土', '大地色', '虚线', '赭石', '质朴'],
    html: renderTpl('u-terracotta-dash', '陶土暖赭手绘断点虚线')
  },
  {
    id: 'u-vintage-gold',
    category: 'underlines',
    tag: '黑金轻奢',
    styleCategory: 'business',
    title: '香槟琥珀·微光金线高亮',
    description: '极浅香槟金微衬 + 1.5px 琥珀金细底线，克制典雅',
    tags: ['下划线', '黑金', '轻奢', '琥珀', '双轨', '高端'],
    html: renderTpl('u-vintage-gold', '香槟琥珀微光金线高亮')
  },
  {
    id: 'u-ink-tint',
    category: 'underlines',
    tag: '水墨清透',
    styleCategory: 'guofeng',
    title: '水墨微澜·渐变水墨底托',
    description: '水墨微渐变底衬 + 沉稳灰蓝底线，东方意境',
    tags: ['下划线', '水墨', '国风', '渐变', '意境', '文雅'],
    html: renderTpl('u-ink-tint', '水墨微澜渐变水墨底托')
  },
  {
    id: 'u-ice-mist',
    category: 'underlines',
    tag: '冰雾浅蓝',
    styleCategory: 'tech',
    title: '极地冰雾·浅蓝半透微底衬',
    description: '清透海盐冰蓝微底衬，现代科技冷静感',
    tags: ['下划线', '浅蓝', '冰雾', '科技', '通透', '清新'],
    html: renderTpl('u-ice-mist', '极地冰雾清透微底衬')
  },
  {
    id: 'u-blush-rose',
    category: 'underlines',
    tag: '莫兰迪粉',
    styleCategory: 'fresh',
    title: '莫兰迪粉·温柔晚风浅底衬',
    description: '低饱和灰粉微底衬，温和清晰，适合生活与人文类内容',
    tags: ['下划线', '莫兰迪', '灰粉', '温柔', '美妆', '女性'],
    html: renderTpl('u-blush-rose', '莫兰迪灰粉温柔微底衬')
  },

  // ── 高定大刊 · 全新精品批次（五大设计流派，不改动原有素材）──
  {
    id: 'bg-cotton-weave',
    category: 'backgrounds',
    tag: '京都茶室',
    styleCategory: 'atelier',
    title: '高定 · 京都和纸微点肌理',
    description: '温润和纸米白底面 + 18px 苔青极细纸纤维点阵，独立茶书触感',
    tags: ['高定', '京都', '和纸', '底纹'],
    html: buildBgSwatch('cotton-weave', '#f4f1ea', 'border-radius: 2px; border: 1px solid #d5cfc2')
  },
  {
    id: 'bg-gallery-ledger',
    category: 'backgrounds',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式瓷白丝绸斜纹',
    description: '暖瓷白底面 + 轻盈 45° 淡樱斜向丝绸织纹，法式画册专属',
    tags: ['高定', '法式', '瓷白', '斜纹'],
    html: buildBgSwatch('gallery-ledger', '#fdfbfa', 'border-radius: 6px; border: 1px solid #ead8dc')
  },
  {
    id: 'bg-prussian-grid',
    category: 'backgrounds',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士蓝图坐标点阵',
    description: '纯白画廊纸面 + 20px 克莱因蓝精密建筑坐标点阵',
    tags: ['高定', '瑞士', '克莱因蓝', '点阵'],
    html: buildBgSwatch('prussian-grid', '#ffffff', 'border-radius: 2px; border: 1px solid #cbd5e1')
  },
  {
    id: 'h-atelier-monocle-double',
    category: 'headings',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    title: '高定 · 纽约客报刊双轨标题',
    description: '顶部双轨报头细线 + 静谧序号眉标 + 居中宋体主标',
    tags: ['高定', '纽约客', '报刊', '宋体', '标题'],
    html: renderTpl('h-atelier-monocle-double', '秩序与留白的纸墨美学', 1)
  },
  {
    id: 'h-atelier-folio-index',
    category: 'headings',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士网格索引标题',
    description: '2px 纯黑顶轨 + 克莱因蓝等宽序号 + 不对称建筑分割线',
    tags: ['高定', '瑞士', '克莱因蓝', '网格', '标题'],
    html: renderTpl('h-atelier-folio-index', '建筑空间里的光影刻度', 1)
  },
  {
    id: 'h-atelier-songti-seal',
    category: 'headings',
    tag: '京都茶室',
    styleCategory: 'atelier',
    title: '高定 · 京都和纸卷首标题',
    description: '和纸暖白底衬 + 苔青上下细轨 + 中文卷次眉标与宋体主标',
    tags: ['高定', '京都', '和纸', '宋体', '标题'],
    html: renderTpl('h-atelier-songti-seal', '松风煮茗，慢读人间草木', 1)
  },
  {
    id: 'h-atelier-prussian-beam',
    category: 'headings',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式画报衬线标题',
    description: '居中波尔多酒红宋体主标 + 极细菱点顶线 + 舒朗留白',
    tags: ['高定', '法式', '波尔多', '衬线', '标题'],
    html: renderTpl('h-atelier-prussian-beam', '系统演进中的结构性优雅', 1)
  },
  {
    id: 'h-atelier-obsidian-plate',
    category: 'headings',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    title: '高定 · 暗夜画册鎏金铭牌',
    description: '哑光曜石深色展板 + 香槟金细眉线 + 象牙白宋体主标',
    tags: ['高定', '暗夜', '画册', '鎏金', '标题'],
    html: renderTpl('h-atelier-obsidian-plate', '经典工业设计的长期主义', 1)
  },
  {
    id: 'q-atelier-museum-pull',
    category: 'quotes',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    title: '高定 · 纽约客大引号拉引',
    description: '无底色无边框的纯粹大刊拉引，雕塑感古铜大引号 + 舒朗宋体正文',
    tags: ['高定', '纽约客', '大引号', '拉引', '金句'],
    html: renderTpl('q-atelier-museum-pull', '真正的秩序不在于堆砌元素，而在于留出足以呼吸的空白。')
  },
  {
    id: 'q-atelier-folio-epigraph',
    category: 'quotes',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式画报扉页题记',
    description: '淡绯丝绸纸面 + 极细短横线居中收口 + 舒朗衬线题记',
    tags: ['高定', '法式', '扉页', '金句'],
    html: renderTpl('q-atelier-folio-epigraph', '慢下来，才能听见材料与时间对话的声音。')
  },
  {
    id: 'q-atelier-margin-note',
    category: 'quotes',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士建筑展签引用',
    description: '墨黑顶线与浅灰底线夹排 + 克莱因蓝左侧标尺',
    tags: ['高定', '瑞士', '展签', '引用'],
    html: renderTpl('q-atelier-margin-note', '结构先于装饰，比例先于配色，克制本身就是力量。')
  },
  {
    id: 'q-atelier-cinnabar-scroll',
    category: 'quotes',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    title: '高定 · 暗夜画册鎏金引文',
    description: '哑光曜石黑卡片 + 香槟金细左线 + 象牙白宋体引文',
    tags: ['高定', '暗夜', '画册', '鎏金', '引用'],
    html: renderTpl('q-atelier-cinnabar-scroll', '文以载道，版以养心，留白与明暗自有分寸。')
  },
  {
    id: 'c-atelier-curatorial-note',
    category: 'callouts',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士网格简报卡',
    description: '2px 墨黑顶线 + 克莱因蓝几何锚点 + 纯净留白',
    tags: ['高定', '瑞士', '克莱因蓝', '简报', '卡片'],
    html: renderTpl('c-atelier-curatorial-note', '高质感版式以结构比例与留白取胜，而非花哨装饰堆砌。', '核心简报')
  },
  {
    id: 'c-atelier-key-takeaway',
    category: 'callouts',
    tag: '京都茶室',
    styleCategory: 'atelier',
    title: '高定 · 京都和纸手札卡',
    description: '暖和纸米白底面 + 苔青细轨收边 + 雅致印章「札」',
    tags: ['高定', '京都', '和纸', '手札', '卡片'],
    html: renderTpl('c-atelier-key-takeaway', '留出纸面呼吸感，让关键论点在手机端自然浮现。', '手记提要')
  },
  {
    id: 'c-atelier-pine-colophon',
    category: 'callouts',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式画报注记卡',
    description: '淡绯瓷白底面 + 极细居中题头与短横线，巴黎画册注记',
    tags: ['高定', '法式', '注记', '卡片'],
    html: renderTpl('c-atelier-pine-colophon', '文中历史纪年与书影尺寸均依原版画册核校，保留原始注疏体例。', '沙龙注记')
  },
  {
    id: 'c-atelier-brass-brief',
    category: 'callouts',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    title: '高定 · 暗夜画册鎏金卡',
    description: '哑光曜石黑卡片 + 香槟金细顶轨与静谧题头 + 象牙白正文',
    tags: ['高定', '暗夜', '画册', '鎏金', '卡片'],
    html: renderTpl('c-atelier-brass-brief', '真正的经典作品在材质与明暗对比上毫不妥协，用一致的比例跨越时间周期。', '关键观察')
  },
  {
    id: 'u-atelier-bronze-hairline',
    category: 'underlines',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    title: '高定 · 纽约客棕褐荧光衬底',
    description: '暖棕纸感半截荧光底衬，模拟杂志精读彩笔划重点',
    tags: ['高定', '下划线', '纽约客', '荧光'],
    html: renderTpl('u-atelier-bronze-hairline', '纽约客棕褐荧光衬底')
  },
  {
    id: 'u-atelier-cinnabar-double',
    category: 'underlines',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式波尔多双轨线',
    description: '深波尔多酒红字色 + 3px 玫瑰金双轨底线，优雅古典',
    tags: ['高定', '下划线', '法式', '双线'],
    html: renderTpl('u-atelier-cinnabar-double', '法式波尔多双轨线')
  },
  {
    id: 'u-atelier-prussian-wash',
    category: 'underlines',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士克莱因蓝标块',
    description: '锐利 0px 克莱因蓝实心色块 + 纯白粗体文字',
    tags: ['高定', '下划线', '瑞士', '克莱因蓝'],
    html: renderTpl('u-atelier-prussian-wash', '瑞士克莱因蓝标块')
  },
  {
    id: 'd-atelier-double-rail',
    category: 'dividers',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士双色建筑刻尺',
    description: '不对称克莱因蓝刻度条 + 极细灰线，瑞士平面网格隔断',
    tags: ['高定', '分割线', '瑞士', '克莱因蓝'],
    html: renderTpl('d-atelier-double-rail')
  },
  {
    id: 'd-atelier-section-mark',
    category: 'dividers',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式画报菱印细线',
    description: '居中镂空波尔多细菱印 + 淡樱细线，克制优雅的画册分节线',
    tags: ['高定', '分割线', '法式', '菱印'],
    html: renderTpl('d-atelier-section-mark')
  },
  {
    id: 'd-atelier-folio-roman',
    category: 'dividers',
    tag: '京都茶室',
    styleCategory: 'atelier',
    title: '高定 · 京都竹节菱印分割线',
    description: '苔青极细实线衔接双层和风菱印，清雅沉静的日式茶书章节隔断',
    tags: ['高定', '分割线', '京都', '菱印'],
    html: renderTpl('d-atelier-folio-roman')
  },
  {
    id: 'l-atelier-editorial-index',
    category: 'lists',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    title: '高定 · 瑞士方标序号列表',
    description: '锐利 22px 纯黑/克莱因蓝方标序号 + 细底线，明快利落',
    tags: ['高定', '列表', '瑞士', '序号'],
    html: buildListDemo('l-atelier-editorial-index', [
      '明确文章结构与核心叙事主线，控制单段信息密度',
      '通过强对比比例与网格建立清晰、果断的视觉节奏',
      '全篇保持色彩聚焦，克莱因蓝仅用于核心视觉锚点'
    ])
  },
  {
    id: 'l-atelier-pine-bullet',
    category: 'lists',
    tag: '法式画报',
    styleCategory: 'atelier',
    title: '高定 · 法式画报菱标清单',
    description: '波尔多玫瑰菱形徽标 + 淡樱底线 + 舒朗衬线行距',
    tags: ['高定', '列表', '法式', '菱标'],
    html: buildListDemo('l-atelier-pine-bullet', [
      '以瓷白底面与柔润留白呈现细腻的纸面温度',
      '标题与正文采用优雅衬线层级与细线装饰呼应',
      '行距舒朗克制，移动端阅读轻松不压迫'
    ])
  },
  {
    id: 'tbl-atelier-booktabs',
    category: 'tables',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    title: '高定 · 纽约客学术三线表',
    description: '纯正 Booktabs 三线表：上下 2px 墨黑粗线 + 无竖框线 + 棕褐等宽重点数据',
    tags: ['高定', '表格', '纽约客', '三线表'],
    html: renderTpl('tbl-atelier-booktabs')
  },
  {
    id: 'tbl-atelier-gallery-spec',
    category: 'tables',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    title: '高定 · 暗夜画册参数表',
    description: '哑光曜石底面 + 香槟金上下细轨 + 象牙白精排参数',
    tags: ['高定', '表格', '暗夜', '画册', '鎏金'],
    html: renderTpl('tbl-atelier-gallery-spec')
  },
  {
    id: 'hw-atelier-masthead',
    category: 'header_widgets',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    title: '高定 · 纽约客卷首报头导读',
    description: '居中宋体刊首题名 + 双轨期号栏 + 棉纸导读语，纸媒开篇仪式感',
    tags: ['高定', '顶部导读', '纽约客', '报头'],
    html: renderTpl('hw-atelier-masthead')
  },
  {
    id: 'fw-atelier-colophon',
    category: 'footer_widgets',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    title: '高定 · 暗夜画册典藏尾签',
    description: '哑光曜石封底卡片 + 香槟金细眉线 + 象牙白编后记，典藏落款',
    tags: ['高定', '文末组件', '暗夜', '画册'],
    html: renderTpl('fw-atelier-colophon')
  }
];
