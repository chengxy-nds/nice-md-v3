<script setup>
import { ref, reactive, watch, onMounted, onUnmounted, computed, nextTick } from 'vue';
import {
  X,
  Settings,
  Save,
  Plus,
  Minus,
  Trash2,
  RotateCcw,
  Info,
  Sliders,
  Globe,
  Code,
  Copy,
  Volume2,
  VolumeX,
  Type,
  Eye,
  EyeOff,
  Wifi,
  UploadCloud,
  Cloud,
  RefreshCw,
  AlertCircle,
  FolderDown,
  FolderUp,
  Check,
  ChevronDown,
  Lock,
  Monitor,
  Sun,
  Moon,
  FolderOpen,
  HardDrive,
  ExternalLink,
  ScanSearch,
  Download,
  Upload,
  KeyRound
} from '@lucide/vue';
import {
  APPEARANCE_MODE_OPTIONS,
  APPEARANCE_MODE_UPDATED_EVENT,
  DEFAULT_APPEARANCE_MODE,
  DARK_THEME_STYLE_OPTIONS,
  DEFAULT_DARK_THEME_STYLE,
  getSystemPrefersDark,
  resolveEffectiveColorMode,
  loadAppearanceMode,
  loadDarkThemeStyle,
  applyAppearanceMode,
  applyAppearanceModeWithTransition,
  applyDarkThemeStyle
} from '../utils/appearanceMode';
import {
  DEFAULT_ZHUQUE_ENDPOINT,
  ZHUQUE_CONFIG_UPDATED_EVENT,
  loadZhuqueConfig,
  saveZhuqueConfig,
  isZhuqueReady,
  checkZhuqueProxyStatus,
  requestZhuqueDetect
} from '../utils/zhuqueDetect';
import { showConfirm } from '../utils/confirmDialog';
import { soundEngine } from '../utils/synthAudio';
import {
  EDITOR_FONT_OPTIONS,
  EDITOR_FONT_SIZE_STORAGE_KEY,
  EDITOR_FONT_FAMILY_STORAGE_KEY,
  EDITOR_SYNC_SCROLL_STORAGE_KEY,
  EDITOR_SETTINGS_UPDATED_EVENT,
  DEFAULT_EDITOR_FONT_SIZE,
  DEFAULT_EDITOR_FONT_SIZE_NUM,
  DEFAULT_EDITOR_FONT_FAMILY_KEY,
  MIN_EDITOR_FONT_SIZE,
  MAX_EDITOR_FONT_SIZE,
  formatEditorFontSizeNumber,
  normalizeEditorFontSize,
  ensureEditorFontLoaded,
  loadEditorPreferences,
  loadSyncScrollPreference
} from '../utils/editorPreferences';
import {
  getStorageConfig,
  saveStorageConfig,
  hasCustomStorageConfig,
  hasStorageProviderConfig,
  checkServerDefaultOssAvailable,
  getServerDefaultOssStatus
} from '../utils/fileStorage';
import {
  STORAGE_PROVIDERS,
  STORAGE_FIELD_DEFINITIONS,
  validateStorageField,
  validateStorageProviderConfig,
  getSettingsTabGliderIndex
} from '../utils/storageValidation';
import { formatUploadCompressionSuffix } from '../utils/workspaceCompression';
import ProviderIcon from './ProviderIcon.vue';
import {
  getActiveCloudProvider,
  setActiveCloudProvider,
  isCloudSyncEnabled,
  disableAllCloudSync,
  recordCloudConnectionVerified,
  markCloudConnectionFailed,
  clearCloudConnectionVerified,
  realtimeSyncCustomPlatform,
  realtimeDeleteCustomPlatform
} from '../utils/cloudSync';
import {
  getTidbConfig,
  saveTidbConfig,
  testTidbConnection,
  pushAllToTidb,
  pullFromTidb,
  syncTidbBidirectional
} from '../utils/tidbStorage';
import {
  getNeonConfig,
  saveNeonConfig,
  testNeonConnection,
  pushAllToNeon,
  pullFromNeon,
  syncNeonBidirectional
} from '../utils/neonStorage';
import {
  getGithubConfig,
  saveGithubConfig,
  hasGithubCredentials,
  testGithubConnection,
  pushAllToGithub,
  pullFromGithub,
  syncGithubBidirectional,
  squashGithubHistory,
  clearGithubSyncCache
} from '../utils/githubStorage';
import {
  GITHUB_AUTO_SYNC_INTERVAL_OPTIONS,
  DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS,
  normalizeGithubDebounceMs
} from '../utils/githubSyncOptimization';
import {
  getOssSyncConfig,
  saveOssSyncConfig,
  hasOssSyncCredentials,
  testOssSyncConnection,
  pushAllToOss,
  pullFromOss,
  syncOssBidirectional
} from '../utils/ossSyncStorage';
import {
  EXTRA_OBJECT_STORAGE_PROVIDERS,
  getObjectStorageSyncConfig,
  saveObjectStorageSyncConfig,
  hasObjectStorageSyncCredentials,
  testObjectStorageSyncConnection,
  pushAllToObjectStorage,
  pullFromObjectStorage,
  syncObjectStorageBidirectional
} from '../utils/objectStorageSync';
import {
  ALL_CLOUD_PROVIDER_IDS,
  CLOUD_SYNC_PROVIDER_GROUPS,
  CLOUD_SYNC_PROVIDERS,
  validateCloudField,
  validateCloudProviderConfig,
  hasAnyCloudProviderInput,
  hasReusableImageHostConfig,
  mapImageHostToCloudConfig
} from '../utils/cloudSyncSchema';
import { loadDocuments, saveDocuments, loadGroups, saveGroups } from '../utils/docStorage';
import {
  unlockSecureCredentials,
  prepareSecureSave,
  getCredentialSecurityStatus,
  migrateLegacySecrets,
  clearSecureSecret
} from '../utils/secureCredentials';
import {
  buildMigrationPayload,
  summarizeMigrationPayload,
  encodeCredentialMigrationKey,
  decodeCredentialMigrationKey
} from '../utils/credentialMigrationKey';
import { writeTextToClipboard } from '../utils/clipboard';
import { getAllDocSnapshots, saveAllDocSnapshots } from '../utils/docHistory';
import { loadCustomThemes, saveCustomThemes, mergeCustomThemes } from '../utils/themePresets';
import {
  CUSTOM_PLATFORMS_UPDATED_EVENT,
  isCustomPlatform,
  createDefaultCustomPlatform,
  loadCustomPlatforms,
  saveCustomPlatforms,
  mergeCustomPlatforms,
  mergeWithBuiltInPlatforms
} from '../utils/customPlatforms';
import { flushDesktopConfigBackup } from '../utils/desktopConfigBackup';
import {
  isDesktopLocalFolderSupported,
  isLocalFolderSupported,
  isAbsoluteLocalPath,
  getLocalFolderConfig,
  saveLocalFolderConfig,
  clearLocalFolderConfig,
  pickLocalStorageFolder,
  pickLocalAssetsFolder,
  syncWorkspaceToLocalFolder,
  loadWorkspaceFromLocalFolder,
  openConfiguredLocalFolder
} from '../utils/localFolderStorage';

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  initialTab: {
    type: String,
    default: ''
  },
  updateInfo: {
    type: Object,
    default: () => ({
      status: 'idle',
      hasUpdate: false,
      checking: false,
      currentVersion: '',
      latestVersion: '',
      result: null
    })
  }
});

const emit = defineEmits(['close', 'sync-complete', 'toast', 'check-update', 'open-update']);

function notifyToast(msg, type = '') {
  if (!msg) return;
  emit('toast', msg, type);
}

// Default fallback config in case extension is disconnected
const defaultFallbackConfig = [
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
    matchHosts: ['zhuanlan.zhihu.com'],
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
    matchHosts: ['editor.csdn.net'],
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
    selectors: {
      title: '.editor-title input, [placeholder*="文章标题"], #title-input',
      editor: '.ProseMirror, [contenteditable="true"], .ueditor-content',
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
    id: 'eastmoney',
    name: '东方财富',
    color: '#f59e0b',
    writeUrl: 'https://mp.eastmoney.com/collect/pc_article/index.html#/',
    matchHosts: ['mp.eastmoney.com'],
    selectors: {
      title: '.title_area input[placeholder*="标题"], input[placeholder="标题(1-64字)"], .title_area input, [placeholder*="标题"], .title-input',
      editor: '#editorAreaID .ProseMirror[contenteditable="true"], .editor_area .ProseMirror[contenteditable="true"], #editorAreaID [contenteditable="true"], .ProseMirror[contenteditable="true"], [contenteditable="true"]',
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
    selectors: {
      title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], .title-input input, .title-input textarea, .title-input, [placeholder*="请输入标题"], [data-placeholder*="标题"]',
      editor: '.ProseMirror[contenteditable="true"], .ql-editor[contenteditable="true"], .w-e-text-container [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [contenteditable="true"], .editor',
      format: 'text/html'
    }
  },
  {
    id: 'yuque',
    name: '语雀',
    color: '#00b96b',
    writeUrl: 'https://www.yuque.com/dashboard',
    matchHosts: ['yuque.com'],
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
    writeUrl: 'https://www.douban.com/note/create',
    matchHosts: ['douban.com'],
    selectors: {
      title: '#note_title, [placeholder*="题目"], input',
      editor: '#note_text, textarea',
      format: 'text/plain'
    }
  },
  {
    id: 'segmentfault',
    name: '思否',
    color: '#009a61',
    writeUrl: 'https://segmentfault.com/write',
    matchHosts: ['segmentfault.com'],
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
    matchHosts: ['weibo.com', 'card.weibo.com'],
    selectors: {
      title: '.title-input, [placeholder*="标题"], input',
      editor: '.editor-content, [contenteditable="true"], textarea',
      format: 'text/html'
    }
  },
  {
    id: 'xueqiu',
    name: '雪球',
    color: '#3b82f6',
    writeUrl: 'https://mp.xueqiu.com/writeV2',
    matchHosts: ['xueqiu.com', 'mp.xueqiu.com'],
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
    selectors: {
      title: '#post_title, [placeholder*="标题"], input',
      editor: '[contenteditable="true"], textarea',
      format: 'text/html'
    }
  },
  {
    id: 'zip-download',
    name: 'Markdown 压缩包',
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

const isExtensionConnected = ref(false);
const builtInPlatforms = ref(JSON.parse(JSON.stringify(defaultFallbackConfig)));
const customPlatforms = ref(loadCustomPlatforms());
const saveStatus = ref(''); // '', 'saving', 'success', 'error'

// ── File Storage (图床) state ──
const storageConfig = ref(getStorageConfig());
const storageProviders = STORAGE_PROVIDERS;
const storageFieldDefinitions = STORAGE_FIELD_DEFINITIONS;
const serverOssStatus = ref(getServerDefaultOssStatus() || { hasDefault: false, bucket: '', endpoint: '', domain: '' });
const activeStorageProviderConfig = computed(() => {
  const providerId = storageConfig.value.platform || 'aliyun-oss';
  if (providerId === 'aliyun-oss') return storageConfig.value;
  const providers = storageConfig.value.providers || (storageConfig.value.providers = {});
  return providers[providerId] || (providers[providerId] = {});
});
const activeStorageFields = computed(() => storageFieldDefinitions[storageConfig.value.platform] || storageFieldDefinitions['aliyun-oss']);
const activeProviderMeta = computed(() => storageProviders.find(provider => provider.id === storageConfig.value.platform) || storageProviders[0]);
const isCustomOssConfigured = computed(() => storageConfig.value.platform === 'aliyun-oss' && hasCustomStorageConfig(storageConfig.value));
const activeProviderConfigured = computed(() => hasStorageProviderConfig(storageConfig.value));
const canAutoUpload = computed(() => activeProviderConfigured.value || (storageConfig.value.platform === 'aliyun-oss' && serverOssStatus.value.hasDefault));
const activeProviderNote = computed(() => ({
  'aliyun-oss': '必填：AccessKey ID、AccessKey Secret、Bucket、Endpoint。访问域名和存储路径可选；请为 Bucket 配置浏览器跨域规则。',
  'tencent-cos': 'Bucket 名称需包含 APPID（bucket-appid 格式）；请在 COS 控制台配置跨域规则并限制密钥权限。',
  'qiniu-kodo': '请配置存储区域和已绑定的公开域名，并在空间设置中允许当前站点跨域上传。',
  'upyun-uss': '使用操作员上传权限；请在服务或绑定域名上允许当前站点跨域请求。',
  'huawei-obs': 'Endpoint 填写桶所在区域的 OBS 域名；请配置桶跨域规则和公开读取方式。',
  github: '每张图片会在指定仓库创建一次提交。建议使用仅有 Contents 写入权限的 Fine-grained Token 和公开仓库。',
  'custom-s3': '请填写 S3 API Endpoint 和 Region，并在桶上配置允许 PUT 的跨域规则及图片公开读取。',
}[storageConfig.value.platform] || '请填写当前平台的上传配置信息。'));
const autoUploadEnabled = computed(() => canAutoUpload.value && storageConfig.value.enableStorage !== false);
const storageTestResult = ref(''); // '', 'testing', 'success', 'error'
const storageTestMsg = ref('');
const storageFieldErrors = ref({});
const storageValidationBanner = ref('');
const showSecretKey = ref(false);

function clearStorageValidationState() {
  storageFieldErrors.value = {};
  storageValidationBanner.value = '';
}

function setStorageProvider(providerId) {
  storageConfig.value.platform = providerId;
  storageTestResult.value = '';
  storageTestMsg.value = '';
  clearStorageValidationState();
  showSecretKey.value = false;
}

function handleStorageFieldInput(field) {
  const value = activeStorageProviderConfig.value?.[field.key];
  if (storageFieldErrors.value[field.key]) {
    const err = validateStorageField(field, value);
    const nextErrors = { ...storageFieldErrors.value };
    if (err) {
      nextErrors[field.key] = err;
    } else {
      delete nextErrors[field.key];
    }
    storageFieldErrors.value = nextErrors;
    if (Object.keys(nextErrors).length === 0) {
      storageValidationBanner.value = '';
      if (storageTestResult.value === 'error') {
        storageTestResult.value = '';
        storageTestMsg.value = '';
      }
    } else {
      const summary = validateStorageProviderConfig(
        storageConfig.value.platform,
        activeStorageProviderConfig.value
      );
      storageValidationBanner.value = summary.summaryMessage;
      if (storageTestResult.value === 'error') {
        storageTestMsg.value = summary.summaryMessage;
      }
    }
  } else if (storageTestResult.value === 'error' || storageTestResult.value === 'success') {
    storageTestResult.value = '';
    storageTestMsg.value = '';
  }
}

function loadStorageConfig() {
  storageConfig.value = getStorageConfig();
  clearStorageValidationState();
  checkServerDefaultOssAvailable().then(status => {
    if (status) serverOssStatus.value = status;
  }).catch(() => {});
}

async function handleTestConnection() {
  const platform = storageConfig.value.platform || 'aliyun-oss';
  const validation = validateStorageProviderConfig(platform, activeStorageProviderConfig.value);
  if (!validation.valid) {
    storageFieldErrors.value = { ...validation.fieldErrors };
    storageValidationBanner.value = validation.summaryMessage;
    storageTestResult.value = 'error';
    storageTestMsg.value = validation.summaryMessage;
    notifyToast(validation.summaryMessage, 'warning');
    if (validation.firstErrorKey) {
      nextTick(() => {
        const el = document.getElementById(`storage-field-${platform}-${validation.firstErrorKey}`);
        if (el) {
          el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
          el.focus?.();
        }
      });
    }
    return;
  }

  clearStorageValidationState();
  storageTestResult.value = 'testing';
  storageTestMsg.value = '';
  try {
    const { testOSSConnection } = await import('../utils/fileStorage');
    await testOSSConnection({ ...storageConfig.value }, { allowServerDefaultFallback: false });
    storageTestResult.value = 'success';
    storageTestMsg.value = platform === 'github'
      ? '仓库可访问；实际上传还需要 Contents 写入权限。'
      : `${activeProviderMeta.value.name} 连接成功。`;
    soundEngine.playChime();
    notifyToast(`${activeProviderMeta.value.name} 连接正常`, 'success');
  } catch (err) {
    storageTestResult.value = 'error';
    storageTestMsg.value = '连接失败: ' + err.message;
    notifyToast(`${activeProviderMeta.value.name} 连接失败`, 'error');
  }
}

function handleToggleAutoUpload(event) {
  if (!canAutoUpload.value) return;
  soundEngine.playClick();
  const checked = event.target.checked;
  storageConfig.value.enableStorage = checked;
  saveStorageConfig({ ...storageConfig.value });
  notifyToast(checked ? '已开启图片自动上传' : '已关闭图片自动上传', checked ? 'success' : 'warning');
}

// ── Unified 9-Channel Cloud Sync State & Validation ──
const cloudProvider = ref(getActiveCloudProvider());
const activeCloudProvider = ref(getActiveCloudProvider());
const isCloudSyncActive = ref(isCloudSyncEnabled());
let isLoadingCloudConfigs = false;

const cloudConfigs = reactive({
  tidb: getTidbConfig(),
  neon: getNeonConfig(),
  github: getGithubConfig(),
  oss: getOssSyncConfig(),
  cos: getObjectStorageSyncConfig('cos'),
  qiniu: getObjectStorageSyncConfig('qiniu'),
  upyun: getObjectStorageSyncConfig('upyun'),
  obs: getObjectStorageSyncConfig('obs'),
  s3: getObjectStorageSyncConfig('s3'),
});

const cloudUiState = reactive(
  Object.fromEntries(
    ALL_CLOUD_PROVIDER_IDS.map((id) => [
      id,
      { testResult: '', testMsg: '', syncResult: '', syncMsg: '', info: null },
    ])
  )
);

const cloudFieldErrors = ref({});
const cloudValidationBanner = ref('');
const cloudSecretVisible = ref({});

const CLOUD_PROVIDER_OPS = {
  tidb: {
    loadConfig: () => getTidbConfig(),
    saveConfig: (cfg) => saveTidbConfig(cfg),
    hasCredentials: (cfg) => Boolean(String(cfg?.connectionString || '').trim()),
    getCredentialArg: (cfg) => cfg.connectionString,
    testFn: (arg) => testTidbConnection(arg),
    pushFn: pushAllToTidb,
    pullFn: pullFromTidb,
    syncFn: syncTidbBidirectional,
  },
  neon: {
    loadConfig: () => getNeonConfig(),
    saveConfig: (cfg) => saveNeonConfig(cfg),
    hasCredentials: (cfg) => Boolean(String(cfg?.connectionString || '').trim()),
    getCredentialArg: (cfg) => cfg.connectionString,
    testFn: (arg) => testNeonConnection(arg),
    pushFn: pushAllToNeon,
    pullFn: pullFromNeon,
    syncFn: syncNeonBidirectional,
  },
  github: {
    loadConfig: () => getGithubConfig(),
    saveConfig: (cfg) => saveGithubConfig(cfg),
    hasCredentials: (cfg) => hasGithubCredentials(cfg),
    getCredentialArg: (cfg) => ({ ...cfg }),
    testFn: (arg) => testGithubConnection(arg),
    pushFn: pushAllToGithub,
    pullFn: pullFromGithub,
    syncFn: syncGithubBidirectional,
  },
  oss: {
    loadConfig: () => getOssSyncConfig(),
    saveConfig: (cfg) => saveOssSyncConfig(cfg),
    hasCredentials: (cfg) => hasOssSyncCredentials(cfg),
    getCredentialArg: (cfg) => ({ ...cfg }),
    testFn: (arg) => testOssSyncConnection(arg),
    pushFn: pushAllToOss,
    pullFn: pullFromOss,
    syncFn: syncOssBidirectional,
  },
  ...Object.fromEntries(
    EXTRA_OBJECT_STORAGE_PROVIDERS.map((id) => [
      id,
      {
        loadConfig: () => getObjectStorageSyncConfig(id),
        saveConfig: (cfg) => saveObjectStorageSyncConfig(id, cfg),
        hasCredentials: (cfg) => hasObjectStorageSyncCredentials(id, cfg),
        getCredentialArg: (cfg) => ({ ...cfg }),
        testFn: (arg) => testObjectStorageSyncConnection(id, arg),
        pushFn: (arg, docs, groups, histories, themes, platforms) =>
          pushAllToObjectStorage(id, arg, docs, groups, histories, themes, platforms),
        pullFn: (arg) => pullFromObjectStorage(id, arg),
        syncFn: (arg, docs, groups, histories, themes, platforms) =>
          syncObjectStorageBidirectional(id, arg, docs, groups, histories, themes, platforms),
      },
    ])
  ),
};

function loadAllCloudConfigs() {
  isLoadingCloudConfigs = true;
  try {
    for (const id of ALL_CLOUD_PROVIDER_IDS) {
      cloudConfigs[id] = CLOUD_PROVIDER_OPS[id].loadConfig();
    }
  } finally {
    isLoadingCloudConfigs = false;
  }
}

function resetCloudTransientUi() {
  for (const id of ALL_CLOUD_PROVIDER_IDS) {
    cloudUiState[id].testResult = '';
    cloudUiState[id].testMsg = '';
    cloudUiState[id].syncResult = '';
    cloudUiState[id].syncMsg = '';
    cloudUiState[id].info = null;
  }
  cloudFieldErrors.value = {};
  cloudValidationBanner.value = '';
  cloudSecretVisible.value = {};
}

function refreshCloudState() {
  activeCloudProvider.value = getActiveCloudProvider();
  isCloudSyncActive.value = isCloudSyncEnabled();
}

function isProviderSyncActive(providerId) {
  const cfg = cloudConfigs[providerId];
  const ops = CLOUD_PROVIDER_OPS[providerId];
  return Boolean(
    isCloudSyncActive.value &&
    activeCloudProvider.value === providerId &&
    cfg?.enabled &&
    ops?.hasCredentials(cfg)
  );
}

function isProviderConfigured(providerId) {
  return Boolean(CLOUD_PROVIDER_OPS[providerId]?.hasCredentials(cloudConfigs[providerId]));
}

const currentCloudMeta = computed(() => CLOUD_SYNC_PROVIDERS[cloudProvider.value] || CLOUD_SYNC_PROVIDERS.tidb);
const currentCloudConfig = computed(() => cloudConfigs[cloudProvider.value]);
const currentCloudUi = computed(() => cloudUiState[cloudProvider.value]);
const currentCloudReuseState = computed(() => hasReusableImageHostConfig(storageConfig.value, cloudProvider.value));
const currentCloudHasAnyInput = computed(() => hasAnyCloudProviderInput(cloudProvider.value, currentCloudConfig.value));

const currentCloudPanel = computed(() => {
  const id = cloudProvider.value;
  const meta = currentCloudMeta.value;
  const active = isProviderSyncActive(id);
  const hasCred = isProviderConfigured(id);
  return {
    id,
    meta,
    active,
    hasCred,
    config: cloudConfigs[id],
    ui: cloudUiState[id],
    autoDesc:
      id === 'github'
        ? `停止编辑约 ${Math.round(normalizeGithubDebounceMs(cloudConfigs.github?.autoSyncDebounceMs) / 1000)} 秒后合并提交到仓库。`
        : meta.autoDesc,
    statusDesc: active
      ? meta.activeDesc
      : hasCred
        ? `已填写连接信息，启用后开始同步到 ${meta.name}。`
        : `填写下方带 * 的必填项后即可测试并启用同步。`,
    pushDesc: meta.pushDesc,
    pullDesc: meta.pullDesc,
  };
});

function toggleCloudSecretVisible(providerId, fieldKey) {
  const key = `${providerId}.${fieldKey}`;
  cloudSecretVisible.value[key] = !cloudSecretVisible.value[key];
}

function isCloudSecretVisible(providerId, fieldKey) {
  return Boolean(cloudSecretVisible.value[`${providerId}.${fieldKey}`]);
}

function validateCloudForm(providerId = cloudProvider.value, options = {}) {
  const { focus = true } = options;
  const result = validateCloudProviderConfig(providerId, cloudConfigs[providerId]);
  if (providerId === cloudProvider.value) {
    cloudFieldErrors.value = { ...result.errors };
    cloudValidationBanner.value = result.valid ? '' : result.summaryMessage;
  }
  if (!result.valid && focus && result.firstErrorKey) {
    nextTick(() => {
      const el = document.getElementById(`cloud-field-${providerId}-${result.firstErrorKey}`);
      if (el && typeof el.focus === 'function') {
        el.focus();
      }
    });
  }
  return result;
}

function handleCloudFieldInput(providerId, field) {
  const cfg = cloudConfigs[providerId];
  if (cloudFieldErrors.value[field.key]) {
    const err = validateCloudField(providerId, field, cfg?.[field.key]);
    const nextErrors = { ...cloudFieldErrors.value };
    if (err) {
      nextErrors[field.key] = err;
    } else {
      delete nextErrors[field.key];
    }
    cloudFieldErrors.value = nextErrors;
    if (Object.keys(nextErrors).length === 0) {
      cloudValidationBanner.value = '';
    } else {
      const summary = validateCloudProviderConfig(providerId, cfg);
      cloudValidationBanner.value = summary.summaryMessage;
    }
  }
  const ui = cloudUiState[providerId];
  if (ui && (ui.testResult === 'error' || ui.testResult === 'info')) {
    ui.testResult = '';
    ui.testMsg = '';
  }
}

function handleCloudFieldBlur(providerId, field) {
  const cfg = cloudConfigs[providerId];
  const val = String(cfg?.[field.key] ?? '').trim();
  if (!val && !cloudFieldErrors.value[field.key]) return;
  const err = validateCloudField(providerId, field, val);
  if (err) {
    cloudFieldErrors.value = { ...cloudFieldErrors.value, [field.key]: err };
  } else if (cloudFieldErrors.value[field.key]) {
    const nextErrors = { ...cloudFieldErrors.value };
    delete nextErrors[field.key];
    cloudFieldErrors.value = nextErrors;
    if (Object.keys(nextErrors).length === 0) {
      cloudValidationBanner.value = '';
    }
  }
}

// ── 凭证安全状态与迁移 ──
const credentialSecurity = ref(getCredentialSecurityStatus());
const isMigratingCredentials = ref(false);
const credentialMigrateMsg = ref('');
const hasPlaintextCredentials = computed(() =>
  credentialSecurity.value.some((item) => item.legacyPlaintext)
);
function refreshCredentialSecurity() {
  credentialSecurity.value = getCredentialSecurityStatus();
}
async function handleMigrateCredentials() {
  if (isMigratingCredentials.value) return;
  soundEngine.playClick();
  isMigratingCredentials.value = true;
  credentialMigrateMsg.value = '';
  try {
    const results = await migrateLegacySecrets();
    const migrated = results.filter((r) => r.migrated);
    const failed = results.filter((r) => !r.migrated && r.reason === 'encrypt-failed');
    loadStorageConfig();
    loadAllCloudConfigs();
    refreshCredentialSecurity();
    refreshCloudState();
    credentialMigrateMsg.value = failed.length > 0
      ? `迁移失败：${failed.map((f) => f.label).join('、')}，明文配置未动，可稍后重试。`
      : migrated.length > 0
        ? `已加密迁移：${migrated.map((m) => m.label).join('、')}。`
        : '没有需要迁移的明文密钥。';
    if (migrated.length > 0) {
      soundEngine.playChime();
      notifyToast(`已加密迁移 ${migrated.length} 项密钥`, 'success');
    } else if (failed.length > 0) {
      notifyToast('密钥加密迁移失败', 'error');
    }
  } finally {
    isMigratingCredentials.value = false;
  }
}

// ── 跨设备加密迁移密钥（EasyMD 专属 AES-256-GCM 封装） ──
const generatedMigrationKey = ref('');
const generatedMigrationSummary = ref([]);
const isGeneratingMigrationKey = ref(false);
const migrationExportError = ref('');
const migrationKeyCopied = ref(false);
let migrationCopyTimer = null;

const importMigrationKey = ref('');
const isImportingMigrationKey = ref(false);
const migrationImportStatus = ref(''); // '' | 'success' | 'error'
const migrationImportMsg = ref('');
const migrationFileInputRef = ref(null);

const exportableCredentialItems = computed(() => {
  const payload = buildMigrationPayload({
    storageConfig: storageConfig.value,
    cloudProvider: cloudProvider.value,
    cloudConfigs,
    zhuqueConfig: zhuqueForm,
    customPlatforms: customPlatforms.value,
  });
  return summarizeMigrationPayload(payload);
});

async function handleGenerateMigrationKey() {
  if (isGeneratingMigrationKey.value) return;
  soundEngine.playClick();
  migrationExportError.value = '';
  isGeneratingMigrationKey.value = true;
  try {
    const payload = buildMigrationPayload({
      storageConfig: storageConfig.value,
      cloudProvider: cloudProvider.value,
      cloudConfigs,
      zhuqueConfig: zhuqueForm,
      customPlatforms: customPlatforms.value,
    });
    const key = await encodeCredentialMigrationKey(payload);
    generatedMigrationKey.value = key;
    generatedMigrationSummary.value = summarizeMigrationPayload(payload);
    migrationKeyCopied.value = false;
    soundEngine.playChime();
    notifyToast('已生成迁移密钥', 'success');
  } catch (err) {
    migrationExportError.value = err?.message || '生成迁移密钥失败';
    notifyToast(migrationExportError.value, 'warning');
  } finally {
    isGeneratingMigrationKey.value = false;
  }
}

async function handleCopyMigrationKey() {
  if (!generatedMigrationKey.value) return;
  soundEngine.playClick();
  try {
    await writeTextToClipboard(generatedMigrationKey.value);
    migrationKeyCopied.value = true;
    notifyToast('已复制迁移密钥', 'success');
    if (migrationCopyTimer) clearTimeout(migrationCopyTimer);
    migrationCopyTimer = setTimeout(() => {
      migrationKeyCopied.value = false;
    }, 1800);
  } catch {
    notifyToast('复制失败，请手动全选复制', 'error');
  }
}

function handleDownloadMigrationKey() {
  if (!generatedMigrationKey.value) return;
  soundEngine.playClick();
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const blob = new Blob([`${generatedMigrationKey.value}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `easymd-credentials-${stamp}.emdkey`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notifyToast('已下载密钥文件', 'success');
}

function triggerImportMigrationFile() {
  soundEngine.playClick();
  migrationFileInputRef.value?.click();
}

async function handleImportMigrationFile(event) {
  const file = event?.target?.files?.[0];
  if (event?.target) event.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    importMigrationKey.value = text.trim();
    await handleImportMigrationKey();
  } catch {
    migrationImportStatus.value = 'error';
    migrationImportMsg.value = '读取密钥文件失败';
    notifyToast('读取密钥文件失败', 'error');
  }
}

async function handleImportMigrationKey() {
  if (isImportingMigrationKey.value) return;
  soundEngine.playClick();
  migrationImportStatus.value = '';
  migrationImportMsg.value = '';
  isImportingMigrationKey.value = true;
  try {
    const payload = await decodeCredentialMigrationKey(importMigrationKey.value);
    const restoredLabels = summarizeMigrationPayload(payload);

    if (payload.storage && typeof payload.storage === 'object') {
      const currentStorage = getStorageConfig();
      const mergedProviders = {
        ...(currentStorage.providers || {}),
        ...(payload.storage.providers || {}),
      };
      const nextStorage = {
        ...currentStorage,
        ...payload.storage,
        providers: mergedProviders,
      };
      storageConfig.value = nextStorage;
      saveStorageConfig(await prepareSecureSave('oss', { ...nextStorage }));
    }

    if (payload.cloud && typeof payload.cloud === 'object') {
      for (const [providerId, cfg] of Object.entries(payload.cloud)) {
        if (!CLOUD_SYNC_PROVIDERS[providerId] || !CLOUD_PROVIDER_OPS[providerId] || !cloudConfigs[providerId]) {
          continue;
        }
        Object.assign(cloudConfigs[providerId], cfg);
        const secured = await prepareSecureSave(
          CLOUD_SYNC_PROVIDERS[providerId].secureId,
          { ...cloudConfigs[providerId] }
        );
        CLOUD_PROVIDER_OPS[providerId].saveConfig(secured);
      }
      if (payload.cloudProvider && CLOUD_SYNC_PROVIDERS[payload.cloudProvider]) {
        cloudProvider.value = payload.cloudProvider;
        setActiveCloudProvider(payload.cloudProvider);
      }
    }

    if (payload.zhuque && typeof payload.zhuque === 'object') {
      const persistedZhuque = saveZhuqueConfig({
        enabled: Boolean(payload.zhuque.enabled),
        apiKey: String(payload.zhuque.apiKey || ''),
        endpoint: String(payload.zhuque.endpoint || DEFAULT_ZHUQUE_ENDPOINT),
        skipCodeAndFrontMatter: payload.zhuque.skipCodeAndFrontMatter !== false,
      });
      zhuqueForm.enabled = persistedZhuque.enabled;
      zhuqueForm.apiKey = persistedZhuque.apiKey;
      zhuqueForm.endpoint = persistedZhuque.endpoint;
      zhuqueForm.skipCodeAndFrontMatter = persistedZhuque.skipCodeAndFrontMatter;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(ZHUQUE_CONFIG_UPDATED_EVENT, { detail: persistedZhuque }));
      }
    }

    if (Array.isArray(payload.customPlatforms) && payload.customPlatforms.length > 0) {
      customPlatforms.value = mergeCustomPlatforms(payload.customPlatforms);
      syncCustomPlatformsWithExtension();
    }

    loadStorageConfig();
    loadAllCloudConfigs();
    refreshCredentialSecurity();
    refreshCloudState();
    await flushDesktopConfigBackup();

    importMigrationKey.value = '';
    migrationImportStatus.value = 'success';
    migrationImportMsg.value = `已自动解密并填入：${restoredLabels.join('、')}`;
    soundEngine.playChime();
    notifyToast(`已导入 ${restoredLabels.length} 项配置`, 'success');
  } catch (err) {
    migrationImportStatus.value = 'error';
    migrationImportMsg.value = err?.message || '解密失败，请检查密钥是否完整';
    notifyToast(migrationImportMsg.value, 'error');
  } finally {
    isImportingMigrationKey.value = false;
  }
}

function setCloudProvider(p) {
  cloudProvider.value = p;
  cloudFieldErrors.value = {};
  cloudValidationBanner.value = '';
  soundEngine.playClick();
}

function handleReuseImageHostConfig(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ui = cloudUiState[p];
  if (!meta?.imageHostId || !ui) return;
  soundEngine.playClick();

  const { patched, copiedCount, complete } = mapImageHostToCloudConfig(
    storageConfig.value,
    p,
    cloudConfigs[p]
  );

  if (copiedCount === 0) {
    ui.testResult = 'error';
    ui.testMsg = `「图床设置 → ${meta.name}」暂未配置，请先配置图床或直接填写。`;
    return;
  }

  Object.assign(cloudConfigs[p], patched);
  ui.info = null;
  if (complete) {
    cloudFieldErrors.value = {};
    cloudValidationBanner.value = '';
    ui.testResult = 'info';
    ui.testMsg = `已复用图床 ${meta.name} 配置，请点击「测试连接」验证。`;
    soundEngine.playChime();
    notifyToast(`已复用图床 ${meta.name} 配置`, 'sync');
  } else {
    validateCloudForm(p, { focus: true });
    ui.testResult = 'info';
    ui.testMsg = `已填入图床中的部分 ${meta.name} 字段，请补全标红必填项。`;
  }
}

function handleActivateProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  if (!meta || !ops) return;
  const check = validateCloudForm(p, { focus: true });
  if (!check.valid) {
    notifyToast('请先完善必填连接信息', 'warning');
    return;
  }
  soundEngine.playClick();
  isLoadingCloudConfigs = true;
  try {
    for (const id of ALL_CLOUD_PROVIDER_IDS) {
      const enabled = id === p;
      cloudConfigs[id].enabled = enabled;
      CLOUD_PROVIDER_OPS[id].saveConfig({ ...cloudConfigs[id], enabled });
    }
    setActiveCloudProvider(p, true);
    activeCloudProvider.value = p;
    isCloudSyncActive.value = isCloudSyncEnabled();
    soundEngine.playChime();
    notifyToast(`已启用 ${meta.name} 自动同步`, 'sync');
  } finally {
    isLoadingCloudConfigs = false;
  }
}

function handleDeactivateProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  if (!meta || !ops) return;
  soundEngine.playClick();
  isLoadingCloudConfigs = true;
  try {
    cloudConfigs[p].enabled = false;
    ops.saveConfig({ ...cloudConfigs[p], enabled: false });
    disableAllCloudSync();
    isCloudSyncActive.value = false;
    notifyToast(`已关闭 ${meta.name} 自动同步`, 'warning');
  } finally {
    isLoadingCloudConfigs = false;
  }
}

function handleToggleCurrentProvider(p) {
  if (isProviderSyncActive(p)) {
    handleDeactivateProvider(p);
  } else {
    handleActivateProvider(p);
  }
}

for (const providerId of ALL_CLOUD_PROVIDER_IDS) {
  watch(
    () => cloudConfigs[providerId],
    (newVal) => {
      if (!newVal || isLoadingCloudConfigs) return;
      CLOUD_PROVIDER_OPS[providerId].saveConfig({ ...newVal });
      if (newVal.enabled) {
        isLoadingCloudConfigs = true;
        try {
          for (const otherId of ALL_CLOUD_PROVIDER_IDS) {
            if (otherId !== providerId && cloudConfigs[otherId].enabled) {
              cloudConfigs[otherId].enabled = false;
              CLOUD_PROVIDER_OPS[otherId].saveConfig({ ...cloudConfigs[otherId], enabled: false });
            }
          }
          setActiveCloudProvider(providerId, true);
          activeCloudProvider.value = providerId;
        } finally {
          isLoadingCloudConfigs = false;
        }
      }
      isCloudSyncActive.value = isCloudSyncEnabled();
    },
    { deep: true }
  );
}

async function handleTestCloudProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  const ui = cloudUiState[p];
  if (!meta || !ops || !ui) return;

  const check = validateCloudForm(p, { focus: true });
  if (!check.valid) {
    ui.testResult = '';
    ui.testMsg = '';
    return;
  }

  ui.testResult = 'testing';
  ui.testMsg = '';
  try {
    const info = await ops.testFn(ops.getCredentialArg(cloudConfigs[p]));
    ui.info = info;
    if (p === 'github' && info?.canPush === false) {
      ui.testResult = 'error';
      ui.testMsg = `已读取仓库 ${info.repoFullName}，但 Token 缺少写入权限（需 Contents: Read and write）。`;
      markCloudConnectionFailed(p, cloudConfigs[p]);
      window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
      return;
    }
    ui.testResult = 'success';
    recordCloudConnectionVerified(p, cloudConfigs[p]);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
    if (p === 'github') {
      ui.testMsg = `仓库 ${info.repoFullName} (${info.branch}${info.isEmptyRepo ? ' · 空仓库' : ''}) 连接正常。`;
    } else if (meta.category === 'storage') {
      const target = info?.bucketName || cloudConfigs[p]?.bucketName || meta.name;
      ui.testMsg = `存储桶 ${target}${info?.isEmpty ? '（首次同步将创建快照）' : ''} 读写验证通过。`;
    } else {
      ui.testMsg = '数据库连接正常。';
    }
    soundEngine.playChime();
    notifyToast(`${meta.name} 连接正常`, 'sync');
  } catch (err) {
    markCloudConnectionFailed(p, cloudConfigs[p]);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
    ui.testResult = 'error';
    ui.testMsg = '连接失败：' + (err.message || '请检查配置与网络');
    notifyToast(`${meta.name} 连接失败`, 'error');
  }
}

function handleClearCloudProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  const ui = cloudUiState[p];
  if (!meta || !ops || !ui) return;
  if (isProviderSyncActive(p)) handleDeactivateProvider(p);

  isLoadingCloudConfigs = true;
  try {
    for (const field of meta.fields) {
      if (field.key === 'basePath') {
        cloudConfigs[p][field.key] = meta.defaultBasePath || '';
      } else if (p === 'qiniu' && field.key === 'region') {
        cloudConfigs[p][field.key] = 'z0';
      } else if (p === 's3' && field.key === 'region') {
        cloudConfigs[p][field.key] = 'us-east-1';
      } else {
        cloudConfigs[p][field.key] = '';
      }
    }
    cloudConfigs[p].enabled = false;
    cloudConfigs[p].__secured = false;
    if (p === 'github') {
      cloudConfigs[p].autoSyncDebounceMs = DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS;
      void clearGithubSyncCache();
    }
    clearSecureSecret(meta.secureId);
    ops.saveConfig({ ...cloudConfigs[p] });
  } finally {
    isLoadingCloudConfigs = false;
  }
  ui.testResult = '';
  ui.testMsg = '';
  ui.info = null;
  cloudFieldErrors.value = {};
  cloudValidationBanner.value = '';
  clearCloudConnectionVerified(p);
  window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
  isCloudSyncActive.value = isCloudSyncEnabled();
  notifyToast(`已清空 ${meta.name} 配置`, 'warning');
}

function syncCustomPlatformsWithExtension() {
  if (!isExtensionConnected.value) return;
  const fullConfig = mergeWithBuiltInPlatforms(builtInPlatforms.value, customPlatforms.value);
  window.postMessage({
    type: 'NICEMD_SAVE_CONFIG',
    config: JSON.parse(JSON.stringify(fullConfig))
  }, '*');
}

function applySyncedPayload(res) {
  saveDocuments(res.docs || []);
  saveGroups(res.groups || []);
  if (res.histories && res.histories.length > 0) {
    saveAllDocSnapshots(res.histories);
  }
  if (res.customThemes && res.customThemes.length > 0) {
    mergeCustomThemes(res.customThemes);
  }
  if (Array.isArray(res.customPlatforms)) {
    const mergedPlatforms = mergeCustomPlatforms(res.customPlatforms);
    customPlatforms.value = mergedPlatforms;
    syncCustomPlatformsWithExtension();
  }
  emit('sync-complete', {
    docs: res.docs || [],
    groups: res.groups || [],
    histories: res.histories || [],
    customThemes: res.customThemes || [],
    customPlatforms: Array.isArray(res.customPlatforms) ? res.customPlatforms : loadCustomPlatforms(),
  });
}

async function handlePushCloudProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  const ui = cloudUiState[p];
  if (!meta || !ops || !ui) return;

  const check = validateCloudForm(p, { focus: true });
  if (!check.valid) return;

  const ok = await showConfirm({
    title: `全量备份到 ${meta.targetLabel}`,
    message: `确认将本地全部文档、分组、历史版本、自定义主题及自建平台完整备份至 ${meta.name} 吗？云端已有记录将被更新。`,
    confirmText: '开始备份',
  });
  if (!ok) return;

  ui.syncResult = 'syncing';
  ui.syncMsg = `正在上传数据至 ${meta.targetLabel}...`;
  try {
    const localDocs = loadDocuments();
    const localGroups = loadGroups();
    const localHistories = getAllDocSnapshots();
    const localThemes = loadCustomThemes();
    const localPlatforms = loadCustomPlatforms();
    const res = await ops.pushFn(
      ops.getCredentialArg(cloudConfigs[p]),
      localDocs,
      localGroups,
      localHistories,
      localThemes,
      localPlatforms
    );
    const pushedPlatforms = res.pushedPlatforms ?? localPlatforms.length;
    ui.syncResult = 'success';
    ui.syncMsg = `备份完成：${res.pushedDocs} 篇文档 · ${res.pushedGroups} 个分组 · ${res.pushedHistories} 条历史 · ${res.pushedThemes} 个主题 · ${pushedPlatforms} 个自建平台${formatUploadCompressionSuffix(res.uploadStats)}。`;
    recordCloudConnectionVerified(p, cloudConfigs[p]);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
    soundEngine.playChime();
    notifyToast(`已备份 ${res.pushedDocs} 篇文档至 ${meta.name}`, 'sync');
    emit('sync-complete', {
      docs: localDocs,
      groups: localGroups,
      histories: localHistories,
      customThemes: localThemes,
      customPlatforms: localPlatforms,
    });
  } catch (err) {
    ui.syncResult = 'error';
    ui.syncMsg = '备份失败：' + (err.message || '网络连接超时');
    notifyToast(`${meta.name} 备份失败`, 'error');
  }
}

async function handlePullCloudProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  const ui = cloudUiState[p];
  if (!meta || !ops || !ui) return;

  const check = validateCloudForm(p, { focus: true });
  if (!check.valid) return;

  const ok = await showConfirm({
    title: `从 ${meta.targetLabel} 还原数据`,
    message: `此操作将从 ${meta.name} 拉取所有云端文档、分组、历史版本、自定义主题及自建平台并更新本地，确定继续吗？`,
    confirmText: '立即拉取',
    danger: true,
  });
  if (!ok) return;

  ui.syncResult = 'syncing';
  ui.syncMsg = `正在从 ${meta.targetLabel} 下载最新数据...`;
  try {
    const res = await ops.pullFn(ops.getCredentialArg(cloudConfigs[p]));
    applySyncedPayload(res);
    const pulledPlatforms = Array.isArray(res.customPlatforms) ? res.customPlatforms.length : 0;
    ui.syncResult = 'success';
    ui.syncMsg = `还原完成：${res.docs.length} 篇文档 · ${res.groups.length} 个分组 · ${res.histories.length} 条历史 · ${res.customThemes.length} 个主题 · ${pulledPlatforms} 个自建平台。`;
    recordCloudConnectionVerified(p, cloudConfigs[p]);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
    soundEngine.playChime();
    notifyToast(`已从 ${meta.name} 还原 ${res.docs.length} 篇文档`, 'sync');
  } catch (err) {
    ui.syncResult = 'error';
    ui.syncMsg = '拉取失败：' + (err.message || '网络连接超时');
    notifyToast(`${meta.name} 拉取失败`, 'error');
  }
}

async function handleTwoWaySyncProvider(p) {
  const meta = CLOUD_SYNC_PROVIDERS[p];
  const ops = CLOUD_PROVIDER_OPS[p];
  const ui = cloudUiState[p];
  if (!meta || !ops || !ui) return;

  const check = validateCloudForm(p, { focus: true });
  if (!check.valid) return;

  ui.syncResult = 'syncing';
  ui.syncMsg = `正在执行 ${meta.name} 双向同步...`;
  try {
    const localDocs = loadDocuments();
    const localGroups = loadGroups();
    const localHistories = getAllDocSnapshots();
    const localThemes = loadCustomThemes();
    const localPlatforms = loadCustomPlatforms();
    const res = await ops.syncFn(
      ops.getCredentialArg(cloudConfigs[p]),
      localDocs,
      localGroups,
      localHistories,
      localThemes,
      localPlatforms
    );
    applySyncedPayload(res);
    const syncedPlatforms = Array.isArray(res.customPlatforms) ? res.customPlatforms.length : localPlatforms.length;
    ui.syncResult = 'success';
    ui.syncMsg = `同步完成：${res.docs.length} 篇文档 · ${res.groups.length} 个分组 · ${res.histories.length} 条历史 · ${res.customThemes.length} 个主题 · ${syncedPlatforms} 个自建平台${formatUploadCompressionSuffix(res.uploadStats)}。`;
    recordCloudConnectionVerified(p, cloudConfigs[p]);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: p } }));
    soundEngine.playChime();
    notifyToast(`${meta.name} 同步完成`, 'sync');
  } catch (err) {
    ui.syncResult = 'error';
    ui.syncMsg = '同步失败：' + (err.message || '网络错误');
    notifyToast(`${meta.name} 同步失败`, 'error');
  }
}

async function handleSquashGithubHistory() {
  const ui = cloudUiState.github;
  const ops = CLOUD_PROVIDER_OPS.github;
  if (!ui || !ops) return;

  const check = validateCloudForm('github', { focus: true });
  if (!check.valid) return;

  const ok = await showConfirm({
    title: '压缩 GitHub 提交历史',
    message: '保留当前分支全部文档与配置，将历史提交合并为 1 条最新快照以加快后续同步。此操作会强制覆盖远程分支历史记录且不可撤销，确定继续吗？',
    confirmText: '确认压缩',
    danger: true,
  });
  if (!ok) return;

  ui.syncResult = 'syncing';
  ui.syncMsg = '正在压缩分支提交历史为单条快照...';
  try {
    const res = await squashGithubHistory(ops.getCredentialArg(cloudConfigs.github));
    if (res?.reason === 'empty') {
      ui.syncResult = 'success';
      ui.syncMsg = `分支 ${res.branch} 当前为空仓库，无需压缩历史。`;
      notifyToast('当前仓库为空，无需压缩', 'warning');
      return;
    }
    if (res?.alreadySingleCommit) {
      ui.syncResult = 'success';
      ui.syncMsg = `分支 ${res.branch} 当前已精简为单条快照提交，无需重复压缩。`;
      notifyToast('提交历史已是单条快照', 'sync');
      return;
    }
    ui.syncResult = 'success';
    ui.syncMsg = `压缩完成：分支 ${res.branch} 已合并为 1 条最新快照（${String(res.commitSha || '').slice(0, 7)}），文档内容完整保留。`;
    recordCloudConnectionVerified('github', cloudConfigs.github);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: 'github' } }));
    soundEngine.playChime();
    notifyToast('已压缩 GitHub 提交历史', 'sync');
  } catch (err) {
    ui.syncResult = 'error';
    ui.syncMsg = '压缩历史失败：' + (err.message || '网络或权限错误');
    notifyToast('压缩 GitHub 提交历史失败', 'error');
  }
}

const loadConfigFromExtension = () => {
  customPlatforms.value = loadCustomPlatforms();
  if (!props.isOpen) return;
  
  window.postMessage({ type: 'NICEMD_GET_CONFIG' }, '*');
};

let settingsWarmTimer = 0;

onMounted(() => {
  // Decrypt stored credential envelopes into the session cache,
  // then re-read the configs so secured secrets are injected into the form.
  unlockSecureCredentials().then(() => {
    loadStorageConfig();
    loadAllCloudConfigs();
    refreshCredentialSecurity();
    refreshCloudState();
  }).catch(() => {});

  if (!hasOpenedOnce.value && typeof window !== 'undefined') {
    const warm = () => {
      hasOpenedOnce.value = true;
    };
    if (typeof window.requestIdleCallback === 'function') {
      settingsWarmTimer = window.requestIdleCallback(warm, { timeout: 1400 });
    } else {
      settingsWarmTimer = window.setTimeout(warm, 800);
    }
  }

  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, handleAppearanceUpdated);

  window.addEventListener(CUSTOM_PLATFORMS_UPDATED_EVENT, () => {
    customPlatforms.value = loadCustomPlatforms();
    if (
      isPlatformTabActive.value &&
      activeTab.value !== 'platforms' &&
      activeTab.value !== EXAMPLE_WECHAT_PLATFORM_ID &&
      !customPlatforms.value.some((p) => p.id === activeTab.value)
    ) {
      activeTab.value = customPlatforms.value[0]?.id || EXAMPLE_WECHAT_PLATFORM_ID;
    }
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    
    // Config retrieved
    if (event.data && event.data.type === 'NICEMD_GET_CONFIG_RESPONSE') {
      isExtensionConnected.value = event.data.success;
      if (event.data.success && Array.isArray(event.data.config)) {
        const cloned = JSON.parse(JSON.stringify(event.data.config));
        builtInPlatforms.value = cloned.filter((p) => p && p.id && !isCustomPlatform(p));
        const extCustom = cloned.filter((p) => isCustomPlatform(p));
        if (extCustom.length > 0) {
          customPlatforms.value = mergeCustomPlatforms(extCustom);
        } else {
          customPlatforms.value = loadCustomPlatforms();
        }
      } else {
        builtInPlatforms.value = JSON.parse(JSON.stringify(defaultFallbackConfig));
        customPlatforms.value = loadCustomPlatforms();
      }
    }
    
    // Config saved
    if (event.data && event.data.type === 'NICEMD_SAVE_CONFIG_RESPONSE') {
      if (saveStatus.value !== 'saving') return;
      clearSaveFallbackTimer();
      if (event.data.success) {
        finishSaveSuccess();
      } else {
        saveStatus.value = 'error';
        notifyToast(event.data.error || '配置保存失败', 'error');
        setTimeout(() => {
          if (saveStatus.value === 'error') saveStatus.value = '';
        }, 2500);
      }
    }
    
    // Ping/Pong to check connection
    if (event.data && event.data.type === 'NICEMD_PONG') {
      isExtensionConnected.value = true;
    }
  });
  
  // Initial load request
  setTimeout(loadConfigFromExtension, 200);
});

// ── general settings state ──
const initialEditorPrefs = loadEditorPreferences();
const appearanceMode = ref(loadAppearanceMode());
const soundMuted = ref(soundEngine.getMuteState());
const syncScroll = ref(loadSyncScrollPreference());
const editorFontFamily = ref(initialEditorPrefs.fontFamilyKey);
const editorFontSize = ref(initialEditorPrefs.fontSize);
const editorFontSizeInput = ref(String(initialEditorPrefs.fontSizeNumber));
const lineNumbers = ref(localStorage.getItem('nicemd_line_numbers') !== 'false');

// ── Desktop window & local folder storage state ──
const isElectronDesktop = computed(() => typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron));
const closeToTray = ref(true);
const localFolderSupported = computed(() => isLocalFolderSupported());
const localFolderDesktopSupported = computed(() => isDesktopLocalFolderSupported());
const localFolderConfig = ref(getLocalFolderConfig());
const localFolderBusy = ref(false);
const localFolderLastSavedText = computed(() => {
  const ts = localFolderConfig.value?.lastSavedAt;
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
});

async function refreshDesktopAndLocalFolderState() {
  localFolderConfig.value = getLocalFolderConfig();
  if (isElectronDesktop.value && window.electronAPI?.getDesktopPrefs) {
    try {
      const res = await window.electronAPI.getDesktopPrefs();
      if (res?.success && res.prefs) {
        closeToTray.value = res.prefs.closeToTray !== false;
      }
    } catch {
      // keep default
    }
  }
}

async function handleToggleCloseToTray(event) {
  const checked = Boolean(event?.target?.checked);
  closeToTray.value = checked;
  soundEngine.playClick();
  try {
    localStorage.setItem('easymd_desktop_close_to_tray_v1', checked ? '1' : '0');
    if (window.electronAPI?.setDesktopPrefs) {
      await window.electronAPI.setDesktopPrefs({ closeToTray: checked });
    }
    notifyToast(checked ? '关闭窗口时将隐藏到系统托盘' : '关闭窗口时将直接退出软件', 'success');
  } catch {
    notifyToast('更新窗口关闭行为失败', 'error');
  }
}

async function handlePickLocalFolder() {
  if (localFolderBusy.value) return;
  soundEngine.playClick();
  localFolderBusy.value = true;
  try {
    const picked = await pickLocalStorageFolder();
    localFolderConfig.value = picked.config;
    if (picked.error) {
      notifyToast(picked.error, 'warning');
      return;
    }
    if (picked.canceled) return;
    const syncRes = await syncWorkspaceToLocalFolder({
      docs: loadDocuments(),
      groups: loadGroups(),
      customThemes: loadCustomThemes()
    });
    localFolderConfig.value = getLocalFolderConfig();
    if (syncRes.success) {
      soundEngine.playChime();
      notifyToast(`已关联本地目录，并写入 ${syncRes.writtenCount || 0} 篇文档`, 'success');
      void flushDesktopConfigBackup();
    } else {
      notifyToast(syncRes.error || '目录已选择，同步失败', 'warning');
    }
  } finally {
    localFolderBusy.value = false;
  }
}

async function handleSyncLocalFolderNow() {
  if (localFolderBusy.value) return;
  soundEngine.playClick();
  localFolderBusy.value = true;
  try {
    const res = await syncWorkspaceToLocalFolder({
      docs: loadDocuments(),
      groups: loadGroups(),
      customThemes: loadCustomThemes()
    });
    localFolderConfig.value = getLocalFolderConfig();
    if (res.success) {
      soundEngine.playChime();
      notifyToast(`已保存 ${res.writtenCount || 0} 篇文档到本地目录`, 'success');
    } else {
      notifyToast(res.error || '写入本地目录失败', 'warning');
    }
  } finally {
    localFolderBusy.value = false;
  }
}

async function handleLoadFromLocalFolder() {
  if (localFolderBusy.value) return;
  soundEngine.playClick();
  const ok = await showConfirm({
    title: '从本地文件夹读取文档',
    message: '将读取所选文件夹中的文档并同步到当前工作区，确认继续？',
    confirmText: '开始读取'
  });
  if (!ok) return;
  localFolderBusy.value = true;
  try {
    const res = await loadWorkspaceFromLocalFolder();
    if (!res.success) {
      notifyToast(res.error || '读取本地文件夹失败', 'warning');
      return;
    }
    const docs = Array.isArray(res.docs) ? res.docs : [];
    const groups = Array.isArray(res.groups) ? res.groups : [];
    if (docs.length === 0) {
      notifyToast('该文件夹中未找到可导入的 Markdown 文档', 'warning');
      return;
    }
    saveDocuments(docs);
    saveGroups(groups);
    emit('sync-complete', { docs, groups });
    soundEngine.playChime();
    notifyToast(`已从本地目录读取 ${docs.length} 篇文档`, 'success');
  } finally {
    localFolderBusy.value = false;
  }
}

async function handleOpenLocalFolder() {
  soundEngine.playClick();
  const res = await openConfiguredLocalFolder();
  if (!res?.success && res?.error) {
    notifyToast(res.error, 'warning');
  }
}

function handleToggleLocalFolderAutoSave(event) {
  const checked = Boolean(event?.target?.checked);
  localFolderConfig.value = saveLocalFolderConfig({ autoSave: checked });
  soundEngine.playClick();
  notifyToast(checked ? '已开启编辑后自动写入本地文件夹' : '已关闭自动写入本地文件夹', 'success');
  void flushDesktopConfigBackup();
}

async function handleClearLocalFolder() {
  soundEngine.playClick();
  const ok = await showConfirm({
    title: '取消关联本地文件夹',
    message: '仅解除关联，不会删除硬盘中已保存的 Markdown 文件。',
    confirmText: '解除关联'
  });
  if (!ok) return;
  localFolderConfig.value = clearLocalFolderConfig();
  notifyToast('已取消本地文件夹关联', 'warning');
  void flushDesktopConfigBackup();
}

const localAssetsDirDisplay = computed(() => {
  const custom = (localFolderConfig.value?.assetsDir || '').trim();
  if (custom) return custom;
  if (localFolderConfig.value?.enabled) return '默认：当前文档目录下的 assets/';
  return '默认：assets/';
});

const localAssetsDirIsCustom = computed(() => Boolean((localFolderConfig.value?.assetsDir || '').trim()));
const localAssetsDirIsAbsolute = computed(() => isAbsoluteLocalPath(localFolderConfig.value?.assetsDir || ''));

async function handlePickLocalAssetsFolder() {
  if (localFolderBusy.value) return;
  soundEngine.playClick();
  localFolderBusy.value = true;
  try {
    const picked = await pickLocalAssetsFolder();
    localFolderConfig.value = picked.config;
    if (picked.error) {
      notifyToast(picked.error, 'warning');
      return;
    }
    if (picked.canceled) return;
    soundEngine.playChime();
    notifyToast('已更新本地图床目录', 'success');
    void flushDesktopConfigBackup();
  } finally {
    localFolderBusy.value = false;
  }
}

async function handleOpenLocalAssetsFolder() {
  soundEngine.playClick();
  const custom = (localFolderConfig.value?.assetsDir || '').trim();
  if (!custom || !isAbsoluteLocalPath(custom)) return;
  const res = await openConfiguredLocalFolder(custom);
  if (!res?.success && res?.error) {
    notifyToast(res.error, 'warning');
  }
}

function handleResetLocalAssetsDir() {
  soundEngine.playClick();
  localFolderConfig.value = saveLocalFolderConfig({ assetsDir: '' });
  notifyToast('已恢复默认 assets/ 目录', 'success');
  void flushDesktopConfigBackup();
}

const currentAppVersionText = computed(() => {
  const ver = String(props.updateInfo?.currentVersion || '').trim();
  return ver ? (ver.startsWith('v') ? ver : `v${ver}`) : 'v—';
});

const appUpdateStatusText = computed(() => {
  if (props.updateInfo?.checking) return '正在检查…';
  if (props.updateInfo?.hasUpdate && props.updateInfo?.latestVersion) {
    return `发现新版本 v${props.updateInfo.latestVersion}`;
  }
  if (props.updateInfo?.status === 'up-to-date') return '已是最新版本';
  if (props.updateInfo?.status === 'error') {
    return props.updateInfo?.result?.error || '检查失败，请稍后重试';
  }
  return '点击检查新版本';
});

function handleGeneralUpdateAction() {
  soundEngine.playClick();
  if (props.updateInfo?.hasUpdate) {
    emit('open-update');
    return;
  }
  emit('check-update');
}

const darkThemeStyle = ref(loadDarkThemeStyle());
const systemPrefersDark = ref(getSystemPrefersDark());

const isDarkAppearanceActive = computed(
  () => resolveEffectiveColorMode(appearanceMode.value, systemPrefersDark.value) === 'dark'
);

const handleAppearanceUpdated = () => {
  systemPrefersDark.value = getSystemPrefersDark();
  appearanceMode.value = loadAppearanceMode();
  darkThemeStyle.value = loadDarkThemeStyle();
};

let themeSwitchRaf = 0;
let openHydrateDeferTimer = null;

onUnmounted(() => {
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, handleAppearanceUpdated);
  if (settingsWarmTimer) {
    if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(settingsWarmTimer); } catch {}
    }
    clearTimeout(settingsWarmTimer);
    settingsWarmTimer = 0;
  }
  if (themeSwitchRaf) {
    cancelAnimationFrame(themeSwitchRaf);
    themeSwitchRaf = 0;
  }
  if (openHydrateDeferTimer) {
    clearTimeout(openHydrateDeferTimer);
    openHydrateDeferTimer = null;
  }
});

const appearanceModeIndex = computed(() => {
  const idx = APPEARANCE_MODE_OPTIONS.findIndex((opt) => opt.value === appearanceMode.value);
  return idx >= 0 ? idx : 0;
});

const selectAppearanceMode = (mode) => {
  if (appearanceMode.value === mode) return;
  // Frame 0: update segmented index first so the GPU glider starts sliding immediately,
  // then snap root theme attributes on the next animation frame without stalling Frame 0.
  appearanceMode.value = mode;
  soundEngine.playClick();
  if (themeSwitchRaf) cancelAnimationFrame(themeSwitchRaf);
  themeSwitchRaf = requestAnimationFrame(() => {
    themeSwitchRaf = 0;
    applyAppearanceModeWithTransition(mode, { persist: true, emit: true });
  });
  const labelMap = {
    system: '已切换为跟随系统',
    light: '已切换为浅色主题',
    dark: '已切换为暗色主题'
  };
  notifyToast(labelMap[mode] || '已更新外观主题', 'success');
};

const selectDarkThemeStyle = (style) => {
  const isCurrentlyDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const changedStyle = darkThemeStyle.value !== style;
  const needSwitchDark = !isCurrentlyDark;
  if (!changedStyle && !needSwitchDark) return;
  darkThemeStyle.value = style;
  if (needSwitchDark) {
    appearanceMode.value = 'dark';
  }
  soundEngine.playClick();
  if (themeSwitchRaf) cancelAnimationFrame(themeSwitchRaf);
  themeSwitchRaf = requestAnimationFrame(() => {
    themeSwitchRaf = 0;
    applyDarkThemeStyle(style, { persist: true, emit: true });
    if (needSwitchDark) {
      applyAppearanceModeWithTransition('dark', { persist: true, emit: true });
    }
  });
  const labelMap = {
    graphite: '已切换为暖石墨暗色',
    idea: '已切换为 IDEA 暗色'
  };
  notifyToast(labelMap[style] || '已更新暗色风格', 'success');
};

// ── Tencent Zhuque AI Detection Settings ──
const zhuqueForm = reactive(loadZhuqueConfig());
const showZhuqueApiKey = ref(false);
const zhuqueServerHasDefaultKey = ref(false);
const zhuqueTesting = ref(false);
const zhuqueTestState = ref('');
const zhuqueTestMessage = ref('');

const zhuqueReadyState = computed(() =>
  isZhuqueReady(zhuqueForm, zhuqueServerHasDefaultKey.value)
);

async function refreshZhuqueSettingsState() {
  const loaded = loadZhuqueConfig();
  zhuqueForm.enabled = loaded.enabled;
  zhuqueForm.apiKey = loaded.apiKey;
  zhuqueForm.endpoint = loaded.endpoint || DEFAULT_ZHUQUE_ENDPOINT;
  zhuqueForm.skipCodeAndFrontMatter = loaded.skipCodeAndFrontMatter;
  zhuqueTestState.value = '';
  zhuqueTestMessage.value = '';
  const status = await checkZhuqueProxyStatus();
  zhuqueServerHasDefaultKey.value = Boolean(status?.hasDefaultKey);
}

function resetZhuqueEndpointToDefault() {
  soundEngine.playClick();
  zhuqueForm.endpoint = DEFAULT_ZHUQUE_ENDPOINT;
}

async function handleTestZhuqueConnection() {
  if (zhuqueTesting.value) return;
  soundEngine.playClick();

  const hasKey = Boolean(String(zhuqueForm.apiKey || '').trim()) || zhuqueServerHasDefaultKey.value;
  if (!hasKey) {
    zhuqueTestState.value = 'error';
    zhuqueTestMessage.value = '请先填写 API Key';
    return;
  }

  zhuqueTesting.value = true;
  zhuqueTestState.value = '';
  zhuqueTestMessage.value = '';
  try {
    const sample =
      '今天下午整理了一周的笔记，顺手把编辑器里的排版细节重新打磨了一遍。真正好用的工具往往安静克制，不会打断写作时的节奏。';
    const result = await requestZhuqueDetect({
      markdown: sample,
      config: {
        enabled: true,
        apiKey: zhuqueForm.apiKey,
        endpoint: zhuqueForm.endpoint,
        skipCodeAndFrontMatter: false
      }
    });
    zhuqueTestState.value = 'success';
    zhuqueTestMessage.value = `连接正常 · 示例文本人工特征 ${result.ratios.human.toFixed(1)}%`;
    soundEngine.playChime();
  } catch (err) {
    zhuqueTestState.value = 'error';
    zhuqueTestMessage.value = err?.message || '连接测试失败，请检查密钥与接口地址';
  } finally {
    zhuqueTesting.value = false;
  }
}

const emitSettingsUpdated = () => {
  window.dispatchEvent(new CustomEvent(EDITOR_SETTINGS_UPDATED_EVENT));
};

const handleFontSizeInput = (event) => {
  const raw = event?.target?.value ?? editorFontSizeInput.value;
  editorFontSizeInput.value = raw;
  const parsed = parseFloat(String(raw).trim());
  if (Number.isFinite(parsed) && parsed >= MIN_EDITOR_FONT_SIZE && parsed <= MAX_EDITOR_FONT_SIZE) {
    editorFontSize.value = normalizeEditorFontSize(parsed);
  }
};

const commitFontSizeInput = (event) => {
  const rawText = String(editorFontSizeInput.value ?? '').trim();
  const parsed = parseFloat(rawText);
  if (!rawText || !Number.isFinite(parsed)) {
    editorFontSizeInput.value = formatEditorFontSizeNumber(editorFontSize.value);
  } else {
    const normalized = normalizeEditorFontSize(parsed);
    editorFontSize.value = normalized;
    editorFontSizeInput.value = formatEditorFontSizeNumber(normalized);
  }
  if (event?.target && event.target.value !== editorFontSizeInput.value) {
    event.target.value = editorFontSizeInput.value;
  }
};

const stepEditorFontSize = (delta) => {
  const current = parseFloat(editorFontSizeInput.value);
  const base = Number.isFinite(current)
    ? current
    : (parseFloat(editorFontSize.value) || DEFAULT_EDITOR_FONT_SIZE_NUM);
  const next = Math.min(
    MAX_EDITOR_FONT_SIZE,
    Math.max(MIN_EDITOR_FONT_SIZE, Math.round((base + delta) * 2) / 2)
  );
  const normalized = normalizeEditorFontSize(next);
  editorFontSize.value = normalized;
  editorFontSizeInput.value = formatEditorFontSizeNumber(normalized);
  soundEngine.playClick();
};

const isMinEditorFontSize = computed(() => {
  const parsed = parseFloat(editorFontSizeInput.value);
  return Number.isFinite(parsed) && parsed <= MIN_EDITOR_FONT_SIZE;
});

const isMaxEditorFontSize = computed(() => {
  const parsed = parseFloat(editorFontSizeInput.value);
  return Number.isFinite(parsed) && parsed >= MAX_EDITOR_FONT_SIZE;
});

let isHydratingGeneralSettings = false;

watch(soundMuted, (val) => {
  if (val !== soundEngine.getMuteState()) {
    soundEngine.toggleMute();
  }
  localStorage.setItem('nicemd_sound_muted', val.toString());
  emitSettingsUpdated();
  if (!isHydratingGeneralSettings && props.isOpen) {
    notifyToast(val ? '已关闭打字音效' : '已开启打字音效', val ? 'warning' : 'success');
  }
});

watch(syncScroll, (val) => {
  localStorage.setItem(EDITOR_SYNC_SCROLL_STORAGE_KEY, val.toString());
  emitSettingsUpdated();
  if (!isHydratingGeneralSettings && props.isOpen) {
    notifyToast(val ? '已开启同步滚动' : '已关闭同步滚动', val ? 'success' : 'warning');
  }
});

watch(editorFontFamily, (val) => {
  ensureEditorFontLoaded(val);
  localStorage.setItem(EDITOR_FONT_FAMILY_STORAGE_KEY, val);
  emitSettingsUpdated();
  if (!isHydratingGeneralSettings && props.isOpen) {
    const label = EDITOR_FONT_OPTIONS.find(o => o.value === val)?.label || val;
    notifyToast(`编辑区字体已切换为 ${label}`, 'success');
  }
});

watch(editorFontSize, (val) => {
  localStorage.setItem(EDITOR_FONT_SIZE_STORAGE_KEY, val);
  emitSettingsUpdated();
});

watch(lineNumbers, (val) => {
  localStorage.setItem('nicemd_line_numbers', val.toString());
  emitSettingsUpdated();
  if (!isHydratingGeneralSettings && props.isOpen) {
    notifyToast(val ? '已开启编辑器行号' : '已隐藏编辑器行号', val ? 'success' : 'warning');
  }
});

const activeTab = ref('general');
const hasOpenedOnce = ref(Boolean(props.isOpen));
const mobileSettingsSegIndex = computed(() => getSettingsTabGliderIndex(activeTab.value));

const hydrateSecondarySettingsTabs = (skipTab = '') => {
  if (skipTab !== 'platforms') loadConfigFromExtension();
  if (skipTab !== 'storage') {
    loadStorageConfig();
    storageTestResult.value = '';
    storageTestMsg.value = '';
    clearStorageValidationState();
  }
  if (skipTab !== 'cloud' && skipTab !== 'neon') {
    loadAllCloudConfigs();
    refreshCloudState();
    cloudProvider.value = getActiveCloudProvider();
    resetCloudTransientUi();
  }
  if (skipTab !== 'ai-detect') {
    void refreshZhuqueSettingsState();
  }
  void refreshDesktopAndLocalFolderState();
};

watch(() => props.isOpen, (newVal) => {
  if (openHydrateDeferTimer) {
    clearTimeout(openHydrateDeferTimer);
    openHydrateDeferTimer = null;
  }
  if (newVal) {
    hasOpenedOnce.value = true;
    if (props.initialTab) {
      activeTab.value = props.initialTab === 'platforms'
        ? (customPlatforms.value[0]?.id || EXAMPLE_WECHAT_PLATFORM_ID)
        : props.initialTab;
    }
    if (
      typeof window !== 'undefined' &&
      window.innerWidth <= 768 &&
      !['general', 'storage', 'cloud', 'neon', 'ai-detect', 'credentials'].includes(activeTab.value)
    ) {
      activeTab.value = 'general';
    }
    const targetTab = activeTab.value;
    // Only hydrate the immediately visible tab before Frame 1 so modal open stays instant
    if (targetTab === 'storage') {
      loadStorageConfig();
      storageTestResult.value = '';
      storageTestMsg.value = '';
      clearStorageValidationState();
    } else if (targetTab === 'cloud' || targetTab === 'neon') {
      loadAllCloudConfigs();
      refreshCloudState();
      cloudProvider.value = getActiveCloudProvider();
      resetCloudTransientUi();
    } else if (targetTab === 'ai-detect') {
      void refreshZhuqueSettingsState();
    } else if (targetTab !== 'general' && targetTab !== 'credentials') {
      loadConfigFromExtension();
    }
    isHydratingGeneralSettings = true;
    try {
      appearanceMode.value = loadAppearanceMode();
      darkThemeStyle.value = loadDarkThemeStyle();
      systemPrefersDark.value = getSystemPrefersDark();
      soundMuted.value = soundEngine.getMuteState();
      syncScroll.value = loadSyncScrollPreference();
      const editorPrefs = loadEditorPreferences();
      editorFontFamily.value = editorPrefs.fontFamilyKey;
      editorFontSize.value = editorPrefs.fontSize;
      editorFontSizeInput.value = String(editorPrefs.fontSizeNumber);
      lineNumbers.value = localStorage.getItem('nicemd_line_numbers') !== 'false';
    } finally {
      setTimeout(() => {
        isHydratingGeneralSettings = false;
      }, 0);
    }
    // Defer off-tab config hydration until after the modal enter transition settles
    openHydrateDeferTimer = setTimeout(() => {
      openHydrateDeferTimer = null;
      if (!props.isOpen) return;
      hydrateSecondarySettingsTabs(targetTab);
    }, 180);
  } else {
    commitFontSizeInput();
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('nicemd-modal-closed'));
      }, 140);
    }
  }
});

const selectPlatform = (id) => {
  soundEngine.playClick();
  activeTab.value = id;
};

const openPlatformManagement = () => {
  const currentIsValid =
    activeTab.value === EXAMPLE_WECHAT_PLATFORM_ID ||
    customPlatforms.value.some(platform => platform.id === activeTab.value);
  selectPlatform(currentIsValid ? activeTab.value : (customPlatforms.value[0]?.id || EXAMPLE_WECHAT_PLATFORM_ID));
};

function getCurrentSaveToastLabel() {
  if (activeTab.value === 'general') return '已保存通用设置';
  if (activeTab.value === 'storage') return `已保存 ${activeProviderMeta.value?.name || '图床'} 配置`;
  if (activeTab.value === 'ai-detect') return '已保存朱雀 AI 检测配置';
  if (activeTab.value === 'credentials') return '配置已保存';
  if (activeTab.value === 'cloud' || activeTab.value === 'neon') {
    const providerLabel = CLOUD_SYNC_PROVIDERS[cloudProvider.value]?.name || '云端同步';
    return `已保存 ${providerLabel} 同步配置`;
  }
  const plat = getActivePlatform();
  return plat && !plat.isExample && plat.name ? `已保存「${plat.name}」自建平台` : '配置已保存';
}

let saveFallbackTimer = null;
let saveResetTimer = null;

function clearSaveFallbackTimer() {
  if (saveFallbackTimer) {
    clearTimeout(saveFallbackTimer);
    saveFallbackTimer = null;
  }
}

function finishSaveSuccess() {
  clearSaveFallbackTimer();
  const toastMsg = getCurrentSaveToastLabel();
  const toastType = (activeTab.value === 'cloud' || activeTab.value === 'neon') ? 'sync' : 'success';
  saveStatus.value = 'success';
  soundEngine.playChime();
  notifyToast(toastMsg, toastType);
  if (saveResetTimer) clearTimeout(saveResetTimer);
  saveResetTimer = setTimeout(() => {
    saveResetTimer = null;
    if (saveStatus.value === 'success') saveStatus.value = '';
  }, 1800);
}

const handleSave = async () => {
  if (saveStatus.value === 'saving') return;
  soundEngine.playClick();
  commitFontSizeInput();

  if (activeTab.value === 'cloud' || activeTab.value === 'neon') {
    const p = cloudProvider.value;
    const cfg = cloudConfigs[p];
    if (cfg?.enabled || hasAnyCloudProviderInput(p, cfg)) {
      const check = validateCloudForm(p, { focus: true });
      if (!check.valid) {
        notifyToast('请先完善必填连接信息', 'warning');
        return;
      }
    }
  }

  saveStatus.value = 'saving';
  clearSaveFallbackTimer();

  try {
    if (storageConfig.value) {
      saveStorageConfig(await prepareSecureSave('oss', { ...storageConfig.value }));
    }
    for (const id of ALL_CLOUD_PROVIDER_IDS) {
      const cfg = cloudConfigs[id];
      if (cfg) {
        const secured = await prepareSecureSave(CLOUD_SYNC_PROVIDERS[id].secureId, { ...cfg });
        CLOUD_PROVIDER_OPS[id].saveConfig(secured);
      }
    }
    refreshCredentialSecurity();

    const currentCustom = getActivePlatform();
    if (currentCustom && !currentCustom.isExample) {
      currentCustom.updatedAt = Date.now();
    }
    const persistedCustomPlatforms = saveCustomPlatforms(customPlatforms.value);
    customPlatforms.value = persistedCustomPlatforms;
    if (currentCustom && !currentCustom.isExample) {
      const latest = persistedCustomPlatforms.find((p) => p.id === currentCustom.id);
      if (latest) realtimeSyncCustomPlatform(latest);
    }

    const persistedZhuque = saveZhuqueConfig({
      enabled: zhuqueForm.enabled,
      apiKey: zhuqueForm.apiKey,
      endpoint: zhuqueForm.endpoint,
      skipCodeAndFrontMatter: zhuqueForm.skipCodeAndFrontMatter
    });
    zhuqueForm.endpoint = persistedZhuque.endpoint;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ZHUQUE_CONFIG_UPDATED_EVENT, { detail: persistedZhuque }));
    }

    // Flush all persistent settings to Electron userData disk mirror immediately
    await flushDesktopConfigBackup();

    if (isExtensionConnected.value) {
      const fullConfig = mergeWithBuiltInPlatforms(builtInPlatforms.value, persistedCustomPlatforms);
      window.postMessage({
        type: 'NICEMD_SAVE_CONFIG',
        config: JSON.parse(JSON.stringify(fullConfig))
      }, '*');
      // Guard against silent/unresponsive bridges so the button can never hang on "保存中..."
      saveFallbackTimer = setTimeout(() => {
        if (saveStatus.value === 'saving') {
          finishSaveSuccess();
        }
      }, 900);
    } else {
      setTimeout(() => {
        if (saveStatus.value === 'saving') {
          finishSaveSuccess();
        }
      }, 220);
    }
  } catch (err) {
    clearSaveFallbackTimer();
    saveStatus.value = 'error';
    notifyToast(err?.message || '配置保存失败', 'error');
    setTimeout(() => {
      if (saveStatus.value === 'error') saveStatus.value = '';
    }, 2500);
  }
};

const handleReset = async () => {
  soundEngine.playClick('backspace');
  if (activeTab.value === 'general') {
    const ok = await showConfirm({
      title: '恢复默认通用设置',
      message: '确认恢复系统通用偏好设置为默认值吗？',
      confirmText: '恢复默认',
      danger: true
    });
    if (ok) {
      isHydratingGeneralSettings = true;
      try {
        appearanceMode.value = DEFAULT_APPEARANCE_MODE;
        darkThemeStyle.value = DEFAULT_DARK_THEME_STYLE;
        applyDarkThemeStyle(DEFAULT_DARK_THEME_STYLE, { persist: true, emit: true });
        applyAppearanceMode(DEFAULT_APPEARANCE_MODE, { persist: true, emit: true });
        soundMuted.value = false;
        syncScroll.value = true;
        editorFontFamily.value = DEFAULT_EDITOR_FONT_FAMILY_KEY;
        editorFontSize.value = DEFAULT_EDITOR_FONT_SIZE;
        editorFontSizeInput.value = String(DEFAULT_EDITOR_FONT_SIZE_NUM);
        lineNumbers.value = true;
        if (storageConfig.value.enableStorage === false) {
          storageConfig.value.enableStorage = true;
          saveStorageConfig({ ...storageConfig.value });
        }
      } finally {
        setTimeout(() => {
          isHydratingGeneralSettings = false;
        }, 0);
      }
      notifyToast('已恢复默认通用设置', 'warning');
    }
    return;
  }
  if (activeTab.value === 'storage') {
    const ok = await showConfirm({
      title: '恢复默认图床设置',
      message: '确认清空自定义图床配置并恢复默认吗？',
      confirmText: '恢复默认',
      danger: true
    });
    if (ok) {
      storageConfig.value = {
        platform: 'aliyun-oss',
        domain: '',
        bucketName: '',
        accessKey: '',
        secretKey: '',
        endPoint: '',
        basePath: '',
        enableStorage: true
      };
      saveStorageConfig({ ...storageConfig.value });
      storageTestResult.value = '';
      storageTestMsg.value = '';
      clearStorageValidationState();
      notifyToast('已恢复默认图床设置', 'warning');
    }
    return;
  }
  if (activeTab.value === 'ai-detect') {
    const ok = await showConfirm({
      title: '恢复默认 AI 检测设置',
      message: '确认清空朱雀 API Key 并恢复默认检测接口地址吗？',
      confirmText: '恢复默认',
      danger: true
    });
    if (ok) {
      zhuqueForm.enabled = false;
      zhuqueForm.apiKey = '';
      zhuqueForm.endpoint = DEFAULT_ZHUQUE_ENDPOINT;
      zhuqueForm.skipCodeAndFrontMatter = true;
      const saved = saveZhuqueConfig({ ...zhuqueForm });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(ZHUQUE_CONFIG_UPDATED_EVENT, { detail: saved }));
      }
      zhuqueTestState.value = '';
      zhuqueTestMessage.value = '';
      notifyToast('已恢复默认 AI 检测设置', 'warning');
    }
    return;
  }
  if (activeTab.value === 'credentials') {
    generatedMigrationKey.value = '';
    generatedMigrationSummary.value = [];
    migrationExportError.value = '';
    importMigrationKey.value = '';
    migrationImportStatus.value = '';
    migrationImportMsg.value = '';
    notifyToast('已清空当前密钥框', 'warning');
    return;
  }
  const currentCustom = getActivePlatform();
  if (!currentCustom || currentCustom.isExample) {
    notifyToast(currentCustom?.isExample ? '范例配置不可修改' : '暂无可重置的自建平台', 'warning');
    return;
  }
  const ok = await showConfirm({
    title: '重置自建平台模板',
    message: `确认将「${currentCustom.name || '自建平台'}」的选择器配置恢复为默认模板吗？`,
    confirmText: '恢复默认',
    danger: true
  });
  if (ok) {
    currentCustom.selectors = {
      title: 'input.title, [placeholder*="标题"]',
      editor: '[contenteditable="true"], textarea',
      format: 'text/plain'
    };
    currentCustom.updatedAt = Date.now();
    customPlatforms.value = saveCustomPlatforms(customPlatforms.value);
    realtimeSyncCustomPlatform(currentCustom);
    syncCustomPlatformsWithExtension();
    notifyToast('已重置自建平台模板', 'warning');
  }
};

const EXAMPLE_WECHAT_PLATFORM_ID = 'example_wechat';

const wechatExamplePlatform = computed(() => {
  const source = builtInPlatforms.value.find((p) => p && p.id === 'wechat') || defaultFallbackConfig[0];
  return {
    id: EXAMPLE_WECHAT_PLATFORM_ID,
    name: source.name || '微信公众号',
    color: source.color || '#07c160',
    writeUrl: source.writeUrl || 'https://mp.weixin.qq.com/',
    matchHosts: Array.isArray(source.matchHosts) ? [...source.matchHosts] : ['mp.weixin.qq.com'],
    selectors: {
      title: source.selectors?.title || '',
      editor: source.selectors?.editor || '',
      format: source.selectors?.format === 'text/html' ? 'text/html' : 'text/plain'
    },
    isExample: true
  };
});

const addCustomPlatform = () => {
  soundEngine.playClick();
  const newPlat = createDefaultCustomPlatform();
  customPlatforms.value = saveCustomPlatforms([...customPlatforms.value, newPlat]);
  activeTab.value = newPlat.id;
  realtimeSyncCustomPlatform(newPlat);
  syncCustomPlatformsWithExtension();
  notifyToast('已添加自建平台', 'success');
};

const createFromExample = () => {
  soundEngine.playClick();
  const example = wechatExamplePlatform.value;
  const base = createDefaultCustomPlatform();
  const cloned = {
    ...base,
    name: '自建平台',
    writeUrl: example.writeUrl,
    matchHosts: [...example.matchHosts],
    selectors: { ...example.selectors }
  };
  customPlatforms.value = saveCustomPlatforms([...customPlatforms.value, cloned]);
  activeTab.value = cloned.id;
  realtimeSyncCustomPlatform(cloned);
  syncCustomPlatformsWithExtension();
  notifyToast('已基于范例新建平台', 'success');
};

const deletePlatform = async (id) => {
  if (id === EXAMPLE_WECHAT_PLATFORM_ID) return;
  soundEngine.playClick('backspace');
  const ok = await showConfirm({
    title: '删除自建平台',
    message: '确定删除此自建平台吗？删除后也会同步到云端备份。',
    confirmText: '删除',
    danger: true
  });
  if (ok) {
    const idx = customPlatforms.value.findIndex(p => p.id === id);
    if (idx !== -1) {
      const removedName = customPlatforms.value[idx]?.name || '自建平台';
      const nextList = customPlatforms.value.filter(p => p.id !== id);
      customPlatforms.value = saveCustomPlatforms(nextList);
      realtimeDeleteCustomPlatform(id);
      syncCustomPlatformsWithExtension();
      if (activeTab.value === id) {
        activeTab.value = customPlatforms.value[0]?.id || EXAMPLE_WECHAT_PLATFORM_ID;
      }
      notifyToast(`已删除「${removedName}」`, 'warning');
    }
  }
};

const getActivePlatform = () => {
  if (activeTab.value === EXAMPLE_WECHAT_PLATFORM_ID) {
    return wechatExamplePlatform.value;
  }
  const found = customPlatforms.value.find(p => p.id === activeTab.value);
  if (found) return found;
  if (activeTab.value === 'platforms') {
    return customPlatforms.value[0] || wechatExamplePlatform.value;
  }
  return null;
};

// Cached computed for template bindings — avoids repeated O(n) find() calls
const activePlatform = computed(() => getActivePlatform());
const isPlatformTabActive = computed(() => activeTab.value === 'platforms' || activeTab.value === EXAMPLE_WECHAT_PLATFORM_ID || Boolean(activePlatform.value));
</script>

<template>
  <template v-if="hasOpenedOnce">
    <Transition name="nx-modal" appear>
      <div v-show="isOpen" class="modal-overlay" @click.self="emit('close')">
    <div class="modal-card settings-card nx-modal-card">
      <div class="modal-header">
        <div class="title-area">
          <Settings class="settings-gear" size="16" />
          <h2>配置中心</h2>
        </div>
        <button @click="emit('close')" class="btn-close" aria-label="关闭配置中心">
          <X size="17" />
        </button>
      </div>

      <div class="modal-body settings-body-container">
        <!-- Main settings navigation -->
        <div class="settings-sidebar">
          <div class="sidebar-title">系统设置</div>
          <div
            class="platform-list"
            :class="{ 'has-seg-glider': mobileSettingsSegIndex >= 0 }"
            :style="{ '--seg-index': Math.max(0, mobileSettingsSegIndex) }"
          >
            <span
              v-if="mobileSettingsSegIndex >= 0"
              class="settings-seg-glider"
              aria-hidden="true"
            ></span>
            <!-- General Settings Tab -->
            <button
              type="button"
              class="platform-tab-btn general-tab-btn"
              :class="{ 'is-active': activeTab === 'general' }"
              @click="selectPlatform('general')"
            >
              <Sliders size="14" class="general-indicator-icon" />
              <span class="tab-label">通用设置</span>
            </button>

            <!-- 图床设置 Tab -->
            <button
              type="button"
              class="platform-tab-btn storage-tab-btn"
              :class="{ 'is-active': activeTab === 'storage' }"
              @click="selectPlatform('storage')"
            >
              <UploadCloud size="14" class="storage-indicator-icon" />
              <span class="tab-label">图床设置</span>
            </button>

            <!-- 云端同步 Tab (TiDB & Neon & GitHub) -->
            <button
              type="button"
              class="platform-tab-btn cloud-tab-btn"
              :class="{ 'is-active': activeTab === 'cloud' || activeTab === 'neon' }"
              @click="selectPlatform('cloud')"
            >
              <Cloud size="14" class="cloud-indicator-icon" />
              <span class="tab-label">云端同步</span>
              <span v-if="isCloudSyncEnabled()" class="cloud-active-dot" title="云端同步已开启"></span>
            </button>

            <!-- AI 检测 Tab (腾讯朱雀) -->
            <button
              type="button"
              class="platform-tab-btn ai-detect-tab-btn"
              :class="{ 'is-active': activeTab === 'ai-detect' }"
              @click="selectPlatform('ai-detect')"
            >
              <ScanSearch size="14" class="ai-detect-indicator-icon" />
              <span class="tab-label">AI 检测</span>
              <span v-if="zhuqueReadyState" class="cloud-active-dot" title="朱雀 AI 检测已启用"></span>
            </button>

            <!-- 凭证加密与迁移 Tab -->
            <button
              type="button"
              class="platform-tab-btn credentials-tab-btn"
              :class="{ 'is-active': activeTab === 'credentials' }"
              @click="selectPlatform('credentials')"
            >
              <Lock size="14" class="credentials-indicator-icon" />
              <span class="tab-label">凭证迁移</span>
              <span v-if="hasPlaintextCredentials" class="credentials-warn-dot" title="发现待迁移明文密钥"></span>
            </button>

            <div class="sidebar-divider"></div>
            <div class="sidebar-title platform-management-title">内容分发</div>
            <button
              type="button"
              class="platform-tab-btn platform-management-btn"
              :class="{ 'is-active': isPlatformTabActive }"
              @click="openPlatformManagement"
            >
              <Globe size="14" />
              <span class="tab-label">分发平台</span>
            </button>

          </div>
        </div>

        <!-- Main Form Panel -->
        <!-- General Settings View -->
        <div class="settings-main-form general-settings-form" v-if="activeTab === 'general'">
          <section class="general-section">
            <div class="general-section-label">外观</div>
            <div class="general-group-card">
              <div class="general-row general-row-appearance">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">外观主题</span>
                  </div>
                  <p class="general-row-desc">
                    {{
                      appearanceMode === 'system'
                        ? '自动跟随系统浅色或暗色外观（默认）。'
                        : appearanceMode === 'dark'
                          ? '始终使用暗色主题，夜间写作更柔和。'
                          : '始终使用温润石膏浅色主题。'
                    }}
                  </p>
                </div>
                <div
                  class="appearance-segmented"
                  role="radiogroup"
                  aria-label="外观主题"
                  :style="{ '--seg-index': appearanceModeIndex }"
                >
                  <span class="appearance-seg-glider" aria-hidden="true"></span>
                  <button
                    v-for="opt in APPEARANCE_MODE_OPTIONS"
                    :key="opt.value"
                    type="button"
                    role="radio"
                    :aria-checked="appearanceMode === opt.value"
                    class="appearance-seg-btn"
                    :class="{ 'is-active': appearanceMode === opt.value }"
                    @click="selectAppearanceMode(opt.value)"
                  >
                    <Monitor v-if="opt.value === 'system'" :size="13" aria-hidden="true" />
                    <Sun v-else-if="opt.value === 'light'" :size="13" aria-hidden="true" />
                    <Moon v-else :size="13" aria-hidden="true" />
                    <span>{{ opt.shortLabel }}</span>
                  </button>
                </div>
              </div>

              <div v-if="isDarkAppearanceActive" class="general-row general-row-dark-style">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">暗色风格</span>
                  </div>
                  <p class="general-row-desc">
                    {{
                      darkThemeStyle === 'idea'
                        ? 'IntelliJ IDEA Dark 风格：深灰面板与冷调蓝高亮。'
                        : '柔和暖石墨调，减少黑底眩光与视觉疲劳。'
                    }}
                  </p>
                </div>
                <div class="dark-style-picker" role="radiogroup" aria-label="暗色风格">
                  <button
                    v-for="opt in DARK_THEME_STYLE_OPTIONS"
                    :key="opt.value"
                    type="button"
                    role="radio"
                    :aria-checked="darkThemeStyle === opt.value"
                    class="dark-style-option"
                    :class="[`is-theme-${opt.value}`, { 'is-active': darkThemeStyle === opt.value }]"
                    @click="selectDarkThemeStyle(opt.value)"
                  >
                    <span class="dark-style-swatch" aria-hidden="true">
                      <span class="dark-style-swatch-chrome"></span>
                      <span class="dark-style-swatch-canvas">
                        <span class="dark-style-swatch-accent"></span>
                      </span>
                    </span>
                    <span class="dark-style-label">{{ opt.label }}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">交互</div>
            <div class="general-group-card">
              <!-- Typist Sound Toggle -->
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">打字音效</span>
                    <Volume2 v-if="!soundMuted" :size="14" class="general-inline-icon is-active" aria-hidden="true" />
                    <VolumeX v-else :size="14" class="general-inline-icon" aria-hidden="true" />
                  </div>
                  <p class="general-row-desc">输入文字时实时合成清脆的机械键盘敲击反馈声。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="打字音效"
                    v-model="soundMuted"
                    :true-value="false"
                    :false-value="true"
                  />
                  <span class="slider"></span>
                </label>
              </div>

              <!-- Sync Scroll Toggle -->
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">同步滚动</span>
                  </div>
                  <p class="general-row-desc">滚动编辑区时，预览区按比例平滑同步滚动。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="同步滚动"
                    v-model="syncScroll"
                  />
                  <span class="slider"></span>
                </label>
              </div>

              <!-- Clipboard Image Auto Upload Toggle -->
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">剪贴板图片自动上传</span>
                    <button
                      v-if="!canAutoUpload"
                      type="button"
                      class="general-inline-action"
                      @click="selectPlatform('storage')"
                    >
                      去配置图床
                    </button>
                  </div>
                  <p class="general-row-desc">
                    {{ canAutoUpload
                      ? '粘贴图片时自动上传图床并插入 Markdown 链接。'
                      : '需先在「图床设置」完成配置后开启。' }}
                  </p>
                </div>
                <label
                  class="modern-switch"
                  :class="{ 'is-disabled': !canAutoUpload }"
                >
                  <input
                    type="checkbox"
                    aria-label="剪贴板图片自动上传"
                    :checked="autoUploadEnabled"
                    :disabled="!canAutoUpload"
                    @change="handleToggleAutoUpload"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">编辑器</div>
            <div class="general-group-card">
              <!-- Editor Font Family -->
              <div class="general-row general-row-control">
                <div class="general-row-info">
                  <label class="general-row-title" for="general-editor-font-family">编辑区字体</label>
                  <p class="general-row-desc">正文显示字体风格，切换后即时生效。</p>
                </div>
                <div class="general-select-wrap">
                  <Type class="general-select-icon" :size="14" aria-hidden="true" />
                  <select id="general-editor-font-family" v-model="editorFontFamily" class="general-select">
                    <option
                      v-for="opt in EDITOR_FONT_OPTIONS"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <ChevronDown class="general-select-chevron" :size="14" aria-hidden="true" />
                </div>
              </div>

              <!-- Font Size -->
              <div class="general-row general-row-control">
                <div class="general-row-info">
                  <label class="general-row-title" for="general-editor-font-size">字体大小</label>
                  <p class="general-row-desc">支持 {{ MIN_EDITOR_FONT_SIZE }} – {{ MAX_EDITOR_FONT_SIZE }} px，支持小数（默认 {{ DEFAULT_EDITOR_FONT_SIZE_NUM }}）。</p>
                </div>
                <div class="general-font-size-stepper">
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="isMinEditorFontSize"
                    @click="stepEditorFontSize(-0.5)"
                    aria-label="减小字号"
                  >
                    <Minus :size="13" />
                  </button>
                  <div class="stepper-value-wrap">
                    <input
                      id="general-editor-font-size"
                      type="number"
                      inputmode="decimal"
                      :value="editorFontSizeInput"
                      :min="MIN_EDITOR_FONT_SIZE"
                      :max="MAX_EDITOR_FONT_SIZE"
                      step="0.5"
                      :placeholder="String(DEFAULT_EDITOR_FONT_SIZE_NUM)"
                      @input="handleFontSizeInput"
                      @blur="commitFontSizeInput"
                      @keydown.enter="commitFontSizeInput"
                    />
                    <span class="stepper-unit">px</span>
                  </div>
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="isMaxEditorFontSize"
                    @click="stepEditorFontSize(0.5)"
                    aria-label="增大字号"
                  >
                    <Plus :size="13" />
                  </button>
                </div>
              </div>

              <!-- Line Numbers Toggle -->
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">显示行号</span>
                  </div>
                  <p class="general-row-desc">在编辑器左侧显示代码行号。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="显示行号"
                    v-model="lineNumbers"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">本地存储</div>
            <div class="general-group-card">
              <div class="general-row general-row-local-folder">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <HardDrive :size="14" class="general-inline-icon" :class="{ 'is-active': localFolderConfig.enabled }" aria-hidden="true" />
                    <span class="general-row-title">本地文件夹存储</span>
                  </div>
                  <p class="general-row-desc">
                    <template v-if="localFolderConfig.enabled">
                      <span class="local-folder-path" :title="localFolderConfig.folderPath">{{ localFolderConfig.folderPath || localFolderConfig.folderName }}</span>
                      <span v-if="localFolderLastSavedText" class="local-folder-saved-at"> · 最近写入 {{ localFolderLastSavedText }}</span>
                    </template>
                    <template v-else>
                      关联后，文档与云同步内容会自动保存到本地。
                    </template>
                  </p>
                </div>
                <div class="local-folder-actions">
                  <button
                    type="button"
                    class="local-folder-btn is-primary"
                    :disabled="localFolderBusy || !localFolderSupported"
                    @click="handlePickLocalFolder"
                  >
                    <FolderOpen :size="13" aria-hidden="true" />
                    <span>{{ localFolderConfig.enabled ? '更换目录' : '选择文件夹' }}</span>
                  </button>
                  <template v-if="localFolderConfig.enabled">
                    <button
                      type="button"
                      class="local-folder-btn"
                      :disabled="localFolderBusy"
                      @click="handleSyncLocalFolderNow"
                    >
                      立即写入
                    </button>
                    <button
                      type="button"
                      class="local-folder-btn"
                      :disabled="localFolderBusy"
                      @click="handleLoadFromLocalFolder"
                    >
                      读取目录
                    </button>
                    <button
                      v-if="localFolderDesktopSupported"
                      type="button"
                      class="local-folder-btn"
                      :disabled="localFolderBusy"
                      @click="handleOpenLocalFolder"
                      aria-label="打开本地文件夹"
                      title="在文件管理器中打开"
                    >
                      <ExternalLink :size="13" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="local-folder-btn is-danger"
                      :disabled="localFolderBusy"
                      @click="handleClearLocalFolder"
                    >
                      解除
                    </button>
                  </template>
                </div>
              </div>

              <div v-if="localFolderConfig.enabled || localFolderDesktopSupported" class="general-row general-row-local-folder">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">本地图床目录</span>
                  </div>
                  <p class="general-row-desc">
                    <span :class="localAssetsDirIsCustom ? 'local-folder-path' : ''" :title="localAssetsDirDisplay">{{ localAssetsDirDisplay }}</span>
                  </p>
                </div>
                <div class="local-folder-actions">
                  <button
                    v-if="localFolderDesktopSupported"
                    type="button"
                    class="local-folder-btn"
                    :disabled="localFolderBusy"
                    @click="handlePickLocalAssetsFolder"
                  >
                    <FolderOpen :size="13" aria-hidden="true" />
                    <span>{{ localAssetsDirIsCustom ? '更换目录' : '选择目录' }}</span>
                  </button>
                  <button
                    v-if="localFolderDesktopSupported && localAssetsDirIsAbsolute"
                    type="button"
                    class="local-folder-btn"
                    :disabled="localFolderBusy"
                    @click="handleOpenLocalAssetsFolder"
                    aria-label="打开本地图床目录"
                    title="在文件管理器中打开"
                  >
                    <ExternalLink :size="13" aria-hidden="true" />
                  </button>
                  <button
                    v-if="localAssetsDirIsCustom"
                    type="button"
                    class="local-folder-btn"
                    :disabled="localFolderBusy"
                    @click="handleResetLocalAssetsDir"
                  >
                    恢复默认
                  </button>
                </div>
              </div>

              <div v-if="localFolderConfig.enabled" class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">编辑后自动写入本地</span>
                  </div>
                  <p class="general-row-desc">文档或分组变更后自动更新该目录下的 `.md` 文件。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="编辑后自动写入本地"
                    :checked="localFolderConfig.autoSave"
                    @change="handleToggleLocalFolderAutoSave"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </section>

          <section v-if="isElectronDesktop" class="general-section">
            <div class="general-section-label">桌面客户端</div>
            <div class="general-group-card">
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">关闭窗口时进入后台</span>
                  </div>
                  <p class="general-row-desc">点击关闭按钮隐藏到系统托盘，右键托盘图标可彻底退出。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="关闭窗口时进入后台"
                    :checked="closeToTray"
                    @change="handleToggleCloseToTray"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">版本与更新</div>
            <div class="general-group-card">
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">当前版本</span>
                    <span class="general-version-tag">{{ currentAppVersionText }}</span>
                  </div>
                  <p
                    class="general-row-desc"
                    :class="{
                      'is-update-available': updateInfo?.hasUpdate,
                      'is-update-error': updateInfo?.status === 'error'
                    }"
                  >
                    {{ appUpdateStatusText }}
                  </p>
                </div>
                <button
                  type="button"
                  class="local-folder-btn"
                  :class="{ 'is-primary': updateInfo?.hasUpdate }"
                  :disabled="Boolean(updateInfo?.checking)"
                  @click="handleGeneralUpdateAction"
                >
                  <RefreshCw :size="13" :class="{ 'is-spinning': Boolean(updateInfo?.checking) }" aria-hidden="true" />
                  <span>{{ updateInfo?.checking ? '检查中…' : (updateInfo?.hasUpdate ? '查看更新' : '检查更新') }}</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        <!-- File Storage (图床) Settings -->
        <div class="settings-main-form storage-main-form" v-else-if="activeTab === 'storage'">
          <!-- Mobile Storage Platform Dropdown -->
          <div class="mobile-provider-picker storage-mobile-picker">
            <label class="mobile-provider-picker-label" for="storage-mobile-platform-select">存储平台</label>
            <div class="mobile-provider-select-wrap">
              <ProviderIcon :provider="storageConfig.platform" :size="15" class="mobile-provider-select-icon" />
              <select
                id="storage-mobile-platform-select"
                class="mobile-provider-select"
                :value="storageConfig.platform"
                @change="setStorageProvider($event.target.value)"
              >
                <option v-for="provider in storageProviders" :key="provider.id" :value="provider.id">
                  {{ provider.name }}
                </option>
              </select>
              <ChevronDown :size="14" class="mobile-provider-select-chevron" aria-hidden="true" />
            </div>
          </div>

          <div class="storage-layout">
            <!-- 存储平台导航：变窄并贴左侧 -->
            <nav class="storage-provider-nav" aria-label="图床平台">
              <div class="storage-provider-heading">存储平台</div>
              <button
                v-for="provider in storageProviders"
                :key="provider.id"
                type="button"
                class="storage-provider-option"
                :class="{ 'is-selected': provider.id === storageConfig.platform }"
                :aria-current="provider.id === storageConfig.platform ? 'page' : undefined"
                @click="setStorageProvider(provider.id)"
              >
                <ProviderIcon :provider="provider.id" :size="15" class="storage-provider-icon" />
                <span class="storage-provider-copy">
                  <strong>{{ provider.name }}</strong>
                </span>
                <Check v-if="provider.id === storageConfig.platform" size="13" class="storage-provider-check" />
              </button>
            </nav>

            <section class="storage-config-panel">
              <p class="storage-required-note">{{ activeProviderNote }}</p>
              <div v-if="storageValidationBanner" class="cloud-validation-alert storage-validation-alert" role="alert">
                <AlertCircle size="14" class="cloud-validation-icon" />
                <span>{{ storageValidationBanner }}</span>
              </div>
              <div class="storage-fields">
                <div class="form-group" v-for="field in activeStorageFields" :key="`${storageConfig.platform}-${field.key}`">
                  <label :for="`storage-field-${storageConfig.platform}-${field.key}`">
                    {{ field.label }}
                    <span v-if="field.required" class="storage-required">必填</span>
                    <span v-else class="storage-optional">可选</span>
                  </label>
                  <div
                    v-if="field.type === 'select'"
                    class="input-with-icon"
                    :class="{ 'is-invalid': Boolean(storageFieldErrors[field.key]) }"
                  >
                    <select
                      :id="`storage-field-${storageConfig.platform}-${field.key}`"
                      v-model="activeStorageProviderConfig[field.key]"
                      :aria-required="field.required ? 'true' : undefined"
                      :aria-invalid="Boolean(storageFieldErrors[field.key])"
                      @change="handleStorageFieldInput(field)"
                    >
                      <option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
                    </select>
                  </div>
                  <div
                    v-else
                    class="input-with-icon"
                    :class="{
                      'storage-secret-wrap': field.type === 'secret',
                      'is-invalid': Boolean(storageFieldErrors[field.key]),
                    }"
                  >
                    <input
                      :id="`storage-field-${storageConfig.platform}-${field.key}`"
                      :type="field.type === 'secret' ? (showSecretKey ? 'text' : 'password') : (field.type === 'url' ? 'url' : 'text')"
                      v-model="activeStorageProviderConfig[field.key]"
                      :placeholder="field.placeholder || ''"
                      :autocomplete="field.type === 'secret' ? 'new-password' : 'off'"
                      :aria-required="field.required ? 'true' : undefined"
                      :aria-invalid="Boolean(storageFieldErrors[field.key])"
                      @input="handleStorageFieldInput(field)"
                    />
                    <button v-if="field.type === 'secret'" type="button" class="secret-toggle-btn" @click="showSecretKey = !showSecretKey" :aria-label="showSecretKey ? '隐藏密钥' : '显示密钥'">
                      <Eye v-if="!showSecretKey" size="14" /><EyeOff v-else size="14" />
                    </button>
                  </div>
                  <span
                    v-if="storageFieldErrors[field.key]"
                    class="cloud-field-error storage-field-error"
                    role="alert"
                  >
                    {{ storageFieldErrors[field.key] }}
                  </span>
                  <small v-if="field.help" class="help-text">{{ field.help }}</small>
                </div>
              </div>

              <div class="storage-actions">
                <button
                  type="button"
                  @click="handleTestConnection"
                  class="btn-test-connection"
                  :class="storageTestResult"
                  :disabled="storageTestResult === 'testing'"
                >
                  <Wifi v-if="storageTestResult !== 'testing'" size="14" />
                  <span v-if="storageTestResult === ''">测试连接</span>
                  <span v-else-if="storageTestResult === 'testing'">测试中...</span>
                  <span v-else-if="storageTestResult === 'success'">连接成功</span>
                  <span v-else-if="storageTestResult === 'error'">连接失败</span>
                </button>
              </div>
              <div v-if="storageTestMsg" class="test-result-msg storage-test-result" :class="storageTestResult" role="status">{{ storageTestMsg }}</div>
            </section>
          </div>
        </div>

        <!-- Cloud Sync View (All 9 Channels: Databases, GitHub, All Object Storage Hosts) -->
        <div class="settings-main-form cloud-sync-container" v-else-if="activeTab === 'cloud' || activeTab === 'neon'">
          <!-- Mobile Cloud Sync Channel Dropdown -->
          <div class="mobile-provider-picker cloud-mobile-picker">
            <label class="mobile-provider-picker-label" for="cloud-mobile-channel-select">同步渠道</label>
            <div class="mobile-provider-select-wrap">
              <ProviderIcon :provider="cloudProvider" :size="15" class="mobile-provider-select-icon" />
              <select
                id="cloud-mobile-channel-select"
                class="mobile-provider-select"
                :value="cloudProvider"
                @change="setCloudProvider($event.target.value)"
              >
                <optgroup
                  v-for="group in CLOUD_SYNC_PROVIDER_GROUPS"
                  :key="group.id"
                  :label="group.label"
                >
                  <option
                    v-for="pid in group.providerIds"
                    :key="pid"
                    :value="pid"
                  >
                    {{ CLOUD_SYNC_PROVIDERS[pid].name }}{{ isProviderSyncActive(pid) ? ' (已启用)' : '' }}
                  </option>
                </optgroup>
              </select>
              <ChevronDown :size="14" class="mobile-provider-select-chevron" aria-hidden="true" />
            </div>
          </div>

          <div class="cloud-sync-layout">
            <!-- Left Grouped Channel Rail -->
            <nav class="cloud-channel-nav" aria-label="云端同步渠道">
              <div
                v-for="group in CLOUD_SYNC_PROVIDER_GROUPS"
                :key="group.id"
                class="cloud-channel-group"
              >
                <div class="cloud-channel-group-label">{{ group.label }}</div>
                <div class="cloud-channel-group-list">
                  <button
                    v-for="pid in group.providerIds"
                    :key="pid"
                    type="button"
                    class="cloud-channel-item"
                    :class="{
                      'is-selected': cloudProvider === pid,
                      'is-enabled': isProviderSyncActive(pid),
                    }"
                    :aria-current="cloudProvider === pid ? 'page' : undefined"
                    @click="setCloudProvider(pid)"
                  >
                    <ProviderIcon :provider="pid" :size="15" class="cloud-channel-icon" />
                    <span class="cloud-channel-name">{{ CLOUD_SYNC_PROVIDERS[pid].name }}</span>
                    <span v-if="isProviderSyncActive(pid)" class="cloud-channel-state">启用</span>
                    <Check v-else-if="cloudProvider === pid" size="13" class="cloud-channel-check" />
                  </button>
                </div>
              </div>
            </nav>

            <!-- Right Configuration Workspace -->
            <div class="cloud-sync-main">
              <div v-if="!currentCloudPanel.active" class="cloud-local-fallback-note">
                <span>不想配置云同步？可直接使用本地文件夹保存全部 Markdown 文档。</span>
                <button type="button" class="general-inline-action" @click="selectPlatform('general')">
                  前往选择文件夹
                </button>
              </div>
              <!-- 1. Sync Status & Auto-Sync Control -->
              <div class="cloud-switch-card">
                <div class="cloud-sync-state-row">
                  <div class="switch-card-info">
                    <div class="switch-title-row">
                      <span class="switch-title">{{ currentCloudMeta.name }}</span>
                      <span
                        class="sync-state-text"
                        :class="{
                          'is-active': currentCloudPanel.active,
                          'is-ready': !currentCloudPanel.active && currentCloudPanel.hasCred,
                        }"
                      >
                        {{ currentCloudPanel.active ? '已启用' : (currentCloudPanel.hasCred ? '已配置' : '待配置') }}
                      </span>
                    </div>
                    <div class="switch-desc">{{ currentCloudPanel.statusDesc }}</div>
                  </div>
                  <button
                    type="button"
                    class="sync-state-button"
                    :class="{ 'is-active': currentCloudPanel.active }"
                    @click="handleToggleCurrentProvider(cloudProvider)"
                  >
                    {{ currentCloudPanel.active ? '停用' : '启用同步' }}
                  </button>
                </div>
                <div class="sync-settings-divider"></div>
                <div class="cloud-sync-auto-row">
                  <div class="switch-card-info">
                    <div class="switch-title">编辑后自动同步</div>
                    <div class="switch-desc">{{ currentCloudPanel.autoDesc }}</div>
                  </div>
                  <label class="modern-switch">
                    <input
                      type="checkbox"
                      v-model="currentCloudConfig.autoSync"
                      :disabled="!currentCloudPanel.active"
                    />
                    <span class="slider"></span>
                  </label>
                </div>
                <template v-if="cloudProvider === 'github'">
                  <div class="sync-settings-divider"></div>
                  <div class="cloud-sync-interval-row">
                    <div class="switch-card-info">
                      <label class="switch-title" for="github-auto-sync-interval">自动同步间隔</label>
                      <div class="switch-desc">合并多次编辑为单次提交，切出或关闭页面时自动补发。</div>
                    </div>
                    <select
                      id="github-auto-sync-interval"
                      v-model.number="cloudConfigs.github.autoSyncDebounceMs"
                      class="sync-interval-select"
                      :disabled="!currentCloudPanel.active || !currentCloudConfig.autoSync"
                      aria-label="GitHub 自动同步间隔"
                    >
                      <option
                        v-for="opt in GITHUB_AUTO_SYNC_INTERVAL_OPTIONS"
                        :key="opt.value"
                        :value="opt.value"
                      >
                        {{ opt.label }}
                      </option>
                    </select>
                  </div>
                </template>
              </div>

              <!-- 2. Schema-Driven Connection Form with Required & Format Validation -->
              <div class="cloud-config-card">
                <div class="config-card-header">
                  <div class="header-title-wrap">
                    <ProviderIcon :provider="cloudProvider" :size="15" />
                    <span class="config-title">连接配置</span>
                  </div>
                  <div class="connection-header-actions">
                    <button
                      v-if="currentCloudReuseState.supported"
                      type="button"
                      class="btn-quick-fill"
                      :class="{ 'is-muted': !currentCloudReuseState.available }"
                      @click="handleReuseImageHostConfig(cloudProvider)"
                      :title="currentCloudReuseState.available ? `从图床设置导入 ${currentCloudMeta.name} 配置` : `图床设置中尚未配置 ${currentCloudMeta.name}`"
                    >
                      <span>复用图床配置</span>
                    </button>
                    <button
                      type="button"
                      @click="handleTestCloudProvider(cloudProvider)"
                      class="btn-cloud-test connection-test-btn"
                      :class="currentCloudUi.testResult"
                      :disabled="currentCloudUi.testResult === 'testing'"
                    >
                      <RefreshCw v-if="currentCloudUi.testResult === 'testing'" size="13" class="animate-spin" />
                      <Wifi v-else size="13" />
                      <span>{{ currentCloudUi.testResult === 'testing' ? '测试中' : currentCloudUi.testResult === 'success' ? '已连接' : currentCloudUi.testResult === 'error' ? '重试' : '测试连接' }}</span>
                    </button>
                    <button
                      v-if="currentCloudHasAnyInput"
                      type="button"
                      class="connection-clear-btn"
                      @click="handleClearCloudProvider(cloudProvider)"
                    >
                      清空
                    </button>
                  </div>
                </div>

                <!-- Validation Summary Alert -->
                <div v-if="cloudValidationBanner" class="cloud-validation-alert" role="alert">
                  <AlertCircle size="14" class="cloud-validation-icon" />
                  <span>{{ cloudValidationBanner }}</span>
                </div>

                <!-- Fields Grid -->
                <div class="cloud-fields-grid">
                  <div
                    v-for="field in currentCloudMeta.fields"
                    :key="`${cloudProvider}-${field.key}`"
                    class="cloud-field-item"
                    :class="{ 'is-full': field.fullWidth }"
                  >
                    <label
                      class="cloud-field-label"
                      :for="`cloud-field-${cloudProvider}-${field.key}`"
                    >
                      <span>{{ field.label }}</span>
                      <span v-if="field.required" class="field-required-mark" aria-hidden="true">*</span>
                      <span v-else class="field-optional-tag">可选</span>
                    </label>

                    <div
                      class="modern-input-group"
                      :class="{ 'is-invalid': Boolean(cloudFieldErrors[field.key]) }"
                    >
                      <select
                        v-if="field.type === 'select'"
                        :id="`cloud-field-${cloudProvider}-${field.key}`"
                        v-model="currentCloudConfig[field.key]"
                        class="modern-code-select"
                        :aria-invalid="Boolean(cloudFieldErrors[field.key])"
                        @change="handleCloudFieldInput(cloudProvider, field)"
                      >
                        <option v-for="opt in field.options" :key="opt.value" :value="opt.value">
                          {{ opt.label }}
                        </option>
                      </select>

                      <template v-else>
                        <input
                          :id="`cloud-field-${cloudProvider}-${field.key}`"
                          :type="field.type === 'secret' ? (isCloudSecretVisible(cloudProvider, field.key) ? 'text' : 'password') : (field.type === 'url' ? 'url' : 'text')"
                          v-model="currentCloudConfig[field.key]"
                          :placeholder="field.placeholder || ''"
                          class="modern-code-input"
                          spellcheck="false"
                          :autocomplete="field.type === 'secret' ? 'new-password' : 'off'"
                          :aria-required="field.required ? 'true' : undefined"
                          :aria-invalid="Boolean(cloudFieldErrors[field.key])"
                          @input="handleCloudFieldInput(cloudProvider, field)"
                          @blur="handleCloudFieldBlur(cloudProvider, field)"
                        />
                        <button
                          v-if="field.type === 'secret'"
                          type="button"
                          class="input-suffix-action"
                          @click="toggleCloudSecretVisible(cloudProvider, field.key)"
                          :aria-label="isCloudSecretVisible(cloudProvider, field.key) ? '隐藏密钥' : '显示密钥'"
                        >
                          <Eye v-if="!isCloudSecretVisible(cloudProvider, field.key)" size="13" />
                          <EyeOff v-else size="13" />
                        </button>
                      </template>
                    </div>

                    <span
                      v-if="cloudFieldErrors[field.key]"
                      class="cloud-field-error"
                      role="alert"
                    >
                      {{ cloudFieldErrors[field.key] }}
                    </span>
                  </div>
                </div>

                <div class="config-helper-row">
                  <span class="helper-syntax">{{ currentCloudMeta.helperText }}</span>
                </div>

                <div v-if="currentCloudUi.testMsg" class="connection-test-result" :class="currentCloudUi.testResult">
                  <span>{{ currentCloudUi.testMsg }}</span>
                  <div v-if="currentCloudUi.info" class="cloud-test-metrics">
                    <span>{{ currentCloudUi.info.docCount }} 篇文档</span>
                    <span>·</span>
                    <span>{{ currentCloudUi.info.groupCount }} 个分组</span>
                    <span>·</span>
                    <span>{{ currentCloudUi.info.historyCount }} 条历史</span>
                    <span>·</span>
                    <span>{{ currentCloudUi.info.themeCount }} 个主题</span>
                    <template v-if="typeof currentCloudUi.info.platformCount === 'number'">
                      <span>·</span>
                      <span>{{ currentCloudUi.info.platformCount }} 个自建平台</span>
                    </template>
                    <template v-if="currentCloudUi.info.objectKey">
                      <span>·</span>
                      <span class="metric-mono">{{ currentCloudUi.info.objectKey }}</span>
                    </template>
                  </div>
                </div>
              </div>

              <!-- 3. Data Operations -->
              <details class="cloud-ops-box" :open="currentCloudPanel.hasCred">
                <summary class="ops-header">
                  <Cloud size="14" class="text-primary" />
                  <span class="ops-title">手动同步与恢复</span>
                  <ChevronDown size="14" class="ops-chevron" />
                </summary>

                <div class="ops-cards-grid">
                  <div class="ops-card card-sync">
                    <div class="ops-card-top">
                      <RefreshCw size="14" class="ops-inline-icon" />
                      <div class="ops-card-title">双向同步</div>
                    </div>
                    <p class="ops-card-desc">合并本地和云端的最新内容。</p>
                    <button
                      type="button"
                      @click="handleTwoWaySyncProvider(cloudProvider)"
                      class="ops-action-btn"
                      :disabled="currentCloudUi.syncResult === 'syncing'"
                    >
                      <RefreshCw size="13" :class="{ 'animate-spin': currentCloudUi.syncResult === 'syncing' }" />
                      <span>立即同步</span>
                    </button>
                  </div>

                  <div class="ops-card card-push">
                    <div class="ops-card-top">
                      <FolderUp size="14" class="ops-inline-icon" />
                      <div class="ops-card-title">{{ cloudProvider === 'github' ? '推送到仓库' : '备份到云端' }}</div>
                    </div>
                    <p class="ops-card-desc">{{ currentCloudPanel.pushDesc }}</p>
                    <button
                      type="button"
                      @click="handlePushCloudProvider(cloudProvider)"
                      class="ops-action-btn"
                      :disabled="currentCloudUi.syncResult === 'syncing'"
                    >
                      <FolderUp size="13" />
                      <span>{{ cloudProvider === 'github' ? '立即推送' : '开始备份' }}</span>
                    </button>
                  </div>

                  <div class="ops-card card-pull">
                    <div class="ops-card-top">
                      <FolderDown size="14" class="ops-inline-icon" />
                      <div class="ops-card-title">{{ cloudProvider === 'github' ? '从仓库拉取' : '从云端恢复' }}</div>
                    </div>
                    <p class="ops-card-desc">{{ currentCloudPanel.pullDesc }}</p>
                    <button
                      type="button"
                      @click="handlePullCloudProvider(cloudProvider)"
                      class="ops-action-btn"
                      :disabled="currentCloudUi.syncResult === 'syncing'"
                    >
                      <FolderDown size="13" />
                      <span>{{ cloudProvider === 'github' ? '拉取还原' : '恢复数据' }}</span>
                    </button>
                  </div>
                </div>

                <div v-if="cloudProvider === 'github'" class="github-maintenance-bar">
                  <div class="github-maintenance-info">
                    <div class="github-maintenance-title">压缩提交历史</div>
                    <div class="github-maintenance-desc">保留当前全部文档，将分支历史合并为 1 条最新快照。</div>
                  </div>
                  <button
                    type="button"
                    class="github-squash-btn"
                    @click="handleSquashGithubHistory"
                    :disabled="currentCloudUi.syncResult === 'syncing'"
                  >
                    <RotateCcw size="13" :class="{ 'animate-spin': currentCloudUi.syncResult === 'syncing' }" />
                    <span>压缩历史</span>
                  </button>
                </div>

                <div v-if="currentCloudUi.syncMsg" class="cloud-result-banner mt-3" :class="currentCloudUi.syncResult">
                  {{ currentCloudUi.syncMsg }}
                </div>
              </details>
            </div>
          </div>
        </div>

        <!-- Custom Platform Config View (With Built-in WeChat Reference Example) -->
        <div class="settings-main-form publishing-settings-main" v-else-if="isPlatformTabActive">
          <div class="publishing-settings-layout">
            <div class="publishing-platform-nav" aria-label="分发平台列表">
              <div class="publishing-platform-heading">分发平台</div>
              <button
                type="button"
                class="publishing-platform-tab is-example-tab"
                :class="{ 'is-active': activePlatform?.id === wechatExamplePlatform.id }"
                @click="selectPlatform(wechatExamplePlatform.id)"
              >
                <span class="color-indicator" :style="{ backgroundColor: wechatExamplePlatform.color }"></span>
                <span class="tab-label">{{ wechatExamplePlatform.name }}</span>
                <span class="publishing-example-tag">范例</span>
              </button>
              <button
                v-for="plat in customPlatforms"
                :key="plat.id"
                type="button"
                class="publishing-platform-tab"
                :class="{ 'is-active': activeTab === plat.id }"
                @click="selectPlatform(plat.id)"
              >
                <span class="color-indicator" :style="{ backgroundColor: plat.color }"></span>
                <span class="tab-label">{{ plat.name || '分发平台' }}</span>
              </button>
              <button type="button" @click="addCustomPlatform" class="btn-add-platform">
                <Plus size="14" />
                <span>新建分发平台</span>
              </button>
            </div>

            <div class="publishing-config-form" :class="{ 'is-example': activePlatform.isExample }" v-if="activePlatform">
              <div class="publishing-config-actions" :class="{ 'is-example': activePlatform.isExample }">
                <template v-if="activePlatform.isExample">
                  <span class="publishing-example-note">内置范例，仅供对照填写</span>
                  <button
                    type="button"
                    @click="createFromExample"
                    class="btn-clone-example"
                  >
                    <Copy size="13" />
                    <span>以此新建</span>
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  @click="deletePlatform(activePlatform.id)"
                  class="btn-delete-plat"
                  title="删除分发平台"
                >
                  <Trash2 size="14" />
                  <span>删除</span>
                </button>
              </div>

              <div class="form-grid">
                <!-- Platform Display Name -->
                <div class="form-group">
                  <label>平台展示名称</label>
                  <div class="input-with-icon">
                    <Sliders class="input-icon" size="14" />
                    <input
                      type="text"
                      :value="activePlatform.name"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.name = e.target.value; }"
                      placeholder="例如：独立博客 / 内部知识库"
                    />
                  </div>
                </div>

                <!-- Platform Accent Color -->
                <div class="form-group">
                  <label>品牌标识色</label>
                  <div class="color-picker-group">
                    <input
                      type="color"
                      :value="activePlatform.color"
                      :disabled="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.color = e.target.value; }"
                      class="color-input-picker"
                    />
                    <input
                      type="text"
                      :value="activePlatform.color"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.color = e.target.value; }"
                      placeholder="#0ea5e9"
                      class="color-text-input"
                    />
                  </div>
                </div>

                <!-- Launch URL -->
                <div class="form-group span-2">
                  <label>编辑器创作页面</label>
                  <div class="input-with-icon">
                    <Globe class="input-icon" size="14" />
                    <input
                      type="text"
                      :value="activePlatform.writeUrl"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.writeUrl = e.target.value; }"
                      placeholder="https://..."
                    />
                  </div>
                  <small class="help-text">发布时自动打开的创作页地址</small>
                </div>

                <!-- Target Match Hosts -->
                <div class="form-group span-2">
                  <label>注入域名白名单</label>
                  <div class="input-with-icon">
                    <Globe class="input-icon" size="14" />
                    <input
                      type="text"
                      :value="(activePlatform.matchHosts || []).join(', ')"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.matchHosts = e.target.value.split(',').map(s => s.trim()).filter(Boolean); }"
                      placeholder="blog.example.com, cms.example.com"
                    />
                  </div>
                  <small class="help-text">允许自动填装的域名，逗号分隔</small>
                </div>

                <!-- Title Selector -->
                <div class="form-group span-2">
                  <label>文章标题 DOM 选择器</label>
                  <div class="input-with-icon">
                    <Code class="input-icon" size="14" />
                    <input
                      type="text"
                      :value="activePlatform.selectors.title"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.selectors.title = e.target.value; }"
                      placeholder="input#title, .title-input"
                    />
                  </div>
                  <small class="help-text">定位标题输入框的 CSS 选择器，逗号分隔备选</small>
                </div>

                <!-- Editor Selector -->
                <div class="form-group span-2">
                  <label>编辑器主体 DOM 选择器</label>
                  <div class="input-with-icon">
                    <Code class="input-icon" size="14" />
                    <input
                      type="text"
                      :value="activePlatform.selectors.editor"
                      :readonly="activePlatform.isExample"
                      @input="e => { if (!activePlatform.isExample) activePlatform.selectors.editor = e.target.value; }"
                      placeholder=".ProseMirror, [contenteditable='true'], textarea"
                    />
                  </div>
                  <small class="help-text">定位正文编辑区的 CSS 选择器</small>
                </div>

                <!-- Inject Format -->
                <div class="form-group">
                  <label>填装格式</label>
                  <select
                    :value="activePlatform.selectors.format"
                    :disabled="activePlatform.isExample"
                    @change="e => { if (!activePlatform.isExample) activePlatform.selectors.format = e.target.value; }"
                    class="format-select"
                  >
                    <option value="text/plain">纯文本 / Markdown (text/plain)</option>
                    <option value="text/html">富文本 / HTML (text/html)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- AI 检测 (腾讯朱雀) View -->
        <div class="settings-main-form general-settings-form ai-detect-settings-form" v-else-if="activeTab === 'ai-detect'">
          <section class="general-section">
            <div class="general-section-label">检测引擎</div>
            <div class="general-group-card">
              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">腾讯朱雀 AI 文本检测</span>
                    <span v-if="zhuqueReadyState" class="ai-detect-ready-badge">已就绪</span>
                  </div>
                  <p class="general-row-desc">启用后设为默认引擎，可在编辑器顶部工具栏一键检测并三色标注段落。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="启用腾讯朱雀 AI 检测并设为默认"
                    v-model="zhuqueForm.enabled"
                  />
                  <span class="slider"></span>
                </label>
              </div>

              <div class="general-row">
                <div class="general-row-info">
                  <div class="general-row-title-line">
                    <span class="general-row-title">跳过代码块与 Front Matter</span>
                  </div>
                  <p class="general-row-desc">仅检测正文段落，减少代码与文档头部的误判干扰。</p>
                </div>
                <label class="modern-switch">
                  <input
                    type="checkbox"
                    aria-label="跳过代码块与 Front Matter"
                    v-model="zhuqueForm.skipCodeAndFrontMatter"
                  />
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">接口凭据</div>
            <div class="general-group-card ai-detect-cred-card">
              <div class="form-group">
                <div class="ai-detect-field-head">
                  <label for="zhuque-api-key-input">API Key</label>
                  <span class="ai-detect-field-tag">MAKERS_MODELS_KEY</span>
                </div>
                <div class="ai-detect-password-wrap">
                  <input
                    id="zhuque-api-key-input"
                    :type="showZhuqueApiKey ? 'text' : 'password'"
                    v-model="zhuqueForm.apiKey"
                    autocomplete="off"
                    spellcheck="false"
                    :placeholder="zhuqueServerHasDefaultKey ? '服务端已配置默认密钥（填写可覆盖）' : '输入 EdgeOne Makers API Key'"
                  />
                  <button
                    type="button"
                    class="ai-detect-eye-btn"
                    :aria-label="showZhuqueApiKey ? '隐藏密钥' : '显示密钥'"
                    @click="showZhuqueApiKey = !showZhuqueApiKey"
                  >
                    <EyeOff v-if="showZhuqueApiKey" :size="15" />
                    <Eye v-else :size="15" />
                  </button>
                </div>
                <small v-if="zhuqueServerHasDefaultKey" class="help-text">
                  检测到服务端默认密钥，留空即可直接调用。
                </small>
              </div>

              <div class="form-group">
                <div class="ai-detect-field-head">
                  <label for="zhuque-endpoint-input">检测接口地址</label>
                  <button
                    v-if="zhuqueForm.endpoint !== DEFAULT_ZHUQUE_ENDPOINT"
                    type="button"
                    class="general-inline-action"
                    @click="resetZhuqueEndpointToDefault"
                  >
                    恢复默认
                  </button>
                </div>
                <input
                  id="zhuque-endpoint-input"
                  type="url"
                  v-model="zhuqueForm.endpoint"
                  autocomplete="off"
                  spellcheck="false"
                  :placeholder="DEFAULT_ZHUQUE_ENDPOINT"
                />
                <small class="help-text">默认走腾讯 EdgeOne Makers 网关（HTTPS），请求经本地/服务端安全转发。</small>
              </div>

              <div class="ai-detect-test-row">
                <button
                  type="button"
                  class="btn-test-connection ai-detect-test-btn"
                  :disabled="zhuqueTesting"
                  @click="handleTestZhuqueConnection"
                >
                  <RefreshCw v-if="zhuqueTesting" :size="14" class="spin-icon" />
                  <Wifi v-else :size="14" />
                  <span>{{ zhuqueTesting ? '检测连接中...' : '测试连接' }}</span>
                </button>
                <span
                  v-if="zhuqueTestMessage"
                  class="ai-detect-test-msg"
                  :class="zhuqueTestState === 'success' ? 'is-success' : 'is-error'"
                >
                  {{ zhuqueTestMessage }}
                </span>
              </div>
            </div>
          </section>
        </div>

        <!-- 凭证加密与迁移 View -->
        <div class="settings-main-form general-settings-form credentials-settings-form" v-else-if="activeTab === 'credentials'">
          <section class="general-section">
            <div class="general-section-label">跨设备迁移密钥</div>
            <div class="general-group-card credentials-migration-card">
              <!-- Export Key -->
              <div class="migration-block">
                <div class="migration-block-head">
                  <div>
                    <div class="general-row-title">生成迁移密钥</div>
                    <p class="general-row-desc">将当前图床、云端同步与 AI 检测配置打包为 EasyMD 专属加密密钥。</p>
                  </div>
                  <button
                    type="button"
                    class="migration-primary-btn"
                    :disabled="isGeneratingMigrationKey || exportableCredentialItems.length === 0"
                    @click="handleGenerateMigrationKey"
                  >
                    <KeyRound :size="13.5" />
                    <span>{{ isGeneratingMigrationKey ? '生成中…' : (generatedMigrationKey ? '重新生成' : '生成密钥') }}</span>
                  </button>
                </div>

                <div class="migration-detected-line">
                  <template v-if="exportableCredentialItems.length > 0">
                    已包含：{{ exportableCredentialItems.join('、') }}
                  </template>
                  <template v-else>
                    暂无可导出的凭证配置
                  </template>
                </div>

                <div v-if="migrationExportError" class="migration-status-msg is-error">
                  {{ migrationExportError }}
                </div>

                <div v-if="generatedMigrationKey" class="migration-key-output">
                  <textarea
                    class="migration-key-textarea"
                    :value="generatedMigrationKey"
                    readonly
                    rows="3"
                    spellcheck="false"
                    aria-label="已生成的迁移密钥"
                    @focus="e => e.target.select()"
                  ></textarea>
                  <div class="migration-key-toolbar">
                    <button type="button" class="migration-secondary-btn" @click="handleCopyMigrationKey">
                      <Check v-if="migrationKeyCopied" :size="13.5" />
                      <Copy v-else :size="13.5" />
                      <span>{{ migrationKeyCopied ? '已复制' : '复制密钥' }}</span>
                    </button>
                    <button type="button" class="migration-secondary-btn" @click="handleDownloadMigrationKey">
                      <Download :size="13.5" />
                      <span>下载文件</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Import Key -->
              <div class="migration-block migration-block-divider">
                <div class="migration-block-head">
                  <div>
                    <div class="general-row-title">导入迁移密钥</div>
                    <p class="general-row-desc">粘贴其他设备导出的密钥，自动解密并填入对应配置项。</p>
                  </div>
                  <button
                    type="button"
                    class="migration-secondary-btn"
                    :disabled="isImportingMigrationKey"
                    @click="triggerImportMigrationFile"
                  >
                    <Upload :size="13.5" />
                    <span>选择文件</span>
                  </button>
                  <input
                    ref="migrationFileInputRef"
                    type="file"
                    accept=".emdkey,.txt"
                    class="sr-only-file-input"
                    @change="handleImportMigrationFile"
                  />
                </div>

                <textarea
                  v-model="importMigrationKey"
                  class="migration-key-textarea"
                  rows="3"
                  spellcheck="false"
                  placeholder="粘贴 EMDKEY1.… 迁移密钥"
                  aria-label="粘贴迁移密钥"
                ></textarea>

                <div class="migration-import-actions">
                  <button
                    type="button"
                    class="migration-primary-btn"
                    :disabled="isImportingMigrationKey || !importMigrationKey.trim()"
                    @click="handleImportMigrationKey"
                  >
                    <KeyRound :size="13.5" />
                    <span>{{ isImportingMigrationKey ? '解密中…' : '解密并填入' }}</span>
                  </button>
                  <span
                    v-if="migrationImportMsg"
                    class="migration-status-msg"
                    :class="migrationImportStatus === 'success' ? 'is-success' : 'is-error'"
                  >
                    {{ migrationImportMsg }}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section class="general-section">
            <div class="general-section-label">本地密钥加密状态</div>
            <div class="general-group-card credentials-local-card">
              <p class="credential-security-desc">
                新保存的密钥自动加密存储（桌面端系统密钥库，网页端浏览器加密）。
              </p>
              <div class="credential-security-rows">
                <div v-for="item in credentialSecurity" :key="item.id" class="credential-security-row">
                  <span class="credential-security-label">{{ item.label }}</span>
                  <span v-if="!item.configured" class="credential-security-text is-unset">未配置</span>
                  <span v-else-if="item.secured && !item.legacyPlaintext" class="credential-security-text is-secured">已加密</span>
                  <span v-else class="credential-security-text is-plaintext">明文 · 建议迁移</span>
                </div>
              </div>
              <div class="credential-security-actions">
                <button
                  type="button"
                  class="credential-migrate-btn"
                  :disabled="isMigratingCredentials || !hasPlaintextCredentials"
                  @click="handleMigrateCredentials"
                >
                  {{ isMigratingCredentials ? '迁移中…' : '一键迁移明文密钥' }}
                </button>
                <span v-if="credentialMigrateMsg" class="credential-migrate-msg">{{ credentialMigrateMsg }}</span>
              </div>
            </div>
          </section>
        </div>

        <div class="settings-main-form empty-form-state" v-else>
          <Info size="24" />
          <p>请在左侧选择配置项</p>
        </div>
      </div>

      <div class="modal-footer">
        <div class="connection-status">
          <span class="status-dot" :class="{ 'is-connected': isElectronDesktop || isExtensionConnected }"></span>
          <span v-if="isElectronDesktop">桌面客户端已就绪 · 配置自动持久保存</span>
          <span v-else>插件连接状态：{{ isExtensionConnected ? '已建立安全信道' : '离线 (本地模式)' }}</span>
        </div>
        
        <div class="footer-actions">
          <button @click="handleReset" class="btn-secondary-action">
            <RotateCcw size="14" />
            <span>恢复默认</span>
          </button>
          
          <button @click="handleSave" class="btn-save-settings" :class="saveStatus" :disabled="saveStatus === 'saving'">
            <Save v-if="saveStatus !== 'success'" size="14" />
            <span v-if="saveStatus === ''">保存配置</span>
            <span v-else-if="saveStatus === 'saving'">保存中...</span>
            <span v-else-if="saveStatus === 'success'">{{ activeTab === 'storage' ? '图床配置已保存' : activeTab === 'ai-detect' ? '检测配置已保存' : (activeTab === 'cloud' || activeTab === 'neon') ? '云端配置已保存' : '配置已保存' }}</span>
            <span v-else-if="saveStatus === 'error'">保存失败</span>
          </button>
        </div>
      </div>
    </div>
  </div>
    </Transition>
  </template>
</template>

<style scoped src="./SettingsModal.css"></style>
