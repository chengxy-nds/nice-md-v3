export interface PublishChannelItem {
  id: string;
  name: string;
  icon: string;
  tag: string;
  desc: string;
}

export interface PublishChannelCategory {
  key: 'media' | 'tech' | 'global' | 'cms';
  name: string;
  channels: PublishChannelItem[];
}

/**
 * Exact catalog of publishing channels supported by LaunchpadModal.vue
 * (excluding local `zip-download` offline export).
 */
export const PUBLISH_CHANNEL_CATEGORIES: PublishChannelCategory[] = [
  {
    key: 'media',
    name: '自媒体',
    channels: [
      { id: 'wechat', name: '微信公众号', icon: '/svg/微信.svg', tag: '行内富文本', desc: '样式无损复制，粘贴即用' },
      { id: 'baijiahao', name: '百家号', icon: '/svg/百家号.svg', tag: '富文本直发', desc: '一键装载图文草稿' },
      { id: 'bilibili', name: '哔哩哔哩', icon: '/svg/哔哩哔哩.svg', tag: '图文专栏', desc: '适配 B 站长文排版' },
      { id: 'xiaohongshu', name: '小红书', icon: '/svg/小红书.svg', tag: '图文笔记', desc: '快速同步笔记正文' },
      { id: 'weibo', name: '微博头条', icon: '/svg/微博.svg', tag: '长文同步', desc: '自动填入标题与正文' },
      { id: 'jianshu', name: '简书', icon: '/svg/简书.svg', tag: 'Markdown', desc: '保留结构直出草稿' },
      { id: 'toutiao', name: '今日头条', icon: '/svg/今日头条.svg', tag: '草稿直达', desc: '标题封面一键装载' },
      { id: 'douban', name: '豆瓣网', icon: '/svg/豆瓣网.svg', tag: '日记长评', desc: '适合随笔与长评发布' },
      { id: 'netease', name: '网易号', icon: '/svg/网易号.svg', tag: '富文本直发', desc: '同步图文至创作后台' },
      { id: 'sohu', name: '搜狐号', icon: '/svg/搜狐.svg', tag: '富文本直发', desc: '快速导入资讯文章' },
      { id: 'xueqiu', name: '雪球', icon: '/svg/雪球.svg', tag: '财经长文', desc: '表格与要点清晰呈现' },
      { id: 'eastmoney', name: '东方财富', icon: '/svg/东方财富网.svg', tag: '财富号', desc: '一键同步研报图文' },
      { id: 'woshipm', name: '人人都是产品经理', icon: '/svg/人人都是产品经理.svg', tag: '专栏投稿', desc: '适配产品复盘长文' },
      { id: 'douyin', name: '抖音创作者', icon: '/svg/douyin.svg', tag: '图文发布', desc: '快速同步图文稿件' },
      { id: 'om', name: '企鹅号', icon: '/svg/om.svg', tag: '富文本直发', desc: '自动填充企鹅号草稿' },
      { id: 'smzdm', name: '什么值得买', icon: '/svg/smzdm.svg', tag: '好物投稿', desc: '支持多图评测投稿' },
      { id: 'dayu', name: '大鱼号', icon: '/svg/dayu.svg', tag: '富文本直发', desc: '同步内容至大鱼后台' },
      { id: 'yidian', name: '一点号', icon: '/svg/yidian.svg', tag: '富文本直发', desc: '一键导入图文草稿' },
      { id: 'sohufocus', name: '搜狐焦点', icon: '/svg/sohufocus.svg', tag: '资讯发布', desc: '自动填装焦点文章' },
    ],
  },
  {
    key: 'tech',
    name: '技术社区',
    channels: [
      { id: 'zhihu', name: '知乎', icon: '/svg/知乎.svg', tag: '专栏长文', desc: '公式与代码块完整保留' },
      { id: 'juejin', name: '稀土掘金', icon: '/svg/juejin.svg', tag: 'Markdown', desc: '技术文章一键入草稿' },
      { id: 'csdn', name: 'CSDN', icon: '/svg/csdn.svg', tag: 'Markdown', desc: '代码高亮直出博客' },
      { id: 'cnblogs', name: '博客园', icon: '/svg/博客园.svg', tag: 'Markdown', desc: '纯净技术随笔同步' },
      { id: 'yuque', name: '语雀', icon: '/svg/语雀.svg', tag: '知识库', desc: '兼容目录与提示块' },
      { id: 'segmentfault', name: '思否', icon: '/svg/思否.svg', tag: 'Markdown', desc: '工程实践专栏直发' },
      { id: 'oschina', name: '开源中国', icon: '/svg/开源中国.svg', tag: '技术博客', desc: '开源动态快速同步' },
      { id: 'imooc', name: '慕课网', icon: '/svg/慕课网.svg', tag: '手记教程', desc: '步骤与代码清晰呈现' },
      { id: '51cto', name: '51CTO', icon: '/svg/51.svg', tag: 'Markdown', desc: '兼容架构图与代码块' },
      { id: 'infoq', name: 'InfoQ', icon: '/svg/infoq.svg', tag: '深度专栏', desc: '专业技术专栏同步' },
      { id: 'tencentcloud', name: '腾讯云开发者', icon: '/svg/腾讯云.svg', tag: '开发者社区', desc: '一键装载专栏草稿' },
      { id: 'nowcoder', name: '牛客网', icon: '/svg/牛客网.svg', tag: '面经笔记', desc: '算法与面试复盘直发' },
      { id: 'aliyun', name: '阿里云开发者', icon: '/svg/aliyun.svg', tag: '云原生专栏', desc: '技术专题快速同步' },
      { id: 'leetcode', name: '力扣', icon: '/svg/leetcode.svg', tag: '算法题解', desc: '公式与代码完整保留' },
      { id: 'sspai', name: '少数派', icon: '/svg/sspai.svg', tag: '效率专栏', desc: '适配精致图文排版' },
    ],
  },
  {
    key: 'global',
    name: '海外平台',
    channels: [
      { id: 'twitter', name: 'X (Twitter)', icon: '/svg/推特.svg', tag: '长帖发布', desc: '快速同步动态与文章' },
      { id: 'facebook', name: 'Facebook', icon: '/svg/facebook.svg', tag: '社媒同步', desc: '一键跳转发布内容' },
      { id: 'instagram', name: 'Instagram', icon: '/svg/instagram.svg', tag: '图文动态', desc: '便捷整理图文配文' },
      { id: 'medium', name: 'Medium', icon: '/svg/medium.svg', tag: '英文专栏', desc: '保留排版直出草稿' },
      { id: 'devto', name: 'Dev.to', icon: '/svg/devto.svg', tag: 'Markdown', desc: '海外开发者社区直发' },
      { id: 'substack', name: 'Substack', icon: '/svg/substack.svg', tag: '通讯订阅', desc: 'Newsletter 一键导入' },
    ],
  },
  {
    key: 'cms',
    name: '独立博客',
    channels: [
      { id: 'wordpress', name: 'WordPress', icon: '/svg/wordpress.svg', tag: 'API 同步', desc: '直连自建站点发布' },
      { id: 'typecho', name: 'Typecho', icon: '/svg/typecho.svg', tag: 'API 同步', desc: 'Markdown 原文推送' },
      { id: 'metaweblog', name: 'MetaWeblog', icon: '/svg/metaweblog.svg', tag: '通用协议', desc: '兼容标准博客接口' },
    ],
  },
];

export const TOTAL_PUBLISH_CHANNEL_COUNT = PUBLISH_CHANNEL_CATEGORIES.reduce(
  (sum, category) => sum + category.channels.length,
  0
);
