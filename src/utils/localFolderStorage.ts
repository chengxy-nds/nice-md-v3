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
  assetsDir?: string;
  autoSave: boolean;
  lastSavedAt: number;
  userDisabled?: boolean;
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

// In-memory handle & blob URL cache for browser File System Access API sessions
let browserDirHandle: any = null;
const localAssetBlobCache = new Map<string, string>();
const IDB_NAME = 'easymd_local_folder_handles';
const IDB_STORE = 'handles';
const IDB_KEY = 'active_root';

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistBrowserDirHandle(handle: any): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
  } catch {
    // ignore IDB errors
  }
}

async function clearPersistedBrowserDirHandle(): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(IDB_KEY);
  } catch {
    // ignore IDB errors
  }
}

export async function restorePersistedLocalFolderHandle(): Promise<boolean> {
  if (browserDirHandle) return true;
  if (!isBrowserLocalFolderSupported()) return false;
  const db = await openHandleDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = async () => {
        const handle = req.result;
        if (!handle) return resolve(false);
        try {
          if (typeof handle.queryPermission === 'function') {
            const perm = await handle.queryPermission({ mode: 'readwrite' });
            if (perm !== 'granted') return resolve(false);
          }
          browserDirHandle = handle;
          resolve(true);
        } catch {
          resolve(false);
        }
      };
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function revokeAllLocalAssetUrls(): void {
  for (const url of localAssetBlobCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revoke errors
    }
  }
  localAssetBlobCache.clear();
}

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
    assetsDir: '',
    autoSave: true,
    lastSavedAt: 0,
    userDisabled: false,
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
      assetsDir: typeof parsed?.assetsDir === 'string' ? parsed.assetsDir : '',
      autoSave: parsed?.autoSave !== false,
      lastSavedAt: Number(parsed?.lastSavedAt) || 0,
      userDisabled: Boolean(parsed?.userDisabled),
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
  revokeAllLocalAssetUrls();
  void clearPersistedBrowserDirHandle();
  return saveLocalFolderConfig({
    enabled: false,
    folderPath: '',
    folderName: '',
    lastSavedAt: 0,
    userDisabled: true,
  });
}

/**
 * Pure helper: checks whether an absolute path looks like a local filesystem path
 * (POSIX `/...` or Windows `C:\...` / `C:/...`).
 */
export function isAbsoluteLocalPath(value: string): boolean {
  const s = String(value || '').trim();
  return s.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(s);
}

/**
 * Pure helper: if `targetPath` is inside `rootPath`, returns the clean relative
 * subdir (e.g. `images` or `media/imgs`). Returns `null` if outside root.
 */
export function resolveRelativeSubdirIfInside(rootPath: string, targetPath: string): string | null {
  const root = String(rootPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  const target = String(targetPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (!root || !target) return null;
  const rootLower = root.toLowerCase();
  const targetLower = target.toLowerCase();
  if (targetLower === rootLower) return '';
  if (!targetLower.startsWith(`${rootLower}/`)) return null;
  return target.slice(root.length + 1);
}

/**
 * Ensures the Electron desktop client has a sensible default local storage folder
 * (`<Documents>/EasyMD`) on first launch without overriding an explicit user choice.
 */
export async function ensureDefaultDesktopLocalFolder(): Promise<LocalFolderConfig> {
  const current = getLocalFolderConfig();
  if (!isDesktopLocalFolderSupported()) return current;
  if (current.enabled && current.folderPath) return current;
  if (current.userDisabled) return current;

  const getter = (window as any).electronAPI?.getDefaultLocalFolder;
  if (typeof getter !== 'function') return current;

  try {
    const res = await getter();
    const defaultPath = typeof res?.path === 'string' ? res.path.trim() : '';
    if (!defaultPath) return current;
    return saveLocalFolderConfig({
      enabled: true,
      folderPath: defaultPath,
      folderName: extractBaseFolderName(defaultPath) || 'EasyMD',
      autoSave: true,
      userDisabled: false,
    });
  } catch {
    return current;
  }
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
      userDisabled: false,
    });
    return { canceled: false, config: cfg };
  }

  if (isBrowserLocalFolderSupported()) {
    try {
      const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      browserDirHandle = handle;
      revokeAllLocalAssetUrls();
      void persistBrowserDirHandle(handle);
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

export async function openConfiguredLocalFolder(customPath?: string): Promise<{ success: boolean; error?: string }> {
  const target = typeof customPath === 'string' && customPath.trim()
    ? customPath.trim()
    : getLocalFolderConfig().folderPath;
  if (!target) return { success: false, error: '尚未选择本地文件夹' };
  if (isDesktopLocalFolderSupported()) {
    return await (window as any).electronAPI.openLocalFolder(target);
  }
  return { success: false, error: '仅桌面客户端支持直接打开系统文件夹' };
}

/**
 * Lets desktop users choose a dedicated local image directory.
 * If inside the active workspace folder, stores a clean relative subdir name.
 */
export async function pickLocalAssetsFolder(): Promise<{
  canceled: boolean;
  config: LocalFolderConfig;
  error?: string;
}> {
  const current = getLocalFolderConfig();
  if (!isDesktopLocalFolderSupported()) {
    return {
      canceled: true,
      config: current,
      error: '自定义本地图床目录仅支持桌面客户端',
    };
  }
  const res = await (window as any).electronAPI.pickLocalFolder({
    title: '选择本地图床目录',
  });
  if (!res || res.canceled || !res.path) {
    return { canceled: true, config: current };
  }
  const insideRel = current.folderPath
    ? resolveRelativeSubdirIfInside(current.folderPath, res.path)
    : null;
  const assetsDir = insideRel !== null ? (insideRel || 'assets') : res.path;
  const cfg = saveLocalFolderConfig({ assetsDir });
  return { canceled: false, config: cfg };
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
};

/**
 * Pure predicate: checks whether an image src is a local relative file path
 * (e.g. `./assets/foo.png`, `assets/foo.png`, `../assets/foo.png`).
 */
export function isRelativeLocalImagePath(src: string): boolean {
  const value = String(src || '').trim();
  if (!value) return false;
  if (/^(?:https?:|data:|blob:|mailto:|tel:|#|\/\/)/i.test(value)) return false;
  if (value.startsWith('/')) return false;
  return /^(?:\.{1,2}\/|[^:\s]+\/)/.test(value) || /\.(?:png|jpe?g|webp|gif|svg|bmp|avif)(?:[?#].*)?$/i.test(value);
}

/**
 * Normalizes a relative asset path cleanly and blocks escaping above root.
 */
export function normalizeLocalAssetPath(rawPath: string): string {
  const stripped = String(rawPath || '').trim().split(/[?#]/)[0].replace(/\\/g, '/');
  const rawSegments = stripped.split('/');
  const out: string[] = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (out.length > 0) out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join('/');
}

/**
 * Pure planner: generates a collision-free relative `./assets/<name>.<ext>` path
 * for a dropped or pasted image.
 */
export function buildLocalImageAssetPath(
  docRelativeDir: string,
  originalName: string,
  mimeType = 'image/png',
  existingNames: Set<string> = new Set(),
  customAssetsDir = ''
): { relativePath: string; markdownPath: string; fileName: string; externalDir?: string } {
  const safeDir = normalizeLocalAssetPath(docRelativeDir);
  const rawBase = String(originalName || '').replace(/\.[^.]+$/, '');
  const extFromName = (String(originalName || '').match(/\.([a-zA-Z0-9]{2,5})$/) || [])[1]?.toLowerCase();
  const ext = extFromName || MIME_EXT_MAP[String(mimeType || '').toLowerCase()] || 'png';
  const cleanBase =
    rawBase
      .replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `image-${Date.now().toString(36)}`;

  let fileName = `${cleanBase}.${ext}`;
  let suffix = 2;
  const lowerExisting = new Set(Array.from(existingNames, (n) => n.toLowerCase()));
  while (lowerExisting.has(fileName.toLowerCase())) {
    fileName = `${cleanBase}-${suffix}.${ext}`;
    suffix++;
  }

  const trimmedAssets = String(customAssetsDir || '').trim();
  if (trimmedAssets && isAbsoluteLocalPath(trimmedAssets)) {
    return {
      relativePath: fileName,
      markdownPath: `./assets/${fileName}`,
      fileName,
      externalDir: trimmedAssets,
    };
  }

  const subdir = normalizeLocalAssetPath(trimmedAssets) || 'assets';
  const relativePath = safeDir ? `${safeDir}/${subdir}/${fileName}` : `${subdir}/${fileName}`;
  return {
    relativePath,
    markdownPath: `./${subdir}/${fileName}`,
    fileName,
  };
}

function guessImageMimeFromPath(filePath: string): string {
  const ext = (String(filePath || '').match(/\.([a-zA-Z0-9]{2,5})(?:[?#].*)?$/) || [])[1]?.toLowerCase() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'avif') return 'image/avif';
  return 'image/png';
}

function cacheAssetBlobUrl(key: string, blob: Blob): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  const existingUrl = localAssetBlobCache.get(key);
  if (existingUrl) {
    try {
      URL.revokeObjectURL(existingUrl);
    } catch {
      // ignore
    }
  }
  const url = URL.createObjectURL(blob);
  localAssetBlobCache.set(key, url);
  return url;
}

/**
 * Writes a binary image file into the active local folder session (or configured external assetsDir on desktop).
 */
export async function writeLocalAssetFile(
  relativePath: string,
  blob: Blob,
  externalDir?: string
): Promise<{ success: boolean; relativePath?: string; error?: string }> {
  const normalized = normalizeLocalAssetPath(relativePath);
  if (!normalized) return { success: false, error: '无效的资源路径' };

  if (isDesktopLocalFolderSupported() && (window as any).electronAPI?.writeLocalBinaryFile) {
    const cfg = getLocalFolderConfig();
    const targetFolder = externalDir && isAbsoluteLocalPath(externalDir)
      ? externalDir
      : cfg.folderPath;
    if (!targetFolder) return { success: false, error: '请先选择本地文件夹' };
    try {
      const arrayBuf = await blob.arrayBuffer();
      const res = await (window as any).electronAPI.writeLocalBinaryFile({
        folderPath: targetFolder,
        relativePath: normalized,
        bytes: new Uint8Array(arrayBuf),
      });
      if (res?.success) {
        const cacheKey = externalDir ? `ext:${normalized}` : normalized;
        cacheAssetBlobUrl(cacheKey, blob);
        return { success: true, relativePath: normalized };
      }
      return { success: false, error: res?.error || '写入本地图片失败' };
    } catch (err: any) {
      return { success: false, error: err?.message || '写入本地图片失败' };
    }
  }

  if (browserDirHandle) {
    try {
      const parts = normalized.split('/').filter(Boolean);
      const fileName = parts.pop();
      if (!fileName) return { success: false, error: '无效文件名' };
      let dir = browserDirHandle;
      for (const segment of parts) {
        dir = await dir.getDirectoryHandle(segment, { create: true });
      }
      const fileHandle = await dir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();

      cacheAssetBlobUrl(normalized, blob);
      return { success: true, relativePath: normalized };
    } catch (err: any) {
      return { success: false, error: err?.message || '写入本地图片失败' };
    }
  }

  return { success: false, error: '当前未连接本地文件夹' };
}

/**
 * Resolves a relative image path (e.g. `./assets/cover.png`) to a cached `blob:` URL
 * inside the active Electron or browser local folder session.
 */
export async function resolveLocalAssetBlobUrl(
  rawPath: string,
  docRelativeDir = ''
): Promise<string | null> {
  if (!isRelativeLocalImagePath(rawPath)) return null;
  const candidate = docRelativeDir
    ? normalizeLocalAssetPath(`${docRelativeDir}/${rawPath}`)
    : normalizeLocalAssetPath(rawPath);
  const rootFallback = normalizeLocalAssetPath(rawPath);
  const fileNameOnly = rootFallback.split('/').pop() || rootFallback;
  const extKey = `ext:${fileNameOnly}`;

  if (localAssetBlobCache.has(candidate)) {
    return localAssetBlobCache.get(candidate) || null;
  }
  if (localAssetBlobCache.has(rootFallback)) {
    return localAssetBlobCache.get(rootFallback) || null;
  }
  if (localAssetBlobCache.has(extKey)) {
    return localAssetBlobCache.get(extKey) || null;
  }

  if (isDesktopLocalFolderSupported() && (window as any).electronAPI?.readLocalBinaryFile) {
    const cfg = getLocalFolderConfig();
    const tryDesktopRead = async (folderPath: string, rel: string, cacheKey: string): Promise<string | null> => {
      if (!folderPath || !rel) return null;
      try {
        const res = await (window as any).electronAPI.readLocalBinaryFile({
          folderPath,
          relativePath: rel,
        });
        if (!res?.success || !res.bytes) return null;
        const blob = new Blob([res.bytes], { type: guessImageMimeFromPath(rel) });
        return cacheAssetBlobUrl(cacheKey, blob);
      } catch {
        return null;
      }
    };

    if (cfg.folderPath) {
      const hit = await tryDesktopRead(cfg.folderPath, candidate, candidate);
      if (hit) return hit;
      if (candidate !== rootFallback) {
        const fallbackHit = await tryDesktopRead(cfg.folderPath, rootFallback, rootFallback);
        if (fallbackHit) return fallbackHit;
      }
    }
    if (cfg.assetsDir && isAbsoluteLocalPath(cfg.assetsDir)) {
      const extHit = await tryDesktopRead(cfg.assetsDir, fileNameOnly, extKey);
      if (extHit) return extHit;
    }
    return null;
  }

  if (!browserDirHandle) return null;

  const tryRead = async (rel: string): Promise<string | null> => {
    const parts = rel.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return null;
    try {
      let dir = browserDirHandle;
      for (const segment of parts) {
        dir = await dir.getDirectoryHandle(segment);
      }
      const fileHandle = await dir.getFileHandle(fileName);
      const file = await fileHandle.getFile();
      return cacheAssetBlobUrl(rel, file);
    } catch {
      return null;
    }
  };

  return (await tryRead(candidate)) || (candidate !== rootFallback ? await tryRead(rootFallback) : null);
}


