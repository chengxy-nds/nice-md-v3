const SUPPORTED_MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdown', 'mkd', 'txt']);
const MAX_DROPPED_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isSupportedMarkdownFileName(fileName = '') {
  if (!fileName || typeof fileName !== 'string') return false;
  const trimmed = fileName.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return false;
  const ext = trimmed.slice(dotIdx + 1).toLowerCase();
  return SUPPORTED_MARKDOWN_EXTENSIONS.has(ext);
}

export function hasExternalFilesInDataTransfer(dataTransfer) {
  if (!dataTransfer) return false;
  const types = Array.from(dataTransfer.types || []);
  if (types.includes('application/nicemd-doc') || types.includes('application/nicemd-group')) {
    return false;
  }
  if (types.includes('Files')) return true;
  return Boolean(dataTransfer.files && dataTransfer.files.length > 0);
}

export function stripMarkdownExtension(fileName = '') {
  if (!fileName || typeof fileName !== 'string') return '';
  return fileName.trim().replace(/\.(?:md|markdown|mdown|mkd|txt)$/i, '').trim();
}

export function extractTitleFromMarkdownContent(content = '') {
  if (!content || typeof content !== 'string') return '';
  const text = content.replace(/^\uFEFF/, '');
  const fmMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fmMatch) {
    const titleLine = fmMatch[1].match(/^title\s*:\s*(.+)$/m);
    if (titleLine) {
      const cleaned = titleLine[1].trim().replace(/^['"]|['"]$/g, '').trim();
      if (cleaned) return cleaned;
    }
  }
  const h1Match = text.match(/^#\s+(.+)$/m);
  if (h1Match) {
    const cleaned = h1Match[1].trim().replace(/\s+#+$/, '').trim();
    if (cleaned) return cleaned;
  }
  return '';
}

export function deriveDocTitleFromMarkdownFile(fileName = '', content = '') {
  const fromName = stripMarkdownExtension(fileName);
  if (fromName) return fromName;
  const fromContent = extractTitleFromMarkdownContent(content);
  if (fromContent) return fromContent;
  return '导入文档';
}

export function normalizeDroppedMarkdownText(raw = '') {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n');
}

export function filterDroppedMarkdownFiles(fileList) {
  const all = Array.from(fileList || []);
  const accepted = [];
  const rejected = [];
  const oversized = [];

  for (const file of all) {
    if (!file || typeof file.name !== 'string') continue;
    if (!isSupportedMarkdownFileName(file.name)) {
      rejected.push(file);
      continue;
    }
    if (typeof file.size === 'number' && file.size > MAX_DROPPED_FILE_BYTES) {
      oversized.push(file);
      continue;
    }
    accepted.push(file);
  }

  return { accepted, rejected, oversized };
}

async function readSingleFileAsText(file) {
  if (typeof file?.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
    reader.readAsText(file, 'utf-8');
  });
}

export async function readDroppedMarkdownFiles(fileList) {
  const { accepted, rejected, oversized } = filterDroppedMarkdownFiles(fileList);
  const imported = [];
  const failed = [];

  for (const file of accepted) {
    try {
      const raw = await readSingleFileAsText(file);
      const content = normalizeDroppedMarkdownText(raw);
      const title = deriveDocTitleFromMarkdownFile(file.name, content);
      imported.push({
        title,
        content,
        fileName: file.name,
      });
    } catch {
      failed.push(file.name);
    }
  }

  return {
    imported,
    rejectedNames: rejected.map((f) => f.name),
    oversizedNames: oversized.map((f) => f.name),
    failedNames: failed,
  };
}
