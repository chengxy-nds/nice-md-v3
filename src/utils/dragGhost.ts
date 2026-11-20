/**
 * Creates a clean, compact floating drag ghost chip for HTML5 drag-and-drop,
 * replacing the browser's cluttered translucent row snapshot (which includes hover action buttons).
 */
export function attachCompactDragGhost(
  e: DragEvent,
  label: string,
  kind: 'doc' | 'folder' = 'doc'
): void {
  if (!e?.dataTransfer?.setDragImage || typeof document === 'undefined') return;

  const isDark = document.documentElement.classList.contains('dark');
  const el = document.createElement('div');
  el.style.position = 'fixed';
  el.style.top = '-9999px';
  el.style.left = '-9999px';
  el.style.pointerEvents = 'none';
  el.style.display = 'inline-flex';
  el.style.alignItems = 'center';
  el.style.gap = '7px';
  el.style.maxWidth = '220px';
  el.style.height = '32px';
  el.style.padding = '0 11px';
  el.style.borderRadius = '8px';
  el.style.fontFamily = 'inherit';
  el.style.fontSize = '12.5px';
  el.style.fontWeight = '500';
  el.style.lineHeight = '1';
  el.style.whiteSpace = 'nowrap';
  el.style.boxSizing = 'border-box';
  el.style.background = isDark ? '#23262F' : '#FFFFFF';
  el.style.color = isDark ? '#F1F5F9' : '#0F172A';
  el.style.border = isDark
    ? '1px solid rgba(255, 255, 255, 0.14)'
    : '1px solid rgba(15, 23, 42, 0.11)';
  el.style.boxShadow = isDark
    ? '0 10px 24px -6px rgba(0, 0, 0, 0.55)'
    : '0 8px 20px -4px rgba(15, 23, 42, 0.14), 0 2px 6px -2px rgba(15, 23, 42, 0.06)';

  const iconSvg = kind === 'folder'
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${isDark ? '#5CE1EC' : '#009FB0'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${isDark ? '#5CE1EC' : '#009FB0'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>`;

  const iconWrap = document.createElement('span');
  iconWrap.style.display = 'inline-flex';
  iconWrap.style.alignItems = 'center';
  iconWrap.innerHTML = iconSvg;

  const textSpan = document.createElement('span');
  textSpan.textContent = label || (kind === 'folder' ? '未命名文件夹' : '未命名文档');
  textSpan.style.overflow = 'hidden';
  textSpan.style.textOverflow = 'ellipsis';
  textSpan.style.whiteSpace = 'nowrap';

  el.appendChild(iconWrap);
  el.appendChild(textSpan);
  document.body.appendChild(el);

  try {
    e.dataTransfer.setDragImage(el, 16, 16);
  } catch {
    // Ignore browsers that block custom drag images
  }

  requestAnimationFrame(() => {
    el.remove();
  });
}
