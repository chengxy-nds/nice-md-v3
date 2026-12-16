/**
 * Pure configuration and helpers for the integrated desktop single-row title bar.
 */

export const DESKTOP_TITLEBAR_HEIGHT = 36;

export function resolveDesktopPlatform({ electronPlatform = '', search = '' } = {}) {
  const normalized = String(electronPlatform || '').trim().toLowerCase();
  if (normalized === 'darwin' || normalized === 'win32' || normalized === 'linux') {
    return normalized;
  }
  try {
    const params = new URLSearchParams(String(search || ''));
    const override = String(params.get('platform') || '').trim().toLowerCase();
    if (override === 'darwin' || override === 'win32' || override === 'linux') {
      return override;
    }
  } catch {
    // ignore malformed query string
  }
  return 'win32';
}

export function getDesktopTitleBarConfig({
  isDesktopClient = false,
  isElectron = false,
  platform = 'win32',
} = {}) {
  if (!isDesktopClient) {
    return {
      visible: false,
      isMac: false,
      showMenus: false,
      showSimulatedControls: false,
      height: DESKTOP_TITLEBAR_HEIGHT,
    };
  }
  const isMac = platform === 'darwin';
  return {
    visible: true,
    isMac,
    showMenus: !isMac,
    showSimulatedControls: !isMac && !isElectron,
    height: DESKTOP_TITLEBAR_HEIGHT,
  };
}

export function getDesktopMenuGroups({ isElectron = false } = {}) {
  return [
    {
      id: 'file',
      label: '文件',
      items: [
        { id: 'new-doc', label: '新建文档', shortcut: 'Ctrl+N' },
        { id: 'import-doc', label: '导入本地文件…' },
        { type: 'separator' },
        { id: 'export-md', label: '导出 Markdown' },
        { id: 'export-pdf', label: '导出 PDF' },
        { type: 'separator' },
        { id: 'open-settings', label: '偏好设置', shortcut: 'Ctrl+,' },
        ...(isElectron
          ? [
              { type: 'separator' },
              { id: 'hide-to-tray', label: '隐藏到托盘', shortcut: 'Ctrl+W', nativeAction: 'hide-to-tray' },
              { id: 'quit', label: '退出 EasyMD', shortcut: 'Ctrl+Q', nativeAction: 'quit' },
            ]
          : []),
      ],
    },
    {
      id: 'edit',
      label: '编辑',
      items: [
        { id: 'undo', label: '撤销', shortcut: 'Ctrl+Z', nativeAction: 'undo' },
        { id: 'redo', label: '重做', shortcut: 'Ctrl+Y', nativeAction: 'redo' },
        { type: 'separator' },
        { id: 'cut', label: '剪切', shortcut: 'Ctrl+X', nativeAction: 'cut' },
        { id: 'copy', label: '复制', shortcut: 'Ctrl+C', nativeAction: 'copy' },
        { id: 'paste', label: '粘贴', shortcut: 'Ctrl+V', nativeAction: 'paste' },
        { id: 'select-all', label: '全选', shortcut: 'Ctrl+A', nativeAction: 'selectAll' },
        { type: 'separator' },
        { id: 'find-replace', label: '查找与替换', shortcut: 'Ctrl+F' },
      ],
    },
    {
      id: 'view',
      label: '视图',
      items: [
        { id: 'toggle-sidebar', label: '切换文档列表' },
        { id: 'toggle-preview', label: '切换实时预览' },
        { type: 'separator' },
        { id: 'zoom-in', label: '放大', shortcut: 'Ctrl+=', nativeAction: 'zoomIn' },
        { id: 'zoom-out', label: '缩小', shortcut: 'Ctrl+-', nativeAction: 'zoomOut' },
        { id: 'reset-zoom', label: '实际大小', shortcut: 'Ctrl+0', nativeAction: 'resetZoom' },
        { type: 'separator' },
        { id: 'toggle-fullscreen', label: '切换全屏', shortcut: 'F11', nativeAction: 'togglefullscreen' },
        ...(isElectron
          ? [
              { id: 'reload', label: '重新加载', shortcut: 'Ctrl+R', nativeAction: 'reload' },
              { id: 'devtools', label: '开发者工具', shortcut: 'Ctrl+Shift+I', nativeAction: 'toggleDevTools' },
            ]
          : []),
      ],
    },
    {
      id: 'help',
      label: '帮助',
      items: [
        { id: 'syntax-sample', label: 'Markdown 语法示例' },
        { id: 'check-update', label: '检查客户端更新' },
      ],
    },
  ];
}

export function resolveTitleBarOverlayColors(effectiveMode, darkStyle = 'graphite') {
  const isDark = effectiveMode === 'dark';
  const darkBg = darkStyle === 'idea' ? '#2b2d30' : '#21211f';
  const darkSymbol = darkStyle === 'idea' ? '#cfd2d8' : '#d6d4ce';
  return {
    color: isDark ? darkBg : '#faf9f6',
    symbolColor: isDark ? darkSymbol : '#3f3f46',
    height: DESKTOP_TITLEBAR_HEIGHT,
  };
}
