/**
 * Background Service Worker
 * Manages tab opening, stores publishing payloads, and handles dynamic platform configurations.
 */

self.hmacSHA256Base64 = hmacSHA256Base64;
importScripts('publish-adapters.js');

// Default platforms and selectors configuration
const DEFAULT_PLATFORMS_CONFIG = [
  {
    id: 'wechat',
    name: '微信公众号',
    color: '#07c160',
    writeUrl: 'https://mp.weixin.qq.com/',
    matchHosts: ['mp.weixin.qq.com'],
    silentEnabled: true,
    selectors: {
      title: '.title-editor__input .ProseMirror, .title-editor__input [contenteditable="true"], #title, #js_title, #js_article_title',
      editor: '.rich_media_content .ProseMirror, .rich_media_content [contenteditable="true"], body.view, body[contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'zhihu',
    name: '知乎专栏',
    color: '#0084ff',
    writeUrl: 'https://zhuanlan.zhihu.com/write',
    matchHosts: ['zhuanlan.zhihu.com', 'zhihu.com', 'www.zhihu.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea.WriteIndex-titleInput, [placeholder*="请输入标题"]',
      editor: '.public-DraftEditor-content, .DraftEditor-root [contenteditable="true"], [role="textbox"]',
      format: 'text/plain'
    }
  },
  {
    id: 'juejin',
    name: '稀土掘金',
    color: '#1e80ff',
    writeUrl: 'https://juejin.cn/editor/drafts/new',
    matchHosts: ['juejin.cn'],
    silentEnabled: true,
    selectors: {
      title: 'input.title-input, [placeholder*="文章标题"]',
      editor: '.cm-content, .bytemd-editor [contenteditable="true"], .cm-editor [contenteditable="true"], .bytemd-editor textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'csdn',
    name: 'CSDN 博客',
    color: '#fc5531',
    writeUrl: 'https://editor.csdn.net/md/',
    matchHosts: ['editor.csdn.net', 'mp.csdn.net'],
    silentEnabled: true,
    selectors: {
      title: 'input.article-bar__title, #txtTitle, [placeholder*="标题"]',
      editor: 'body.cke_editable, .cke_editable, .CodeMirror textarea, .cm-content, .ck-editor__editable, .ck-content, .editor__inner, .editor textarea, #editor textarea, .editor [contenteditable="true"], .markdown-editor-content textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'cnblogs',
    name: '博客园',
    color: '#3272ad',
    writeUrl: 'https://i.cnblogs.com/posts/edit',
    matchHosts: ['i.cnblogs.com'],
    silentEnabled: true,
    selectors: {
      title: '#txt-title, [placeholder*="标题"], .post-title-input',
      editor: '#Editor_Edit_EditorBody, .editor-textarea, textarea, .cm-content, #editor-content',
      format: 'text/plain'
    }
  },
  {
    id: 'baijiahao',
    name: '百家号',
    color: '#ea4335',
    writeUrl: 'https://baijiahao.baidu.com/builder/rc/edit?type=news',
    matchHosts: ['baijiahao.baidu.com'],
    silentEnabled: true,
    selectors: {
      title: '.editor-title input, .editor-title textarea, textarea[placeholder*="标题"], input[placeholder*="标题"], [contenteditable="true"][placeholder*="标题"], #title-input',
      editor: '.ProseMirror[contenteditable="true"], #ueditor_0, .edui-editor-iframeholder iframe, .ueditor-content, [contenteditable="true"]',
      cover: '.client_pages_edit_components_coverImages input[type="file"], [class*="coverImages"] input[type="file"], [class*="cover"] input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    color: '#fb7299',
    writeUrl: 'https://member.bilibili.com/platform/upload/text',
    matchHosts: ['member.bilibili.com'],
    silentEnabled: true,
    selectors: {
      title: '.title-input, input[placeholder*="请输入标题"]',
      editor: '.ProseMirror, [contenteditable="true"], .editor-content',
      format: 'text/plain'
    }
  },
  {
    id: 'xiaohongshu',
    name: '小红书',
    color: '#ff2442',
    writeUrl: 'https://creator.xiaohongshu.com/publish/publish?source=official',
    matchHosts: ['creator.xiaohongshu.com', 'xiaohongshu.com', 'www.xiaohongshu.com'],
    silentEnabled: true,
    selectors: {
      title: '.titleInput input, input.d-input__inner, [placeholder*="填写标题"], input[placeholder*="标题"], .c-input_inner, .title-input',
      editor: '.post-content, .ql-editor, .notranslate[contenteditable="true"], [contenteditable="true"], .content-input textarea, textarea[placeholder*="正文"], textarea[placeholder*="填写正文"]',
      format: 'text/plain'
    }
  },
  {
    id: 'eastmoney',
    name: '东方财富',
    color: '#f59e0b',
    writeUrl: 'https://mp.eastmoney.com/collect/pc_article/index.html#/',
    matchHosts: ['mp.eastmoney.com'],
    silentEnabled: true,
    selectors: {
      title: '.title_area input[placeholder*="标题"], input[placeholder="标题(1-64字)"], .title_area input, [placeholder*="标题"], .title-input',
      editor: '#editorAreaID .ProseMirror[contenteditable="true"], .editor_area .ProseMirror[contenteditable="true"], #editorAreaID [contenteditable="true"], .ProseMirror[contenteditable="true"], [contenteditable="true"]',
      cover: '#addCoverFunc input[type="file"], .cover_container input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'oschina',
    name: '开源中国',
    color: '#22c55e',
    writeUrl: 'https://my.oschina.net/action/blog/write',
    matchHosts: ['my.oschina.net'],
    silentEnabled: true,
    selectors: {
      title: '[placeholder*="标题"], .title-input, #title',
      editor: '.ProseMirror, [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'sohu',
    name: '搜狐号',
    color: '#e11d48',
    writeUrl: 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1',
    matchHosts: ['mp.sohu.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .title-input textarea, .title-input input, .publish-title textarea, .publish-title input, [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"]',
      editor: '.ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"], textarea[placeholder*="请输入正文"], textarea[placeholder*="正文"]',
      cover: '.cover-upload input[type="file"], .upload-box input[type="file"], [class*="upload"] input[type="file"][accept*="image"], [class*="cover"] input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'yuque',
    name: '语雀',
    color: '#00b96b',
    writeUrl: 'https://www.yuque.com/dashboard',
    matchHosts: ['yuque.com', 'www.yuque.com'],
    silentEnabled: true,
    selectors: {
      title: '[placeholder*="标题"], .title-input, .ne-title-editor',
      editor: '.ne-engine, [contenteditable="true"]',
      format: 'text/plain'
    }
  },
  {
    id: '51cto',
    name: '51CTO',
    color: '#10b981',
    writeUrl: 'https://blog.51cto.com/blogger/publish',
    matchHosts: ['blog.51cto.com'],
    silentEnabled: true,
    selectors: {
      title: '#title, [placeholder*="标题"], .title-input',
      editor: '[contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'douban',
    name: '豆瓣',
    color: '#007722',
    writeUrl: 'https://www.douban.com/topic/create?subtype=note',
    matchHosts: ['douban.com', 'www.douban.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], .note-editor-input, textarea[placeholder*="标题"], input[placeholder*="标题"], #note_title',
      editor: '.public-DraftEditor-content[contenteditable="true"], .DraftEditor-editorContainer [contenteditable="true"], .DraftEditor-root [contenteditable="true"], [contenteditable="true"][role="textbox"], #note_text',
      format: 'text/html'
    }
  },
  {
    id: 'segmentfault',
    name: '思否',
    color: '#009a61',
    writeUrl: 'https://segmentfault.com/write',
    matchHosts: ['segmentfault.com'],
    silentEnabled: true,
    selectors: {
      title: '[placeholder*="标题"], #title, .title-input',
      editor: '.cm-content, [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'weibo',
    name: '微博',
    color: '#e6162d',
    writeUrl: 'https://card.weibo.com/article/v5/editor',
    matchHosts: ['card.weibo.com', 'weibo.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .title-input textarea, .title-input input, .title-input [contenteditable="true"], .title-input [contenteditable="plaintext-only"], [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"]',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .public-DraftEditor-content, [data-slate-editor="true"], [contenteditable="true"][placeholder*="正文"], [contenteditable="true"][data-placeholder*="正文"], .editor-content [contenteditable="true"], .editor-content, [contenteditable="true"]',
      cover: '.cover-upload input[type="file"], [class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], [class*="head"] input[type="file"]',
      format: 'text/html'
    }
  },
  {
    id: 'xueqiu',
    name: '雪球',
    color: '#3b82f6',
    writeUrl: 'https://mp.xueqiu.com/writeV2',
    matchHosts: ['xueqiu.com', 'mp.xueqiu.com'],
    silentEnabled: true,
    selectors: {
      title: '.write-title, [placeholder*="标题"], input',
      editor: '.editor-body, [contenteditable="true"], textarea',
      format: 'text/html'
    }
  },
  {
    id: 'imooc',
    name: '慕课手记',
    color: '#f01414',
    writeUrl: 'https://www.imooc.com/article/publish',
    matchHosts: ['imooc.com', 'www.imooc.com'],
    silentEnabled: true,
    selectors: {
      title: '.js-title, [placeholder*="标题"], input',
      editor: '[contenteditable="true"], textarea',
      format: 'text/html'
    }
  },
  {
    id: 'woshipm',
    name: '人人都是产品经理',
    color: '#ea580c',
    writeUrl: 'https://www.woshipm.com/writing',
    matchHosts: ['woshipm.com', 'www.woshipm.com'],
    silentEnabled: true,
    selectors: {
      title: '#post_title, [placeholder*="标题"], input',
      editor: '[contenteditable="true"], textarea',
      format: 'text/html'
    }
  },
  {
    id: 'jianshu',
    name: '简书',
    color: '#ea6f5a',
    writeUrl: 'https://www.jianshu.com/writer',
    matchHosts: ['jianshu.com', 'www.jianshu.com'],
    silentEnabled: true,
    selectors: {
      title: '._24i7u, [placeholder*="请输入标题"], input',
      editor: '#kalamu-editor, [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'toutiao',
    name: '今日头条',
    color: '#ed4040',
    writeUrl: 'https://mp.toutiao.com/profile_v4/graphic/publish',
    matchHosts: ['toutiao.com', 'mp.toutiao.com'],
    silentEnabled: true,
    selectors: {
      title: '.editor-title textarea, .autofit-textarea-wrapper textarea, textarea[placeholder*="文章标题"], textarea[placeholder*="2～30个字"], .editor-title input, [placeholder*="文章标题"], .tui-textarea, .byte-input__inner',
      editor: '.ProseMirror, .byte-editor [contenteditable="true"], .editor-content [contenteditable="true"], .tui-editor [contenteditable="true"], [contenteditable="true"], .editor-tar, .ql-editor',
      format: 'text/html'
    }
  },
  {
    id: 'infoq',
    name: 'InfoQ',
    color: '#0066cc',
    writeUrl: 'https://xie.infoq.cn/draft',
    matchHosts: ['infoq.cn', 'xie.infoq.cn'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], [contenteditable="true"][data-placeholder*="请输入标题"], [contenteditable="true"][placeholder*="请输入标题"], [contenteditable="plaintext-only"][data-placeholder*="请输入标题"], .draft-title textarea, .draft-title input, .draft-title [contenteditable="true"], .draft-title-wrap textarea, .draft-title-wrap input, .draft-title-wrap [contenteditable="true"], input.draft-title, textarea.draft-title, textarea[placeholder*="标题"], input[placeholder*="标题"], [data-placeholder*="标题"]',
      editor: '.gk-editor .ProseMirror[contenteditable="true"], .ProseMirror[contenteditable="true"], [contenteditable="true"], textarea',
      cover: '.draft-cover input[type="file"]',
      format: 'text/html'
    }
  },
  {
    id: 'tencentcloud',
    name: '腾讯云开发者',
    color: '#0052d9',
    writeUrl: 'https://cloud.tencent.com/developer/article/write',
    matchHosts: ['cloud.tencent.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea.article-title, .article-title-wrap textarea, .article-title, textarea[placeholder*="标题"], [placeholder*="请输入标题"], .article-title-input, input',
      editor: '.monaco-editor, .view-lines, .monaco-mouse-cursor-text, .ProseMirror, [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'nowcoder',
    name: '牛客网',
    color: '#00db99',
    writeUrl: 'https://www.nowcoder.com/creation/write/article?type=0&navigation=1',
    matchHosts: ['nowcoder.com', 'www.nowcoder.com'],
    silentEnabled: true,
    selectors: {
      title: '.discuss-title input, [placeholder*="标题"], input',
      editor: '.ProseMirror, .editor-content, .w-e-text-container [contenteditable="true"], .cm-content, [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'aliyun',
    name: '阿里云开发者',
    color: '#ff5500',
    writeUrl: 'https://developer.aliyun.com/article/new',
    matchHosts: ['developer.aliyun.com', 'aliyun.com'],
    silentEnabled: true,
    selectors: {
      title: 'input[placeholder*="请填写标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .article-title input, .title-input',
      editor: '.CodeMirror, .monaco-editor, .bytemd-editor textarea, .cm-content, .ProseMirror[contenteditable="true"], [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'leetcode',
    name: '力扣 (LeetCode)',
    color: '#ffa116',
    writeUrl: 'https://leetcode.cn/post-editor/discuss/create/',
    matchHosts: ['leetcode.cn'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], .topic-title-input',
      editor: '[data-slate-editor="true"][contenteditable="true"], [data-slate-node="value"][contenteditable="true"], [role="textbox"][data-slate-editor="true"]',
      format: 'text/plain'
    }
  },
  {
    id: 'netease',
    name: '网易号',
    color: '#e12d2d',
    writeUrl: 'https://mp.163.com/subscribe_v3/index.html#/article-publish',
    matchHosts: ['mp.163.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="请输入标题"], textarea[placeholder*="5~64"], textarea[placeholder*="标题"], .ne-editor-title textarea, .ne-editor-title input, input[placeholder*="请输入标题"], input[placeholder*="标题"]',
      editor: '.ProseMirror, .ql-editor, [contenteditable="true"], textarea',
      cover: '[class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], [class*="poster"] input[type="file"]',
      format: 'text/html'
    }
  },
  {
    id: 'douyin',
    name: '抖音创作者',
    color: '#161823',
    writeUrl: 'https://creator.douyin.com/creator-micro/content/post/image',
    matchHosts: ['creator.douyin.com', 'www.douyin.com'],
    silentEnabled: true,
    selectors: {
      title: 'input[placeholder*="填写作品标题"], input[placeholder*="添加作品标题"], input[placeholder*="标题"]',
      editor: '.zone-container, [data-slate-editor="true"], [contenteditable="true"], textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'om',
    name: '企鹅号',
    color: '#0052d9',
    writeUrl: 'https://om.qq.com/article/articlePublish',
    matchHosts: ['om.qq.com'],
    silentEnabled: true,
    selectors: {
      title: '[contenteditable="true"][data-placeholder*="请输入标题"], [contenteditable="true"][placeholder*="请输入标题"], [contenteditable="plaintext-only"][data-placeholder*="请输入标题"], .article-title [contenteditable="true"], [class*="title" i] [contenteditable="true"], textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .article-title textarea, .article-title input, .title-input textarea, .title-input input',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]',
      cover: '[class*="cover" i] input[type="file"], .omui-upload input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'sspai',
    name: '少数派',
    color: '#d71a1b',
    writeUrl: 'https://sspai.com/write',
    matchHosts: ['sspai.com'],
    silentEnabled: true,
    selectors: {
      title: '.input-title textarea, textarea[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"]',
      editor: '#xeditor .x-editor-inst[contenteditable="true"], #xeditor .ck-editor__editable[contenteditable="true"], #xeditor [contenteditable="true"], x-editor [contenteditable="true"]',
      cover: '.banner-upload input[type="file"], .upload-banner input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'smzdm',
    name: '什么值得买',
    color: '#e62828',
    writeUrl: 'https://post.smzdm.com/tougao/',
    matchHosts: ['post.smzdm.com', 'www.smzdm.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], #title, .title-input input, .title-input textarea, .title-input, input[name="title"]',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]',
      cover: '.cover-upload input[type="file"], [class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], input[type="file"][accept*="image"]',
      format: 'text/html'
    }
  },
  {
    id: 'twitter',
    name: 'X (Twitter)',
    color: '#000000',
    writeUrl: 'https://x.com/compose/post',
    matchHosts: ['x.com', 'twitter.com'],
    silentEnabled: true,
    selectors: {
      title: '',
      editor: '[data-testid="tweetTextarea_0"], div[role="textbox"][contenteditable="true"]',
      format: 'text/plain'
    }
  },
  {
    id: 'facebook',
    name: 'Facebook',
    color: '#1877f2',
    writeUrl: 'https://www.facebook.com/',
    matchHosts: ['www.facebook.com', 'm.facebook.com', 'facebook.com'],
    silentEnabled: true,
    selectors: {
      title: '',
      editor: '[role="dialog"] div[role="textbox"][contenteditable="true"], [aria-label*="What\'s on your mind"], [aria-label*="你在想什么"], div[role="textbox"][contenteditable="true"]',
      format: 'text/plain'
    }
  },
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#e1306c',
    writeUrl: 'https://www.instagram.com/',
    matchHosts: ['www.instagram.com', 'instagram.com'],
    silentEnabled: true,
    selectors: {
      title: '',
      editor: '[aria-label*="Write a caption"], [aria-label*="撰写说明"], div[role="textbox"][contenteditable="true"]',
      format: 'text/plain'
    }
  },
  {
    id: 'medium',
    name: 'Medium',
    color: '#121212',
    writeUrl: 'https://medium.com/new-story',
    matchHosts: ['medium.com'],
    silentEnabled: true,
    selectors: {
      title: 'h3[data-testid="editorTitleParagraph"], h3.graf--title',
      editor: 'p[data-testid="editorParagraphText"], .section-inner .graf--p, [role="textbox"][contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'devto',
    name: 'Dev.to',
    color: '#0a0a0a',
    writeUrl: 'https://dev.to/new',
    matchHosts: ['dev.to'],
    silentEnabled: true,
    selectors: {
      title: '#article-form-title, textarea[placeholder*="New post title"]',
      editor: '#article_body_markdown, textarea[placeholder*="Write your post content"]',
      format: 'text/plain'
    }
  },
  {
    id: 'substack',
    name: 'Substack',
    color: '#ff6719',
    writeUrl: 'https://substack.com/publish/post',
    matchHosts: ['substack.com'],
    silentEnabled: true,
    selectors: {
      title: 'textarea[placeholder*="Title"], .page-title textarea, h1[contenteditable="true"]',
      editor: '.ProseMirror, [contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'dayu',
    name: '大鱼号',
    color: '#ff6a00',
    writeUrl: 'https://mp.dayu.com/dashboard/article/write',
    matchHosts: ['mp.dayu.com'],
    silentEnabled: true,
    selectors: {
      title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .article-title input',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'yidian',
    name: '一点号',
    color: '#e60012',
    writeUrl: 'https://mp.yidianzixun.com/#/Writing/articleEditor',
    matchHosts: ['mp.yidianzixun.com'],
    silentEnabled: true,
    selectors: {
      title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .title-input input',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'sohufocus',
    name: '搜狐焦点',
    color: '#e53935',
    writeUrl: 'https://mp.focus.cn/fe/index.html#/info/publish',
    matchHosts: ['mp.focus.cn'],
    silentEnabled: true,
    selectors: {
      title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .title-input input',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
      format: 'text/html'
    }
  },
  {
    id: 'wordpress',
    name: 'WordPress',
    color: '#21759b',
    writeUrl: '',
    matchHosts: [],
    silentEnabled: true,
    isCms: true,
    selectors: { title: '', editor: '', format: 'text/html' }
  },
  {
    id: 'typecho',
    name: 'Typecho',
    color: '#467b96',
    writeUrl: '',
    matchHosts: [],
    silentEnabled: true,
    isCms: true,
    selectors: { title: '', editor: '', format: 'text/plain' }
  },
  {
    id: 'metaweblog',
    name: 'MetaWeblog',
    color: '#4f46e5',
    writeUrl: '',
    matchHosts: [],
    silentEnabled: true,
    isCms: true,
    selectors: { title: '', editor: '', format: 'text/html' }
  },
  {
    id: 'zip-download',
    name: 'Markdown 离线包',
    color: '#6366f1',
    writeUrl: '',
    matchHosts: [],
    silentEnabled: true,
    selectors: {
      title: '',
      editor: '',
      format: 'text/plain'
    }
  }
];

function normalizePlatformsConfig(rawList) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      list: DEFAULT_PLATFORMS_CONFIG.map(p => ({ ...p, selectors: p.selectors ? { ...p.selectors } : undefined })),
      modified: true
    };
  }

  // Merge missing default platforms and remove retired channels
  const removedChannelIds = new Set(['kuaishou', 'learnku']);
  const existing = rawList
    .filter(p => p && !removedChannelIds.has(p.id))
    .map(p => ({ ...p, selectors: p.selectors ? { ...p.selectors } : p.selectors }));
  let modified = existing.length !== rawList.length;

  DEFAULT_PLATFORMS_CONFIG.forEach(defaultPlat => {
    const match = existing.find(p => p.id === defaultPlat.id);
    if (!match) {
      existing.push({ ...defaultPlat, selectors: defaultPlat.selectors ? { ...defaultPlat.selectors } : undefined });
      modified = true;
    } else {
      // Merge missing properties (like silentEnabled: true)
      for (const key in defaultPlat) {
        if (match[key] === undefined) {
          match[key] = defaultPlat[key];
          modified = true;
        }
      }
      // Migrate stale LeetCode post URL & generic textarea editor selector on upgrade
      if (defaultPlat.id === 'leetcode') {
        if ((match.writeUrl || '').includes('circle/discuss/create')) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (!match.selectors || !String(match.selectors.editor || '').includes('data-slate-editor')) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      // Migrate stale InfoQ 404 /article/draft/new URL & title/ProseMirror selectors on upgrade
      if (defaultPlat.id === 'infoq') {
        if ((match.writeUrl || '').includes('/article/draft/new')) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (
          !match.selectors ||
          !String(match.selectors.title || '').includes('draft-title') ||
          !String(match.selectors.title || '').includes('textarea[placeholder*="请输入标题"]') ||
          /input\[type="text"\]/.test(String(match.selectors.title || '')) ||
          match.selectors.format !== 'text/html'
        ) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      // Migrate stale Nowcoder 404 /creation/editor URL on upgrade
      if (defaultPlat.id === 'nowcoder') {
        if ((match.writeUrl || '').includes('/creation/editor')) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
      }
      // Migrate stale Aliyun selectors (remove bare `, input` that matched navbar search)
      if (defaultPlat.id === 'aliyun') {
        if (!match.selectors || /(?:^|,)\s*input\s*$/.test(String(match.selectors.title || '')) || !String(match.selectors.editor || '').includes('CodeMirror')) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      // Migrate Baijiahao writeUrl & UEditor/title/cover selectors
      if (defaultPlat.id === 'baijiahao') {
        if ((match.writeUrl || '').includes('/builder/rc/write/article')) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (!match.selectors || !String(match.selectors.editor || '').includes('ueditor_0') || !match.selectors.cover) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      // Migrate stale Weibo, SSPAI, Douban, and Netease selectors on upgrade
      if (defaultPlat.id === 'weibo') {
        if (!match.selectors || /(?:^|,)\s*(?:input|\.title-input)\s*(?:,|$)/.test(String(match.selectors.title || '')) || !match.selectors.cover) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'sspai') {
        if (!match.selectors || !String(match.selectors.editor || '').includes('#xeditor') || match.selectors.format !== 'text/html') {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'douban') {
        if ((match.writeUrl || '').includes('/note/create')) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (!match.selectors || !String(match.selectors.editor || '').includes('DraftEditor') || match.selectors.format !== 'text/html') {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'netease') {
        if (!match.selectors || !String(match.selectors.title || '').includes('textarea') || !match.selectors.cover) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'eastmoney') {
        if (match.writeUrl !== defaultPlat.writeUrl) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (!match.selectors || !String(match.selectors.editor || '').includes('#editorAreaID')) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'smzdm') {
        if (!match.selectors || !String(match.selectors.title || '').includes('textarea') || !match.selectors.cover) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'sohu') {
        if (match.writeUrl !== defaultPlat.writeUrl) {
          match.writeUrl = defaultPlat.writeUrl;
          modified = true;
        }
        if (
          !match.selectors ||
          /(?:^|,)\s*input\s*$/.test(String(match.selectors.title || '')) ||
          !String(match.selectors.title || '').includes('textarea[placeholder*="请输入标题"]') ||
          !String(match.selectors.editor || '').includes('textarea') ||
          !match.selectors.cover
        ) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
      if (defaultPlat.id === 'om') {
        if (!match.selectors || !String(match.selectors.title || '').includes('contenteditable') || !match.selectors.cover) {
          match.selectors = { ...defaultPlat.selectors };
          modified = true;
        }
      }
    }
  });

  return { list: existing, modified };
}

function getNormalizedPlatformsConfig(callback) {
  chrome.storage.local.get(['platforms_config'], (res) => {
    const { list, modified } = normalizePlatformsConfig(res.platforms_config);
    if (modified) {
      chrome.storage.local.set({ platforms_config: list }, () => {
        callback(list);
      });
    } else {
      callback(list);
    }
  });
}

// Initialize configurations and declarativeNetRequest rules
chrome.runtime.onInstalled.addListener(() => {
  registerNetRequestRules();
  getNormalizedPlatformsConfig(() => {
    console.log('[NiceMD Background] Verified and normalized platforms configuration.');
  });
});

// Always register rules and sanitize stored platforms config on service worker startup
registerNetRequestRules();
getNormalizedPlatformsConfig(() => {});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Save editor URL if sender is EasyMD
  if (sender.tab && sender.tab.url) {
    const urlStr = sender.tab.url;
    try {
      const url = new URL(urlStr);
      if (url.hostname === 'easymd.xiaofucode.com' || url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
        chrome.storage.local.set({ last_editor_url: urlStr });
      }
    } catch {}
  }

  if (message.type === 'PING') {
    const manifestVersion = (chrome.runtime.getManifest && chrome.runtime.getManifest()?.version) || '1.3.0';
    sendResponse({ status: 'PONG', version: manifestVersion, hasEmbeddedApp: true });
    return;
  }

  if (message.type === 'OPEN_EXTENSION_EDITOR') {
    openOrFocusExtensionEditorTab({
      notifyImport: false,
      createNew: Boolean(message.createNew),
    })
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((err) => sendResponse({ success: false, error: err && err.message ? err.message : '无法打开完整工作台' }));
    return true;
  }

  // 1. Get current active config (auto-migrating stale built-in URLs/selectors)
  if (message.type === 'GET_CONFIG') {
    getNormalizedPlatformsConfig((config) => {
      sendResponse({ config });
    });
    return true; // async response
  }

  // 2. Save modified config (sanitizing retired/stale built-in writeUrls)
  if (message.type === 'SAVE_CONFIG') {
    const { list } = normalizePlatformsConfig(message.config);
    chrome.storage.local.set({ platforms_config: list }, () => {
      sendResponse({ success: true });
    });
    return true; // async response
  }

  // 2.5 Fetch external image as Data URL (bypasses page CORS in content-automation.js)
  if (message.type === 'NICEMD_FETCH_IMAGE_DATA_URL' && typeof message.url === 'string') {
    const targetUrl = message.url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      sendResponse({ ok: false, error: 'Unsupported URL scheme' });
      return;
    }
    (async () => {
      try {
        let res = await fetch(targetUrl, { method: 'GET', credentials: 'include', redirect: 'follow' });
        if (!res.ok) {
          res = await fetch(targetUrl, { method: 'GET', credentials: 'omit', redirect: 'follow' });
        }
        if (!res.ok) {
          sendResponse({ ok: false, error: `HTTP ${res.status}` });
          return;
        }
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
        }
        const mime = (res.headers.get('content-type') || 'image/png').split(';')[0].trim() || 'image/png';
        sendResponse({ ok: true, dataUrl: `data:${mime};base64,${btoa(binary)}`, mime });
      } catch (err) {
        sendResponse({ ok: false, error: err && err.message ? err.message : 'Fetch failed' });
      }
    })();
    return true;
  }

  // 2.6 Persist passively captured Facebook / Instagram profile metadata
  if (message.type === 'NICEMD_CACHE_SOCIAL_PROFILE' && message.platform && message.username) {
    const plat = message.platform === 'instagram' ? 'instagram' : 'facebook';
    const key = plat === 'instagram' ? 'nicemd_ig_profile_cache_v1' : 'nicemd_fb_profile_cache_v1';
    const uid = String(message.userId || '').trim();
    if (uid) {
      chrome.storage.local.get([key], (res) => {
        const map = (res && res[key] && typeof res[key] === 'object') ? res[key] : {};
        map[uid] = {
          userId: uid,
          username: String(message.username).trim(),
          avatar: message.avatar || null,
          updatedAt: Date.now()
        };
        chrome.storage.local.set({ [key]: map });
      });
    }
    sendResponse({ ok: true });
    return;
  }

  // 2.7 Self-hosted CMS configurations (WordPress / Typecho / MetaWeblog)
  const CMS_STORAGE_KEY = 'nicemd_cms_configs_v1';
  const ALLOWED_CMS_IDS = new Set(['wordpress', 'typecho', 'metaweblog']);
  const validateSafeHttpUrl = (raw) => {
    const str = String(raw || '').trim();
    if (!str) return null;
    try {
      const parsed = new URL(str);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      return parsed.toString().replace(/\/+$/, '');
    } catch {
      return null;
    }
  };

  if (message.type === 'GET_CMS_CONFIGS') {
    chrome.storage.local.get([CMS_STORAGE_KEY], (res) => {
      const rawMap = (res && res[CMS_STORAGE_KEY] && typeof res[CMS_STORAGE_KEY] === 'object') ? res[CMS_STORAGE_KEY] : {};
      const sanitized = {};
      for (const [id, cfg] of Object.entries(rawMap)) {
        if (!ALLOWED_CMS_IDS.has(id) || !cfg || typeof cfg !== 'object') continue;
        sanitized[id] = {
          url: String(cfg.url || ''),
          username: String(cfg.username || ''),
          endpoint: String(cfg.endpoint || ''),
          hasPassword: Boolean(cfg.password),
          updatedAt: cfg.updatedAt || 0
        };
      }
      sendResponse({ success: true, configs: sanitized });
    });
    return true;
  }

  if (message.type === 'SAVE_CMS_CONFIG') {
    const { platform, url, username, password, endpoint } = message.payload || {};
    if (!ALLOWED_CMS_IDS.has(platform)) {
      sendResponse({ success: false, error: '不支持的自建站类型' });
      return;
    }
    const cleanUrl = validateSafeHttpUrl(url);
    if (!cleanUrl) {
      sendResponse({ success: false, error: '请输入合法的站点地址（仅支持 http:// 或 https://，且不可包含内嵌账号密码）' });
      return;
    }
    let cleanEndpoint = '';
    if (endpoint && String(endpoint).trim()) {
      const ep = validateSafeHttpUrl(endpoint);
      if (!ep) {
        sendResponse({ success: false, error: '自定义 XML-RPC 接口地址格式无效' });
        return;
      }
      cleanEndpoint = ep;
    }
    const cleanUser = String(username || '').trim();
    if (!cleanUser) {
      sendResponse({ success: false, error: '请输入登录用户名' });
      return;
    }
    chrome.storage.local.get([CMS_STORAGE_KEY], (res) => {
      const map = (res && res[CMS_STORAGE_KEY] && typeof res[CMS_STORAGE_KEY] === 'object') ? { ...res[CMS_STORAGE_KEY] } : {};
      const existing = map[platform] || {};
      const finalPassword = (password !== undefined && password !== null && String(password) !== '')
        ? String(password)
        : String(existing.password || '');
      if (!finalPassword) {
        sendResponse({ success: false, error: '请输入登录密码或应用密码' });
        return;
      }
      map[platform] = {
        url: cleanUrl,
        username: cleanUser,
        password: finalPassword,
        endpoint: cleanEndpoint,
        updatedAt: Date.now()
      };
      chrome.storage.local.set({ [CMS_STORAGE_KEY]: map }, () => {
        let host = cleanUrl;
        try { host = new URL(cleanUrl).hostname; } catch {}
        sendResponse({
          success: true,
          config: {
            url: cleanUrl,
            username: cleanUser,
            endpoint: cleanEndpoint,
            hasPassword: true,
            updatedAt: map[platform].updatedAt
          },
          authInfo: {
            loggedIn: true,
            userId: cleanUser,
            username: `${cleanUser} @ ${host}`,
            siteUrl: cleanUrl
          }
        });
      });
    });
    return true;
  }

  if (message.type === 'DELETE_CMS_CONFIG') {
    const platform = message.platform;
    if (!ALLOWED_CMS_IDS.has(platform)) {
      sendResponse({ success: false, error: '不支持的自建站类型' });
      return;
    }
    chrome.storage.local.get([CMS_STORAGE_KEY], (res) => {
      const map = (res && res[CMS_STORAGE_KEY] && typeof res[CMS_STORAGE_KEY] === 'object') ? { ...res[CMS_STORAGE_KEY] } : {};
      delete map[platform];
      chrome.storage.local.set({ [CMS_STORAGE_KEY]: map }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }

  if (message.type === 'TEST_CMS_CONNECTION') {
    const { platform, url, username, password, endpoint } = message.payload || {};
    if (!ALLOWED_CMS_IDS.has(platform)) {
      sendResponse({ success: false, error: '不支持的自建站类型' });
      return;
    }
    const cleanUrl = validateSafeHttpUrl(url);
    if (!cleanUrl) {
      sendResponse({ success: false, error: '请输入合法的站点地址（仅支持 http:// 或 https://）' });
      return;
    }
    if (endpoint && String(endpoint).trim() && !validateSafeHttpUrl(endpoint)) {
      sendResponse({ success: false, error: '自定义 XML-RPC 接口地址格式无效' });
      return;
    }
    (async () => {
      try {
        const adapter = self.publishAdapters ? self.publishAdapters[platform] : null;
        if (!adapter || typeof adapter.testConnection !== 'function') {
          sendResponse({ success: false, error: '未找到自建站连接适配器' });
          return;
        }
        let resolvedPassword = String(password || '');
        if (!resolvedPassword) {
          const saved = await new Promise((resolve) => chrome.storage.local.get([CMS_STORAGE_KEY], (r) => resolve(r?.[CMS_STORAGE_KEY]?.[platform])));
          resolvedPassword = String(saved?.password || '');
        }
        if (!String(username || '').trim() || !resolvedPassword) {
          sendResponse({ success: false, error: '请填写用户名和密码后再测试连接' });
          return;
        }
        const testResult = await adapter.testConnection({
          url: cleanUrl,
          username: String(username).trim(),
          password: resolvedPassword,
          endpoint: String(endpoint || '').trim()
        });
        sendResponse({ success: !!testResult?.success, blogName: testResult?.blogName || '', error: testResult?.error || '' });
      } catch (err) {
        sendResponse({ success: false, error: err && err.message ? err.message : '连接测试失败' });
      }
    })();
    return true;
  }

  // 3. Launch publishing flow
  if (message.type === 'LAUNCH_PUBLISH') {
    const { platform, title, markdown, html, cover, isScheduled, scheduledTime, isOriginal, cmsCredentials } = message.payload;
    
    getNormalizedPlatformsConfig((configList) => {
      const targetPlatform = configList.find(p => p.id === platform);
      const adapter = self.publishAdapters ? self.publishAdapters[platform] : null;
      const isWechat = platform === 'wechat' || platform === 'weixin';
      const silentEnabled = targetPlatform ? targetPlatform.silentEnabled !== false : true;
      
      if (adapter && silentEnabled) {
        adapter.publish({ title, markdown, html, cover, isScheduled, scheduledTime, isOriginal, cmsCredentials }).then((result) => {
          if (result.localOnly) {
            sendResponse({ success: true, localOnly: true });
          } else if (result.requiresTabFill && result.postUrl) {
            // Tab-assisted platform: save payload and open editor tab so content-automation.js injects immediately
            chrome.storage.local.set({
              [`pending_publish_${platform}`]: {
                title,
                markdown: result.markdown || markdown,
                html: result.html || html,
                cover: result.cover !== undefined ? result.cover : cover,
                timestamp: Date.now()
              }
            }, () => {
              chrome.tabs.create({ url: result.postUrl }, (tab) => {
                sendResponse({
                  success: true,
                  postUrl: result.postUrl,
                  postId: result.postId,
                  tabId: tab ? tab.id : null,
                  tabOpened: true,
                  requiresTabFill: true
                });
              });
            });
          } else {
            // Direct API draft saved: store payload as backup and return server draft URL
            chrome.storage.local.set({
              [`pending_publish_${platform}`]: {
                title,
                markdown: result.markdown || markdown,
                html: result.html || html,
                cover: result.cover !== undefined ? result.cover : cover,
                timestamp: Date.now()
              }
            }, () => {
              sendResponse({ success: true, postUrl: result.postUrl, postId: result.postId });
            });
          }
        }).catch((err) => {
          console.warn(`[NiceMD Background] Background API publish failed for ${platform}, falling back to tab automation:`, err.message);
          if (isWechat && adapter.getWechatParams) {
            adapter.getWechatParams().then((params) => {
              const dynamicUrl = `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&lang=zh_CN&token=${params.token}`;
              fallbackToTabPublishWithUrl(dynamicUrl, platform, title, markdown, html, cover, sendResponse);
            }).catch(() => {
              fallbackToTabPublishWithUrl('https://mp.weixin.qq.com/', platform, title, markdown, html, cover, sendResponse);
            });
          } else {
            fallbackToTabPublish(platform, title, markdown, html, cover, sendResponse);
          }
        });
      } else {
        if (isWechat && adapter && adapter.getWechatParams) {
          adapter.getWechatParams().then((params) => {
            const dynamicUrl = `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&lang=zh_CN&token=${params.token}`;
            fallbackToTabPublishWithUrl(dynamicUrl, platform, title, markdown, html, cover, sendResponse);
          }).catch(() => {
            fallbackToTabPublishWithUrl('https://mp.weixin.qq.com/', platform, title, markdown, html, cover, sendResponse);
          });
        } else {
          fallbackToTabPublish(platform, title, markdown, html, cover, sendResponse);
        }
      }
    });
    return true; // async response
  }

  // 4. Check login status of platforms (Bounded concurrency + Progressive streaming + Timeout guard)
  if (message.type === 'CHECK_LOGINS') {
    const platforms = Array.isArray(message.platforms) ? message.platforms : [];
    const requestId = message.requestId || Date.now();
    const force = !!message.force;
    const tabId = sender && sender.tab ? sender.tab.id : null;
    const cookieStoreId = sender && sender.tab ? sender.tab.cookieStoreId : undefined;
    const total = platforms.length;
    const CONCURRENCY = 6;
    const statuses = {};
    let completed = 0;
    let nextIndex = 0;

    const runWorker = async () => {
      while (nextIndex < total) {
        const currentIdx = nextIndex++;
        const p = platforms[currentIdx];
        if (!p || !p.id) continue;

        const perPlatformTimeout = (p.id === 'wechat' || p.id === 'weixin') ? 8500 : 6000;
        let authInfo;
        try {
          authInfo = await checkLoginStatusWithTimeout(p.id, p.writeUrl, {
            timeoutMs: perPlatformTimeout,
            force,
            cookieStoreId
          });
        } catch (err) {
          authInfo = { loggedIn: false, error: err?.message || 'check failed' };
        }

        statuses[p.id] = authInfo;
        completed++;

        // Stream individual platform result immediately to editor tab
        if (tabId != null) {
          try {
            chrome.tabs.sendMessage(tabId, {
              type: 'LOGIN_CHECK_PROGRESS',
              requestId,
              id: p.id,
              authInfo,
              completed,
              total
            }, () => {
              if (chrome.runtime.lastError) {
                // Tab may have closed or navigated; ignore
              }
            });
          } catch (e) {}
        }
      }
    };

    const workerCount = Math.min(CONCURRENCY, Math.max(1, total));
    Promise.all(Array.from({ length: workerCount }, () => runWorker()))
      .then(() => {
        sendResponse({ statuses, requestId });
      })
      .catch((err) => {
        console.error('[NiceMD Background] Check logins failed:', err);
        sendResponse({ statuses, requestId });
      });
    return true; // async response
  }

  // 5. Open new tab directly from extension scope
  if (message.type === 'OPEN_TAB') {
    chrome.tabs.create({ url: message.url });
    sendResponse({ success: true });
    return;
  }

  // 6. Fetch external URL to bypass CORS for editor
  if (message.type === 'FETCH_URL') {
    fetch(message.url)
      .then(async (response) => {
        const html = await response.text();
        sendResponse({ success: true, html, finalUrl: response.url });
      })
      .catch((err) => {
        console.warn('[NiceMD Background] FETCH_URL failed:', err.message);
        sendResponse({ success: false, error: err.message });
      });
    return true; // async response
  }

  // 6b. Fetch remote image binary via browser extension (bypasses CORS / WeChat hotlink)
  if (message.type === 'FETCH_IMAGE') {
    (async () => {
      try {
        const parsed = new URL(message.url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          sendResponse({ success: false, error: 'Unsupported image protocol' });
          return;
        }
        const response = await fetch(parsed.href, { credentials: 'omit' });
        if (!response.ok) {
          sendResponse({ success: false, error: `HTTP ${response.status}` });
          return;
        }
        const contentType = (response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
        const buf = await response.arrayBuffer();
        if (buf.byteLength > 15 * 1024 * 1024) {
          sendResponse({ success: false, error: 'Image too large (>15MB)' });
          return;
        }
        const bytes = new Uint8Array(buf);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        sendResponse({
          success: true,
          base64: btoa(binary),
          contentType,
          finalUrl: response.url || parsed.href,
        });
      } catch (err) {
        console.warn('[NiceMD Background] FETCH_IMAGE failed:', err.message);
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  // 7. Save extracted article and open full-size EasyMD workspace (embedded extension app first)
  if (message.type === 'EXTRACTED_ARTICLE_IMPORT') {
    const { title, markdown, html, sourceUrl, target } = message.payload || {};
    chrome.storage.local.set({
      pending_import_article: {
        title,
        markdown,
        html,
        sourceUrl,
        timestamp: Date.now()
      }
    }, async () => {
      try {
        if (target === 'web') {
          const tab = await findNiceMDTab();
          if (tab) {
            chrome.tabs.update(tab.id, { active: true });
            chrome.windows.update(tab.windowId, { focused: true });
            chrome.tabs.sendMessage(tab.id, { type: 'IMPORT_NOTIFICATION' }, () => {
              if (chrome.runtime.lastError) {
                // tab might not be listening yet, ignore
              }
            });
          } else {
            chrome.tabs.create({ url: 'https://easymd.xiaofucode.com/' });
          }
          sendResponse({ success: true, mode: 'web' });
          return;
        }

        const result = await openOrFocusExtensionEditorTab({ notifyImport: true });
        sendResponse({ success: true, ...result });
      } catch (err) {
        sendResponse({ success: false, error: err && err.message ? err.message : '打开编辑器失败' });
      }
    });
    return true; // async response
  }

  // 8. Retrieve pending article import for editor
  if (message.type === 'GET_PENDING_IMPORT') {
    chrome.storage.local.get(['pending_import_article'], (res) => {
      if (res.pending_import_article) {
        sendResponse({ success: true, article: res.pending_import_article });
        chrome.storage.local.remove('pending_import_article');
      } else {
        sendResponse({ success: false });
      }
    });
    return true; // async response
  }

  // 9. TiDB Cloud Serverless Fetch (Bypass browser CORS restrictions)
  if (message.type === 'TIDB_FETCH') {
    (async () => {
      try {
        const { url, options = {} } = message;
        const resp = await fetch(url, options);
        const headers = {};
        resp.headers.forEach((v, k) => { headers[k] = v; });
        const text = await resp.text();
        sendResponse({
          success: resp.ok,
          status: resp.status,
          statusText: resp.statusText,
          headers,
          data: text
        });
      } catch (err) {
        sendResponse({
          success: false,
          status: 500,
          error: err.message || 'TiDB Background Fetch Error'
        });
      }
    })();
    return true; // async response
  }
});

async function hasEmbeddedExtensionApp() {
  try {
    const appUrl = chrome.runtime.getURL('app/index.html');
    const resp = await fetch(appUrl);
    return resp.ok;
  } catch {
    return false;
  }
}

async function openOrFocusExtensionEditorTab({ notifyImport = false, createNew = false } = {}) {
  const appBaseUrl = chrome.runtime.getURL('app/index.html');
  const embeddedAvailable = await hasEmbeddedExtensionApp();

  if (embeddedAvailable) {
    const tabs = await chrome.tabs.query({});
    const existingTab = tabs.find((t) => typeof t.url === 'string' && t.url.startsWith(appBaseUrl));
    if (existingTab && existingTab.id) {
      await chrome.tabs.update(existingTab.id, { active: true });
      if (existingTab.windowId) {
        await chrome.windows.update(existingTab.windowId, { focused: true });
      }
      if (notifyImport) {
        chrome.tabs.sendMessage(existingTab.id, { type: 'IMPORT_NOTIFICATION' }, () => {
          if (chrome.runtime.lastError) {
            // Embedded workspace also checks pending import on focus/visibility
          }
        });
      }
      return { mode: 'extension', tabId: existingTab.id, reused: true };
    }

    const targetUrl = createNew ? `${appBaseUrl}?source=extension&new=1` : `${appBaseUrl}?source=extension`;
    const created = await chrome.tabs.create({ url: targetUrl });
    return { mode: 'extension', tabId: created ? created.id : null, reused: false };
  }

  // Fallback when running unpacked extension without built embedded app/
  const webTab = await findNiceMDTab();
  if (webTab && webTab.id) {
    await chrome.tabs.update(webTab.id, { active: true });
    if (webTab.windowId) {
      await chrome.windows.update(webTab.windowId, { focused: true });
    }
    if (notifyImport) {
      chrome.tabs.sendMessage(webTab.id, { type: 'IMPORT_NOTIFICATION' }, () => {
        if (chrome.runtime.lastError) {
          // ignore
        }
      });
    }
    return { mode: 'web', tabId: webTab.id, reused: true };
  }

  const created = await chrome.tabs.create({ url: 'https://easymd.xiaofucode.com/' });
  return { mode: 'web', tabId: created ? created.id : null, reused: false };
}

// Helper to query open EasyMD editor tabs (prefers https://easymd.xiaofucode.com/)
async function findNiceMDTab() {
  const tabs = await chrome.tabs.query({});
  const prodTab = tabs.find(t => {
    try {
      return new URL(t.url).hostname === 'easymd.xiaofucode.com';
    } catch {
      return false;
    }
  });
  if (prodTab) return prodTab;

  return tabs.find(t => {
    try {
      const url = new URL(t.url);
      return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  });
}

// Listen to browser toolbar action click to trigger extraction on active tab
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_EXTRACTION' }, (response) => {
    if (chrome.runtime.lastError) {
      console.warn('[NiceMD Background] Active tab not listening for TRIGGER_EXTRACTION:', chrome.runtime.lastError.message);
    }
  });
});

// Dynamic session rule registration for CSRF/Origin/Referer spoofing
async function registerNetRequestRules() {
  const rules = [
    {
      id: 1,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://baijiahao.baidu.com' },
          { header: 'Referer', operation: 'set', value: 'https://baijiahao.baidu.com/' }
        ]
      },
      condition: {
        urlFilter: '||baijiahao.baidu.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 2,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://member.bilibili.com' },
          { header: 'Referer', operation: 'set', value: 'https://member.bilibili.com/' }
        ]
      },
      condition: {
        urlFilter: '||api.bilibili.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 3,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://i.cnblogs.com' },
          { header: 'Referer', operation: 'set', value: 'https://i.cnblogs.com/' }
        ]
      },
      condition: {
        urlFilter: '||i.cnblogs.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 4,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://blog.51cto.com' },
          { header: 'Referer', operation: 'set', value: 'https://blog.51cto.com/' }
        ]
      },
      condition: {
        urlFilter: '||blog.51cto.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 5,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://www.douban.com/' }
        ]
      },
      condition: {
        urlFilter: '||douban.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 6,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.eastmoney.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.eastmoney.com/' }
        ]
      },
      condition: {
        urlFilter: '||caifuhaoapi.eastmoney.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 7,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.imooc.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.imooc.com/article/' }
        ]
      },
      condition: {
        urlFilter: '||www.imooc.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 8,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://my.oschina.net' },
          { header: 'Referer', operation: 'set', value: 'https://my.oschina.net/' }
        ]
      },
      condition: {
        urlFilter: '||apiv1.oschina.net',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 9,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://segmentfault.com' },
          { header: 'Referer', operation: 'set', value: 'https://segmentfault.com/' }
        ]
      },
      condition: {
        urlFilter: '||segmentfault.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 10,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.sohu.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.sohu.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.sohu.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 11,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://card.weibo.com' },
          { header: 'Referer', operation: 'set', value: 'https://card.weibo.com/article/v5/editor' }
        ]
      },
      condition: {
        urlFilter: '||card.weibo.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 12,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.weixin.qq.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.weixin.qq.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.weixin.qq.com/cgi-bin/filetransfer',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 20,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.weixin.qq.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.weixin.qq.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.weixin.qq.com/cgi-bin/operate_appmsg',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 13,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'X-Requested-With', operation: 'set', value: 'XMLHttpRequest' }
        ]
      },
      condition: {
        urlFilter: '||woshipm.com/api2',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 14,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.xueqiu.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.xueqiu.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.xueqiu.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 15,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.yuque.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.yuque.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.yuque.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 16,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://juejin.cn' },
          { header: 'Referer', operation: 'set', value: 'https://juejin.cn/' }
        ]
      },
      condition: {
        urlFilter: '||api.juejin.cn',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 17,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://editor.csdn.net' },
          { header: 'Referer', operation: 'set', value: 'https://editor.csdn.net/' }
        ]
      },
      condition: {
        urlFilter: '||bizapi.csdn.net',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 18,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://editor.csdn.net' },
          { header: 'Referer', operation: 'set', value: 'https://editor.csdn.net/' }
        ]
      },
      condition: {
        urlFilter: '||imgservice.csdn.net',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 19,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://editor.csdn.net' },
          { header: 'Referer', operation: 'set', value: 'https://editor.csdn.net/' }
        ]
      },
      condition: {
        urlFilter: 'obs.cn-north-4.myhuaweicloud.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 21,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://segmentfault.com' },
          { header: 'Referer', operation: 'set', value: 'https://segmentfault.com/' }
        ]
      },
      condition: {
        urlFilter: '||segmentfault.com/gateway',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 22,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://zhuanlan.zhihu.com' },
          { header: 'Referer', operation: 'set', value: 'https://zhuanlan.zhihu.com/' }
        ]
      },
      condition: {
        urlFilter: '||api.zhihu.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 23,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://zhuanlan.zhihu.com' },
          { header: 'Referer', operation: 'set', value: 'https://zhuanlan.zhihu.com/' }
        ]
      },
      condition: {
        urlFilter: '||zhihu-pics-upload.zhimg.com',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 24,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://zhuanlan.zhihu.com' },
          { header: 'Referer', operation: 'set', value: 'https://zhuanlan.zhihu.com/' }
        ]
      },
      condition: {
        urlFilter: '||zhuanlan.zhihu.com/api',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 26,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://developer.aliyun.com' },
          { header: 'Referer', operation: 'set', value: 'https://developer.aliyun.com/article/new' }
        ]
      },
      condition: {
        urlFilter: '||developer.aliyun.com/developer/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 27,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://cloud.tencent.com' },
          { header: 'Referer', operation: 'set', value: 'https://cloud.tencent.com/developer/article/write-new' }
        ]
      },
      condition: {
        urlFilter: '||cloud.tencent.com/developer/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 28,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://creator.xiaohongshu.com' },
          { header: 'Referer', operation: 'set', value: 'https://creator.xiaohongshu.com/' }
        ]
      },
      condition: {
        urlFilter: '||creator.xiaohongshu.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 29,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.xiaohongshu.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.xiaohongshu.com/' }
        ]
      },
      condition: {
        urlFilter: '||edith.xiaohongshu.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 30,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://mp.weixin.qq.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.weixin.qq.com/cgi-bin/home',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 31,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://leetcode.cn' },
          { header: 'Referer', operation: 'set', value: 'https://leetcode.cn/' }
        ]
      },
      condition: {
        urlFilter: '||leetcode.cn/graphql',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 32,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.xiaohongshu.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.xiaohongshu.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.xiaohongshu.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 33,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.toutiao.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.toutiao.com/profile_v4/index' }
        ]
      },
      condition: {
        urlFilter: '||mp.toutiao.com/mp/agw/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 34,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.toutiao.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.toutiao.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.toutiao.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 35,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.jianshu.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.jianshu.com/writer' }
        ]
      },
      condition: {
        urlFilter: '||www.jianshu.com/author/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 50,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.jianshu.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.jianshu.com/writer' }
        ]
      },
      condition: {
        urlFilter: '||www.jianshu.com/upload_images/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 36,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.163.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.163.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.163.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 37,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://xie.infoq.cn' },
          { header: 'Referer', operation: 'set', value: 'https://xie.infoq.cn/' }
        ]
      },
      condition: {
        urlFilter: '||xie.infoq.cn/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 38,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://creator.douyin.com' },
          { header: 'Referer', operation: 'set', value: 'https://creator.douyin.com/' }
        ]
      },
      condition: {
        urlFilter: '||creator.douyin.com/web/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 39,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.douyin.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.douyin.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.douyin.com/aweme/v1/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 41,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://om.qq.com' },
          { header: 'Referer', operation: 'set', value: 'https://om.qq.com/' }
        ]
      },
      condition: {
        urlFilter: '||om.qq.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 42,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://sspai.com' },
          { header: 'Referer', operation: 'set', value: 'https://sspai.com/write' }
        ]
      },
      condition: {
        urlFilter: '||sspai.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 43,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://www.smzdm.com/' }
        ]
      },
      condition: {
        urlFilter: '||zhiyou.smzdm.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 52,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://post.smzdm.com' },
          { header: 'Referer', operation: 'set', value: 'https://post.smzdm.com/' }
        ]
      },
      condition: {
        urlFilter: '||post.smzdm.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 44,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.instagram.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.instagram.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.instagram.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 45,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://x.com' },
          { header: 'Referer', operation: 'set', value: 'https://x.com/' }
        ]
      },
      condition: {
        urlFilter: '||x.com/i/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 46,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://substack.com' },
          { header: 'Referer', operation: 'set', value: 'https://substack.com/' }
        ]
      },
      condition: {
        urlFilter: '||substack.com/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 47,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://x.com' },
          { header: 'Referer', operation: 'set', value: 'https://x.com/' }
        ]
      },
      condition: {
        urlFilter: '||api.x.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 48,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.facebook.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.facebook.com/' }
        ]
      },
      condition: {
        urlFilter: '||www.facebook.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 49,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mbasic.facebook.com' },
          { header: 'Referer', operation: 'set', value: 'https://mbasic.facebook.com/' }
        ]
      },
      condition: {
        urlFilter: '||mbasic.facebook.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 51,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.eastmoney.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.eastmoney.com/' }
        ]
      },
      condition: {
        urlFilter: '||gbapi.eastmoney.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 53,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.douban.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.douban.com/note/create' }
        ]
      },
      condition: {
        urlFilter: '||www.douban.com/j/note/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 54,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.douban.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.douban.com/topic/create?subtype=note' }
        ]
      },
      condition: {
        urlFilter: '||m.douban.com/rexxar/api/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 55,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.eastmoney.com' },
          { header: 'Referer', operation: 'set', value: 'https://mp.eastmoney.com/' }
        ]
      },
      condition: {
        urlFilter: '||emfront.eastmoney.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 56,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://weibo.com' },
          { header: 'Referer', operation: 'set', value: 'https://weibo.com/' }
        ]
      },
      condition: {
        urlFilter: '||picupload.weibo.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 57,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.woshipm.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.woshipm.com/writing' },
          { header: 'X-Requested-With', operation: 'set', value: 'XMLHttpRequest' }
        ]
      },
      condition: {
        urlFilter: '||woshipm.com/wp-admin/admin-ajax.php',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 58,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.woshipm.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.woshipm.com/writing' }
        ]
      },
      condition: {
        urlFilter: '||woshipm.com/tensorflow/upyun/upload',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 59,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://mp.dayu.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.dayu.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 60,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://mp.yidianzixun.com/' }
        ]
      },
      condition: {
        urlFilter: '||mp.yidianzixun.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 61,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://mp.focus.cn/' }
        ]
      },
      condition: {
        urlFilter: '||mp.focus.cn/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 62,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://www.douban.com' },
          { header: 'Referer', operation: 'set', value: 'https://www.douban.com/topic/create?subtype=note' }
        ]
      },
      condition: {
        urlFilter: '||upload.douban.com/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 63,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Origin', operation: 'set', value: 'https://mp.focus.cn' },
          { header: 'Referer', operation: 'set', value: 'https://mp.focus.cn/' }
        ]
      },
      condition: {
        urlFilter: '||mp-fe-pc.focus.cn/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 64,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://login.focus.cn/' }
        ]
      },
      condition: {
        urlFilter: '||login.focus.cn/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    },
    {
      id: 65,
      priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'Referer', operation: 'set', value: 'https://u.focus.cn/' }
        ]
      },
      condition: {
        urlFilter: '||u.focus.cn/',
        resourceTypes: ['xmlhttprequest', 'other']
      }
    }
  ];

  // Serialize concurrent startup + onInstalled calls so Chrome never sees overlapping rule updates
  if (registerNetRequestRules._inFlight) {
    return registerNetRequestRules._inFlight;
  }

  registerNetRequestRules._inFlight = (async () => {
    try {
      const existingRules = await chrome.declarativeNetRequest.getSessionRules().catch(() => []);
      const removeSet = new Set(rules.map(r => r.id));
      for (const r of existingRules) {
        if (r && typeof r.id === 'number') removeSet.add(r.id);
      }
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: Array.from(removeSet),
        addRules: rules
      });
      console.log('[NiceMD Background] Registered declarativeNetRequest session rules.');
    } catch (err) {
      console.error('[NiceMD Background] Failed to register session rules:', err.message);
    } finally {
      registerNetRequestRules._inFlight = null;
    }
  })();

  return registerNetRequestRules._inFlight;
}

// Helper to generate HMAC-SHA256 Base64 signature in Service Worker context
async function hmacSHA256Base64(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(message)
  );
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

// Cookie reader helper using chrome.cookies API
function getCookieValue(url, name) {
  return new Promise((resolve) => {
    if (!chrome.cookies) {
      resolve(null);
      return;
    }
    chrome.cookies.get({ url, name }, (cookie) => {
      if (chrome.runtime.lastError) {
        console.warn(`[NiceMD Cookie] Failed to read ${name}:`, chrome.runtime.lastError.message);
        resolve(null);
      } else {
        resolve(cookie ? cookie.value : null);
      }
    });
  });
}

// Root domains used for <1ms zero-cookie fast-path before issuing HTTP requests
const PLATFORM_COOKIE_DOMAINS = {
  wechat: ['qq.com'],
  weixin: ['qq.com'],
  zhihu: ['zhihu.com'],
  juejin: ['juejin.cn'],
  csdn: ['csdn.net'],
  baijiahao: ['baidu.com'],
  bilibili: ['bilibili.com'],
  xiaohongshu: ['xiaohongshu.com'],
  xhs: ['xiaohongshu.com'],
  cnblogs: ['cnblogs.com'],
  weibo: ['weibo.com'],
  yuque: ['yuque.com'],
  jianshu: ['jianshu.com'],
  segmentfault: ['segmentfault.com'],
  oschina: ['oschina.net'],
  toutiao: ['toutiao.com'],
  douban: ['douban.com'],
  imooc: ['imooc.com'],
  netease: ['163.com'],
  '51cto': ['51cto.com'],
  twitter: ['x.com', 'twitter.com'],
  sohu: ['sohu.com'],
  xueqiu: ['xueqiu.com'],
  eastmoney: ['eastmoney.com'],
  woshipm: ['woshipm.com'],
  infoq: ['infoq.cn'],
  tencentcloud: ['tencent.com'],
  nowcoder: ['nowcoder.com'],
  aliyun: ['aliyun.com'],
  leetcode: ['leetcode.cn'],
  douyin: ['douyin.com'],
  om: ['om.qq.com', 'qq.com'],
  sspai: ['sspai.com'],
  smzdm: ['smzdm.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com'],
  medium: ['medium.com'],
  devto: ['dev.to'],
  substack: ['substack.com'],
  dayu: ['dayu.com', 'uc.cn'],
  yidian: ['yidianzixun.com'],
  sohufocus: ['focus.cn', 'sohu.com'],
  wordpress: [],
  typecho: [],
  metaweblog: []
};

function getCookiesSafe(details) {
  return new Promise((resolve) => {
    if (!chrome.cookies || !chrome.cookies.getAll) {
      resolve(null);
      return;
    }
    try {
      chrome.cookies.getAll(details, (cookies) => {
        if (chrome.runtime.lastError) {
          resolve(null);
        } else {
          resolve(Array.isArray(cookies) ? cookies : []);
        }
      });
    } catch (e) {
      resolve(null);
    }
  });
}

async function hasAnyPlatformCookies(platformId, writeUrl, cookieStoreId) {
  // Never fast-skip WeChat or self-hosted CMS channels (CMS reads local site configs, not cookies)
  if (platformId === 'wechat' || platformId === 'weixin' || platformId === 'wordpress' || platformId === 'typecho' || platformId === 'metaweblog') return true;
  const domains = PLATFORM_COOKIE_DOMAINS[platformId];
  if (!domains || domains.length === 0 || !chrome.cookies || !chrome.cookies.getAll) return true;
  try {
    const queries = domains.map((domain) => {
      const q = { domain };
      if (cookieStoreId) q.storeId = cookieStoreId;
      return getCookiesSafe(q);
    });
    if (writeUrl && /^https?:\/\//i.test(writeUrl)) {
      const uq = { url: writeUrl };
      if (cookieStoreId) uq.storeId = cookieStoreId;
      queries.push(getCookiesSafe(uq));
    }
    const results = await Promise.all(queries);
    // If any query failed (returned null), don't fast-skip
    if (results.some((r) => r === null)) return true;
    return results.some((list) => Array.isArray(list) && list.length > 0);
  } catch (e) {
    return true;
  }
}

async function checkLoginStatusWithTimeout(platformId, writeUrl, options = 6000) {
  const opts = typeof options === 'number'
    ? { timeoutMs: options, force: false, cookieStoreId: undefined }
    : { timeoutMs: 6000, force: false, cookieStoreId: undefined, ...options };

  if (platformId === 'zip-download') {
    return { loggedIn: true, username: '本地下载', avatar: null };
  }

  // Fast-path (<1ms): only skip on non-forced checks when browser truly has zero cookies for the domain
  if (!opts.force) {
    const hasCookies = await hasAnyPlatformCookies(platformId, writeUrl, opts.cookieStoreId);
    if (!hasCookies) {
      return { loggedIn: false, fastSkipped: true };
    }
  }

  let timerId = null;
  try {
    return await Promise.race([
      checkLoginStatus(platformId, writeUrl, opts.cookieStoreId),
      new Promise((resolve) => {
        timerId = setTimeout(() => {
          resolve({ loggedIn: false, timedOut: true });
        }, opts.timeoutMs);
      })
    ]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

// Main logic to check login status of different platforms
async function checkLoginStatus(platformId, writeUrl, cookieStoreId) {
  try {
    if (platformId === 'zip-download') {
      return { loggedIn: true, username: '本地下载', avatar: null };
    }

    if (platformId === 'csdn') {
      const nonce = crypto.randomUUID();
      const key = '203803574';
      const secret = '9znpamsyl2c7cdrr9sas0le9vbc3r6ba';
      const path = '/blog-console-api/v3/editor/getBaseInfo';
      const stringToSign = `GET\n*/*\n\n\n\nx-ca-key:${key}\nx-ca-nonce:${nonce}\n${path}`;
      const signature = await hmacSHA256Base64(secret, stringToSign);

      const response = await fetch('https://bizapi.csdn.net/blog-console-api/v3/editor/getBaseInfo', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'accept': '*/*',
          'x-ca-key': key,
          'x-ca-nonce': nonce,
          'x-ca-signature': signature,
          'x-ca-signature-headers': 'x-ca-key,x-ca-nonce'
        }
      });
      const json = await response.json();
      if (json.code === 200 && json.data && json.data.name) {
        return {
          loggedIn: true,
          userId: json.data.name,
          username: json.data.nickname || json.data.name,
          avatar: json.data.avatar
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'eastmoney') {
      const nowSec = Date.now() / 1000;
      const emCookies = await getCookiesSafe(
        cookieStoreId ? { domain: 'eastmoney.com', storeId: cookieStoreId } : { domain: 'eastmoney.com' }
      ) || [];
      const activeEm = emCookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
      const ct = await getCookieValue('https://mp.eastmoney.com', 'ct')
        || await getCookieValue('https://www.eastmoney.com', 'ct')
        || activeEm.find(c => c.name === 'ct')?.value;
      const ut = await getCookieValue('https://mp.eastmoney.com', 'ut')
        || await getCookieValue('https://www.eastmoney.com', 'ut')
        || activeEm.find(c => c.name === 'ut')?.value;
      if (!ct || !ut) {
        return { loggedIn: false };
      }
      // 1. Primary: 财富号创作者信息 (live schema uses relatedUid / nickName)
      try {
        const response = await fetch(`https://caifuhaoapi.eastmoney.com/api/v2/getauthorinfo?platform=&ctoken=${encodeURIComponent(ct)}&utoken=${encodeURIComponent(ut)}`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store'
        });
        const json = await response.json().catch(() => null);
        if (json && (json.Success === 1 || json.Success === true) && json.Result && typeof json.Result === 'object') {
          const r = json.Result;
          const uid = r.relatedUid || r.accountId || r.uid || r.userId || r.id || r.authorId || r.cfhId;
          const nick = r.nickName || r.accountName || r.nickname || r.name || r.authorName || '';
          if (uid || nick) {
            const resolvedUid = String(uid || nick);
            const avatar = r.portrait || r.avatar || r.headImg || r.faceUrl
              || (uid ? `https://avator.eastmoney.com/qface/${uid}/360` : null);
            return {
              loggedIn: true,
              userId: resolvedUid,
              username: nick || '东方财富创作者',
              avatar
            };
          }
        }
      } catch (e) {}

      // 2. Fallback: 东方财富 / 股吧通用用户信息接口 (works even before 财富号 profile activation)
      try {
        const gbRes = await fetch(`https://gbapi.eastmoney.com/userinfo/api/user/UserInfo4jsonp?deviceid=100&version=100&plat=web&product=CFH&ctoken=${encodeURIComponent(ct)}&utoken=${encodeURIComponent(ut)}&callback=cb`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store'
        });
        if (gbRes.ok) {
          const raw = await gbRes.text();
          const match = raw.match(/^\s*[a-zA-Z0-9_$]+\s*\(([\s\S]*?)\)\s*;?\s*$/);
          const gbJson = JSON.parse(match ? match[1] : raw);
          if (gbJson && (gbJson.rc === 1 || gbJson.rc === '1' || gbJson.rc === true) && gbJson.user_id) {
            const uid = String(gbJson.user_id);
            return {
              loggedIn: true,
              userId: uid,
              username: gbJson.user_nickname || gbJson.user_name || '东方财富创作者',
              avatar: `https://avator.eastmoney.com/qface/${uid}/360`
            };
          }
        }
      } catch (e) {}

      return { loggedIn: false };
    }

    if (platformId === 'yuque') {
      const nowSec = Date.now() / 1000;
      const yqCookies = await getCookiesSafe(
        cookieStoreId ? { domain: 'yuque.com', storeId: cookieStoreId } : { domain: 'yuque.com' }
      ) || [];
      const ctoken = yqCookies.find(c => c && c.name === 'yuque_ctoken' && c.value && (!c.expirationDate || c.expirationDate > nowSec))?.value
        || await getCookieValue('https://www.yuque.com', 'yuque_ctoken');
      if (!ctoken) {
        return { loggedIn: false };
      }
      // 1. Primary authoritative user endpoint (works even for fresh accounts with 0 books)
      try {
        const mineRes = await fetch('https://www.yuque.com/api/mine', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'x-csrf-token': ctoken, 'accept': 'application/json' }
        });
        if (mineRes.ok) {
          const mineJson = await mineRes.json().catch(() => null);
          const u = mineJson?.data;
          if (u && (u.id || u.login)) {
            return {
              loggedIn: true,
              userId: String(u.id || u.login),
              username: u.name || u.login || '语雀创作者',
              avatar: u.avatar_url || null
            };
          }
        }
      } catch (e) {}

      // 2. Fallback to common_used
      const response = await fetch('https://www.yuque.com/api/mine/common_used', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'x-csrf-token': ctoken
        }
      });
      const json = await response.json().catch(() => null);
      if (json && json.data && Array.isArray(json.data.books) && json.data.books.length > 0) {
        const book = json.data.books[0];
        if (book && book.user) {
          return {
            loggedIn: true,
            userId: String(book.user.id),
            username: book.user.name,
            avatar: book.user.avatar_url
          };
        }
      }
      return { loggedIn: false };
    }

    if (platformId === 'baijiahao') {
      const response = await fetch(`https://baijiahao.baidu.com/builder/app/appinfo?_=${Date.now()}`, {
        method: 'GET',
        credentials: 'include'
      });
      const json = await response.json();
      if (json.errmsg === 'success' && json.data && json.data.user) {
        return {
          loggedIn: true,
          userId: json.data.user.userid,
          username: json.data.user.name,
          avatar: json.data.user.avatar
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'bilibili') {
      const response = await fetch('https://api.bilibili.com/x/web-interface/nav?build=0&mobi_app=web', {
        method: 'GET',
        credentials: 'include'
      });
      const json = await response.json();
      if (json.code === 0 && json.data && json.data.isLogin === true) {
        return {
          loggedIn: true,
          userId: String(json.data.mid),
          username: json.data.uname,
          avatar: json.data.face
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'xiaohongshu' || platformId === 'xhs') {
      try {
        const nowSec = Date.now() / 1000;
        const [xhsCookies, creatorCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { domain: 'xiaohongshu.com', storeId: cookieStoreId } : { domain: 'xiaohongshu.com' }),
          getCookiesSafe(cookieStoreId ? { domain: 'creator.xiaohongshu.com', storeId: cookieStoreId } : { domain: 'creator.xiaohongshu.com' })
        ]);

        const cookieMap = new Map();
        [...(xhsCookies || []), ...(creatorCookies || [])].forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });

        if (cookieMap.size === 0) {
          return { loggedIn: false };
        }

        const webSession = cookieMap.get('web_session') || '';
        const creatorToken =
          cookieMap.get('access-token-creator.xiaohongshu.com') ||
          cookieMap.get('galaxy_creator_session_id') ||
          cookieMap.get('galaxy_creator_session') ||
          cookieMap.get('galaxy.creator.session') ||
          cookieMap.get('customer-sso-sid') ||
          '';
        const hasCreatorAuthCookie = creatorToken.trim().length > 10;

        // Strictly reject guest responses (www.xiaohongshu.com issues guest web_session + { guest: true, user_id: "..." })
        const extractUser = (json, isCreatorApi = false) => {
          if (!json) return null;
          if (json.code !== 0 && json.success !== true) return null;
          const d = json.data;
          if (!d || typeof d !== 'object') return null;
          if (d.guest === true || d.isGuest === true || d.is_guest === true || d.loggedIn === false || d.logged_in === false) {
            return null;
          }

          const u = d.userInfo || d.user || d.creatorInfo || d.creator || d.personalInfo || d.userPageData || d;
          if (!u || typeof u !== 'object') return null;
          if (u.guest === true || u.isGuest === true || u.is_guest === true || u.loggedIn === false || u.logged_in === false) {
            return null;
          }

          const nickname = String(
            u.nickname || u.userName || u.user_name || u.name || u.nickName || d.nickname || d.userName || ''
          ).trim();
          const userId = String(
            u.user_id || u.userId || u.redId || u.red_id || u.id || d.user_id || d.userId || ''
          ).trim();
          const avatar = u.avatar || u.userAvatar || u.images || u.imageb || u.image || u.head_img || u.avatar_url || d.avatar || d.userAvatar || d.images || null;

          // Main-site /v2/user/me MUST have a non-empty nickname or explicit guest === false
          if (!isCreatorApi && !nickname && d.guest !== false && u.guest !== false) {
            return null;
          }

          if (nickname || userId) {
            return {
              loggedIn: true,
              userId,
              username: nickname || `小红书用户${userId ? userId.slice(-4) : ''}`,
              avatar
            };
          }
          return null;
        };

        let explicitGuest = false;
        let creatorExplicitUnauth = false;

        const fetchJsonCheck = async (url, isCreatorApi) => {
          try {
            const resp = await fetch(url, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Accept': 'application/json, text/plain, */*' },
              cache: 'no-store'
            });
            if (resp.status === 401 || resp.status === 403) {
              if (isCreatorApi) creatorExplicitUnauth = true;
              return null;
            }
            if (!resp.ok) return null;
            const json = await resp.json().catch(() => null);
            if (!json) return null;
            if (!isCreatorApi && json.data && (json.data.guest === true || json.data.isGuest === true || json.data.is_guest === true)) {
              explicitGuest = true;
              return null;
            }
            if (isCreatorApi && (json.code === -100 || json.code === 401 || json.success === false)) {
              creatorExplicitUnauth = true;
            }
            return extractUser(json, isCreatorApi);
          } catch (e) {
            return null;
          }
        };

        // Run primary Creator + Main-site APIs in parallel to avoid 6s timeout
        const parallelChecks = [
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/user/info', true),
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/creator/user/info', true),
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/creator/home/personal_info', true),
          fetchJsonCheck('https://edith.xiaohongshu.com/api/sns/web/v2/user/me', false),
          fetchJsonCheck('https://www.xiaohongshu.com/api/sns/web/v2/user/me', false),
          fetchJsonCheck('https://edith.xiaohongshu.com/api/sns/web/v1/user/selfinfo', false)
        ];

        const results = await Promise.all(parallelChecks);
        const verified = results.find(r => r && r.loggedIn);
        if (verified) return verified;

        const parseInitialState = (html) => {
          const m = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*(?:;|<\/script>)/);
          if (!m) return null;
          try {
            // Xiaohongshu SSR embeds `:undefined` in __INITIAL_STATE__
            const sanitized = m[1].replace(/:\s*undefined\b/g, ':null');
            return JSON.parse(sanitized);
          } catch (e) {
            return null;
          }
        };

        // Fallback 1: Creator home SSR state (only when creator auth cookie exists and wasn't explicitly rejected)
        if (hasCreatorAuthCookie && !creatorExplicitUnauth) {
          try {
            const respHome = await fetch('https://creator.xiaohongshu.com/creator/home', {
              method: 'GET',
              credentials: 'include',
              headers: { 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
              cache: 'no-store'
            });
            const finalUrl = respHome.url || '';
            if (respHome.ok && !finalUrl.includes('/login') && !finalUrl.includes('unlogin')) {
              const html = await respHome.text();
              const state = parseInitialState(html);
              if (state) {
                const user = extractUser({ code: 0, success: true, data: state.user || state.userInfo || state }, true);
                if (user) return user;
              }
            }
          } catch (e) {}
        }

        // Fallback 2: Main site explore SSR state — strictly check state.user.loggedIn === true (never match feed nicknames!)
        if (!explicitGuest && webSession.trim().length > 15) {
          try {
            const respExplore = await fetch('https://www.xiaohongshu.com/explore', {
              method: 'GET',
              credentials: 'include',
              headers: { 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
              cache: 'no-store'
            });
            if (respExplore.ok) {
              const html = await respExplore.text();
              const state = parseInitialState(html);
              const userSlice = state && state.user;
              if (userSlice && userSlice.loggedIn === true) {
                const u = userSlice.userInfo || userSlice.userPageData || userSlice;
                if (u && u.guest !== true) {
                  const nickname = String(u.nickname || u.userName || '').trim();
                  const userId = String(u.userId || u.user_id || u.redId || '').trim();
                  if (nickname || userId) {
                    return {
                      loggedIn: true,
                      userId,
                      username: nickname || `小红书用户${userId.slice(-4)}`,
                      avatar: u.images || u.avatar || u.image || null
                    };
                  }
                }
              }
              // Explicit loggedIn:false in SSR state
              if (userSlice && userSlice.loggedIn === false) {
                return { loggedIn: false };
              }
            }
          } catch (e) {}
        }

        // Never treat guest web_session as logged in
        return { loggedIn: false };
      } catch (err) {
        console.warn('[NiceMD Check Login] Xiaohongshu check error:', err);
        return { loggedIn: false };
      }
    }

    if (platformId === 'oschina') {
      const response = await fetch('https://apiv1.oschina.net/oschinapi/user/myDetails', {
        method: 'GET',
        credentials: 'include'
      });
      const json = await response.json();
      if (json.success === true && json.result && json.result.userId) {
        return {
          loggedIn: true,
          userId: String(json.result.userId),
          username: json.result.userVo ? json.result.userVo.name : String(json.result.userId),
          avatar: json.result.userVo ? json.result.userVo.portraitUrl : null
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'sohu') {
      const nowSec = Date.now() / 1000;
      const sohuCookies = await getCookiesSafe(
        cookieStoreId ? { domain: 'sohu.com', storeId: cookieStoreId } : { domain: 'sohu.com' }
      ) || [];
      const activeSohu = sohuCookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
      const mpToken = await getCookieValue('https://mp.sohu.com', 'mpToken')
        || activeSohu.find(c => c.name === 'mpToken')?.value || '';
      const mpCv = await getCookieValue('https://mp.sohu.com', 'mp-cv')
        || activeSohu.find(c => c.name === 'mp-cv')?.value || '';

      const sohuHeaders = {
        accept: 'application/json, text/plain, */*',
        'x-requested-with': 'XMLHttpRequest'
      };
      if (mpToken) sohuHeaders['mpToken'] = mpToken;
      if (mpCv) sohuHeaders['mp-cv'] = mpCv;

      const parseSohuAccounts = (json) => {
        if (!json || typeof json !== 'object') return [];
        const isOk = json.code === 2000000 || json.code === 0 || json.code === 200 || json.success === true;
        if (!isOk) return [];
        const d = json.data;
        if (!d) return [];
        const accounts = [];
        const list = Array.isArray(d) ? d : (Array.isArray(d.data) ? d.data : null);
        if (list) {
          for (const item of list) {
            if (item && Array.isArray(item.accounts)) {
              accounts.push(...item.accounts.filter(Boolean));
            } else if (item && (item.id || item.accountId || item.nickName || item.name)) {
              accounts.push(item);
            }
          }
        } else if (typeof d === 'object' && (d.id || d.accountId || d.nickName || d.name)) {
          accounts.push(d);
        }
        return accounts;
      };

      const endpoints = [
        `https://mp.sohu.com/mpbp/bp/account/listV2?_=${Date.now()}`,
        `https://mp.sohu.com/mpbp/bp/account/list?_=${Date.now()}`,
        `https://mp.sohu.com/mpbp/bp/account/info?_=${Date.now()}`
      ];

      for (const url of endpoints) {
        try {
          const response = await fetch(url, {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: sohuHeaders
          });
          if (!response.ok) continue;
          const json = await response.json().catch(() => null);
          const accounts = parseSohuAccounts(json);
          if (accounts.length > 0) {
            const mainAcc = accounts[0];
            const uid = mainAcc.id || mainAcc.accountId || mainAcc.userId || '';
            const nick = mainAcc.nickName || mainAcc.accountName || mainAcc.name || '搜狐号创作者';
            const username = nick + (accounts.length > 1 ? ` (共${accounts.length}个子账号)` : '');
            return {
              loggedIn: true,
              userId: String(uid || nick),
              username,
              avatar: mainAcc.avatar || mainAcc.headImg || null
            };
          }
        } catch (e) {}
      }
      return { loggedIn: false };
    }

    if (platformId === 'zhihu') {
      const response = await fetch('https://www.zhihu.com/api/v4/me', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'x-requested-with': 'fetch'
        }
      });
      const json = await response.json();
      if (json && json.id) {
        return {
          loggedIn: true,
          userId: json.id,
          username: json.name,
          avatar: json.avatar_url
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'juejin') {
      const response = await fetch('https://api.juejin.cn/user_api/v1/user/get', {
        method: 'GET',
        credentials: 'include'
      });
      const json = await response.json();
      if (json && json.data && json.data.user_id) {
        return {
          loggedIn: true,
          userId: json.data.user_id,
          username: json.data.user_name,
          avatar: json.data.avatar_large
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'imooc') {
      const response = await fetch('https://www.imooc.com/u/card', {
        method: 'GET',
        credentials: 'include'
      });
      const text = await response.text();
      const match = text.match(/^[^(]*\(([\s\S]+)\)[^)]*$/);
      if (match) {
        const json = JSON.parse(match[1]);
        if (json.result === 0 && json.data) {
          return {
            loggedIn: true,
            userId: String(json.data.uid),
            username: json.data.nickname,
            avatar: json.data.img
          };
        }
      }
      return { loggedIn: false };
    }

    if (platformId === 'woshipm') {
      const response1 = await fetch('https://www.woshipm.com/writing', {
        method: 'GET',
        credentials: 'include'
      });
      const html1 = await response1.text();
      const uidMatch = html1.match(/var\s+userSettings\s*=\s*\{[^}]*"uid"\s*:\s*"(\d+)"/);
      if (!uidMatch) {
        return { loggedIn: false };
      }
      const uid = uidMatch[1];
      
      const response2 = await fetch(`https://www.woshipm.com/api2/user/profile?uid=${uid}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
      const json2 = await response2.json();
      if (json2 && json2.CODE === 200 && json2.RESULT && json2.RESULT.userInfoVo && json2.RESULT.userInfoVo.uid) {
        return {
          loggedIn: true,
          userId: String(json2.RESULT.userInfoVo.uid),
          username: json2.RESULT.userInfoVo.nickName,
          avatar: json2.RESULT.userInfoVo.avartar
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'wechat' || platformId === 'weixin') {
      const parseWechatHtml = (html, finalUrl) => {
        const safeUrl = finalUrl || '';
        const isLoginPage = /cgi-bin\/loginpage/i.test(safeUrl);
        const tokenMatch =
          safeUrl.match(/[?&]token=(\d+)/) ||
          html.match(/data:\s*\{[\s\S]*?t:\s*["'](\d+)["']/) ||
          html.match(/wx\.commonData[\s\S]*?t:\s*["'](\d+)["']/) ||
          html.match(/["']token["']\s*:\s*["'](\d{6,})["']/) ||
          html.match(/[?&]token=(\d{6,})/);
        const nickMatch =
          html.match(/nick_name\s*:\s*["']([^"']+)["']/) ||
          html.match(/"nick_name"\s*:\s*"([^"]+)"/);
        const usernameMatch =
          html.match(/user_name\s*:\s*["']([^"']+)["']/) ||
          html.match(/"user_name"\s*:\s*"([^"]+)"/);
        const headImgMatch =
          html.match(/head_img\s*:\s*['"]([^'"]+)['"]/) ||
          html.match(/"head_img"\s*:\s*"([^"]+)"/);
        const avatarMatch = html.match(/class="weui-desktop-account__thumb"[^>]*src="([^"]+)"/);

        const hasAuthenticatedMarker =
          !isLoginPage &&
          (!!tokenMatch ||
            (safeUrl.includes('cgi-bin/home') && !html.includes('weui-desktop-account__login')) ||
            !!(nickMatch && nickMatch[1]) ||
            !!(usernameMatch && usernameMatch[1] && usernameMatch[1].startsWith('gh_')));

        if (!hasAuthenticatedMarker) return null;

        let avatar = avatarMatch ? avatarMatch[1] : (headImgMatch ? headImgMatch[1] : null);
        if (avatar && avatar.startsWith('http://')) {
          avatar = avatar.replace('http://', 'https://');
        }
        return {
          loggedIn: true,
          userId: usernameMatch ? usernameMatch[1] : 'wechat',
          username: nickMatch ? nickMatch[1] : '微信公众号',
          avatar
        };
      };

      // Strategy 1: If user already has an open mp.weixin.qq.com tab with a token, verify directly via cgi-bin/home
      let openTabToken = '';
      try {
        const wxTabs = await new Promise((resolve) => {
          if (!chrome.tabs || !chrome.tabs.query) return resolve([]);
          chrome.tabs.query({ url: 'https://mp.weixin.qq.com/*' }, (tabs) => {
            resolve(Array.isArray(tabs) ? tabs : []);
          });
        });
        for (const tab of wxTabs) {
          const m = (tab.url || '').match(/[?&]token=(\d+)/);
          if (m && m[1]) {
            openTabToken = m[1];
            break;
          }
        }
      } catch (e) {}

      if (openTabToken) {
        try {
          const homeRes = await fetch(`https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=${openTabToken}`, {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store',
            headers: {
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
          });
          const homeHtml = await homeRes.text();
          const parsedHome = parseWechatHtml(homeHtml, homeRes.url);
          if (parsedHome) return parsedHome;
        } catch (e) {}
      }

      // Strategy 2: Standard root fetch (follows 302 -> cgi-bin/home?token=...)
      let rootFetchFailed = false;
      try {
        const response = await fetch('https://mp.weixin.qq.com/', {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store',
          headers: {
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Cache-Control': 'no-cache'
          }
        });
        const finalUrl = response.url;
        const html = await response.text();
        const parsedRoot = parseWechatHtml(html, finalUrl);
        if (parsedRoot) return parsedRoot;
      } catch (e) {
        rootFetchFailed = true;
        console.warn('[NiceMD Check Login] WeChat root fetch failed:', e?.message);
      }

      // Strategy 3: Cookie-backed session check (slave_user + slave_sid + data_bizuin/data_ticket/rand_info)
      // Covers cases where mp.weixin.qq.com root page returns a JS shell or root fetch had a transient error
      try {
        const cookieQuery = { url: 'https://mp.weixin.qq.com/' };
        if (cookieStoreId) cookieQuery.storeId = cookieStoreId;
        const wxCookies = (await getCookiesSafe(cookieQuery)) || [];
        const nowSec = Date.now() / 1000;
        const getActiveCookie = (name) => {
          const c = wxCookies.find((item) => item.name === name && item.value && item.value.trim().length > 0);
          if (!c) return '';
          if (c.expirationDate && c.expirationDate < nowSec) return '';
          return c.value.trim();
        };

        const slaveUser = getActiveCookie('slave_user');
        const slaveSid = getActiveCookie('slave_sid');
        const dataTicket = getActiveCookie('data_ticket');
        const dataBizuin = getActiveCookie('data_bizuin') || getActiveCookie('bizuin');
        const randInfo = getActiveCookie('rand_info');

        if (slaveUser && slaveSid && (dataTicket || dataBizuin || randInfo || openTabToken || rootFetchFailed)) {
          return {
            loggedIn: true,
            userId: slaveUser,
            username: '微信公众号',
            avatar: null
          };
        }
      } catch (e) {}

      return { loggedIn: false };
    }

    if (platformId === 'cnblogs') {
      const response = await fetch('https://home.cnblogs.com/user/CurrentUserInfo', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('account.cnblogs.com')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const uidMatch = html.match(/href="\/u\/([^\/]+)\/"/);
      if (uidMatch) {
        const uid = uidMatch[1];
        const avatarMatch = html.match(/<img[^>]+class="pfs"[^>]+src="([^"]+)"/);
        return {
          loggedIn: true,
          userId: uid,
          username: uid,
          avatar: avatarMatch ? avatarMatch[1] : null
        };
      }
      return { loggedIn: false };
    }

    if (platformId === '51cto') {
      const response = await fetch('https://blog.51cto.com/blogger/publish', {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        cache: 'no-store'
      });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('home.51cto.com/index') || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      if (html.includes('请登录') || html.includes('扫码登录')) {
        return { loggedIn: false };
      }

      const decode51CtoText = (raw) => {
        if (!raw) return '';
        let s = String(raw).trim();
        if (s.includes('\\u') || s.includes('\\/')) {
          try {
            s = JSON.parse(`"${s.replace(/"/g, '\\"')}"`);
          } catch {}
        }
        return s
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .replace(/\s+/g, ' ')
          .trim();
      };

      const isValid51CtoNickname = (candidate, uidStr) => {
        const clean = decode51CtoText(candidate);
        if (!clean || clean.length > 40) return '';
        if (uidStr && clean === uidStr) return '';
        if (/^(?:u_)?\d+$/.test(clean)) return '';
        if (/^(?:51cto|51cto博客|博客|avatar|头像|logo|首页|请登录|登录|扫码登录|写文章|发布文章)$/i.test(clean)) return '';
        return clean;
      };

      const extract51CtoNickname = (pageHtml, uidStr, isProfilePage = false) => {
        if (!pageHtml) return '';

        // 1. Header user dropdown/avatar block
        const userBlockMatch = pageHtml.match(/<li class="more user">([\s\S]*?)<\/li>/);
        if (userBlockMatch) {
          const block = userBlockMatch[1];
          const attrMatch = block.match(/<(?:img|a)[^>]+(?:alt|title)="([^"]+)"/);
          const validAttr = attrMatch ? isValid51CtoNickname(attrMatch[1], uidStr) : '';
          if (validAttr) return validAttr;
          const spanMatch = block.match(/<(?:span|p|em|i)[^>]*>([^<]+)<\/(?:span|p|em|i)>/);
          const validSpan = spanMatch ? isValid51CtoNickname(spanMatch[1], uidStr) : '';
          if (validSpan) return validSpan;
        }

        // 2. Embedded JS / JSON user fields
        const jsonPatterns = [
          /"(?:nickname|nick_name|nickName|nick|blog_name|blogName|user_name|userName|real_name|realName)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/gi,
          /\b(?:nickname|nickName|userName|blogName)\s*[:=]\s*['"]([^'"]+)['"]/gi
        ];
        for (const regex of jsonPatterns) {
          let m;
          while ((m = regex.exec(pageHtml)) !== null) {
            const valid = isValid51CtoNickname(m[1], uidStr);
            if (valid) return valid;
          }
        }

        // 3. Blog profile page headings / card name / <title>
        if (isProfilePage) {
          const cardPatterns = [
            /<(?:h[1-3]|div|p|span|a)[^>]*class="[^"]*(?:nick[-_]?name|user[-_]?name|author[-_]?name|blogger[-_]?name|blog[-_]?name|header[-_]?name|profile[-_]?name|\bname\b)[^"]*"[^>]*>([\s\S]{1,120}?)<\/(?:h[1-3]|div|p|span|a)>/gi,
            /<h1[^>]*>([\s\S]{1,120}?)<\/h1>/gi
          ];
          for (const regex of cardPatterns) {
            let m;
            while ((m = regex.exec(pageHtml)) !== null) {
              const valid = isValid51CtoNickname(m[1], uidStr);
              if (valid) return valid;
            }
          }

          const metaOgTitle = pageHtml.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
          const titleTag = pageHtml.match(/<title>([\s\S]{1,160}?)<\/title>/i);
          for (const rawTitle of [metaOgTitle && metaOgTitle[1], titleTag && titleTag[1]]) {
            if (!rawTitle) continue;
            const stripped = decode51CtoText(rawTitle)
              .replace(/(?:的个人主页|的博客|的文章|的专栏)?\s*(?:[-_|–—]\s*51CTO.*|_51CTO.*)$/i, '')
              .trim();
            const valid = isValid51CtoNickname(stripped, uidStr);
            if (valid) return valid;
          }
        }

        return '';
      };

      const userMatch = html.match(/<li class="more user">\s*<a[^>]*href="([^"]+)"[^>]*>\s*<img[^>]*src="([^"]+)"/);
      const altUidMatch = html.match(/blog\.51cto\.com\/(u_\d+|\d{5,})/) || html.match(/"user_id"\s*:\s*"?([1-9]\d+)"?/);
      let userLink = userMatch ? userMatch[1] : '';
      let avatar = userMatch ? userMatch[2] : null;
      if (avatar && avatar.startsWith('//')) avatar = `https:${avatar}`;
      if (userLink && userLink.startsWith('//')) userLink = `https:${userLink}`;

      const uidFromLink = userLink
        ? userLink.split('?')[0].split('#')[0].split('/').filter(Boolean).pop()
        : '';
      const uid = uidFromLink || (altUidMatch ? altUidMatch[1] : '');
      if (!uid) {
        return { loggedIn: false };
      }

      let nickname = extract51CtoNickname(html, uid, false);

      if (!nickname) {
        const numericUid = String(uid).replace(/^u_/, '');
        const profileUrls = [];
        if (userLink && /^https?:\/\//i.test(userLink)) profileUrls.push(userLink);
        if (/^\d+$/.test(numericUid)) {
          const uUrl = `https://blog.51cto.com/u_${numericUid}`;
          const directUrl = `https://blog.51cto.com/${numericUid}`;
          if (!profileUrls.includes(uUrl)) profileUrls.push(uUrl);
          if (!profileUrls.includes(directUrl)) profileUrls.push(directUrl);
        } else {
          const slugUrl = `https://blog.51cto.com/${uid}`;
          if (!profileUrls.includes(slugUrl)) profileUrls.push(slugUrl);
        }
        profileUrls.push('https://home.51cto.com/home');

        for (const profileUrl of profileUrls) {
          try {
            const pRes = await fetch(profileUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const pFinal = pRes.url || '';
            if (!pRes.ok || pFinal.includes('/login')) continue;
            const pHtml = await pRes.text();
            nickname = extract51CtoNickname(pHtml, uid, true);
            if (!avatar) {
              const pAvatar = pHtml.match(/<div[^>]*class="[^"]*(?:avatar|user-pic|head-img)[^"]*"[^>]*>\s*<img[^>]*src="([^"]+)"/i);
              if (pAvatar && pAvatar[1]) {
                avatar = pAvatar[1].startsWith('//') ? `https:${pAvatar[1]}` : pAvatar[1];
              }
            }
            if (nickname) break;
          } catch {}
        }
      }

      return {
        loggedIn: true,
        userId: uid,
        username: nickname || uid,
        avatar: avatar || null
      };
    }

    if (platformId === 'douban') {
      try {
        const nowSec = Date.now() / 1000;
        const [urlCookies, domCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { url: 'https://www.douban.com', storeId: cookieStoreId } : { url: 'https://www.douban.com' }),
          getCookiesSafe(cookieStoreId ? { domain: 'douban.com', storeId: cookieStoreId } : { domain: 'douban.com' })
        ]);
        const dbCookies = [...(urlCookies || []), ...(domCookies || [])];
        const dbcl2 = dbCookies.find(c => c && c.name === 'dbcl2' && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        const ckCookie = dbCookies.find(c => c && c.name === 'ck' && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        if (!dbcl2) {
          return { loggedIn: false };
        }
        const uidFromCookie = (dbcl2.value.replace(/^"|"$/g, '').split(':')[0] || '').trim();
        const decodeEscaped = (raw) => {
          if (!raw) return '';
          try {
            return JSON.parse(`"${String(raw).replace(/\\/g, '\\\\').replace(/\\\\u([0-9a-fA-F]{4})/g, '\\u$1').replace(/"/g, '\\"')}"`);
          } catch (e) {
            return String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
          }
        };
        const isGenericTitle = (t) => !t || /^(豆瓣|登录|403|Forbidden|页面不存在|安全验证)/i.test(t.trim()) || t.includes('登录');
        const htmlHeaders = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };
        let explicitLoggedOut = false;

        // 1. Primary: probe /topic/create?subtype=note using field-level regexes (user JSON contains nested objects like loc:{...})
        try {
          const topicRes = await fetch('https://www.douban.com/topic/create?subtype=note', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          const topicUrl = topicRes.url || '';
          if (topicUrl.includes('accounts.douban.com') || topicUrl.includes('/login')) {
            explicitLoggedOut = true;
          } else if (topicRes.ok) {
            const topicHtml = await topicRes.text();
            const extractBalancedJsonObject = (src, startIdx) => {
              if (startIdx < 0 || src[startIdx] !== '{') return null;
              let depth = 0, inStr = false, esc = false;
              for (let i = startIdx; i < src.length && i < startIdx + 4000; i++) {
                const ch = src[i];
                if (inStr) {
                  if (esc) esc = false;
                  else if (ch === '\\') esc = true;
                  else if (ch === '"') inStr = false;
                } else {
                  if (ch === '"') inStr = true;
                  else if (ch === '{') depth++;
                  else if (ch === '}') {
                    depth--;
                    if (depth === 0) return src.slice(startIdx, i + 1);
                  }
                }
              }
              return null;
            };
            const userKeyMatch = topicHtml.match(/(?:^|[,{\s])"?user"?\s*:\s*\{/);
            if (userKeyMatch) {
              const braceIdx = userKeyMatch.index + userKeyMatch[0].length - 1;
              const balanced = extractBalancedJsonObject(topicHtml, braceIdx);
              if (balanced) {
                try {
                  const userObj = JSON.parse(balanced);
                  if (userObj && (userObj.id || userObj.name)) {
                    return {
                      loggedIn: true,
                      userId: String(userObj.id || uidFromCookie || ''),
                      username: userObj.name || uidFromCookie || '豆瓣用户',
                      avatar: userObj.avatar ? String(userObj.avatar).replace(/\\\//g, '/') : null
                    };
                  }
                } catch (e) {}
              }
            }
            const userIdMatch =
              topicHtml.match(/user\s*:\s*\{\s*"id"\s*:\s*"(\d+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,300}?"id"\s*:\s*"?(\d+)"?/);
            const userNameMatch =
              topicHtml.match(/user\s*:\s*\{[\s\S]{0,600}?"name"\s*:\s*"([^"]+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,600}?"name"\s*:\s*"([^"]+)"/);
            const avatarMatch =
              topicHtml.match(/user\s*:\s*\{[\s\S]{0,600}?"avatar"\s*:\s*"([^"]+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,600}?"avatar"\s*:\s*"([^"]+)"/);
            if (userIdMatch || userNameMatch) {
              return {
                loggedIn: true,
                userId: String((userIdMatch && userIdMatch[1]) || uidFromCookie || ''),
                username: decodeEscaped(userNameMatch ? userNameMatch[1] : '') || uidFromCookie || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1].replace(/\\\//g, '/') : null
              };
            }
          }
        } catch (e) {}

        // 2. Fallback: /mine/ redirect
        try {
          const response = await fetch('https://www.douban.com/mine/', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          const finalUrl = response.url || '';
          if (finalUrl.includes('accounts.douban.com') || finalUrl.includes('/login')) {
            explicitLoggedOut = true;
            return { loggedIn: false };
          }
          if (response.ok) {
            const html = await response.text();
            const peopleMatch = finalUrl.match(/\/people\/([^/?#]+)/);
            const uid = (peopleMatch && peopleMatch[1]) || uidFromCookie;
            const navAccountMatch = html.match(/class="nav-user-account"[\s\S]*?<span>([^<]+?)的帐号<\/span>/i);
            const titleMatch = html.match(/<title>\s*([^<\n]+?)\s*<\/title>/i);
            const validTitle = titleMatch && !isGenericTitle(titleMatch[1]) ? titleMatch[1].trim() : '';
            const avatarMatch =
              html.match(/class="userface"[^>]*src="([^"]+)"/i) ||
              html.match(/src="(https:\/\/img\d+\.doubanio\.com\/icon\/u[^"]+)"/i);
            if (peopleMatch || (navAccountMatch && navAccountMatch[1]) || validTitle) {
              return {
                loggedIn: true,
                userId: uid || '',
                username: (navAccountMatch && navAccountMatch[1] ? navAccountMatch[1].trim() : '') || validTitle || uid || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1] : null
              };
            }
          }
        } catch (e) {}

        // 3. Fallback: www.douban.com homepage top-nav account indicator
        try {
          const homeRes = await fetch('https://www.douban.com/', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          if (homeRes.ok) {
            const homeHtml = await homeRes.text();
            const navAccountMatch = homeHtml.match(/class="nav-user-account"[\s\S]*?<span>([^<]+?)的帐号<\/span>/i);
            const avatarMatch =
              homeHtml.match(/class="userface"[^>]*src="([^"]+)"/i) ||
              homeHtml.match(/src="(https:\/\/img\d+\.doubanio\.com\/icon\/u[^"]+)"/i);
            if (navAccountMatch && navAccountMatch[1]) {
              return {
                loggedIn: true,
                userId: uidFromCookie || '',
                username: navAccountMatch[1].trim() || uidFromCookie || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1] : null
              };
            }
            if (/class="nav-login"/i.test(homeHtml) && /accounts\.douban\.com\/passport\/login/i.test(homeHtml)) {
              explicitLoggedOut = true;
            }
          }
        } catch (e) {}

        // 4. Verified cookie-pair fallback (dbcl2 + ck are only co-present for an active Douban session)
        if (!explicitLoggedOut && /^\d+$/.test(uidFromCookie) && ckCookie) {
          return {
            loggedIn: true,
            userId: uidFromCookie,
            username: uidFromCookie,
            avatar: null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'segmentfault') {
      const response = await fetch('https://segmentfault.com/user/settings', {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        cache: 'no-store'
      });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('/user/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const uidMatch = html.match(/href="\/u\/([^"]+)"/);
      if (uidMatch) {
        const uid = uidMatch[1];
        const avatarMatch = html.match(/src="(https:\/\/avatar-static\.segmentfault\.com\/[^"]+)"/);
        return {
          loggedIn: true,
          userId: uid,
          username: uid,
          avatar: avatarMatch ? avatarMatch[1] : null
        };
      }
      return { loggedIn: false };
    }

    if (platformId === 'weibo') {
      const response = await fetch('https://card.weibo.com/article/v5/editor', {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        cache: 'no-store'
      });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('passport.weibo.com') || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const configMatch = html.match(/config:\s*JSON\.parse\('(.+?)'\)/);
      if (configMatch) {
        let jsonStr = configMatch[1];
        jsonStr = jsonStr.replace(/\\'/g, "'").replace(/\\\\/g, "\\");
        const config = JSON.parse(jsonStr);
        if (config && config.uid) {
          return {
            loggedIn: true,
            userId: String(config.uid),
            username: config.nick,
            avatar: config.avatar_large
          };
        }
      }
      return { loggedIn: false };
    }

    if (platformId === 'xueqiu') {
      const response = await fetch('https://mp.xueqiu.com/writeV2', {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        cache: 'no-store'
      });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const userMatch = html.match(/window\.UOM_CURRENTUSER\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
      if (userMatch) {
        const stateJson = JSON.parse(userMatch[1]);
        if (stateJson && stateJson.currentUser && stateJson.currentUser.id) {
          const u = stateJson.currentUser;
          let avatar = '';
          if (u.profile_image_url) {
            avatar = 'https:' + u.photo_domain + u.profile_image_url.split(',')[0];
          }
          return {
            loggedIn: true,
            userId: String(u.id),
            username: u.screen_name,
            avatar: avatar
          };
        }
      }
      return { loggedIn: false };
    }

    if (platformId === 'toutiao') {
      try {
        const nowSec = Date.now() / 1000;
        const [mpCookies, wwwCookies, rootCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { url: 'https://mp.toutiao.com/', storeId: cookieStoreId } : { url: 'https://mp.toutiao.com/' }),
          getCookiesSafe(cookieStoreId ? { url: 'https://www.toutiao.com/', storeId: cookieStoreId } : { url: 'https://www.toutiao.com/' }),
          getCookiesSafe(cookieStoreId ? { domain: 'toutiao.com', storeId: cookieStoreId } : { domain: 'toutiao.com' })
        ]);

        const cookieMap = new Map();
        [...(mpCookies || []), ...(wwwCookies || []), ...(rootCookies || [])].forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });

        const detectedUid = cookieMap.get('uid_tt_ss') || cookieMap.get('uid_tt') || cookieMap.get('sso_uid_tt_ss') || cookieMap.get('sso_uid_tt') || cookieMap.get('user_id') || '';

        const checkToutiaoApi = async (url, extractor) => {
          try {
            const resp = await fetch(url, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Accept': 'application/json, text/plain, */*' },
              cache: 'no-store'
            });
            if (!resp.ok) return null;
            const json = await resp.json().catch(() => null);
            if (!json) return null;
            return extractor(json);
          } catch (e) {
            return null;
          }
        };

        const extractToutiaoProfile = (json) => {
          if (!json || (json.code !== 0 && json.err_no !== 0 && json.message !== 'success')) return null;
          const d = json.data;
          if (!d || typeof d !== 'object' || d.is_login === false) return null;
          const userObj = (d.user && typeof d.user === 'object') ? d.user : {};
          const mediaObj = (d.media && typeof d.media === 'object') ? d.media : {};
          const rawUid = mediaObj.id || mediaObj.media_id || userObj.id || userObj.user_id || d.user_id || d.author_id || d.media_id || '';
          const uid = rawUid && String(rawUid) !== '0' ? String(rawUid) : '';
          const name = String(
            mediaObj.name || mediaObj.screen_name ||
            userObj.screen_name || userObj.name || userObj.user_name ||
            d.author_name || d.user_name || d.screen_name || d.name || ''
          ).trim();
          if (!uid && !name) return null;
          const avatar = mediaObj.avatar_url || userObj.avatar_url || d.avatar_url || d.user_avatar || d.avatar || null;
          return {
            loggedIn: true,
            userId: uid || detectedUid,
            username: name || '今日头条创作者',
            avatar
          };
        };

        const [mediaRes, creatorRes, mainRes] = await Promise.all([
          checkToutiaoApi('https://mp.toutiao.com/mp/agw/media/get_media_info', extractToutiaoProfile),
          checkToutiaoApi('https://mp.toutiao.com/mp/agw/creator_center/user_info', extractToutiaoProfile),
          checkToutiaoApi('https://www.toutiao.com/api/pc/user/info', extractToutiaoProfile)
        ]);

        const verified = mediaRes || creatorRes || mainRes;
        if (verified) return verified;

        // Fallback: inspect mp.toutiao.com/profile_v4/index & graphic/publish HTML
        for (const pageUrl of [
          'https://mp.toutiao.com/profile_v4/index',
          'https://mp.toutiao.com/profile_v4/graphic/publish'
        ]) {
          try {
            const resPage = await fetch(pageUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const finalUrl = resPage.url || '';
            if (resPage.ok && !finalUrl.includes('/login') && !finalUrl.includes('/auth/page')) {
              const html = await resPage.text();
              const userMatch = html.match(/"(?:user_name|screen_name|media_name|author_name)"\s*:\s*"([^"\\]{1,40})"/)
                || html.match(/"name"\s*:\s*"([^"\\]{1,40})"\s*,\s*"avatar_url"/);
              const uidMatch = html.match(/"(?:user_id|media_id|uid)"\s*:\s*"?([1-9]\d{4,})"?/);
              if (userMatch || uidMatch) {
                const avatarMatch = html.match(/"avatar_url"\s*:\s*"([^"]+)"/);
                return {
                  loggedIn: true,
                  userId: uidMatch ? uidMatch[1] : detectedUid,
                  username: userMatch ? userMatch[1] : '今日头条创作者',
                  avatar: avatarMatch ? avatarMatch[1] : null
                };
              }
            }
          } catch (e) {}
        }

        return { loggedIn: false };
      } catch (e) {
        console.warn('[NiceMD Check Login] Toutiao check error:', e);
        return { loggedIn: false };
      }
    }

    if (platformId === 'infoq') {
      try {
        const apiRes = await fetch('https://xie.infoq.cn/public/v1/user/get_user', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'content-type': 'application/json', 'accept': 'application/json' },
          body: '{}'
        });
        if (apiRes.ok) {
          const json = await apiRes.json().catch(() => null);
          if (json && json.code === 0 && json.data && (json.data.uid || json.data.nickname)) {
            return {
              loggedIn: true,
              userId: String(json.data.uid || ''),
              username: json.data.nickname || json.data.username || 'InfoQ 创作者',
              avatar: json.data.avatar || null
            };
          }
          if (json && json.code !== 0) {
            return { loggedIn: false };
          }
        }
      } catch (e) {}

      try {
        const response = await fetch('https://xie.infoq.cn/draft', {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
        const finalUrl = response.url || '';
        if (!response.ok || finalUrl.includes('login') || finalUrl.includes('signin')) {
          return { loggedIn: false };
        }
        const html = await response.text();
        if (html.includes('"isLogin":true') || html.includes('isLogin: true')) {
          const userMatch = html.match(/"nickname":\s*"([^"]+)"/) || html.match(/"nickName":\s*"([^"]+)"/);
          return { loggedIn: true, username: (userMatch && userMatch[1] && userMatch[1] !== 'null') ? userMatch[1] : 'InfoQ 创作者' };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'tencentcloud' || platformId === 'tencent-cloud') {
      try {
        const isValidTencentNickname = (raw) => {
          const s = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!s || s === 'null' || s === 'undefined' || s.length > 40) return '';
          if (/^\d+$/.test(s)) return '';
          if (/^(?:腾讯云|腾讯云开发者|腾讯云创作者|腾讯云开发者社区|个人中心|登录|注册)$/i.test(s)) return '';
          return s;
        };

        const extractTencentFromHtml = (html) => {
          if (!html) return { uid: '', nickname: '', avatar: null };
          const uidMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"uid"\s*:\s*(\d+)/) ||
            html.match(/"uid"\s*:\s*"?(\d{4,})"?/);
          const nickMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"session"\s*:\s*\{[^}]*?"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"nickName"\s*:\s*"([^"]+)"/) ||
            html.match(/"userName"\s*:\s*"([^"]+)"/) ||
            html.match(/"username"\s*:\s*"([^"]+)"/) ||
            html.match(/class="[^"]*uc-hero-name[^"]*"[^>]*>([\s\S]*?)<\/h\d>/i) ||
            html.match(/<title>\s*([\s\S]*?)\s*-\s*个人中心\s*-/i);
          const avatarMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"avatarUrl"\s*:\s*"([^"]+)"/) ||
            html.match(/"avatarUrl"\s*:\s*"([^"]+)"/);
          return {
            uid: uidMatch ? uidMatch[1] : '',
            nickname: nickMatch ? isValidTencentNickname(nickMatch[1]) : '',
            avatar: avatarMatch ? avatarMatch[1] : null
          };
        };

        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'tencent.com', storeId: cookieStoreId } : { domain: 'tencent.com' }
        ) || [];
        const active = cookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        const skeyCookie = active.find(c => c.name === 'skey' && c.value.trim().length > 4);
        const uinCookie = active.find(c => c.name === 'uin' && c.value && c.value !== 'o0' && c.value !== '0');

        let devUid = '';
        let nickname = '';
        let avatar = null;
        let isLoggedIn = false;

        // 1. Primary authoritative Next.js session endpoint
        try {
          const sessionRes = await fetch('https://cloud.tencent.com/developer/api/user/session', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: {
              'content-type': 'application/json',
              'accept': 'application/json'
            },
            body: '{}'
          });
          if (sessionRes.ok) {
            const sessionJson = await sessionRes.json().catch(() => null);
            if (sessionJson && typeof sessionJson.isLogined === 'boolean') {
              if (!sessionJson.isLogined && !sessionJson.isQCommunityLogined && !sessionJson.isQCloudLogined) {
                return { loggedIn: false };
              }
              isLoggedIn = true;
              const u = sessionJson.userInfo || sessionJson.profile || {};
              if (u.uid) devUid = String(u.uid);
              nickname = isValidTencentNickname(u.nickname || sessionJson.nickname || u.nickName || u.name);
              avatar = u.avatarUrl || u.avatar || null;
              if (devUid && nickname) {
                return {
                  loggedIn: true,
                  userId: devUid,
                  username: nickname,
                  avatar
                };
              }
            }
          }
        } catch (e) {}

        // 2. Fallback: write page + developer home SSR state
        for (const checkUrl of ['https://cloud.tencent.com/developer/article/write', 'https://cloud.tencent.com/developer']) {
          try {
            const response = await fetch(checkUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const finalUrl = response.url || '';
            if (response.ok && !finalUrl.includes('/login') && !finalUrl.includes('cloud.tencent.com/login')) {
              const html = await response.text();
              if (html.includes('"isLogined":true')) isLoggedIn = true;
              const parsed = extractTencentFromHtml(html);
              if (!devUid && parsed.uid) devUid = parsed.uid;
              if (!nickname && parsed.nickname) nickname = parsed.nickname;
              if (!avatar && parsed.avatar) avatar = parsed.avatar;
              if (nickname) break;
            }
          } catch (e) {}
        }

        // 3. Profile page fallback when developer uid is known
        if (devUid && !nickname) {
          try {
            const profileRes = await fetch(`https://cloud.tencent.com/developer/user/${devUid}`, {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store'
            });
            if (profileRes.ok) {
              const profileHtml = await profileRes.text();
              const parsedProfile = extractTencentFromHtml(profileHtml);
              if (parsedProfile.nickname) nickname = parsedProfile.nickname;
              if (!avatar && parsedProfile.avatar) avatar = parsedProfile.avatar;
            }
          } catch (e) {}
        }

        if (nickname) {
          return {
            loggedIn: true,
            userId: devUid || (uinCookie ? uinCookie.value.replace(/^o0*/, '') : ''),
            username: nickname,
            avatar
          };
        }

        if (isLoggedIn || (skeyCookie && uinCookie)) {
          const fallbackUid = devUid || (uinCookie ? uinCookie.value.replace(/^o0*/, '') : '');
          return {
            loggedIn: true,
            userId: fallbackUid,
            username: fallbackUid ? `用户${fallbackUid}` : '腾讯云创作者',
            avatar
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'nowcoder') {
      try {
        const isValidNowcoderNickname = (raw) => {
          const s = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!s || s === 'null' || s === 'undefined' || s.length > 40) return '';
          if (/^\d+$/.test(s) || /^牛客用户/.test(s)) return '';
          if (/^(?:牛客|牛客网|牛客创作者|登录|注册|写文章|发布文章|创作中心)$/i.test(s)) return '';
          return s;
        };

        const extractNowcoderFromProfileHtml = (html) => {
          if (!html) return { nickname: '', avatar: null };
          const nickMatch =
            html.match(/<title>\s*([\s\S]*?)\s*-\s*个人主页动态\s*-/i) ||
            html.match(/<span[^>]*class="[^"]*tw-truncate[^"]*"[^>]*>([\s\S]*?)<\/span>/i) ||
            html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"userName"\s*:\s*"([^"]+)"/);
          const avatarMatch =
            html.match(/"headImg"\s*:\s*"([^"]+)"/) ||
            html.match(/"headUrl"\s*:\s*"([^"]+)"/) ||
            html.match(/"avatar"\s*:\s*"([^"]+)"/);
          return {
            nickname: nickMatch ? isValidNowcoderNickname(nickMatch[1]) : '',
            avatar: avatarMatch ? avatarMatch[1] : null
          };
        };

        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'nowcoder.com', storeId: cookieStoreId } : { domain: 'nowcoder.com' }
        ) || [];
        const active = cookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        const uidCookie = active.find(c => (c.name === 'NOWCODERUID' || c.name === 'nowcoder_uid') && c.value && c.value !== '0');
        const userCookie = active.find(c => c.name === 'NOWCODERUSER' || c.name === 'userName');

        // 1. Primary authoritative API check (/profile/user-info-v2)
        for (const apiUrl of [
          'https://www.nowcoder.com/profile/user-info-v2',
          'https://www.nowcoder.com/nccommon/profile/user-info-v2'
        ]) {
          try {
            const apiRes = await fetch(apiUrl, {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (apiRes.ok) {
              const json = await apiRes.json().catch(() => null);
              if (json && json.code === 0 && json.data && (json.data.userId || json.data.uid || json.data.nickname)) {
                const d = json.data;
                const uid = String(d.userId || d.uid || '');
                let nickname = isValidNowcoderNickname(d.nickname || d.userName);
                let avatar = d.headImg || d.headImgUrl || d.headUrl || d.avatar || null;
                if (uid && !nickname) {
                  try {
                    const pRes = await fetch(`https://www.nowcoder.com/profile/${uid}`, {
                      method: 'GET',
                      credentials: 'include',
                      redirect: 'follow',
                      cache: 'no-store'
                    });
                    if (pRes.ok) {
                      const pInfo = extractNowcoderFromProfileHtml(await pRes.text());
                      if (pInfo.nickname) nickname = pInfo.nickname;
                      if (!avatar && pInfo.avatar) avatar = pInfo.avatar;
                    }
                  } catch {}
                }
                if (nickname || uid) {
                  return {
                    loggedIn: true,
                    userId: uid,
                    username: nickname || `用户${uid}`,
                    avatar
                  };
                }
              }
              if (json && (json.code === 999 || json.code === 401)) {
                return { loggedIn: false };
              }
            }
          } catch (e) {}
        }

        // 2. Fallback: creation write article page & homepage globalInfo
        for (const pageUrl of ['https://www.nowcoder.com/creation/write/article', 'https://www.nowcoder.com/']) {
          try {
            const response = await fetch(pageUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const finalUrl = response.url || '';
            const html = await response.text();
            const isRedirectedToLogin = finalUrl.includes('/login') || finalUrl.includes('unlogin');
            const hasLoginBtn = html.includes('loginRegisterBtn') || html.includes('登录 / 注册');
            if (!isRedirectedToLogin && !hasLoginBtn) {
              const ownerMatch = html.match(/ownerId\s*:\s*['"]?([1-9]\d*)['"]?/) || html.match(/"userId"\s*:\s*([1-9]\d*)/);
              const uid = ownerMatch ? ownerMatch[1] : '';
              const nameMatch =
                html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
                html.match(/"userName"\s*:\s*"([^"]+)"/) ||
                html.match(/class="[^"]*user-name[^"]*"[^>]*>([^<]+)</);
              let avatar =
                html.match(/"headImg"\s*:\s*"([^"]+)"/)?.[1] ||
                html.match(/"headUrl"\s*:\s*"([^"]+)"/)?.[1] ||
                html.match(/"avatar"\s*:\s*"([^"]+)"/)?.[1] ||
                null;
              let cookieUsername = '';
              if (userCookie && userCookie.value) {
                try { cookieUsername = decodeURIComponent(userCookie.value); } catch { cookieUsername = userCookie.value; }
              }
              let detectedName = isValidNowcoderNickname(nameMatch?.[1]) || isValidNowcoderNickname(cookieUsername);
              if (uid && !detectedName) {
                try {
                  const pRes = await fetch(`https://www.nowcoder.com/profile/${uid}`, {
                    method: 'GET',
                    credentials: 'include',
                    redirect: 'follow',
                    cache: 'no-store'
                  });
                  if (pRes.ok) {
                    const pInfo = extractNowcoderFromProfileHtml(await pRes.text());
                    if (pInfo.nickname) detectedName = pInfo.nickname;
                    if (!avatar && pInfo.avatar) avatar = pInfo.avatar;
                  }
                } catch {}
              }
              if (detectedName || uid) {
                return {
                  loggedIn: true,
                  userId: uid || (uidCookie ? uidCookie.value : ''),
                  username: detectedName || `用户${uid}`,
                  avatar
                };
              }
            }
          } catch (e) {}
        }
        return { loggedIn: false };
      } catch (e) {
        console.warn('[NiceMD Check Login] Nowcoder check error:', e);
        return { loggedIn: false };
      }
    }

    if (platformId === 'aliyun') {
      try {
        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'aliyun.com', storeId: cookieStoreId } : { domain: 'aliyun.com' }
        ) || [];
        const active = cookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        const hasTicket = active.some(c =>
          (c.name === 'login_aliyunid_ticket' || c.name === 'aliyun_session' || c.name === 'login_aliyunid_pk') && c.value.trim().length > 10
        );
        const userCookie = active.find(c => c.name === 'login_aliyunid' && c.value);

        const response = await fetch('https://developer.aliyun.com/article/new', {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
        const finalUrl = response.url || '';
        if (!response.ok || finalUrl.includes('account.aliyun.com') || finalUrl.includes('/login')) {
          return { loggedIn: false };
        }
        const html = await response.text();
        const nickMatch = html.match(/"nickName":\s*"([^"]+)"/) || html.match(/"account":\s*"([^"]+)"/);
        if (nickMatch && nickMatch[1] && nickMatch[1] !== 'null') {
          return { loggedIn: true, username: nickMatch[1] };
        }
        // Only trust remembered login_aliyunid cookie when an active session ticket cookie also exists
        if (hasTicket && userCookie) {
          let name = userCookie.value;
          try { name = decodeURIComponent(name); } catch {}
          return { loggedIn: true, username: name };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'leetcode') {
      const nowSec = Date.now() / 1000;
      const cookies = await getCookiesSafe(
        cookieStoreId ? { domain: 'leetcode.cn', storeId: cookieStoreId } : { domain: 'leetcode.cn' }
      ) || [];
      const activeCookies = cookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
      const csrfCookie = activeCookies.find(c => c.name === 'csrftoken');
      const sessionCookie = activeCookies.find(c => c.name === 'LEETCODE_SESSION' && c.value.trim().length > 20);

      try {
        const headers = {
          'content-type': 'application/json',
          'accept': 'application/json'
        };
        if (csrfCookie && csrfCookie.value) {
          headers['x-csrftoken'] = csrfCookie.value;
        }
        const response = await fetch('https://leetcode.cn/graphql/', {
          method: 'POST',
          credentials: 'include',
          headers,
          cache: 'no-store',
          body: JSON.stringify({
            query: "query userStatus { userStatus { isSignedIn username userSlug avatar } }"
          })
        });
        if (response.ok) {
          const json = await response.json().catch(() => null);
          if (json && json.data && json.data.userStatus) {
            const u = json.data.userStatus;
            if (u.isSignedIn === true) {
              return {
                loggedIn: true,
                userId: u.userSlug || u.username || '',
                username: u.username || u.userSlug || '力扣用户',
                avatar: u.avatar || null
              };
            }
            // Authoritative response: user is NOT signed in (never fall back to cookies!)
            return { loggedIn: false };
          }
        }
      } catch (e) {}

      // Network/WAF fallback ONLY: strictly require LEETCODE_SESSION (NEVER csrftoken, which guests always have!)
      if (sessionCookie) {
        return { loggedIn: true, username: '力扣创作者' };
      }
      return { loggedIn: false };
    }

    if (platformId === 'jianshu') {
      try {
        const res = await fetch('https://www.jianshu.com/author/notebooks', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const notebooks = await res.json().catch(() => null);
          if (Array.isArray(notebooks)) {
            let username = '简书创作者';
            let avatar = null;
            try {
              const profileRes = await fetch('https://www.jianshu.com/settings/basic.json', {
                method: 'GET',
                credentials: 'include',
                cache: 'no-store',
                headers: { 'accept': 'application/json' }
              });
              if (profileRes.ok) {
                const profile = await profileRes.json().catch(() => null);
                const data = profile?.data || profile;
                if (data?.nickname) username = data.nickname;
                if (data?.avatar) avatar = data.avatar;
              }
            } catch (e) {}
            return { loggedIn: true, userId: '', username, avatar };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'netease') {
      try {
        const res = await fetch('https://mp.163.com/wemedia/navinfo.do', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && (json.code === 1 || json.code === 200 || json.code === 0) && json.data && (json.data.wemediaId || json.data.tname)) {
            return {
              loggedIn: true,
              userId: String(json.data.wemediaId || ''),
              username: json.data.tname || json.data.name || '网易号创作者',
              avatar: json.data.icon || json.data.avatar || null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'douyin') {
      try {
        const nowSec = Date.now() / 1000;
        const [dyCookies, creatorCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { domain: 'douyin.com', storeId: cookieStoreId } : { domain: 'douyin.com' }),
          getCookiesSafe(cookieStoreId ? { domain: 'creator.douyin.com', storeId: cookieStoreId } : { domain: 'creator.douyin.com' })
        ]);
        const cookieMap = new Map();
        [...(dyCookies || []), ...(creatorCookies || [])].forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });
        const hasSession = !!(
          (cookieMap.get('sessionid') && cookieMap.get('sessionid').length > 10) ||
          (cookieMap.get('sessionid_ss') && cookieMap.get('sessionid_ss').length > 10) ||
          (cookieMap.get('sid_tt') && cookieMap.get('sid_tt').length > 10)
        );
        if (!hasSession) return { loggedIn: false };

        let authoritativeNotLogged = false;
        try {
          const creatorRes = await fetch('https://creator.douyin.com/web/api/media/user/info/', {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { 'accept': 'application/json' }
          });
          if (creatorRes.ok) {
            const json = await creatorRes.json().catch(() => null);
            const u = json?.user || json?.data?.user || json?.data;
            if (json && (json.status_code === 0 || json.code === 0) && u && (u.nickname || u.uid || u.sec_uid)) {
              return {
                loggedIn: true,
                userId: String(u.uid || u.sec_uid || ''),
                username: u.nickname || '抖音创作者',
                avatar: u.avatar_larger?.url_list?.[0] || u.avatar_thumb?.url_list?.[0] || u.avatar || null
              };
            }
            if (json && (json.status_code === 8 || json.status_code === 20003 || json.code === 401)) {
              authoritativeNotLogged = true;
            }
          }
        } catch (e) {}

        if (!authoritativeNotLogged) {
          try {
            const selfRes = await fetch('https://www.douyin.com/aweme/v1/web/user/profile/self/', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (selfRes.ok) {
              const json = await selfRes.json().catch(() => null);
              const u = json?.user;
              if (json && json.status_code === 0 && u && (u.uid || u.nickname)) {
                return {
                  loggedIn: true,
                  userId: String(u.uid || u.sec_uid || ''),
                  username: u.nickname || '抖音创作者',
                  avatar: u.avatar_thumb?.url_list?.[0] || null
                };
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'om') {
      try {
        const decodeOmString = (raw) => {
          if (!raw) return '';
          let s = String(raw).trim();
          if (s.includes('\\u') || s.includes('\\/')) {
            try { s = JSON.parse(`"${s.replace(/"/g, '\\"')}"`); } catch (e) {}
          }
          return s.trim();
        };

        const parseOmUserFromJson = (json) => {
          if (!json || typeof json !== 'object') return null;
          const code = json.code ?? json.ret ?? json.response?.code;
          if (code !== undefined && Number(code) !== 0 && code !== '0') return null;
          const d = json.data?.mediaInfo || json.data?.userInfo || json.data?.account || json.data || json;
          if (!d || typeof d !== 'object') return null;
          const uid = String(d.mediaId || d.media_id || d.uin || d.uid || d.id || '').trim();
          const name = decodeOmString(d.mediaName || d.media_name || d.name || d.nick || d.nickname || '');
          const avatar = decodeOmString(d.header || d.headImg || d.head_img || d.avatar || d.logo || '');
          if (uid || name) {
            return {
              loggedIn: true,
              userId: uid,
              username: name || '企鹅号创作者',
              avatar: avatar || null
            };
          }
          return null;
        };

        const parseOmUserFromHtml = (html) => {
          if (!html) return null;
          // Extract window.g_userInfo = {...}
          const gMatch = html.match(/(?:window\.)?g_userInfo\s*=\s*(\{[\s\S]*?\})\s*(?:;|\n|<\/script>)/);
          if (gMatch) {
            try {
              const parsed = JSON.parse(gMatch[1]);
              const uid = String(parsed.mediaId || parsed.media_id || parsed.uin || '').trim();
              const name = decodeOmString(parsed.mediaName || parsed.media_name || parsed.nick || '');
              const avatar = decodeOmString(parsed.header || parsed.headImg || parsed.avatar || '');
              if (uid || name) {
                return {
                  loggedIn: true,
                  userId: uid,
                  username: name || '企鹅号创作者',
                  avatar: avatar || null
                };
              }
            } catch (e) {}
          }
          const mediaIdMatch = html.match(/["']mediaId["']\s*:\s*["']?([A-Za-z0-9_-]{4,})["']?/);
          const mediaNameMatch = html.match(/["']mediaName["']\s*:\s*["']([^"']+)["']/);
          const headerMatch = html.match(/["']header["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/);
          const uid = mediaIdMatch ? mediaIdMatch[1].trim() : '';
          const name = mediaNameMatch ? decodeOmString(mediaNameMatch[1]) : '';
          const avatar = headerMatch ? decodeOmString(headerMatch[1]) : '';
          if (uid || name) {
            return {
              loggedIn: true,
              userId: uid,
              username: name || '企鹅号创作者',
              avatar: avatar || null
            };
          }
          return null;
        };

        // 1. Primary: SSR pages that embed window.g_userInfo when logged in and 302 -> /userAuth/index when logged out
        for (const pageUrl of ['https://om.qq.com/mindex/index', 'https://om.qq.com/']) {
          try {
            const res = await fetch(pageUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const finalUrl = (res.url || '').toLowerCase();
            if (finalUrl.includes('/userauth') || finalUrl.includes('/login')) {
              continue;
            }
            if (res.ok) {
              const html = await res.text();
              const parsed = parseOmUserFromHtml(html);
              if (parsed) return parsed;
              const isLoginPage = html.includes('login-wrapper') || html.includes('userAuth/index');
              if (!isLoginPage && html.includes('g_userInfo')) {
                return {
                  loggedIn: true,
                  userId: '',
                  username: '企鹅号创作者',
                  avatar: null
                };
              }
            }
          } catch (e) {}
        }

        // 2. Fallback: live JSON endpoints (302 -> /userAuth/index when logged out)
        for (const apiUrl of ['https://om.qq.com/HDMessage/HdMediaInfo', 'https://om.qq.com/account/accountSummary']) {
          try {
            const res = await fetch(apiUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store',
              headers: { 'accept': 'application/json', 'x-requested-with': 'XMLHttpRequest' }
            });
            const finalUrl = (res.url || '').toLowerCase();
            if (!res.ok || finalUrl.includes('/userauth') || finalUrl.includes('/login')) continue;
            const json = await res.json().catch(() => null);
            const parsed = parseOmUserFromJson(json);
            if (parsed) return parsed;
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'sspai') {
      try {
        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'sspai.com', storeId: cookieStoreId } : { domain: 'sspai.com' }
        ) || [];
        const active = cookies.filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        const tokenPriority = ['sspai_jwt_token', 'sspai_cross_token', 'jwt', 'token'];
        let jwt = '';
        for (const name of tokenPriority) {
          const found = active.find(c => c.name === name && c.value.trim().length > 10);
          if (found) {
            jwt = found.value.trim();
            break;
          }
        }
        const headers = { 'accept': 'application/json' };
        if (jwt) headers['Authorization'] = `Bearer ${jwt}`;
        const res = await fetch('https://sspai.com/api/v1/user/info/get', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          const d = json?.data;
          if (json && json.error === 0 && d && (d.id || d.nickname)) {
            const avatar = d.avatar
              ? (d.avatar.startsWith('http') ? d.avatar : `https://cdnfile.sspai.com/${d.avatar.replace(/^\/+/, '')}`)
              : null;
            return {
              loggedIn: true,
              userId: String(d.slug || d.id || ''),
              username: d.nickname || '少数派创作者',
              avatar
            };
          }
        }

        // Fallback: read ssToken from localStorage in any open sspai.com tab
        try {
          const tabs = await new Promise(resolve => {
            chrome.tabs.query({ url: ['https://sspai.com/*', 'https://*.sspai.com/*'] }, list => resolve(list || []));
          });
          for (const tab of tabs) {
            if (!tab || !tab.id) continue;
            const info = await new Promise(resolve => {
              let settled = false;
              const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 1500);
              chrome.tabs.sendMessage(tab.id, { type: 'NICEMD_GET_SSPAI_PROFILE' }, resp => {
                clearTimeout(timer);
                if (!settled) {
                  settled = true;
                  resolve(chrome.runtime.lastError ? null : resp);
                }
              });
            });
            if (info && info.ok && (info.userId || info.username)) {
              return {
                loggedIn: true,
                userId: String(info.userId || ''),
                username: info.username || '少数派创作者',
                avatar: info.avatar || null
              };
            }
          }
        } catch (tabErr) {}
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'smzdm') {
      try {
        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'smzdm.com', storeId: cookieStoreId } : { domain: 'smzdm.com' }
        ) || [];
        const hasSess = cookies.some(c => c && c.name === 'sess' && c.value && (!c.expirationDate || c.expirationDate > nowSec));
        if (!hasSess) return { loggedIn: false };

        const res = await fetch('https://zhiyou.smzdm.com/user/info/jsonp_get_current', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store'
        });
        if (res.ok) {
          const text = await res.text();
          const cleaned = text.trim().replace(/^[^(]*\(/, '').replace(/\)[^)]*$/, '');
          const json = JSON.parse(cleaned);
          if (json && Number(json.smzdm_id) > 0) {
            return {
              loggedIn: true,
              userId: String(json.smzdm_id),
              username: json.nickname || '什么值得买创作者',
              avatar: json.avatar || null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'twitter') {
      try {
        const nowSec = Date.now() / 1000;
        const [xUrlCookies, xCookies, twCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { url: 'https://x.com/', storeId: cookieStoreId } : { url: 'https://x.com/' }),
          getCookiesSafe(cookieStoreId ? { domain: 'x.com', storeId: cookieStoreId } : { domain: 'x.com' }),
          getCookiesSafe(cookieStoreId ? { domain: 'twitter.com', storeId: cookieStoreId } : { domain: 'twitter.com' })
        ]);
        // Prioritize exact https://x.com/ cookies so stale subdomain/twitter.com cookies never override active session
        const cookieMap = new Map();
        const mergeCookies = (list) => {
          (list || []).forEach(c => {
            if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
              cookieMap.set(c.name, c.value);
            }
          });
        };
        mergeCookies(twCookies);
        mergeCookies(xCookies);
        mergeCookies(xUrlCookies);

        // auth_token is HttpOnly and strictly issued only to authenticated X/Twitter sessions
        const authToken = cookieMap.get('auth_token') || '';
        if (authToken.trim().length < 16) {
          return { loggedIn: false };
        }
        const ct0 = cookieMap.get('ct0') || '';
        let twidRaw = cookieMap.get('twid') || '';
        try { twidRaw = decodeURIComponent(twidRaw); } catch {}
        const uidMatch = twidRaw.match(/u=(\d+)/);
        const uid = uidMatch ? uidMatch[1] : '';

        const formatXResult = (screenName, displayName, avatar) => {
          const handle = String(screenName || '').replace(/^@/, '').trim();
          const name = String(displayName || '').trim();
          let label = 'X 已登录';
          if (name && handle) {
            label = name.toLowerCase() === handle.toLowerCase() ? `@${handle}` : `${name} (@${handle})`;
          } else if (handle) {
            label = `@${handle}`;
          } else if (name) {
            label = name;
          }
          return {
            loggedIn: true,
            userId: handle || uid,
            username: label,
            avatar: avatar || null
          };
        };

        let explicitUnauthorized = false;
        const bearerToken = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
        if (ct0) {
          const xHeaders = {
            'accept': 'application/json',
            'x-csrf-token': ct0,
            'x-twitter-auth-type': 'OAuth2Session',
            'x-twitter-active-user': 'yes',
            'x-twitter-client-language': 'en',
            'authorization': bearerToken
          };

          // 1. Try verify_credentials (returns name, screen_name, and avatar)
          for (const credUrl of [
            'https://x.com/i/api/1.1/account/verify_credentials.json?include_entities=false&skip_status=true',
            'https://api.x.com/1.1/account/verify_credentials.json?include_entities=false&skip_status=true'
          ]) {
            try {
              const res = await fetch(credUrl, {
                method: 'GET',
                credentials: 'include',
                cache: 'no-store',
                headers: xHeaders
              });
              if (res.ok) {
                const json = await res.json().catch(() => null);
                if (json && (json.screen_name || json.name)) {
                  return formatXResult(json.screen_name, json.name, json.profile_image_url_https || null);
                }
              } else if (res.status === 401) {
                explicitUnauthorized = true;
              }
            } catch (e) {}
          }

          // 2. Try multi/list.json (returns logged-in account switcher list)
          try {
            const multiRes = await fetch('https://x.com/i/api/1.1/account/multi/list.json', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: xHeaders
            });
            if (multiRes.ok) {
              const multiJson = await multiRes.json().catch(() => null);
              const users = Array.isArray(multiJson?.users) ? multiJson.users : [];
              const matched = (uid && users.find(u => String(u.id_str || u.id) === uid)) || (users.length === 1 ? users[0] : null);
              if (matched && (matched.screen_name || matched.name)) {
                return formatXResult(matched.screen_name, matched.name, matched.profile_image_url_https || null);
              }
            }
          } catch (e) {}

          // 3. Try account/settings.json (returns screen_name)
          try {
            const res = await fetch('https://x.com/i/api/1.1/account/settings.json', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: xHeaders
            });
            if (res.ok) {
              const json = await res.json().catch(() => null);
              if (json && json.screen_name) {
                return formatXResult(json.screen_name, '', null);
              }
            } else if (res.status === 401) {
              explicitUnauthorized = true;
            }
          } catch (e) {}
        }

        // 4. Parse SSR window.__INITIAL_STATE__ from https://x.com/home (matches active session user_id / twid uid)
        try {
          const homeRes = await fetch('https://x.com/home', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store'
          });
          const finalUrl = homeRes.url || '';
          if (finalUrl.includes('/i/flow/login') || finalUrl.includes('/login')) {
            return { loggedIn: false };
          }
          if (homeRes.ok) {
            const html = await homeRes.text();
            const marker = 'window.__INITIAL_STATE__=';
            const startIdx = html.indexOf(marker);
            if (startIdx !== -1) {
              const jsonStart = html.indexOf('{', startIdx + marker.length);
              if (jsonStart !== -1) {
                let depth = 0;
                let inStr = false;
                let esc = false;
                let jsonEnd = -1;
                const limit = Math.min(html.length, jsonStart + 400000);
                for (let i = jsonStart; i < limit; i++) {
                  const ch = html[i];
                  if (inStr) {
                    if (esc) { esc = false; }
                    else if (ch === '\\') { esc = true; }
                    else if (ch === '"') { inStr = false; }
                  } else {
                    if (ch === '"') { inStr = true; }
                    else if (ch === '{') { depth++; }
                    else if (ch === '}') {
                      depth--;
                      if (depth === 0) { jsonEnd = i + 1; break; }
                    }
                  }
                }
                if (jsonEnd !== -1) {
                  const state = JSON.parse(html.slice(jsonStart, jsonEnd));
                  const targetUid = String(state?.session?.user_id || uid || '');
                  const userMap = state?.entities?.users?.entities || {};
                  const u = targetUid ? userMap[targetUid] : null;
                  if (u && (u.screen_name || u.name)) {
                    return formatXResult(u.screen_name, u.name, u.profile_image_url_https || null);
                  }
                }
              }
            }
          }
        } catch (e) {}

        // 5. Query any already-open x.com / twitter.com tab for its DOM account switcher info
        try {
          const xTabs = await new Promise((resolve) => {
            chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] }, (tabs) => {
              resolve(Array.isArray(tabs) ? tabs : []);
            });
          });
          for (const tab of xTabs) {
            if (!tab || !tab.id) continue;
            const tabRes = await new Promise((resolve) => {
              try {
                chrome.tabs.sendMessage(tab.id, { type: 'NICEMD_GET_X_PROFILE' }, (resp) => {
                  if (chrome.runtime.lastError) resolve(null);
                  else resolve(resp || null);
                });
              } catch (e) {
                resolve(null);
              }
            });
            if (tabRes && tabRes.ok && (tabRes.screenName || tabRes.displayName)) {
              return formatXResult(tabRes.screenName, tabRes.displayName, tabRes.avatar || null);
            }
          }
        } catch (e) {}

        if (explicitUnauthorized) {
          return { loggedIn: false };
        }

        // Never fabricate synthetic numeric usernames like "X 用户 1234"
        return {
          loggedIn: true,
          userId: uid,
          username: 'X 已登录',
          avatar: null
        };
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'facebook') {
      try {
        const nowSec = Date.now() / 1000;
        const [domainCookies, urlCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { domain: 'facebook.com', storeId: cookieStoreId } : { domain: 'facebook.com' }),
          getCookiesSafe(cookieStoreId ? { url: 'https://www.facebook.com/', storeId: cookieStoreId } : { url: 'https://www.facebook.com/' })
        ]);
        const cookieMap = new Map();
        [...(domainCookies || []), ...(urlCookies || [])].forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });
        const cUser = (cookieMap.get('c_user') || '').trim();
        const xs = (cookieMap.get('xs') || '').trim();
        if (!/^\d+$/.test(cUser) || cUser === '0' || xs.length < 5) {
          return { loggedIn: false };
        }

        const fbCacheKey = 'nicemd_fb_profile_cache_v1';
        const saveFbProfileCache = async (uid, username, avatar) => {
          if (!uid || !username || /^(?:Facebook\s*已登录|Facebook 用户.*)$/.test(username)) return;
          await new Promise(resolve => {
            chrome.storage.local.get([fbCacheKey], (res) => {
              const map = (res && res[fbCacheKey] && typeof res[fbCacheKey] === 'object') ? res[fbCacheKey] : {};
              map[String(uid)] = { userId: String(uid), username, avatar: avatar || null, updatedAt: Date.now() };
              chrome.storage.local.set({ [fbCacheKey]: map }, resolve);
            });
          });
        };

        const decodeJsonString = (raw) => {
          if (!raw) return '';
          try {
            return JSON.parse(`"${raw}"`);
          } catch (e) {
            return raw;
          }
        };

        // 1. Check cached real display name for this exact c_user
        const cachedFb = await new Promise(resolve => {
          chrome.storage.local.get([fbCacheKey], (res) => {
            const map = res && res[fbCacheKey];
            const entry = map && map[cUser];
            resolve(entry && entry.username ? entry : null);
          });
        });

        // 2. Query any already-open facebook.com tab (runs same-origin -> CurrentUserInitialData NAME)
        try {
          const fbTabs = await new Promise((resolve) => {
            chrome.tabs.query({ url: ['https://www.facebook.com/*', 'https://m.facebook.com/*', 'https://facebook.com/*'] }, (tabs) => {
              resolve(Array.isArray(tabs) ? tabs : []);
            });
          });
          for (const tab of fbTabs) {
            if (!tab || !tab.id) continue;
            const tabRes = await new Promise((resolve) => {
              let settled = false;
              const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 1800);
              try {
                chrome.tabs.sendMessage(tab.id, { type: 'NICEMD_GET_FB_PROFILE' }, (resp) => {
                  clearTimeout(timer);
                  if (!settled) {
                    settled = true;
                    resolve(chrome.runtime.lastError ? null : (resp || null));
                  }
                });
              } catch (e) {
                clearTimeout(timer);
                if (!settled) { settled = true; resolve(null); }
              }
            });
            if (tabRes && tabRes.loggedOut) {
              return { loggedIn: false };
            }
            if (tabRes && tabRes.ok && tabRes.displayName) {
              await saveFbProfileCache(tabRes.userId || cUser, tabRes.displayName, tabRes.avatar || null);
              return {
                loggedIn: true,
                userId: tabRes.userId || cUser,
                username: tabRes.displayName,
                avatar: tabRes.avatar || null
              };
            }
          }
        } catch (e) {}

        if (cachedFb && cachedFb.username && !/^(?:Facebook\s*已登录|Facebook 用户.*)$/.test(cachedFb.username)) {
          return {
            loggedIn: true,
            userId: cUser,
            username: cachedFb.username,
            avatar: cachedFb.avatar || null
          };
        }

        // 3. Direct fetch fallback (note Meta returns HTTP 400 on Sec-Fetch-Site: cross-site in extension SW)
        try {
          const res = await fetch('https://www.facebook.com/', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store'
          });
          const finalUrl = (res.url || '').toLowerCase();
          if (finalUrl.includes('/login') || finalUrl.includes('/checkpoint')) {
            return { loggedIn: false };
          }
          if (res.ok) {
            const html = await res.text();
            const uidMatch = html.match(/"USER_ID":"(\d+)"/);
            if (uidMatch && uidMatch[1] === '0') {
              return { loggedIn: false };
            }
            const nameMatch = html.match(/"NAME":"((?:\\.|[^"])+)"/) || html.match(/"SHORT_NAME":"((?:\\.|[^"])+)"/);
            const displayName = nameMatch ? decodeJsonString(nameMatch[1]).trim() : '';
            if (displayName) {
              await saveFbProfileCache(cUser, displayName, null);
              return {
                loggedIn: true,
                userId: cUser,
                username: displayName,
                avatar: null
              };
            }
          }
        } catch (e) {}

        // 4. One-time silent background navigation probe to bypass Meta's Sec-Fetch-Site: cross-site 400 block
        if (!self.__nicemdFbProbeInFlight) {
          self.__nicemdFbProbeInFlight = true;
          let probeTabId = null;
          try {
            const tab = await new Promise(resolve => {
              chrome.tabs.create({ url: 'https://www.facebook.com/me', active: false }, (t) => {
                resolve(chrome.runtime.lastError ? null : (t || null));
              });
            });
            if (tab && tab.id) {
              probeTabId = tab.id;
              const loadedUrl = await new Promise(resolve => {
                let done = false;
                const finish = (u) => {
                  if (done) return;
                  done = true;
                  chrome.tabs.onUpdated.removeListener(onUpd);
                  clearTimeout(timer);
                  resolve(u || '');
                };
                const onUpd = (tid, info, tObj) => {
                  if (tid !== probeTabId) return;
                  if (info.status === 'complete') finish((tObj && tObj.url) || '');
                };
                const timer = setTimeout(() => finish(''), 5500);
                chrome.tabs.onUpdated.addListener(onUpd);
              });
              if (loadedUrl.toLowerCase().includes('/login') || loadedUrl.toLowerCase().includes('/checkpoint')) {
                return { loggedIn: false };
              }
              await new Promise(r => setTimeout(r, 300));
              const probeRes = await new Promise(resolve => {
                let settled = false;
                const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 2000);
                chrome.tabs.sendMessage(probeTabId, { type: 'NICEMD_GET_FB_PROFILE' }, (resp) => {
                  clearTimeout(timer);
                  if (!settled) {
                    settled = true;
                    resolve(chrome.runtime.lastError ? null : (resp || null));
                  }
                });
              });
              if (probeRes && probeRes.loggedOut) {
                return { loggedIn: false };
              }
              if (probeRes && probeRes.ok && probeRes.displayName) {
                await saveFbProfileCache(probeRes.userId || cUser, probeRes.displayName, probeRes.avatar || null);
                return {
                  loggedIn: true,
                  userId: probeRes.userId || cUser,
                  username: probeRes.displayName,
                  avatar: probeRes.avatar || null
                };
              }
            }
          } catch (e) {
          } finally {
            if (probeTabId) {
              try { chrome.tabs.remove(probeTabId, () => void chrome.runtime.lastError); } catch (e) {}
            }
            self.__nicemdFbProbeInFlight = false;
          }
        }

        return {
          loggedIn: true,
          userId: cUser,
          username: `Facebook (${cUser.slice(-4)})`,
          avatar: null
        };
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'instagram') {
      try {
        const nowSec = Date.now() / 1000;
        const [domainCookies, urlCookies] = await Promise.all([
          getCookiesSafe(cookieStoreId ? { domain: 'instagram.com', storeId: cookieStoreId } : { domain: 'instagram.com' }),
          getCookiesSafe(cookieStoreId ? { url: 'https://www.instagram.com/', storeId: cookieStoreId } : { url: 'https://www.instagram.com/' })
        ]);
        const cookieMap = new Map();
        [...(domainCookies || []), ...(urlCookies || [])].forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });
        const sessionId = (cookieMap.get('sessionid') || '').trim();
        const dsUserId = (cookieMap.get('ds_user_id') || '').trim();
        const csrf = (cookieMap.get('csrftoken') || '').trim();
        const igCacheKey = 'nicemd_ig_profile_cache_v1';

        const saveIgProfileCache = async (uid, username, avatar) => {
          if (!uid || !username || /^Instagram\s*\(\d+\)$/.test(username)) return;
          await new Promise(resolve => {
            chrome.storage.local.get([igCacheKey], (res) => {
              const map = (res && res[igCacheKey] && typeof res[igCacheKey] === 'object') ? res[igCacheKey] : {};
              map[String(uid)] = { userId: String(uid), username, avatar: avatar || null, updatedAt: Date.now() };
              chrome.storage.local.set({ [igCacheKey]: map }, resolve);
            });
          });
        };

        const hasCookieSignal = sessionId.length >= 10 || /^\d+$/.test(dsUserId);

        // 1. Fetch www.instagram.com/ HTML (returns HTTP 200 cross-site and embeds PolarisViewer / CurrentUserInitialData)
        if (hasCookieSignal) {
          try {
            const homeRes = await fetch('https://www.instagram.com/', {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            if (homeRes.ok) {
              const html = await homeRes.text();
              const pvMatch = html.match(/"PolarisViewer",\[\],\{"data":(\{[\s\S]*?\}),"id":(?:"([^"]*)"|null)/);
              if (pvMatch && pvMatch[1] && pvMatch[1] !== 'null') {
                try {
                  const d = JSON.parse(pvMatch[1]);
                  if (d && (d.username || d.full_name)) {
                    const display = d.username ? `@${d.username}` : d.full_name;
                    const uid = String(d.id || pvMatch[2] || dsUserId || d.username || '');
                    const avatar = d.profile_pic_url || null;
                    await saveIgProfileCache(uid, display, avatar);
                    if (dsUserId) await saveIgProfileCache(dsUserId, display, avatar);
                    return { loggedIn: true, userId: d.username || uid, username: display, avatar };
                  }
                } catch (e) {}
              }
              const viewerUsernameMatch = html.match(/"viewer":\{[^}]*?"username":"([^"]+)"/);
              if (viewerUsernameMatch && viewerUsernameMatch[1]) {
                const uname = viewerUsernameMatch[1];
                const display = `@${uname}`;
                await saveIgProfileCache(dsUserId || uname, display, null);
                return { loggedIn: true, userId: uname, username: display, avatar: null };
              }
              const cuidMatch = html.match(/"CurrentUserInitialData",\[\],(\{[^}]+\})/);
              if (cuidMatch) {
                try {
                  const cuid = JSON.parse(cuidMatch[1]);
                  if (cuid && cuid.USER_ID && cuid.USER_ID !== '0' && (cuid.NAME || cuid.SHORT_NAME)) {
                    const display = cuid.NAME || cuid.SHORT_NAME;
                    await saveIgProfileCache(dsUserId || cuid.USER_ID, display, null);
                    return { loggedIn: true, userId: String(cuid.USER_ID), username: display, avatar: null };
                  }
                } catch (e) {}
              }
            }
          } catch (e) {}
        }

        // 2. Try Instagram API (in case same-site or header rules allow)
        if (hasCookieSignal) {
          try {
            const res = await fetch('https://www.instagram.com/api/v1/accounts/current_user/?edit=true', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: {
                'accept': 'application/json',
                'x-ig-app-id': '936619743392459',
                'x-requested-with': 'XMLHttpRequest',
                ...(csrf ? { 'x-csrftoken': csrf } : {})
              }
            });
            if (res.ok) {
              const json = await res.json().catch(() => null);
              const u = json?.user;
              if (u && (u.username || u.full_name)) {
                const display = u.username ? `@${u.username}` : u.full_name;
                await saveIgProfileCache(dsUserId || u.pk || u.username, display, u.profile_pic_url || null);
                return {
                  loggedIn: true,
                  userId: u.username || dsUserId,
                  username: display,
                  avatar: u.profile_pic_url || null
                };
              }
            }
            if (res.status === 401) {
              return { loggedIn: false };
            }
          } catch (e) {}
        }

        // 3. Query any already-open instagram.com tab (runs same-origin -> clean API + PolarisViewer)
        try {
          const igTabs = await new Promise((resolve) => {
            chrome.tabs.query({ url: ['https://www.instagram.com/*', 'https://instagram.com/*'] }, (tabs) => {
              resolve(Array.isArray(tabs) ? tabs : []);
            });
          });
          for (const tab of igTabs) {
            if (!tab || !tab.id) continue;
            const tabRes = await new Promise((resolve) => {
              let settled = false;
              const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 1800);
              chrome.tabs.sendMessage(tab.id, { type: 'NICEMD_GET_IG_PROFILE' }, (resp) => {
                clearTimeout(timer);
                if (!settled) {
                  settled = true;
                  resolve(chrome.runtime.lastError ? null : (resp || null));
                }
              });
            });
            if (tabRes && tabRes.ok && tabRes.username) {
              await saveIgProfileCache(dsUserId || tabRes.userId || tabRes.username, tabRes.username, tabRes.avatar || null);
              return {
                loggedIn: true,
                userId: tabRes.userId || dsUserId || tabRes.username,
                username: tabRes.username,
                avatar: tabRes.avatar || null
              };
            }
          }
        } catch (e) {}

        // 4. Check cached profile if session cookies exist
        if (hasCookieSignal) {
          const cachedIg = await new Promise(resolve => {
            chrome.storage.local.get([igCacheKey], (res) => {
              const map = res && res[igCacheKey];
              const entry = (dsUserId && map && map[dsUserId]) || (map && Object.values(map)[0]) || null;
              resolve(entry && entry.username ? entry : null);
            });
          });
          if (cachedIg) {
            return {
              loggedIn: true,
              userId: cachedIg.userId || dsUserId,
              username: cachedIg.username,
              avatar: cachedIg.avatar || null
            };
          }
          if (dsUserId) {
            return {
              loggedIn: true,
              userId: dsUserId,
              username: `Instagram (${dsUserId.slice(-4)})`,
              avatar: null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'medium') {
      try {
        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'medium.com', storeId: cookieStoreId } : { domain: 'medium.com' }
        ) || [];
        const cookieMap = new Map();
        cookies.forEach(c => {
          if (c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec)) {
            cookieMap.set(c.name, c.value);
          }
        });
        if (!cookieMap.get('sid') || !cookieMap.get('uid')) {
          return { loggedIn: false };
        }
        const res = await fetch('https://medium.com/me?format=json', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const raw = await res.text();
          const cleaned = raw.replace(/^\)\]\}\}while\(1\);<\/x>/, '');
          const json = JSON.parse(cleaned);
          const u = json?.payload?.value;
          if (u && (u.userId || u.username || u.name)) {
            return {
              loggedIn: true,
              userId: u.username || u.userId || '',
              username: u.name || (u.username ? `@${u.username}` : 'Medium Writer'),
              avatar: u.imageId ? `https://miro.medium.com/v2/resize:fill:88:88/${u.imageId}` : null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'devto') {
      try {
        // 1. Forem / Dev.to async_info/base_data returns current user JSON when signed in
        try {
          const infoRes = await fetch('https://dev.to/async_info/base_data', {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { 'accept': 'application/json' }
          });
          if (infoRes.ok) {
            const infoJson = await infoRes.json().catch(() => null);
            const rawUser = infoJson?.user;
            const u = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
            if (u && (u.id || u.username || u.name)) {
              return {
                loggedIn: true,
                userId: u.username || String(u.id || ''),
                username: u.name || (u.username ? `@${u.username}` : 'Dev.to Author'),
                avatar: u.profile_image_90 || null
              };
            }
          }
        } catch (e) {}

        // 2. Fallback to /new HTML (data-user or meta[name="user-signed-in"])
        const res = await fetch('https://dev.to/new', {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
        const finalUrl = res.url || '';
        if (!res.ok || finalUrl.includes('/enter') || finalUrl.includes('/magic_links')) {
          return { loggedIn: false };
        }
        const html = await res.text();
        const dataUserMatch = html.match(/data-user="([^"]+)"/);
        if (dataUserMatch && dataUserMatch[1]) {
          const decoded = dataUserMatch[1]
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&#39;/g, "'");
          const u = JSON.parse(decoded);
          if (u && (u.id || u.username || u.name)) {
            return {
              loggedIn: true,
              userId: u.username || String(u.id || ''),
              username: u.name || u.username || 'Dev.to Author',
              avatar: u.profile_image_90 || null
            };
          }
        }
        const signedInMeta = /<meta[^>]+name="user-signed-in"[^>]+content="true"/i.test(html)
          || /data-user-status="logged-in"/i.test(html);
        if (signedInMeta) {
          try {
            const meRes = await fetch('https://dev.to/api/users/me', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (meRes.ok) {
              const u = await meRes.json().catch(() => null);
              if (u && (u.id || u.username || u.name)) {
                return {
                  loggedIn: true,
                  userId: u.username || String(u.id || ''),
                  username: u.name || u.username || 'Dev.to Author',
                  avatar: u.profile_image || u.profile_image_90 || null
                };
              }
            }
          } catch (e) {}
          return {
            loggedIn: true,
            userId: '',
            username: 'Dev.to 已登录',
            avatar: null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'substack') {
      try {
        const nowSec = Date.now() / 1000;
        const cookies = await getCookiesSafe(
          cookieStoreId ? { domain: 'substack.com', storeId: cookieStoreId } : { domain: 'substack.com' }
        ) || [];
        const hasAuthCookie = cookies.some(c =>
          c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec) &&
          (c.name.includes('substack.sid') || c.name === 'substack.lli' || c.name === 'connect.sid')
        );
        if (!hasAuthCookie) return { loggedIn: false };

        const extractSubstackPreloads = (html) => {
          if (!html) return null;
          const match = html.match(/<script[^>]*id="preloads-json"[^>]*>([\s\S]*?)<\/script>/i);
          if (match && match[1]) {
            try {
              const preloads = JSON.parse(match[1].trim());
              const u = preloads?.profile || preloads?.user || null;
              const userIdNum = preloads?.userSettings?.user_id || u?.id || '';
              if (preloads?.confirmedLogin === true || u?.id || u?.handle || userIdNum) {
                return {
                  loggedIn: true,
                  userId: u?.handle || (userIdNum ? String(userIdNum) : ''),
                  username: u?.name || (u?.handle ? `@${u.handle}` : '') || 'Substack Writer',
                  avatar: u?.photo_url || null
                };
              }
              if (preloads?.confirmedLogin === false) {
                return { loggedIn: false, explicit: true };
              }
            } catch (e) {}
          }
          return null;
        };

        let explicitLoggedOut = false;
        let settingsOpenedWithoutRedirect = false;
        for (const probeUrl of ['https://substack.com/settings', 'https://substack.com/inbox', 'https://substack.com/']) {
          try {
            const res = await fetch(probeUrl, {
              method: 'GET',
              credentials: 'include',
              redirect: 'follow',
              cache: 'no-store'
            });
            const finalUrl = (res.url || '').toLowerCase();
            if (finalUrl.includes('/account/login') || finalUrl.includes('/sign-in')) {
              explicitLoggedOut = true;
              continue;
            }
            if (res.ok) {
              if (probeUrl.endsWith('/settings')) {
                settingsOpenedWithoutRedirect = true;
              }
              const html = await res.text();
              const parsed = extractSubstackPreloads(html);
              if (parsed?.loggedIn) return parsed;
              if (parsed?.explicit) explicitLoggedOut = true;
            }
          } catch (e) {}
        }

        const hasStrongSid = cookies.some(c =>
          c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec) &&
          (c.name.includes('substack.sid') || (c.name === 'substack.lli' && c.value === '1'))
        );
        if (settingsOpenedWithoutRedirect && !explicitLoggedOut && hasStrongSid) {
          return {
            loggedIn: true,
            userId: '',
            username: 'Substack 已登录',
            avatar: null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'dayu') {
      try {
        const res = await fetch('https://mp.dayu.com/dashboard/index', {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
        const finalUrl = res.url || '';
        if (!res.ok || finalUrl.includes('login') || finalUrl.includes('passport') || finalUrl.includes('logout')) {
          return { loggedIn: false };
        }
        const html = await res.text();
        if (/mp\.dayu\.com\/logout\?backurl/i.test(html)) {
          return { loggedIn: false };
        }
        const decodeEsc = (raw) => raw
          ? String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/')
          : '';
        const wmidMatch = html.match(/wmid['"]?\s*[:=]\s*['"]([^'"]+)['"]/i);
        const nameMatch = html.match(/weMediaName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/wmName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/nickName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/accountName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i);
        const avatarMatch = html.match(/wmAvator['"]?\s*[:=]\s*['"](https?:\\?\/\\?\/[^'"]+)['"]/i)
          || html.match(/avatar['"]?\s*[:=]\s*['"](https?:\\?\/\\?\/[^'"]+)['"]/i);
        if (wmidMatch || nameMatch) {
          return {
            loggedIn: true,
            userId: wmidMatch ? wmidMatch[1] : '',
            username: decodeEsc(nameMatch ? nameMatch[1] : '') || '大鱼号创作者',
            avatar: avatarMatch ? decodeEsc(avatarMatch[1]) : null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'yidian') {
      const decodeEsc = (raw) => raw
        ? String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/')
        : '';
      const extractBalancedObj = (src, startIdx) => {
        if (startIdx < 0 || src[startIdx] !== '{') return null;
        let depth = 0, inStr = false, esc = false;
        for (let i = startIdx; i < src.length && i < startIdx + 8000; i++) {
          const ch = src[i];
          if (inStr) {
            if (esc) esc = false;
            else if (ch === '\\') esc = true;
            else if (ch === '"') inStr = false;
          } else {
            if (ch === '"') inStr = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) return src.slice(startIdx, i + 1);
            }
          }
        }
        return null;
      };
      try {
        // 1. Primary (Wechatsync YiDian.js): parse window.mpuser / #__val_ from mp.yidianzixun.com/
        try {
          const homeRes = await fetch('https://mp.yidianzixun.com/', {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store'
          });
          const homeUrl = homeRes.url || '';
          if (homeRes.ok && !homeUrl.includes('login')) {
            const html = await homeRes.text();
            // Try balanced JSON extraction for window.mpuser or #__val_
            const mpKey = html.match(/window\.mpuser\s*=\s*\{/);
            if (mpKey) {
              const rawObj = extractBalancedObj(html, mpKey.index + mpKey[0].length - 1);
              if (rawObj) {
                try {
                  const obj = JSON.parse(rawObj);
                  if (obj && (obj.media_name || obj.id)) {
                    return {
                      loggedIn: true,
                      userId: String(obj.id || obj.media_id || ''),
                      username: obj.media_name || obj.name || '一点号创作者',
                      avatar: obj.media_pic ? decodeEsc(obj.media_pic) : null
                    };
                  }
                } catch (e) {}
              }
            }
            const valMatch = html.match(/id=["']__val_["'][^>]*>([\s\S]*?)<\//i);
            const rawBlock = valMatch ? valMatch[1] : html;
            const idMatch = rawBlock.match(/["']?id["']?\s*:\s*["']?(\d{4,})["']?/);
            const nameMatch = rawBlock.match(/["']?media_name["']?\s*:\s*["']([^"']+)["']/);
            const picMatch = rawBlock.match(/["']?media_pic["']?\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/);
            if (nameMatch || (valMatch && idMatch)) {
              return {
                loggedIn: true,
                userId: idMatch ? String(idMatch[1]) : '',
                username: decodeEsc(nameMatch ? nameMatch[1] : '') || '一点号创作者',
                avatar: picMatch ? decodeEsc(picMatch[1]) : null
              };
            }
          }
        } catch (e) {}

        // 2. Fallback: Account API (strictly reject status === 'failed' or non-zero errorCode)
        const res = await fetch('https://mp.yidianzixun.com/model/Account?action=get_account_info', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store'
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && json.status !== 'failed' && (!json.errorCode || json.errorCode === 0)) {
            const data = json.data || json.result || json;
            if (data && (data.media_id || data.uid || data.id || data.name || data.media_name)) {
              return {
                loggedIn: true,
                userId: String(data.media_id || data.uid || data.id || ''),
                username: data.media_name || data.name || data.nickname || '一点号创作者',
                avatar: data.avatar || data.media_pic || data.logo || null
              };
            }
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    if (platformId === 'sohufocus') {
      const decodeFocusText = (raw) => {
        if (!raw) return '';
        return String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      };
      const parseFocusUser = (json) => {
        if (!json || typeof json !== 'object') return null;
        const okCode = json.code === 200 || json.code === 0 || json.errorCode === 0 || json.status === 1;
        if (!okCode) return null;
        const u = json.data;
        if (!u || typeof u !== 'object') return null;
        const uid = u.uid || u.userId || u.id || u.passportId || '';
        const name = decodeFocusText(u.accountName || u.nickName || u.userName || u.name || '');
        const avatar = u.avatar || u.headImg || u.headUrl || u.logo || null;
        if (!uid && !name) return null;
        return {
          loggedIn: true,
          userId: String(uid || ''),
          username: name || String(uid) || '搜狐焦点创作者',
          avatar: avatar || null
        };
      };
      const focusEndpoints = [
        'https://mp-fe-pc.focus.cn/user/status',
        'https://login.focus.cn/passport/getUserInfo',
        'https://u.focus.cn/api/v1/user'
      ];
      for (const ep of focusEndpoints) {
        try {
          const res = await fetch(ep, {
            method: 'GET',
            credentials: 'include',
            redirect: 'follow',
            cache: 'no-store',
            headers: { Accept: 'application/json, text/plain, */*' }
          });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const parsed = parseFocusUser(json);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
      return { loggedIn: false };
    }

    if (platformId === 'wordpress' || platformId === 'typecho' || platformId === 'metaweblog') {
      try {
        const stored = await new Promise((resolve) => {
          chrome.storage.local.get(['nicemd_cms_configs_v1'], (r) => resolve(r || {}));
        });
        const cfg = stored?.nicemd_cms_configs_v1?.[platformId];
        if (cfg && cfg.url && cfg.username && cfg.password) {
          let host = cfg.url;
          try { host = new URL(cfg.url).hostname; } catch {}
          return {
            loggedIn: true,
            userId: cfg.username,
            username: `${cfg.username} @ ${host}`,
            siteUrl: cfg.url,
            avatar: null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    return { loggedIn: false };
  } catch (err) {
    console.log(`[NiceMD Check Login] Safe fallback triggered for ${platformId}:`, err.message);
    return { loggedIn: false, error: err.message };
  }
}

// Fallback method to open tab and let content-automation.js execute DOM injection
function fallbackToTabPublish(platform, title, markdown, html, cover, sendResponse) {
  getNormalizedPlatformsConfig((configList) => {
    const targetPlatform = configList.find(p => p.id === platform);
    const defaultPlatform = DEFAULT_PLATFORMS_CONFIG.find(p => p.id === platform);
    let url = targetPlatform ? targetPlatform.writeUrl : (defaultPlatform ? defaultPlatform.writeUrl : null);
    if (platform === 'sohu' && (!url || /\/mpbp\/bp\/article\/write|\/addmoment\b/i.test(url))) {
      url = 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1';
    }
    fallbackToTabPublishWithUrl(url, platform, title, markdown, html, cover, sendResponse);
  });
}

function fallbackToTabPublishWithUrl(url, platform, title, markdown, html, cover, sendResponse) {
  if (platform === 'sohu' && url && /\/mpbp\/bp\/article\/write|\/addmoment\b/i.test(url)) {
    url = 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1';
  }
  if (!url) {
    sendResponse({ success: true, localOnly: true });
    return;
  }

  // Save article details in storage keyed by platform
  chrome.storage.local.set({ 
    [`pending_publish_${platform}`]: {
      title,
      markdown,
      html,
      cover,
      timestamp: Date.now()
    }
  }, () => {
    // Open target write page
    chrome.tabs.create({ url }, (tab) => {
      const tabId = tab ? tab.id : null;
      sendResponse({ success: true, postUrl: url, tabId: tabId, tabOpened: true, requiresTabFill: true, fallback: true });
    });
  });
}

