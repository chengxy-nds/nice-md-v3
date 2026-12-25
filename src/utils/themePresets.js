import { logger } from './logger.js';
export const themes = [
  {
    id: 'raw-markdown',
    name: '原始 · 无风格',
    icon: 'FileText',
    dark: false,
    description: '纯净原始 Markdown 排版，无额外装饰与主题滤镜，还原最本真的文档结构。',
    tag: '默认 · 原始',
    styles: {
      '--bg-app': '#ffffff',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#1f2328',
      '--text-muted': '#656d76',
      '--border-color': '#d0d7de',
      '--accent-color': '#64748b',
      '--accent-hover': '#475569',
      '--accent-bg': '#f6f8fa',
      '--code-bg': 'rgba(175, 184, 193, 0.2)',
      '--code-text': '#1f2328',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      h1: { variant: 'underline', size: '1.75em', weight: 700, color: '#1f2328', borderColor: '#d8dee4', borderWidth: '1px', padding: '0 0 0.3em', marginTop: '1.5em', marginBottom: '0.8em' },
      h2: { variant: 'underline', size: '1.4em', weight: 700, color: '#1f2328', borderColor: '#d8dee4', borderWidth: '1px', padding: '0 0 0.25em', marginTop: '1.4em', marginBottom: '0.7em' },
      h3: { variant: 'simple', size: '1.15em', weight: 600, color: '#1f2328', marginTop: '1.2em', marginBottom: '0.6em' },
      h4: { variant: 'simple', size: '1em', weight: 600, color: '#1f2328', marginTop: '1em', marginBottom: '0.5em' },
      h5: { variant: 'simple', size: '0.9em', weight: 600, color: '#1f2328', marginTop: '1em', marginBottom: '0.5em' },
      h6: { variant: 'simple', size: '0.85em', weight: 600, color: '#656d76', marginTop: '1em', marginBottom: '0.5em' },
      p: { size: '15px', lineHeight: 1.75, letterSpacing: '0em', color: '#1f2328', marginBottom: '14px' },
      strong: { color: '#1f2328', weight: 700 },
      em: { color: '#1f2328' },
      blockquote: { variant: 'bar', borderColor: '#d0d7de', borderWidth: '3px', bg: 'transparent', textColor: '#57606a', radius: '0', padding: '4px 16px' },
      code: { bg: 'rgba(175, 184, 193, 0.2)', color: '#1f2328', radius: '4px', padding: '2px 5px', size: '0.88em' },
      a: { color: '#0969da' },
      table: { headerBg: '#f6f8fa', borderColor: '#d0d7de', radius: '0px' },
      hr: { variant: 'solid', color: '#d8dee4' }
    }
  },
  {
    id: 'classic-indigo',
    name: '山海 · 经典',
    icon: 'BookOpen',
    dark: false,
    description: '经典山海主题,米白纸面 + 藏蓝强调,适合公众号深度长文。',
    tag: '山海 · 经典',
    styles: {
      '--bg-app': '#fcfcfc',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fdfdfd',
      '--text-main': '#2b2b2b',
      '--text-muted': '#595959',
      '--border-color': '#e1e4e8',
      '--accent-color': '#2775b6',
      '--accent-hover': '#1e5d93',
      '--accent-bg': 'rgba(39, 117, 182, 0.05)',
      '--code-bg': 'rgba(27, 31, 35, 0.05)',
      '--code-text': '#bb2243',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    typography: {
      h1: { variant: 'pill', size: '1.25em', weight: 700, align: 'center', bg: '#2775b6', color: '#ffffff', radius: '9999px', padding: '6px 24px', letterSpacing: '0.02em', marginTop: '1.6em', marginBottom: '1.2em' },
      h2: { variant: 'bar', size: '1.35em', weight: 700, borderColor: '#2775b6', padding: '0.6em', letterSpacing: '-0.2px' },
      h3: { variant: 'icon', size: '18px', weight: 700, color: '#2b2b2b', iconUrl: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 32' fill='none'%3E%3Cpath d='M4 28L18 8L28 22L34 14L44 28H4Z' fill='%232775b6' fill-opacity='0.18' stroke='%232775b6' stroke-width='2.5' stroke-linejoin='round'/%3E%3Ccircle cx='36' cy='8' r='3' fill='%232775b6' fill-opacity='0.45'/%3E%3C/svg%3E", iconSize: '30px', iconMarginBottom: '8px', textMarginTop: '30px', lineHeight: '2.4em', marginTop: '15px', marginBottom: '15px', letterSpacing: '0em' },
      p: { size: '16px', lineHeight: 1.75, letterSpacing: '0.08em', color: '#0d0d0d' },
      strong: { color: '#2775b6', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#2775b6', bg: 'var(--accent-bg)', radius: '0 8px 8px 0', padding: '14px 22px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#2775b6' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '8px' },
      hr: { variant: 'solid', color: 'var(--border-color)' }
    }
  },
  {
    id: 'mountain-warm',
    name: '山海 · 暖沙',
    icon: 'Sun',
    dark: false,
    description: '暖沙米黄纸面 + 暖棕强调,温润耐读,适合随笔与生活分享。',
    tag: '温润 · 暖棕',
    styles: {
      '--bg-app': '#fdfbf7',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fefcf8',
      '--text-main': '#3d3229',
      '--text-muted': '#786858',
      '--border-color': '#eae3d9',
      '--accent-color': '#965829',
      '--accent-hover': '#7a451e',
      '--accent-bg': 'rgba(150, 88, 41, 0.06)',
      '--code-bg': 'rgba(150, 88, 41, 0.08)',
      '--code-text': '#965829',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    typography: {
      h1: { variant: 'underline', size: '1.35em', weight: 700, color: '#965829', borderColor: '#965829', borderWidth: '2px', padding: '0 0 0.3em', letterSpacing: '0.04em', marginTop: '1.6em', marginBottom: '1.2em' },
      h2: { variant: 'underline', size: '1.25em', weight: 700, color: '#965829', borderColor: '#965829', borderWidth: '1.5px', padding: '0 0 0.25em' },
      h3: { variant: 'simple', size: '18px', weight: 700, color: '#965829' },
      p: { size: '16px', lineHeight: 2, letterSpacing: '0.06em', color: '#3d3229' },
      strong: { color: '#965829', weight: 700 },
      blockquote: { variant: 'card', borderColor: '#965829', bg: 'var(--accent-bg)', radius: '10px', padding: '14px 20px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#965829' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '8px' },
      hr: { variant: 'gradient', color: '#965829' }
    }
  },
  {
    id: 'mountain-forest',
    name: '山海 · 墨绿',
    icon: 'Feather',
    dark: false,
    description: '米白纸面 + 墨绿强调,自然清爽,适合生活与自然主题内容。',
    tag: '自然 · 墨绿',
    styles: {
      '--bg-app': '#f7fbf9',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fbfdfc',
      '--text-main': '#1b382b',
      '--text-muted': '#4d6e5f',
      '--border-color': '#d9e8e0',
      '--accent-color': '#0d6848',
      '--accent-hover': '#094d35',
      '--accent-bg': 'rgba(13, 104, 72, 0.06)',
      '--code-bg': 'rgba(13, 104, 72, 0.08)',
      '--code-text': '#0d6848',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    typography: {
      h1: { variant: 'bar', size: '1.4em', weight: 700, color: '#0d6848', borderColor: '#0d6848', borderWidth: '5px', padding: '0.6em', marginTop: '1.6em', marginBottom: '1.2em' },
      h2: { variant: 'underline', size: '1.3em', weight: 700, color: '#0d6848', borderColor: '#0d6848', borderWidth: '2px', padding: '0 0 0.3em' },
      h3: { variant: 'simple', size: '18px', weight: 700, color: '#0d6848' },
      p: { size: '16px', lineHeight: 2, letterSpacing: '0.05em', color: '#1b382b' },
      strong: { color: '#0d6848', weight: 700 },
      blockquote: { variant: 'striped', borderColor: '#0d6848', bg: 'var(--accent-bg)', radius: '8px', padding: '12px 18px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#0d6848' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '8px' },
      hr: { variant: 'solid', color: 'var(--border-color)' }
    }
  },
  {
    id: '135-morandi',
    name: '莫兰迪 · 雅致',
    icon: 'Sparkles',
    dark: false,
    description: '低饱和度雅致色彩，高级内敛，适合情感、生活美学与文艺短文。',
    tag: '精选 · 莫兰迪',
    styles: {
      '--bg-app': '#f8f8f6',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fafafa',
      '--text-main': '#3a3a3a',
      '--text-muted': '#777777',
      '--border-color': '#e2e2de',
      '--accent-color': '#8a9a86',
      '--accent-hover': '#6f7e6b',
      '--accent-bg': 'rgba(138, 154, 134, 0.08)',
      '--code-bg': 'rgba(138, 154, 134, 0.1)',
      '--code-text': '#52634f',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    typography: {
      h1: { variant: 'simple', size: '1.3em', weight: 700, align: 'center', color: '#6f7e6b', letterSpacing: '0.12em', marginTop: '1.8em', marginBottom: '1.4em' },
      h2: { variant: 'bar', size: '1.25em', weight: 700, color: '#6f7e6b', borderColor: '#8a9a86', borderWidth: '2px', padding: '0.6em' },
      h3: { variant: 'simple', size: '17px', weight: 700, color: '#6f7e6b' },
      p: { size: '15.5px', lineHeight: 1.9, letterSpacing: '0.1em', color: '#3a3a3a' },
      strong: { color: '#6f7e6b', weight: 700 },
      blockquote: { variant: 'card', borderColor: '#8a9a86', bg: 'var(--accent-bg)', radius: '10px', padding: '14px 20px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#8a9a86' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '8px' },
      hr: { variant: 'dashed', color: '#8a9a86' }
    }
  },
  {
    id: '135-guofeng',
    name: '国风古韵 · 朱砂',
    icon: 'Compass',
    dark: false,
    description: '国风朱红与水墨古韵，浓郁文人气息，适合诗词古风与文旅故事。',
    tag: '精选 · 国风',
    styles: {
      '--bg-app': '#fcf8f2',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fdfbf7',
      '--text-main': '#2d2621',
      '--text-muted': '#6b5e54',
      '--border-color': '#ebdcd0',
      '--accent-color': '#a62b2b',
      '--accent-hover': '#821d1d',
      '--accent-bg': 'rgba(166, 43, 43, 0.06)',
      '--code-bg': 'rgba(166, 43, 43, 0.08)',
      '--code-text': '#a62b2b',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    typography: {
      h1: { variant: 'pill', size: '1.25em', weight: 700, align: 'center', bg: '#a62b2b', color: '#ffffff', radius: '6px', padding: '8px 24px', letterSpacing: '0.08em', marginTop: '1.6em', marginBottom: '1.2em' },
      h2: { variant: 'bar', size: '1.3em', weight: 700, color: '#a62b2b', borderColor: '#a62b2b', borderWidth: '4px', padding: '0.6em' },
      h3: { variant: 'simple', size: '17px', weight: 700, color: '#a62b2b' },
      p: { size: '16px', lineHeight: 2, letterSpacing: '0.1em', color: '#2d2621' },
      strong: { color: '#a62b2b', weight: 700 },
      blockquote: { variant: 'card', borderColor: '#a62b2b', bg: 'var(--accent-bg)', radius: '10px', padding: '14px 20px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#a62b2b' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '8px' },
      hr: { variant: 'gradient', color: '#a62b2b' }
    }
  },
  {
    id: 'typora-github',
    name: 'Typora · GitHub',
    icon: 'Code',
    dark: false,
    description: 'GitHub 经典极简风,纯白纸面 + 蓝绿强调,代码与表格排版清晰。',
    tag: 'Typora · 浅色',
    styles: {
      '--bg-app': '#f6f8fa',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#24292e',
      '--text-muted': '#586069',
      '--border-color': '#e1e4e8',
      '--accent-color': '#0366d6',
      '--accent-hover': '#0056b3',
      '--accent-bg': 'rgba(3, 102, 214, 0.05)',
      '--code-bg': 'rgba(27, 31, 35, 0.05)',
      '--code-text': '#d73a49',
      '--shadow-sm': '0 1px 3px rgba(0,0,0,0.05)',
      '--shadow-md': '0 4px 12px rgba(0,0,0,0.08)'
    },
    typography: {
      h1: { variant: 'underline', size: '1.6em', weight: 700, color: '#24292e', borderColor: '#eaecef', borderWidth: '1px', padding: '0 0 0.3em', marginTop: '1.5em', marginBottom: '1em' },
      h2: { variant: 'underline', size: '1.35em', weight: 700, color: '#24292e', borderColor: '#eaecef', borderWidth: '1px', padding: '0 0 0.25em' },
      h3: { variant: 'simple', size: '18px', weight: 600, color: '#24292e' },
      p: { size: '15px', lineHeight: 1.7, letterSpacing: '0.02em', color: '#24292e' },
      strong: { color: '#0366d6', weight: 600 },
      blockquote: { variant: 'bar', borderColor: '#dfe2e5', bg: '#f6f8fa', radius: '0 4px 4px 0', padding: '10px 16px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#0366d6' },
      table: { headerBg: '#f6f8fa', borderColor: 'var(--border-color)', radius: '6px' },
      hr: { variant: 'solid', color: 'var(--border-color)' }
    }
  },
  {
    id: 'typora-vue',
    name: 'Typora · Vue 翠绿',
    icon: 'Layers',
    dark: false,
    description: 'Vue 官方文档风,纯白纸面 + 清新翠绿强调,轻快现代适合技术分享。',
    tag: 'Typora · 绿',
    styles: {
      '--bg-app': '#f4f9f6',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#2c3e50',
      '--text-muted': '#6a8bad',
      '--border-color': '#eaecef',
      '--accent-color': '#42b983',
      '--accent-hover': '#33a06f',
      '--accent-bg': 'rgba(66, 185, 131, 0.08)',
      '--code-bg': '#f8f8f8',
      '--code-text': '#e96900',
      '--shadow-sm': '0 1px 3px rgba(0,0,0,0.05)',
      '--shadow-md': '0 4px 12px rgba(0,0,0,0.08)'
    },
    typography: {
      h1: { variant: 'bar', size: '1.6em', weight: 700, color: '#2c3e50', borderColor: '#42b983', borderWidth: '5px', padding: '0.6em', marginTop: '1.5em', marginBottom: '1em' },
      h2: { variant: 'bar', size: '1.35em', weight: 700, color: '#2c3e50', borderColor: '#42b983', borderWidth: '4px', padding: '0.5em' },
      h3: { variant: 'simple', size: '18px', weight: 600, color: '#2c3e50' },
      p: { size: '15px', lineHeight: 1.75, letterSpacing: '0.03em', color: '#2c3e50' },
      strong: { color: '#42b983', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#42b983', bg: 'var(--accent-bg)', radius: '0 4px 4px 0', padding: '10px 16px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#42b983' },
      table: { headerBg: 'var(--accent-bg)', borderColor: 'var(--border-color)', radius: '6px' },
      hr: { variant: 'solid', color: 'var(--border-color)' }
    }
  },
  {
    id: 'typora-dark',
    name: 'Typora · 深色夜间',
    icon: 'Moon',
    dark: true,
    description: '深色护眼风,暗色纸面 + 柔和高亮,适合夜间长时间写作与炫酷技术贴。',
    tag: 'Typora · 深色',
    styles: {
      '--bg-app': '#181a1f',
      '--bg-editor': '#21252b',
      '--bg-preview': '#21252b',
      '--text-main': '#abb2bf',
      '--text-muted': '#5c6370',
      '--border-color': '#3e4451',
      '--accent-color': '#61afef',
      '--accent-hover': '#4fa0e0',
      '--accent-bg': 'rgba(97, 175, 239, 0.1)',
      '--code-bg': '#282c34',
      '--code-text': '#e06c75',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.2)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.3)'
    },
    typography: {
      h1: { variant: 'pill', size: '1.5em', weight: 700, align: 'center', bg: '#61afef', color: '#181a1f', radius: '8px', padding: '8px 20px', marginTop: '1.5em', marginBottom: '1.2em' },
      h2: { variant: 'bar', size: '1.35em', weight: 700, color: '#abb2bf', borderColor: '#61afef', borderWidth: '4px', padding: '0.6em' },
      h3: { variant: 'simple', size: '18px', weight: 600, color: '#61afef' },
      p: { size: '15px', lineHeight: 1.8, letterSpacing: '0.04em', color: '#abb2bf' },
      strong: { color: '#61afef', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#61afef', bg: 'rgba(97, 175, 239, 0.1)', radius: '0 6px 6px 0', padding: '12px 18px' },
      code: { bg: 'var(--code-bg)', color: 'var(--code-text)', radius: '4px', padding: '2px 4px', size: '0.9em' },
      a: { color: '#61afef' },
      table: { headerBg: 'rgba(97, 175, 239, 0.1)', borderColor: 'var(--border-color)', radius: '6px' },
      hr: { variant: 'solid', color: 'var(--border-color)' }
    }
  },
  {
    id: 'typora-newsprint',
    name: 'Typora · Newsprint 报纸',
    icon: 'Newspaper',
    dark: false,
    description: '复古报纸暖米纸面与衬线阅读韵律，低对比护眼，适合深度长文与随笔。',
    tag: 'Typora · 复古',
    styles: {
      '--bg-app': '#e9e7e0',
      '--bg-editor': '#f3f2ee',
      '--bg-preview': '#f3f2ee',
      '--text-main': '#1f0909',
      '--text-muted': '#5c5850',
      '--border-color': '#c5c2ba',
      '--accent-color': '#2f4858',
      '--accent-hover': '#1e323e',
      '--accent-bg': 'rgba(47, 72, 88, 0.06)',
      '--code-bg': '#e7e5dd',
      '--code-text': '#7a3326',
      '--shadow-sm': 'none',
      '--shadow-md': '0 2px 8px rgba(31, 9, 9, 0.06)'
    },
    typography: {
      body: { fontFamily: '"PT Serif", "Noto Serif SC", "Songti SC", Georgia, serif', color: '#1f0909' },
      h1: { variant: 'underline', fontFamily: '"PT Serif", "Noto Serif SC", "Songti SC", Georgia, serif', size: '1.65em', weight: 700, color: '#1f0909', borderColor: '#c5c2ba', borderWidth: '1px', padding: '0 0 0.3em', marginTop: '1.6em', marginBottom: '1em' },
      h2: { variant: 'underline', fontFamily: '"PT Serif", "Noto Serif SC", "Songti SC", Georgia, serif', size: '1.35em', weight: 700, color: '#1f0909', borderColor: '#d4d1c9', borderWidth: '1px', padding: '0 0 0.25em' },
      h3: { variant: 'simple', fontFamily: '"PT Serif", "Noto Serif SC", "Songti SC", Georgia, serif', size: '1.1em', weight: 700, color: '#1f0909' },
      p: { size: '15.5px', lineHeight: 1.85, letterSpacing: '0.02em', color: '#1f0909' },
      strong: { color: '#1f0909', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#9b968c', bg: 'transparent', textColor: '#4b473f', padding: '6px 16px', radius: '0' },
      code: { bg: '#e7e5dd', color: '#7a3326', radius: '3px', padding: '1px 5px', size: '0.88em' },
      a: { color: '#2f4858', underline: true, underlineColor: '#8d9ba4' },
      table: { headerBg: '#eae8e0', borderColor: '#c5c2ba', radius: '0' },
      hr: { variant: 'solid', color: '#c5c2ba' }
    }
  },
  {
    id: 'typora-gothic',
    name: 'Typora · Gothic 现代',
    icon: 'Type',
    dark: false,
    description: '高清晰几何无衬线排版，冷白纸面与锋利留白，适合技术文档与报告。',
    tag: 'Typora · 现代',
    styles: {
      '--bg-app': '#f2f3f5',
      '--bg-editor': '#fcfcfc',
      '--bg-preview': '#fcfcfc',
      '--text-main': '#111111',
      '--text-muted': '#555c66',
      '--border-color': '#dadce0',
      '--accent-color': '#2b5f8c',
      '--accent-hover': '#1f476b',
      '--accent-bg': 'rgba(43, 95, 140, 0.06)',
      '--code-bg': '#eef0f3',
      '--code-text': '#1f476b',
      '--shadow-sm': 'none',
      '--shadow-md': '0 2px 10px rgba(17, 17, 17, 0.05)'
    },
    typography: {
      body: { fontFamily: '"Inter", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif', color: '#111111' },
      h1: { variant: 'simple', size: '1.75em', weight: 700, color: '#111111', letterSpacing: '-0.02em', marginTop: '1.4em', marginBottom: '0.9em' },
      h2: { variant: 'underline', size: '1.32em', weight: 600, color: '#111111', borderColor: '#111111', borderWidth: '2px', padding: '0 0 0.25em' },
      h3: { variant: 'simple', size: '1.08em', weight: 600, color: '#2b5f8c' },
      p: { size: '15px', lineHeight: 1.72, letterSpacing: '0.01em', color: '#222222' },
      strong: { color: '#111111', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#2b5f8c', bg: '#f4f6f8', textColor: '#3a4149', padding: '10px 16px', radius: '0' },
      code: { bg: '#eef0f3', color: '#1f476b', radius: '3px', padding: '2px 5px', size: '0.88em' },
      a: { color: '#2b5f8c' },
      table: { headerBg: '#f0f2f5', borderColor: '#dadce0', radius: '0' },
      hr: { variant: 'solid', color: '#111111' }
    }
  },
  {
    id: 'typora-pixyll',
    name: 'Typora · Pixyll 极简',
    icon: 'Feather',
    dark: false,
    description: '宽裕留白与醒目标题节奏，搭配经典天蓝链接，通透大气适合博客与专栏。',
    tag: 'Typora · 极简',
    styles: {
      '--bg-app': '#f7f8fa',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#333333',
      '--text-muted': '#6c757d',
      '--border-color': '#e8e8e8',
      '--accent-color': '#0076df',
      '--accent-hover': '#005bb5',
      '--accent-bg': 'rgba(0, 118, 223, 0.06)',
      '--code-bg': '#f4f6f9',
      '--code-text': '#0f4c81',
      '--shadow-sm': 'none',
      '--shadow-md': '0 2px 10px rgba(0, 0, 0, 0.04)'
    },
    typography: {
      body: { fontFamily: '"Merriweather", "Noto Serif SC", "Songti SC", Georgia, serif', color: '#333333' },
      h1: { variant: 'simple', fontFamily: '"Lato", "PingFang SC", "Helvetica Neue", sans-serif', size: '1.85em', weight: 800, color: '#222222', letterSpacing: '-0.02em', marginTop: '1.5em', marginBottom: '0.8em' },
      h2: { variant: 'simple', fontFamily: '"Lato", "PingFang SC", "Helvetica Neue", sans-serif', size: '1.38em', weight: 700, color: '#222222', marginTop: '1.4em', marginBottom: '0.6em' },
      h3: { variant: 'simple', fontFamily: '"Lato", "PingFang SC", "Helvetica Neue", sans-serif', size: '1.12em', weight: 700, color: '#333333' },
      p: { size: '15.5px', lineHeight: 1.88, letterSpacing: '0.02em', color: '#333333' },
      strong: { color: '#111111', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#7a7a7a', bg: 'transparent', textColor: '#5c5c5c', padding: '6px 18px', radius: '0' },
      code: { bg: '#f4f6f9', color: '#0f4c81', radius: '4px', padding: '2px 5px', size: '0.88em' },
      a: { color: '#0076df', underline: true, underlineColor: 'rgba(0, 118, 223, 0.35)' },
      table: { headerBg: '#f7f8fa', borderColor: '#e8e8e8', radius: '4px' },
      hr: { variant: 'solid', color: '#e8e8e8' }
    }
  },
  {
    id: 'typora-whitey',
    name: 'Typora · Whitey 留白',
    icon: 'FileText',
    dark: false,
    description: '极致克制的纯白无边框纸面，柔和灰黑正文，让文字本身成为视觉中心。',
    tag: 'Typora · 纯白',
    styles: {
      '--bg-app': '#f9f9f9',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#333333',
      '--text-muted': '#777777',
      '--border-color': '#eeeeee',
      '--accent-color': '#4183c4',
      '--accent-hover': '#2f6aa3',
      '--accent-bg': 'rgba(65, 131, 196, 0.06)',
      '--code-bg': '#f5f5f5',
      '--code-text': '#333333',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif', color: '#333333' },
      h1: { variant: 'simple', size: '1.65em', weight: 600, color: '#222222', marginTop: '1.5em', marginBottom: '0.9em' },
      h2: { variant: 'simple', size: '1.32em', weight: 600, color: '#222222', marginTop: '1.35em', marginBottom: '0.65em' },
      h3: { variant: 'simple', size: '1.08em', weight: 600, color: '#333333' },
      p: { size: '15px', lineHeight: 1.82, letterSpacing: '0.02em', color: '#333333' },
      strong: { color: '#222222', weight: 600 },
      blockquote: { variant: 'bar', borderColor: '#dddddd', bg: 'transparent', textColor: '#666666', padding: '4px 16px', radius: '0' },
      code: { bg: '#f5f5f5', color: '#333333', radius: '3px', padding: '2px 5px', size: '0.88em' },
      a: { color: '#4183c4' },
      table: { headerBg: '#fafafa', borderColor: '#eeeeee', radius: '0' },
      hr: { variant: 'solid', color: '#eeeeee' }
    }
  },
  {
    id: 'typora-night',
    name: 'Typora · Night 暗夜',
    icon: 'CloudMoon',
    dark: true,
    description: '还原 Typora 经典 Night 石板灰暗夜配色，柔和低眩光，夜间长写舒适不刺眼。',
    tag: 'Typora · 暗夜',
    styles: {
      '--bg-app': '#2f3439',
      '--bg-editor': '#363b40',
      '--bg-preview': '#363b40',
      '--text-main': '#d0d6dc',
      '--text-muted': '#8f98a1',
      '--border-color': '#4c535b',
      '--accent-color': '#6ba4e8',
      '--accent-hover': '#508dd6',
      '--accent-bg': 'rgba(107, 164, 232, 0.12)',
      '--code-bg': '#2a2e32',
      '--code-text': '#e6b87d',
      '--shadow-sm': '0 2px 6px rgba(0,0,0,0.2)',
      '--shadow-md': '0 6px 20px rgba(0,0,0,0.28)'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif', color: '#d0d6dc' },
      h1: { variant: 'underline', size: '1.6em', weight: 600, color: '#edf1f5', borderColor: '#4c535b', borderWidth: '1px', padding: '0 0 0.3em', marginTop: '1.4em', marginBottom: '1em' },
      h2: { variant: 'underline', size: '1.34em', weight: 600, color: '#e3e8ed', borderColor: '#4c535b', borderWidth: '1px', padding: '0 0 0.25em' },
      h3: { variant: 'simple', size: '1.1em', weight: 600, color: '#6ba4e8' },
      p: { size: '15px', lineHeight: 1.8, letterSpacing: '0.02em', color: '#d0d6dc' },
      strong: { color: '#edf1f5', weight: 700 },
      blockquote: { variant: 'bar', borderColor: '#6ba4e8', bg: 'rgba(107, 164, 232, 0.08)', textColor: '#b8bfc6', padding: '10px 16px', radius: '0 4px 4px 0' },
      code: { bg: '#2a2e32', color: '#e6b87d', radius: '3px', padding: '2px 5px', size: '0.88em' },
      a: { color: '#6ba4e8' },
      table: { headerBg: 'rgba(255, 255, 255, 0.05)', borderColor: '#4c535b', radius: '4px' },
      hr: { variant: 'solid', color: '#4c535b' }
    }
  },
  {
    id: 'atelier-monocle',
    name: '高定 · 纽约客报刊',
    icon: 'BookOpen',
    dark: false,
    description: '古典棉纸报刊风：双轨居中报头 + 大引号无框拉引 + 棕褐荧光强调 + 学术三线表。',
    tag: '高定 · 报刊',
    styles: {
      '--bg-app': '#f4efe6',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#faf7f2',
      '--text-main': '#181512',
      '--text-muted': '#6e655b',
      '--border-color': '#dfd6c6',
      '--accent-color': '#8a5a36',
      '--accent-hover': '#6b4224',
      '--accent-bg': 'rgba(138, 90, 54, 0.06)',
      '--code-bg': '#f2ece1',
      '--code-text': '#7a3f22',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif', color: '#181512' },
      h1: { variant: 'broadsheet', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.68em', weight: 700, align: 'center', color: '#181512', borderColor: '#181512', bottomBorderColor: '#181512', padding: '16px 8px 14px', letterSpacing: '0.1em', lineHeight: 1.38, marginTop: '1.6em', marginBottom: '1.35em' },
      h2: { variant: 'ornament-line', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.28em', weight: 700, align: 'center', color: '#181512', padding: '0 0 18px 0', letterSpacing: '0.08em', marginTop: '1.75em', marginBottom: '1em' },
      h3: { variant: 'simple', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.08em', weight: 700, color: '#8a5a36', letterSpacing: '0.05em', marginTop: '1.35em', marginBottom: '0.6em' },
      h4: { variant: 'simple', size: '0.96em', weight: 600, color: '#4c443c', letterSpacing: '0.04em', marginTop: '1.1em', marginBottom: '0.5em' },
      p: { size: '15.5px', lineHeight: 1.92, letterSpacing: '0.04em', color: '#1f1b17', marginBottom: '16px', justify: true },
      strong: { color: '#181512', weight: 700, highlightBg: 'rgba(196, 154, 92, 0.30)' },
      em: { color: '#8a5a36' },
      blockquote: { variant: 'pullquote-mark', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', borderColor: '#dfd6c6', bg: 'transparent', textColor: '#3f3831', padding: '16px 22px 16px 46px' },
      code: { bg: '#f2ece1', color: '#7a3f22', radius: '2px', padding: '2px 5px', size: '0.88em', border: '1px solid #e4dac8' },
      a: { color: '#8a5a36', underline: true, underlineColor: '#cbb494' },
      table: { variant: 'booktabs', ruleColor: '#181512', headerBg: 'transparent', headerColor: '#181512', borderColor: '#e4dac8' },
      hr: { variant: 'double', color: '#181512', secondaryColor: '#cfc4b1' },
      img: { radius: '2px' }
    }
  },
  {
    id: 'atelier-songti',
    name: '高定 · 京都茶室',
    icon: 'Feather',
    dark: false,
    description: '日式和纸书房风：双框印章主标 + 竹节虚线小标 + 和纸手札引用 + 榻榻米暖灰斑马表。',
    tag: '高定 · 和风',
    previewTexture: {
      bgImage: 'radial-gradient(rgba(53, 89, 73, 0.08) 1px, transparent 1px)',
      bgSize: '18px 18px'
    },
    styles: {
      '--bg-app': '#ece8df',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#f4f1ea',
      '--text-main': '#24312b',
      '--text-muted': '#617068',
      '--border-color': '#d5cfc2',
      '--accent-color': '#355949',
      '--accent-hover': '#244034',
      '--accent-bg': '#ebe6db',
      '--code-bg': '#e9e4d9',
      '--code-text': '#2c4d3e',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '"Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif', color: '#24312b' },
      h1: { variant: 'washi-seal', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.46em', weight: 700, align: 'center', color: '#2b4a3c', bg: '#fbf9f4', borderColor: '#355949', padding: '11px 28px', letterSpacing: '0.16em', lineHeight: 1.45, marginTop: '1.6em', marginBottom: '1.4em' },
      h2: { variant: 'bamboo-dash', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.22em', weight: 700, color: '#2b4a3c', borderColor: '#b5c2b8', padding: '0 0 9px 0', letterSpacing: '0.1em', marginTop: '1.65em', marginBottom: '0.95em' },
      h3: { variant: 'simple', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.08em', weight: 700, color: '#4b6b5c', letterSpacing: '0.08em', marginTop: '1.3em', marginBottom: '0.6em' },
      p: { fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '16px', lineHeight: 2.04, letterSpacing: '0.07em', color: '#24312b', marginBottom: '18px', justify: true },
      strong: { color: '#244537', weight: 700 },
      em: { color: '#4b6b5c' },
      blockquote: { variant: 'washi-card', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', borderColor: '#a7b6ab', bg: '#ebe6db', textColor: '#384a42', padding: '18px 22px' },
      code: { bg: '#e9e4d9', color: '#2c4d3e', radius: '3px', padding: '2px 6px', size: '0.86em', border: '1px solid #d4cebf' },
      a: { color: '#355949', underline: true, underlineColor: '#9fb4a8' },
      table: { variant: 'striped-soft', headerBg: '#e6e0d3', headerColor: '#2b4a3c', stripeBg: '#eeeadf', borderColor: '#d7d0c2' },
      hr: { variant: 'dashed', color: '#b7c2b9' },
      img: { radius: '3px' }
    }
  },
  {
    id: 'atelier-prussian',
    name: '高定 · 瑞士包豪斯',
    icon: 'Layers',
    dark: false,
    description: '国际主义网格风：克莱因蓝主标 + 双色建筑标尺线 + 网格细框引用 + 黑头网格表。',
    tag: '高定 · 瑞士',
    previewTexture: {
      bgImage: 'radial-gradient(rgba(0, 71, 171, 0.14) 1px, transparent 1px)',
      bgSize: '22px 22px'
    },
    styles: {
      '--bg-app': '#f2f4f7',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#111111',
      '--text-muted': '#525866',
      '--border-color': '#cbd5e1',
      '--accent-color': '#0047ab',
      '--accent-hover': '#003580',
      '--accent-bg': '#f3f6fb',
      '--code-bg': '#eef2f9',
      '--code-text': '#0047ab',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif', color: '#111111' },
      h1: { variant: 'swiss-block', size: '1.54em', weight: 800, bg: '#0047ab', color: '#ffffff', shadowColor: '#111111', padding: '10px 20px', letterSpacing: '-0.02em', lineHeight: 1.32, marginTop: '1.5em', marginBottom: '1.3em' },
      h2: { variant: 'swiss-stripe', size: '1.26em', weight: 800, color: '#111111', borderColor: '#0047ab', secondaryColor: '#e2e8f0', padding: '0 0 10px 0', letterSpacing: '-0.01em', marginTop: '1.65em', marginBottom: '0.95em' },
      h3: { variant: 'simple', size: '1.08em', weight: 700, color: '#0047ab', letterSpacing: '0.02em', marginTop: '1.3em', marginBottom: '0.55em' },
      p: { size: '15.5px', lineHeight: 1.82, letterSpacing: '0.01em', color: '#18181b', marginBottom: '15px' },
      strong: { color: '#0047ab', weight: 700 },
      em: { color: '#0047ab' },
      blockquote: { variant: 'swiss-offset', frameColor: '#111111', shadowColor: '#0047ab', borderColor: '#111111', bg: '#ffffff', textColor: '#1f2937', padding: '16px 20px' },
      code: { bg: '#eef2f9', color: '#0047ab', radius: '0px', padding: '2px 6px', size: '0.88em', border: '1px solid #c7d6ef' },
      a: { color: '#0047ab', underline: true, underlineColor: '#0047ab' },
      table: { variant: 'swiss-grid', headerBg: '#111111', headerColor: '#ffffff', stripeBg: '#f8fafc', borderColor: '#cbd5e1' },
      hr: { variant: 'solid', color: '#111111' },
      img: { radius: '0px' }
    }
  },
  {
    id: 'atelier-cinnabar',
    name: '高定 · 法式浪漫画报',
    icon: 'Compass',
    dark: false,
    description: '巴黎沙龙画报风：菱印细线居中主标 + 浅绯缎带小标 + 柔和圆角沙龙引文 + 瓷白圆角表。',
    tag: '高定 · 法式',
    styles: {
      '--bg-app': '#f8f3f4',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#fdfbfa',
      '--text-main': '#2d2226',
      '--text-muted': '#7d6870',
      '--border-color': '#ead8dc',
      '--accent-color': '#6d2136',
      '--accent-hover': '#4f1525',
      '--accent-bg': '#faf3f5',
      '--code-bg': '#f9eff2',
      '--code-text': '#6d2136',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif', color: '#2d2226' },
      h1: { variant: 'salon-crest', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.62em', weight: 600, align: 'center', color: '#6d2136', padding: '26px 0 6px 0', letterSpacing: '0.14em', lineHeight: 1.45, marginTop: '1.6em', marginBottom: '1.3em' },
      h2: { variant: 'salon-ribbon', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.18em', weight: 600, align: 'center', color: '#6d2136', bg: '#f8eff1', borderColor: '#e8d3d9', radius: '4px', padding: '7px 22px', letterSpacing: '0.1em', marginTop: '1.75em', marginBottom: '1.05em' },
      h3: { variant: 'simple', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.06em', weight: 600, color: '#8f475b', letterSpacing: '0.06em', marginTop: '1.3em', marginBottom: '0.6em' },
      p: { size: '15.5px', lineHeight: 1.95, letterSpacing: '0.04em', color: '#33282c', marginBottom: '17px', justify: true },
      strong: { color: '#6d2136', weight: 700, underlineColor: 'rgba(155, 76, 98, 0.38)' },
      em: { color: '#8f475b' },
      blockquote: { variant: 'salon-frame', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', borderColor: '#e9d6dc', bg: '#faf4f5', textColor: '#5c3c46', radius: '12px', padding: '20px 26px', align: 'center' },
      code: { bg: '#f9eff2', color: '#6d2136', radius: '4px', padding: '2px 6px', size: '0.86em', border: '1px solid #eedbe0' },
      a: { color: '#6d2136', underline: true, underlineColor: '#d7aeb9' },
      table: { variant: 'salon-soft', headerBg: '#f8eff1', headerColor: '#6d2136', borderColor: '#ead8dc' },
      hr: { variant: 'gradient', color: '#c48d9b' },
      img: { radius: '10px' }
    }
  },
  {
    id: 'atelier-obsidian',
    name: '高定 · 暗夜黑胶画册',
    icon: 'Sparkles',
    dark: true,
    description: '莱卡暗夜画册风：深邃曜石黑纸面 + 拉丝香槟金渐变主标 + 哑光铭牌小标 + 暗金展签表。',
    tag: '高定 · 暗夜',
    styles: {
      '--bg-app': '#0f1012',
      '--bg-editor': '#141416',
      '--bg-preview': '#141416',
      '--text-main': '#ebe6dc',
      '--text-muted': '#9f988c',
      '--border-color': '#2e2c28',
      '--accent-color': '#cfa86e',
      '--accent-hover': '#e2be86',
      '--accent-bg': '#1d1e22',
      '--code-bg': '#222126',
      '--code-text': '#e5c488',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif', color: '#ebe6dc', bg: '#141416' },
      h1: { variant: 'obsidian-gold', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.62em', weight: 600, align: 'left', color: '#f6f1e7', borderColor: '#cfa86e', padding: '0 0 14px 0', letterSpacing: '0.1em', lineHeight: 1.4, marginTop: '1.5em', marginBottom: '1.3em' },
      h2: { variant: 'obsidian-plate', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', size: '1.22em', weight: 600, align: 'left', bg: '#1e1f24', color: '#e5c896', borderColor: '#cfa86e', bottomBorderColor: '#2f2d28', padding: '10px 16px', letterSpacing: '0.07em', marginTop: '1.65em', marginBottom: '0.95em' },
      h3: { variant: 'simple', size: '1.06em', weight: 600, color: '#cfa86e', letterSpacing: '0.08em', marginTop: '1.3em', marginBottom: '0.55em' },
      h4: { variant: 'simple', size: '0.96em', weight: 600, color: '#d8d1c5', letterSpacing: '0.05em', marginTop: '1.1em', marginBottom: '0.5em' },
      p: { size: '15.5px', lineHeight: 1.9, letterSpacing: '0.04em', color: '#ebe6dc', marginBottom: '16px', justify: true },
      strong: { color: '#e8c78c', weight: 700 },
      em: { color: '#cfa86e' },
      blockquote: { variant: 'obsidian-velvet', fontFamily: '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif', borderColor: '#3d3324', bg: '#1b1c20', textColor: '#d7cfc0', radius: '6px', padding: '18px 22px' },
      code: { bg: '#222126', color: '#e5c488', radius: '3px', padding: '2px 6px', size: '0.88em', border: '1px solid #3a342a' },
      a: { color: '#dfb87b', underline: true, underlineColor: '#7a6441' },
      table: { variant: 'obsidian-gallery', headerBg: '#1e1f24', headerColor: '#e2c48f', borderColor: '#2e2b25' },
      hr: { variant: 'gradient', color: '#cfa86e' },
      img: { radius: '4px' }
    }
  },
  {
    id: 'morandi-editorial',
    name: '莫兰迪编辑',
    icon: 'Feather',
    dark: false,
    description: '三档同源灰绿（#6B8576 / #DFE5E1 / #F4F6F4）克制留白，15px 1.86 行距纯黑正文 + 下半截浅绿荧光重点 + 三点渐深分隔，适合读书笔记与生活随笔。',
    tag: '高定 · 莫兰迪',
    styles: {
      '--bg-app': '#f6f7f6',
      '--bg-editor': '#ffffff',
      '--bg-preview': '#ffffff',
      '--text-main': '#222222',
      '--text-muted': '#666b68',
      '--border-color': '#dfe5e1',
      '--accent-color': '#6b8576',
      '--accent-hover': '#566d60',
      '--accent-bg': '#f4f6f4',
      '--code-bg': '#f4f6f4',
      '--code-text': '#4f6659',
      '--shadow-sm': 'none',
      '--shadow-md': 'none'
    },
    typography: {
      body: { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif', color: '#222222', bg: '#ffffff' },
      h1: { variant: 'morandi-dots', size: '1.48em', weight: 700, align: 'center', color: '#222222', padding: '26px 0 6px 0', letterSpacing: '0.06em', lineHeight: 1.45, marginTop: '1.4em', marginBottom: '1.25em' },
      h2: { variant: 'editorial-rule', size: '1.22em', weight: 700, color: '#222222', borderColor: '#dfe5e1', borderWidth: '2px', padding: '0 0 8px 0', letterSpacing: '0.04em', marginTop: '1.75em', marginBottom: '0.95em' },
      h3: { variant: 'simple', size: '1.07em', weight: 700, color: '#6b8576', letterSpacing: '0.04em', marginTop: '1.4em', marginBottom: '0.6em' },
      h4: { variant: 'simple', size: '1em', weight: 600, color: '#6b8576', letterSpacing: '0.03em', marginTop: '1.15em', marginBottom: '0.5em' },
      h5: { variant: 'simple', size: '0.94em', weight: 600, color: '#4b5750', marginTop: '1em', marginBottom: '0.45em' },
      h6: { variant: 'simple', size: '0.88em', weight: 600, color: '#666b68', marginTop: '1em', marginBottom: '0.45em' },
      p: { size: '15px', lineHeight: 1.86, letterSpacing: '0.04em', color: '#222222', marginBottom: '16px', justify: true },
      strong: { color: '#222222', weight: 700, highlightBg: '#dfe5e1' },
      mark: { color: '#222222', highlightBg: '#dfe5e1' },
      em: { color: '#4a5d52' },
      blockquote: { variant: 'bar', borderColor: '#6b8576', borderWidth: '3px', bg: '#f4f6f4', textColor: '#3a3e3b', radius: '0 4px 4px 0', padding: '14px 18px' },
      code: { bg: '#f4f6f4', color: '#4f6659', radius: '3px', padding: '1px 5px', size: '0.88em', border: '1px solid #dfe5e1' },
      a: { color: '#6b8576', underline: true, underlineColor: '#dfe5e1' },
      table: { variant: 'booktabs', ruleColor: '#6b8576', headerBg: '#f4f6f4', headerColor: '#222222', borderColor: '#dfe5e1' },
      hr: { variant: 'morandi-dots', color: '#6b8576', secondaryColor: '#dfe5e1', tertiaryColor: '#f4f6f4' },
      img: { radius: '4px' },
      extraCss: `[data-theme="morandi-editorial"] .markdown-body li,\n[data-theme="morandi-editorial"] .tc-rendered-paper li {\n  font-size: 15px;\n  line-height: 1.86;\n  color: #222222;\n}\n[data-theme="morandi-editorial"] .markdown-body li::marker,\n[data-theme="morandi-editorial"] .tc-rendered-paper li::marker {\n  color: #6b8576;\n}`
    }
  }
];

export const builtInThemeIds = new Set([
  'raw-markdown',
  'classic-indigo',
  'mountain-warm',
  'mountain-forest',
  'mountain-tea',
  'mountain-red',
  'mountain-purple',
  'mountain-gold',
  '135-morandi',
  '135-guofeng',
  'github-clean',
  'typora-github',
  'typora-vue',
  'vue-emerald',
  'nordic-ice',
  'typora-dark',
  'typora-newsprint',
  'typora-gothic',
  'typora-pixyll',
  'typora-whitey',
  'typora-night',
  'atelier-monocle',
  'atelier-songti',
  'atelier-prussian',
  'atelier-cinnabar',
  'atelier-obsidian',
  'morandi-editorial',
  'default'
]);

export function isBuiltInTheme(themeId) {
  return builtInThemeIds.has(themeId);
}

// Custom theme helpers (Only manages user-created "另存为" themes, NEVER built-in presets)
export function loadCustomThemes() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('nicemd_custom_themes');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(t => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || t.id.startsWith('custom-')));
        }
      }
    }
  } catch (e) {
    logger.warn('[NiceMD] Failed to load custom themes from localStorage:', e);
  }
  return [];
}

export function saveCustomThemes(customThemes = []) {
  try {
    if (typeof localStorage !== 'undefined') {
      const onlyCustom = (customThemes || []).filter(t => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || t.id.startsWith('custom-')));
      localStorage.setItem('nicemd_custom_themes', JSON.stringify(onlyCustom));
    }
  } catch (e) {
    logger.warn('[NiceMD] Failed to save custom themes to localStorage:', e);
  }
}

export function mergeCustomThemes(cloudCustomThemes = []) {
  if (!Array.isArray(cloudCustomThemes)) return loadCustomThemes();
  const local = loadCustomThemes();
  const map = new Map(local.map(t => [t.id, t]));

  for (const ct of cloudCustomThemes) {
    if (!ct || !ct.id || builtInThemeIds.has(ct.id)) continue;
    const existing = map.get(ct.id);
    if (!existing || (ct.updatedAt || 0) >= (existing.updatedAt || 0)) {
      map.set(ct.id, ct);
    }
  }

  const merged = Array.from(map.values());
  saveCustomThemes(merged);

  // Sync with in-memory themes array: keep built-ins, append only custom
  const builtIns = themes.filter(t => builtInThemeIds.has(t.id) && !t.isCustom && !t.id.startsWith('custom-'));
  themes.length = 0;
  themes.push(...builtIns, ...merged);

  return merged;
}

// Load any saved custom themes on initialization
try {
  const savedCustomThemes = loadCustomThemes();
  const existingIds = new Set(themes.map(t => t.id));
  savedCustomThemes.forEach(t => {
    if (t && t.id && !existingIds.has(t.id)) {
      themes.push(t);
      existingIds.add(t.id);
    }
  });
} catch (e) {}

export function getThemeSavedStyles(themeId = 'raw-markdown') {
  const theme = themes.find(t => t.id === themeId) || themes[0];
  if (!isBuiltInTheme(themeId) && theme?.customStyles) {
    return JSON.parse(JSON.stringify(theme.customStyles));
  }
  return getThemeDefaultStyles(themeId);
}

export function applyTheme(themeId) {
  const root = document.documentElement;
  if (root.getAttribute('data-article-theme') === themeId) return;
  root.setAttribute('data-article-theme', themeId);
}

function parseFontSize(val, fallback) {
  if (!val) return fallback;
  if (val === '1.6em') return '26px';
  if (val === '1.35em') return '22px';
  if (typeof val === 'string' && val.endsWith('em')) {
    const num = parseFloat(val);
    if (!isNaN(num)) return Math.round(num * 16) + 'px';
  }
  return val;
}

export function getThemeDefaultStyles(themeId = 'raw-markdown') {
  const theme = themes.find(t => t.id === themeId) || themes[0];
  if (!isBuiltInTheme(themeId) && theme?.customStyles) {
    return JSON.parse(JSON.stringify(theme.customStyles));
  }
  const styles = theme.styles || {};
  const typo = theme.typography || {};

  const primary = styles['--accent-color'] || '#2775b6';
  const textMain = styles['--text-main'] || '#2b2b2b';
  const textMuted = styles['--text-muted'] || '#595959';
  const bgPreview = styles['--bg-preview'] || '#ffffff';
  const accentBg = styles['--accent-bg'] || 'rgba(39, 117, 182, 0.05)';
  const codeBg = styles['--code-bg'] || 'rgba(27, 31, 35, 0.05)';
  const codeText = styles['--code-text'] || '#bb2243';
  const borderColor = styles['--border-color'] || '#eaeef2';

  return {
    body: {
      color: textMain,
      backgroundColor: bgPreview,
      padding: '5px',
      ...(typo.body?.fontFamily ? { fontFamily: typo.body.fontFamily } : {})
    },
    p: { fontSize: parseFontSize(typo.p?.size, '16px'), color: typo.p?.color || textMain, lineHeight: String(typo.p?.lineHeight || 1.8), letterSpacing: typo.p?.letterSpacing || '0.05em' },
    h1: {
      fontSize: parseFontSize(typo.h1?.size, '24px'),
      color: ['editorial-inset', 'swiss-block', 'obsidian-gold'].includes(typo.h1?.variant)
        ? typo.h1.color
        : (typo.h1?.color && typo.h1.color !== '#ffffff' ? typo.h1.color : primary),
      fontWeight: String(typo.h1?.weight || 700),
      backgroundColor: undefined,
      padding: undefined,
      borderRadius: undefined,
      textAlign: undefined,
      display: undefined
    },
    h2: { fontSize: parseFontSize(typo.h2?.size, '22px'), color: typo.h2?.color || typo.h2?.borderColor || primary, fontWeight: String(typo.h2?.weight || 700) },
    h3: { fontSize: parseFontSize(typo.h3?.size, '18px'), color: typo.h3?.color || textMain, fontWeight: String(typo.h3?.weight || 700) },
    h4: { fontSize: parseFontSize(typo.h4?.size, '16px'), color: typo.h4?.color || textMain, fontWeight: String(typo.h4?.weight || 700) },
    h5: { fontSize: parseFontSize(typo.h5?.size, '15px'), color: typo.h5?.color || textMain, fontWeight: String(typo.h5?.weight || 700) },
    h6: { fontSize: parseFontSize(typo.h6?.size, '14px'), color: typo.h6?.color || textMuted, fontWeight: String(typo.h6?.weight || 700) },
    strong: { color: typo.strong?.color || primary, fontWeight: String(typo.strong?.weight || 700) },
    em: { color: typo.em?.color || primary, fontStyle: 'italic' },
    del: { color: textMuted, textDecoration: 'line-through' },
    u: { color: textMain, textDecoration: 'underline' },
    mark: { backgroundColor: typo.mark?.highlightBg || '#fff566', color: typo.mark?.color || '#000000' },
    kbd: { backgroundColor: '#fafbfc', color: '#24292e', borderColor: '#d1d5da' },
    sub: { fontSize: '11px' },
    sup: { fontSize: '11px' },
    code: { backgroundColor: codeBg, color: codeText, fontSize: typo.code?.size || '14px' },
    pre: { backgroundColor: '#282c34' },
    blockquote: { borderLeftColor: typo.blockquote?.borderColor || primary, backgroundColor: typo.blockquote?.bg || accentBg, textColor: typo.blockquote?.textColor || textMuted },
    ul: { listStyleType: 'disc' },
    ol: { listStyleType: 'decimal' },
    li: { color: textMain, fontSize: parseFontSize(typo.p?.size, '15px'), lineHeight: String(typo.p?.lineHeight || 1.8) },
    table: { borderColor: typo.table?.borderColor || borderColor, headerBg: typo.table?.headerBg || accentBg },
    th: { backgroundColor: typo.table?.headerBg || accentBg, color: typo.table?.headerColor || textMain, fontWeight: '700' },
    td: { borderColor: typo.table?.borderColor || borderColor, color: textMain },
    hr: { borderColor: typo.hr?.color || borderColor },
    a: { color: typo.a?.color || primary, textDecoration: 'none' },
    img: { borderRadius: typo.img?.radius || (theme.id === 'raw-markdown' ? '0px' : '8px'), display: 'block', margin: '0 auto', maxWidth: '100%', boxShadow: 'none', border: 'none' }
  };
}

/**
 * Separates a theme preset list into built-in themes and user-created custom themes,
 * deduplicating by id and preserving declaration order.
 */
export function groupThemesByCategory(themeList = themes) {
  const list = Array.isArray(themeList) ? themeList : [];
  const builtIn = [];
  const custom = [];
  const seen = new Set();

  for (const theme of list) {
    if (!theme || !theme.id || seen.has(theme.id)) continue;
    seen.add(theme.id);
    const isCustom = Boolean(theme.isCustom || theme.id.startsWith('custom-') || !isBuiltInTheme(theme.id));
    if (isCustom) {
      custom.push(theme);
    } else {
      builtIn.push(theme);
    }
  }

  return { builtIn, custom };
}

