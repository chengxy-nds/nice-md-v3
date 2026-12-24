<script setup>
import { ref, reactive, onMounted, onUnmounted, computed, watch } from 'vue';
import { 
  X, 
  Play, 
  CheckCircle,
  CheckCircle2,
  ExternalLink, 
  Copy,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCw,
  Image as ImageIcon,
  Sparkles,
  Upload,
  Check,
  RefreshCw,
  SlidersHorizontal,
  Send,
  ShieldCheck,
  FileText,
  Layers,
  Maximize2,
  Search,
  ArrowUpRight,
  Settings2,
  Globe
} from '@lucide/vue';
import { soundEngine } from '../utils/synthAudio';
import { compileToWeChatHtml, stripOssProcessFromHtml } from '../utils/wechatStyles';
import { themes } from '../utils/themePresets';
import { resolveEffectivePreviewStyles, resolveEffectiveCustomCss } from '../utils/previewStyles';
import { fireConfetti } from '../utils/celebrate';
import { logger } from '../utils/logger.js';
import {
  MANAGE_CATEGORIES,
  MANAGE_STATUS_FILTERS,
  isPlatformShown,
  getManageCategoryLabel,
  filterAndPartitionManagePlatforms,
  resolveUserEnabledMap,
} from '../utils/platformManageFilter.js';
import coverAlpineDawn from '../assets/images/cover_alpine_dawn_1797416586461.jpg';
import coverStudioDesk from '../assets/images/cover_studio_desk_1797416548833.jpg';
import coverNightHorizon from '../assets/images/cover_night_horizon_1797416548243.jpg';
import coverSilkAbstract from '../assets/images/cover_silk_abstract_1797416549945.jpg';
import {
  computeBatchLaunchProgress,
  advanceLiquidProgress,
  resolveLiquidButtonStatus,
  formatLaunchButtonLabel,
} from '../utils/launchProgress';
import { runPublishHealthCheck } from '../utils/publishHealthCheck';
import LiquidPublishButton from './LiquidPublishButton.vue';

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  articleTitle: {
    type: String,
    default: ''
  },
  markdown: {
    type: String,
    default: ''
  },
  html: {
    type: String,
    default: ''
  },
  themeId: {
    type: String,
    default: 'raw-markdown'
  },
  codeThemeId: {
    type: String,
    default: 'mdnice-classic'
  },
  customStyles: {
    type: Object,
    default: () => ({})
  },
  imageOverrides: {
    type: Object,
    default: () => ({})
  }
});

const emit = defineEmits(['close']);

// ── State ──
const isLaunching = ref(false);
const isFinished = ref(false);
const isLaunchCompleteHold = ref(false);
const launchBatchIds = ref([]);
const launchDisplayProgress = ref(0);
let launchProgressTimer = null;
let launchReachFullFallbackTimer = null;
let launchCompleteHoldTimer = null;
let awaitingReachFull = false;

const clearLaunchVisualTimers = () => {
  awaitingReachFull = false;
  if (launchProgressTimer) {
    clearInterval(launchProgressTimer);
    launchProgressTimer = null;
  }
  if (launchReachFullFallbackTimer) {
    clearTimeout(launchReachFullFallbackTimer);
    launchReachFullFallbackTimer = null;
  }
  if (launchCompleteHoldTimer) {
    clearTimeout(launchCompleteHoldTimer);
    launchCompleteHoldTimer = null;
  }
};

const isCheckingLogins = ref(false);
const isExtensionInstalled = ref(false);
const showManagementMenu = ref(false);
const showExtensionTip = ref(false);
const channelFilter = ref('all'); // 'all' | 'logged' | 'unlogged'
const channelFilterIndex = computed(() => {
  if (channelFilter.value === 'logged') return 1;
  if (channelFilter.value === 'unlogged') return 2;
  return 0;
});
const checkProgress = reactive({ completed: 0, total: 0 });
const lastCheckedAt = ref(0);
let activeCheckRequestId = 0;
let activeCheckScope = 'visible';
let checkWatchdogTimer = null;
let pendingLoginPlatformId = null;
let lastFocusWechatCheckAt = 0;
const lastPushUpdatedAt = Object.create(null);
let pendingPingResolvers = [];
const cachedStatusesMap = reactive({});

// Publishing settings state
const isScheduled = ref(false);
const scheduledTime = ref('');
const isOriginalDeclaration = ref(true);
const customCoverUrl = ref('');
const hasNoCover = ref(false);
const fileInputRef = ref(null);

// Preset curated covers (bundled locally so desktop/offline clients never fail to load)
const presetCovers = [
  coverAlpineDawn,
  coverStudioDesk,
  coverNightHorizon,
  coverSilkAbstract
];

async function resolvePublishCover(rawCover) {
  const url = String(rawCover || '').trim();
  if (!url) return '';
  if (url.startsWith('data:') || /^https?:\/\//i.test(url)) return url;
  try {
    const absUrl = new URL(url, window.location.href).href;
    const res = await fetch(absUrl);
    if (!res.ok) return absUrl;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : absUrl);
      reader.onerror = () => resolve(absUrl);
      reader.readAsDataURL(blob);
    });
  } catch {
    try {
      return new URL(url, window.location.href).href;
    } catch {
      return url;
    }
  }
}

// Extract all images from markdown & html
const articleImages = computed(() => {
  const list = [];
  if (props.markdown) {
    const mdRegex = /!\[.*?\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)/g;
    let match;
    while ((match = mdRegex.exec(props.markdown)) !== null) {
      if (match[1] && !list.includes(match[1])) {
        list.push(match[1]);
      }
    }
  }
  if (props.html) {
    const htmlRegex = /<img[^>]+src=["']([^"']+)["']/gi;
    let match;
    while ((match = htmlRegex.exec(props.html)) !== null) {
      if (match[1] && !list.includes(match[1])) {
        list.push(match[1]);
      }
    }
  }
  return list;
});

// Auto-extract first image from markdown or fallback
const coverImage = computed(() => {
  if (hasNoCover.value) return '';
  if (customCoverUrl.value) return customCoverUrl.value;
  if (articleImages.value.length > 0) return articleImages.value[0];
  return '';
});

const handleCoverError = () => {
  hasNoCover.value = true;
  customCoverUrl.value = '';
};

const handleRemoveCover = () => {
  soundEngine.playClick('backspace');
  hasNoCover.value = true;
  customCoverUrl.value = '';
};

// Format scheduled time helper
const initScheduledTime = () => {
  const now = new Date();
  now.setHours(now.getHours() + 2);
  now.setMinutes(0);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const date = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  scheduledTime.value = `${year}-${month}-${date} ${hours}:${minutes}`;
};

const resetScheduledTime = () => {
  soundEngine.playClick();
  initScheduledTime();
};

const showCoverSelectModal = ref(false);
const tempSelectedCover = ref('');
const activeCoverTab = ref('article'); // 'article' | 'upload' | 'preset'

const openCoverSelectModal = () => {
  soundEngine.playClick();
  tempSelectedCover.value = coverImage.value || (articleImages.value[0] || presetCovers[0]);
  activeCoverTab.value = 'article'; // 默认从文章图中选择
  showCoverPreviewModal.value = false; // 关闭大图预览
  showCoverSelectModal.value = true;
};

const selectCoverOption = (url) => {
  soundEngine.playClick();
  tempSelectedCover.value = url;
};

const confirmCoverSelection = () => {
  soundEngine.playChime();
  if (tempSelectedCover.value) {
    hasNoCover.value = false;
    customCoverUrl.value = tempSelectedCover.value;
  }
  showCoverSelectModal.value = false;
  showCoverPreviewModal.value = false;
};

const triggerLocalFileUpload = () => {
  soundEngine.playClick();
  fileInputRef.value?.click();
};

const handleCoverUpload = (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    hasNoCover.value = false;
    customCoverUrl.value = event.target.result;
    tempSelectedCover.value = event.target.result;
    soundEngine.playChime();
    showCoverSelectModal.value = false;
    showCoverPreviewModal.value = false;
  };
  reader.readAsDataURL(file);
};

const showCoverPreviewModal = ref(false);
const previewImageUrl = ref('');

const openImagePreview = (url) => {
  if (!url) return;
  soundEngine.playClick();
  previewImageUrl.value = url;
  showCoverPreviewModal.value = true;
};

const openCoverPreview = () => {
  openImagePreview(coverImage.value);
};

// ── 大图预览里左右切换文中的图 ──
// 当前这张在 articleImages 里的下标；不在列表里（比如自定义上传的封面、
// 预设封面）时是 -1，就不显示切换按钮。首尾循环，翻到底能接着翻。
const previewImageIndex = computed(() => {
  if (!previewImageUrl.value) return -1;
  return articleImages.value.indexOf(previewImageUrl.value);
});
const canSwitchPreviewImage = computed(
  () => previewImageIndex.value >= 0 && articleImages.value.length > 1,
);

function showPrevPreviewImage() {
  if (!canSwitchPreviewImage.value) return;
  const len = articleImages.value.length;
  const next = (previewImageIndex.value - 1 + len) % len;
  previewImageUrl.value = articleImages.value[next];
  soundEngine.playClick();
}

function showNextPreviewImage() {
  if (!canSwitchPreviewImage.value) return;
  const len = articleImages.value.length;
  const next = (previewImageIndex.value + 1) % len;
  previewImageUrl.value = articleImages.value[next];
  soundEngine.playClick();
}

// 键盘 ← → 切换，Esc 关闭；只在灯箱开着的时候监听。
function handleLightboxKeydown(e) {
  if (!showCoverPreviewModal.value) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); showPrevPreviewImage(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); showNextPreviewImage(); }
  else if (e.key === 'Escape') { showCoverPreviewModal.value = false; }
}

watch(showCoverPreviewModal, (open) => {
  if (open) window.addEventListener('keydown', handleLightboxKeydown);
  else window.removeEventListener('keydown', handleLightboxKeydown);
});
onUnmounted(() => window.removeEventListener('keydown', handleLightboxKeydown));

// 手机上左右滑动切换：横滑超过 50px 才算，竖滑不触发。
let lightboxTouchX = null;
function onLightboxTouchStart(e) {
  lightboxTouchX = e.changedTouches[0]?.clientX ?? null;
}
function onLightboxTouchEnd(e) {
  if (lightboxTouchX == null) return;
  const dx = (e.changedTouches[0]?.clientX ?? lightboxTouchX) - lightboxTouchX;
  lightboxTouchX = null;
  if (Math.abs(dx) < 50) return;
  if (dx < 0) showNextPreviewImage();
  else showPrevPreviewImage();
}

const triggerCoverUpload = () => {
  openCoverSelectModal();
};

// ── Platforms ──
const platforms = ref([
  {
    id: 'wechat',
    name: '微信公众号',
    category: 'media',
    iconUrl: './svg/微信.svg',
    color: '#07c160',
    writeUrl: 'https://mp.weixin.qq.com/',
    status: 'idle',
    progress: 0,
    actionLabel: '前往公众号后台',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'zhihu',
    name: '知乎',
    category: 'tech',
    iconUrl: './svg/知乎.svg',
    color: '#0084ff',
    writeUrl: 'https://zhuanlan.zhihu.com/write',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'juejin',
    name: '掘金',
    category: 'tech',
    iconUrl: './svg/juejin.svg',
    color: '#1e80ff',
    writeUrl: 'https://juejin.cn/editor/drafts/new',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往写文章',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'csdn',
    name: 'CSDN',
    category: 'tech',
    iconUrl: './svg/csdn.svg',
    color: '#fc5531',
    writeUrl: 'https://editor.csdn.net/md/',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'baijiahao',
    name: '百家号',
    category: 'media',
    iconUrl: './svg/百家号.svg',
    color: '#ea4335',
    writeUrl: 'https://baijiahao.baidu.com/builder/rc/edit?type=news',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    category: 'media',
    iconUrl: './svg/哔哩哔哩.svg',
    color: '#fb7299',
    writeUrl: 'https://member.bilibili.com/platform/upload/text',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'xiaohongshu',
    name: '小红书',
    category: 'media',
    iconUrl: './svg/小红书.svg',
    color: '#ff2442',
    writeUrl: 'https://creator.xiaohongshu.com/publish/publish?source=official',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往发布',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'cnblogs',
    name: '博客园',
    category: 'tech',
    iconUrl: './svg/博客园.svg',
    color: '#3272ad',
    writeUrl: 'https://i.cnblogs.com/posts/edit',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'weibo',
    name: '微博头条',
    category: 'media',
    iconUrl: './svg/微博.svg',
    color: '#e6162d',
    writeUrl: 'https://card.weibo.com/article/v5/editor',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'yuque',
    name: '语雀',
    category: 'tech',
    iconUrl: './svg/语雀.svg',
    color: '#00b96b',
    writeUrl: 'https://www.yuque.com/dashboard',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'jianshu',
    name: '简书',
    category: 'media',
    iconUrl: './svg/简书.svg',
    color: '#ea6f5a',
    writeUrl: 'https://www.jianshu.com/writer',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'segmentfault',
    name: '思否',
    category: 'tech',
    iconUrl: './svg/思否.svg',
    color: '#00965e',
    writeUrl: 'https://segmentfault.com/write',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'oschina',
    name: '开源中国',
    category: 'tech',
    iconUrl: './svg/开源中国.svg',
    color: '#21b354',
    writeUrl: 'https://my.oschina.net/u/new-blog',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'toutiao',
    name: '今日头条',
    category: 'media',
    iconUrl: './svg/今日头条.svg',
    color: '#f85959',
    writeUrl: 'https://mp.toutiao.com/profile_v4/graphic/publish',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'douban',
    name: '豆瓣网',
    category: 'media',
    iconUrl: './svg/豆瓣网.svg',
    color: '#007722',
    writeUrl: 'https://www.douban.com/topic/create?subtype=note',
    loginUrl: 'https://accounts.douban.com/passport/login',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'imooc',
    name: '慕课网',
    category: 'tech',
    iconUrl: './svg/慕课网.svg',
    color: '#f01414',
    writeUrl: 'https://www.imooc.com/article/publish',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'netease',
    name: '网易号',
    category: 'media',
    iconUrl: './svg/网易号.svg',
    color: '#e12d2d',
    writeUrl: 'https://mp.163.com/subscribe_v3/index.html#/article-publish',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: '51cto',
    name: '51CTO',
    category: 'tech',
    iconUrl: './svg/51.svg',
    color: '#d0021b',
    writeUrl: 'https://blog.51cto.com/blogger/publish',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'twitter',
    name: 'X (Twitter)',
    category: 'global',
    iconUrl: './svg/推特.svg',
    color: '#000000',
    writeUrl: 'https://x.com/compose/post',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 X 发布',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'sohu',
    name: '搜狐号',
    category: 'media',
    iconUrl: './svg/搜狐.svg',
    color: '#e11d48',
    writeUrl: 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'xueqiu',
    name: '雪球',
    category: 'media',
    iconUrl: './svg/雪球.svg',
    color: '#3b82f6',
    writeUrl: 'https://mp.xueqiu.com/writeV2',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'eastmoney',
    name: '东方财富',
    category: 'media',
    iconUrl: './svg/东方财富网.svg',
    color: '#f59e0b',
    writeUrl: 'https://mp.eastmoney.com/collect/pc_article/index.html#/',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'woshipm',
    name: '人人都是产品经理',
    category: 'media',
    iconUrl: './svg/人人都是产品经理.svg',
    color: '#ea580c',
    writeUrl: 'https://www.woshipm.com/writing',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'infoq',
    name: 'InfoQ',
    category: 'tech',
    iconUrl: './svg/infoq.svg',
    color: '#0066cc',
    writeUrl: 'https://xie.infoq.cn/draft',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'tencentcloud',
    name: '腾讯云开发者',
    category: 'tech',
    iconUrl: './svg/腾讯云.svg',
    color: '#0052d9',
    writeUrl: 'https://cloud.tencent.com/developer/article/write',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'nowcoder',
    name: '牛客网',
    category: 'tech',
    iconUrl: './svg/牛客网.svg',
    color: '#00db99',
    writeUrl: 'https://www.nowcoder.com/creation/write/article?type=0&navigation=1',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'aliyun',
    name: '阿里云开发者',
    category: 'tech',
    iconUrl: './svg/aliyun.svg',
    color: '#ff5500',
    writeUrl: 'https://developer.aliyun.com/article/new',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'leetcode',
    name: '力扣 (LeetCode)',
    category: 'tech',
    iconUrl: './svg/leetcode.svg',
    color: '#ffa116',
    writeUrl: 'https://leetcode.cn/post-editor/discuss/create/',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'douyin',
    name: '抖音创作者',
    category: 'media',
    iconUrl: './svg/douyin.svg',
    color: '#161823',
    writeUrl: 'https://creator.douyin.com/creator-micro/content/post/image',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往发布',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'om',
    name: '企鹅号',
    category: 'media',
    iconUrl: './svg/om.svg',
    color: '#0052d9',
    writeUrl: 'https://om.qq.com/article/articlePublish',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'sspai',
    name: '少数派',
    category: 'tech',
    iconUrl: './svg/sspai.svg',
    color: '#d71a1b',
    writeUrl: 'https://sspai.com/write',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往创作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'smzdm',
    name: '什么值得买',
    category: 'media',
    iconUrl: './svg/smzdm.svg',
    color: '#e62828',
    writeUrl: 'https://post.smzdm.com/tougao/',
    status: 'idle',
    progress: 0,
    actionLabel: '复制并前往投稿',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'facebook',
    name: 'Facebook',
    category: 'global',
    iconUrl: './svg/facebook.svg',
    color: '#1877f2',
    writeUrl: 'https://www.facebook.com/',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 Facebook 发布',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'global',
    iconUrl: './svg/instagram.svg',
    color: '#e1306c',
    writeUrl: 'https://www.instagram.com/',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 Instagram 发布',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'medium',
    name: 'Medium',
    category: 'global',
    iconUrl: './svg/medium.svg',
    color: '#121212',
    writeUrl: 'https://medium.com/new-story',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 Medium 写作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'devto',
    name: 'Dev.to',
    category: 'global',
    iconUrl: './svg/devto.svg',
    color: '#0a0a0a',
    writeUrl: 'https://dev.to/new',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 Dev.to 写作',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'substack',
    name: 'Substack',
    category: 'global',
    iconUrl: './svg/substack.svg',
    color: '#ff6719',
    writeUrl: 'https://substack.com/publish/post',
    status: 'idle',
    progress: 0,
    actionLabel: '前往 Substack 写作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'dayu',
    name: '大鱼号',
    category: 'media',
    iconUrl: './svg/dayu.svg',
    color: '#ff6a00',
    writeUrl: 'https://mp.dayu.com/dashboard/article/write',
    loginUrl: 'https://mp.dayu.com/',
    status: 'idle',
    progress: 0,
    actionLabel: '前往大鱼号创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'yidian',
    name: '一点号',
    category: 'media',
    iconUrl: './svg/yidian.svg',
    color: '#e60012',
    writeUrl: 'https://mp.yidianzixun.com/#/Writing/articleEditor',
    loginUrl: 'https://mp.yidianzixun.com/',
    status: 'idle',
    progress: 0,
    actionLabel: '前往一点号创作',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'sohufocus',
    name: '搜狐焦点',
    category: 'media',
    iconUrl: './svg/sohufocus.svg',
    color: '#e53935',
    writeUrl: 'https://mp.focus.cn/fe/index.html#/info/publish',
    loginUrl: 'https://login.focus.cn/pcLogin',
    status: 'idle',
    progress: 0,
    actionLabel: '前往搜狐焦点发布',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'wordpress',
    name: 'WordPress',
    category: 'cms',
    iconUrl: './svg/wordpress.svg',
    color: '#21759b',
    writeUrl: '',
    isCms: true,
    status: 'idle',
    progress: 0,
    actionLabel: '同步到 WordPress',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'typecho',
    name: 'Typecho',
    category: 'cms',
    iconUrl: './svg/typecho.svg',
    color: '#467b96',
    writeUrl: '',
    isCms: true,
    status: 'idle',
    progress: 0,
    actionLabel: '同步到 Typecho',
    format: 'md',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'metaweblog',
    name: 'MetaWeblog',
    category: 'cms',
    iconUrl: './svg/metaweblog.svg',
    color: '#4f46e5',
    writeUrl: '',
    isCms: true,
    status: 'idle',
    progress: 0,
    actionLabel: '同步到 MetaWeblog',
    format: 'html',
    loginStatus: 'not_logged_in',
    selected: false,
    enabled: false,
    username: '',
    avatar: ''
  },
  {
    id: 'zip-download',
    name: 'Markdown 离线包',
    category: 'tool',
    iconUrl: './svg/md.svg',
    color: '#6366f1',
    writeUrl: '',
    status: 'idle',
    progress: 0,
    actionLabel: '点击下载文件',
    format: 'md',
    loginStatus: 'logged_in',
    selected: false,
    enabled: false,
    username: '本地下载',
    avatar: ''
  }
]);

// ── Visible Filtered Platforms (Sorted: Logged-in platforms first, Unlogged-in platforms below) ──
const visiblePlatforms = computed(() => {
  const filtered = platforms.value.filter(p => p.enabled === true);
  return [...filtered].sort((a, b) => {
    const aLogged = a.loginStatus === 'logged_in' || a.id === 'zip-download';
    const bLogged = b.loginStatus === 'logged_in' || b.id === 'zip-download';
    if (aLogged && !bLogged) return -1;
    if (!aLogged && bLogged) return 1;
    return 0;
  });
});

const handlePlatformRowClick = (plat) => {
  if (plat.loginStatus === 'logged_in' || plat.id === 'zip-download') {
    toggleSelect(plat);
  } else {
    openLoginTab(plat);
  }
};

const loggedInCount = computed(() => {
  return visiblePlatforms.value.filter(p => p.loginStatus === 'logged_in' || p.id === 'zip-download').length;
});

const unloggedCount = computed(() => {
  return Math.max(0, visiblePlatforms.value.length - loggedInCount.value);
});

const displayedPlatforms = computed(() => {
  if (channelFilter.value === 'logged') {
    return visiblePlatforms.value.filter(p => p.loginStatus === 'logged_in' || p.id === 'zip-download');
  }
  if (channelFilter.value === 'unlogged') {
    return visiblePlatforms.value.filter(p => p.loginStatus !== 'logged_in' && p.id !== 'zip-download');
  }
  return visiblePlatforms.value;
});

const checkProgressPercent = computed(() => {
  if (!checkProgress.total) return 0;
  return Math.min(100, Math.round((checkProgress.completed / checkProgress.total) * 100));
});

const lastCheckedLabel = computed(() => {
  if (!lastCheckedAt.value) return '';
  const d = new Date(lastCheckedAt.value);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
});

// ── Platform Display Management ──
const showPlatformManageModal = ref(false);
const manageTab = ref('all'); // 'all' | 'tech' | 'media' | 'global'
const manageStatusFilter = ref('all'); // 'all' | 'logged_in' | 'enabled'
const manageSearchQuery = ref('');
const SAVED_ENABLED_KEY = 'nicemd_enabled_platforms_v3';
const LEGACY_ENABLED_KEY = 'nicemd_enabled_platforms_v2';

const manageView = computed(() =>
  filterAndPartitionManagePlatforms(platforms.value, {
    query: manageSearchQuery.value,
    statusFilter: manageStatusFilter.value,
    category: manageTab.value,
  })
);

const getManageStatusCount = (statusId) => {
  if (statusId === 'logged_in') return manageView.value.loggedInCount;
  if (statusId === 'enabled') return manageView.value.enabledCount;
  return manageView.value.totalCount;
};

const clearManageFilters = () => {
  soundEngine.playClick();
  manageSearchQuery.value = '';
  manageStatusFilter.value = 'all';
  manageTab.value = 'all';
};

// ── Self-hosted CMS Configuration (WordPress / Typecho / MetaWeblog) ──
const CMS_META_STORAGE_KEY = 'nicemd_cms_meta_v1';
const cmsMetaMap = reactive({});
const cmsSessionSecrets = reactive({});
const showCmsConfigModal = ref(false);
const activeCmsPlatform = ref(null);
const cmsForm = reactive({
  url: '',
  username: '',
  password: '',
  endpoint: ''
});
const cmsFormError = ref('');
const cmsSaving = ref(false);
const cmsTestState = reactive({
  testing: false,
  ok: false,
  message: ''
});

const validateSafeCmsUrl = (raw) => {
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

const getCmsDefaultEndpointHint = (platformId) => {
  if (platformId === 'wordpress') return '默认自动拼接 /xmlrpc.php（如开启应用密码可在此填写）';
  if (platformId === 'typecho') return '默认自动尝试 /action/xmlrpc 与 /index.php/action/xmlrpc';
  return '支持自定义 MetaWeblog XML-RPC 完整接口地址（如博客园 / Halo / 自建站）';
};

const saveCmsMetaLocal = () => {
  try {
    const clean = {};
    for (const [id, meta] of Object.entries(cmsMetaMap)) {
      if (meta && meta.url) {
        clean[id] = {
          url: meta.url,
          username: meta.username || '',
          endpoint: meta.endpoint || '',
          hasPassword: !!meta.hasPassword
        };
      }
    }
    localStorage.setItem(CMS_META_STORAGE_KEY, JSON.stringify(clean));
  } catch (e) {
    logger.warn('Failed to save CMS metadata', e);
  }
};

const applyCmsConfigToPlatform = (platformId, meta) => {
  const plat = platforms.value.find(p => p.id === platformId);
  if (!plat) return;
  if (meta && meta.url && meta.username && (meta.hasPassword || cmsSessionSecrets[platformId])) {
    let host = meta.url;
    try { host = new URL(meta.url).hostname; } catch {}
    plat.loginStatus = 'logged_in';
    plat.userId = meta.username;
    plat.username = `${meta.username} @ ${host}`;
    plat.siteUrl = meta.url;
  } else {
    plat.loginStatus = 'not_logged_in';
    plat.userId = '';
    plat.username = '';
    plat.siteUrl = '';
    plat.selected = false;
  }
};

const loadCmsMetaLocal = () => {
  try {
    const raw = localStorage.getItem(CMS_META_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const id of ['wordpress', 'typecho', 'metaweblog']) {
        if (parsed[id] && parsed[id].url) {
          cmsMetaMap[id] = {
            url: String(parsed[id].url),
            username: String(parsed[id].username || ''),
            endpoint: String(parsed[id].endpoint || ''),
            hasPassword: Boolean(parsed[id].hasPassword)
          };
          applyCmsConfigToPlatform(id, cmsMetaMap[id]);
        }
      }
    }
  } catch (e) {
    logger.warn('Failed to load CMS metadata', e);
  }
};

const sendExtensionCmsRequest = (type, payload = {}, timeoutMs = 10000) => {
  return new Promise((resolve) => {
    const requestId = Date.now() + Math.floor(Math.random() * 100000);
    const responseType = `${type}_RESPONSE`;
    let settled = false;
    const done = (res) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', handler);
      clearTimeout(timer);
      resolve(res);
    };
    const handler = (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.type === responseType && event.data.requestId === requestId) {
        done(event.data);
      }
    };
    const timer = setTimeout(() => {
      done({ success: false, error: '请求超时，请检查站点网络或扩展连接' });
    }, timeoutMs);
    window.addEventListener('message', handler);
    window.postMessage({ type, requestId, ...payload }, '*');
  });
};

const syncCmsConfigsFromExtension = async () => {
  if (!isExtensionInstalled.value) return;
  const res = await sendExtensionCmsRequest('NICEMD_GET_CMS_CONFIGS', {}, 3500);
  if (res && res.success && res.configs) {
    for (const id of ['wordpress', 'typecho', 'metaweblog']) {
      const cfg = res.configs[id];
      if (cfg && cfg.url) {
        cmsMetaMap[id] = {
          url: cfg.url,
          username: cfg.username || '',
          endpoint: cfg.endpoint || '',
          hasPassword: !!cfg.hasPassword
        };
      } else {
        delete cmsMetaMap[id];
      }
      applyCmsConfigToPlatform(id, cmsMetaMap[id]);
    }
    saveCmsMetaLocal();
  }
};

const openCmsConfigModal = (plat) => {
  if (!plat) return;
  soundEngine.playClick();
  activeCmsPlatform.value = plat;
  const existing = cmsMetaMap[plat.id] || {};
  cmsForm.url = existing.url || '';
  cmsForm.username = existing.username || '';
  cmsForm.password = '';
  cmsForm.endpoint = existing.endpoint || '';
  cmsFormError.value = '';
  cmsTestState.testing = false;
  cmsTestState.ok = false;
  cmsTestState.message = '';
  showCmsConfigModal.value = true;
};

const closeCmsConfigModal = () => {
  showCmsConfigModal.value = false;
  activeCmsPlatform.value = null;
  cmsForm.password = '';
  cmsFormError.value = '';
  cmsTestState.message = '';
};

const handleCmsTestConnection = async () => {
  if (!activeCmsPlatform.value || cmsTestState.testing) return;
  cmsFormError.value = '';
  cmsTestState.message = '';
  cmsTestState.ok = false;

  const cleanUrl = validateSafeCmsUrl(cmsForm.url);
  if (!cleanUrl) {
    cmsFormError.value = '请输入合法的站点地址（仅支持 http:// 或 https://，且不可包含内嵌账号密码）';
    return;
  }
  if (cmsForm.endpoint.trim() && !validateSafeCmsUrl(cmsForm.endpoint)) {
    cmsFormError.value = '自定义 XML-RPC 接口地址格式无效';
    return;
  }
  if (!cmsForm.username.trim()) {
    cmsFormError.value = '请输入登录用户名';
    return;
  }
  const platId = activeCmsPlatform.value.id;
  const hasSavedPassword = !!(cmsMetaMap[platId]?.hasPassword || cmsSessionSecrets[platId]);
  if (!cmsForm.password && !hasSavedPassword) {
    cmsFormError.value = '请输入登录密码或应用密码';
    return;
  }

  if (!isExtensionInstalled.value) {
    cmsTestState.ok = false;
    cmsTestState.message = '未检测到发布助手扩展，安装并启用扩展后可实时校验 XML-RPC 连通性';
    return;
  }

  cmsTestState.testing = true;
  const res = await sendExtensionCmsRequest('NICEMD_TEST_CMS_CONNECTION', {
    payload: {
      platform: platId,
      url: cleanUrl,
      username: cmsForm.username.trim(),
      password: cmsForm.password || cmsSessionSecrets[platId] || '',
      endpoint: cmsForm.endpoint.trim()
    }
  }, 12000);
  cmsTestState.testing = false;
  if (res && res.success) {
    cmsTestState.ok = true;
    cmsTestState.message = res.blogName ? `连接成功：${res.blogName}` : 'XML-RPC 接口校验通过';
  } else {
    cmsTestState.ok = false;
    cmsTestState.message = (res && res.error) || '连接测试失败，请确认站点已开启 XML-RPC 并核对账号密码';
  }
};

const handleCmsSave = async () => {
  if (!activeCmsPlatform.value || cmsSaving.value) return;
  cmsFormError.value = '';

  const plat = activeCmsPlatform.value;
  const cleanUrl = validateSafeCmsUrl(cmsForm.url);
  if (!cleanUrl) {
    cmsFormError.value = '请输入合法的站点地址（仅支持 http:// 或 https://，且不可包含内嵌账号密码）';
    return;
  }
  let cleanEndpoint = '';
  if (cmsForm.endpoint.trim()) {
    const ep = validateSafeCmsUrl(cmsForm.endpoint);
    if (!ep) {
      cmsFormError.value = '自定义 XML-RPC 接口地址格式无效';
      return;
    }
    cleanEndpoint = ep;
  }
  const cleanUser = cmsForm.username.trim();
  if (!cleanUser) {
    cmsFormError.value = '请输入登录用户名';
    return;
  }
  const hasSavedPassword = !!(cmsMetaMap[plat.id]?.hasPassword || cmsSessionSecrets[plat.id]);
  if (!cmsForm.password && !hasSavedPassword) {
    cmsFormError.value = '请输入登录密码或应用密码';
    return;
  }

  cmsSaving.value = true;
  if (isExtensionInstalled.value) {
    const res = await sendExtensionCmsRequest('NICEMD_SAVE_CMS_CONFIG', {
      payload: {
        platform: plat.id,
        url: cleanUrl,
        username: cleanUser,
        password: cmsForm.password,
        endpoint: cleanEndpoint
      }
    }, 6000);
    cmsSaving.value = false;
    if (!res || !res.success) {
      cmsFormError.value = (res && res.error) || '保存站点配置失败';
      return;
    }
    cmsMetaMap[plat.id] = {
      url: cleanUrl,
      username: cleanUser,
      endpoint: cleanEndpoint,
      hasPassword: true
    };
    if (cmsForm.password) {
      cmsSessionSecrets[plat.id] = cmsForm.password;
    }
  } else {
    cmsSaving.value = false;
    cmsMetaMap[plat.id] = {
      url: cleanUrl,
      username: cleanUser,
      endpoint: cleanEndpoint,
      hasPassword: true
    };
    if (cmsForm.password) {
      cmsSessionSecrets[plat.id] = cmsForm.password;
    }
  }

  saveCmsMetaLocal();
  applyCmsConfigToPlatform(plat.id, cmsMetaMap[plat.id]);
  plat.enabled = true;
  plat.selected = true;
  saveEnabledPlatforms();
  soundEngine.playChime?.();
  closeCmsConfigModal();
};

const handleCmsDisconnect = async () => {
  if (!activeCmsPlatform.value) return;
  const plat = activeCmsPlatform.value;
  soundEngine.playClick();
  if (isExtensionInstalled.value) {
    await sendExtensionCmsRequest('NICEMD_DELETE_CMS_CONFIG', { platform: plat.id }, 5000);
  }
  delete cmsMetaMap[plat.id];
  delete cmsSessionSecrets[plat.id];
  saveCmsMetaLocal();
  applyCmsConfigToPlatform(plat.id, null);
  plat.enabled = false;
  saveEnabledPlatforms();
  closeCmsConfigModal();
};

const togglePlatformEnabled = (plat) => {
  soundEngine.playClick();
  if (plat.loginStatus !== 'logged_in' && plat.id !== 'zip-download') {
    if (plat.isCms) {
      openCmsConfigModal(plat);
    } else {
      openLoginTab(plat);
    }
    return;
  }
  plat.enabled = !plat.enabled;
  if (!plat.enabled) {
    plat.selected = false;
  }
  saveEnabledPlatforms();
};

const removePlatformFromDrawer = (plat) => {
  if (!plat) return;
  soundEngine.playClick();
  plat.enabled = false;
  plat.selected = false;
  saveEnabledPlatforms();
};

const toggleReadyBatch = (enable) => {
  soundEngine.playClick();
  for (const plat of manageView.value.ready) {
    plat.enabled = Boolean(enable);
    if (!plat.enabled) {
      plat.selected = false;
    }
  }
  saveEnabledPlatforms();
};

watch(showPlatformManageModal, (isOpen) => {
  if (isOpen) {
    manageSearchQuery.value = '';
  }
});

const loadSavedEnabledPlatforms = () => {
  try {
    const rawSaved = localStorage.getItem(SAVED_ENABLED_KEY);
    const rawLegacy = !rawSaved ? localStorage.getItem(LEGACY_ENABLED_KEY) : null;
    const savedMap = rawSaved ? JSON.parse(rawSaved) : null;
    const legacyMap = rawLegacy ? JSON.parse(rawLegacy) : null;
    const resolved = resolveUserEnabledMap(platforms.value, { savedMap, legacyMap });
    platforms.value.forEach(p => {
      p.enabled = resolved[p.id] === true;
    });
    if (!rawSaved && rawLegacy) {
      saveEnabledPlatforms();
    }
  } catch (e) {
    logger.error('Failed to load saved platforms', e);
  }
};

const saveEnabledPlatforms = () => {
  try {
    const enabledMap = {};
    platforms.value.forEach(p => {
      enabledMap[p.id] = p.enabled === true;
    });
    localStorage.setItem(SAVED_ENABLED_KEY, JSON.stringify(enabledMap));
  } catch (e) {
    logger.error('Failed to save platforms', e);
  }
};

// ── Open Drafts Automatically After Sync ──
const SAVED_OPEN_DRAFTS_KEY = 'nicemd_open_drafts_after_sync';
const isOpenDraftsAfterSync = ref(false);

const loadOpenDraftsPref = () => {
  try {
    const saved = localStorage.getItem(SAVED_OPEN_DRAFTS_KEY);
    if (saved !== null) {
      isOpenDraftsAfterSync.value = JSON.parse(saved);
    }
  } catch (e) {}
};

watch(isOpenDraftsAfterSync, (val) => {
  try {
    localStorage.setItem(SAVED_OPEN_DRAFTS_KEY, JSON.stringify(val));
  } catch (e) {}
});

// ── Platform Logins Cache (30 Minutes Display TTL / 25 Seconds Auto-Revalidate TTL) ──
const SAVED_LOGINS_CACHE_KEY = 'nicemd_platform_logins_cache_v2';
const CACHE_DURATION = 30 * 60 * 1000; // 30 minutes
const AUTO_RECHECK_TTL = 25 * 1000; // 25 seconds silent recheck throttle

const pingExtension = (timeoutMs = 800) => {
  if (isExtensionInstalled.value) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const timer = setTimeout(() => {
      pendingPingResolvers = pendingPingResolvers.filter(fn => fn !== onPong);
      done(isExtensionInstalled.value);
    }, timeoutMs);
    const onPong = () => {
      clearTimeout(timer);
      done(true);
    };
    pendingPingResolvers.push(onPong);
    window.postMessage({ type: 'NICEMD_PING' }, '*');
  });
};

const applySingleStatus = (platformId, info) => {
  if (!platformId || platformId === 'zip-download' || info === undefined) return;
  const p = platforms.value.find(item => item.id === platformId);
  if (!p) return;

  const isTransientFailure = typeof info === 'object' && info !== null && !info.loggedIn && (info.timedOut || info.error);
  const prevCached = cachedStatusesMap[platformId];
  const wasCachedLoggedIn = prevCached && (typeof prevCached === 'object' ? !!prevCached.loggedIn : !!prevCached);

  // Don't clobber a known logged-in state on a transient timeout/network hiccup
  if (isTransientFailure && wasCachedLoggedIn) {
    applySingleStatus(platformId, prevCached);
    return;
  }

  const wasLoggedIn = p.loginStatus === 'logged_in';
  if (typeof info === 'object' && info !== null) {
    p.loginStatus = info.loggedIn ? 'logged_in' : 'not_logged_in';
    p.userId = info.userId || '';
    p.username = info.username || (info.loggedIn ? '已登录' : '');
    p.avatar = info.avatar || '';
  } else {
    p.loginStatus = info ? 'logged_in' : 'not_logged_in';
    p.userId = '';
    p.username = info ? '已登录' : '';
    p.avatar = '';
  }

  // Preserve manual choice for already logged-in channels; auto-check newly logged-in ones
  if (p.loginStatus === 'logged_in') {
    if (!wasLoggedIn) {
      p.selected = true;
    }
  } else {
    p.selected = false;
  }

  // Never poison cache with transient timeout/error failures
  if (!isTransientFailure) {
    cachedStatusesMap[platformId] = info;
  }
};

const applyStatusesToPlatforms = (statuses) => {
  if (!statuses) return;
  Object.keys(statuses).forEach((id) => {
    applySingleStatus(id, statuses[id]);
  });
};

const loadCachedLogins = () => {
  try {
    const raw = localStorage.getItem(SAVED_LOGINS_CACHE_KEY);
    if (raw) {
      const cache = JSON.parse(raw);
      if (cache && cache.statuses) {
        if (cache.statuses.twitter && /^X 用户 \d+$/.test(cache.statuses.twitter.username || '')) {
          delete cache.statuses.twitter;
        }
        if (cache.statuses['51cto'] && /^(?:u_)?\d+$/.test((cache.statuses['51cto'].username || '').trim())) {
          delete cache.statuses['51cto'];
        }
        if (cache.statuses.tencentcloud && (cache.statuses.tencentcloud.username || '').trim() === '腾讯云创作者') {
          delete cache.statuses.tencentcloud;
        }
        if (cache.statuses.nowcoder && /^(?:牛客用户.*|牛客创作者)$/.test((cache.statuses.nowcoder.username || '').trim())) {
          delete cache.statuses.nowcoder;
        }
        if (cache.statuses.facebook && /^(?:Facebook\s*已登录|Facebook 用户.*)$/.test((cache.statuses.facebook.username || '').trim())) {
          delete cache.statuses.facebook;
        }
        if (cache.statuses.instagram && /^Instagram\s*\(\d+\)$/.test((cache.statuses.instagram.username || '').trim())) {
          delete cache.statuses.instagram;
        }
        if (
          cache.statuses.wechat &&
          cache.statuses.wechat.loggedIn &&
          (cache.statuses.wechat.userId || '') === 'wechat' &&
          (cache.statuses.wechat.username || '').trim() === '微信公众号' &&
          !cache.statuses.wechat.avatar
        ) {
          delete cache.statuses.wechat;
        }
        applyStatusesToPlatforms(cache.statuses);
        const lastChecked = cache.lastChecked || 0;
        lastCheckedAt.value = lastChecked;
        const age = Date.now() - lastChecked;
        return {
          hasCache: true,
          lastChecked,
          isFresh: age < CACHE_DURATION,
          isAutoFresh: age < AUTO_RECHECK_TTL,
          cachedIds: Object.keys(cache.statuses)
        };
      }
    }
  } catch (e) {
    logger.warn('Failed to load cached logins', e);
  }
  return { hasCache: false, lastChecked: 0, isFresh: false, isAutoFresh: false, cachedIds: [] };
};

const saveLoginsToCache = (statuses, updateTimestamp = true) => {
  try {
    if (statuses) {
      Object.keys(statuses).forEach((id) => {
        const info = statuses[id];
        const isTransient = typeof info === 'object' && info !== null && !info.loggedIn && (info.timedOut || info.error);
        if (!isTransient) {
          cachedStatusesMap[id] = info;
        }
      });
    }
    const now = updateTimestamp ? Date.now() : (lastCheckedAt.value || Date.now());
    if (updateTimestamp) {
      lastCheckedAt.value = now;
    }
    const data = {
      lastChecked: now,
      statuses: { ...cachedStatusesMap }
    };
    localStorage.setItem(SAVED_LOGINS_CACHE_KEY, JSON.stringify(data));
  } catch (e) {
    logger.warn('Failed to save logins cache', e);
  }
};

const clearCheckWatchdog = () => {
  if (checkWatchdogTimer) {
    clearTimeout(checkWatchdogTimer);
    checkWatchdogTimer = null;
  }
};

const armCheckWatchdog = (requestId, timeoutMs) => {
  clearCheckWatchdog();
  checkWatchdogTimer = setTimeout(() => {
    if (activeCheckRequestId === requestId && isCheckingLogins.value) {
      finishLoginCheck();
    }
  }, timeoutMs);
};

const finishLoginCheck = () => {
  clearCheckWatchdog();
  isCheckingLogins.value = false;
  platforms.value.forEach((p) => {
    if (p.loginStatus === 'checking') {
      const cached = cachedStatusesMap[p.id];
      if (cached !== undefined) {
        applySingleStatus(p.id, cached);
      } else {
        p.loginStatus = 'not_logged_in';
      }
    }
  });
};

const resetPlatformSyncStatuses = () => {
  clearLaunchVisualTimers();
  platforms.value.forEach(p => {
    p.status = 'idle';
    p.progress = 0;
    p.syncMessage = '';
  });
  launchBatchIds.value = [];
  launchDisplayProgress.value = 0;
  isLaunchCompleteHold.value = false;
  isFinished.value = false;
};

watch(showPlatformManageModal, (newVal) => {
  if (newVal && isExtensionInstalled.value) {
    // Smart check: use cache immediately and only revalidate if stale or incomplete
    checkAllLogins({ force: false, scope: 'all' });
  }
});

const handleManualRefresh = () => {
  // In the drawer, refresh only visible/enabled platforms for instant speed (or all if none enabled)
  const scope = visiblePlatforms.value.some(p => p.id !== 'zip-download') ? 'visible' : 'all';
  checkAllLogins({ force: true, scope });
};

const handleManageRefresh = () => {
  checkAllLogins({ force: true, scope: 'all' });
};

const checkAllLogins = async (arg = false) => {
  const opts = typeof arg === 'boolean'
    ? { force: arg, scope: 'all', platformIds: null }
    : { force: false, scope: 'visible', platformIds: null, ...arg };

  const { force, scope, platformIds } = opts;

  resetPlatformSyncStatuses();

  if (force) {
    soundEngine.playClick?.();
  }

  // Resolve prioritized target list (WeChat first, then enabled + previously logged-in platforms)
  const candidates = platforms.value.filter(p => p.id !== 'zip-download');
  let targetPlatforms;
  if (Array.isArray(platformIds) && platformIds.length > 0) {
    const idSet = new Set(platformIds);
    targetPlatforms = candidates.filter(p => idSet.has(p.id));
  } else if (scope === 'visible') {
    targetPlatforms = candidates.filter(p => p.enabled === true);
    if (targetPlatforms.length === 0) {
      targetPlatforms = candidates;
    }
  } else {
    targetPlatforms = candidates;
  }

  // Priority sort: WeChat always first, then enabled, then previously logged-in
  targetPlatforms = [...targetPlatforms].sort((a, b) => {
    if (a.id === 'wechat' && b.id !== 'wechat') return -1;
    if (b.id === 'wechat' && a.id !== 'wechat') return 1;
    const aEnabled = a.enabled === true ? 1 : 0;
    const bEnabled = b.enabled === true ? 1 : 0;
    if (aEnabled !== bEnabled) return bEnabled - aEnabled;
    const aLogged = a.loginStatus === 'logged_in' ? 1 : 0;
    const bLogged = b.loginStatus === 'logged_in' ? 1 : 0;
    return bLogged - aLogged;
  });

  if (targetPlatforms.length === 0) return;

  // Attempt extension reconnect before assuming extension is missing
  if (!isExtensionInstalled.value) {
    const connected = await pingExtension(force ? 900 : 500);
    if (!connected) {
      if (!force) {
        showExtensionTip.value = true;
        return;
      }
      isCheckingLogins.value = true;
      checkProgress.completed = 0;
      checkProgress.total = targetPlatforms.length;
      targetPlatforms.forEach(p => {
        p.loginStatus = 'checking';
      });

      clearCheckWatchdog();
      checkWatchdogTimer = setTimeout(() => {
        if (!isExtensionInstalled.value) {
          checkProgress.completed = targetPlatforms.length;
          finishLoginCheck();
          showExtensionTip.value = true;
        }
      }, 450);
      return;
    }
  }

  showExtensionTip.value = false;

  // Instant cache hydrate
  const cacheInfo = loadCachedLogins();
  const hasAnyLoggedInChannel = targetPlatforms.some(p => p.loginStatus === 'logged_in');

  // Skip redundant auto-checks only when cache is very fresh (< 25s), covers all targets, AND at least one channel is logged in
  if (!force && cacheInfo.isAutoFresh && hasAnyLoggedInChannel) {
    const cachedSet = new Set(cacheInfo.cachedIds);
    const missingTargets = targetPlatforms.filter(p => !cachedSet.has(p.id));
    if (missingTargets.length === 0) {
      return;
    }
    targetPlatforms = missingTargets;
  }

  const requestId = ++activeCheckRequestId;
  activeCheckScope = scope;
  checkProgress.completed = 0;
  checkProgress.total = targetPlatforms.length;

  if (force || !cacheInfo.hasCache) {
    isCheckingLogins.value = true;
    targetPlatforms.forEach(p => {
      if (force || cachedStatusesMap[p.id] === undefined) {
        p.loginStatus = 'checking';
      }
    });
  } else {
    // Silent background revalidation: keep cached rows interactive while showing subtle progress
    isCheckingLogins.value = true;
  }

  // Sliding watchdog safety guard: generous initial budget (compatible with older batch extension too)
  const initialWatchdogMs = Math.max(25000, Math.ceil(targetPlatforms.length / 6) * 8500 + 8000);
  armCheckWatchdog(requestId, initialWatchdogMs);

  const payloadPlatforms = targetPlatforms.map(p => ({ id: p.id, writeUrl: p.writeUrl }));
  window.postMessage({
    type: 'NICEMD_CHECK_LOGINS',
    requestId,
    force: !!force,
    platforms: payloadPlatforms
  }, '*');
};

const openLoginTab = (platform) => {
  if (!platform) return;
  if (platform.isCms) {
    openCmsConfigModal(platform);
    return;
  }
  const targetUrl = platform.loginUrl || platform.writeUrl;
  if (!targetUrl) return;
  soundEngine.playClick();
  pendingLoginPlatformId = platform.id;
  if (isExtensionInstalled.value) {
    window.postMessage({ type: 'NICEMD_OPEN_TAB', url: targetUrl, platformId: platform.id }, '*');
  } else {
    window.open(targetUrl, '_blank');
  }
};

// ── Resolve Channel User Profile / Home URL ──
const getUserHomeUrl = (plat) => {
  if (!plat) return '';
  const id = plat.id;
  const uid = plat.userId || '';

  switch (id) {
    case 'zhihu':
      return uid ? `https://www.zhihu.com/people/${uid}` : 'https://www.zhihu.com/creator';
    case 'juejin':
      return uid ? `https://juejin.cn/user/${uid}` : 'https://juejin.cn/creator/home';
    case 'cnblogs':
      return uid ? `https://home.cnblogs.com/u/${uid}/` : 'https://home.cnblogs.com/';
    case 'csdn':
      return uid ? `https://blog.csdn.net/${uid}` : 'https://mp.csdn.net/';
    case 'segmentfault':
      return uid ? `https://segmentfault.com/u/${uid}` : 'https://segmentfault.com/user/settings';
    case 'imooc':
      return uid ? `https://www.imooc.com/u/${uid}` : 'https://www.imooc.com/u/index/allcourses';
    case 'nowcoder':
      return uid ? `https://www.nowcoder.com/profile/${uid}` : 'https://www.nowcoder.com/';
    case 'leetcode':
      return uid ? `https://leetcode.cn/u/${uid}` : 'https://leetcode.cn/post-editor/discuss/create/';
    case 'bilibili':
      return uid ? `https://space.bilibili.com/${uid}` : 'https://member.bilibili.com/platform/home';
    case 'xiaohongshu':
    case 'xhs':
      return uid ? `https://www.xiaohongshu.com/user/profile/${uid}` : 'https://creator.xiaohongshu.com/';
    case 'oschina':
      return uid ? `https://my.oschina.net/u/${uid}` : 'https://my.oschina.net/';
    case 'weibo':
      return uid ? `https://weibo.com/u/${uid}` : 'https://weibo.com/';
    case '51cto':
      return uid ? (uid.startsWith('u_') ? `https://blog.51cto.com/${uid}` : `https://blog.51cto.com/u_${uid}`) : 'https://blog.51cto.com/';
    case 'yuque':
      return 'https://www.yuque.com/dashboard';
    case 'wechat':
    case 'weixin':
      return 'https://mp.weixin.qq.com/';
    case 'baijiahao':
      return 'https://baijiahao.baidu.com/builder/rc/home';
    case 'xueqiu':
      return uid ? `https://xueqiu.com/u/${uid}` : 'https://xueqiu.com/';
    case 'woshipm':
      return uid ? `https://www.woshipm.com/u/${uid}` : 'https://www.woshipm.com/';
    case 'douban':
      return uid ? `https://www.douban.com/people/${uid}/` : 'https://www.douban.com/';
    case 'infoq':
      return 'https://xie.infoq.cn/';
    case 'tencentcloud':
      return uid ? `https://cloud.tencent.com/developer/user/${uid}` : 'https://cloud.tencent.com/developer';
    case 'aliyun':
      return 'https://developer.aliyun.com/creator';
    case 'toutiao':
      return 'https://mp.toutiao.com/profile_v4/index';
    case 'netease':
      return 'https://mp.163.com/';
    case 'jianshu':
      return 'https://www.jianshu.com/';
    case 'douyin':
      return 'https://creator.douyin.com/';
    case 'om':
      return 'https://om.qq.com/';
    case 'sspai':
      return uid ? `https://sspai.com/u/${uid}/updates` : 'https://sspai.com/';
    case 'smzdm':
      return uid ? `https://zhiyou.smzdm.com/member/${uid}/` : 'https://zhiyou.smzdm.com/';
    case 'twitter': {
      const cleanId = uid.replace(/^@/, '');
      if (!cleanId) return 'https://x.com/home';
      return /^\d+$/.test(cleanId)
        ? `https://x.com/intent/user?user_id=${cleanId}`
        : `https://x.com/${encodeURIComponent(cleanId)}`;
    }
    case 'facebook': {
      const cleanId = uid.replace(/^@/, '');
      if (!cleanId) return 'https://www.facebook.com/';
      return /^\d+$/.test(cleanId)
        ? `https://www.facebook.com/profile.php?id=${cleanId}`
        : `https://www.facebook.com/${encodeURIComponent(cleanId)}`;
    }
    case 'instagram':
      return uid && !/^\d+$/.test(uid) ? `https://www.instagram.com/${uid}/` : 'https://www.instagram.com/';
    case 'medium':
      return uid ? `https://medium.com/@${uid.replace(/^@/, '')}` : 'https://medium.com/';
    case 'devto':
      return uid ? `https://dev.to/${uid}` : 'https://dev.to/dashboard';
    case 'substack':
      return uid ? `https://substack.com/@${uid.replace(/^@/, '')}` : 'https://substack.com/publish/home';
    case 'dayu':
      return 'https://mp.dayu.com/dashboard/index';
    case 'yidian':
      return 'https://mp.yidianzixun.com/';
    case 'sohufocus':
      return 'https://mp.focus.cn/';
    case 'wordpress':
    case 'typecho':
    case 'metaweblog': {
      const safeSite = validateSafeCmsUrl(cmsMetaMap[id]?.url || plat.siteUrl || '');
      return safeSite || '';
    }
    default:
      return plat.writeUrl || '';
  }
};

const openUserHome = (plat, event) => {
  if (event) {
    event.stopPropagation();
  }
  if (!plat || plat.id === 'zip-download') return;
  soundEngine.playClick();
  const url = getUserHomeUrl(plat);
  if (!url) return;
  if (isExtensionInstalled.value) {
    window.postMessage({ type: 'NICEMD_OPEN_TAB', url }, '*');
  } else {
    window.open(url, '_blank');
  }
};

const getPublishTitle = () => {
  return (props.articleTitle && props.articleTitle.trim()) ? props.articleTitle.trim() : '未命名文档';
};

const downloadMarkdownFile = (markdownText) => {
  const fileName = getPublishTitle() + '.md';
  const blob = new Blob([markdownText], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const toggleSelect = (plat) => {
  soundEngine.playClick();
  if (plat.loginStatus !== 'logged_in' && plat.id !== 'zip-download') {
    openLoginTab(plat);
    return;
  }
  plat.selected = !plat.selected;
};

const selectedCount = computed(() => {
  return visiblePlatforms.value.filter(p => p.selected).length;
});

const selectAll = (val) => {
  soundEngine.playClick();
  visiblePlatforms.value.forEach(p => {
    if (val) {
      if (p.id === 'zip-download' || p.loginStatus === 'logged_in') {
        p.selected = true;
      }
    } else {
      p.selected = false;
    }
  });
};

const isAllSelected = computed(() => {
  const selectable = visiblePlatforms.value.filter(p => p.id === 'zip-download' || p.loginStatus === 'logged_in');
  return selectable.length > 0 && selectable.every(p => p.selected);
});

const toggleSelectAll = () => {
  selectAll(!isAllSelected.value);
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const publishPlatform = async (plat, title, targetHtml) => {
  const resolvedCover = await resolvePublishCover(coverImage.value);
  return new Promise((resolve) => {
    const handler = (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.type === 'NICEMD_PUBLISH_RESPONSE' && event.data.platform === plat.id) {
        window.removeEventListener('message', handler);
        resolve(event.data);
      }
    };
    window.addEventListener('message', handler);
    const cmsCreds = plat.isCms && cmsMetaMap[plat.id]?.url && cmsSessionSecrets[plat.id]
      ? {
          url: cmsMetaMap[plat.id].url,
          username: cmsMetaMap[plat.id].username,
          password: cmsSessionSecrets[plat.id],
          endpoint: cmsMetaMap[plat.id].endpoint || ''
        }
      : undefined;
    window.postMessage({
      type: 'NICEMD_PUBLISH',
      payload: {
        platform: plat.id,
        title,
        markdown: props.markdown,
        html: targetHtml,
        scheduled: isScheduled.value ? scheduledTime.value : null,
        isOriginal: isOriginalDeclaration.value,
        cover: resolvedCover,
        cmsCredentials: cmsCreds
      }
    }, '*');
  });
};

const countArticleImages = (markdown, html) => {
  const mdMatches = (markdown || '').match(/!\[.*?\]\((https?:\/\/[^\s)]+)\)/g) || [];
  const htmlMatches = (html || '').match(/<img[^>]+src="([^"]+)"/gi) || [];
  const uniqueImages = new Set();
  mdMatches.forEach(m => {
    const srcMatch = m.match(/\((https?:\/\/[^\s)]+)\)/);
    if (srcMatch && !srcMatch[1].startsWith('data:')) uniqueImages.add(srcMatch[1]);
  });
  htmlMatches.forEach(m => {
    const srcMatch = m.match(/src="([^"]+)"/i);
    if (srcMatch && !srcMatch[1].startsWith('data:')) uniqueImages.add(srcMatch[1]);
  });
  return uniqueImages.size;
};

const launchBatchPlatforms = computed(() => {
  if (launchBatchIds.value.length === 0) return [];
  const idSet = new Set(launchBatchIds.value);
  return platforms.value.filter(p => idSet.has(p.id));
});

const launchProgressSummary = computed(() =>
  computeBatchLaunchProgress(launchBatchPlatforms.value)
);

const liquidButtonStatus = computed(() =>
  resolveLiquidButtonStatus({
    isLaunching: isLaunching.value,
    isCompleteHold: isLaunchCompleteHold.value
  })
);

const launchButtonLabel = computed(() =>
  formatLaunchButtonLabel({
    isLaunching: isLaunching.value,
    isCompleteHold: isLaunchCompleteHold.value,
    isFinished: isFinished.value,
    selectedCount: selectedCount.value,
    displayPercent: launchDisplayProgress.value,
    summary: launchProgressSummary.value,
    includePercent: false
  })
);

// When channel selection changes while idle/done, immediately reset completion hold so user can launch updated selection
watch(selectedCount, () => {
  if (isLaunching.value) return;
  if (isLaunchCompleteHold.value || isFinished.value) {
    clearLaunchVisualTimers();
    isLaunchCompleteHold.value = false;
    isFinished.value = false;
    launchDisplayProgress.value = 0;
  }
});

const finalizeLaunchComplete = () => {
  if (!awaitingReachFull) return;
  awaitingReachFull = false;

  if (launchReachFullFallbackTimer) {
    clearTimeout(launchReachFullFallbackTimer);
    launchReachFullFallbackTimer = null;
  }

  isFinished.value = true;
  isLaunching.value = false;
  isLaunchCompleteHold.value = true;
  soundEngine.playChime();

  if (launchProgressSummary.value.succeeded > 0) {
    void fireConfetti({
      particleCount: 70,
      spread: 60,
      origin: { x: 0.8, y: 0.6 }
    });
  }

  // Hold the full-pipe done state long enough to showcase the finish sweep & checkmark draw
  launchCompleteHoldTimer = setTimeout(() => {
    isLaunchCompleteHold.value = false;
    launchDisplayProgress.value = 0;
    launchCompleteHoldTimer = null;
  }, 1600);
};

const handleLiquidReachFull = () => {
  finalizeLaunchComplete();
};

const handleLaunch = async () => {
  if (isLaunching.value) return;
  if (isLaunchCompleteHold.value) {
    clearLaunchVisualTimers();
    isLaunchCompleteHold.value = false;
  }
  
  const selectedList = visiblePlatforms.value.filter(p => p.selected && (p.id === 'zip-download' || p.loginStatus === 'logged_in'));
  if (selectedList.length === 0) return;

  soundEngine.playClick();
  clearLaunchVisualTimers();
  isLaunching.value = true;
  isFinished.value = false;
  isLaunchCompleteHold.value = false;
  launchBatchIds.value = selectedList.map(p => p.id);
  launchDisplayProgress.value = 6;
  
  const imgCount = countArticleImages(props.markdown, props.html);

  selectedList.forEach(p => {
    p.status = 'idle';
    p.progress = 0;
    p.syncMessage = '';
    p.draftUrl = '';
  });

  // Smoothly advance the liquid water level to track real channel progress and stay alive during network waits
  launchProgressTimer = setInterval(() => {
    const summary = launchProgressSummary.value;
    launchDisplayProgress.value = advanceLiquidProgress(
      launchDisplayProgress.value,
      summary.rawPercent,
      {
        isLaunching: isLaunching.value,
        allSettled: summary.allSettled,
        creepCap: 92,
        creepStep: 1.35
      }
    );
  }, 60);

  const title = getPublishTitle();

  const publishPromises = selectedList.map(async (plat) => {
    plat.status = 'ignition';
    plat.progress = 15;
    plat.syncMessage = '准备同步...';
    await sleep(200 + Math.random() * 150);

    if (plat.id === 'zip-download') {
      plat.status = 'launched';
      plat.progress = 56;
      plat.syncMessage = '正在导出...';
      await sleep(180);
      downloadMarkdownFile(props.markdown);
      plat.status = 'success';
      plat.progress = 100;
      plat.syncMessage = '导出成功';
      return;
    }

    if (!isExtensionInstalled.value) {
      plat.status = 'launched';
      plat.progress = 48;
      plat.syncMessage = '整理排版中...';
      await sleep(200);
      await copyPlatformContent(plat);
      plat.progress = 84;
      await sleep(160);
      plat.status = 'success';
      plat.progress = 100;
      plat.syncMessage = '已复制内容';
      return;
    }

    const activeThemeObj = themes.find(t => t.id === props.themeId) || themes[0];
    const effectiveStyles = resolveEffectivePreviewStyles(props.customStyles, activeThemeObj);
    const effectiveCustomCss = resolveEffectiveCustomCss(effectiveStyles, activeThemeObj);
    const targetCodeTheme = effectiveStyles?.code?.codeThemeId || props.codeThemeId;
    // 仅微信公众号等支持微信卡片内联样式的 HTML 渠道使用 WeChat 排版编译；
    // 企鹅号(om)、搜狐号(sohu)等严格富文本编辑器会破坏微信 <section style="display:inline-table; width:34px"> 装饰标题导致竖排重叠，必须使用干净语义化 HTML
    const SEMANTIC_HTML_PLATFORMS = new Set(['om', 'sohu']);
    const targetHtml = (plat.format === 'html' && !SEMANTIC_HTML_PLATFORMS.has(plat.id))
      ? compileToWeChatHtml(props.html, props.themeId, targetCodeTheme, effectiveCustomCss, effectiveStyles, null, { isExport: true, imageOverrides: props.imageOverrides })
      : stripOssProcessFromHtml(props.html || '');

    // Dynamic Image Conversion Steps if images exist
    if (imgCount > 0) {
      for (let i = 1; i <= imgCount; i++) {
        plat.status = 'launched';
        plat.progress = 15 + Math.round((i / imgCount) * 50);
        plat.syncMessage = `图片转换 (${i}/${imgCount})`;
        await sleep(180 + Math.random() * 120);
      }
    } else {
      plat.status = 'launched';
      plat.progress = 55;
      plat.syncMessage = '正在分发...';
      await sleep(180);
    }

    plat.progress = 75;
    plat.syncMessage = '保存草稿中...';

    try {
      const response = await publishPlatform(plat, title, targetHtml);
      if (response.success) {
        plat.status = 'success';
        plat.progress = 100;
        plat.syncMessage = response.tabOpened ? '已打开并自动填充' : '同步成功 100%';
        if (response.postUrl) {
          plat.draftUrl = response.postUrl;
          // 避免扩展端已自动打开的辅助发布标签页被重复打开
          if (isOpenDraftsAfterSync.value && !response.tabOpened) {
            window.open(response.postUrl, '_blank');
          }
        }
      } else {
        plat.status = 'failed';
        plat.progress = 0;
        plat.syncMessage = response.error || '通道错误';
        plat.errorMsg = response.error || '通道错误';
      }
    } catch (err) {
      plat.status = 'failed';
      plat.progress = 0;
      plat.syncMessage = err.message || '发布失败';
      plat.errorMsg = err.message;
    }
  });

  await Promise.all(publishPromises);

  // Write fully styled HTML & Markdown to clipboard for instant pasting anywhere
  try {
    const activeThemeObj = themes.find(t => t.id === props.themeId) || themes[0];
    const effectiveStyles = resolveEffectivePreviewStyles(props.customStyles, activeThemeObj);
    const effectiveCustomCss = resolveEffectiveCustomCss(effectiveStyles, activeThemeObj);
    const targetCodeTheme = effectiveStyles?.code?.codeThemeId || props.codeThemeId;
    const finalHtml = compileToWeChatHtml(props.html, props.themeId, targetCodeTheme, effectiveCustomCss, effectiveStyles, null, { isExport: true, imageOverrides: props.imageOverrides });
    const htmlBlob = new Blob([finalHtml], { type: 'text/html' });
    const textBlob = new Blob([props.markdown], { type: 'text/plain' });
    const item = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob
    });
    await navigator.clipboard.write([item]);
  } catch (err) {
    // ignore
  }

  if (launchProgressTimer) {
    clearInterval(launchProgressTimer);
    launchProgressTimer = null;
  }
  launchDisplayProgress.value = 100;
  awaitingReachFull = true;
  // Wait for the WebGL water meniscus to visibly fill the tube (reach-full), with a safe fallback timer
  launchReachFullFallbackTimer = setTimeout(() => {
    finalizeLaunchComplete();
  }, 1500);
};

const copyPlatformContent = async (platform) => {
  try {
    if (platform.id === 'zip-download') {
      downloadMarkdownFile(props.markdown);
      return;
    }

    if (platform.draftUrl) {
      soundEngine.playClick();
      window.open(platform.draftUrl, '_blank');
      return;
    }
    
    if (platform.format === 'html') {
      const activeThemeObj = themes.find(t => t.id === props.themeId) || themes[0];
      const effectiveStyles = resolveEffectivePreviewStyles(props.customStyles, activeThemeObj);
      const effectiveCustomCss = resolveEffectiveCustomCss(effectiveStyles, activeThemeObj);
      const targetCodeTheme = effectiveStyles?.code?.codeThemeId || props.codeThemeId;
      const SEMANTIC_HTML_PLATFORMS = new Set(['om', 'sohu']);
      const finalHtml = !SEMANTIC_HTML_PLATFORMS.has(platform.id)
        ? compileToWeChatHtml(props.html, props.themeId, targetCodeTheme, effectiveCustomCss, effectiveStyles, null, { isExport: true, imageOverrides: props.imageOverrides })
        : stripOssProcessFromHtml(props.html || '');
      const htmlBlob = new Blob([finalHtml], { type: 'text/html' });
      const textBlob = new Blob([props.markdown], { type: 'text/plain' });
      const item = new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob
      });
      await navigator.clipboard.write([item]);
      window.open(platform.writeUrl, '_blank');
    } else {
      if (isExtensionInstalled.value) {
        const title = getPublishTitle();
        window.postMessage({
          type: 'NICEMD_PUBLISH',
          payload: {
            platform: platform.id,
            title,
            markdown: props.markdown,
            html: stripOssProcessFromHtml(props.html || '')
          }
        }, '*');
      } else {
        await navigator.clipboard.writeText(props.markdown);
        window.open(platform.writeUrl, '_blank');
      }
    }
  } catch (e) {
    logger.error(e);
  }
};

let openCheckDeferTimer = null;
let launchpadWarmTimer = 0;
const hasOpenedOnce = ref(Boolean(props.isOpen));

watch(() => props.isOpen, async (newVal) => {
  if (openCheckDeferTimer) {
    clearTimeout(openCheckDeferTimer);
    openCheckDeferTimer = null;
  }
  if (newVal) {
    hasOpenedOnce.value = true;
    initScheduledTime();
    // Defer bridge IPC & progressive status updates until after the drawer slide-in completes
    // so cached statuses render immediately at 0ms without reactive list churn mid-animation.
    openCheckDeferTimer = setTimeout(async () => {
      openCheckDeferTimer = null;
      if (!props.isOpen) return;
      window.postMessage({ type: 'NICEMD_GET_CONFIG' }, '*');
      if (!isExtensionInstalled.value) {
        await pingExtension(600);
      }
      if (props.isOpen && isExtensionInstalled.value && !isCheckingLogins.value) {
        showExtensionTip.value = false;
        checkAllLogins({ force: false, scope: 'visible' });
      }
    }, 210);
  }
});

const handleBridgeMessage = (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'NICEMD_PONG') {
    const wasInstalled = isExtensionInstalled.value;
    const hadPendingPing = pendingPingResolvers.length > 0;
    isExtensionInstalled.value = true;
    showExtensionTip.value = false;
    if (hadPendingPing) {
      const resolvers = pendingPingResolvers.splice(0, pendingPingResolvers.length);
      resolvers.forEach(fn => fn());
    }
    if (!wasInstalled && !hadPendingPing && props.isOpen && !isCheckingLogins.value) {
      syncCmsConfigsFromExtension();
      checkAllLogins({ force: false, scope: 'visible' });
    } else if (!wasInstalled) {
      syncCmsConfigsFromExtension();
    }
  }

  if (data.type === 'NICEMD_GET_CONFIG_RESPONSE') {
    // Configuration retrieved
  }

  // Progressive single-platform update as each worker finishes
  if (data.type === 'NICEMD_CHECK_LOGIN_PROGRESS') {
    if (data.requestId && activeCheckRequestId && data.requestId !== activeCheckRequestId) {
      return;
    }
    // Reset sliding watchdog on every incoming progress event
    if (isCheckingLogins.value) {
      armCheckWatchdog(activeCheckRequestId, 14000);
    }
    if (data.id && data.status !== undefined) {
      applySingleStatus(data.id, data.status);
    }
    if (typeof data.completed === 'number' && typeof data.total === 'number') {
      checkProgress.completed = data.completed;
      checkProgress.total = data.total;
      if (data.completed >= data.total) {
        saveLoginsToCache(null, activeCheckScope !== 'single');
        finishLoginCheck();
      }
    }
  }

  if (data.type === 'NICEMD_CHECK_LOGINS_RESPONSE') {
    if (data.requestId && activeCheckRequestId && data.requestId !== activeCheckRequestId) {
      return;
    }
    const isPushUpdate = !data.requestId;
    if (isPushUpdate && data.success && data.statuses) {
      const now = Date.now();
      Object.keys(data.statuses).forEach((id) => {
        if (data.statuses[id]?.loggedIn) {
          lastPushUpdatedAt[id] = now;
        }
      });
      // Supersede any older in-flight batch check so stale pre-login results cannot overwrite this push
      activeCheckRequestId++;
    }
    if (data.success && data.statuses) {
      applyStatusesToPlatforms(data.statuses);
      saveLoginsToCache(data.statuses, activeCheckScope !== 'single');
    } else if (data.error && /invalidated/i.test(data.error)) {
      isExtensionInstalled.value = false;
      showExtensionTip.value = true;
    }
    checkProgress.completed = checkProgress.total;
    finishLoginCheck();
  }
};

const handleWindowFocus = () => {
  if (!props.isOpen && !showPlatformManageModal.value) return;
  if (!isExtensionInstalled.value) {
    pingExtension(500).then((ok) => {
      if (ok && (props.isOpen || showPlatformManageModal.value)) {
        checkAllLogins({ force: false, scope: 'visible' });
      }
    });
    return;
  }
  if (pendingLoginPlatformId) {
    const targetId = pendingLoginPlatformId;
    pendingLoginPlatformId = null;
    const targetPlat = platforms.value.find(p => p.id === targetId);
    const recentlyPushedLoggedIn =
      targetPlat?.loginStatus === 'logged_in' &&
      Date.now() - (lastPushUpdatedAt[targetId] || 0) < 4000;
    if (!recentlyPushedLoggedIn) {
      // Fast single-platform verification when returning from a login tab (~200ms)
      checkAllLogins({ force: true, scope: 'single', platformIds: [targetId] });
    }
    return;
  }
  // If user logged into WeChat directly in another tab and returned here, recheck WeChat quietly
  const wechatPlat = platforms.value.find(p => p.id === 'wechat');
  const now = Date.now();
  if (wechatPlat && wechatPlat.loginStatus !== 'logged_in' && !isCheckingLogins.value && now - lastFocusWechatCheckAt > 4000) {
    lastFocusWechatCheckAt = now;
    checkAllLogins({ force: true, scope: 'single', platformIds: ['wechat'] });
  }
};

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    handleWindowFocus();
  }
};

onMounted(() => {
  initScheduledTime();
  loadOpenDraftsPref();
  loadCachedLogins(); // 立即载入本地缓存状态，打开 0ms 即时呈现
  loadCmsMetaLocal(); // 载入自建博客站点元数据（不含明文密码）
  loadSavedEnabledPlatforms();

  window.addEventListener('message', handleBridgeMessage);
  window.addEventListener('focus', handleWindowFocus);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  setTimeout(() => {
    window.postMessage({ type: 'NICEMD_PING' }, '*');
  }, 300);

  if (!hasOpenedOnce.value && typeof window !== 'undefined') {
    const warm = () => {
      hasOpenedOnce.value = true;
    };
    if (typeof window.requestIdleCallback === 'function') {
      launchpadWarmTimer = window.requestIdleCallback(warm, { timeout: 1200 });
    } else {
      launchpadWarmTimer = window.setTimeout(warm, 700);
    }
  }
});

onUnmounted(() => {
  if (launchpadWarmTimer) {
    if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(launchpadWarmTimer); } catch {}
    }
    clearTimeout(launchpadWarmTimer);
    launchpadWarmTimer = 0;
  }
  clearLaunchVisualTimers();
  if (openCheckDeferTimer) {
    clearTimeout(openCheckDeferTimer);
    openCheckDeferTimer = null;
  }
  clearCheckWatchdog();
  window.removeEventListener('message', handleBridgeMessage);
  window.removeEventListener('focus', handleWindowFocus);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});

const healthCheckExpanded = ref(false);

const healthReport = computed(() => {
  if (!props.isOpen) {
    return {
      status: 'pass',
      errorCount: 0,
      warnCount: 0,
      infoCount: 0,
      totalCount: 0,
      summary: '全部通过',
      items: [],
    };
  }
  return runPublishHealthCheck({
    title: getPublishTitle(),
    markdown: props.markdown || '',
    html: props.html || '',
    coverImage: coverImage.value || '',
  });
});

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      healthCheckExpanded.value = healthReport.value.errorCount > 0;
    }
  }
);

const toggleHealthCheck = () => {
  if (healthReport.value.totalCount === 0) return;
  healthCheckExpanded.value = !healthCheckExpanded.value;
};

const getHealthSeverityLabel = (severity) => {
  if (severity === 'error') return '需处理';
  if (severity === 'warn') return '建议';
  return '提示';
};

const handleHealthCheckAction = (item) => {
  if (item?.action === 'select-cover') {
    triggerCoverUpload();
  }
};
</script>

<template>
  <template v-if="hasOpenedOnce">
    <Transition name="nx-drawer" appear>
      <div v-show="isOpen" class="modal-overlay" @click.self="emit('close')">
    <aside class="right-drawer-panel">
      <!-- Drawer header -->
      <div class="drawer-top-bar">
        <div class="brand-header-left">
          <div class="brand-icon-badge" aria-hidden="true">
            <Send :size="18" :stroke-width="2" class="brand-plane-icon" />
          </div>
          <div class="brand-title-wrap">
            <h2 class="brand-title-cn">多渠道内容分发</h2>
            <p class="brand-subtitle-cn">一键发布到多个平台</p>
          </div>
        </div>
        <button @click="emit('close')" class="btn-drawer-close" aria-label="关闭分发弹窗">
          <X size="16" />
        </button>
      </div>

      <!-- Drawer Scrollable Content -->
      <div class="drawer-content-scroll">
        <!-- Unified Compact Article + Cover Overview Card -->
        <div class="article-overview-card">
          <!-- Hidden File Input for Custom Cover Upload -->
          <input 
            type="file" 
            ref="fileInputRef" 
            accept="image/*" 
            class="hidden-file-input" 
            @change="handleCoverUpload"
          />

          <div
            v-if="coverImage"
            class="overview-cover-thumb"
            @click="openCoverPreview"
            title="点击预览封面大图"
          >
            <img :src="coverImage" alt="文章封面" class="overview-cover-img" @error="handleCoverError" />
            <div class="overview-cover-zoom" @click.stop="openCoverPreview">
              <Maximize2 size="11" />
            </div>
          </div>
          <button
            v-else
            type="button"
            class="overview-cover-empty"
            @click="triggerCoverUpload"
          >
            <ImageIcon size="16" />
            <span>添加封面</span>
          </button>

          <div class="article-overview-body">
            <h3 class="current-doc-title" :data-tooltip="getPublishTitle()" data-tooltip-truncated="true">
              {{ getPublishTitle() }}
            </h3>
            <div class="current-doc-meta">
              <span class="doc-meta-item">{{ (markdown || '').length.toLocaleString() }} 字</span>
              <span class="doc-meta-dot" aria-hidden="true">·</span>
              <span class="doc-meta-item">{{ countArticleImages(markdown, html) }} 张插图</span>
            </div>
            <div class="overview-cover-links">
              <button type="button" class="overview-link-btn is-cover-accent" @click="triggerCoverUpload">
                {{ coverImage ? '更换封面' : '选择封面' }}
              </button>
              <template v-if="coverImage">
                <span class="doc-meta-dot" aria-hidden="true">·</span>
                <button type="button" class="overview-link-btn" @click="handleRemoveCover">
                  不设封面
                </button>
              </template>
            </div>
          </div>
        </div>

        <!-- Pre-Publish Health Check Strip -->
        <section
          class="health-check-strip"
          :class="[`is-${healthReport.status}`, { 'is-expanded': healthCheckExpanded && healthReport.totalCount > 0 }]"
          aria-label="发布前体检"
        >
          <button
            v-if="healthReport.totalCount > 0"
            type="button"
            class="health-check-header"
            :aria-expanded="healthCheckExpanded"
            @click="toggleHealthCheck"
          >
            <span class="health-check-title-wrap">
              <ShieldCheck :size="14" class="health-check-icon" aria-hidden="true" />
              <span class="health-check-title">发布前体检</span>
            </span>
            <span class="health-check-right">
              <span class="health-check-summary" :class="`is-${healthReport.status}`">
                {{ healthReport.summary }}
              </span>
              <ChevronDown
                :size="14"
                class="health-check-chevron"
                :class="{ 'is-open': healthCheckExpanded }"
                aria-hidden="true"
              />
            </span>
          </button>

          <div v-else class="health-check-header is-static">
            <span class="health-check-title-wrap">
              <ShieldCheck :size="14" class="health-check-icon" aria-hidden="true" />
              <span class="health-check-title">发布前体检</span>
            </span>
            <span class="health-check-summary is-pass">全部通过</span>
          </div>

          <ul v-if="healthCheckExpanded && healthReport.totalCount > 0" class="health-check-list">
            <li v-for="item in healthReport.items" :key="item.id" class="health-check-row">
              <span class="health-check-severity" :class="`is-${item.severity}`">
                {{ getHealthSeverityLabel(item.severity) }}
              </span>
              <div class="health-check-copy">
                <div class="health-check-item-title">{{ item.title }}</div>
                <div class="health-check-item-detail">{{ item.detail }}</div>
              </div>
              <button
                v-if="item.action"
                type="button"
                class="health-check-action-btn"
                @click="handleHealthCheckAction(item)"
              >
                {{ item.actionLabel || '处理' }}
              </button>
            </li>
          </ul>
        </section>

        <!-- Section 1: 分发渠道 -->
        <section class="drawer-section drawer-channels-section">
          <div class="drawer-section-header">
            <div class="section-title-left">
              <h3 class="drawer-section-title">分发渠道</h3>
              <span class="channels-summary-meta">
                已选 {{ selectedCount }} / {{ loggedInCount }}
              </span>
            </div>
            
            <!-- Direct Actions Toolbar -->
            <div class="header-actions-group">
              <button 
                class="btn-action-tool btn-select-toggle" 
                :disabled="loggedInCount === 0"
                @click="toggleSelectAll"
              >
                <span>{{ isAllSelected ? '取消全选' : '全选' }}</span>
              </button>

              <button 
                class="btn-action-tool btn-batch-manage" 
                @click="showPlatformManageModal = true"
              >
                <Layers size="12" />
                <span>渠道管理</span>
              </button>
              
              <button 
                class="btn-action-dark btn-refresh-status" 
                @click="handleManualRefresh" 
                :disabled="isCheckingLogins"
              >
                <RotateCw size="12" :class="{ 'spin-anim': isCheckingLogins }" />
                <span v-if="isCheckingLogins && checkProgress.total > 0" class="refresh-progress-num">
                  {{ checkProgress.completed }}/{{ checkProgress.total }}
                </span>
                <span v-else>刷新</span>
              </button>
            </div>
          </div>

          <!-- Progressive Login Check Progress Strip -->
          <div v-if="isCheckingLogins && checkProgress.total > 0" class="check-progress-track">
            <div class="check-progress-fill" :style="{ width: checkProgressPercent + '%' }"></div>
          </div>

          <!-- Extension Not Connected Inline Notice -->
          <div v-if="showExtensionTip && !isExtensionInstalled" class="extension-offline-notice">
            <span class="extension-offline-text">未连接到发布助手扩展（已安装请在浏览器扩展页刷新插件并重载本页）</span>
            <button type="button" class="extension-retry-btn" @click="handleManualRefresh">重试</button>
          </div>

          <!-- Compact Segmented Filter Bar -->
          <div
            v-if="visiblePlatforms.length > 0"
            class="channels-filter-bar"
            role="tablist"
            aria-label="渠道状态筛选"
            :style="{ '--filter-active-idx': channelFilterIndex }"
          >
            <span class="filter-bar-glider" aria-hidden="true"></span>
            <button
              type="button"
              role="tab"
              :aria-selected="channelFilter === 'all'"
              class="channel-filter-tab"
              :class="{ active: channelFilter === 'all' }"
              @click="channelFilter = 'all'"
            >
              <span>全部</span>
              <span class="filter-tab-num">{{ visiblePlatforms.length }}</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="channelFilter === 'logged'"
              class="channel-filter-tab"
              :class="{ active: channelFilter === 'logged' }"
              @click="channelFilter = 'logged'"
            >
              <span>已登录</span>
              <span class="filter-tab-num">{{ loggedInCount }}</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="channelFilter === 'unlogged'"
              class="channel-filter-tab"
              :class="{ active: channelFilter === 'unlogged' }"
              @click="channelFilter = 'unlogged'"
            >
              <span>未登录</span>
              <span class="filter-tab-num">{{ unloggedCount }}</span>
            </button>
          </div>

          <!-- Platforms List -->
          <div v-if="displayedPlatforms.length > 0" class="platforms-card-box">
            <div 
              v-for="plat in displayedPlatforms" 
              :key="plat.id"
              class="platform-row-item"
              :class="[
                { 'is-selected': plat.selected },
                { 'is-logged-in': plat.loginStatus === 'logged_in' || plat.id === 'zip-download' },
                { 'is-unlogged': plat.loginStatus !== 'logged_in' && plat.id !== 'zip-download' },
                { 'is-checking-row': plat.loginStatus === 'checking' }
              ]"
              @click="handlePlatformRowClick(plat)"
            >
              <!-- Left: Checkbox Selector -->
              <div 
                v-if="plat.loginStatus === 'logged_in' || plat.id === 'zip-download'"
                class="row-select-checkbox"
                :class="{ 'is-checked': plat.selected }"
                @click.stop="toggleSelect(plat)"
              >
                <Check v-if="plat.selected" size="11" class="check-svg" />
              </div>
              <div 
                v-else
                class="row-select-checkbox is-disabled"
                @click.stop="openLoginTab(plat)"
                title="点击前往登录"
              ></div>

              <!-- Brand Icon -->
              <div class="platform-icon-wrapper" :style="{ backgroundColor: plat.iconUrl ? 'transparent' : plat.color }">
                <img 
                  v-if="plat.iconUrl" 
                  :src="plat.iconUrl" 
                  :alt="plat.name" 
                  class="platform-icon-img" 
                />
                <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#64748b" stroke-width="2">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                  <polyline points="22,6 12,13 2,6"/>
                </svg>
              </div>

              <!-- Center: Name & Account -->
              <div class="platform-meta" :class="{ 'is-unlogged-meta': plat.loginStatus !== 'logged_in' && plat.id !== 'zip-download' }">
                <span class="platform-name">{{ plat.name }}</span>
                <span 
                  v-if="plat.loginStatus === 'logged_in' || plat.id === 'zip-download'" 
                  class="platform-sub"
                  :class="{ 'is-clickable-user': plat.id !== 'zip-download' }"
                  @click.stop="openUserHome(plat, $event)"
                  :title="plat.id === 'zip-download' ? '' : '打开主页'"
                >
                  {{ plat.username || '已登录' }}
                </span>
              </div>

              <!-- Middle: Live Sync Progress (Only during active publish) -->
              <div class="platform-sync-center" v-if="plat.status && plat.status !== 'idle'">
                <div class="sync-stage-pill" :class="`is-stage-${plat.status}`">
                  <div v-if="plat.status === 'ignition' || plat.status === 'launched'" class="sync-spinner-ring"></div>
                  <CheckCircle2 v-else-if="plat.status === 'success'" size="12" class="sync-check-icon" />
                  <span v-else-if="plat.status === 'failed'" class="sync-fail-icon">✕</span>
                  <span class="sync-stage-label" :data-tooltip="plat.syncMessage" data-tooltip-truncated="true">{{ plat.syncMessage || (plat.status === 'success' ? '同步成功 100%' : '正在同步...') }}</span>
                </div>
              </div>

              <!-- Right: Clean Status Label & Chevron -->
              <div class="platform-action-wrap">
                <button
                  v-if="plat.isCms && plat.loginStatus === 'logged_in'"
                  type="button"
                  class="btn-cms-edit-inline"
                  :aria-label="`配置 ${plat.name} 站点`"
                  title="编辑站点配置"
                  @click.stop="openCmsConfigModal(plat)"
                >
                  <Settings2 :size="13" />
                </button>
                <span 
                  v-if="plat.loginStatus === 'logged_in' || plat.id === 'zip-download'" 
                  class="status-text-ready"
                  :class="{ 'is-selected-state': plat.selected }"
                >
                  {{ plat.selected ? '已选' : '就绪' }}
                </span>

                <span v-else-if="plat.loginStatus === 'checking'" class="status-text-checking">
                  检测中
                </span>

                <span v-else class="text-go-login">
                  {{ plat.isCms ? '配置站点' : '去登录' }}
                </span>

                <ChevronRight size="14" class="row-chevron-arrow" />

                <button
                  type="button"
                  class="btn-channel-remove"
                  :class="{ 'is-unlogged-remove': plat.loginStatus !== 'logged_in' && plat.id !== 'zip-download' }"
                  :aria-label="`移出 ${plat.name}`"
                  title="移出分发列表"
                  @click.stop="removePlatformFromDrawer(plat)"
                >
                  <X :size="13" :stroke-width="2" />
                </button>
              </div>
            </div>
          </div>

          <!-- Empty State: No enabled channels at all -->
          <div v-else-if="visiblePlatforms.length === 0" class="channels-empty-card">
            <div class="channels-empty-icon">
              <Layers size="20" />
            </div>
            <div class="channels-empty-title">暂未选择发布渠道</div>
            <p class="channels-empty-desc">仅展示已开启的平台，请在渠道管理中选择</p>
            <div class="channels-empty-actions">
              <button type="button" class="btn-empty-primary" @click="showPlatformManageModal = true">
                选择渠道
              </button>
            </div>
          </div>

          <!-- Empty State: Filtered tab has 0 items -->
          <div v-else class="channels-empty-card is-compact">
            <div class="channels-empty-title">
              {{ channelFilter === 'logged' ? '暂无已登录渠道' : '所有展示渠道均已登录' }}
            </div>
            <p class="channels-empty-desc">
              {{ channelFilter === 'logged' ? '请切换到全部渠道点击「去登录」，或刷新重新检测状态' : '当前开启的渠道都已就绪，可直接勾选发布' }}
            </p>
            <div class="channels-empty-actions">
              <button type="button" class="btn-empty-secondary" @click="channelFilter = 'all'">
                查看全部渠道
              </button>
              <button
                v-if="channelFilter === 'logged'"
                type="button"
                class="btn-empty-primary"
                :disabled="isCheckingLogins"
                @click="handleManualRefresh"
              >
                重新检测
              </button>
            </div>
          </div>
        </section>
      </div>

      <!-- Drawer Footer Launch Action Button -->
      <div class="drawer-footer">
        <LiquidPublishButton
          :progress="launchDisplayProgress"
          :status="liquidButtonStatus"
          :label="launchButtonLabel"
          :disabled="selectedCount === 0"
          :show-percent="true"
          height="48px"
          border-radius="12px"
          @click="handleLaunch"
          @reach-full="handleLiquidReachFull"
        />

        <div class="drawer-footer-meta">
          <div 
            class="open-drafts-option" 
            @click="isOpenDraftsAfterSync = !isOpenDraftsAfterSync"
          >
            <div class="orange-ring-radio" :class="{ 'is-checked': isOpenDraftsAfterSync }">
              <Check v-if="isOpenDraftsAfterSync" size="10" class="check-svg" />
            </div>
            <span class="open-drafts-label">发布后打开草稿</span>
          </div>

          <span class="footer-check-caption">
            <template v-if="isCheckingLogins && checkProgress.total > 0">
              检测中 {{ checkProgress.completed }}/{{ checkProgress.total }}
            </template>
            <template v-else-if="lastCheckedLabel">
              上次检测 {{ lastCheckedLabel }}
            </template>
            <template v-else-if="!isExtensionInstalled">
              复制分发模式
            </template>
          </span>
        </div>
      </div>
    </aside>

    <!-- Platform Management Modal (单栏聚焦：搜索 + 状态筛选 + 已登录置顶开关) -->
    <div 
      v-if="showPlatformManageModal" 
      class="manage-modal-backdrop" 
      @click.self="showPlatformManageModal = false"
    >
      <div class="manage-modal-card" role="dialog" aria-modal="true" aria-labelledby="manage-modal-title">
        <div class="manage-modal-header">
          <div class="manage-header-titles">
            <h3 id="manage-modal-title" class="manage-modal-title">发布平台展示管理</h3>
          </div>
          <div class="manage-header-actions">
            <button 
              type="button"
              class="btn-manage-refresh" 
              @click="handleManageRefresh" 
              :disabled="isCheckingLogins" 
              title="重新检测各平台登录状态"
            >
              <RotateCw :size="13" :class="{ 'spin-anim': isCheckingLogins }" />
              <span v-if="isCheckingLogins && checkProgress.total > 0">
                检测中 {{ checkProgress.completed }}/{{ checkProgress.total }}
              </span>
              <span v-else>刷新状态</span>
            </button>
            <button
              type="button"
              class="manage-modal-close"
              aria-label="关闭平台展示管理"
              @click="showPlatformManageModal = false"
            >
              <X :size="16" />
            </button>
          </div>
        </div>

        <!-- Unified Toolbar: Search + Status Segmented Filter + Category Text Tabs -->
        <div class="manage-toolbar">
          <div class="manage-toolbar-row">
            <label class="manage-search-box">
              <Search :size="14" class="manage-search-icon" aria-hidden="true" />
              <input
                v-model="manageSearchQuery"
                type="text"
                class="manage-search-input"
                placeholder="搜索平台名称或账号…"
                aria-label="搜索发布平台"
              />
              <button
                v-if="manageSearchQuery"
                type="button"
                class="manage-search-clear"
                aria-label="清空搜索"
                @click="manageSearchQuery = ''"
              >
                <X :size="12" />
              </button>
            </label>

            <div class="manage-segmented" role="tablist" aria-label="按状态筛选">
              <button
                v-for="item in MANAGE_STATUS_FILTERS"
                :key="item.id"
                type="button"
                role="tab"
                class="manage-seg-btn"
                :class="{ 'is-active': manageStatusFilter === item.id }"
                :aria-selected="manageStatusFilter === item.id"
                @click="manageStatusFilter = item.id"
              >
                <span>{{ item.label }}</span>
                <span class="manage-seg-num">{{ getManageStatusCount(item.id) }}</span>
              </button>
            </div>
          </div>

          <div class="manage-cat-bar" role="tablist" aria-label="按分类筛选">
            <button
              v-for="cat in MANAGE_CATEGORIES"
              :key="cat.id"
              type="button"
              role="tab"
              class="manage-cat-tab"
              :class="{ 'is-active': manageTab === cat.id }"
              :aria-selected="manageTab === cat.id"
              @click="manageTab = cat.id"
            >
              <span>{{ cat.label }}</span>
              <span v-if="cat.id !== 'all'" class="manage-cat-num">{{ manageView.categoryCounts[cat.id] }}</span>
            </button>
          </div>
        </div>

        <!-- Scrollable Body: Logged-in First, Unlogged Below -->
        <div class="manage-scroll-body">
          <!-- Section 1: Ready (Logged-in & Local Offline Tool) -->
          <section v-if="manageView.ready.length > 0" class="manage-section">
            <div class="manage-section-head">
              <div class="manage-section-title-group">
                <h4 class="manage-section-title">已登录</h4>
              </div>
              <div class="manage-section-links">
                <button type="button" class="manage-inline-link" @click="toggleReadyBatch(true)">全部开启</button>
                <span class="summary-sep" aria-hidden="true">/</span>
                <button type="button" class="manage-inline-link" @click="toggleReadyBatch(false)">全部关闭</button>
              </div>
            </div>

            <div class="manage-cards-grid">
              <div
                v-for="plat in manageView.ready"
                :key="plat.id"
                class="manage-card is-ready"
                :class="{ 'is-on': isPlatformShown(plat) }"
                role="switch"
                tabindex="0"
                :aria-checked="isPlatformShown(plat)"
                @click="togglePlatformEnabled(plat)"
                @keydown.enter.prevent="togglePlatformEnabled(plat)"
                @keydown.space.prevent="togglePlatformEnabled(plat)"
              >
                <div class="manage-card-icon">
                  <img v-if="plat.iconUrl" :src="plat.iconUrl" :alt="plat.name" referrerpolicy="no-referrer" />
                  <span v-else class="fallback-icon-letter">{{ plat.name.charAt(0) }}</span>
                </div>

                <div class="manage-card-meta">
                  <span class="manage-card-name">{{ plat.name }}</span>
                  <span
                    v-if="plat.id !== 'zip-download'"
                    class="manage-card-sub is-account"
                    title="点击前往该平台个人主页"
                    @click.stop="openUserHome(plat, $event)"
                  >
                    {{ plat.username || '已登录' }}
                  </span>
                  <span v-else class="manage-card-sub">本地下载</span>
                </div>

                <button
                  v-if="plat.isCms"
                  type="button"
                  class="manage-cms-edit-btn"
                  :aria-label="`编辑 ${plat.name} 站点配置`"
                  title="修改站点配置"
                  @click.stop="openCmsConfigModal(plat)"
                >
                  <Settings2 :size="13" />
                </button>

                <span
                  class="manage-switch"
                  :class="{ 'is-on': isPlatformShown(plat) }"
                  aria-hidden="true"
                >
                  <span class="manage-switch-thumb"></span>
                </span>
              </div>
            </div>
          </section>

          <!-- Section 2: Unlogged Channels -->
          <section v-if="manageView.unlogged.length > 0" class="manage-section is-secondary">
            <div class="manage-section-head">
              <div class="manage-section-title-group">
                <h4 class="manage-section-title">未登录</h4>
              </div>
            </div>

            <div class="manage-cards-grid">
              <div
                v-for="plat in manageView.unlogged"
                :key="plat.id"
                role="button"
                tabindex="0"
                class="manage-card is-unlogged"
                :class="{ 'is-stale-enabled': isPlatformShown(plat) }"
                :title="plat.isCms ? `配置 ${plat.name} 站点连接` : '点击前往该平台登录'"
                @click="openLoginTab(plat)"
                @keydown.enter.prevent="openLoginTab(plat)"
                @keydown.space.prevent="openLoginTab(plat)"
              >
                <div class="manage-card-icon">
                  <img v-if="plat.iconUrl" :src="plat.iconUrl" :alt="plat.name" referrerpolicy="no-referrer" />
                  <span v-else class="fallback-icon-letter">{{ plat.name.charAt(0) }}</span>
                </div>

                <div class="manage-card-meta">
                  <span class="manage-card-name">{{ plat.name }}</span>
                  <span class="manage-card-sub">{{ getManageCategoryLabel(plat) }}</span>
                </div>

                <div class="manage-unlogged-actions">
                  <button
                    v-if="isPlatformShown(plat)"
                    type="button"
                    class="manage-remove-btn"
                    :aria-label="`移出已过期的 ${plat.name}`"
                    title="从分发列表中移出"
                    @click.stop="removePlatformFromDrawer(plat)"
                  >
                    移出
                  </button>
                  <span class="manage-login-cta">
                    <span>{{ plat.isCms ? '配置站点' : '去登录' }}</span>
                    <Settings2 v-if="plat.isCms" :size="13" />
                    <ArrowUpRight v-else :size="13" />
                  </span>
                </div>
              </div>
            </div>
          </section>

          <!-- Empty Filter/Search State -->
          <div v-if="manageView.matchedCount === 0" class="manage-empty-state">
            <p class="manage-empty-title">
              <template v-if="manageSearchQuery.trim()">
                未找到包含「{{ manageSearchQuery.trim() }}」的平台
              </template>
              <template v-else-if="manageStatusFilter === 'enabled'">
                当前筛选下暂无已开启的平台
              </template>
              <template v-else-if="manageStatusFilter === 'logged_in'">
                暂未检测到已登录平台
              </template>
              <template v-else>
                当前分类暂无平台
              </template>
            </p>
            <div class="manage-empty-actions">
              <button
                v-if="manageStatusFilter === 'logged_in' && !manageSearchQuery.trim()"
                type="button"
                class="manage-empty-btn"
                :disabled="isCheckingLogins"
                @click="handleManageRefresh"
              >
                刷新登录状态
              </button>
              <button type="button" class="manage-empty-btn is-primary" @click="clearManageFilters">
                查看全部平台
              </button>
            </div>
          </div>
        </div>

        <div class="manage-modal-footer">
          <div class="manage-footer-status">
            <span>仅展示手动开启的渠道 · 切换即时生效</span>
          </div>
          <div class="manage-footer-right">
            <button type="button" class="btn-manage-done" @click="showPlatformManageModal = false">
              完成
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Self-Hosted CMS Configuration Modal (WordPress / Typecho / MetaWeblog) -->
    <Teleport to="body">
      <div
        v-if="showCmsConfigModal && activeCmsPlatform"
        class="cms-modal-backdrop"
        @click.self="closeCmsConfigModal"
      >
        <div
          class="cms-modal-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cms-modal-title"
        >
          <div class="cms-modal-header">
            <div class="cms-modal-title-group">
              <div class="cms-modal-brand-icon">
                <img
                  v-if="activeCmsPlatform.iconUrl"
                  :src="activeCmsPlatform.iconUrl"
                  :alt="activeCmsPlatform.name"
                />
                <Globe v-else :size="18" />
              </div>
              <div>
                <h3 id="cms-modal-title" class="cms-modal-title">
                  配置 {{ activeCmsPlatform.name }} 站点
                </h3>
                <p class="cms-modal-subtitle">
                  通过 XML-RPC 协议将草稿与正文图片同步至您的自建博客
                </p>
              </div>
            </div>
            <button
              type="button"
              class="cms-modal-close"
              aria-label="关闭站点配置弹窗"
              @click="closeCmsConfigModal"
            >
              <X :size="16" />
            </button>
          </div>

          <form class="cms-modal-body" novalidate @submit.prevent="handleCmsSave">
            <div class="cms-field">
              <label for="cms-site-url" class="cms-label">站点地址 *</label>
              <input
                id="cms-site-url"
                v-model="cmsForm.url"
                type="url"
                class="cms-input"
                placeholder="https://blog.example.com"
                autocomplete="url"
                required
              />
            </div>

            <div class="cms-field-row">
              <div class="cms-field">
                <label for="cms-username" class="cms-label">登录用户名 *</label>
                <input
                  id="cms-username"
                  v-model="cmsForm.username"
                  type="text"
                  class="cms-input"
                  placeholder="admin"
                  autocomplete="username"
                  required
                />
              </div>

              <div class="cms-field">
                <label for="cms-password" class="cms-label">密码 / 应用密码 *</label>
                <input
                  id="cms-password"
                  v-model="cmsForm.password"
                  type="password"
                  class="cms-input"
                  :placeholder="cmsMetaMap[activeCmsPlatform.id]?.hasPassword ? '已保存密码（留空则保持不变）' : '请输入密码或应用密码'"
                  autocomplete="current-password"
                />
              </div>
            </div>

            <div class="cms-field">
              <label for="cms-endpoint" class="cms-label">自定义 XML-RPC 地址（可选）</label>
              <input
                id="cms-endpoint"
                v-model="cmsForm.endpoint"
                type="url"
                class="cms-input"
                :placeholder="activeCmsPlatform.id === 'typecho' ? 'https://blog.example.com/index.php/action/xmlrpc' : 'https://blog.example.com/xmlrpc.php'"
              />
              <p class="cms-field-hint">{{ getCmsDefaultEndpointHint(activeCmsPlatform.id) }}</p>
            </div>

            <div v-if="cmsFormError" class="cms-feedback is-error" role="alert">
              {{ cmsFormError }}
            </div>

            <div
              v-if="cmsTestState.message"
              class="cms-feedback"
              :class="cmsTestState.ok ? 'is-success' : 'is-error'"
              role="status"
            >
              {{ cmsTestState.message }}
            </div>

            <div class="cms-modal-footer">
              <div class="cms-footer-left">
                <button
                  type="button"
                  class="cms-btn-secondary"
                  :disabled="cmsTestState.testing"
                  @click="handleCmsTestConnection"
                >
                  {{ cmsTestState.testing ? '测试中...' : '测试连接' }}
                </button>
                <button
                  v-if="cmsMetaMap[activeCmsPlatform.id]?.url"
                  type="button"
                  class="cms-btn-danger"
                  @click="handleCmsDisconnect"
                >
                  断开站点
                </button>
              </div>
              <div class="cms-footer-right">
                <button
                  type="button"
                  class="cms-btn-ghost"
                  @click="closeCmsConfigModal"
                >
                  取消
                </button>
                <button
                  type="submit"
                  class="cms-btn-primary"
                  :disabled="cmsSaving"
                >
                  {{ cmsSaving ? '保存中...' : '保存配置' }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- Cover Fullscreen Immersive Lightbox Modal (沉浸式悬浮大图预览) -->
    <Teleport to="body">
      <Transition name="lightbox-fade">
        <div 
          v-if="showCoverPreviewModal" 
          class="cover-lightbox-backdrop" 
          @click="showCoverPreviewModal = false"
        >
          <!-- Floating Top Controls Bar (Frosted Glass Pill) -->
          <div class="lightbox-floating-controls" @click.stop>
            <span class="lightbox-badge">封面大图预览<span v-if="canSwitchPreviewImage"> · {{ previewImageIndex + 1 }} / {{ articleImages.length }}</span></span>
            <div class="lightbox-btn-group">
              <button class="lightbox-tool-btn" @click="triggerCoverUpload">
                <Upload size="13" />
                <span>更换封面</span>
              </button>
              <button class="lightbox-close-circle" @click="showCoverPreviewModal = false">
                <X size="15" />
              </button>
            </div>
          </div>

          <!-- Centered Floating Image Container -->
          <div
            class="lightbox-image-container"
            @click.stop
            @touchstart.passive="onLightboxTouchStart"
            @touchend.passive="onLightboxTouchEnd"
          >
            <img :src="previewImageUrl || coverImage" alt="Full Cover Preview" class="lightbox-floating-img" />
          </div>

          <!-- 左右切换文中的图：当前这张不在文章插图列表里时不显示 -->
          <button
            v-if="canSwitchPreviewImage"
            class="lightbox-nav-btn lightbox-nav-prev"
            @click.stop="showPrevPreviewImage"
            title="上一张"
            aria-label="上一张图片"
          >
            <ChevronLeft size="22" />
          </button>
          <button
            v-if="canSwitchPreviewImage"
            class="lightbox-nav-btn lightbox-nav-next"
            @click.stop="showNextPreviewImage"
            title="下一张"
            aria-label="下一张图片"
          >
            <ChevronRight size="22" />
          </button>
        </div>
      </Transition>
    </Teleport>

    <!-- Cover Image Selection Modal (文章插图库 + 本地上传 + 预设库) -->
    <Teleport to="body">
      <div 
        v-if="showCoverSelectModal" 
        class="cover-picker-backdrop" 
        @click.self="showCoverSelectModal = false"
      >
        <div class="cover-picker-card">
          <div class="cover-picker-header">
            <div class="picker-header-titles">
              <h3 class="picker-modal-title">更换文章封面</h3>
              <p class="picker-modal-subtitle">从文章正文插图中选取，或从本地上传自定义封面</p>
            </div>
            <button class="picker-modal-close" @click="showCoverSelectModal = false">
              <X size="18" />
            </button>
          </div>

          <div class="cover-picker-body">
            <!-- Source 1: 本地上传卡片 -->
            <div class="picker-section">
              <div class="picker-section-label">
                <Upload size="13" />
                <span>本地上传</span>
              </div>
              <div class="picker-upload-box" @click="triggerLocalFileUpload">
                <div class="picker-upload-icon-circle">
                  <Upload size="18" />
                </div>
                <div class="picker-upload-info">
                  <span class="picker-upload-title">点击上传本地封面图片</span>
                  <span class="picker-upload-desc">支持 JPG、PNG、WebP、GIF 格式</span>
                </div>
              </div>
            </div>

            <!-- Source 2: 文章正文插图 -->
            <div class="picker-section">
              <div class="picker-section-label">
                <ImageIcon size="13" />
                <span>从文章插图中选择 ({{ articleImages.length }} 张)</span>
              </div>
              
              <div v-if="articleImages.length > 0" class="picker-images-grid">
                <div 
                  v-for="(imgUrl, idx) in articleImages" 
                  :key="'article-img-' + idx"
                  class="picker-img-item"
                  :class="{ 'is-active': tempSelectedCover === imgUrl }"
                  @click="selectCoverOption(imgUrl)"
                  @dblclick="openImagePreview(imgUrl)"
                >
                  <img :src="imgUrl" alt="Article image" class="picker-thumb" />
                  <div class="picker-active-badge" v-if="tempSelectedCover === imgUrl">
                    <Check size="13" class="check-svg" />
                  </div>
                  <!-- Hover Zoom Preview Action Button -->
                  <div 
                    class="picker-thumb-preview-btn" 
                    @click.stop="openImagePreview(imgUrl)" 
                    title="点击预览大图"
                  >
                    <Maximize2 size="11" />
                  </div>
                </div>
              </div>
              <div v-else class="picker-empty-notice">
                <span>正文中暂未检测到图片，可直接上传本地图片</span>
              </div>
            </div>

            <!-- Source 3: 推荐精选封面 -->
            <div class="picker-section">
              <div class="picker-section-label">
                <Sparkles size="13" />
                <span>推荐精选封面</span>
              </div>
              <div class="picker-images-grid">
                <div 
                  v-for="(presetUrl, idx) in presetCovers" 
                  :key="'preset-img-' + idx"
                  class="picker-img-item"
                  :class="{ 'is-active': tempSelectedCover === presetUrl }"
                  @click="selectCoverOption(presetUrl)"
                  @dblclick="openImagePreview(presetUrl)"
                >
                  <img :src="presetUrl" alt="Preset cover" class="picker-thumb" />
                  <div class="picker-active-badge" v-if="tempSelectedCover === presetUrl">
                    <Check size="13" class="check-svg" />
                  </div>
                  <!-- Hover Zoom Preview Action Button -->
                  <div 
                    class="picker-thumb-preview-btn" 
                    @click.stop="openImagePreview(presetUrl)" 
                    title="点击预览大图"
                  >
                    <Maximize2 size="11" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="cover-picker-footer">
            <button class="btn-picker-cancel" @click="showCoverSelectModal = false">取消</button>
            <button class="btn-picker-confirm" @click="confirmCoverSelection">确认使用选中封面</button>
          </div>
        </div>
      </div>
    </Teleport>
      </div>
    </Transition>
  </template>
</template>

<style scoped src="./LaunchpadModal.css"></style>
