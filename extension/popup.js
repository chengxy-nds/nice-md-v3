/**
 * EasyMD Extension Popup Controller
 * Channels search/filter, active-tab preview, Markdown extraction + live preview,
 * one-click copy/download, and direct import to https://easymd.xiaofucode.com/.
 */

const EASYMD_EDITOR_URL = 'https://easymd.xiaofucode.com/';

function isEasyMdHost(hostname) {
  return hostname === 'easymd.xiaofucode.com' || hostname === 'localhost' || hostname === '127.0.0.1';
}

function sanitizePreviewHtml(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml || ''}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  root.querySelectorAll('script, style, iframe, object, embed, form, input, textarea, button').forEach((el) => el.remove());

  root.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = (attr.value || '').trim();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && /^javascript:/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    });

    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    } else if (el.tagName === 'IMG') {
      el.setAttribute('referrerpolicy', 'no-referrer');
      el.setAttribute('loading', 'lazy');
    }
  });

  return root.innerHTML;
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function countReadableChars(text) {
  const stripped = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*_`~\-\[\]()]/g, ' ')
    .replace(/\s+/g, '');
  return stripped.length;
}

function sanitizeFilename(title) {
  const cleaned = String(title || 'untitled')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned || 'easymd-article';
}

document.addEventListener('DOMContentLoaded', () => {
  // Core refs
  const loadingState = document.getElementById('loading-state');
  const platformsList = document.getElementById('platforms-list');
  const channelsEmpty = document.getElementById('channels-empty');
  const btnRefresh = document.getElementById('btn-refresh');
  const iconRefresh = document.getElementById('icon-refresh');
  const btnOpenEditor = document.getElementById('btn-open-editor');
  const footerStats = document.getElementById('footer-stats');
  const footerVersion = document.getElementById('footer-version');
  const tabChannelsCount = document.getElementById('tab-channels-count');
  const popupToast = document.getElementById('popup-toast');

  // Channel search & filter refs
  const channelSearch = document.getElementById('channel-search');
  const btnClearSearch = document.getElementById('btn-clear-search');
  const filterButtons = Array.from(document.querySelectorAll('.seg-btn'));
  const btnResetFilter = document.getElementById('btn-reset-filter');

  // Tabs refs
  const tabChannels = document.getElementById('tab-channels');
  const tabExtractor = document.getElementById('tab-extractor');
  const sectionChannels = document.getElementById('section-channels');
  const sectionExtractor = document.getElementById('section-extractor');

  // Extractor refs
  const activeTabTitleEl = document.getElementById('active-tab-title');
  const activeTabHostEl = document.getElementById('active-tab-host');
  const btnExtractPage = document.getElementById('btn-extract-page');
  const btnCopyPageLink = document.getElementById('btn-copy-page-link');
  const btnNewArticle = document.getElementById('btn-new-article');
  const extractStatus = document.getElementById('extract-status');
  const extractorTriggerView = document.getElementById('extractor-trigger-view');
  const extractorEditView = document.getElementById('extractor-edit-view');
  const extractorPublishView = document.getElementById('extractor-publish-view');

  const extTitle = document.getElementById('ext-title');
  const extTitleCount = document.getElementById('ext-title-count');
  const extBodyStats = document.getElementById('ext-body-stats');
  const extContent = document.getElementById('ext-content');
  const extPreview = document.getElementById('ext-preview');
  const btnModeSource = document.getElementById('btn-mode-source');
  const btnModePreview = document.getElementById('btn-mode-preview');

  const btnImportEditor = document.getElementById('btn-import-editor');
  const btnGoPublish = document.getElementById('btn-go-publish');
  const btnCopyMd = document.getElementById('btn-copy-md');
  const btnDownloadMd = document.getElementById('btn-download-md');
  const btnReExtract = document.getElementById('btn-re-extract');

  // Publish refs
  const pubSummaryTitle = document.getElementById('pub-summary-title');
  const pubSelectedCount = document.getElementById('pub-selected-count');
  const btnPubSelectAll = document.getElementById('btn-pub-select-all');
  const btnPubInvert = document.getElementById('btn-pub-invert');
  const btnPubClear = document.getElementById('btn-pub-clear');
  const publishPlatformsList = document.getElementById('publish-platforms-list');
  const publishProgress = document.getElementById('publish-progress');
  const btnStartPublish = document.getElementById('btn-start-publish');
  const btnBackToEdit = document.getElementById('btn-back-to-edit');

  // State
  let platformsConfig = [];
  let loginStatuses = {};
  let statusFilter = 'all';
  let searchQuery = '';
  let cachedHtml = '';
  let cachedSourceUrl = '';
  let currentTabInfo = { title: '', url: '', host: '' };
  let editorViewMode = 'source'; // 'source' | 'preview'
  let toastTimer = null;

  // Dynamic extension version from manifest
  try {
    const manifest = chrome.runtime.getManifest && chrome.runtime.getManifest();
    if (manifest && manifest.version && footerVersion) {
      footerVersion.textContent = `v${manifest.version}`;
    }
  } catch {}

  function showToast(msg) {
    if (!popupToast) return;
    popupToast.textContent = msg;
    popupToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      popupToast.classList.add('hidden');
    }, 2200);
  }

  function setExtractHint(msg, tone = 'default') {
    extractStatus.textContent = msg;
    extractStatus.classList.remove('is-error', 'is-success');
    if (tone === 'error') extractStatus.classList.add('is-error');
    if (tone === 'success') extractStatus.classList.add('is-success');
  }

  async function openEasyMdEditor() {
    const tabs = await chrome.tabs.query({});
    const prodTab = tabs.find((t) => {
      try {
        return new URL(t.url).hostname === 'easymd.xiaofucode.com';
      } catch {
        return false;
      }
    });
    const fallbackLocalTab = !prodTab
      ? tabs.find((t) => {
          try {
            const h = new URL(t.url).hostname;
            return h === 'localhost' || h === '127.0.0.1';
          } catch {
            return false;
          }
        })
      : null;

    const targetTab = prodTab || fallbackLocalTab;
    if (targetTab) {
      chrome.tabs.update(targetTab.id, { active: true });
      chrome.windows.update(targetTab.windowId, { focused: true });
    } else {
      chrome.tabs.create({ url: EASYMD_EDITOR_URL });
    }
  }

  async function loadActiveTabInfo() {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const active = tabs && tabs[0];
      if (!active) {
        activeTabTitleEl.textContent = '未检测到活动标签页';
        activeTabHostEl.textContent = '—';
        return;
      }
      const rawUrl = active.url || '';
      let host = '受限页面';
      try {
        const parsed = new URL(rawUrl);
        host = parsed.hostname || parsed.protocol.replace(':', '');
      } catch {}
      currentTabInfo = {
        title: (active.title || '未命名网页').trim(),
        url: rawUrl,
        host
      };
      activeTabTitleEl.textContent = currentTabInfo.title;
      activeTabHostEl.textContent = currentTabInfo.host;
    } catch {
      activeTabTitleEl.textContent = '无法读取当前标签页';
      activeTabHostEl.textContent = '—';
    }
  }

  // 1. Initialize platforms & login check
  function init() {
    toggleLoading(true);
    loadActiveTabInfo();

    chrome.runtime.sendMessage({ type: 'GET_CONFIG' }, (response) => {
      if (chrome.runtime.lastError || !response || !response.config) {
        footerStats.textContent = '无法读取渠道配置';
        toggleLoading(false);
        return;
      }
      platformsConfig = response.config;
      checkAllLogins();
    });
  }

  function checkAllLogins(force = false) {
    btnRefresh.classList.add('disabled');
    iconRefresh.classList.add('is-spinning');

    const payloadPlatforms = platformsConfig.map((p) => ({ id: p.id, writeUrl: p.writeUrl }));
    chrome.runtime.sendMessage({ type: 'CHECK_LOGINS', platforms: payloadPlatforms, force }, (response) => {
      btnRefresh.classList.remove('disabled');
      iconRefresh.classList.remove('is-spinning');
      toggleLoading(false);

      if (chrome.runtime.lastError || !response || !response.statuses) {
        footerStats.textContent = '登录态检测失败';
        return;
      }

      loginStatuses = response.statuses || {};
      renderChannels();
    });
  }

  function isPlatformLoggedIn(p) {
    if (p.id === 'zip-download') return true;
    return Boolean(loginStatuses[p.id] && loginStatuses[p.id].loggedIn);
  }

  function renderChannels() {
    platformsList.innerHTML = '';

    let loggedInCount = 0;
    const enriched = platformsConfig.map((p, idx) => {
      const authInfo = loginStatuses[p.id] || { loggedIn: false };
      const loggedIn = isPlatformLoggedIn(p);
      if (loggedIn) loggedInCount++;
      const username = authInfo.username || (p.id === 'zip-download' ? '本地导出' : '');
      return {
        platform: p,
        idx,
        loggedIn,
        username,
        avatar: authInfo.avatar || ''
      };
    });

    // Update counts
    footerStats.textContent = `已登录 ${loggedInCount} / ${platformsConfig.length} 个渠道`;
    if (tabChannelsCount) {
      tabChannelsCount.textContent = `${loggedInCount}/${platformsConfig.length}`;
    }

    // Sort logged-in channels first while preserving original relative order
    enriched.sort((a, b) => {
      if (a.loggedIn !== b.loggedIn) return a.loggedIn ? -1 : 1;
      return a.idx - b.idx;
    });

    const kw = searchQuery.trim().toLowerCase();
    const filtered = enriched.filter((item) => {
      if (statusFilter === 'logged' && !item.loggedIn) return false;
      if (statusFilter === 'unlogged' && item.loggedIn) return false;
      if (!kw) return true;
      return (
        String(item.platform.name || '').toLowerCase().includes(kw) ||
        String(item.platform.id || '').toLowerCase().includes(kw) ||
        String(item.username || '').toLowerCase().includes(kw)
      );
    });

    if (filtered.length === 0) {
      platformsList.classList.add('hidden');
      channelsEmpty.classList.remove('hidden');
      return;
    }

    channelsEmpty.classList.add('hidden');
    platformsList.classList.remove('hidden');

    filtered.forEach(({ platform: p, loggedIn, username, avatar }) => {
      const row = document.createElement('div');
      row.className = 'channel-row';
      const initial = String(p.name || p.id || '?').trim().slice(0, 1).toUpperCase();
      const safeName = escapeHtml(p.name);
      const safeUser = escapeHtml(username);

      row.innerHTML = `
        <div class="channel-left">
          <div class="channel-avatar-wrap" style="background-color: ${escapeHtml(p.color || '#00B8C9')};">
            <span>${escapeHtml(initial)}</span>
            ${loggedIn && avatar ? `<img class="channel-avatar-img" src="${escapeHtml(avatar)}" alt="">` : ''}
          </div>
          <div class="channel-meta">
            <span class="channel-name">${safeName}</span>
            ${loggedIn && safeUser ? `<span class="channel-account">${safeUser}</span>` : ''}
          </div>
        </div>
        <div class="channel-right">
          <span class="status-label ${loggedIn ? 'is-logged' : 'is-unlogged'}">
            ${loggedIn ? '已登录' : '去登录'}
          </span>
          <svg class="row-arrow" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="9 18 15 12 9 6"/>
          </svg>
        </div>
      `;

      const avatarImg = row.querySelector('.channel-avatar-img');
      if (avatarImg) {
        avatarImg.addEventListener('error', () => {
          avatarImg.remove();
        });
      }

      row.addEventListener('click', () => {
        if (p.writeUrl) {
          chrome.tabs.create({ url: p.writeUrl });
        }
      });

      platformsList.appendChild(row);
    });
  }

  function toggleLoading(isLoading) {
    if (isLoading) {
      loadingState.classList.remove('hidden');
      platformsList.classList.add('hidden');
      channelsEmpty.classList.add('hidden');
    } else {
      loadingState.classList.add('hidden');
    }
  }

  // Search & filter bindings
  channelSearch.addEventListener('input', () => {
    searchQuery = channelSearch.value;
    btnClearSearch.classList.toggle('hidden', !searchQuery);
    renderChannels();
  });

  btnClearSearch.addEventListener('click', () => {
    searchQuery = '';
    channelSearch.value = '';
    btnClearSearch.classList.add('hidden');
    channelSearch.focus();
    renderChannels();
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.filter || 'all';
      filterButtons.forEach((b) => b.classList.toggle('active', b === btn));
      renderChannels();
    });
  });

  btnResetFilter.addEventListener('click', () => {
    statusFilter = 'all';
    searchQuery = '';
    channelSearch.value = '';
    btnClearSearch.classList.add('hidden');
    filterButtons.forEach((b) => b.classList.toggle('active', b.dataset.filter === 'all'));
    renderChannels();
  });

  // Tab switching
  function switchTab(target) {
    const isChannels = target === 'channels';
    tabChannels.classList.toggle('active', isChannels);
    tabChannels.setAttribute('aria-selected', String(isChannels));
    tabExtractor.classList.toggle('active', !isChannels);
    tabExtractor.setAttribute('aria-selected', String(!isChannels));
    sectionChannels.classList.toggle('hidden', !isChannels);
    sectionExtractor.classList.toggle('hidden', isChannels);
    btnRefresh.classList.toggle('hidden', !isChannels);
    if (!isChannels) {
      loadActiveTabInfo();
    }
  }

  tabChannels.addEventListener('click', () => switchTab('channels'));
  tabExtractor.addEventListener('click', () => switchTab('extractor'));

  // Markdown Stats & Live Preview Renderer
  function updateEditorStats() {
    const titleLen = extTitle.value.trim().length;
    extTitleCount.textContent = `${titleLen} 字`;

    const chars = countReadableChars(extContent.value);
    const readMin = Math.max(1, Math.round(chars / 350));
    extBodyStats.textContent = `${chars.toLocaleString()} 字 · 约 ${readMin} 分钟`;
  }

  function normalizePopupExtendedHtml(html) {
    const src = String(html || '');
    if (!src || !/(?:\+\+|==|~~|\*\*)/.test(src)) return src;
    const transformText = (segment) => {
      let out = segment;
      out = out.replace(/(^|[^A-Za-z0-9])\+\+([^\n+][^\n]*?)\+\+/g, (full, prefix, inner) => {
        const cleaned = inner.trim();
        if (!cleaned || cleaned.endsWith('+')) return full;
        if (/^\s/.test(inner) && /^[0-9+\-*/=]/.test(cleaned)) return full;
        return `${prefix}<u>${cleaned}</u>`;
      });
      out = out.replace(/(^|[^=])==([^=\n]+?)==(?!=)/g, (full, prefix, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `${prefix}<mark style="background-color:#fef08a;padding:0 2px;">${cleaned}</mark>`;
      });
      out = out.replace(/~~([^~\n]+?)~~/g, (full, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `<del>${cleaned}</del>`;
      });
      out = out.replace(/\*\*([^\n*][^\n]*?)\*\*/g, (full, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `<strong>${cleaned}</strong>`;
      });
      return out;
    };
    const tokenRegex = /(<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]+>)/gi;
    let result = src.split(tokenRegex).map((part, idx) => (idx % 2 === 1 ? part : transformText(part))).join('');
    result = result.split(/(<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>)/gi).map((part, idx) => {
      if (idx % 2 === 1) return part;
      let fixed = part;
      fixed = fixed.replace(/(^|[^A-Za-z0-9])\+\+((?:(?!<\/(?:p|div|li|h[1-6]|blockquote|section)>|\+\+).)+?)\+\+/g, (full, prefix, inner) => {
        const cleaned = inner.trim();
        if (!cleaned || cleaned.endsWith('+')) return full;
        if (/^\s/.test(inner) && /^[0-9+\-*/=]/.test(cleaned)) return full;
        return `${prefix}<u>${cleaned}</u>`;
      });
      fixed = fixed.replace(/(^|[^=])==((?:(?!<\/(?:p|div|li|h[1-6]|blockquote|section)>|==).)+?)==(?!=)/g, (full, prefix, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `${prefix}<mark style="background-color:#fef08a;padding:0 2px;">${cleaned}</mark>`;
      });
      fixed = fixed.replace(/~~((?:(?!<\/(?:p|div|li|h[1-6]|blockquote|section)>|~~).)+?)~~/g, (full, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `<del>${cleaned}</del>`;
      });
      fixed = fixed.replace(/\*\*((?:(?!<\/(?:p|div|li|h[1-6]|blockquote|section)>|\*\*).)+?)\*\*/g, (full, inner) => {
        const cleaned = inner.trim();
        if (!cleaned) return full;
        return `<strong>${cleaned}</strong>`;
      });
      fixed = fixed.replace(/(<p\b[^>]*>)([\s\S]*?)(<\/p>)/gi, (full, open, body, close) => {
        const starCount = (body.match(/\*\*/g) || []).length;
        if (starCount % 2 === 1) {
          body = body.replace(/(<\/(?:u|mark|del)>)\s*\*\*(?=[”"'’」』）)。，！？；：,.\s]|$)/g, '$1');
        }
        return `${open}${body}${close}`;
      });
      return fixed;
    }).join('');
    return result;
  }

  function renderMarkdownPreview() {
    const title = extTitle.value.trim();
    const md = extContent.value || '';

    if (!title && !md.trim()) {
      extPreview.innerHTML = '<div class="preview-empty">暂无可预览内容</div>';
      return;
    }

    let renderedBody = '';
    try {
      if (window.marked && typeof window.marked.parse === 'function') {
        renderedBody = normalizePopupExtendedHtml(window.marked.parse(md));
      } else {
        renderedBody = normalizePopupExtendedHtml(`<p>${escapeHtml(md).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`);
      }
    } catch {
      renderedBody = normalizePopupExtendedHtml(`<p>${escapeHtml(md).replace(/\n/g, '<br>')}</p>`);
    }

    const titleHtml = title ? `<div class="preview-doc-title">${escapeHtml(title)}</div>` : '';
    extPreview.innerHTML = titleHtml + sanitizePreviewHtml(renderedBody);

    // Graceful fallback if remote images block hotlinking
    extPreview.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
      });
    });
  }

  function setEditorMode(mode) {
    editorViewMode = mode === 'preview' ? 'preview' : 'source';
    const isPreview = editorViewMode === 'preview';
    btnModeSource.classList.toggle('active', !isPreview);
    btnModeSource.setAttribute('aria-selected', String(!isPreview));
    btnModePreview.classList.toggle('active', isPreview);
    btnModePreview.setAttribute('aria-selected', String(isPreview));
    extContent.classList.toggle('hidden', isPreview);
    extPreview.classList.toggle('hidden', !isPreview);
    if (isPreview) {
      renderMarkdownPreview();
    }
  }

  btnModeSource.addEventListener('click', () => setEditorMode('source'));
  btnModePreview.addEventListener('click', () => setEditorMode('preview'));
  extTitle.addEventListener('input', () => {
    updateEditorStats();
    if (editorViewMode === 'preview') renderMarkdownPreview();
  });
  extContent.addEventListener('input', () => {
    updateEditorStats();
  });

  // Trigger quick utilities
  btnCopyPageLink.addEventListener('click', async () => {
    if (!currentTabInfo.url || !/^https?:\/\//i.test(currentTabInfo.url)) {
      showToast('当前页面无法生成链接');
      return;
    }
    const safeTitle = currentTabInfo.title.replace(/\[/g, '\\[').replace(/\]/g, '\\]');
    const mdLink = `[${safeTitle}](${currentTabInfo.url})`;
    try {
      await navigator.clipboard.writeText(mdLink);
      showToast('已复制 Markdown 链接');
    } catch {
      showToast('复制失败，请重试');
    }
  });

  btnNewArticle.addEventListener('click', () => {
    chrome.tabs.create({ url: EASYMD_EDITOR_URL });
  });

  // Extract current page
  btnExtractPage.addEventListener('click', async () => {
    setExtractHint('正在解析网页正文…');
    btnExtractPage.disabled = true;

    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];
      if (!activeTab || !activeTab.id) {
        throw new Error('未找到当前活动标签页');
      }

      const url = activeTab.url || '';
      if (
        url.startsWith('chrome://') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('edge://') ||
        url.startsWith('about:') ||
        url.startsWith('devtools://')
      ) {
        throw new Error('系统受限页面不支持提取，请切换到文章页面');
      }

      try {
        const host = new URL(url).hostname;
        if (isEasyMdHost(host)) {
          throw new Error('当前已是 EasyMD 编辑器页面，请切换到待采集的文章页');
        }
      } catch (e) {
        if (e.message && e.message.includes('EasyMD')) throw e;
      }

      chrome.tabs.sendMessage(activeTab.id, { type: 'EXTRACT_CONTENT_DIRECTLY' }, (response) => {
        btnExtractPage.disabled = false;

        if (chrome.runtime.lastError) {
          setExtractHint('无法连接当前页面，请刷新该网页后重试', 'error');
          return;
        }

        if (response && response.success && response.data) {
          const { title, markdown, html, sourceUrl } = response.data;
          extTitle.value = title || '';
          extContent.value = markdown || '';
          cachedHtml = html || '';
          cachedSourceUrl = sourceUrl || url;

          updateEditorStats();
          setEditorMode('preview'); // Open directly in preview so user verifies scraped layout right away!
          extractorTriggerView.classList.add('hidden');
          extractorEditView.classList.remove('hidden');
          setExtractHint('');
        } else {
          const errMsg = response ? response.error : '未能识别正文区域';
          setExtractHint(`提取失败：${errMsg}`, 'error');
        }
      });
    } catch (err) {
      btnExtractPage.disabled = false;
      setExtractHint(err.message || '提取失败', 'error');
    }
  });

  // Edit view utilities
  btnCopyMd.addEventListener('click', async () => {
    const title = extTitle.value.trim();
    const md = title ? `# ${title}\n\n${extContent.value}` : extContent.value;
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制 Markdown 内容');
    } catch {
      showToast('复制失败，请重试');
    }
  });

  btnDownloadMd.addEventListener('click', () => {
    const title = extTitle.value.trim();
    const md = title ? `# ${title}\n\n${extContent.value}` : extContent.value;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${sanitizeFilename(title)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    showToast('已下载 Markdown 文件');
  });

  btnReExtract.addEventListener('click', () => {
    cachedHtml = '';
    cachedSourceUrl = '';
    extTitle.value = '';
    extContent.value = '';
    extPreview.innerHTML = '';
    extractorEditView.classList.add('hidden');
    extractorTriggerView.classList.remove('hidden');
    setExtractHint('自动识别网页正文并转为 Markdown，支持即时预览与多平台分发。');
  });

  // Import to https://easymd.xiaofucode.com/
  btnImportEditor.addEventListener('click', () => {
    const title = extTitle.value.trim();
    if (!title) {
      showToast('请先填写文章标题');
      extTitle.focus();
      return;
    }

    const markdown = `# ${title}\n\n${extContent.value}`;
    btnImportEditor.disabled = true;
    btnImportEditor.textContent = '正在导入…';

    chrome.runtime.sendMessage({
      type: 'EXTRACTED_ARTICLE_IMPORT',
      payload: {
        title,
        markdown,
        html: cachedHtml,
        sourceUrl: cachedSourceUrl
      }
    }, (response) => {
      btnImportEditor.disabled = false;
      btnImportEditor.textContent = '导入 EasyMD';

      if (chrome.runtime.lastError || !response || !response.success) {
        showToast('导入失败，请稍后重试');
      } else {
        cachedHtml = '';
        cachedSourceUrl = '';
        extTitle.value = '';
        extContent.value = '';
        extPreview.innerHTML = '';
        extractorEditView.classList.add('hidden');
        extractorTriggerView.classList.remove('hidden');
        setExtractHint('已导入至 EasyMD 编辑器', 'success');
        showToast('已导入 EasyMD 编辑器');
      }
    });
  });

  // Publish flow
  function updatePublishCount() {
    const allCheckboxes = Array.from(publishPlatformsList.querySelectorAll('input[type="checkbox"]:not(:disabled)'));
    const checked = allCheckboxes.filter((c) => c.checked).length;
    pubSelectedCount.textContent = `已选 ${checked} / ${allCheckboxes.length} 个已登录平台`;
  }

  function renderPublishPlatformsList() {
    publishPlatformsList.innerHTML = '';

    const candidates = platformsConfig
      .filter((p) => p.id !== 'zip-download')
      .map((p, idx) => ({
        platform: p,
        idx,
        loggedIn: isPlatformLoggedIn(p),
        username: (loginStatuses[p.id] && loginStatuses[p.id].username) || ''
      }))
      .sort((a, b) => (a.loggedIn !== b.loggedIn ? (a.loggedIn ? -1 : 1) : a.idx - b.idx));

    candidates.forEach(({ platform: p, loggedIn, username }) => {
      const item = document.createElement('label');
      item.className = `pub-item ${loggedIn ? '' : 'is-disabled'}`;
      const initial = String(p.name || p.id || '?').trim().slice(0, 1).toUpperCase();
      item.innerHTML = `
        <input type="checkbox" id="pub-check-${escapeHtml(p.id)}" ${loggedIn ? 'checked' : 'disabled'} />
        <span class="pub-item-badge" style="background-color: ${escapeHtml(p.color || '#00B8C9')};">${escapeHtml(initial)}</span>
        <span class="pub-item-name">${escapeHtml(p.name)}</span>
        <span class="pub-item-sub">${loggedIn ? escapeHtml(username || '已登录') : '未登录'}</span>
      `;
      const chk = item.querySelector('input');
      if (chk) {
        chk.addEventListener('change', updatePublishCount);
      }
      publishPlatformsList.appendChild(item);
    });

    updatePublishCount();
  }

  btnGoPublish.addEventListener('click', () => {
    const title = extTitle.value.trim();
    if (!title) {
      showToast('请先填写文章标题');
      extTitle.focus();
      return;
    }

    extractorEditView.classList.add('hidden');
    extractorPublishView.classList.remove('hidden');
    pubSummaryTitle.textContent = title;
    renderPublishPlatformsList();

    publishProgress.classList.add('hidden');
    publishProgress.innerHTML = '';
    btnStartPublish.disabled = false;
    btnStartPublish.textContent = '开始同步发布';
  });

  btnBackToEdit.addEventListener('click', () => {
    extractorPublishView.classList.add('hidden');
    extractorEditView.classList.remove('hidden');
  });

  btnPubSelectAll.addEventListener('click', () => {
    publishPlatformsList.querySelectorAll('input[type="checkbox"]:not(:disabled)').forEach((c) => { c.checked = true; });
    updatePublishCount();
  });

  btnPubInvert.addEventListener('click', () => {
    publishPlatformsList.querySelectorAll('input[type="checkbox"]:not(:disabled)').forEach((c) => { c.checked = !c.checked; });
    updatePublishCount();
  });

  btnPubClear.addEventListener('click', () => {
    publishPlatformsList.querySelectorAll('input[type="checkbox"]:not(:disabled)').forEach((c) => { c.checked = false; });
    updatePublishCount();
  });

  btnStartPublish.addEventListener('click', async () => {
    const title = extTitle.value.trim();
    const markdown = extContent.value;

    const selectedPlatforms = platformsConfig.filter((p) => {
      if (p.id === 'zip-download') return false;
      const chk = document.getElementById(`pub-check-${p.id}`);
      return Boolean(chk && chk.checked);
    });

    if (selectedPlatforms.length === 0) {
      showToast('请至少选择一个已登录平台');
      return;
    }

    btnStartPublish.disabled = true;
    btnStartPublish.textContent = '正在同步…';
    publishProgress.classList.remove('hidden');
    publishProgress.innerHTML = '';

    let compiledHtml = '';
    try {
      compiledHtml = (window.marked && window.marked.parse)
        ? normalizePopupExtendedHtml(window.marked.parse(markdown))
        : normalizePopupExtendedHtml(markdown.replace(/\n/g, '<br>'));
    } catch {
      compiledHtml = normalizePopupExtendedHtml(markdown.replace(/\n/g, '<br>'));
    }

    const rowMap = new Map();
    selectedPlatforms.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'progress-row';
      row.innerHTML = `
        <span class="progress-name">${escapeHtml(p.name)}</span>
        <span class="progress-state">等待中</span>
      `;
      publishProgress.appendChild(row);
      rowMap.set(p.id, row.querySelector('.progress-state'));
    });

    for (const p of selectedPlatforms) {
      const stateEl = rowMap.get(p.id);
      if (stateEl) stateEl.textContent = '同步中…';

      const targetHtml = p.id === 'wechat' ? compileToWeChatHtml(compiledHtml) : compiledHtml;
      const messagePayload = {
        type: 'LAUNCH_PUBLISH',
        payload: {
          platform: p.id,
          title,
          markdown: `# ${title}\n\n${markdown}`,
          html: targetHtml
        }
      };

      await new Promise((resolve) => {
        chrome.runtime.sendMessage(messagePayload, (response) => {
          if (!stateEl) {
            resolve();
            return;
          }
          if (chrome.runtime.lastError) {
            stateEl.className = 'progress-state is-error';
            stateEl.textContent = '通信异常';
          } else if (response && response.success) {
            stateEl.className = 'progress-state is-success';
            if (response.postUrl && !response.tabOpened) {
              stateEl.innerHTML = '';
              const link = document.createElement('a');
              link.className = 'progress-link';
              link.textContent = '查看草稿 ↗';
              link.addEventListener('click', (e) => {
                e.preventDefault();
                chrome.tabs.create({ url: response.postUrl });
              });
              stateEl.appendChild(link);
            } else if (response.localOnly) {
              stateEl.textContent = '已复制样式';
            } else {
              stateEl.textContent = '已打开填装';
            }
          } else {
            stateEl.className = 'progress-state is-error';
            stateEl.textContent = (response && response.error) || '同步失败';
          }
          resolve();
        });
      });
    }

    btnStartPublish.disabled = false;
    btnStartPublish.textContent = '再次同步发布';
    showToast(`已完成 ${selectedPlatforms.length} 个平台同步`);
  });

  // Header & Settings bindings
  btnRefresh.addEventListener('click', () => {
    if (iconRefresh.classList.contains('is-spinning')) return;
    checkAllLogins(true);
  });

  btnOpenEditor.addEventListener('click', () => {
    openEasyMdEditor();
  });

  const chkShowFab = document.getElementById('chk-show-fab');
  if (chkShowFab) {
    chrome.storage.local.get({ enable_sync_fab: false }, (result) => {
      chkShowFab.checked = Boolean(result.enable_sync_fab);
    });

    chkShowFab.addEventListener('change', (e) => {
      chrome.storage.local.set({ enable_sync_fab: e.target.checked });
      showToast(e.target.checked ? '已开启网页悬浮按钮' : '已关闭网页悬浮按钮');
    });
  }

  init();
});

/**
 * Compile a clean HTML representation of Markdown for WeChat MP.
 */
function compileToWeChatHtml(htmlContent) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<section>${htmlContent}</section>`, 'text/html');
  const root = doc.body.querySelector('section');
  const cleanCss = (css) => css.replace(/\s+/g, ' ').trim();

  root.setAttribute('style', cleanCss(`
    font-family: -apple-system-font, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", sans-serif;
    font-size: 15px;
    line-height: 1.75;
    color: #3f3f3f;
    letter-spacing: 0.05em;
    padding: 20px 10px;
    background-color: transparent;
  `));

  const styleEl = (selector, styleStr) => {
    root.querySelectorAll(selector).forEach((el) => {
      const cleanedStyle = cleanCss(styleStr);
      if (/^h[1-6]$/i.test(el.tagName)) {
        const section = doc.createElement('section');
        section.setAttribute('style', cleanedStyle);
        while (el.firstChild) section.appendChild(el.firstChild);
        el.parentNode.replaceChild(section, el);
      } else {
        const existing = el.getAttribute('style') || '';
        el.setAttribute('style', existing ? `${existing}; ${cleanedStyle}` : cleanedStyle);
      }
    });
  };

  styleEl('h1', 'display: block; font-size: 22px; font-weight: bold; color: #008394; margin-top: 30px; margin-bottom: 20px; text-align: center; border-bottom: 2px solid #00b8c9; padding-bottom: 8px;');
  styleEl('h2', 'display: block; font-size: 18px; font-weight: bold; color: #008394; margin-top: 26px; margin-bottom: 16px; border-left: 4px solid #00b8c9; padding-left: 10px; line-height: 1.3;');
  styleEl('h3', 'display: block; font-size: 16px; font-weight: bold; color: #0f172a; margin-top: 22px; margin-bottom: 12px; padding-left: 8px; border-left: 3px solid #67e8f9;');
  styleEl('h4', 'display: block; font-size: 15px; font-weight: bold; color: #0f172a; margin-top: 18px; margin-bottom: 8px;');
  styleEl('p', 'margin-top: 0; margin-bottom: 1.5em; text-align: justify; line-height: 1.75;');
  styleEl('strong', 'color: #008394; font-weight: bold;');
  styleEl('em', 'color: #475569; font-style: italic;');
  styleEl('blockquote', 'padding: 12px 18px; margin: 0 0 1.5em 0; background-color: #f8fafc; border-left: 4px solid #00b8c9; color: #334155; border-radius: 4px; font-size: 14px;');
  styleEl('blockquote p', 'margin-bottom: 0; line-height: 1.6; color: #475569;');
  styleEl('ul', 'margin: 0 0 1.5em 0; padding-left: 20px; list-style-type: disc;');
  styleEl('ol', 'margin: 0 0 1.5em 0; padding-left: 20px; list-style-type: decimal;');
  styleEl('li', 'margin-bottom: 0.5em; line-height: 1.6;');
  styleEl('code', 'font-family: monospace; font-size: 13px; padding: 2px 6px; background-color: #f1f5f9; color: #008394; border-radius: 3px; word-break: break-word;');
  styleEl('pre', 'background: #0f172a; padding: 14px; border-radius: 8px; overflow-x: auto !important; margin: 0 0 1.5em 0; white-space: pre !important;');
  styleEl('pre code', 'background: transparent; color: #e2e8f0; padding: 0; border-radius: 0; font-size: 13px; display: block !important; white-space: pre !important;');
  styleEl('table', 'border-collapse: collapse; width: 100%; margin: 0 0 1.5em 0; font-size: 13px;');
  styleEl('th', 'background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; font-weight: bold; text-align: left;');
  styleEl('td', 'border: 1px solid #e2e8f0; padding: 8px 12px;');
  styleEl('img', 'max-width: 100%; display: block; margin: 20px auto; border-radius: 6px;');

  root.setAttribute('id', 'nice');
  root.setAttribute('data-tool', 'EasyMD多平台发布助手');

  let finalHtml = root.outerHTML;
  finalHtml = finalHtml.replace(/(<\/li>|<\/ol>|<\/ul>|<ol[^>]*>|<ul[^>]*>)\s+(<li>|<ol[^>]*>|<ul[^>]*>|<\/ol>|<\/ul>)/gi, '$1$2');
  return finalHtml;
}
