/**
 * Content Automation Script
 * Injected on target editor pages to inject the saved article payload.
 */

const SELECTORS = {
  wechat: {
    title: '.title-editor__input .ProseMirror, .title-editor__input [contenteditable="true"], #title, #js_title, #js_article_title',
    editor: '.rich_media_content .ProseMirror, .rich_media_content [contenteditable="true"], body.view, body[contenteditable="true"]',
    format: 'text/html'
  },
  zhihu: {
    title: '.WriteIndex-titleInput textarea, .WriteIndex-titleInput .Input, textarea.Input, textarea[placeholder*="请输入标题"], [placeholder*="请输入标题"]',
    editor: '.public-DraftEditor-content, .DraftEditor-root [contenteditable="true"], [role="textbox"], .Editable-content',
    cover: 'input.UploadPicture-input, label.UploadPicture-wrapper input, .UploadPicture-wrapper input[type="file"], label.UploadPicture-wrapper input[type="file"], .WriteCover input[type="file"], .WriteCover-uploadWrapper input[type="file"], .WriteCover-wrapper input[type="file"], label.WriteCover input[type="file"], input[accept*=".jpeg"], input[accept*=".png"]',
    format: 'text/plain'
  },
  juejin: {
    title: 'input.title-input, [placeholder*="文章标题"]',
    editor: '.cm-content, .bytemd-editor [contenteditable="true"], .cm-editor [contenteditable="true"], .bytemd-editor textarea',
    format: 'text/plain'
  },
  csdn: {
    title: 'input.article-bar__title, #txtTitle, [placeholder*="标题"]',
    editor: 'body.cke_editable, .cke_editable, .CodeMirror textarea, .cm-content, .ck-editor__editable, .ck-content, .editor__inner, .editor textarea, #editor textarea, .editor [contenteditable="true"], .markdown-editor-content textarea',
    format: 'text/plain'
  },
  cnblogs: {
    title: '#txt-title, [placeholder*="标题"], .post-title-input',
    editor: '#Editor_Edit_EditorBody, .editor-textarea, textarea, .cm-content, #editor-content',
    format: 'text/plain'
  },
  baijiahao: {
    title: '.client_pages_edit_components_titleInput textarea, .client_pages_edit_components_titleInput input, .client_pages_edit_components_titleInput [contenteditable="true"], [class*="titleInput"] textarea, [class*="titleInput"] input, [class*="titleInput"] [contenteditable="true"], .editor-title input, .editor-title textarea, textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"], #title-input',
    editor: '#ueditor_0, .edui-editor-iframeholder iframe, .ProseMirror[contenteditable="true"], .ueditor-content, [contenteditable="true"]',
    cover: '.client_pages_edit_components_coverImages input[type="file"], [class*="coverImages"] input[type="file"], [class*="cover"] input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  bilibili: {
    title: '.title-input, input[placeholder*="请输入标题"]',
    editor: '.ProseMirror, [contenteditable="true"], .editor-content',
    format: 'text/plain'
  },
  eastmoney: {
    title: '.title_area input[placeholder*="标题"], input[placeholder="标题(1-64字)"], .title_area input, [placeholder*="标题"], .title-input',
    editor: '#editorAreaID .ProseMirror[contenteditable="true"], .editor_area .ProseMirror[contenteditable="true"], #editorAreaID [contenteditable="true"], .ProseMirror[contenteditable="true"], [contenteditable="true"]',
    cover: '#addCoverFunc input[type="file"], .cover_container input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  oschina: {
    title: '[placeholder*="标题"], .title-input, #title',
    editor: '.ProseMirror, [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  sohu: {
    title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .title-input textarea, .title-input input, .publish-title textarea, .publish-title input, [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"]',
    editor: '.ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"], textarea[placeholder*="请输入正文"], textarea[placeholder*="正文"]',
    cover: '.cover-upload input[type="file"], .upload-box input[type="file"], [class*="upload"] input[type="file"][accept*="image"], [class*="cover"] input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  yuque: {
    title: '[placeholder*="标题"], .title-input, .ne-title-editor',
    editor: '.ne-engine, [contenteditable="true"]',
    format: 'text/plain'
  },
  '51cto': {
    title: '#title, [placeholder*="标题"], .title-input',
    editor: '[contenteditable="true"], textarea',
    format: 'text/plain'
  },
  douban: {
    title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], .note-editor-input, .note-editor-title textarea, .note-editor-title input, .note-editor-title [contenteditable="true"], [data-placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], #note_title, [placeholder*="题目"]',
    editor: '.public-DraftEditor-content[contenteditable="true"], .DraftEditor-editorContainer [contenteditable="true"], .DraftEditor-root [contenteditable="true"], .ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"], textarea[placeholder*="此刻你想要分享"], #note_text',
    format: 'text/html'
  },
  segmentfault: {
    title: '[placeholder*="标题"], #title, .title-input, input[type="text"]',
    editor: '.cm-content, .ProseMirror, .sf-editor, [contenteditable="true"], #text, textarea',
    format: 'text/plain'
  },
  weibo: {
    title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .title-input textarea, .title-input input, .title-input [contenteditable="true"], .title-input [contenteditable="plaintext-only"], [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"], [contenteditable="plaintext-only"][placeholder*="标题"], [contenteditable="plaintext-only"][data-placeholder*="标题"]',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .public-DraftEditor-content, [data-slate-editor="true"], [contenteditable="true"][placeholder*="正文"], [contenteditable="true"][data-placeholder*="正文"], .editor-content [contenteditable="true"], .editor-content, [contenteditable="true"]',
    cover: '.cover-upload input[type="file"], [class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], [class*="head"] input[type="file"]',
    format: 'text/html'
  },
  xueqiu: {
    title: '.write-title, [placeholder*="标题"], input',
    editor: '.editor-body, [contenteditable="true"], textarea',
    format: 'text/html'
  },
  imooc: {
    title: '#article_title, .article-title, input#article_title, [placeholder="请在此输入标题"], [placeholder*="输入标题"], .js-title, #art_title, [placeholder*="标题"], .title-input, input[type="text"]',
    editor: '.editormd-markdown-textarea, #markdown, .CodeMirror textarea, #article_content, [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  woshipm: {
    title: '#post_title, [placeholder*="标题"], input',
    editor: '[contenteditable="true"], textarea',
    format: 'text/html'
  },
  infoq: {
    title: 'textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], [contenteditable="true"][data-placeholder*="请输入标题"], [contenteditable="true"][placeholder*="请输入标题"], [contenteditable="plaintext-only"][data-placeholder*="请输入标题"], .draft-title textarea, .draft-title input, .draft-title [contenteditable="true"], .draft-title-wrap textarea, .draft-title-wrap input, .draft-title-wrap [contenteditable="true"], input.draft-title, textarea.draft-title, textarea[placeholder*="标题"], input[placeholder*="标题"], [data-placeholder*="标题"]',
    editor: '.gk-editor .ProseMirror[contenteditable="true"], .ProseMirror[contenteditable="true"], .bytemd-editor textarea, [contenteditable="true"], textarea',
    cover: '.draft-cover input[type="file"]',
    format: 'text/html'
  },
  tencentcloud: {
    title: 'textarea.article-title, .article-title-wrap textarea, .article-title, textarea[placeholder*="标题"], [placeholder*="请输入标题"], .article-title-input, input.title, input[type="text"]',
    editor: '.monaco-editor, .view-lines, .monaco-mouse-cursor-text, [data-mprt], .article-content, .ProseMirror, [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  nowcoder: {
    title: '.discuss-title input, [placeholder*="标题"], input.title-input, input[type="text"]',
    editor: '.ProseMirror, .editor-content, .w-e-text-container [contenteditable="true"], .cm-content, [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  aliyun: {
    title: 'input[placeholder*="请填写标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .article-title input, .title-input',
    editor: '.CodeMirror, .monaco-editor, .bytemd-editor textarea, .cm-content, .ProseMirror[contenteditable="true"], [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  leetcode: {
    title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], .topic-title-input, [placeholder*="Title"], input[type="text"]',
    editor: '[data-slate-editor="true"][contenteditable="true"], [data-slate-node="value"][contenteditable="true"], [role="textbox"][data-slate-editor="true"]',
    format: 'text/plain'
  },
  toutiao: {
    title: '.editor-title textarea, .autofit-textarea-wrapper textarea, textarea[placeholder*="文章标题"], textarea[placeholder*="2～30个字"], .editor-title input, [placeholder*="文章标题"], .tui-textarea, .byte-input__inner',
    editor: '.ProseMirror, .byte-editor [contenteditable="true"], .editor-content [contenteditable="true"], .tui-editor [contenteditable="true"], [contenteditable="true"], .editor-tar, .ql-editor',
    cover: '.byte-upload input[type="file"], .upload-box input[type="file"], .s-cover-uploader input[type="file"], input[type="file"]',
    format: 'text/html'
  },
  jianshu: {
    title: '._24i7u, input[placeholder*="请输入标题"], input.title, input[type="text"]',
    editor: '#kalamu-editor, .kalamu-area, [contenteditable="true"], textarea',
    format: 'text/plain'
  },
  netease: {
    title: 'textarea[placeholder*="请输入标题"], textarea[placeholder*="5~64"], textarea[placeholder*="标题"], .ne-editor-title textarea, .ne-editor-title input, input[placeholder*="请输入标题"], input[placeholder*="标题"], .title-input textarea, .title-input input, .article-title textarea, .article-title input, [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"]',
    editor: '.ProseMirror, .ql-editor, .public-DraftEditor-content, .w-e-text, [contenteditable="true"], textarea',
    cover: '[class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], [class*="poster"] input[type="file"], [class*="upload"] input[type="file"]',
    format: 'text/html'
  },
  xiaohongshu: {
    title: '.titleInput input, input.d-input__inner, [placeholder*="填写标题"], input[placeholder*="标题"], .c-input_inner, .title-input',
    editor: '.post-content, .ql-editor, .notranslate[contenteditable="true"], [contenteditable="true"], .content-input textarea, textarea[placeholder*="正文"], textarea[placeholder*="填写正文"]',
    cover: '.upload-input, input[type="file"][accept*="image"], .upload-wrapper input[type="file"], input[type="file"]',
    format: 'text/plain'
  },
  douyin: {
    title: 'input[placeholder*="填写作品标题"], input[placeholder*="添加作品标题"], input[placeholder*="标题"], .semi-input',
    editor: '.zone-container, .ace-line, [data-slate-editor="true"], [contenteditable="true"], textarea[placeholder*="作品简介"], textarea[placeholder*="添加描述"]',
    cover: 'input[type="file"][accept*="image"], input[type="file"]',
    format: 'text/plain'
  },
  om: {
    title: '[contenteditable="true"][data-placeholder*="请输入标题"], [contenteditable="true"][placeholder*="请输入标题"], [contenteditable="plaintext-only"][data-placeholder*="请输入标题"], .article-title [contenteditable="true"], [class*="title" i] [contenteditable="true"], textarea[placeholder*="请输入标题"], input[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .article-title textarea, .article-title input, .title-input textarea, .title-input input',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]',
    cover: '[class*="cover" i] input[type="file"], .omui-upload input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  sspai: {
    title: '.input-title textarea, textarea[placeholder*="请输入标题"], textarea[placeholder*="标题"], input[placeholder*="标题"], .article-title textarea',
    editor: '#xeditor .x-editor-inst[contenteditable="true"], #xeditor .ck-editor__editable[contenteditable="true"], #xeditor [contenteditable="true"], x-editor [contenteditable="true"]',
    cover: '.banner-upload input[type="file"], .upload-banner input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  smzdm: {
    title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], #title, .title-input input, .title-input textarea, .title-input, input[name="title"], [contenteditable="true"][placeholder*="标题"], [contenteditable="true"][data-placeholder*="标题"]',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]',
    cover: '.cover-upload input[type="file"], [class*="cover"] input[type="file"], [class*="Cover"] input[type="file"], input[type="file"][accept*="image"]',
    format: 'text/html'
  },
  twitter: {
    title: '',
    editor: '[data-testid="tweetTextarea_0"], [data-testid="tweetTextarea_0RichTextInputContainer"] [contenteditable="true"], div[role="textbox"][contenteditable="true"]',
    cover: 'input[data-testid="fileInput"], input[type="file"][accept*="image"]',
    format: 'text/plain',
    singleBoxSocial: true
  },
  facebook: {
    title: '',
    editor: '[role="dialog"] div[role="textbox"][contenteditable="true"], [aria-label*="What\'s on your mind"], [aria-label*="你在想什么"], [aria-label*="Create a post"] div[role="textbox"], div[role="textbox"][contenteditable="true"]',
    cover: 'input[type="file"][accept*="image"]',
    format: 'text/plain',
    singleBoxSocial: true
  },
  instagram: {
    title: '',
    editor: '[aria-label*="Write a caption"], [aria-label*="撰写说明"], [aria-label*="添加说明"], div[role="textbox"][contenteditable="true"], textarea[aria-label*="caption"]',
    cover: 'input[type="file"][accept*="image"]',
    format: 'text/plain',
    singleBoxSocial: true
  },
  medium: {
    title: 'h3[data-testid="editorTitleParagraph"], h3.graf--title, [data-testid="editorTitleParagraph"]',
    editor: 'p[data-testid="editorParagraphText"], .section-inner .graf--p, [role="textbox"][contenteditable="true"]',
    format: 'text/html'
  },
  devto: {
    title: '#article-form-title, textarea[placeholder*="New post title"], textarea[name="article[title]"]',
    editor: '#article_body_markdown, textarea[placeholder*="Write your post content"], textarea[name="article[body_markdown]"]',
    format: 'text/plain'
  },
  substack: {
    title: 'textarea[placeholder*="Title"], textarea[placeholder*="Enter a title"], .page-title textarea, h1[contenteditable="true"]',
    editor: '.ProseMirror, [data-testid="editor"] [contenteditable="true"], [contenteditable="true"]',
    format: 'text/html'
  },
  dayu: {
    title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .article-title input',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
    format: 'text/html'
  },
  yidian: {
    title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .title-input input',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
    format: 'text/html'
  },
  sohufocus: {
    title: 'input[placeholder*="请输入标题"], input[placeholder*="标题"], textarea[placeholder*="标题"], .title-input input',
    editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]',
    format: 'text/html'
  }
};

function getPlatformKey() {
  const host = window.location.hostname;
  if (host.includes('zhihu.com')) return 'zhihu';
  if (host.includes('juejin.cn')) return 'juejin';
  if (host.includes('csdn.net')) return 'csdn';
  if (host.includes('weixin.qq.com')) return 'wechat';
  if (host.includes('cnblogs.com')) return 'cnblogs';
  if (host.includes('baidu.com')) return 'baijiahao';
  if (host.includes('bilibili.com')) return 'bilibili';
  if (host.includes('xiaohongshu.com')) return 'xiaohongshu';
  if (host.includes('douyin.com')) return 'douyin';
  if (host.includes('om.qq.com')) return 'om';
  if (host.includes('sspai.com')) return 'sspai';
  if (host.includes('smzdm.com')) return 'smzdm';
  if (host.includes('eastmoney.com')) return 'eastmoney';
  if (host.includes('oschina.net')) return 'oschina';
  if (host.includes('sohu.com')) return 'sohu';
  if (host.includes('yuque.com')) return 'yuque';
  if (host.includes('51cto.com')) return '51cto';
  if (host.includes('douban.com')) return 'douban';
  if (host.includes('segmentfault.com')) return 'segmentfault';
  if (host.includes('weibo.com')) return 'weibo';
  if (host.includes('xueqiu.com')) return 'xueqiu';
  if (host.includes('imooc.com')) return 'imooc';
  if (host.includes('woshipm.com')) return 'woshipm';
  if (host.includes('jianshu.com')) return 'jianshu';
  if (host.includes('mp.163.com') || host.includes('163.com')) return 'netease';
  if (host.includes('infoq.cn')) return 'infoq';
  if (host.includes('cloud.tencent.com') || host.includes('tencentcloud')) return 'tencentcloud';
  if (host.includes('nowcoder.com')) return 'nowcoder';
  if (host.includes('developer.aliyun.com') || host.includes('aliyun.com')) return 'aliyun';
  if (host.includes('leetcode.cn')) return 'leetcode';
  if (host.includes('toutiao.com') || host.includes('snssdk.com')) return 'toutiao';
  if (host.includes('dayu.com')) return 'dayu';
  if (host.includes('yidianzixun.com')) return 'yidian';
  if (host.includes('focus.cn')) return 'sohufocus';
  if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.com')) return 'twitter';
  if (host.includes('facebook.com')) return 'facebook';
  if (host.includes('instagram.com')) return 'instagram';
  if (host.includes('medium.com')) return 'medium';
  if (host.includes('dev.to')) return 'devto';
  if (host.includes('substack.com')) return 'substack';
  return null;
}

// Helper to check if element is valid text editable
function isElementValidTextEditable(el) {
  if (!el) return false;
  if (el.tagName === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    const invalidTypes = ['file', 'hidden', 'submit', 'button', 'checkbox', 'radio', 'image', 'reset', 'range', 'color'];
    if (invalidTypes.includes(type)) return false;
  }
  return true;
}

// Strict editable check for title fields so non-editable wrapper <div>s (e.g. .title-input container) are never matched
function isActualTitleEditable(el) {
  if (!el || !isElementValidTextEditable(el)) return false;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return !el.disabled && !el.readOnly;
  const ce = (el.getAttribute('contenteditable') || '').toLowerCase();
  if (ce === 'true' || ce === 'plaintext-only' || el.isContentEditable) return true;
  return false;
}

// Split comma-separated CSS selectors respecting brackets, parens, and quotes
function splitSelectorList(selector) {
  if (!selector || typeof selector !== 'string') return [];
  const parts = [];
  let cur = '';
  let depthBracket = 0;
  let depthParen = 0;
  let quote = '';
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) {
      cur += ch;
      if (ch === quote && selector[i - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '[') depthBracket++;
    else if (ch === ']' && depthBracket > 0) depthBracket--;
    else if (ch === '(') depthParen++;
    else if (ch === ')' && depthParen > 0) depthParen--;
    else if (ch === ',' && depthBracket === 0 && depthParen === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

// Helper to query element in selector priority order across main document and child iframes
function findElement(selector) {
  const selectors = splitSelectorList(selector);
  const iframes = document.querySelectorAll('iframe');

  for (const singleSel of selectors) {
    // 1. Try main document
    try {
      const els = document.querySelectorAll(singleSel);
      for (const el of els) {
        if (isElementValidTextEditable(el)) return el;
      }
    } catch (e) {
      // Ignore invalid selectors
    }

    // 2. Try nested accessible iframes
    for (const iframe of iframes) {
      try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
        if (iframeDoc) {
          const subEls = iframeDoc.querySelectorAll(singleSel);
          for (const el of subEls) {
            if (isElementValidTextEditable(el)) return el;
          }
        }
      } catch (e) {
        // Ignore cross-origin security warnings
      }
    }
  }
  return null;
}

function escapeHtmlText(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Helper to execute code in the page's main JavaScript execution context (bypassing Chrome extension isolated worlds)
function injectIntoPageContext(fn, ...args) {
  try {
    const script = document.createElement('script');
    script.textContent = `(${fn.toString()})(${args.map(a => JSON.stringify(a)).join(',')});`;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  } catch (e) {
    console.warn('[NiceMD Automation] Page context injection fallback:', e);
  }
}

// Helper to simulate paste event into Rich Text/Markdown editors with single-write guarantee
function simulatePaste(target, markdown, html, format = 'text/plain') {
  target.focus();
  
  // 0. Try CodeMirror 5 direct setValue if present
  let cm5 = target.CodeMirror || target.closest('.CodeMirror')?.CodeMirror || document.querySelector('.CodeMirror')?.CodeMirror;
  if (!cm5) {
    const allCm = document.querySelectorAll('.CodeMirror');
    for (const cmEl of allCm) {
      if (cmEl.CodeMirror) {
        cm5 = cmEl.CodeMirror;
        break;
      }
    }
  }

  if (cm5 && typeof cm5.setValue === 'function') {
    cm5.setValue(markdown);
    if (typeof cm5.save === 'function') cm5.save();
    console.log('[NiceMD Automation] CodeMirror 5 instance filled via setValue.');
    return;
  }

  // 0.1 For CodeMirror containers where JS instance is in page context
  const cmContainer = target.closest('.CodeMirror') || (target.classList?.contains('CodeMirror') ? target : null) || document.querySelector('.CodeMirror');
  if (cmContainer) {
    const cmTa = cmContainer.querySelector('textarea') || target.querySelector('textarea');
    if (cmTa) {
      cmTa.focus();
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', markdown);
        const pasteEv = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
        cmTa.dispatchEvent(pasteEv);
      } catch (e) {}

      // Update underlying hidden textarea if exists
      const rawTextarea = document.querySelector('textarea#body-field, textarea[name="body"], #editor');
      if (rawTextarea && rawTextarea !== cmTa) {
        rawTextarea.value = markdown;
        rawTextarea.dispatchEvent(new Event('input', { bubbles: true }));
        rawTextarea.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  // 0.2 For Monaco Editor instances (Tencent Cloud, Aliyun, LeetCode, etc.)
  const monacoContainer = target.closest('.monaco-editor') || (target.classList?.contains('monaco-editor') ? target : null) || document.querySelector('.monaco-editor');
  if (monacoContainer) {
    const monacoTa = monacoContainer.querySelector('textarea.inputarea, textarea') || document.querySelector('.monaco-editor textarea');
    if (monacoTa) {
      monacoTa.focus();
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', markdown);
        const pasteEv = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
        monacoTa.dispatchEvent(pasteEv);
      } catch (e) {}
    }
  }

  const isCodeMirrorTextarea = target.tagName === 'TEXTAREA' && target.closest('.CodeMirror');
  const isStandardInput = (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') && !isCodeMirrorTextarea;
  
  // 1. For standard Input/Textarea elements
  if (isStandardInput) {
    target.value = markdown;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    console.log('[NiceMD Automation] Standard input/textarea filled directly.');
    return;
  }

  // 2. For Slate editors (e.g. LeetCode post-editor) where selection must settle inside a leaf node
  const isSlateEditor = target.hasAttribute('data-slate-editor') || target.getAttribute('data-slate-node') === 'value';
  const targetDoc = target.ownerDocument || document;

  if (isSlateEditor) {
    const placeSlateSelection = () => {
      try {
        target.focus();
        const leaf = target.querySelector('[data-slate-string], [data-slate-zero-width], [data-slate-leaf], [data-slate-node="text"]') || target;
        if (leaf && typeof leaf.dispatchEvent === 'function') {
          leaf.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          leaf.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          leaf.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        }
        const selection = targetDoc.getSelection();
        if (selection) {
          const range = targetDoc.createRange();
          const textNode = leaf.firstChild && leaf.firstChild.nodeType === Node.TEXT_NODE ? leaf.firstChild : null;
          if (textNode) {
            range.setStart(textNode, 0);
            range.collapse(true);
          } else {
            range.selectNodeContents(leaf);
            range.collapse(true);
          }
          selection.removeAllRanges();
          selection.addRange(range);
        }
        targetDoc.dispatchEvent(new Event('selectionchange'));
      } catch (e) {}
    };

    const getSlateCleanText = () => (target.textContent || '').replace(/\uFEFF/g, '').trim();
    const buildDt = () => {
      const dt = new DataTransfer();
      dt.setData('text/plain', markdown);
      if (format === 'text/html' && html) {
        dt.setData('text/html', html);
      }
      return dt;
    };

    placeSlateSelection();
    setTimeout(() => {
      placeSlateSelection();
      try {
        const pasteEv = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: buildDt()
        });
        target.dispatchEvent(pasteEv);
      } catch (e) {}

      setTimeout(() => {
        if (getSlateCleanText().length === 0) {
          placeSlateSelection();
          try {
            const beforeInputEv = new InputEvent('beforeinput', {
              inputType: 'insertFromPaste',
              dataTransfer: buildDt(),
              bubbles: true,
              cancelable: true
            });
            target.dispatchEvent(beforeInputEv);
          } catch (e) {}
        }

        setTimeout(() => {
          if (getSlateCleanText().length === 0) {
            placeSlateSelection();
            try {
              targetDoc.execCommand('insertText', false, markdown);
            } catch (e) {}
          }
        }, 150);
      }, 160);
    }, 80);
    return;
  }

  // 3. For Contenteditable elements & CodeMirror 6 textareas
  // Focus target & select existing content cleanly
  try {
    target.focus();
    const selection = targetDoc.getSelection();
    if (selection) {
      const range = targetDoc.createRange();
      range.selectNodeContents(target);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  } catch (err) {
    console.warn('[NiceMD Automation] Failed to set selection range:', err);
  }

  // Create single DataTransfer
  const dataTransfer = new DataTransfer();
  dataTransfer.setData('text/plain', markdown);
  if (format === 'text/html' && html) {
    dataTransfer.setData('text/html', html);
  }

  // Dispatch ONLY ONE ClipboardEvent paste
  try {
    const pasteEvent = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dataTransfer
    });
    target.dispatchEvent(pasteEvent);
    console.log(`[NiceMD Automation] Dispatched single ClipboardEvent (format: ${format}).`);
  } catch (err) {
    console.error('[NiceMD Automation] ClipboardEvent dispatch failed:', err);
  }

  // Dispatch trailing input event to ensure reactive bindings update
  try {
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (e) {}
}

// Global execution guard per window lifecycle
if (!window.__NICEMD_AUTOMATION_INITIALIZED__) {
  window.__NICEMD_AUTOMATION_INITIALIZED__ = true;

  // Automate input filling with support for custom dynamic selectors
  function injectContent(platform, payload, customSelectors) {
    if (window.__NICEMD_INJECT_DONE__) return;
    window.__NICEMD_INJECT_DONE__ = true;

    const config = customSelectors || SELECTORS[platform];
    if (!config) return;

    console.log(`[NiceMD Automation] Start filling content for ${platform}...`);
    
    // Imooc special: If not in Markdown mode, try to click the Markdown tab
    if (platform === 'imooc') {
      const mdTab = Array.from(document.querySelectorAll('a, button, span, div, li'))
        .find(el => el.textContent.trim() === 'Markdown' && !el.classList.contains('active') && !el.classList.contains('selected') && el.children.length === 0);
      if (mdTab) {
        try {
          mdTab.click();
          console.log('[NiceMD Automation] Activated Imooc Markdown mode tab.');
        } catch (e) {}
      }
    }

    // Zhihu special: Prepend cover figure to content if present
    if (platform === 'zhihu' && payload.cover) {
      const coverFigure = `<figure data-size="normal"><img src="${payload.cover}" class="origin_image zh-lightbox-thumb" data-original="${payload.cover}"/></figure>`;
      if (payload.html && !payload.html.includes(payload.cover)) {
        payload.html = coverFigure + payload.html;
      }
      if (payload.markdown && !payload.markdown.includes(payload.cover)) {
        payload.markdown = `![](${payload.cover})\n\n` + payload.markdown;
      }
    }

    let titleDone = !!payload.coverOnly || !config.title || !!config.singleBoxSocial;
    let bodyDone = !!payload.coverOnly;
    let coverDone = false;
    let coverStarted = false;
    let weiboTitleVerifiedTicks = 0;
    let infoqTitleVerifiedTicks = 0;
    let doubanTitleVerifiedTicks = 0;
    let doubanBodyAttempts = 0;
    let doubanLastBodyTryAt = 0;
    let omTitleVerifiedTicks = 0;
    let sohuBodyAttempts = 0;
    let sohuLastBodyTryAt = 0;
    let weiboCoverRevealClicked = false;
    let eastmoneyCoverRevealClicked = false;
    let resolvedTitleEl = null;
    let attempts = 0;

    // For single-box social platforms (X / Instagram), fold title into body text cleanly
    if (config.singleBoxSocial && payload.title && payload.markdown && !payload.markdown.startsWith(payload.title)) {
      payload.markdown = `${payload.title}\n\n${payload.markdown}`;
    }

    const fillTitleElement = (el, nextTitle, options = {}) => {
      const ceAttr = (el.getAttribute('contenteditable') || '').toLowerCase();
      const isContentEditable = ceAttr === 'true' || ceAttr === 'plaintext-only' || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.isContentEditable);
      if (isContentEditable) {
        const targetDoc = el.ownerDocument || document;
        const selectTitleContents = () => {
          el.focus();
          try {
            const sel = targetDoc.getSelection();
            if (sel) {
              const range = targetDoc.createRange();
              range.selectNodeContents(el);
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (e) {}
        };
        const titlePrefix = nextTitle.slice(0, Math.min(6, nextTitle.length));
        const hasTitleText = () => (el.textContent || '').replace(/\uFEFF/g, '').trim().includes(titlePrefix);

        selectTitleContents();
        try {
          targetDoc.execCommand('insertText', false, nextTitle);
        } catch (e) {}

        if (!hasTitleText()) {
          selectTitleContents();
          try {
            const dt = new DataTransfer();
            dt.setData('text/plain', nextTitle);
            el.dispatchEvent(new ClipboardEvent('paste', {
              bubbles: true,
              cancelable: true,
              clipboardData: dt
            }));
          } catch (e) {}
        }

        if (!hasTitleText()) {
          selectTitleContents();
          try {
            const dt = new DataTransfer();
            dt.setData('text/plain', nextTitle);
            el.dispatchEvent(new InputEvent('beforeinput', {
              inputType: 'insertFromPaste',
              dataTransfer: dt,
              data: nextTitle,
              bubbles: true,
              cancelable: true
            }));
          } catch (e) {}
        }

        if (!hasTitleText()) {
          el.textContent = nextTitle;
        }

        try {
          el.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextTitle, inputType: 'insertText' }));
        } catch (e) {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        el.dispatchEvent(new Event('compositionend', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
      } else {
        el.focus();
        const prevVal = String(el.value || '');
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (nativeSetter) {
          nativeSetter.call(el, nextTitle);
        } else {
          el.value = nextTitle;
        }
        // Reset React's internal value tracker so controlled inputs always fire onChange
        try {
          const tracker = el._valueTracker;
          if (tracker && typeof tracker.setValue === 'function') {
            tracker.setValue(prevVal === nextTitle ? '' : prevVal);
          }
        } catch (e) {}
        // Also update mirror text if present (e.g. .autofit-textarea-content for Toutiao, .article-title-text for Tencent Cloud)
        const mirrorText = el.parentElement?.querySelector('.autofit-textarea-content, .article-title-text, pre');
        if (mirrorText) mirrorText.textContent = nextTitle;

        try {
          el.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextTitle, inputType: 'insertText' }));
        } catch (e) {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        el.dispatchEvent(new Event('compositionend', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
        if (!options.skipBlur) {
          el.dispatchEvent(new Event('blur', { bubbles: true }));
        }
      }
    };

    const isWeiboPlaceholderText = (raw) => {
      const s = (raw || '').replace(/\s+/g, '').trim();
      if (!s) return true;
      return /^(?:请输入标题|未命名|0\/32|\d+\/32|请输入标题0\/32)$/i.test(s);
    };

    const findWeiboTitleInput = () => {
      // 1. Direct selector candidates (strictly actual editable controls, excluding 导语/摘要/搜索)
      const directList = Array.from(document.querySelectorAll(config.title)).filter((el) => {
        if (!isActualTitleEditable(el)) return false;
        if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
        if (el.closest('header, nav, [class*="global-nav"], [class*="sidebar"], [class*="draft-list"]')) return false;
        const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '').trim();
        if (/搜索|search|导语|摘要|正文/i.test(ph)) return false;
        const nearText = (el.parentElement?.textContent || '').trim();
        if (/导语|0\/44/i.test(nearText) && !/标题|0\/32/i.test(nearText)) return false;
        return true;
      });
      if (directList.length > 0) return directList[0];

      // 2. Structural lookup: locate the "请输入标题" or "0/32" row and find the editable node inside/adjacent
      const markers = Array.from(document.querySelectorAll('span, div, p, label')).filter((el) => {
        if (el.children.length > 2) return false;
        const t = (el.textContent || '').replace(/\s+/g, '').trim();
        return t === '0/32' || /^\d+\/32$/.test(t) || t === '请输入标题';
      });
      for (const marker of markers) {
        let cur = marker.parentElement;
        for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
          const curText = cur.textContent || '';
          if (curText.includes('请输入正文') && curText.includes('导语')) break;
          const editable = Array.from(cur.querySelectorAll('textarea, input, [contenteditable="true"], [contenteditable="plaintext-only"]')).find((el) => {
            if (!isActualTitleEditable(el)) return false;
            if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            return !/搜索|search|导语|摘要|正文/i.test(ph);
          });
          if (editable) return editable;
          cur = cur.parentElement;
        }
      }

      // 3. Position-based fallback: editable box in main editor area above body editor (not 导语)
      const allEditables = Array.from(document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"], [contenteditable="plaintext-only"]')).filter((el) => {
        if (!isActualTitleEditable(el)) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 120 || rect.height < 20 || rect.height > 200) return false;
        if (el.closest('header, nav, aside, [class*="global-nav"], [class*="sidebar"]')) return false;
        const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
        if (/搜索|search|导语|摘要|正文/i.test(ph)) return false;
        if (el.classList.contains('ProseMirror') || el.classList.contains('ql-editor')) return false;
        const rowText = (el.parentElement?.textContent || '').trim();
        if (/导语|0\/44/i.test(rowText)) return false;
        return true;
      });
      if (allEditables.length > 0) {
        allEditables.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return allEditables[0];
      }
      return null;
    };

    const isInfoqPlaceholderText = (raw) => {
      const s = (raw || '').replace(/[\u200B\uFEFF\s]+/g, '').trim();
      return !s || /^(?:请输入标题|无标题|未命名)$/i.test(s);
    };

    const isInfoqBodyOrChrome = (el) => {
      if (!el) return true;
      if (el.classList.contains('ProseMirror') || el.closest('.ProseMirror, .gk-editor-toolbar, [class*="toolbar"], header, nav, aside, [class*="catalog"], [class*="outline"], [class*="sidebar"]')) {
        return true;
      }
      const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '').trim();
      if (/搜索|search|目录|摘要|正文|标签/i.test(ph)) return true;
      return false;
    };

    const findInfoqTitleInput = () => {
      // 1. Direct selector candidates (strictly editable & excluding body ProseMirror / toolbar)
      const directList = Array.from(document.querySelectorAll(config.title)).filter((el) => {
        if (!isActualTitleEditable(el)) return false;
        if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
        if (isInfoqBodyOrChrome(el)) return false;
        const rect = el.getBoundingClientRect();
        return rect.width >= 120 && rect.height >= 20 && rect.height <= 220;
      });
      if (directList.length > 0) return directList[0];

      // 2. Structural placeholder lookup: locate "请输入标题" node (text or data-placeholder)
      const marker = Array.from(document.querySelectorAll('div, span, p, h1, h2, label, textarea, input')).find((el) => {
        if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
        if (isInfoqBodyOrChrome(el)) return false;
        const dp = (el.getAttribute('data-placeholder') || el.getAttribute('placeholder') || '').trim();
        if (dp.includes('请输入标题')) return true;
        if (el.children.length <= 2) {
          const t = (el.textContent || '').replace(/\s+/g, '').trim();
          if (t === '请输入标题') return true;
        }
        return false;
      });
      if (marker) {
        if (isActualTitleEditable(marker) && !isInfoqBodyOrChrome(marker)) return marker;
        let cur = marker;
        for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
          if (cur.querySelector('.ProseMirror')) break;
          const editable = Array.from(cur.querySelectorAll('textarea, input, [contenteditable="true"], [contenteditable="plaintext-only"]')).find((el) => {
            if (!isActualTitleEditable(el)) return false;
            if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
            return !isInfoqBodyOrChrome(el);
          });
          if (editable) return editable;
          cur = cur.parentElement;
        }
      }

      // 3. Geometry fallback: editable box directly above .gk-editor .ProseMirror
      const bodyEl = document.querySelector('.gk-editor .ProseMirror[contenteditable="true"], .ProseMirror[contenteditable="true"]');
      const bodyRect = bodyEl ? bodyEl.getBoundingClientRect() : null;
      const bodyTop = bodyRect && bodyRect.height > 0 ? bodyRect.top : Infinity;
      const geoCandidates = Array.from(document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"], [contenteditable="plaintext-only"]')).filter((el) => {
        if (!isActualTitleEditable(el)) return false;
        if (isInfoqBodyOrChrome(el)) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 180 || rect.height < 24 || rect.height > 180) return false;
        if (bodyTop !== Infinity && rect.bottom > bodyTop + 30) return false;
        return true;
      });
      if (geoCandidates.length > 0) {
        geoCandidates.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return geoCandidates[0];
      }
      return null;
    };

    const isDoubanPlaceholderText = (raw) => {
      const s = (raw || '').replace(/[\u200B\uFEFF\s]+/g, '').trim();
      return !s || /^(?:请输入标题|添加标题)$/i.test(s);
    };

    const getAccessibleDocs = () => {
      const docs = [document];
      const frames = document.querySelectorAll('iframe');
      for (const frame of frames) {
        try {
          const doc = frame.contentDocument || frame.contentWindow?.document;
          if (doc && doc.body) docs.push(doc);
        } catch (e) {}
      }
      return docs;
    };

    const isDoubanChromeOrBody = (el) => {
      if (!el) return true;
      if (el.closest('#db-global-nav, .global-nav, [class*="global-nav"], nav')) return true;
      if (el.classList?.contains('public-DraftEditor-content') || el.classList?.contains('ProseMirror') || el.classList?.contains('ql-editor')) return true;
      if (el.id === 'note_text') return true;
      const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '').trim();
      if (/搜索|search|简介|摘要|此刻你想要分享/i.test(ph)) return true;
      return false;
    };

    const findDoubanTitleInput = () => {
      const docs = getAccessibleDocs();

      // 1. Direct selector candidates across document + same-origin iframes
      for (const doc of docs) {
        const directList = Array.from(doc.querySelectorAll(config.title)).filter((el) => {
          if (!isActualTitleEditable(el)) return false;
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          if (isDoubanChromeOrBody(el)) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 100 && rect.height >= 18 && rect.height <= 180;
        });
        if (directList.length > 0) return directList[0];
      }

      // 2. Structural "请输入标题" lookup
      for (const doc of docs) {
        const marker = Array.from(doc.querySelectorAll('textarea, input, div, span, p, label, h1')).find((el) => {
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          if (isDoubanChromeOrBody(el)) return false;
          const dp = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
          if (dp.includes('请输入标题') || dp.includes('添加标题')) return true;
          if (el.children.length <= 2) {
            const t = (el.textContent || '').replace(/\s+/g, '').trim();
            if (t === '请输入标题' || t === '添加标题') return true;
          }
          return false;
        });
        if (marker) {
          if (isActualTitleEditable(marker) && !isDoubanChromeOrBody(marker)) return marker;
          let cur = marker;
          for (let depth = 0; depth < 4 && cur && cur !== doc.body; depth++) {
            const editable = Array.from(cur.querySelectorAll('textarea, input, [contenteditable="true"], [contenteditable="plaintext-only"]')).find((el) => {
              if (!isActualTitleEditable(el)) return false;
              if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
              return !isDoubanChromeOrBody(el);
            });
            if (editable) return editable;
            cur = cur.parentElement;
          }
        }
      }

      // 3. Geometry fallback: top editable box above body editor
      for (const doc of docs) {
        const bodyEl = doc.querySelector('.public-DraftEditor-content, .DraftEditor-root, .ProseMirror, .ql-editor, [data-slate-editor="true"], textarea[placeholder*="此刻你想要分享"]');
        const bodyRect = bodyEl ? bodyEl.getBoundingClientRect() : null;
        const bodyTop = bodyRect && bodyRect.height > 0 ? bodyRect.top : Infinity;
        const fallbackCands = Array.from(doc.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"], [contenteditable="plaintext-only"]')).filter((el) => {
          if (!isActualTitleEditable(el)) return false;
          if (isDoubanChromeOrBody(el)) return false;
          if (bodyEl && (el === bodyEl || bodyEl.contains(el))) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 150 && rect.height >= 20 && rect.height <= 160 && rect.bottom <= bodyTop + 30;
        });
        if (fallbackCands.length > 0) {
          fallbackCands.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
          return fallbackCands[0];
        }
      }
      return null;
    };

    const findDoubanBodyEditor = () => {
      const docs = getAccessibleDocs();
      const isValidDoubanBody = (el) => {
        if (!el) return false;
        if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return false;
        if (el.closest('#db-global-nav, .global-nav, [class*="global-nav"], nav')) return false;
        const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
        if (/请输入标题|添加标题|搜索|search/i.test(ph)) return false;
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (!rect || rect.width < 120 || rect.height < 24) return false;
        return true;
      };

      // 1. Priority rich editor / textarea selectors
      const prioritySelectors = [
        '.public-DraftEditor-content[contenteditable="true"]',
        '.DraftEditor-editorContainer [contenteditable="true"]',
        '.DraftEditor-root [contenteditable="true"]',
        '.ProseMirror[contenteditable="true"]',
        '.ql-editor[contenteditable="true"]',
        '[data-slate-editor="true"]',
        '[contenteditable="true"][role="textbox"]',
        'textarea[placeholder*="此刻你想要分享"]',
        '#note_text'
      ];
      for (const doc of docs) {
        for (const sel of prioritySelectors) {
          const hit = Array.from(doc.querySelectorAll(sel)).find(isValidDoubanBody);
          if (hit) return hit;
        }
      }

      // 2. Structural "此刻你想要分享" lookup
      for (const doc of docs) {
        const marker = Array.from(doc.querySelectorAll('div, span, p, textarea, label')).find((el) => {
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
          if (ph.includes('此刻你想要分享')) return true;
          if (el.children.length <= 2) {
            const t = (el.textContent || '').replace(/\s+/g, '').trim();
            if (t.includes('此刻你想要分享')) return true;
          }
          return false;
        });
        if (marker) {
          if (isActualTitleEditable(marker) && isValidDoubanBody(marker)) return marker;
          let cur = marker;
          for (let depth = 0; depth < 5 && cur && cur !== doc.body; depth++) {
            const cand = Array.from(cur.querySelectorAll('[contenteditable="true"], textarea')).find(isValidDoubanBody);
            if (cand) return cand;
            cur = cur.parentElement;
          }
        }
      }

      // 3. Fallback: visible contenteditable or textarea below title
      const titleBottom = resolvedTitleEl ? resolvedTitleEl.getBoundingClientRect().bottom : 0;
      for (const doc of docs) {
        const cands = Array.from(doc.querySelectorAll('[contenteditable="true"], textarea')).filter((el) => {
          if (!isValidDoubanBody(el)) return false;
          const rect = el.getBoundingClientRect();
          return titleBottom === 0 || rect.top >= titleBottom - 10;
        });
        if (cands.length > 0) return cands[0];
      }
      return null;
    };

    const isOmPlaceholderText = (raw) => {
      const s = (raw || '').replace(/[\uFEFF\s]+/g, '').trim();
      if (!s) return true;
      return /^(?:请输入标题(?:[（(]?\d+\s*[-~～]\s*\d+个?字[）)]?)?|5[-~～]64个?字|\d+\/64)$/i.test(s);
    };

    const findOmTitleInput = () => {
      const docs = getAccessibleDocs();
      const isOmChromeOrBody = (el) => {
        if (!el) return true;
        if (el.closest('header, nav, [class*="global-nav"], [class*="sidebar"], [class*="diagnosis"], [class*="assistant"]')) return true;
        const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
        if (/搜索|search|导语|摘要|正文|输入内容/i.test(ph)) return true;
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (rect && rect.height > 200) return true;
        return false;
      };
      const getOmBodyTop = (doc) => {
        const bodyCands = Array.from(doc.querySelectorAll('.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]'))
          .filter(el => {
            const r = el.getBoundingClientRect();
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            return r.width >= 200 && r.height >= 160 && !/请输入标题|5-64个字/.test(ph);
          });
        if (bodyCands.length > 0) {
          bodyCands.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
          return { el: bodyCands[0], top: bodyCands[0].getBoundingClientRect().top };
        }
        return { el: null, top: Infinity };
      };

      // 1. Direct selector match (excluding body editor)
      for (const doc of docs) {
        const { el: bodyEl, top: bodyTop } = getOmBodyTop(doc);
        const directList = Array.from(doc.querySelectorAll(config.title)).filter((el) => {
          if (!isActualTitleEditable(el)) return false;
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          if (isOmChromeOrBody(el)) return false;
          if (bodyEl && (el === bodyEl || bodyEl.contains(el))) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 120 && rect.height >= 18 && rect.height <= 180 && rect.top <= bodyTop + 20;
        });
        if (directList.length > 0) {
          directList.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
          return directList[0];
        }
      }

      // 2. Structural lookup around "请输入标题（5-64个字）" / "请输入标题" placeholder node
      for (const doc of docs) {
        const { el: bodyEl } = getOmBodyTop(doc);
        const marker = Array.from(doc.querySelectorAll('textarea, input, div, span, p, label, h1')).find((el) => {
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          if (isOmChromeOrBody(el)) return false;
          const dp = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
          if (/请输入标题|5[-~～]64个?字/.test(dp)) return true;
          if (el.children.length <= 3) {
            const t = (el.textContent || '').replace(/\s+/g, '').trim();
            if (/^请输入标题(?:[（(]?\d+[-~～]\d+个?字[）)]?)?$/.test(t) || t.includes('请输入标题（5-64个字）') || t.includes('请输入标题(5-64个字)')) {
              return true;
            }
          }
          return false;
        });
        if (marker) {
          if (isActualTitleEditable(marker) && !isOmChromeOrBody(marker) && (!bodyEl || (marker !== bodyEl && !bodyEl.contains(marker)))) {
            return marker;
          }
          let cur = marker;
          for (let depth = 0; depth < 5 && cur && cur !== doc.body; depth++) {
            const editable = Array.from(cur.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"], textarea, input[type="text"], input:not([type])')).find((el) => {
              if (!isActualTitleEditable(el)) return false;
              if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
              if (isOmChromeOrBody(el)) return false;
              if (bodyEl && (el === bodyEl || bodyEl.contains(el))) return false;
              return true;
            });
            if (editable) return editable;
            cur = cur.parentElement;
          }
        }
      }

      // 3. Geometry fallback: top-most editable box right above body editor
      for (const doc of docs) {
        const { el: bodyEl, top: bodyTop } = getOmBodyTop(doc);
        if (!Number.isFinite(bodyTop)) continue;
        const cands = Array.from(doc.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"], textarea, input[type="text"], input:not([type])')).filter((el) => {
          if (!isActualTitleEditable(el)) return false;
          if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
          if (isOmChromeOrBody(el)) return false;
          if (bodyEl && (el === bodyEl || bodyEl.contains(el) || el.contains(bodyEl))) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 150 && rect.height >= 20 && rect.height <= 180 && rect.bottom <= bodyTop + 30 && rect.top >= bodyTop - 220;
        });
        if (cands.length > 0) {
          cands.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
          return cands[0];
        }
      }
      return null;
    };

    const interval = setInterval(async () => {
      attempts++;

      // 1. Find and fill matching title input(s)
      if (!titleDone && payload.title && config.title) {
        try {
          if (platform === 'weibo') {
            const wbTitleEl = findWeiboTitleInput();
            if (wbTitleEl) {
              const nextTitle = payload.title.trim().slice(0, 32);
              const existingVal = (wbTitleEl.value !== undefined ? wbTitleEl.value : wbTitleEl.textContent || '').trim();
              if (!isWeiboPlaceholderText(existingVal) && existingVal === nextTitle) {
                weiboTitleVerifiedTicks++;
                if (weiboTitleVerifiedTicks >= 2) {
                  titleDone = true;
                }
              } else if (!isWeiboPlaceholderText(existingVal) && existingVal.length > 0 && attempts === 1) {
                // Server draft already loaded a real non-placeholder title
                titleDone = true;
              } else {
                fillTitleElement(wbTitleEl, nextTitle);
                weiboTitleVerifiedTicks = 1;
                console.log('[NiceMD Automation] Weibo title filled:', nextTitle, wbTitleEl.tagName);
              }
            }
          } else if (platform === 'infoq') {
            const iqTitleEl = findInfoqTitleInput();
            if (iqTitleEl) {
              const maxLen = (iqTitleEl.maxLength && iqTitleEl.maxLength > 0) ? iqTitleEl.maxLength : 0;
              const nextTitle = (maxLen > 0 && payload.title.length > maxLen)
                ? payload.title.slice(0, maxLen).trim()
                : payload.title.trim();
              const existingVal = (iqTitleEl.value !== undefined ? iqTitleEl.value : iqTitleEl.textContent || '').trim();
              if (!isInfoqPlaceholderText(existingVal) && existingVal === nextTitle) {
                infoqTitleVerifiedTicks++;
                resolvedTitleEl = iqTitleEl;
                if (infoqTitleVerifiedTicks >= 3 && (bodyDone || attempts >= 10)) {
                  titleDone = true;
                }
              } else {
                fillTitleElement(iqTitleEl, nextTitle, { skipBlur: true });
                resolvedTitleEl = iqTitleEl;
                infoqTitleVerifiedTicks = 1;
                console.log('[NiceMD Automation] InfoQ title filled:', nextTitle, iqTitleEl.tagName);
              }
            }
          } else if (platform === 'douban') {
            const dbTitleEl = findDoubanTitleInput();
            if (dbTitleEl) {
              const nextTitle = payload.title.trim();
              const existingVal = (dbTitleEl.value !== undefined ? dbTitleEl.value : dbTitleEl.textContent || '').trim();
              if (!isDoubanPlaceholderText(existingVal) && existingVal === nextTitle) {
                doubanTitleVerifiedTicks++;
                resolvedTitleEl = dbTitleEl;
                if (doubanTitleVerifiedTicks >= 2) {
                  titleDone = true;
                }
              } else if (!isDoubanPlaceholderText(existingVal) && existingVal.length > 0 && attempts === 1) {
                // Server autosave already loaded a real title
                resolvedTitleEl = dbTitleEl;
                titleDone = true;
              } else {
                fillTitleElement(dbTitleEl, nextTitle, { skipBlur: true });
                resolvedTitleEl = dbTitleEl;
                doubanTitleVerifiedTicks = 1;
                console.log('[NiceMD Automation] Douban title filled:', nextTitle, dbTitleEl.tagName);
              }
            }
          } else if (platform === 'om') {
            const omTitleEl = findOmTitleInput();
            if (omTitleEl) {
              const nextTitle = payload.title.trim().slice(0, 64);
              const existingVal = (omTitleEl.value !== undefined ? omTitleEl.value : omTitleEl.textContent || '').replace(/\uFEFF/g, '').trim();
              if (!isOmPlaceholderText(existingVal) && existingVal === nextTitle) {
                omTitleVerifiedTicks++;
                resolvedTitleEl = omTitleEl;
                if (omTitleVerifiedTicks >= 2) {
                  titleDone = true;
                }
              } else if (!isOmPlaceholderText(existingVal) && existingVal.length > 0 && attempts === 1) {
                resolvedTitleEl = omTitleEl;
                titleDone = true;
              } else {
                fillTitleElement(omTitleEl, nextTitle, { skipBlur: true });
                resolvedTitleEl = omTitleEl;
                omTitleVerifiedTicks = 1;
                console.log('[NiceMD Automation] OM (企鹅号) title filled:', nextTitle, omTitleEl.tagName);
              }
            }
          } else {
            const matchedTitles = Array.from(document.querySelectorAll(config.title)).filter((el) => {
              if (!isActualTitleEditable(el)) return false;
              if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
              const ph = el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '';
              if (/搜索|search|导语|摘要/i.test(ph)) return false;
              if (el.closest('header, nav, [class*="global-nav"]')) return false;
              return true;
            });

            // Structural fallback for Netease (mp.163.com) where title sits next to "标题指南" or "(5~64个字)"
            if (matchedTitles.length === 0 && platform === 'netease') {
              const guideMarker = Array.from(document.querySelectorAll('a, span, div, button')).find((el) => {
                if (el.children.length > 2) return false;
                const t = (el.textContent || '').replace(/\s+/g, '');
                return t.includes('标题指南') || t.includes('5~64个字');
              });
              if (guideMarker) {
                let cur = guideMarker.parentElement;
                for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
                  const candidate = Array.from(cur.querySelectorAll('textarea, input, [contenteditable="true"], [contenteditable="plaintext-only"]')).find((el) => {
                    if (!isActualTitleEditable(el)) return false;
                    if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
                    return !el.classList.contains('ProseMirror') && !el.classList.contains('ql-editor');
                  });
                  if (candidate) {
                    matchedTitles.push(candidate);
                    break;
                  }
                  cur = cur.parentElement;
                }
              }
            }

            // Structural fallback for Baijiahao where title ("请输入标题（2 - 64字）") sits next to "智能标题"
            if (matchedTitles.length === 0 && platform === 'baijiahao') {
              const bjhMarker = Array.from(document.querySelectorAll('span, div, p, button, label')).find((el) => {
                if (el.children.length > 3 || el.offsetWidth === 0 || el.offsetHeight === 0) return false;
                const t = (el.textContent || '').replace(/\s+/g, '');
                return t.includes('请输入标题') || t.includes('2-64字') || t === '智能标题';
              });
              if (bjhMarker) {
                let cur = bjhMarker.parentElement;
                for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
                  if (cur.querySelector('#ueditor_0, .edui-editor-iframeholder iframe')) break;
                  const candidate = Array.from(cur.querySelectorAll('textarea, input, [contenteditable="true"], [contenteditable="plaintext-only"]')).find((el) => {
                    if (!isActualTitleEditable(el)) return false;
                    if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
                    const rect = el.getBoundingClientRect();
                    if (rect.height > 180) return false;
                    return !el.classList.contains('ProseMirror') && !el.classList.contains('ueditor-content');
                  });
                  if (candidate) {
                    matchedTitles.push(candidate);
                    break;
                  }
                  cur = cur.parentElement;
                }
              }
            }

            matchedTitles.forEach((el) => {
              const maxLen = (platform === 'netease' || platform === 'baijiahao' || platform === 'eastmoney')
                ? 64
                : (el.maxLength && el.maxLength > 0 ? el.maxLength : 0);
              const nextTitle = (maxLen > 0 && payload.title.length > maxLen)
                ? payload.title.slice(0, maxLen)
                : payload.title;
              fillTitleElement(el, nextTitle);
              resolvedTitleEl = el;
              titleDone = true;
              console.log(`[NiceMD Automation] Title filled successfully for ${platform}:`, nextTitle);
            });
          }
        } catch (e) {
          console.warn('[NiceMD Automation] Title injection error:', e);
        }
      }
      
      // 2. Find and fill editor element EXACTLY ONCE
      if (!bodyDone) {
        if (platform === 'tencentcloud' || platform === 'tencent-cloud') {
          const monacoRoot = document.querySelector('.monaco-editor');
          const isMonacoVisible = Boolean(
            monacoRoot && monacoRoot.offsetParent !== null && monacoRoot.getBoundingClientRect().height > 20
          );
          const richEditor = findElement('.ProseMirror[contenteditable="true"], [contenteditable="true"], .article-content [contenteditable="true"]');
          const tcEditor = isMonacoVisible
            ? monacoRoot
            : (richEditor || document.querySelector('.view-lines, .monaco-mouse-cursor-text, [data-mprt], .article-content'));
          if (tcEditor) {
            bodyDone = true; // Mark as done immediately so it NEVER injects twice across interval ticks
            const currentText = (tcEditor.value || tcEditor.textContent || '').trim();
            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] Tencent Cloud editor already contains article content, skipping duplicate paste.');
            } else if (isMonacoVisible) {
              const monacoTextarea = document.querySelector('.monaco-editor textarea.inputarea, .monaco-editor textarea, textarea.inputarea');
              injectIntoPageContext((text) => {
                try {
                  if (window.monaco && window.monaco.editor) {
                    const models = window.monaco.editor.getModels();
                    if (models && models.length > 0) {
                      models.forEach(m => {
                        if (typeof m.setValue === 'function') m.setValue(text);
                      });
                      return;
                    }
                    const editors = window.monaco.editor.getEditors ? window.monaco.editor.getEditors() : [];
                    if (editors && editors.length > 0) {
                      editors.forEach(ed => {
                        if (typeof ed.setValue === 'function') ed.setValue(text);
                      });
                      return;
                    }
                  }
                  const monacoNodes = document.querySelectorAll('.monaco-editor, [data-mprt]');
                  monacoNodes.forEach(node => {
                    for (const k of Object.keys(node)) {
                      if (node[k] && typeof node[k].setValue === 'function') {
                        node[k].setValue(text);
                      }
                    }
                  });
                  if (window.editor && typeof window.editor.setValue === 'function') {
                    window.editor.setValue(text);
                  }
                } catch (err) {
                  console.error('[NiceMD Automation] Tencent Cloud Monaco injection error:', err);
                }
              }, payload.markdown);

              if (monacoTextarea) {
                setTimeout(() => {
                  const updatedText = (monacoRoot.textContent || '').trim();
                  if (!mdPrefix || !updatedText.includes(mdPrefix.slice(0, 15))) {
                    monacoTextarea.focus();
                    try {
                      const dt = new DataTransfer();
                      dt.setData('text/plain', payload.markdown);
                      monacoTextarea.dispatchEvent(new ClipboardEvent('paste', {
                        bubbles: true,
                        cancelable: true,
                        clipboardData: dt
                      }));
                    } catch (e) {}
                  }
                }, 120);
              }
              console.log(`[NiceMD Automation] Tencent Cloud Monaco Editor injected once on attempt ${attempts}.`);
            } else {
              const targetFormat = payload.html ? 'text/html' : 'text/plain';
              simulatePaste(tcEditor, payload.markdown, payload.html, targetFormat);
              console.log(`[NiceMD Automation] Tencent Cloud Rich Text Editor injected once (${targetFormat}) on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'aliyun') {
          const isValidAliyunBody = (el) => {
            if (!el) return false;
            if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return false;
            if (el.closest('header, nav, [class*="global-nav"], [class*="title"], [class*="Title"], [class*="summary"], [class*="abstract"]')) return false;
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            if (/标题|摘要|简介|标签|搜索|search/i.test(ph)) return false;
            const rect = el.getBoundingClientRect();
            return rect.width >= 180 && rect.height >= 80;
          };

          const cmRoot = document.querySelector('.CodeMirror');
          const cm6El = document.querySelector('.cm-editor .cm-content[contenteditable="true"], .cm-content[contenteditable="true"]');
          const monacoRoot = document.querySelector('.monaco-editor');
          const isMonacoVisible = Boolean(
            monacoRoot && monacoRoot.offsetParent !== null && monacoRoot.getBoundingClientRect().height > 60
          );
          const aceRoot = document.querySelector('.ace_editor');
          const richCand = Array.from(document.querySelectorAll(
            '.lake-content-editor-core[contenteditable="true"], .ne-engine[contenteditable="true"], .ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .vditor-ir [contenteditable="true"], .vditor-wysiwyg [contenteditable="true"], [contenteditable="true"]'
          )).find(isValidAliyunBody) || null;
          const mdTextareaCand = Array.from(document.querySelectorAll(
            '.bytemd-editor textarea, .cherry-editor textarea, .vditor-sv textarea, textarea'
          )).find(isValidAliyunBody) || null;

          const aliyunEditor = (cmRoot && cmRoot.getBoundingClientRect().height > 60 ? cmRoot : null)
            || (cm6El && isValidAliyunBody(cm6El) ? cm6El : null)
            || (isMonacoVisible ? monacoRoot : null)
            || (aceRoot && aceRoot.getBoundingClientRect().height > 60 ? aceRoot : null)
            || richCand
            || mdTextareaCand;

          if (aliyunEditor) {
            bodyDone = true;
            const currentText = (aliyunEditor.value || aliyunEditor.textContent || '').trim();
            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] Aliyun editor already contains content, skipping duplicate paste.');
            } else {
              // 1. Page-context CodeMirror 5 / CodeMirror 6 / Monaco / Ace / global editor setter
              injectIntoPageContext((text) => {
                try {
                  document.querySelectorAll('.CodeMirror').forEach(node => {
                    if (node.CodeMirror && typeof node.CodeMirror.setValue === 'function') {
                      node.CodeMirror.setValue(text);
                      if (typeof node.CodeMirror.save === 'function') node.CodeMirror.save();
                    }
                  });
                  document.querySelectorAll('.cm-content').forEach(node => {
                    const view = node.cmView && node.cmView.view;
                    if (view && view.state && typeof view.dispatch === 'function') {
                      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
                    }
                  });
                  if (window.monaco && window.monaco.editor) {
                    const models = window.monaco.editor.getModels();
                    if (models && models.length > 0) {
                      models.forEach(m => {
                        if (typeof m.setValue === 'function') m.setValue(text);
                      });
                    }
                  }
                  if (window.ace) {
                    document.querySelectorAll('.ace_editor').forEach(node => {
                      try {
                        const ed = window.ace.edit(node);
                        if (ed && typeof ed.setValue === 'function') ed.setValue(text, -1);
                      } catch (e) {}
                    });
                  }
                  if (window.editor && typeof window.editor.setValue === 'function') {
                    window.editor.setValue(text);
                  }
                } catch (e) {}
              }, payload.markdown || '');

              // 2. Editor-specific fallback if page-context setter did not populate
              const isMarkdownEditor = Boolean(cmRoot || cm6El || isMonacoVisible || aceRoot || aliyunEditor.tagName === 'TEXTAREA');
              if (cmRoot) {
                setTimeout(() => {
                  const cmTa = cmRoot.querySelector('textarea');
                  if (cmTa && !(cmRoot.textContent || '').includes(mdPrefix.slice(0, 15))) {
                    cmTa.focus();
                    try {
                      const dt = new DataTransfer();
                      dt.setData('text/plain', payload.markdown || '');
                      cmTa.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
                    } catch (e) {}
                  }
                }, 140);
              } else if (isMonacoVisible) {
                setTimeout(() => {
                  const monacoTa = monacoRoot.querySelector('textarea.inputarea, textarea');
                  if (monacoTa && !(monacoRoot.textContent || '').includes(mdPrefix.slice(0, 15))) {
                    monacoTa.focus();
                    try {
                      const dt = new DataTransfer();
                      dt.setData('text/plain', payload.markdown || '');
                      monacoTa.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
                    } catch (e) {}
                  }
                }, 140);
              } else if (aliyunEditor.tagName === 'TEXTAREA') {
                aliyunEditor.focus();
                const proto = window.HTMLTextAreaElement.prototype;
                const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                if (nativeSetter) {
                  nativeSetter.call(aliyunEditor, payload.markdown || '');
                } else {
                  aliyunEditor.value = payload.markdown || '';
                }
                aliyunEditor.dispatchEvent(new Event('input', { bubbles: true }));
                aliyunEditor.dispatchEvent(new Event('change', { bubbles: true }));
              } else {
                const htmlBody = payload.html || (payload.markdown
                  ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
                  : '');
                const pasteFormat = isMarkdownEditor ? 'text/plain' : (htmlBody ? 'text/html' : 'text/plain');
                simulatePaste(aliyunEditor, payload.markdown || '', htmlBody, pasteFormat);
                setTimeout(() => {
                  const afterText = (aliyunEditor.textContent || '').trim();
                  if (afterText.length < 5) {
                    aliyunEditor.focus();
                    try {
                      if (!isMarkdownEditor && htmlBody) {
                        document.execCommand('insertHTML', false, htmlBody);
                      } else {
                        document.execCommand('insertText', false, payload.markdown || '');
                      }
                    } catch (e) {}
                  }
                }, 180);
              }
              console.log(`[NiceMD Automation] Aliyun Editor injected once on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'baijiahao') {
          const ueIframe = document.querySelector('#ueditor_0, .edui-editor-iframeholder iframe');
          const titleRect = resolvedTitleEl ? resolvedTitleEl.getBoundingClientRect() : null;
          const isTitleRelated = (el) => {
            if (!el) return true;
            if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return true;
            if (el.closest('.editor-title, [class*="titleInput"], [class*="title-input"], [class*="TitleInput"], [class*="article-title"]')) return true;
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            if (/标题|2\s*[-~]\s*64/.test(ph)) return true;
            const parentText = (el.parentElement?.textContent || '').replace(/\s+/g, '');
            if (parentText.includes('智能标题') || parentText.includes('请输入标题')) return true;
            const rect = el.getBoundingClientRect();
            if (titleRect && rect.top < titleRect.bottom - 4) return true;
            return false;
          };
          const bjhRichCandidates = Array.from(document.querySelectorAll('.ProseMirror[contenteditable="true"], .ueditor-content[contenteditable="true"], .edui-body-container[contenteditable="true"], [contenteditable="true"]'))
            .filter(el => !isTitleRelated(el) && el.offsetWidth > 0 && el.offsetHeight > 0);
          const bjhRichEl = bjhRichCandidates.find(el => el.getBoundingClientRect().height >= 80) || bjhRichCandidates[0] || null;
          const bjhTarget = ueIframe || bjhRichEl;

          if (bjhTarget) {
            bodyDone = true;
            let existingText = '';
            try {
              if (ueIframe && ueIframe.contentDocument && ueIframe.contentDocument.body) {
                existingText = (ueIframe.contentDocument.body.textContent || '').trim();
              } else if (bjhRichEl) {
                existingText = (bjhRichEl.textContent || '').trim();
              }
            } catch (e) {}

            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (existingText.length > 20 && ((payload.title && existingText.includes(payload.title)) || (mdPrefix && existingText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] Baijiahao editor already contains content, skipping duplicate paste.');
            } else {
              const htmlBody = payload.html || (payload.markdown
                ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
                : '');

              // 1. Page-context Baidu UEditor (window.UE) setter
              injectIntoPageContext((html, text) => {
                try {
                  const contentToSet = html || text || '';
                  if (window.UE && window.UE.instants) {
                    Object.keys(window.UE.instants).forEach(k => {
                      const inst = window.UE.instants[k];
                      if (inst && typeof inst.setContent === 'function') {
                        inst.setContent(contentToSet);
                        if (typeof inst.fireEvent === 'function') inst.fireEvent('contentChange');
                      }
                    });
                  }
                } catch (e) {}
              }, htmlBody, payload.markdown || '');

              // 2. Direct iframe DOM / ProseMirror paste fallback if UE.instants didn't populate
              setTimeout(() => {
                try {
                  if (ueIframe && ueIframe.contentDocument && ueIframe.contentDocument.body) {
                    const iBody = ueIframe.contentDocument.body;
                    if ((iBody.textContent || '').trim().length < 5 && htmlBody) {
                      iBody.focus();
                      iBody.innerHTML = htmlBody;
                      iBody.dispatchEvent(new Event('input', { bubbles: true }));
                      iBody.dispatchEvent(new Event('change', { bubbles: true }));
                      iBody.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
                    }
                  } else if (bjhRichEl && (bjhRichEl.textContent || '').trim().length < 5) {
                    simulatePaste(bjhRichEl, payload.markdown, htmlBody, 'text/html');
                    setTimeout(() => {
                      try {
                        if ((bjhRichEl.textContent || '').trim().length < 5 && htmlBody) {
                          bjhRichEl.focus();
                          document.execCommand('insertHTML', false, htmlBody);
                        }
                      } catch (e) {}
                    }, 100);
                  }
                } catch (e) {}
              }, 120);

              console.log(`[NiceMD Automation] Baijiahao Editor injected once on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'eastmoney') {
          const emEditor = findElement(
            '#editorAreaID .ProseMirror[contenteditable="true"], .editor_area .ProseMirror[contenteditable="true"], #editorAreaID [contenteditable="true"], .ProseMirror[contenteditable="true"]'
          );
          if (emEditor) {
            bodyDone = true;
            const currentText = (emEditor.textContent || '').trim();
            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] Eastmoney editor already contains content, skipping duplicate paste.');
            } else {
              const htmlBody = payload.html || (payload.markdown
                ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
                : '');
              simulatePaste(emEditor, payload.markdown || '', htmlBody, 'text/html');
              setTimeout(() => {
                try {
                  if ((emEditor.textContent || '').trim().length < 5 && htmlBody) {
                    emEditor.focus();
                    document.execCommand('insertHTML', false, htmlBody);
                    emEditor.dispatchEvent(new Event('input', { bubbles: true }));
                  }
                } catch (e) {}
              }, 160);
              console.log(`[NiceMD Automation] Eastmoney ProseMirror editor injected once on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'weibo') {
          const wbCandidates = Array.from(document.querySelectorAll(
            '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .public-DraftEditor-content, [data-slate-editor="true"], [contenteditable="true"], .editor-content'
          )).filter(el => {
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            if (/标题|导语|摘要/.test(ph)) return false;
            return el.offsetWidth > 0 && el.offsetHeight > 0;
          });
          const wbEditor = wbCandidates[0] || findElement(config.editor);
          if (wbEditor) {
            bodyDone = true;
            const currentText = (wbEditor.value || wbEditor.textContent || '').replace(/请输入正文/g, '').trim();
            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] Weibo editor already contains content, skipping duplicate paste.');
            } else {
              const htmlBody = payload.html || (payload.markdown
                ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
                : '');
              simulatePaste(wbEditor, payload.markdown, htmlBody, 'text/html');
              setTimeout(() => {
                try {
                  const afterText = (wbEditor.value || wbEditor.textContent || '').replace(/请输入正文/g, '').trim();
                  if (afterText.length < 5 && htmlBody) {
                    wbEditor.focus();
                    document.execCommand('insertHTML', false, htmlBody);
                    wbEditor.dispatchEvent(new Event('input', { bubbles: true }));
                    wbEditor.dispatchEvent(new Event('change', { bubbles: true }));
                  }
                } catch (e) {}
              }, 140);
              console.log(`[NiceMD Automation] Weibo Editor injected once on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'sspai') {
          const xEditorEl = document.getElementById('xeditor') || document.querySelector('x-editor');
          const xEditorInst = document.querySelector('#xeditor .x-editor-inst[contenteditable="true"], #xeditor .ck-editor__editable[contenteditable="true"], #xeditor [contenteditable="true"], x-editor [contenteditable="true"]');
          if (xEditorEl && xEditorInst) {
            bodyDone = true;
            const currentText = (xEditorInst.textContent || '').trim();
            const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
            if (currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)))) {
              console.log('[NiceMD Automation] SSPAI x-editor already contains content, skipping duplicate paste.');
            } else {
              const htmlBody = payload.html || (payload.markdown
                ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
                : '');

              // 1. Primary: call SSPAI custom <x-editor> CKEditor 5 API directly in main world
              injectIntoPageContext((html) => {
                try {
                  const xel = document.getElementById('xeditor') || document.querySelector('x-editor');
                  if (!xel) return;
                  if (xel.editor && typeof xel.setData === 'function') {
                    xel.setData(html);
                  } else if (xel.editor && typeof xel.editor.setData === 'function') {
                    xel.editor.setData(html);
                  } else {
                    xel.setAttribute('data-input', html);
                    xel.addEventListener('x-editor:editorReady', () => {
                      if (typeof xel.setData === 'function') xel.setData(html);
                    }, { once: true });
                  }
                } catch (e) {
                  console.warn('[NiceMD Automation] SSPAI x-editor setData error:', e);
                }
              }, htmlBody);

              // 2. Fallback: simulate rich HTML paste into .x-editor-inst if CKEditor model did not update
              setTimeout(() => {
                try {
                  const afterText = (xEditorInst.textContent || '').trim();
                  if (afterText.length < 5 && (htmlBody || payload.markdown)) {
                    simulatePaste(xEditorInst, payload.markdown, htmlBody, 'text/html');
                  }
                } catch (e) {}
              }, 260);
              console.log(`[NiceMD Automation] SSPAI x-editor injected once on attempt ${attempts}.`);
            }
          }
        } else if (platform === 'douban') {
          const dbEditor = findDoubanBodyEditor();
          if (dbEditor) {
            const getDoubanEditorText = (el) =>
              String(el.value !== undefined ? el.value : (el.textContent || ''))
                .replace(/此刻你想要分享\.{0,3}/g, '')
                .replace(/[\u200B\uFEFF\r\n]+/g, '')
                .trim();

            const plainBody = payload.markdown || '';
            const htmlBody = payload.html || (plainBody
              ? `<p>${escapeHtmlText(plainBody).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
              : '');
            const minExpected = Math.min(5, Math.max(1, plainBody.replace(/\s+/g, '').length));
            const currentText = getDoubanEditorText(dbEditor);
            const mdPrefix = plainBody.trim().slice(0, 30);

            if (
              currentText.length >= minExpected &&
              (currentText.length > 15 || (payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)) || doubanBodyAttempts > 0)
            ) {
              bodyDone = true;
              console.log('[NiceMD Automation] Douban editor confirmed populated, skipping duplicate paste.');
            } else if (dbEditor.tagName === 'TEXTAREA' || dbEditor.tagName === 'INPUT') {
              doubanBodyAttempts++;
              doubanLastBodyTryAt = Date.now();
              fillTitleElement(dbEditor, plainBody, { skipBlur: true });
              if (getDoubanEditorText(dbEditor).length >= minExpected) {
                bodyDone = true;
              }
              console.log(`[NiceMD Automation] Douban textarea filled on attempt ${attempts}.`);
            } else if (doubanBodyAttempts < 6 && (Date.now() - doubanLastBodyTryAt) >= 650) {
              doubanBodyAttempts++;
              doubanLastBodyTryAt = Date.now();
              const dbDoc = dbEditor.ownerDocument || document;
              const dbWin = dbDoc.defaultView || window;
              const tryNum = doubanBodyAttempts;

              const placeDraftSelection = () => {
                try {
                  dbEditor.focus();
                  const leaf = dbEditor.querySelector('[data-offset-key] span[data-text="true"], [data-offset-key], .public-DraftStyleDefault-block, p') || dbEditor;
                  leaf.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
                  leaf.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
                  leaf.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                  const sel = dbWin.getSelection();
                  if (sel) {
                    const range = dbDoc.createRange();
                    range.selectNodeContents(leaf);
                    range.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(range);
                  }
                } catch (e) {}
              };
              const buildDt = () => {
                const dt = new DataTransfer();
                dt.setData('text/plain', plainBody);
                if (htmlBody) dt.setData('text/html', htmlBody);
                return dt;
              };

              // 1. Direct ClipboardEvent('paste') in Isolated World (works under strict CSP)
              placeDraftSelection();
              try {
                dbEditor.dispatchEvent(new ClipboardEvent('paste', {
                  bubbles: true,
                  cancelable: true,
                  clipboardData: buildDt()
                }));
              } catch (e) {}

              // 2. Verified fallback chain (every step checks getDoubanEditorText first to prevent double paste)
              setTimeout(() => {
                if (getDoubanEditorText(dbEditor).length >= minExpected) {
                  bodyDone = true;
                  return;
                }
                placeDraftSelection();
                try {
                  dbEditor.dispatchEvent(new InputEvent('beforeinput', {
                    inputType: 'insertFromPaste',
                    dataTransfer: buildDt(),
                    bubbles: true,
                    cancelable: true
                  }));
                } catch (e) {}

                setTimeout(() => {
                  if (getDoubanEditorText(dbEditor).length >= minExpected) {
                    bodyDone = true;
                    return;
                  }
                  placeDraftSelection();
                  try {
                    if (htmlBody) {
                      dbDoc.execCommand('insertHTML', false, htmlBody);
                    }
                  } catch (e) {}

                  setTimeout(() => {
                    if (getDoubanEditorText(dbEditor).length >= minExpected) {
                      bodyDone = true;
                      return;
                    }
                    placeDraftSelection();
                    try {
                      dbDoc.execCommand('insertText', false, plainBody);
                    } catch (e) {}

                    setTimeout(() => {
                      if (getDoubanEditorText(dbEditor).length >= minExpected) {
                        bodyDone = true;
                        return;
                      }
                      placeDraftSelection();
                      try {
                        dbEditor.dispatchEvent(new InputEvent('beforeinput', {
                          inputType: 'insertText',
                          data: plainBody,
                          bubbles: true,
                          cancelable: true
                        }));
                      } catch (e) {}

                      setTimeout(() => {
                        if (getDoubanEditorText(dbEditor).length >= minExpected) {
                          bodyDone = true;
                          return;
                        }
                        if (tryNum >= 2) {
                          try {
                            dbEditor.focus();
                            if (htmlBody) dbEditor.innerHTML = htmlBody;
                            else dbEditor.textContent = plainBody;
                            dbEditor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
                            dbEditor.dispatchEvent(new Event('change', { bubbles: true }));
                          } catch (e) {}
                          if (getDoubanEditorText(dbEditor).length >= minExpected) {
                            bodyDone = true;
                            return;
                          }
                        }
                        // Best-effort Main World paste for environments without inline-script CSP
                        injectIntoPageContext((plainText, richHtml) => {
                          try {
                            const ed = document.querySelector(
                              '.public-DraftEditor-content[contenteditable="true"], .DraftEditor-editorContainer [contenteditable="true"], .DraftEditor-root [contenteditable="true"], .ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"][role="textbox"]'
                            );
                            if (!ed) return;
                            ed.focus();
                            const leaf = ed.querySelector('[data-offset-key] span[data-text="true"], [data-offset-key], .public-DraftStyleDefault-block, p') || ed;
                            const sel = window.getSelection();
                            if (sel) {
                              const range = document.createRange();
                              range.selectNodeContents(leaf);
                              range.collapse(true);
                              sel.removeAllRanges();
                              sel.addRange(range);
                            }
                            const dt = new DataTransfer();
                            if (plainText) dt.setData('text/plain', plainText);
                            if (richHtml) dt.setData('text/html', richHtml);
                            ed.dispatchEvent(new ClipboardEvent('paste', {
                              bubbles: true,
                              cancelable: true,
                              clipboardData: dt
                            }));
                          } catch (e) {}
                        }, plainBody, htmlBody);
                      }, 120);
                    }, 120);
                  }, 120);
                }, 130);
              }, 140);
              console.log(`[NiceMD Automation] Douban editor injection try #${doubanBodyAttempts} on attempt ${attempts}.`);
            } else if (doubanBodyAttempts >= 6) {
              bodyDone = true;
            }
          }
        } else if (platform === 'sohu') {
          const getSohuBodyText = (el) => {
            if (!el) return '';
            const raw = el.value !== undefined ? String(el.value) : String(el.textContent || '');
            return raw
              .replace(/请输入正文|请输入内容/g, '')
              .replace(/[\u200B\uFEFF\r\n]+/g, '')
              .trim();
          };
          const isValidSohuBody = (el) => {
            if (!el) return false;
            if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return false;
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            if (/标题|摘要|简介|标签|话题|搜索|search/i.test(ph)) return false;
            const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
            if (!rect || rect.width < 120 || rect.height < 36) return false;
            return true;
          };
          const findSohuBodyTarget = () => {
            // 1. Direct contenteditable editors
            const richEl = Array.from(document.querySelectorAll(
              '.ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"]'
            )).find(isValidSohuBody) || null;
            if (richEl) return { kind: 'rich', el: richEl };

            // 2. Textarea body (e.g. Sohu addmoment / short-post composer)
            const titleBottom = resolvedTitleEl ? resolvedTitleEl.getBoundingClientRect().bottom : 0;
            const taEl = Array.from(document.querySelectorAll('textarea[placeholder*="请输入正文"], textarea[placeholder*="正文"], textarea')).find((el) => {
              if (!isValidSohuBody(el) || el.disabled || el.readOnly) return false;
              const ph = (el.getAttribute('placeholder') || '').trim();
              if (/正文|内容/.test(ph)) return true;
              const rect = el.getBoundingClientRect();
              return titleBottom === 0 || rect.top >= titleBottom - 10;
            }) || null;
            if (taEl) return { kind: 'textarea', el: taEl };

            // 3. Structural lookup around "请输入正文" placeholder node
            const marker = Array.from(document.querySelectorAll('div, span, p, textarea, label')).find((el) => {
              if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
              const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
              if (ph.includes('请输入正文')) return true;
              if (el.children.length <= 2) {
                const t = (el.textContent || '').replace(/\s+/g, '').trim();
                if (t === '请输入正文') return true;
              }
              return false;
            });
            if (marker) {
              if (marker.tagName === 'TEXTAREA' && isValidSohuBody(marker)) return { kind: 'textarea', el: marker };
              if (marker.isContentEditable && isValidSohuBody(marker)) return { kind: 'rich', el: marker };
              let cur = marker;
              for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
                const ce = Array.from(cur.querySelectorAll('[contenteditable="true"]')).find(isValidSohuBody);
                if (ce) return { kind: 'rich', el: ce };
                const ta = Array.from(cur.querySelectorAll('textarea')).find(isValidSohuBody);
                if (ta) return { kind: 'textarea', el: ta };
                cur = cur.parentElement;
              }
            }

            // 4. Accessible same-origin rich-text iframe (e.g. UEditor / TinyMCE)
            const iframe = Array.from(document.querySelectorAll('iframe#ueditor_0, .edui-editor-iframeholder iframe, iframe.tox-edit-area__iframe, iframe')).find(f => {
              try {
                const r = f.getBoundingClientRect();
                const doc = f.contentDocument || f.contentWindow?.document;
                return r.width > 120 && r.height > 80 && doc && doc.body && (doc.body.isContentEditable || doc.designMode === 'on' || doc.body.classList?.contains('view'));
              } catch (e) { return false; }
            }) || null;
            if (iframe) return { kind: 'iframe', el: iframe };
            return null;
          };

          const sohuFound = findSohuBodyTarget();
          if (sohuFound) {
            const isAddMoment = /addmoment/i.test(window.location.pathname || window.location.href || '');
            const rawPlainBody = (payload.markdown || '').trim() || (payload.html ? payload.html.replace(/<[^>]+>/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '');
            // 搜狐号「动态」(addmoment) 编辑区每条换行都会生成一个独立段落块，Markdown 的双换行 (\n\n) 会额外插入空段落导致段落间距过大
            const compactSohuMomentText = (raw) => String(raw || '')
              .replace(/\r\n?/g, '\n')
              .split('\n')
              .map(line => line.trim())
              .filter(Boolean)
              .join('\n');
            const plainBody = isAddMoment ? compactSohuMomentText(rawPlainBody) : rawPlainBody;
            const lightHtml = plainBody
              ? plainBody
                  .split('\n')
                  .map(line => `<p>${escapeHtmlText(line)}</p>`)
                  .join('')
              : '';
            // On addmoment ("动态"), prefer lightweight <p> HTML over WeChat <section style="..."> wrappers that moment editors strip
            const targetHtml = isAddMoment ? lightHtml : (payload.html || lightHtml);
            const minExpected = Math.min(5, Math.max(1, plainBody.replace(/\s+/g, '').length));

            if (sohuFound.kind === 'iframe') {
              try {
                const iBody = (sohuFound.el.contentDocument || sohuFound.el.contentWindow?.document)?.body;
                if (iBody) {
                  if (getSohuBodyText(iBody).length < minExpected) {
                    iBody.focus();
                    iBody.innerHTML = targetHtml;
                    iBody.dispatchEvent(new Event('input', { bubbles: true }));
                    iBody.dispatchEvent(new Event('change', { bubbles: true }));
                  }
                  if (getSohuBodyText(iBody).length >= minExpected) {
                    bodyDone = true;
                  }
                }
              } catch (e) {}
            } else if (sohuFound.kind === 'textarea') {
              const taEl = sohuFound.el;
              if (getSohuBodyText(taEl).length >= minExpected) {
                bodyDone = true;
              } else if (sohuBodyAttempts < 6 && (Date.now() - sohuLastBodyTryAt) >= 600) {
                sohuBodyAttempts++;
                sohuLastBodyTryAt = Date.now();
                fillTitleElement(taEl, plainBody, { skipBlur: true });
                if (getSohuBodyText(taEl).length >= minExpected) {
                  bodyDone = true;
                }
                console.log(`[NiceMD Automation] Sohu textarea filled try #${sohuBodyAttempts} on attempt ${attempts}.`);
              } else if (sohuBodyAttempts >= 6) {
                bodyDone = true;
              }
            } else {
              const sohuRichEl = sohuFound.el;
              const currentText = getSohuBodyText(sohuRichEl);
              const mdPrefix = plainBody.slice(0, 30);
              if (
                currentText.length >= minExpected &&
                (currentText.length > 15 || (payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix)) || sohuBodyAttempts > 0)
              ) {
                bodyDone = true;
                console.log('[NiceMD Automation] Sohu editor confirmed populated.');
              } else if (sohuBodyAttempts < 6 && (Date.now() - sohuLastBodyTryAt) >= 650) {
                sohuBodyAttempts++;
                sohuLastBodyTryAt = Date.now();
                const tryNum = sohuBodyAttempts;

                const placeSohuCaret = () => {
                  try {
                    sohuRichEl.focus();
                    const leaf = sohuRichEl.querySelector('p, div, span') || sohuRichEl;
                    const sel = window.getSelection();
                    if (sel) {
                      const range = document.createRange();
                      range.selectNodeContents(leaf);
                      range.collapse(true);
                      sel.removeAllRanges();
                      sel.addRange(range);
                    }
                  } catch (e) {}
                };
                const buildSohuDt = () => {
                  const dt = new DataTransfer();
                  dt.setData('text/plain', plainBody);
                  if (!isAddMoment && targetHtml) dt.setData('text/html', targetHtml);
                  return dt;
                };

                // 1. ClipboardEvent('paste')
                placeSohuCaret();
                try {
                  sohuRichEl.dispatchEvent(new ClipboardEvent('paste', {
                    bubbles: true,
                    cancelable: true,
                    clipboardData: buildSohuDt()
                  }));
                } catch (e) {}

                // 2. Verified fallback chain (every step checks getSohuBodyText first so placeholder "请输入正文" never fools it)
                setTimeout(() => {
                  if (getSohuBodyText(sohuRichEl).length >= minExpected) {
                    bodyDone = true;
                    return;
                  }
                  placeSohuCaret();
                  try {
                    sohuRichEl.dispatchEvent(new InputEvent('beforeinput', {
                      inputType: 'insertFromPaste',
                      dataTransfer: buildSohuDt(),
                      bubbles: true,
                      cancelable: true
                    }));
                  } catch (e) {}

                  setTimeout(() => {
                    if (getSohuBodyText(sohuRichEl).length >= minExpected) {
                      bodyDone = true;
                      return;
                    }
                    placeSohuCaret();
                    try {
                      if (isAddMoment) {
                        document.execCommand('insertText', false, plainBody);
                      } else if (targetHtml) {
                        document.execCommand('insertHTML', false, targetHtml);
                      }
                    } catch (e) {}

                    setTimeout(() => {
                      if (getSohuBodyText(sohuRichEl).length >= minExpected) {
                        bodyDone = true;
                        return;
                      }
                      placeSohuCaret();
                      try {
                        if (isAddMoment && targetHtml) {
                          document.execCommand('insertHTML', false, targetHtml);
                        } else {
                          document.execCommand('insertText', false, plainBody);
                        }
                      } catch (e) {}

                      setTimeout(() => {
                        if (getSohuBodyText(sohuRichEl).length >= minExpected) {
                          bodyDone = true;
                          return;
                        }
                        placeSohuCaret();
                        try {
                          sohuRichEl.dispatchEvent(new InputEvent('beforeinput', {
                            inputType: 'insertText',
                            data: plainBody,
                            bubbles: true,
                            cancelable: true
                          }));
                        } catch (e) {}

                        if (tryNum >= 2 && getSohuBodyText(sohuRichEl).length < minExpected) {
                          try {
                            sohuRichEl.focus();
                            if (targetHtml && !isAddMoment) sohuRichEl.innerHTML = targetHtml;
                            else sohuRichEl.textContent = plainBody;
                            try {
                              sohuRichEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: plainBody, inputType: 'insertText' }));
                            } catch (e) {
                              sohuRichEl.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                            sohuRichEl.dispatchEvent(new Event('compositionend', { bubbles: true }));
                            sohuRichEl.dispatchEvent(new Event('change', { bubbles: true }));
                            sohuRichEl.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
                          } catch (e) {}
                        }
                        if (getSohuBodyText(sohuRichEl).length >= minExpected) {
                          bodyDone = true;
                        }
                      }, 130);
                    }, 130);
                  }, 130);
                }, 140);
                console.log(`[NiceMD Automation] Sohu v4 editor injection try #${sohuBodyAttempts} on attempt ${attempts}.`);
              } else if (sohuBodyAttempts >= 6) {
                bodyDone = true;
              }
            }
          }
        } else if (platform === 'smzdm') {
          const isValidSmzdmBody = (el) => {
            if (!el) return false;
            if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return false;
            const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
            if (/标题|摘要|简介|标签|话题/.test(ph)) return false;
            const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
            if (!rect || rect.width < 120 || rect.height < 40) return false;
            return true;
          };
          const smzdmRichEl = Array.from(document.querySelectorAll(
            '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .edui-body-container[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-slate-editor="true"], [contenteditable="true"]'
          )).find(isValidSmzdmBody) || null;
          const smzdmIframe = !smzdmRichEl
            ? Array.from(document.querySelectorAll('iframe#ueditor_0, .edui-editor-iframeholder iframe, iframe.tox-edit-area__iframe, iframe')).find(f => {
                try {
                  const r = f.getBoundingClientRect();
                  const doc = f.contentDocument || f.contentWindow?.document;
                  return r.width > 120 && r.height > 80 && doc && doc.body && (doc.body.isContentEditable || doc.designMode === 'on' || doc.body.classList?.contains('view'));
                } catch (e) { return false; }
              })
            : null;
          const smzdmTarget = smzdmRichEl || smzdmIframe;
          if (smzdmTarget) {
            bodyDone = true;
            const htmlBody = payload.html || (payload.markdown
              ? `<p>${payload.markdown.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
              : '');
            if (smzdmIframe) {
              try {
                const iBody = (smzdmIframe.contentDocument || smzdmIframe.contentWindow?.document)?.body;
                if (iBody && (iBody.textContent || '').trim().length < 20) {
                  iBody.focus();
                  iBody.innerHTML = htmlBody;
                  iBody.dispatchEvent(new Event('input', { bubbles: true }));
                  iBody.dispatchEvent(new Event('change', { bubbles: true }));
                }
              } catch (e) {}
            } else {
              const currentText = (smzdmRichEl.textContent || '').trim();
              const mdPrefix = (payload.markdown || '').trim().slice(0, 30);
              if (!(currentText.length > 20 && ((payload.title && currentText.includes(payload.title)) || (mdPrefix && currentText.includes(mdPrefix))))) {
                simulatePaste(smzdmRichEl, payload.markdown || '', htmlBody, 'text/html');
                setTimeout(() => {
                  try {
                    if ((smzdmRichEl.textContent || '').trim().length < 5 && htmlBody) {
                      smzdmRichEl.focus();
                      document.execCommand('insertHTML', false, htmlBody);
                      smzdmRichEl.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                  } catch (e) {}
                }, 160);
              }
            }
            console.log(`[NiceMD Automation] SMZDM editor injected once on attempt ${attempts}.`);
          }
        } else {
          let editorEl = null;
          if (platform === 'om') {
            const omCandidates = Array.from(document.querySelectorAll(config.editor)).filter((el) => {
              if (!el || (el.offsetWidth === 0 && el.offsetHeight === 0)) return false;
              if (resolvedTitleEl && (el === resolvedTitleEl || resolvedTitleEl.contains(el) || el.contains(resolvedTitleEl))) return false;
              const ph = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim();
              if (/请输入标题|5[-~～]64个?字/.test(ph)) return false;
              if (el.closest('.article-title, [class*="title-input" i], [class*="titleInput" i]')) return false;
              const rect = el.getBoundingClientRect();
              return rect.width >= 150 && rect.height >= 120;
            });
            if (omCandidates.length > 0) {
              omCandidates.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height);
              editorEl = omCandidates[0];
            }
          }
          if (!editorEl) {
            editorEl = findElement(config.editor);
            if (editorEl && resolvedTitleEl && (editorEl === resolvedTitleEl || resolvedTitleEl.contains(editorEl) || editorEl.contains(resolvedTitleEl))) {
              editorEl = null;
            }
          }
          if (editorEl) {
            bodyDone = true; // Mark as done immediately so it NEVER re-runs in future interval ticks
            const currentContent = (editorEl.value || editorEl.textContent || '').trim();
            if (currentContent.length > 20 && (
              (payload.title && currentContent.includes(payload.title)) || 
              (payload.markdown && currentContent.includes(payload.markdown.slice(0, 30)))
            )) {
              console.log(`[NiceMD Automation] Editor already contains article content for ${platform}, skipping duplicate paste.`);
            } else {
              console.log(`[NiceMD Automation] Editor element found on attempt ${attempts}, injecting single paste.`);
              let htmlToPaste = payload.html;
              if (platform === 'om' && htmlToPaste && /data-material|data-heading|inline-table|table-cell/i.test(htmlToPaste)) {
                try {
                  const parser = new DOMParser();
                  const doc = parser.parseFromString(`<div id="__om_clean__">${htmlToPaste}</div>`, 'text/html');
                  const root = doc.getElementById('__om_clean__');
                  if (root) {
                    root.querySelectorAll('section[data-heading], section[data-material="true"]').forEach((sec) => {
                      sec.querySelectorAll('svg').forEach(s => s.remove());
                      const headingTag = (sec.getAttribute('data-heading') || 'h2').toLowerCase();
                      const tagName = /^h[1-6]$/.test(headingTag) ? headingTag : 'h2';
                      const text = (sec.textContent || '').replace(/\s+/g, ' ').trim();
                      if (text) {
                        const h = doc.createElement(tagName);
                        h.textContent = text;
                        sec.replaceWith(h);
                      } else {
                        sec.remove();
                      }
                    });
                    root.querySelectorAll('svg').forEach(s => s.remove());
                    htmlToPaste = root.innerHTML;
                  }
                } catch (e) {}
              }
              simulatePaste(editorEl, payload.markdown, htmlToPaste, config.format);
            }
          }
        }
      }

      // 3. Find and inject Cover Image if present (strictly targeted to article cover / settings area)
      if (!coverDone && payload.cover) {
        try {
          const find51CtoCoverSection = () => {
            if (platform !== '51cto') return null;
            const candidates = Array.from(document.querySelectorAll('div, section, li, tr, span, label, p'));
            let best = null;
            for (const el of candidates) {
              const t = el.textContent || '';
              if (!t.includes('封面建议尺寸') && !t.includes('500*300') && t.trim() !== '封面设置') continue;
              let cur = el;
              for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
                const ct = cur.textContent || '';
                if (cur.querySelector('#title, .CodeMirror, .editormd, textarea[name="content"]')) break;
                if ((ct.includes('封面设置') || ct.includes('封面建议尺寸')) && (ct.includes('单图') || cur.querySelector('input[type="file"]'))) {
                  best = cur;
                  if (cur.querySelector('input[type="file"]')) return cur;
                }
                cur = cur.parentElement;
              }
            }
            return best;
          };

          const has51CtoPreview = (section) => {
            if (!section) return false;
            const imgs = Array.from(section.querySelectorAll('img'));
            for (const img of imgs) {
              const src = img.getAttribute('src') || img.src || '';
              if (!src || src.startsWith('data:image/svg') || /\b(icon|plus|add|avatar)\b/i.test(src)) continue;
              if ((src.startsWith('http') || src.startsWith('blob:') || src.startsWith('data:image/')) && (img.offsetWidth >= 40 || img.naturalWidth >= 40)) {
                return true;
              }
            }
            const bgNodes = Array.from(section.querySelectorAll('[style*="background-image"]'));
            return bgNodes.some(n => {
              const bg = n.style.backgroundImage || '';
              return bg.includes('url(') && !bg.includes('none') && !bg.includes('.svg') && n.offsetWidth >= 40;
            });
          };

          const cto51Section = platform === '51cto' ? find51CtoCoverSection() : null;
          if (cto51Section) {
            const singleRadioLabel = Array.from(cto51Section.querySelectorAll('label, span, div')).find(el => (el.textContent || '').trim() === '单图');
            if (singleRadioLabel) {
              const radio = singleRadioLabel.querySelector('input[type="radio"]')
                || (singleRadioLabel.previousElementSibling?.type === 'radio' ? singleRadioLabel.previousElementSibling : null)
                || (singleRadioLabel.htmlFor ? document.getElementById(singleRadioLabel.htmlFor) : null);
              if (radio && !radio.checked) {
                radio.click();
                singleRadioLabel.click();
              } else if (!radio) {
                singleRadioLabel.click();
              }
            }
          }

          const hasSohuCoverPreview = () => {
            if (platform !== 'sohu') return false;
            const uploadContainers = Array.from(document.querySelectorAll('[class*="upload"], [class*="cover"], [class*="image-list"], [class*="img-list"], [class*="moment-img"], [class*="pic-list"]')).filter(c => {
              if (c.closest('.ql-toolbar, .edui-editor, [class*="qrcode"], [class*="qr-"]')) return false;
              const txt = (c.textContent || '').trim();
              if (txt.includes('上传管理器')) return false;
              return true;
            });
            for (const box of uploadContainers) {
              const imgs = Array.from(box.querySelectorAll('img'));
              for (const img of imgs) {
                const src = img.getAttribute('src') || img.src || '';
                if (!src || src.startsWith('data:image/svg') || /\b(icon|plus|add|avatar|qr|logo)\b/i.test(src)) continue;
                if ((src.startsWith('http') || src.startsWith('blob:') || src.startsWith('data:image/')) && (img.offsetWidth >= 36 || img.naturalWidth >= 36)) {
                  return true;
                }
              }
              const bgNodes = Array.from(box.querySelectorAll('[style*="background-image"]'));
              if (bgNodes.some(n => {
                const bg = n.style.backgroundImage || '';
                return bg.includes('url(') && !bg.includes('none') && !bg.includes('.svg') && n.offsetWidth >= 36;
              })) {
                return true;
              }
            }
            return false;
          };

          const existingCoverImg = document.querySelector('.next-upload-list img, .upload-item img, .next-upload-list-item img, img[alt="封面图"], .css-6e7dvl img, img.cover, .cover-img, .WriteCover-preview img');
          const hasValidCover = has51CtoPreview(cto51Section) || hasSohuCoverPreview() || (existingCoverImg && (
            (existingCoverImg.tagName === 'IMG' && existingCoverImg.src && existingCoverImg.src.startsWith('http') && !existingCoverImg.src.includes('data:image/svg')) ||
            (existingCoverImg.style && existingCoverImg.style.backgroundImage && existingCoverImg.style.backgroundImage.startsWith('url(') && !existingCoverImg.style.backgroundImage.includes('none'))
          ));

          if (hasValidCover) {
            coverDone = true;
          } else {
            // Helper to find cover file input specifically
            const findCoverFileInput = () => {
              // Sohu dedicated cover / addmoment "上传图片" uploader lookup
              if (platform === 'sohu') {
                const isExcludedSohuFileInput = (inp) => {
                  if (!inp) return true;
                  if (inp.closest('.ql-toolbar, .edui-editor, .w-e-toolbar, [class*="editor-toolbar"]')) return true;
                  const accept = (inp.getAttribute('accept') || '').toLowerCase();
                  if (accept && accept.includes('video') && !accept.includes('image')) return true;
                  const nearText = (inp.closest('div, section, label')?.textContent || '').trim();
                  if (nearText.includes('上传管理器') && !nearText.includes('上传图片') && !nearText.includes('封面')) return true;
                  return false;
                };
                // 1. Structural lookup from "上传图片" / "添加封面" / "上传封面" button/box
                const uploadMarkers = Array.from(document.querySelectorAll('div, span, label, button, p')).filter(el => {
                  if (el.children.length > 3 || el.offsetWidth === 0 || el.offsetHeight === 0) return false;
                  const t = (el.textContent || '').replace(/\s+/g, '').trim();
                  return /^(?:\+?上传图片|\+?添加封面|\+?上传封面|封面图)$/.test(t);
                });
                for (const marker of uploadMarkers) {
                  let cur = marker;
                  for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
                    const inp = Array.from(cur.querySelectorAll('input[type="file"]')).find(i => !isExcludedSohuFileInput(i));
                    if (inp) return inp;
                    cur = cur.parentElement;
                  }
                }
                // 2. Any image file input outside editor toolbar & upload manager (prefer top-most / cover-named)
                const sohuInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(i => !isExcludedSohuFileInput(i));
                const explicitSohu = sohuInputs.find(inp => {
                  const box = inp.closest('div, section, label');
                  const ctx = ((inp.className || '') + ' ' + (inp.id || '') + ' ' + (inp.name || '') + ' ' + (box?.className || '') + ' ' + (box?.textContent || '')).toLowerCase();
                  return ctx.includes('上传图片') || ctx.includes('封面') || ctx.includes('cover') || ctx.includes('upload');
                });
                if (explicitSohu) return explicitSohu;
                if (sohuInputs.length > 0) return sohuInputs[0];
              }

              // 51CTO dedicated 封面设置 file input
              if (platform === '51cto') {
                if (cto51Section) {
                  const sectionInput = cto51Section.querySelector('input[type="file"]');
                  if (sectionInput) return sectionInput;
                }
                const ctoCoverInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(inp => {
                  if (inp.closest('.editormd, .CodeMirror, .bytemd, .w-e-toolbar, [class*="editor-toolbar"], [class*="markdown"]')) {
                    return false;
                  }
                  const box = inp.closest('[class*="cover"], [id*="cover"], [class*="thumb"], [class*="poster"], .upload, [class*="upload"]');
                  return Boolean(box);
                });
                if (ctoCoverInputs.length > 0) return ctoCoverInputs[0];
              }

              // A0. Weibo Toutiao v5 cover input lookup (exclude inline editor image inputs; reveal cover trigger if needed)
              if (platform === 'weibo') {
                const isInsideBodyToolbar = (inp) => Boolean(
                  inp.closest('.ProseMirror, .ql-toolbar, .ql-container, .editor-content, [class*="editor-toolbar"], [class*="ql-"], [class*="rich-text"]')
                );
                const wbInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(inp => {
                  if (isInsideBodyToolbar(inp)) return false;
                  const accept = (inp.getAttribute('accept') || '').toLowerCase();
                  const ctx = ((inp.className || '') + ' ' + (inp.id || '') + ' ' + (inp.name || '') + ' ' + (inp.parentElement?.className || '') + ' ' + (inp.closest('div, section, label')?.textContent || '')).toLowerCase();
                  return ctx.includes('cover') || ctx.includes('封面') || ctx.includes('head') || ctx.includes('poster') || accept.includes('image');
                });
                const explicitCoverInp = wbInputs.find(inp => {
                  const ctx = ((inp.className || '') + ' ' + (inp.id || '') + ' ' + (inp.name || '') + ' ' + (inp.closest('div, section, label')?.className || '') + ' ' + (inp.closest('div, section, label')?.textContent || '')).toLowerCase();
                  return ctx.includes('cover') || ctx.includes('封面') || ctx.includes('头图');
                });
                if (explicitCoverInp) return explicitCoverInp;
                if (wbInputs.length > 0) return wbInputs[0];

                // If cover uploader is collapsed behind a button ("添加封面" / "设置封面" / "上传封面"), reveal it once
                if (!weiboCoverRevealClicked) {
                  const coverTrigger = Array.from(document.querySelectorAll('button, a, div, span, label')).find(el => {
                    if (el.children.length > 3 || el.offsetWidth === 0 || el.offsetHeight === 0) return false;
                    const t = (el.textContent || '').trim();
                    return /^(?:添加封面|设置封面|上传封面|上传头图|封面图|选择封面|\+?\s*封面)$/.test(t);
                  });
                  if (coverTrigger) {
                    weiboCoverRevealClicked = true;
                    try {
                      coverTrigger.click();
                      console.log('[NiceMD Automation] Clicked Weibo cover trigger:', coverTrigger.textContent?.trim());
                    } catch (e) {}
                  }
                }
              }

              // A0.5. Netease (mp.163.com) cover input lookup (select 单图 if present, exclude editor toolbar inputs)
              if (platform === 'netease') {
                const singleRadio = Array.from(document.querySelectorAll('label, span, div')).find(el => {
                  const t = (el.textContent || '').trim();
                  return (t === '单图' || t === '单封面') && el.children.length <= 3 && el.offsetWidth > 0;
                });
                if (singleRadio) {
                  const radioInp = singleRadio.querySelector('input[type="radio"]');
                  if (radioInp && !radioInp.checked) {
                    try { radioInp.click(); singleRadio.click(); } catch (e) {}
                  }
                }
                const neInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(inp => {
                  if (inp.closest('.ProseMirror, .ql-toolbar, .ql-container, .w-e-toolbar, [class*="editor-toolbar"], [class*="edui-"]')) {
                    return false;
                  }
                  const accept = (inp.getAttribute('accept') || '').toLowerCase();
                  const box = inp.closest('[class*="cover"], [class*="Cover"], [class*="poster"], [class*="upload"], section, .ant-form-item, .ne-form-item');
                  const text = (box?.textContent || '').toLowerCase();
                  return text.includes('封面') || text.includes('cover') || /cover|poster/i.test(box?.className || '') || accept.includes('image');
                });
                const explicitNe = neInputs.find(inp => {
                  const box = inp.closest('div, section, label, .ant-form-item');
                  return /封面|cover/i.test((box?.className || '') + ' ' + (box?.textContent || ''));
                });
                if (explicitNe) return explicitNe;
                if (neInputs.length > 0) return neInputs[0];
              }

              // A. Explicit config cover selector
              if (config.cover) {
                const el = document.querySelector(config.cover);
                if (el) return el;
              }

              // A1. Alibaba Fusion Design upload component on developer.aliyun.com
              const aliyunElements = Array.from(document.querySelectorAll('.upload-btn-content, .next-form-item-control, .next-upload-list-text-image, .next-upload'));
              for (const container of aliyunElements) {
                if (container.textContent.includes('图片建议尺寸') || container.textContent.includes('200*120') || container.textContent.includes('重新上传') || container.textContent.includes('封面')) {
                  const inInput = container.querySelector('input[type="file"]') || container.parentElement?.querySelector('input[type="file"]');
                  if (inInput) return inInput;
                }
              }
              const nextUploadInput = document.querySelector('.next-upload input[type="file"], .next-upload-list input[type="file"], input.next-upload-file, [class*="next-upload"] input[type="file"], .modal-trigger input[type="file"], .upload-btn-content input[type="file"]');
              if (nextUploadInput) return nextUploadInput;

              // B. Search by textual triggers: "添加文章封面", "添加封面", "上传封面", "添加题图", "上传图片"
              const textCandidates = Array.from(document.querySelectorAll('button, label, div, span, p'));
              for (const el of textCandidates) {
                const text = el.textContent?.trim() || '';
                if (text === '+ 添加文章封面' || text === '添加文章封面' || text === '+添加文章封面' || text.includes('添加文章封面') || text === '添加封面' || text === '添加题图' || text === '上传封面' || text === '上传图片' || text === '+ 上传图片') {
                  const inInput = el.querySelector('input[type="file"]');
                  if (inInput) return inInput;
                  const parent = el.closest('div, label, section, fieldset');
                  const parentInput = parent?.querySelector('input[type="file"]');
                  if (parentInput) return parentInput;
                  const nextInput = el.nextElementSibling?.querySelector?.('input[type="file"]') || (el.nextElementSibling?.tagName === 'INPUT' && el.nextElementSibling.type === 'file' ? el.nextElementSibling : null);
                  if (nextInput) return nextInput;
                }
              }

              // C. Scan all input[type="file"] whose container text/class indicates cover
              const allFileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
              for (const input of allFileInputs) {
                const parent = input.closest('div, label, section, form, .next-form-item-control');
                const parentText = parent?.textContent || '';
                const parentClass = ((parent?.className || '') + ' ' + (input.className || '') + ' ' + (input.id || '') + ' ' + (input.name || '')).toLowerCase();
                if (parentClass.includes('uploadpicture') || parentClass.includes('cover') || parentClass.includes('publish') || parentClass.includes('next-upload') || /添加文章封面|添加封面|上传封面|上传图片|封面|题图|图片建议尺寸/i.test(parentText)) {
                  return input;
                }
              }

              return null;
            };

            const fetchCoverBlob = async (coverUrl) => {
              if (!coverUrl) return null;
              if (typeof coverUrl === 'string' && coverUrl.startsWith('data:')) {
                const res = await fetch(coverUrl);
                return res.ok ? await res.blob() : null;
              }
              try {
                const res = await fetch(coverUrl);
                if (res.ok) return await res.blob();
              } catch {}
              if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                const bgRes = await new Promise((resolve) => {
                  chrome.runtime.sendMessage({ type: 'NICEMD_FETCH_IMAGE_DATA_URL', url: coverUrl }, (r) => {
                    if (chrome.runtime.lastError) resolve(null);
                    else resolve(r || null);
                  });
                });
                if (bgRes && bgRes.ok && bgRes.dataUrl) {
                  const dataRes = await fetch(bgRes.dataUrl);
                  return dataRes.ok ? await dataRes.blob() : null;
                }
              }
              return null;
            };

            const coverInput = findCoverFileInput();
            const lastInjectedAt = coverInput ? (coverInput.__nicemd_injected_at__ || 0) : 0;
            if (coverInput && (!lastInjectedAt || (Date.now() - lastInjectedAt) > 4000)) {
              coverInput.__nicemd_injected__ = true;
              coverInput.__nicemd_injected_at__ = Date.now();
              console.log('[NiceMD Automation] Found cover input element, downloading cover blob:', payload.cover);
              const blob = await fetchCoverBlob(payload.cover);
              if (blob) {
                const ext = (payload.cover && typeof payload.cover === 'string' && payload.cover.split('.').pop()?.toLowerCase()?.split('?')[0]) || blob.type.split('/')[1] || 'png';
                const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'png';
                const mimeType = validExt === 'png' ? 'image/png' : (validExt === 'webp' ? 'image/webp' : 'image/jpeg');
                const file = new File([blob], `cover_${Date.now()}.${validExt}`, { type: mimeType, lastModified: Date.now() });
                const dt = new DataTransfer();
                dt.items.add(file);
                coverInput.files = dt.files;

                // 1. Standard DOM Events
                coverInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true, composed: true }));
                coverInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true, composed: true }));

                // 2. React Fiber Direct Props Trigger
                const triggerProps = (targetEl) => {
                  if (!targetEl) return;
                  for (const key of Object.keys(targetEl)) {
                    if (key.startsWith('__reactProps$') || key.startsWith('__reactEvents$') || key.startsWith('__reactEventHandlers$')) {
                      const p = targetEl[key];
                      if (p && typeof p.onChange === 'function') {
                        try {
                          p.onChange({
                            target: coverInput,
                            currentTarget: targetEl,
                            preventDefault: () => {},
                            stopPropagation: () => {},
                            nativeEvent: new Event('change', { bubbles: true })
                          });
                          console.log('[NiceMD Automation] Triggered React internal onChange on', key);
                        } catch (err) {
                          console.warn('[NiceMD Automation] React onChange invocation warning:', err);
                        }
                      }
                    }
                  }
                };

                triggerProps(coverInput);
                triggerProps(coverInput.parentElement);
                triggerProps(coverInput.closest('.upload-btn-content'));
                triggerProps(coverInput.closest('.next-form-item-control'));
                triggerProps(coverInput.closest('label'));
                triggerProps(coverInput.closest('.next-upload'));
                triggerProps(coverInput.closest('.next-upload-card'));

                // 3. Trigger in Page Context for Alibaba Fusion & jQuery/Vue upload widgets (e.g. 51CTO, Sohu)
                injectIntoPageContext(() => {
                  const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
                  for (const inp of fileInputs) {
                    const box = inp.closest('.upload-btn-content, .next-form-item-control, .next-upload, [class*="cover"], [id*="cover"], [class*="upload"]');
                    const text = box ? (box.textContent || '') : '';
                    if (box && (text.includes('图片建议尺寸') || text.includes('200*120') || text.includes('封面') || text.includes('上传图片') || /cover/i.test(box.className || ''))) {
                      inp.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
                      inp.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
                      if (window.$ && typeof window.$(inp).trigger === 'function') {
                        window.$(inp).trigger('change');
                      }
                    }
                  }
                });

                console.log('[NiceMD Automation] Dispatched cover file to explicit cover input successfully:', coverInput);
              }
            }
          }
        } catch (coverErr) {
          console.warn('[NiceMD Automation] Cover automation warning:', coverErr);
        }
      }

      // 3.5 Auto-handle Zhihu "选择文件" / "我分享的文件" modal if present
      try {
        const allModals = Array.from(document.querySelectorAll('div, section')).filter(el => {
          const text = el.textContent || '';
          return text.includes('选择文件') && text.includes('我分享的文件') && el.querySelector('button');
        });
        if (allModals.length > 0) {
          const modal = allModals[allModals.length - 1];
          // Find the completed items in modal
          const items = Array.from(modal.querySelectorAll('div, label, li')).filter(el => {
            const t = el.textContent || '';
            return (t.includes('cover_') || t.includes('.png') || t.includes('.jpg') || t.includes('.jpeg')) && !t.includes('上传中');
          });

          if (items.length > 0) {
            const firstItem = items[0];
            const radio = firstItem.querySelector('input[type="radio"], [class*="radio"], [class*="Radio"], svg, span') || firstItem;
            radio.click();
            firstItem.click();
            await new Promise(r => setTimeout(r, 100));
          }

          // Click confirm button in modal
          const buttons = Array.from(modal.querySelectorAll('button'));
          const confirmBtn = buttons.find(btn => {
            const text = btn.textContent?.trim();
            return (text === '确定' || text === '确认' || text === '插入' || text === '选择' || text === '完成' || (text !== '请选择文件' && text.length <= 6)) && !btn.disabled;
          }) || buttons.find(btn => btn.textContent?.trim() !== '请选择文件' && !btn.disabled);

          if (confirmBtn && !confirmBtn.disabled) {
            confirmBtn.click();
            console.log('[NiceMD Automation] Clicked confirm button in Zhihu file modal:', confirmBtn.textContent?.trim());
          }
        }
      } catch (modalErr) {
        console.warn('[NiceMD Automation] Modal confirm warning:', modalErr);
      }

      // 3.6 Auto-handle Toutiao (今日头条) cover selection
      if (platform === 'toutiao') {
        try {
          if (!payload.cover) {
            // User chose no cover -> auto select "无封面" / "无图" or "自动"
            const noCoverOption = Array.from(document.querySelectorAll('label, .byte-radio, .byte-radio-wrapper, span, div')).find(el => {
              const t = el.textContent?.trim();
              return (t === '无封面' || t === '无图' || t === '自动') && el.children.length <= 3;
            });
            if (noCoverOption) {
              const target = noCoverOption.querySelector('input') || noCoverOption;
              target.click();
              coverDone = true;
            }
          } else {
            // User has a cover -> ensure "单图" is selected
            const singleCoverOption = Array.from(document.querySelectorAll('label, .byte-radio, .byte-radio-wrapper, span, div')).find(el => {
              const t = el.textContent?.trim();
              return (t === '单图' || t === '单封面') && el.children.length <= 3;
            });
            if (singleCoverOption) {
              const target = singleCoverOption.querySelector('input') || singleCoverOption;
              target.click();
            }

            // Look for "从正文中选择" or "选择封面" or cover slot to open image picker modal
            const openModalBtn = Array.from(document.querySelectorAll('button, div, span, a, label')).find(el => {
              const t = el.textContent?.trim();
              return (t === '从正文中选择' || t === '从正文选择' || t === '选择封面' || t === '+ 添加封面' || t === '添加封面' || t === '从正文提取') && el.children.length <= 2;
            });
            if (openModalBtn) {
              openModalBtn.click();
            }

            // If image picker modal is open, select thumbnail and click "确定"
            const modals = Array.from(document.querySelectorAll('.byte-modal, .tui-modal, [role="dialog"], .semi-modal, div')).filter(el => {
              const t = el.textContent || '';
              return (t.includes('从正文中选择') || t.includes('正文图片') || t.includes('选择封面') || t.includes('图片素材') || t.includes('本地上传')) && el.querySelector('button');
            });

            if (modals.length > 0) {
              const modal = modals[modals.length - 1];
              // Switch to "正文图片" tab if present
              const articleTab = Array.from(modal.querySelectorAll('.byte-tabs-header-title, .semi-tabs-header-tab, .tab-item, div, span')).find(el => {
                return el.textContent?.trim() === '正文图片' || el.textContent?.trim() === '文章图片';
              });
              if (articleTab && !articleTab.classList.contains('is-active') && !articleTab.classList.contains('active')) {
                articleTab.click();
                await new Promise(r => setTimeout(r, 100));
              }

              // Find thumbnail images in modal
              const imgItems = Array.from(modal.querySelectorAll('.image-item, .img-item, .pic-item, .card-item, .byte-image, .tui-image, img, [class*="image"], [class*="thumb"]')).filter(el => {
                return el.tagName === 'IMG' || el.querySelector('img') || el.style.backgroundImage;
              });

              if (imgItems.length > 0) {
                const firstImg = imgItems[0];
                firstImg.click();
                const checkbox = firstImg.querySelector('input[type="checkbox"], input[type="radio"], [class*="checkbox"], [class*="check"], svg') || firstImg;
                checkbox.click();
                await new Promise(r => setTimeout(r, 120));
              }

              // Click confirm button
              const modalButtons = Array.from(modal.querySelectorAll('button'));
              const confirmBtn = modalButtons.find(btn => {
                const text = btn.textContent?.trim();
                return (text === '确定' || text === '确认' || text === '下一步' || text === '完成' || text === '使用') && !btn.disabled;
              });

              if (confirmBtn) {
                confirmBtn.click();
                console.log('[NiceMD Automation] Toutiao cover modal confirmed successfully!');
                coverDone = true;
              }
            }

            const toutiaoCoverPreview = document.querySelector('.cover-preview, .s-cover-preview, .image-preview, .upload-preview img, .cover-img');
            if (toutiaoCoverPreview) {
              coverDone = true;
            }
          }
        } catch (ttErr) {
          console.warn('[NiceMD Automation] Toutiao cover auto-select warning:', ttErr);
        }
      }

      // 3.7 Auto-confirm Weibo / Netease / Eastmoney cover crop/upload modal if opened after file injection
      if ((platform === 'weibo' || platform === 'netease' || platform === 'eastmoney') && payload.cover && !coverDone) {
        try {
          if (platform === 'eastmoney' && !eastmoneyCoverRevealClicked) {
            const emCoverBtn = document.querySelector('#addCoverFunc .select-cover-img');
            if (emCoverBtn && emCoverBtn.offsetWidth > 0 && !document.querySelector('#addCoverFunc input[type="file"]')) {
              emCoverBtn.click();
              eastmoneyCoverRevealClicked = true;
            }
          }
          const coverModal = Array.from(document.querySelectorAll('[role="dialog"], .woo-modal-main, .el-dialog, .ant-modal, .modal, div')).find(el => {
            if (el.offsetWidth === 0 || el.offsetHeight === 0) return false;
            const t = el.textContent || '';
            return (t.includes('封面') || t.includes('裁剪') || t.includes('头图') || t.includes('裁切')) && el.querySelector('button');
          });
          if (coverModal) {
            const confirmBtn = coverModal.querySelector('.comfirm_btn:not([disabled])') || Array.from(coverModal.querySelectorAll('button')).find(btn => {
              const t = (btn.textContent || '').trim();
              return /^(?:确定|确认|完成|保存|应用)$/.test(t) && !btn.disabled;
            });
            if (confirmBtn) {
              confirmBtn.click();
              console.log(`[NiceMD Automation] Confirmed ${platform} cover dialog:`, confirmBtn.textContent?.trim());
            }
          }
        } catch (e) {}
      }

      // Check if cover is fully loaded on page
      const currentCoverImg = document.querySelector('img[alt="封面图"], .css-6e7dvl img, .WriteCoverV2-buttonGroup, .cover.text, img.cover, .cover-img, .WriteCover-preview, [class*="cover"] img[src^="http"], [class*="Cover"] img[src^="http"]');
      if (currentCoverImg && !(currentCoverImg.getAttribute('src') || '').includes('data:image/svg')) {
        coverDone = true;
      }
      
      // 4. Check if finished or timeout (allow up to 30 attempts / 15s for async SPA editors)
      const isTitleFinished = titleDone || !payload.title;
      const isBodyFinished = bodyDone || (!payload.markdown && !payload.html);
      const isCoverFinished = coverDone || !payload.cover;
      const maxAttempts = (platform === 'sspai' || platform === 'weibo' || platform === 'douban' || platform === 'eastmoney' || platform === 'aliyun' || platform === 'baijiahao' || platform === 'smzdm' || platform === 'infoq' || platform === 'sohu' || platform === 'om') ? 30 : 20;

      if ((isTitleFinished && isBodyFinished && isCoverFinished) || attempts > maxAttempts) {
        clearInterval(interval);
        console.log(`[NiceMD Automation] Injection complete. Status: Title=${titleDone}, Body=${bodyDone}, Cover=${coverDone}`);
        chrome.storage.local.remove(`pending_publish_${platform}`);

        if (payload.coverOnly) {
          if (coverDone) {
            showSuccessBanner(platform, true);
          }
        } else if (titleDone || bodyDone) {
          showSuccessBanner(platform, false);
        }
      }
    }, 500);
  }

  function showSuccessBanner(platform, isCoverOnly = false) {
    const banner = document.createElement('div');
    banner.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #10b981;
      color: white;
      padding: 16px 24px;
      border-radius: 12px;
      box-shadow: 0 10px 25px rgba(16,185,129,0.3);
      z-index: 999999;
      font-family: system-ui, -apple-system, sans-serif;
      font-weight: 600;
      font-size: 14px;
      display: flex;
      align-items: center;
      gap: 10px;
      animation: slideIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    `;
    const msgText = isCoverOnly
      ? 'NiceMD 已为您自动填充文章封面！'
      : 'NiceMD 已为您自动填充好文章标题与内容！';
    banner.innerHTML = `
      <span style="font-size: 18px;">🚀</span>
      <span>${msgText}</span>
    `;
    
    const style = document.createElement('style');
    style.innerHTML = `
      @keyframes slideIn {
        from { transform: translateY(-40px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(banner);
    
    setTimeout(() => {
      banner.style.transform = 'translateY(-20px) scale(0.9)';
      banner.style.opacity = '0';
      banner.style.transition = 'all 0.3s ease';
      setTimeout(() => banner.remove(), 300);
    }, 4000);
  }

  // Initial fetch from chrome local storage
  onMounted(() => {
    const platform = getPlatformKey();
    if (!platform) return;
    
    const storageKey = `pending_publish_${platform}`;
    
    // CRITICAL CHECK: Only skip injection if this is an already-saved server draft URL
    // (Avoid matching /posts/edit, /article/v5/editor, /creation/editor, /editor/drafts/new, etc.)
    const searchStr = window.location.search || '';
    const pathStr = window.location.pathname || '';

    const hasDraftParam = /[?&](?:draftId|draft_id|article_id|articleId|postId|post_id|aid|blog_id|id)=\w+/i.test(searchStr);

    const hasDraftPath =
      /\/p\/\d+\/edit/i.test(pathStr) ||
      /\/note\/\d+\/edit/i.test(pathStr) ||
      /\/go\/doc\/\d+\/edit/i.test(pathStr) ||
      /\/articles\/edit;postId=/i.test(pathStr) ||
      /\/news\/edit\/\d+/i.test(pathStr) ||
      /\/blog\/write\/draft\/\d+/i.test(pathStr) ||
      /\/drafts\/\d+/i.test(pathStr);

    const isExistingDraftUrl = hasDraftParam || hasDraftPath;

    if (isExistingDraftUrl && platform !== 'weibo' && platform !== 'aliyun' && platform !== 'smzdm' && platform !== 'douban') {
      if (platform === '51cto') {
        chrome.storage.local.get([storageKey, 'platforms_config'], (res) => {
          const payload = res[storageKey];
          chrome.storage.local.remove(storageKey);
          if (payload && (Date.now() - payload.timestamp) < 5 * 60 * 1000 && payload.cover) {
            const platformsConfig = res.platforms_config || [];
            const activePlatform = platformsConfig.find(p => p.id === platform);
            const builtIn = SELECTORS[platform] || {};
            const custom = activePlatform ? (activePlatform.selectors || {}) : {};
            const mergedConfig = {
              title: '',
              editor: '',
              format: custom.format || builtIn.format || 'text/plain',
              cover: custom.cover || builtIn.cover,
              coverOnly: true
            };
            injectContent(platform, { ...payload, title: '', markdown: '', html: '', coverOnly: true }, mergedConfig);
          }
        });
        return;
      }
      console.log(`[NiceMD Automation] Opening existing draft URL for ${platform} (${window.location.href}), skipping DOM injection to avoid duplicate content.`);
      chrome.storage.local.remove(storageKey);
      return;
    }

    chrome.storage.local.get([storageKey, 'platforms_config'], (res) => {
      const payload = res[storageKey];
      const platformsConfig = res.platforms_config || [];
      const activePlatform = platformsConfig.find(p => p.id === platform);

      if (payload) {
        const age = Date.now() - payload.timestamp;
        if (age < 5 * 60 * 1000) {
          // Merge built-in selectors with activePlatform selectors so built-in updates take effect
          const builtIn = SELECTORS[platform] || {};
          const custom = activePlatform ? (activePlatform.selectors || {}) : {};
          const mergedConfig = {
            title: builtIn.singleBoxSocial
              ? ''
              : ((platform === 'aliyun' || platform === 'baijiahao' || platform === 'weibo' || platform === 'sspai' || platform === 'douban' || platform === 'netease' || platform === 'eastmoney' || platform === 'smzdm' || platform === 'infoq' || platform === 'sohu' || platform === 'om')
                ? (builtIn.title || '')
                : [builtIn.title, custom.title].filter(Boolean).join(', ')),
            editor: (platform === 'leetcode' || platform === 'aliyun' || platform === 'baijiahao' || platform === 'weibo' || platform === 'sspai' || platform === 'douban' || platform === 'eastmoney' || platform === 'smzdm' || platform === 'infoq' || platform === 'sohu' || platform === 'om')
              ? builtIn.editor
              : [builtIn.editor, custom.editor].filter(Boolean).join(', '),
            format: (platform === 'leetcode' || platform === 'infoq' || platform === 'sspai' || platform === 'douban' || platform === 'eastmoney' || platform === 'smzdm' || platform === 'sohu' || platform === 'om')
              ? (builtIn.format || 'text/plain')
              : (custom.format || builtIn.format || 'text/plain'),
            cover: builtIn.cover || custom.cover,
            singleBoxSocial: !!builtIn.singleBoxSocial
          };
          if (platform !== 'douban') {
            chrome.storage.local.remove(storageKey); // Consume payload immediately
          }
          injectContent(platform, payload, mergedConfig);
        } else {
          console.log('[NiceMD Automation] Stale payload ignored.');
          chrome.storage.local.remove(storageKey);
        }
      }
    });
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'NICEMD_GET_X_PROFILE') {
        try {
          let screenName = '';
          let displayName = '';
          let avatar = '';
          const switcher = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
          if (switcher) {
            const img = switcher.querySelector('img[src]');
            if (img && img.src) avatar = img.src;
            const texts = Array.from(switcher.querySelectorAll('span'))
              .map(s => (s.textContent || '').trim())
              .filter(Boolean);
            const handleText = texts.find(t => /^@[A-Za-z0-9_]{1,30}$/.test(t));
            if (handleText) {
              screenName = handleText.slice(1);
            }
            const nameText = texts.find(
              t => t !== handleText && !t.startsWith('@') && t !== '···' && t !== '...'
            );
            if (nameText) {
              displayName = nameText;
            }
          }
          if (!screenName) {
            const profileLink = document.querySelector('[data-testid="AppTabBar_Profile_Link"]');
            const href = profileLink ? (profileLink.getAttribute('href') || '') : '';
            const m = href.match(/^\/([A-Za-z0-9_]{1,30})(?:\/|$)/);
            if (m) screenName = m[1];
          }
          sendResponse({
            ok: Boolean(screenName || displayName),
            screenName,
            displayName,
            avatar
          });
        } catch (e) {
          sendResponse({ ok: false });
        }
        return true;
      }
      if (msg && msg.type === 'NICEMD_GET_FB_PROFILE') {
        (async () => {
          try {
            const result = await extractFacebookPageProfile();
            sendResponse(result);
          } catch (e) {
            sendResponse({ ok: false });
          }
        })();
        return true;
      }
      if (msg && msg.type === 'NICEMD_GET_IG_PROFILE') {
        (async () => {
          try {
            const result = await extractInstagramPageProfile();
            sendResponse(result);
          } catch (e) {
            sendResponse({ ok: false });
          }
        })();
        return true;
      }
      if (msg && msg.type === 'NICEMD_GET_SSPAI_PROFILE') {
        (async () => {
          try {
            let ssToken = '';
            try {
              ssToken = (window.localStorage.getItem('ssToken') || window.localStorage.getItem('sspai_token') || '').trim();
            } catch (e) {}
            const headers = { accept: 'application/json' };
            if (ssToken) headers.Authorization = `Bearer ${ssToken}`;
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
                sendResponse({
                  ok: true,
                  userId: String(d.slug || d.id || ''),
                  username: d.nickname || '少数派创作者',
                  avatar
                });
                return;
              }
            }
            sendResponse({ ok: false });
          } catch (e) {
            sendResponse({ ok: false });
          }
        })();
        return true;
      }
    });
  }

  async function extractFacebookPageProfile() {
    const decodeJsonString = (raw) => {
      if (!raw) return '';
      try { return JSON.parse(`"${raw}"`); } catch (e) { return raw; }
    };
    const parseFbScriptText = (txt) => {
      if (!txt || !txt.includes('CurrentUserInitialData')) return null;
      const uidMatch = txt.match(/"USER_ID":"(\d+)"/);
      const uid = uidMatch ? uidMatch[1] : '';
      if (uid === '0') return { loggedOut: true };
      const nameMatch = txt.match(/"NAME":"((?:\\.|[^"])+)"/) || txt.match(/"SHORT_NAME":"((?:\\.|[^"])+)"/);
      const displayName = nameMatch ? decodeJsonString(nameMatch[1]).trim() : '';
      if (displayName || (uid && uid !== '0')) {
        return { displayName, userId: uid };
      }
      return null;
    };

    let displayName = '';
    let userId = '';
    let avatar = '';

    // 1. Embedded <script> CurrentUserInitialData
    const scripts = Array.from(document.querySelectorAll('script'));
    for (const s of scripts) {
      const parsed = parseFbScriptText(s.textContent || '');
      if (parsed && parsed.loggedOut) return { ok: false, loggedOut: true };
      if (parsed && (parsed.displayName || parsed.userId)) {
        if (parsed.displayName) displayName = parsed.displayName;
        if (parsed.userId) userId = parsed.userId;
        if (displayName) break;
      }
    }

    // 2. DOM profile links/avatar
    const profileAnchor = document.querySelector(
      'a[href*="/me"], a[aria-label*="Profile"], a[aria-label*="个人主页"], a[href*="/profile.php?id="], [role="navigation"] a[href^="https://www.facebook.com/"]'
    );
    if (profileAnchor) {
      const href = profileAnchor.getAttribute('href') || '';
      const idMatch = href.match(/[?&]id=(\d+)/);
      if (!userId && idMatch) userId = idMatch[1];
      if (!displayName) {
        const spanText = (profileAnchor.textContent || '').trim();
        if (spanText && spanText.length <= 40 && !/^(Profile|个人主页|Facebook|Home|首页|Menu|菜单)$/i.test(spanText)) {
          displayName = spanText;
        }
      }
      const img = profileAnchor.querySelector('image, img[src]');
      if (img) avatar = img.getAttribute('xlink:href') || img.getAttribute('src') || '';
    }

    // 3. Same-origin fetch fallback inside Facebook origin (sends Sec-Fetch-Site: same-origin -> HTTP 200)
    if (!displayName) {
      try {
        const res = await fetch('https://www.facebook.com/', { credentials: 'include', redirect: 'follow', cache: 'no-store' });
        if ((res.url || '').toLowerCase().includes('/login')) return { ok: false, loggedOut: true };
        if (res.ok) {
          const html = await res.text();
          const parsed = parseFbScriptText(html);
          if (parsed && parsed.loggedOut) return { ok: false, loggedOut: true };
          if (parsed) {
            if (parsed.displayName) displayName = parsed.displayName;
            if (!userId && parsed.userId) userId = parsed.userId;
          }
        }
      } catch (e) {}
    }

    return {
      ok: Boolean(displayName),
      displayName,
      userId,
      avatar
    };
  }

  async function extractInstagramPageProfile() {
    let username = '';
    let fullName = '';
    let userId = '';
    let avatar = '';

    try {
      const res = await fetch('https://www.instagram.com/api/v1/accounts/current_user/?edit=true', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'accept': 'application/json',
          'x-ig-app-id': '936619743392459',
          'x-requested-with': 'XMLHttpRequest'
        }
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const u = json?.user;
        if (u && (u.username || u.full_name)) {
          username = u.username || '';
          fullName = u.full_name || '';
          userId = String(u.pk || u.id || username || '');
          avatar = u.profile_pic_url || '';
        }
      }
    } catch (e) {}

    if (!username && !fullName) {
      const scripts = Array.from(document.querySelectorAll('script'));
      for (const s of scripts) {
        const txt = s.textContent || '';
        if (!txt.includes('PolarisViewer') && !txt.includes('CurrentUserInitialData')) continue;
        const pm = txt.match(/"PolarisViewer",\[\],\{"data":(\{[\s\S]*?\}),"id":(?:"([^"]*)"|null)/);
        if (pm && pm[1] && pm[1] !== 'null') {
          try {
            const d = JSON.parse(pm[1]);
            if (d && (d.username || d.full_name)) {
              username = d.username || '';
              fullName = d.full_name || '';
              userId = String(d.id || pm[2] || username || '');
              avatar = d.profile_pic_url || '';
              break;
            }
          } catch (e) {}
        }
      }
    }

    const display = username ? `@${username}` : fullName;
    return {
      ok: Boolean(display),
      userId: userId || username,
      username: display,
      avatar
    };
  }

  // Passively warm background profile cache when visiting Facebook or Instagram
  onMounted(() => {
    const h = window.location.hostname || '';
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    if (h.includes('facebook.com')) {
      setTimeout(async () => {
        try {
          const info = await extractFacebookPageProfile();
          if (info && info.ok && info.displayName) {
            chrome.runtime.sendMessage({
              type: 'NICEMD_CACHE_SOCIAL_PROFILE',
              platform: 'facebook',
              userId: info.userId,
              username: info.displayName,
              avatar: info.avatar || null
            }, () => void chrome.runtime.lastError);
          }
        } catch (e) {}
      }, 600);
    } else if (h.includes('instagram.com')) {
      setTimeout(async () => {
        try {
          const info = await extractInstagramPageProfile();
          if (info && info.ok && info.username) {
            chrome.runtime.sendMessage({
              type: 'NICEMD_CACHE_SOCIAL_PROFILE',
              platform: 'instagram',
              userId: info.userId,
              username: info.username,
              avatar: info.avatar || null
            }, () => void chrome.runtime.lastError);
          }
        } catch (e) {}
      }, 600);
    }
  });

  function onMounted(fn) {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      fn();
    } else {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    }
  }
}
