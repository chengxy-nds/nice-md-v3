/**
 * Local Folder Storage Engine
 *
 * Allows users without cloud sync to store all documents directly in a
 * user-selected local folder (as clean `.md` files organized by group +
 * `.easymd/workspace.json` metadata). Works natively in Electron Desktop
 * (persists across restarts) and via the File System Access API in Chromium browsers.
 */

export const LOCAL_FOLDER_CONFIG_KEY = 'easymd_local_folder_config_v1';

export interface LocalFolderConfig {
  enabled: boolean;
  folderPath: string;
  folderName: string;
  autoSave: boolean;
  lastSavedAt: number;
}

export interface LocalFolderDocLike {
  id: string;
  title?: string;
  content?: string;
  groupId?: string | null;
  themeId?: string;
  codeThemeId?: string;
  customStyles?: Record<string, unknown> | null;
  updatedAt?: number;
  createdAt?: number;
  isDeleted?: boolean | number;
  is_deleted?: boolean | number;
}

export interface LocalFolderGroupLike {
  id: string;
  name?: string;
  parentId?: string | null;
  sortOrder?: number;
}

export interface LocalFolderFileEntry {
  relativePath: string;
  content: string;
  docId: string;
}

// In-memory handle for browser File System Access API sessions
let browserDirHandle: any = null;

export function isDesktopLocalFolderSupported(): boolean {
  return typeof window !== 'undefined' && Boolean((window as any).electronAPI?.pickLocalFolder);
}

export function isBrowserLocalFolderSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';
}

export function isLocalFolderSupported(): boolean {
  return isDesktopLocalFolderSupported() || isBrowserLocalFolderSupported();
}

export function getLocalFolderConfig(): LocalFolderConfig {
  const fallback: LocalFolderConfig = {
    enabled: false,
    folderPath: '',
    folderName: '',
    autoSave: true,
    lastSavedAt: 0,
  };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(LOCAL_FOLDER_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled && (parsed?.folderPath || parsed?.folderName)),
      folderPath: typeof parsed?.folderPath === 'string' ? parsed.folderPath : '',
      folderName: typeof parsed?.folderName === 'string' ? parsed.folderName : '',
      autoSave: parsed?.autoSave !== false,
      lastSavedAt: Number(parsed?.lastSavedAt) || 0,
    };
  } catch {
    return fallback;
  }
}

export function saveLocalFolderConfig(next: Partial<LocalFolderConfig>): LocalFolderConfig {
  const current = getLocalFolderConfig();
  const merged: LocalFolderConfig = {
    ...current,
    ...next,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_FOLDER_CONFIG_KEY, JSON.stringify(merged));
    }
  } catch {
    // ignore storage errors
  }
  return merged;
}

export function clearLocalFolderConfig(): LocalFolderConfig {
  browserDirHandle = null;
  return saveLocalFolderConfig({
    enabled: false,
    folderPath: '',
    folderName: '',
    lastSavedAt: 0,
  });
}

export function hasActiveLocalFolderSession(): boolean {
  const cfg = getLocalFolderConfig();
  if (!cfg.enabled) return false;
  if (isDesktopLocalFolderSupported()) {
    return Boolean(cfg.folderPath);
  }
  return Boolean(browserDirHandle);
}

export function sanitizeFolderSegment(raw: string, fallback = '未命名文档'): string {
  const cleaned = String(raw || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function extractBaseFolderName(folderPath: string): string {
  const parts = String(folderPath || '').replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || folderPath || '';
}

function resolveGroupFolderPath(
  groupId: string | null | undefined,
  groupMap: Map<string, LocalFolderGroupLike>
): string[] {
  if (!groupId) return [];
  const chain: string[] = [];
  const visited = new Set<string>();
  let currId: string | null | undefined = groupId;
  while (currId && !visited.has(currId) && chain.length < 4) {
    visited.add(currId);
    const grp = groupMap.get(currId);
    if (!grp) break;
    chain.unshift(sanitizeFolderSegment(grp.name || '分组', '分组'));
    currId = grp.parentId;
  }
  return chain;
}

/**
 * Pure planner: maps active (non-deleted) documents & groups into deterministic,
 * collision-free relative `.md` paths inside the user's chosen local folder.
 */
export function buildLocalFolderFilePlan(
  docs: LocalFolderDocLike[],
  groups: LocalFolderGroupLike[] = []
): LocalFolderFileEntry[] {
  const groupMap = new Map<string, LocalFolderGroupLike>();
  for (const g of Array.isArray(groups) ? groups : []) {
    if (g?.id) groupMap.set(g.id, g);
  }

  const usedPaths = new Set<string>();
  const result: LocalFolderFileEntry[] = [];

  for (const doc of Array.isArray(docs) ? docs : []) {
    if (!doc || !doc.id) continue;
    if (doc.isDeleted === true || doc.isDeleted === 1 || doc.is_deleted === true || doc.is_deleted === 1) {
      continue;
    }
    const dirSegments = resolveGroupFolderPath(doc.groupId, groupMap);
    const baseTitle = sanitizeFolderSegment(doc.title || '未命名文档', '未命名文档');
    const prefix = dirSegments.length > 0 ? `${dirSegments.join('/')}/` : '';

    let candidate = `${prefix}${baseTitle}.md`;
    let suffix = 2;
    while (usedPaths.has(candidate.toLowerCase())) {
      candidate = `${prefix}${baseTitle} (${suffix}).md`;
      suffix++;
    }
    usedPaths.add(candidate.toLowerCase());

    result.push({
      relativePath: candidate,
      content: typeof doc.content === 'string' ? doc.content : '',
      docId: doc.id,
    });
  }

  return result;
}

/**
 * Reconstructs documents & groups from a loaded local folder snapshot and/or
 * standalone `.md` files (picking up external edits to managed `.md` files too).
 */
export function reconstructWorkspaceFromLocalFolder(payload: {
  snapshot?: { docs?: LocalFolderDocLike[]; groups?: LocalFolderGroupLike[] } | null;
  markdownFiles?: Array<{ relativePath: string; content: string; updatedAt?: number }>;
}): { docs: LocalFolderDocLike[]; groups: LocalFolderGroupLike[] } {
  const snapDocs = Array.isArray(payload?.snapshot?.docs) ? payload.snapshot!.docs : [];
  const snapGroups = Array.isArray(payload?.snapshot?.groups) ? payload.snapshot!.groups : [];
  const mdFiles = Array.isArray(payload?.markdownFiles) ? payload.markdownFiles : [];

  if (snapDocs.length === 0 && mdFiles.length === 0) {
    return { docs: [], groups: snapGroups };
  }

  // Map planned path -> external file content so edits made outside EasyMD are picked up
  const fileByLowerPath = new Map<string, { relativePath: string; content: string; updatedAt?: number }>();
  for (const f of mdFiles) {
    if (f?.relativePath) {
      fileByLowerPath.set(f.relativePath.replace(/\\/g, '/').toLowerCase(), f);
    }
  }

  const matchedLowerPaths = new Set<string>();
  const planned = buildLocalFolderFilePlan(snapDocs, snapGroups);
  const planByDocId = new Map(planned.map((p) => [p.docId, p.relativePath.toLowerCase()]));

  const mergedDocs: LocalFolderDocLike[] = snapDocs.map((doc) => {
    const plannedLower = planByDocId.get(doc.id);
    if (plannedLower && fileByLowerPath.has(plannedLower)) {
      matchedLowerPaths.add(plannedLower);
      const diskFile = fileByLowerPath.get(plannedLower)!;
      const diskNewer = (diskFile.updatedAt || 0) > (doc.updatedAt || 0) + 1500;
      return {
        ...doc,
        content: diskNewer ? diskFile.content : (doc.content ?? diskFile.content),
        updatedAt: Math.max(doc.updatedAt || 0, diskFile.updatedAt || 0) || Date.now(),
      };
    }
    return { ...doc };
  });

  // Import any brand-new `.md` files placed into the folder outside EasyMD
  const groupByPath = new Map<string, LocalFolderGroupLike>();
  const mergedGroups: LocalFolderGroupLike[] = [...snapGroups];
  for (const g of mergedGroups) {
    if (g?.name && !g.parentId) {
      groupByPath.set(sanitizeFolderSegment(g.name, '分组').toLowerCase(), g);
    }
  }

  let extraIdx = 0;
  for (const f of mdFiles) {
    const lower = f.relativePath.replace(/\\/g, '/').toLowerCase();
    if (matchedLowerPaths.has(lower)) continue;
    const parts = f.relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
    const filename = parts.pop() || '未命名文档.md';
    const title = filename.replace(/\.(md|markdown)$/i, '') || '未命名文档';
    let groupId: string | null = null;
    if (parts.length > 0) {
      const topFolder = parts[0];
      const key = sanitizeFolderSegment(topFolder, '分组').toLowerCase();
      let existingGroup = groupByPath.get(key);
      if (!existingGroup) {
        existingGroup = {
          id: `grp_local_${Date.now().toString(36)}_${extraIdx++}`,
          name: topFolder,
          parentId: null,
        };
        mergedGroups.push(existingGroup);
        groupByPath.set(key, existingGroup);
      }
      groupId = existingGroup.id;
    }
    mergedDocs.push({
      id: `doc_local_${Date.now().toString(36)}_${extraIdx++}`,
      title,
      content: f.content,
      groupId,
      themeId: 'raw-markdown',
      codeThemeId: 'mdnice-classic',
      createdAt: f.updatedAt || Date.now(),
      updatedAt: f.updatedAt || Date.now(),
      isDeleted: false,
      is_deleted: 0,
    });
  }

  return { docs: mergedDocs, groups: mergedGroups };
}

export async function pickLocalStorageFolder(): Promise<{
  canceled: boolean;
  config: LocalFolderConfig;
  error?: string;
}> {
  if (isDesktopLocalFolderSupported()) {
    const res = await (window as any).electronAPI.pickLocalFolder();
    if (!res || res.canceled || !res.path) {
      return { canceled: true, config: getLocalFolderConfig() };
    }
    const cfg = saveLocalFolderConfig({
      enabled: true,
      folderPath: res.path,
      folderName: extractBaseFolderName(res.path),
    });
    return { canceled: false, config: cfg };
  }

  if (isBrowserLocalFolderSupported()) {
    try {
      const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      browserDirHandle = handle;
      const cfg = saveLocalFolderConfig({
        enabled: true,
        folderPath: handle.name || '本地文件夹',
        folderName: handle.name || '本地文件夹',
      });
      return { canceled: false, config: cfg };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { canceled: true, config: getLocalFolderConfig() };
      }
      return { canceled: true, config: getLocalFolderConfig(), error: err?.message || '无法访问该文件夹' };
    }
  }

  return {
    canceled: true,
    config: getLocalFolderConfig(),
    error: '当前浏览器不支持直接访问本地文件夹，建议使用桌面客户端或 Chrome / Edge',
  };
}

async function writeFileToBrowserDir(rootHandle: any, relativePath: string, content: string): Promise<void> {
  const parts = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) return;
  let dir = rootHandle;
  for (const segment of parts) {
    dir = await dir.getDirectoryHandle(segment, { create: true });
  }
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function syncWorkspaceToLocalFolder(payload: {
  docs: LocalFolderDocLike[];
  groups: LocalFolderGroupLike[];
  customThemes?: unknown[];
}): Promise<{ success: boolean; writtenCount?: number; savedAt?: number; error?: string }> {
  const cfg = getLocalFolderConfig();
  if (!cfg.enabled) {
    return { success: false, error: '未启用本地文件夹存储' };
  }

  const files = buildLocalFolderFilePlan(payload.docs, payload.groups);
  const workspaceSnapshot = {
    version: 1,
    docs: payload.docs,
    groups: payload.groups,
    customThemes: Array.isArray(payload.customThemes) ? payload.customThemes : [],
  };

  if (isDesktopLocalFolderSupported()) {
    if (!cfg.folderPath) return { success: false, error: '请先选择本地文件夹' };
    const res = await (window as any).electronAPI.syncLocalFolder({
      folderPath: cfg.folderPath,
      files: files.map((f) => ({ relativePath: f.relativePath, content: f.content })),
      workspaceSnapshot,
    });
    if (res?.success) {
      saveLocalFolderConfig({ lastSavedAt: res.savedAt || Date.now() });
    }
    return res || { success: false, error: '本地同步失败' };
  }

  if (browserDirHandle) {
    try {
      for (const f of files) {
        await writeFileToBrowserDir(browserDirHandle, f.relativePath, f.content);
      }
      const savedAt = Date.now();
      await writeFileToBrowserDir(
        browserDirHandle,
        '.easymd/workspace.json',
        JSON.stringify({ ...workspaceSnapshot, savedAt }, null, 2)
      );
      saveLocalFolderConfig({ lastSavedAt: savedAt });
      return { success: true, writtenCount: files.length, savedAt };
    } catch (err: any) {
      return { success: false, error: err?.message || '写入本地文件夹失败，请重新授权' };
    }
  }

  return { success: false, error: '浏览器重启后需重新点击「选择文件夹」以授权写入' };
}

async function scanBrowserDirMarkdown(
  dirHandle: any,
  prefix = '',
  depth = 0,
  out: Array<{ relativePath: string; content: string; updatedAt?: number }> = []
): Promise<Array<{ relativePath: string; content: string; updatedAt?: number }>> {
  if (depth > 3 || out.length >= 500) return out;
  for await (const [name, handle] of dirHandle.entries()) {
    if (out.length >= 500) break;
    if (name.startsWith('.') || name === 'node_modules') continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      await scanBrowserDirMarkdown(handle, rel, depth + 1, out);
    } else if (handle.kind === 'file' && /\.(md|markdown)$/i.test(name)) {
      const file = await handle.getFile();
      if (file.size <= 5 * 1024 * 1024) {
        out.push({
          relativePath: rel,
          content: await file.text(),
          updatedAt: file.lastModified || Date.now(),
        });
      }
    }
  }
  return out;
}

export async function loadWorkspaceFromLocalFolder(): Promise<{
  success: boolean;
  docs?: LocalFolderDocLike[];
  groups?: LocalFolderGroupLike[];
  error?: string;
}> {
  const cfg = getLocalFolderConfig();
  if (isDesktopLocalFolderSupported()) {
    if (!cfg.folderPath) return { success: false, error: '请先选择本地文件夹' };
    const res = await (window as any).electronAPI.loadLocalFolder({ folderPath: cfg.folderPath });
    if (!res?.success) {
      return { success: false, error: res?.error || '读取本地文件夹失败' };
    }
    const reconstructed = reconstructWorkspaceFromLocalFolder({
      snapshot: res.snapshot,
      markdownFiles: res.markdownFiles,
    });
    return { success: true, docs: reconstructed.docs, groups: reconstructed.groups };
  }

  if (browserDirHandle) {
    try {
      let snapshot = null;
      try {
        const metaDir = await browserDirHandle.getDirectoryHandle('.easymd');
        const snapHandle = await metaDir.getFileHandle('workspace.json');
        const snapFile = await snapHandle.getFile();
        snapshot = JSON.parse(await snapFile.text());
      } catch {
        snapshot = null;
      }
      const markdownFiles = await scanBrowserDirMarkdown(browserDirHandle);
      const reconstructed = reconstructWorkspaceFromLocalFolder({ snapshot, markdownFiles });
      return { success: true, docs: reconstructed.docs, groups: reconstructed.groups };
    } catch (err: any) {
      return { success: false, error: err?.message || '读取本地文件夹失败' };
    }
  }

  return { success: false, error: '请先点击「选择文件夹」以授权读取' };
}

export async function openConfiguredLocalFolder(): Promise<{ success: boolean; error?: string }> {
  const cfg = getLocalFolderConfig();
  if (!cfg.folderPath) return { success: false, error: '尚未选择本地文件夹' };
  if (isDesktopLocalFolderSupported()) {
    return await (window as any).electronAPI.openLocalFolder(cfg.folderPath);
  }
  return { success: false, error: '仅桌面客户端支持直接打开系统文件夹' };
}
