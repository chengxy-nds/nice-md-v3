/** WeChat style templates (item 8).
 * Heading / quote / callout / underline / divider / list / table /
 * widget / background templates plus the lookup maps, used by the
 * WeChat compiler (wechatStyles.js) and the theme customizer.
 * Also holds the small category metadata (materialCategories etc.),
 * which the statically loaded MaterialPopup needs as well.
 * Split out of the former materialLibrary.js. */

import { buildTripleLikeFooter, buildQrFollowFooter, buildAuthorFooter, buildSocialMatrixFooter, buildPreviousArticlesFooter } from './materialBuilders';
import { escapeWidgetHtml, escapeWidgetMultiline, sanitizeWidgetImageUrl } from './widgetSchema';

export const materialCategories = [
  { id: 'all', name: '全部素材' },
  { id: 'backgrounds', name: '背景底纹' },
  { id: 'headings', name: '标题/序号' },
  { id: 'quotes', name: '金句/引用' },
  { id: 'callouts', name: '提示/卡片' },
  { id: 'lists', name: '步骤/列表' },
  { id: 'tech_cards', name: '代码/极客' },
  { id: 'tables', name: '表格/对比' },
  { id: 'underlines', name: '下划线' },
  { id: 'dividers', name: '分割线' },
  { id: 'header_widgets', name: '顶部导读' },
  { id: 'footer_widgets', name: '文末组件' }
];

export const styleCategories = [
  { id: 'all', name: '全部风格' },
  { id: 'atelier', name: '高定大刊' },
  { id: 'fresh', name: '清新活力' },
  { id: 'business', name: '商务科技' },
  { id: 'guofeng', name: '国风古韵' },
  { id: 'minimal', name: '极简大刊' },
  { id: 'tech', name: '极客代码' }
];

export const styleCategoryMap = {
  'atelier': { name: '高定大刊', color: '#8c6d3f', bg: '#faf6ef', border: '#e5dac8' },
  'fresh': { name: '清新活力', color: '#16a34a', bg: '#f0fdf4', border: '#dcfce7' },
  'business': { name: '商务科技', color: '#2563eb', bg: '#eff6ff', border: '#dbeafe' },
  'guofeng': { name: '国风古韵', color: '#b91c1c', bg: '#fef2f2', border: '#fee2e2' },
  'minimal': { name: '极简大刊', color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
  'tech': { name: '极客代码', color: '#0284c7', bg: '#f0f9ff', border: '#e0f2fe' }
};

export const categoryNameMap = {
  'backgrounds': '背景底纹',
  'headings': '标题/序号',
  'quotes': '金句/引用',
  'callouts': '提示/卡片',
  'lists': '步骤/列表',
  'tech_cards': '代码/极客',
  'tables': '表格/对比',
  'underlines': '下划线',
  'dividers': '分割线',
  'header_widgets': '顶部导读',
  'footer_widgets': '文末组件'
};


// ── 标题模版定义（H1 / H2 / H3 / H4 / H5 / H6）──
export const headingTemplates = [
  {
    id: 'none',
    name: '默认主题样式',
    description: '使用当前主题预设的标题 CSS 渲染，不使用固定素材图块',
    tag: '默认',
    styleCategory: 'all',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="font-size: 15px; font-weight: bold; color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 4px;">默认主题标题</div>`,
    render: () => null
  },
  {
    id: 'h-cyan-signpost-top',
    name: '青绿指路牌TOP标牌',
    description: '薄荷绿倾斜指路标牌 + TOP序号 + 极简深墨标题与星芒点缀',
    tag: '路标标牌',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    defaultPrefix: 'TOP',
    previewHtml: `<div style="text-align:center;color:#0f172a;"><div style="display:inline-block;text-align:left;"><div style="line-height:0;"><svg width="54" height="24" viewBox="0 0 80 34" fill="none" style="display:block;overflow:visible;"><rect x="22" y="23" width="6" height="11" fill="rgba(148,163,184,0.22)" stroke="currentColor" stroke-width="2"/><g transform="rotate(-5 26 15)"><path d="M 2 3 H 58 L 72 15 L 58 27 H 2 Z" fill="#6ee7b7" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/><text x="31" y="19.5" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-weight="800" font-size="13.5" fill="#0f172a" text-anchor="middle">TOP 1</text></g></svg></div><div style="display:inline-table;vertical-align:top;"><div style="display:table-row;"><div style="display:table-cell;vertical-align:top;width:23px;line-height:0;"><svg width="23" height="22" viewBox="0 0 36 32" fill="none" style="display:block;"><rect x="22" y="0" width="6" height="28" fill="rgba(148,163,184,0.22)" stroke="currentColor" stroke-width="2" rx="0.5"/></svg></div><div style="display:table-cell;vertical-align:middle;padding-left:4px;line-height:1.35;color:#0f172a;"><span style="font-size:14px;font-weight:800;color:#0f172a;">以简为序享从容</span><svg viewBox="0 0 14 14" width="11" height="11" fill="currentColor" style="margin-left:3px;margin-bottom:1px;vertical-align:baseline;display:inline-block;"><path d="M 7 0 Q 7 7 14 7 Q 7 7 7 14 Q 7 7 0 7 Q 7 7 7 0 Z"/></svg></div></div></div></div></div>`,
    render: (title, index, options = {}) => {
      const prefix = options.prefix || 'TOP';
      const num = index !== undefined ? index : 1;
      const cleanTitle = (title || '').trim();
      return `<section style="margin: 28px 0 22px; clear: both; box-sizing: border-box; text-align: center; color: #0f172a;" data-material="true">
  <section style="display: inline-block; max-width: 100%; margin: 0 auto; text-align: left; box-sizing: border-box; color: #0f172a;">
    <section style="line-height: 0; color: #0f172a;">
      <svg width="80" height="34" viewBox="0 0 80 34" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block; overflow: visible;">
        <rect x="22" y="22" width="6" height="12" fill="rgba(148,163,184,0.22)" stroke="currentColor" stroke-width="2"/>
        <g transform="rotate(-5 26 15)">
          <path d="M 2 3 H 58 L 72 15 L 58 27 H 2 Z" fill="#6ee7b7" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
          <text x="31" y="19.5" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" font-weight="800" font-size="13.5" fill="#0f172a" text-anchor="middle" letter-spacing="0.5">${prefix} ${num}</text>
        </g>
      </svg>
    </section>
    <section style="display: inline-table; vertical-align: top; max-width: 100%; box-sizing: border-box; color: #0f172a;">
      <section style="display: table-row;">
        <section style="display: table-cell; vertical-align: top; width: 34px; line-height: 0; color: #0f172a;">
          <svg width="34" height="30" viewBox="0 0 34 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block;">
            <rect x="22" y="0" width="6" height="27" fill="rgba(148,163,184,0.22)" stroke="currentColor" stroke-width="2" rx="0.5"/>
          </svg>
        </section>
        <section style="display: table-cell; vertical-align: middle; padding-left: 4px; min-width: 0; word-break: break-word; text-align: left; line-height: 1.38; color: #0f172a;"><span style="display: inline; font-size: 18.5px; font-weight: 800; color: #0f172a; letter-spacing: 0.4px; line-height: 1.38; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;">${cleanTitle}</span><svg viewBox="0 0 14 14" width="14" height="14" fill="currentColor" style="margin-left: 5px; margin-bottom: 1px; vertical-align: baseline; display: inline-block;"><path d="M 7 0 Q 7 7 14 7 Q 7 7 7 14 Q 7 7 0 7 Q 7 7 7 0 Z"/></svg></section>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-yellow-marker-num',
    name: '亮黄荧光简单序号标题',
    description: '居中大号加粗序号 + 暖黄马克笔划线 + 居中标题',
    tag: '荧光序号',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="text-align: center; margin: 4px 0; color: #0f172a;"><div style="line-height: 1; margin-bottom: 2px; color: #0f172a;"><svg width="64" height="32" viewBox="0 0 84 44" fill="none" style="display: inline-block; vertical-align: middle; overflow: visible;"><path d="M 7 24 C 23 16, 53 12, 77 18 C 78.5 19.5, 78 23, 76 26 L 73 31 C 51 25, 23 28, 7 36 C 5.5 35, 5 32, 5.5 29 Z" fill="rgba(250, 204, 21, 0.48)"/><text x="42" y="34" text-anchor="middle" fill="currentColor" font-size="34" font-weight="900" font-family="-apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Arial Black', sans-serif" letter-spacing="-1">01</text></svg></div><div style="font-size: 14px; font-weight: 700; color: #0f172a; letter-spacing: 0.4px;">简单序号标题</div></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 28px 0 20px; text-align: center; clear: both; box-sizing: border-box; color: #0f172a;" data-material="true">
  <section style="display: block; text-align: center; margin-bottom: 4px; line-height: 1; color: #0f172a;">
    <svg width="84" height="44" viewBox="0 0 84 44" fill="none" style="display: inline-block; vertical-align: middle; overflow: visible;">
      <path d="M 7 24 C 23 16, 53 12, 77 18 C 78.5 19.5, 78 23, 76 26 L 73 31 C 51 25, 23 28, 7 36 C 5.5 35, 5 32, 5.5 29 Z" fill="rgba(250, 204, 21, 0.48)"/>
      <text x="42" y="35" text-anchor="middle" fill="currentColor" font-size="38" font-weight="900" font-family="-apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Arial Black', sans-serif" letter-spacing="-1">${indexPadded}</text>
    </svg>
  </section>
  <section style="font-size: 16.5px; font-weight: 700; color: #0f172a; letter-spacing: 0.4px; line-height: 1.5; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; word-break: break-word; text-align: center;">${cleanTitle}</section>
</section>`;
    }
  },
  {
    id: 'h-135-yellow-sun-wave',
    name: '月影暖黄双斜线标题',
    description: '柔光暖金圆形序号 + 居中标题 + 底部双笔触斜线',
    tag: '月影暖黄',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="text-align: center; margin: 2px 0;"><div style="display: inline-block; width: 30px; height: 30px; border-radius: 50%; background-color: #fef3c7; border: 1.5px solid rgba(245, 158, 11, 0.38); line-height: 28px; text-align: center; margin-bottom: 2px; box-sizing: border-box;"><span style="font-size: 15px; font-weight: 900; color: #18181b; line-height: 28px;">01</span></div><div style="font-size: 13px; font-weight: 700; color: #18181b;">简单通用标题</div><svg width="70" height="9" viewBox="0 0 96 12" fill="none" style="display: block; margin: 2px auto 0; overflow: visible;"><path d="M 8 10 C 20 9, 32 5.5, 42 3" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><path d="M 50 10 C 64 9, 76 5.5, 88 3" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/></svg></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; text-align: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: inline-block; margin-bottom: 6px; line-height: 1;">
    <section style="display: inline-block; width: 44px; height: 44px; border-radius: 50%; background-color: #fef3c7; border: 1.5px solid rgba(245, 158, 11, 0.38); line-height: 41px; text-align: center; margin: 0 auto; box-sizing: border-box;"><span style="font-size: 24px; font-weight: 900; color: #18181b; font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Arial Black', sans-serif; letter-spacing: -0.5px; line-height: 41px; display: inline-block;">${indexPadded}</span></section>
  </section>
  <section style="display: block; text-align: center;">
    <span style="font-size: 16.5px; font-weight: 700; color: #18181b; letter-spacing: 0.4px; line-height: 1.45; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; display: inline-block; word-break: break-word;">${cleanTitle}</span>
    <svg width="92" height="12" viewBox="0 0 96 12" fill="none" style="display: block; margin: 2px auto 0; overflow: visible;">
      <path d="M 8 10 C 20 9, 32 5.5, 42 3" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M 50 10 C 64 9, 76 5.5, 88 3" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>
    </svg>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-blueprint-grid',
    name: '蓝图坐标网格标牌',
    description: '深靛建筑蓝图微网格底板 + 两侧精密角标 + 纯白加粗标题',
    tag: '蓝图网格',
    styleCategory: 'tech',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="text-align: center; margin: 4px 0;"><div style="display: inline-flex; align-items: stretch;"><svg width="10" height="28" viewBox="0 0 10 28" fill="none" style="margin-right: 4px; flex-shrink: 0;"><path d="M 9 1 H 2 V 27 H 9" stroke="#3b82f6" stroke-width="1.6"/></svg><div style="background-color: #1e3a5f; background-image: linear-gradient(rgba(255, 255, 255, 0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.11) 1px, transparent 1px); background-size: 8px 8px; padding: 5px 18px; color: #ffffff; font-size: 13.5px; font-weight: 700; letter-spacing: 1.2px; display: inline-block;">蓝图坐标标题</div><svg width="10" height="28" viewBox="0 0 10 28" fill="none" style="margin-left: 4px; flex-shrink: 0;"><path d="M 1 1 H 8 V 27 H 1" stroke="#3b82f6" stroke-width="1.6"/></svg></div></div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 28px 0 20px; text-align: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: inline-flex; align-items: stretch; max-width: 100%; box-sizing: border-box;">
    <svg width="12" height="38" viewBox="0 0 12 38" fill="none" style="margin-right: 5px; align-self: center; flex-shrink: 0; display: block;">
      <path d="M 11 1 H 2 V 37 H 11" stroke="#3b82f6" stroke-width="1.8"/>
    </svg>
    <section style="background-color: #1e3a5f; background-image: linear-gradient(rgba(255, 255, 255, 0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.11) 1px, transparent 1px); background-size: 10px 10px; padding: 9px 26px; display: inline-block; box-sizing: border-box;">
      <span style="color: #ffffff; font-size: 16.5px; font-weight: 700; letter-spacing: 1.5px; line-height: 1.4; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; display: inline-block; word-break: break-word;">${cleanTitle}</span>
    </section>
    <svg width="12" height="38" viewBox="0 0 12 38" fill="none" style="margin-left: 5px; align-self: center; flex-shrink: 0; display: block;">
      <path d="M 1 1 H 10 V 37 H 1" stroke="#3b82f6" stroke-width="1.8"/>
    </svg>
  </section>
</section>`;
    }
  },
  {
    id: 'h-yellow-shadow-cube',
    name: '明黄立体方块双语标题',
    description: '暖金立体黑边方块序号 + 加粗主标题 + 英文副标题',
    tag: '明黄立体',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    previewHtml: `<div style="display:inline-flex;align-items:center;"><div style="background:#f5c249;border:1.5px solid #b45309;box-shadow:2.5px 2.5px 0px rgba(217,119,6,0.42);width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#18181b;flex-shrink:0;margin-right:10px;">01</div><div style="display:flex;flex-direction:column;text-align:left;"><span style="font-size:14px;font-weight:800;color:#18181b;line-height:1.2;">简约标题</span><span style="font-size:9px;font-weight:700;color:#64748b;letter-spacing:1.2px;line-height:1.2;margin-top:2px;">CHAPTER 01</span></div></div>`,
    render: (title, index = 1, options = {}) => {
      const subTitle = options.prefix || options.subtitle || 'CHAPTER';
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; text-align: left; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 36px; padding-right: 12px; line-height: 1;">
        <section style="background: #f5c249; border: 1.5px solid #b45309; -webkit-box-shadow: 3px 3px 0px rgba(217, 119, 6, 0.42); box-shadow: 3px 3px 0px rgba(217, 119, 6, 0.42); width: 32px; height: 32px; line-height: 29px; text-align: center; box-sizing: border-box;">
          <span style="font-size: 16px; font-weight: 900; color: #18181b; font-family: -apple-system, BlinkMacSystemFont, Arial, sans-serif; display: block; line-height: 29px; font-variant-numeric: tabular-nums;">${indexPadded}</span>
        </section>
      </section>
      <section style="display: table-cell; vertical-align: middle; text-align: left;">
        <span style="font-size: 18px; font-weight: 800; color: #18181b; letter-spacing: 0.4px; line-height: 1.25; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; display: block; word-break: break-word;">${cleanTitle}</span>
        <span style="font-size: 10.5px; font-weight: 700; color: #64748b; letter-spacing: 1.6px; text-transform: uppercase; line-height: 1.2; display: block; font-family: -apple-system, BlinkMacSystemFont, Arial, sans-serif; margin-top: 3px;">${subTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-dots-apricot-box',
    name: '暖杏波点手账便签卡',
    description: '细墨圆角白卡 + 暖杏三点印记 + 暖杏立体侧影',
    tag: '手账便签',
    styleCategory: 'fresh',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:inline-block;background:#fff;border:1.5px solid #292524;border-radius:6px;box-shadow:3px 3px 0px rgba(245,158,11,0.34);padding:4px 8px;text-align:center;"><div style="text-align:left;line-height:1;margin-bottom:2px;"><svg width="16" height="4" viewBox="0 0 20 5" style="display:block;"><circle cx="2.5" cy="2.5" r="2" fill="#d97706"/><circle cx="9.5" cy="2.5" r="2" fill="#f59e0b"/><circle cx="16.5" cy="2.5" r="2" fill="#fbbf24"/></svg></div><div style="padding:0 10px;font-size:13px;font-weight:800;color:#292524;">春日手账随记</div><div style="text-align:right;line-height:1;margin-top:2px;"><svg width="4" height="4" viewBox="0 0 5 5" style="display:inline-block;"><circle cx="2.5" cy="2.5" r="2" fill="#d97706"/></svg></div></div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; text-align: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: inline-block; background: #ffffff; border: 1.5px solid #292524; border-radius: 8px; -webkit-box-shadow: 4px 4px 0px rgba(245, 158, 11, 0.34); box-shadow: 4px 4px 0px rgba(245, 158, 11, 0.34); padding: 6px 10px; max-width: 100%; box-sizing: border-box; text-align: center;">
    <section style="text-align: left; line-height: 1; margin-bottom: 2px;">
      <svg width="20" height="5" viewBox="0 0 20 5" style="display: block;"><circle cx="2.5" cy="2.5" r="2" fill="#d97706"/><circle cx="10" cy="2.5" r="2" fill="#f59e0b"/><circle cx="17.5" cy="2.5" r="2" fill="#fbbf24"/></svg>
    </section>
    <section style="padding: 2px 18px;">
      <span style="font-size: 16.5px; font-weight: 800; color: #292524; letter-spacing: 0.4px; line-height: 1.4; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; display: inline-block; word-break: break-word;">${cleanTitle}</span>
    </section>
    <section style="text-align: right; line-height: 1; margin-top: 2px;">
      <svg width="5" height="5" viewBox="0 0 5 5" style="display: inline-block; vertical-align: top;"><circle cx="2.5" cy="2.5" r="2" fill="#d97706"/></svg>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-part01-leaf',
    name: '草木夏风章节标牌',
    description: '高对比青柠倾斜 PART 标牌 + 手绘弧线 + 细线绿叶波浪标题',
    tag: '夏风绿叶',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    previewHtml: `<div style="margin-bottom:3px;line-height:1;"><svg width="64" height="22" viewBox="0 0 82 28" style="display:inline-block;vertical-align:bottom;overflow:visible;"><g transform="rotate(-4 41 14)"><rect x="2" y="2" width="74" height="22" rx="4" fill="#d9f99d" stroke="#166534" stroke-width="1.4"/><text x="39" y="17" text-anchor="middle" fill="#14532d" font-size="12" font-weight="800" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif">PART.01</text></g></svg></div><div style="font-size:13px;font-weight:800;color:#14532d;">八月拾夏 静待秋风</div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = options.prefix || 'PART';
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const badgeText = `${prefix}.${indexPadded}`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; padding: 6px 4px; clear: both; text-align: center;" data-material="true">
  <section style="display: inline-block; text-align: left; max-width: 100%; box-sizing: border-box;">
    <section style="margin-bottom: 5px; line-height: 1;">
      <svg width="80" height="28" viewBox="0 0 80 28" style="display: inline-block; vertical-align: bottom; margin-right: 4px; overflow: visible;">
        <g transform="rotate(-4 40 14)">
          <rect x="4" y="4" width="72" height="21" rx="4" fill="#84cc16" fill-opacity="0.28"/>
          <rect x="2" y="2" width="72" height="21" rx="4" fill="#d9f99d" stroke="#166534" stroke-width="1.4"/>
          <text x="38" y="16.5" text-anchor="middle" fill="#14532d" font-size="12" font-weight="800" font-family="-apple-system, BlinkMacSystemFont, Arial, sans-serif" letter-spacing="0.6">${badgeText}</text>
        </g>
      </svg><svg width="26" height="16" viewBox="0 0 28 18" fill="none" style="display: inline-block; vertical-align: bottom; margin-bottom: 2px;">
        <path d="M2 4 C10 1, 18 4, 24 13 M18 11 L24 13 L22 7" stroke="#65a30d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </section>
    <section style="display: inline-table; vertical-align: middle; max-width: 100%; line-height: 1.35;">
      <section style="display: table-row;">
        <section style="display: table-cell; vertical-align: middle; padding-right: 8px; word-break: break-word;">
          <span style="font-size: 18px; font-weight: 800; color: #14532d; letter-spacing: 0.6px; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; display: inline-block; word-break: break-word;">${cleanTitle}</span>
          <svg width="100%" height="7" viewBox="0 0 140 7" preserveAspectRatio="none" fill="none" style="display: block; margin-top: 3px;">
            <path d="M0 3.5 Q 10 1, 20 3.5 T 40 3.5 T 60 3.5 T 80 3.5 T 100 3.5 T 120 3.5 T 140 3.5" stroke="#84cc16" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
        </section>
        <section style="display: table-cell; vertical-align: middle; width: 22px; line-height: 0;">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" style="display: block;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" fill="#d9f99d" stroke="#166534" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#166534" stroke-width="1.6" stroke-linecap="round"/></svg>
        </section>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-part02-peach',
    name: '绯红笺语章节标牌',
    description: '内联绯红序号章 + 柔粉底线标题 + 极简星芒收尾',
    tag: '蜜桃粉',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    previewHtml: `<div style="display:inline-flex;align-items:center;border-bottom:2px solid #fecdd3;padding-bottom:3px;"><span style="background:#9f1239;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:3px;margin-right:7px;">PART.02</span><span style="font-size:13px;font-weight:800;color:#4c0519;">关于生活中的温柔</span></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = options.prefix || 'PART';
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const badgeText = `${prefix}.${indexPadded}`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; clear: both; text-align: center;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; max-width: 100%; border-bottom: 2px solid #fecdd3; padding-bottom: 6px; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; padding-right: 10px; line-height: 1;">
        <span style="background: #9f1239; color: #ffffff; font-size: 11.5px; font-weight: 700; letter-spacing: 0.8px; padding: 3px 8px; border-radius: 3px; display: inline-block; white-space: nowrap; font-variant-numeric: tabular-nums;">${badgeText}</span>
      </section>
      <section style="display: table-cell; vertical-align: middle; word-break: break-word; text-align: left;">
        <span style="font-size: 17.5px; font-weight: 800; color: #4c0519; letter-spacing: 0.5px; line-height: 1.35; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; display: inline-block;">${cleanTitle}</span>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 8px; line-height: 0;">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style="display: block;"><path d="M8 1 Q8 8 15 8 Q8 8 8 15 Q8 8 1 8 Q8 8 8 1 Z" fill="#e11d48"/></svg>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-part03-purple',
    name: '黛紫星月栏头标题',
    description: '极细双轨框线 + 新月徽记与黛紫序号眉标 + 居中雅致主标',
    tag: '薰衣草紫',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    previewHtml: `<div style="text-align:center;"><div style="font-size:10px;font-weight:700;color:#5b21b6;letter-spacing:1.2px;margin-bottom:2px;">PART.03</div><div style="display:inline-block;padding:3px 12px;border-top:1px solid #c4b5fd;border-bottom:1px solid #c4b5fd;font-size:13px;font-weight:800;color:#2e1065;">枕着星河入梦</div></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = options.prefix || 'PART';
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const badgeText = `${prefix}.${indexPadded}`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 28px 0 18px; clear: both; text-align: center;" data-material="true">
  <section style="display: inline-block; max-width: 100%; box-sizing: border-box; text-align: center;">
    <section style="display: inline-flex; align-items: center; margin-bottom: 6px; line-height: 1;">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="display: block; margin-right: 5px; flex-shrink: 0;"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="#7c3aed"/></svg>
      <span style="font-size: 11.5px; font-weight: 700; color: #5b21b6; letter-spacing: 1.6px; font-variant-numeric: tabular-nums;">${badgeText}</span>
    </section>
    <section style="display: block; padding: 7px 22px; border-top: 1px solid #c4b5fd; border-bottom: 1px solid #c4b5fd; background: #faf5ff;">
      <span style="font-size: 17.5px; font-weight: 800; color: #2e1065; letter-spacing: 0.8px; line-height: 1.4; display: inline-block; word-break: break-word;">${cleanTitle}</span>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-bubble-01',
    name: '气泡圆圈序号标题',
    description: '实心钴蓝圆圈数字 01, 02 + 清晰加粗标题',
    tag: '气泡序号',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:flex;align-items:center;"><span style="background:#1d4ed8;color:#fff;font-size:11px;font-weight:800;width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;margin-right:6px;flex-shrink:0;">01</span><span style="font-size:13px;font-weight:700;color:#0f172a;">战略思维与底层认知</span></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 24px 0 16px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; text-align: left; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 32px; line-height: 1;">
        <section style="background: #1d4ed8; color: #ffffff; font-size: 14px; font-weight: 800; width: 32px; height: 32px; line-height: 32px; text-align: center; border-radius: 50%; font-variant-numeric: tabular-nums;">${indexPadded}</section>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 11px;">
        <span style="font-size: 17px; font-weight: 700; color: #0f172a; letter-spacing: 0.4px; line-height: 1.4; word-break: break-word; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-yellow-3d',
    name: '经典立体暖金浮雕',
    description: '奶油暖金底卡 + 琥珀细框与立体侧影 + 左侧竖条标饰',
    tag: '精选推荐',
    styleCategory: 'fresh',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="background:#fffbeb;border:1.5px solid #d97706;padding:4px 10px;border-radius:5px;box-shadow:2px 2px 0 #f59e0b;font-size:12px;font-weight:800;color:#78350f;">打造高转化率结构</div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; background: #fffbeb; border: 1.5px solid #d97706; padding: 8px 18px 8px 12px; border-radius: 6px; -webkit-box-shadow: 3px 3px 0px #f59e0b; box-shadow: 3px 3px 0px #f59e0b; max-width: 100%; box-sizing: border-box; text-align: left;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 5px; line-height: 1;">
        <svg width="5" height="18" viewBox="0 0 5 18" style="display: block;"><rect width="5" height="18" rx="2" fill="#d97706"/></svg>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 10px;">
        <span style="font-size: 16px; font-weight: 800; color: #78350f; letter-spacing: 0.3px; line-height: 1.4; word-break: break-word; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-3d-mint-num',
    name: '薄荷绿立体序号',
    description: '松绿圆角方块 + 侧阴影 01, 02 序号块',
    tag: '薄荷绿立体',
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:flex;align-items:center;"><div style="background:#059669;color:#fff;font-size:10px;font-weight:bold;padding:2px 5px;border-radius:4px;box-shadow:2px 2px 0 rgba(16,185,129,0.38);margin-right:6px;flex-shrink:0;">02</div><span style="font-size:12px;font-weight:bold;color:#064e3b;">突破认知瓶颈</span></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 24px 0 16px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; text-align: left; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 36px; line-height: 1;">
        <section style="background: #059669; color: #ffffff; font-weight: 800; font-size: 15px; width: 34px; height: 30px; line-height: 30px; text-align: center; border-radius: 6px; -webkit-box-shadow: 3px 3px 0px rgba(16, 185, 129, 0.38); box-shadow: 3px 3px 0px rgba(16, 185, 129, 0.38); font-variant-numeric: tabular-nums;">${indexPadded}</section>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 11px;">
        <span style="font-size: 17px; font-weight: 700; color: #064e3b; letter-spacing: 0.4px; line-height: 1.4; word-break: break-word; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-morandi-block',
    name: '莫兰迪双色拼接',
    description: '深苔绿标签块 + 温润米石主标块 + 极细外框收边',
    tag: '莫兰迪',
    styleCategory: 'minimal',
    hasAutoNumber: false,
    hasCustomPrefix: true,
    previewHtml: `<div style="display:inline-flex;border:1px solid #cbd5c7;border-radius:4px;overflow:hidden;font-size:11px;"><span style="background:#3a5a40;color:#fff;padding:2px 6px;font-weight:700;">SECTION</span><span style="background:#f4f5f0;color:#283618;padding:2px 8px;font-weight:700;">发现闪光日常</span></div>`,
    render: (title, index, options = {}) => {
      const prefix = options.prefix || 'SECTION';
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 24px 0 16px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; border: 1px solid #cdd5c8; border-radius: 5px; overflow: hidden; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; background: #3a5a40; color: #ffffff; font-weight: 700; font-size: 12px; padding: 8px 13px; letter-spacing: 1px; white-space: nowrap;">${prefix}</section>
      <section style="display: table-cell; vertical-align: middle; background: #f4f5f0; color: #283618; font-weight: 700; font-size: 15.5px; padding: 8px 18px; word-break: break-word; line-height: 1.4;">${cleanTitle}</section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-guofeng-cloud',
    name: '国风古韵红木印章',
    description: '浓郁中国风红木上下边框 + ❖ 符号',
    tag: '国风',
    styleCategory: 'guofeng',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="padding:3px 10px;border-top:1.5px solid #991b1b;border-bottom:1.5px solid #991b1b;background:#fdf8f6;color:#991b1b;font-size:11.5px;font-weight:bold;text-align:center;">❖ 岁时节气 ❖</div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 16px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-block; padding: 7px 26px; border-top: 2px solid #991b1b; border-bottom: 2px solid #991b1b; background: #fdf8f6; max-width: 100%; box-sizing: border-box; word-break: break-word;">
    <span style="font-family: 'SimSun', 'Songti SC', serif; font-size: 17px; font-weight: bold; color: #991b1b; letter-spacing: 2px; line-height: 1.4;">❖ ${cleanTitle} ❖</span>
  </section>
</section>`;
    }
  },
  {
    id: 'h-bar-emerald',
    name: '极简翡翠绿包边',
    description: '柔绿浅底 + 3px 深翠左饰条 + 细微框边',
    tag: '极简',
    styleCategory: 'minimal',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="padding:3px 10px;border:1px solid #d1fae5;border-left:3px solid #059669;background:#f0fdf4;font-size:12px;font-weight:bold;color:#065f46;">构建持续交付 SOP</div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 22px 0 14px; text-align: left; clear: both;" data-material="true">
  <section style="display: inline-block; padding: 8px 18px 8px 14px; border: 1px solid #d1fae5; border-left: 3.5px solid #059669; background: #f0fdf4; border-radius: 0 6px 6px 0; text-align: left; max-width: 100%; box-sizing: border-box; word-break: break-word;">
    <span style="font-size: 16px; font-weight: 700; color: #065f46; line-height: 1.4;">${cleanTitle}</span>
  </section>
</section>`;
    }
  },
  {
    id: 'h-135-tech-cyber',
    name: '赛博黑金科技感',
    description: '深炭黑底 + 鎏金左饰条 + 几何琥珀双折标',
    tag: '科技感',
    styleCategory: 'tech',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="background:#111827;padding:4px 10px;border-left:3px solid #f59e0b;color:#f8fafc;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M9 1L3 9h5l-1 6 6-8H8l1-6z" fill="#f59e0b"/></svg><span>GenAI 业务落地痛点</span></div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 24px 0 16px; text-align: center; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; background: #111827; padding: 10px 20px 10px 16px; border: 1px solid #334155; border-left: 3.5px solid #f59e0b; border-radius: 0 6px 6px 0; line-height: 1.4; text-align: left; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 18px; line-height: 0;">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" style="display: block;"><path d="M9 1L3 9h5l-1 6 6-8H8l1-6z" fill="#f59e0b"/></svg>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 8px;">
        <span style="font-size: 16px; font-weight: 700; color: #f8fafc; letter-spacing: 0.4px; word-break: break-word; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  // 新增小标牌微素材（特别适合 H3 / H4 / H5 / H6）
  {
    id: 'h-micro-badge-indigo',
    name: '极简青黛序号微标牌',
    description: '轻量级小标题标牌，深靛序号徽章配纤细底线',
    tag: '小标题精选',
    styleCategory: 'business',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:inline-flex;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:3px;"><span style="background:#1e3a8a;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:3px;margin-right:6px;">01</span><span style="font-size:13px;font-weight:800;color:#0f172a;">核心实现方案</span></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 20px 0 12px; text-align: left; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; max-width: 100%; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 5px;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; line-height: 1;">
        <span style="background: #1e3a8a; color: #ffffff; font-size: 11.5px; font-weight: 700; padding: 2px 7px; border-radius: 3px; display: inline-block; font-variant-numeric: tabular-nums;">${indexPadded}</span>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 9px;">
        <span style="font-size: 16px; font-weight: 800; color: #0f172a; line-height: 1.4; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-micro-leaf',
    name: '清新草木小标题',
    description: '细线植物嫩叶 SVG 修饰的清新小标题',
    tag: '小清新',
    styleCategory: 'fresh',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="font-size:12.5px;font-weight:700;color:#14532d;display:inline-flex;align-items:center;border-bottom:1.5px solid #bbf7d0;padding-bottom:2px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:5px;flex-shrink:0;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" stroke="#15803d" stroke-width="2" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#15803d" stroke-width="1.8" stroke-linecap="round"/></svg><span>关键设计原则</span></div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 20px 0 12px; text-align: left; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; border-bottom: 1.5px solid #bbf7d0; padding-bottom: 4px;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 20px; line-height: 0;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" fill="#dcfce7" stroke="#15803d" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#15803d" stroke-width="1.6" stroke-linecap="round"/></svg>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 6px;">
        <span style="font-size: 16px; font-weight: 700; color: #14532d; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-oriental-seal',
    name: '国风朱砂·双印章雅宋标题',
    description: '古典朱砂印章 + 雅宋衬线字体 + 红线收口 + ❖ 吉祥符',
    tag: '国风水墨',
    styleCategory: 'guofeng',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:inline-flex;align-items:center;border-bottom:2px solid #b91c1c;padding-bottom:2px;"><span style="background:#b91c1c;color:#fff;font-size:10px;padding:1px 5px;border-radius:2px;font-family:serif;margin-right:6px;">壹·章</span><span style="font-size:13px;font-weight:800;color:#1c1917;font-family:serif;margin-right:6px;">水墨流转·文气自华</span><span style="color:#b91c1c;font-size:11px;">❖</span></div>`,
    render: (title, index = 1) => {
      const numMap = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾'];
      const numVal = index ?? 1;
      const numLabel = numMap[numVal] || String(numVal);
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 28px 0 18px; clear: both; text-align: left;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; border-bottom: 2px solid #b91c1c; padding-bottom: 6px;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle;">
        <section style="background: #b91c1c; color: #ffffff; font-family: 'Songti SC', 'SimSun', serif; font-size: 13px; font-weight: 700; padding: 3px 8px; border-radius: 2px; box-shadow: 2px 2px 0px rgba(185, 28, 28, 0.25); letter-spacing: 2px; display: inline-block;">${numLabel}·章</section>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 10px;">
        <span style="font-family: 'Songti SC', 'Source Han Serif SC', serif; font-size: 19px; font-weight: 800; color: #1c1917; letter-spacing: 2px;">${cleanTitle}</span>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 6px;">
        <span style="color: #b91c1c; font-size: 16px;">❖</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-cyber-terminal',
    name: '极客赛博·终端命令标题',
    description: '深炭终端底色 + 冰青光标 + 命令行提示符 ❯_ [SEC_01]',
    tag: '赛博极客',
    styleCategory: 'tech',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="background:#0f172a;padding:4px 10px;border-radius:6px;border:1px solid #334155;display:inline-flex;align-items:center;"><span style="color:#38bdf8;font-family:monospace;font-size:10px;font-weight:700;margin-right:6px;">❯_ [SEC_01]</span><span style="color:#f8fafc;font-size:12px;font-weight:700;">高并发链路与架构基建</span></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 28px 0 18px; clear: both;" data-material="true">
  <section style="display: inline-flex; align-items: center; background: #0f172a; padding: 7px 14px; border-radius: 6px; border: 1px solid #334155;">
    <span style="color: #38bdf8; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 12.5px; font-weight: 700; margin-right: 9px; font-variant-numeric: tabular-nums;">❯_ [SEC_${indexPadded}]</span>
    <span style="color: #f8fafc; font-family: 'Inter', -apple-system, sans-serif; font-size: 16px; font-weight: 700; letter-spacing: 0.4px;">${cleanTitle}</span>
    <svg width="7" height="14" viewBox="0 0 7 14" style="display: inline-block; vertical-align: middle; margin-left: 9px; flex-shrink: 0;"><rect width="7" height="14" fill="#38bdf8" fill-opacity="0.85"/></svg>
  </section>
</section>`;
    }
  },
  {
    id: 'h-editorial-roman',
    name: '大刊社论·半透罗马序号大标题',
    description: '底置超大淡雅罗马序号 + 加粗主标 + 极简纯黑下划线',
    tag: '杂志社论',
    styleCategory: 'minimal',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="display:inline-block;text-align:left;"><div style="line-height:1;margin-bottom:2px;"><svg width="46" height="24" viewBox="0 0 88 46" style="display:block;overflow:visible;"><text x="0" y="40" fill="#cbd5e1" font-family="Georgia,'Times New Roman',serif" font-size="52" font-weight="900" letter-spacing="-1">01</text></svg></div><div style="border-bottom:2px solid #0f172a;padding:0 2px 3px 2px;"><span style="font-size:13.5px;font-weight:900;color:#0f172a;">范式转移与核心增长飞轮</span></div></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 22px; clear: both; text-align: left;" data-material="true">
  <section style="display: inline-block; text-align: left; max-width: 100%; box-sizing: border-box;">
    <section style="line-height: 1; margin-bottom: 2px;">
      <svg width="78" height="38" viewBox="0 0 78 38" style="display: block; overflow: visible;">
        <text x="0" y="34" fill="#cbd5e1" font-family="Georgia, 'Times New Roman', 'Songti SC', serif" font-size="44" font-weight="900" letter-spacing="-1">${indexPadded}</text>
      </svg>
    </section>
    <section style="border-bottom: 2.5px solid #0f172a; padding: 0 2px 6px 2px; line-height: 1.35;">
      <span style="font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 19.5px; font-weight: 900; color: #0f172a; letter-spacing: 0.5px; line-height: 1.35; display: inline-block;">${cleanTitle}</span>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-handdrawn-pin',
    name: '手账手绘·图钉便签标题',
    description: '温润奶油便签条 + 细线图钉图标 + 暖琥珀左饰边',
    tag: '手账便签',
    styleCategory: 'fresh',
    hasAutoNumber: false,
    hasCustomPrefix: false,
    previewHtml: `<div style="background:#fffbeb;padding:4px 10px;border:1px solid #fde68a;border-left:3px solid #d97706;border-radius:0 4px 4px 0;display:inline-flex;align-items:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:5px;flex-shrink:0;"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76Z" stroke="#b45309" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span style="font-size:12px;font-weight:700;color:#78350f;">今日灵感清单与实操笔记</span></div>`,
    render: (title) => {
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 16px; clear: both; text-align: left;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; background: #fffbeb; padding: 8px 18px 8px 14px; border: 1px solid #fde68a; border-left: 3.5px solid #d97706; border-radius: 0 6px 6px 0; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; width: 18px; line-height: 0;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block;"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76Z" stroke="#b45309" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </section>
      <section style="display: table-cell; vertical-align: middle; padding-left: 7px;">
        <span style="font-family: 'PingFang SC', -apple-system, sans-serif; font-size: 16px; font-weight: 700; color: #78350f; letter-spacing: 0.3px; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-pill-duotone',
    name: '现代双色·阶梯标牌标题',
    description: '深靛步骤方标 + 素灰细框扩展条，利落干练',
    tag: '现代双色',
    styleCategory: 'business',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    previewHtml: `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:4px;overflow:hidden;display:inline-flex;align-items:center;"><span style="background:#1e3a8a;color:#fff;font-size:9.5px;font-weight:700;padding:3px 7px;letter-spacing:0.5px;">STEP 01</span><span style="font-size:12px;font-weight:700;color:#0f172a;padding:3px 10px;">系统环境初始化</span></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = options.prefix || 'STEP';
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 26px 0 18px; clear: both;" data-material="true">
  <section style="display: inline-table; vertical-align: middle; background: #f8fafc; border-radius: 5px; border: 1px solid #cbd5e1; overflow: hidden; max-width: 100%; box-sizing: border-box;">
    <section style="display: table-row;">
      <section style="display: table-cell; vertical-align: middle; background-color: #1e3a8a; background-image: linear-gradient(135deg, #1e3a8a, #2563eb); color: #ffffff; font-size: 11.5px; font-weight: 700; letter-spacing: 0.8px; padding: 7px 12px; white-space: nowrap; font-variant-numeric: tabular-nums;">${prefix} ${indexPadded}</section>
      <section style="display: table-cell; vertical-align: middle; padding: 7px 16px;">
        <span style="font-size: 15.5px; font-weight: 700; color: #0f172a; letter-spacing: 0.2px; line-height: 1.4; display: block;">${cleanTitle}</span>
      </section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-orange-big-num',
    name: '橙色大号序号标题',
    description: '上方超大橙色序号 01 + 渐变装饰线，下方独立换行加粗标题，上下结构层次清晰，复制到公众号样式不乱',
    tag: '橙色序号',
    tags: ['橙色', '大号数字', '序号', '醒目', '上下结构'],
    styleCategory: 'fresh',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="text-align:left;"><div style="display:flex;align-items:center;margin-bottom:5px;line-height:1;"><span style="display:inline-block;font-size:26px;font-weight:900;color:#FF5A1F;line-height:0.95;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue','Arial Black',Arial,sans-serif;letter-spacing:-1px;text-shadow:1px 2px 0 rgba(255,90,31,0.14);margin-right:8px;">01</span><span style="display:inline-block;width:72px;height:2.5px;border-radius:999px;background-color:#FF5A1F;background-image:linear-gradient(90deg,#FF5A1F 0%,#FF9F43 58%,rgba(255,159,67,0.06) 100%);"></span></div><div style="font-size:15px;font-weight:800;color:#111827;letter-spacing:0.2px;line-height:1.4;word-break:break-word;">把 Switch 游戏移植到苹果设备上</div></div>`,
    render: (title, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 30px 0 20px; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: block; box-sizing: border-box;">
    <section style="display: flex; align-items: center; margin: 0 0 8px; line-height: 1; box-sizing: border-box;">
      <span style="display: inline-block; font-size: 38px; font-weight: 900; color: #FF5A1F; line-height: 0.95; font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Arial Black', Arial, sans-serif; letter-spacing: -2px; text-shadow: 2px 3px 0 rgba(255, 90, 31, 0.14); margin-right: 10px; flex-shrink: 0;">${indexPadded}</span>
      <span style="display: inline-block; flex: 1; max-width: 140px; height: 3px; border-radius: 999px; background-color: #FF5A1F; background-image: linear-gradient(90deg, #FF5A1F 0%, #FF9F43 52%, rgba(255, 159, 67, 0.05) 100%);"></span>
    </section>
    <section style="display: block; box-sizing: border-box;">
      <span style="display: block; font-size: 20px; font-weight: 800; color: #111827; letter-spacing: 0.3px; line-height: 1.45; word-break: break-word; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;">${cleanTitle}</span>
    </section>
  </section>
</section>`;
    }
  },
  // ── 高定大刊 · 标题新批次（五大设计流派）──
  {
    id: 'h-atelier-monocle-double',
    name: '高定 · 纽约客报刊双轨标题',
    description: '顶部双轨报头细线 + 静谧序号眉标 + 居中宋体主标，古典纸媒印刷秩序',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    defaultPrefix: '',
    previewHtml: `<div style="border-top:2px solid #181512;border-bottom:1px solid #d4cab8;padding:9px 4px;text-align:center;background-color:#faf7f2;"><div style="font-size:10px;letter-spacing:2.4px;color:#8a5a36;font-weight:600;margin-bottom:4px;font-variant-numeric:tabular-nums;font-family:'Songti SC',Georgia,serif;">— 01 —</div><div style="font-size:15.5px;font-weight:700;color:#181512;letter-spacing:1.2px;font-family:'Songti SC','Noto Serif SC',Georgia,serif;">秩序与留白的纸墨美学</div></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = String(options.prefix || '').trim();
      const num = String(index ?? 1).padStart(2, '0');
      const label = prefix ? `${prefix} ${num}` : `— ${num} —`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 22px; clear: both; box-sizing: border-box;" data-material="true">
  <section style="border-top: 2px solid #181512; padding-top: 3px; box-sizing: border-box;">
    <section style="border-top: 1px solid #d4cab8; border-bottom: 1px solid #d4cab8; padding: 14px 8px 13px; text-align: center; box-sizing: border-box;">
      <section style="font-size: 11px; font-weight: 600; color: #8a5a36; letter-spacing: 2.6px; margin-bottom: 7px; font-variant-numeric: tabular-nums; font-family: 'Songti SC', Georgia, serif;">${label}</section>
      <section style="font-size: 20px; font-weight: 700; color: #181512; letter-spacing: 1.4px; line-height: 1.45; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${cleanTitle}</section>
    </section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-atelier-folio-index',
    name: '高定 · 瑞士网格索引标题',
    description: '2px 纯黑顶轨 + 克莱因蓝等宽序号 + 不对称建筑分割线，纯正国际主义平面秩序',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="border-top:2px solid #111111;padding-top:10px;display:flex;align-items:baseline;"><span style="font-size:21px;font-weight:800;color:#0047ab;line-height:1;padding-right:12px;border-right:1px solid #d4d4d8;font-variant-numeric:tabular-nums;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;">01</span><span style="padding-left:12px;font-size:15.5px;font-weight:700;color:#111111;letter-spacing:0.2px;line-height:1.35;">建筑空间里的光影刻度</span></div>`,
    render: (title, index = 1) => {
      const num = String(index ?? 1).padStart(2, '0');
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 22px; clear: both; box-sizing: border-box;" data-material="true">
  <section style="border-top: 2px solid #111111; padding-top: 14px; display: flex; align-items: baseline; box-sizing: border-box;">
    <section style="font-size: 25px; font-weight: 800; color: #0047ab; line-height: 1; padding-right: 16px; border-right: 1px solid #d4d4d8; flex-shrink: 0; font-variant-numeric: tabular-nums; font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;">${num}</section>
    <section style="flex: 1; min-width: 0; padding-left: 16px; font-size: 19px; font-weight: 700; color: #111111; letter-spacing: 0.2px; line-height: 1.4; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif; word-break: break-word;">${cleanTitle}</section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-atelier-songti-seal',
    name: '高定 · 京都和纸卷首标题',
    description: '和纸暖白底衬 + 苔青上下细轨 + 中文卷次眉标与宋体主标，独立茶书触感',
    tag: '京都茶室',
    styleCategory: 'atelier',
    hasAutoNumber: true,
    hasCustomPrefix: false,
    previewHtml: `<div style="text-align:center;"><div style="display:inline-block;background-color:#f7f4ed;border-top:1px solid #355949;border-bottom:1px solid #355949;padding:8px 22px;"><div style="font-size:10px;color:#5b7867;letter-spacing:3px;margin-bottom:3px;font-family:'Songti SC',serif;">卷一</div><div style="font-size:15px;font-weight:700;color:#24312b;letter-spacing:2px;font-family:'Songti SC','Noto Serif SC',serif;">松风煮茗，慢读草木</div></div></div>`,
    render: (title, index = 1) => {
      const cnNums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
      const n = Number(index ?? 1);
      const cnLabel = (n >= 1 && n <= cnNums.length) ? `卷${cnNums[n - 1]}` : `卷${n}`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 24px; text-align: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: inline-block; max-width: 92%; background-color: #f7f4ed; border-top: 1px solid #355949; border-bottom: 1px solid #355949; padding: 12px 28px; box-sizing: border-box;">
    <section style="font-size: 10.5px; color: #5b7867; letter-spacing: 3.5px; margin-bottom: 6px; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', serif;">${cnLabel}</section>
    <section style="font-size: 19px; font-weight: 700; color: #24312b; letter-spacing: 2.2px; line-height: 1.48; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${cleanTitle}</section>
  </section>
</section>`;
    }
  },
  {
    id: 'h-atelier-prussian-beam',
    name: '高定 · 法式画报衬线标题',
    description: '居中波尔多酒红宋体主标 + 极细菱点顶线 + 舒朗留白，法式艺术画册格调',
    tag: '法式画报',
    styleCategory: 'atelier',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    defaultPrefix: '',
    previewHtml: `<div style="text-align:center;padding:8px 6px;"><div style="display:flex;align-items:center;justify-content:center;margin-bottom:6px;"><span style="width:26px;height:1px;background-color:#dec5cc;display:inline-block;"></span><svg width="8" height="8" viewBox="0 0 8 8" fill="none" style="margin:0 9px;"><polygon points="4,0.6 7.4,4 4,7.4 0.6,4" stroke="#7c2d42" stroke-width="1"/></svg><span style="width:26px;height:1px;background-color:#dec5cc;display:inline-block;"></span></div><div style="font-size:15.5px;font-weight:600;color:#5c1d2e;letter-spacing:1.8px;font-family:'Songti SC','Noto Serif SC',Georgia,serif;">系统演进中的结构性优雅</div></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = String(options.prefix || '').trim();
      const num = String(index ?? 1).padStart(2, '0');
      const kicker = prefix ? `${prefix} ${num}` : `第 ${num} 节`;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 22px; text-align: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="display: flex; align-items: center; justify-content: center; margin-bottom: 9px;">
    <section style="width: 34px; height: 1px; background-color: #dec5cc;"></section>
    <svg width="9" height="9" viewBox="0 0 9 9" fill="none" style="margin: 0 10px; flex-shrink: 0; display: block;"><polygon points="4.5,0.7 8.3,4.5 4.5,8.3 0.7,4.5" stroke="#7c2d42" stroke-width="1"/></svg>
    <section style="width: 34px; height: 1px; background-color: #dec5cc;"></section>
  </section>
  <section style="font-size: 10.5px; color: #9c6272; letter-spacing: 3px; margin-bottom: 6px; font-variant-numeric: tabular-nums; font-family: 'Songti SC', Georgia, serif;">${kicker}</section>
  <section style="font-size: 20px; font-weight: 600; color: #5c1d2e; letter-spacing: 1.8px; line-height: 1.48; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${cleanTitle}</section>
  <section style="width: 44px; height: 1px; background-color: #e6cfd5; margin: 12px auto 0;"></section>
</section>`;
    }
  },
  {
    id: 'h-atelier-obsidian-plate',
    name: '高定 · 暗夜画册鎏金铭牌',
    description: '哑光曜石深色展板 + 纤细香槟金眉线 + 象牙白宋体主标，美术馆画册质感',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    hasAutoNumber: true,
    hasCustomPrefix: true,
    defaultPrefix: '',
    previewHtml: `<div style="background-color:#161618;border:1px solid #2c2a26;padding:12px 15px;"><div style="display:flex;align-items:center;margin-bottom:6px;"><span style="display:inline-block;width:20px;height:1.5px;background-color:#c8a46b;margin-right:8px;"></span><span style="font-size:10.5px;color:#c8a46b;letter-spacing:2px;font-weight:600;font-variant-numeric:tabular-nums;font-family:Georgia,serif;">01</span></div><div style="font-size:15px;font-weight:600;color:#f4efe6;font-family:'Songti SC','Noto Serif SC',Georgia,serif;letter-spacing:1.2px;">经典工业设计的长期主义</div></div>`,
    render: (title, index = 1, options = {}) => {
      const prefix = String(options.prefix || '').trim();
      const num = String(index ?? 1).padStart(2, '0');
      const label = prefix ? `${prefix} ${num}` : num;
      const cleanTitle = String(title || '').trim();
      return `<section style="margin: 34px 0 22px; clear: both; box-sizing: border-box;" data-material="true">
  <section style="background-color: #161618; border: 1px solid #2c2a26; padding: 18px 22px; box-sizing: border-box; text-align: left;">
    <section style="display: flex; align-items: center; margin-bottom: 9px;">
      <section style="width: 24px; height: 1.5px; background-color: #c8a46b; margin-right: 10px; flex-shrink: 0;"></section>
      <section style="font-size: 11px; font-weight: 600; color: #c8a46b; letter-spacing: 2.2px; font-variant-numeric: tabular-nums; font-family: Georgia, 'Songti SC', serif;">${label}</section>
    </section>
    <section style="font-size: 20px; font-weight: 600; color: #f4efe6; letter-spacing: 1.4px; line-height: 1.46; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${cleanTitle}</section>
  </section>
</section>`;
    }
  }
];



// ── 引用金句模版（严格对应素材中心「金句/引用」）──
export const quoteTemplates = [
  {
    id: 'none',
    name: '默认主题引用样式',
    description: '使用当前主题预设的引用 CSS 渲染',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="padding: 8px 12px; background: #f1f5f9; border-left: 4px solid #3b82f6; font-size: 12px; color: #334155;">默认引用块预览</div>`,
    render: () => null
  },
  {
    id: 'q-135-big-quote',
    name: '经典大型对话双引号框',
    description: '对称双引号图标与柔和虚线卡片，单行多行皆工整',
    tag: '双引号金句',
    styleCategory: 'business',
    previewHtml: `<blockquote style="margin: 0; padding: 10px 12px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; color: #334155; font-size: 12px; line-height: 1.6;"><div style="display: flex; align-items: flex-start;"><span style="display: inline-block; flex-shrink: 0; margin-top: 3px; margin-right: 7px; line-height: 0;"><svg width="13" height="10" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M9.5 1.5C5.2 2.4 2.5 5.6 2.5 10.2V16.5H9.5V9.8H6.1C6.2 7.2 7.6 5.3 10.2 4.3L9.5 1.5ZM20.5 1.5C16.2 2.4 13.5 5.6 13.5 10.2V16.5H20.5V9.8H17.1C17.2 7.2 18.6 5.3 21.2 4.3L20.5 1.5Z" fill="#2563eb"/></svg></span><span style="flex: 1; min-width: 0;">能力增长并不是斜率不变的直线，而是呈现指数级上升的复利曲线。</span><span style="display: inline-block; flex-shrink: 0; align-self: flex-end; margin-bottom: 3px; margin-left: 7px; line-height: 0;"><svg width="13" height="10" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M14.5 16.5C18.8 15.6 21.5 12.4 21.5 7.8V1.5H14.5V8.2H17.9C17.8 10.8 16.4 12.7 13.8 13.7L14.5 16.5ZM3.5 16.5C7.8 15.6 10.5 12.4 10.5 7.8V1.5H3.5V8.2H6.9C6.8 10.8 5.4 12.7 2.8 13.7L3.5 16.5Z" fill="#60a5fa"/></svg></span></div></blockquote>`,
    render: (content) => `<blockquote style="margin: 20px 0; padding: 16px 20px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; color: #334155; font-size: 15px; line-height: 1.75; word-break: break-word; box-sizing: border-box;" data-material="true">
  <section style="display: flex; align-items: flex-start; box-sizing: border-box;">
    <span style="display: inline-block; flex-shrink: 0; margin-top: 5px; margin-right: 10px; line-height: 0;"><svg width="18" height="14" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M9.5 1.5C5.2 2.4 2.5 5.6 2.5 10.2V16.5H9.5V9.8H6.1C6.2 7.2 7.6 5.3 10.2 4.3L9.5 1.5ZM20.5 1.5C16.2 2.4 13.5 5.6 13.5 10.2V16.5H20.5V9.8H17.1C17.2 7.2 18.6 5.3 21.2 4.3L20.5 1.5Z" fill="#2563eb"/></svg></span>
    <section style="flex: 1; min-width: 0; color: #334155; font-size: 15px; line-height: 1.75; word-break: break-word;">${content}</section>
    <span style="display: inline-block; flex-shrink: 0; align-self: flex-end; margin-bottom: 5px; margin-left: 10px; line-height: 0;"><svg width="18" height="14" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M14.5 16.5C18.8 15.6 21.5 12.4 21.5 7.8V1.5H14.5V8.2H17.9C17.8 10.8 16.4 12.7 13.8 13.7L14.5 16.5ZM3.5 16.5C7.8 15.6 10.5 12.4 10.5 7.8V1.5H3.5V8.2H6.9C6.8 10.8 5.4 12.7 2.8 13.7L3.5 16.5Z" fill="#60a5fa"/></svg></span>
  </section>
</blockquote>`
  },
  {
    id: 'q-135-speech-bubble',
    name: '极简对话气泡金句框',
    description: '清透浅蓝卡片搭配底部对话小尖角，轻盈清晰',
    tag: '对话气泡',
    styleCategory: 'fresh',
    previewHtml: `<div style="text-align: left;"><div style="background: #f4f8ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 9px 12px; color: #1e3a8a; font-size: 12px; line-height: 1.6;">把时间投入在值得的事情上，把精力留给长期有复利的方向。</div><div style="padding-left: 18px; line-height: 0;"><svg width="14" height="8" viewBox="0 0 14 8" fill="none" style="display: block;"><path d="M1 0 L6.5 7 L13 0 Z" fill="rgba(59, 130, 246, 0.14)"/><path d="M1 0 L6.5 7 L13 0" stroke="rgba(59, 130, 246, 0.45)" stroke-width="1.2" stroke-linejoin="round"/></svg></div></div>`,
    render: (content) => `<section style="margin: 22px 0; box-sizing: border-box;" data-material="true">
  <section style="background: #f4f8ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 15px 19px; color: #1e3a8a; font-size: 14.5px; line-height: 1.8; word-break: break-word; box-sizing: border-box;">
    ${content}
  </section>
  <section style="padding-left: 24px; line-height: 0;">
    <svg width="16" height="9" viewBox="0 0 16 9" fill="none" style="display: block;"><path d="M1 0 L7.5 8 L15 0 Z" fill="rgba(59, 130, 246, 0.14)"/><path d="M1 0 L7.5 8 L15 0" stroke="rgba(59, 130, 246, 0.45)" stroke-width="1.2" stroke-linejoin="round"/></svg>
  </section>
</section>`
  },
  {
    id: 'q-135-paper-fold',
    name: '米白折角便签引用框',
    description: '温润米纸底色搭配右上折角纹理，适合随笔与摘录',
    tag: '便签风',
    styleCategory: 'fresh',
    previewHtml: `<div style="background: #fdfbf2; border: 1px solid #e8dfc5; border-radius: 6px; overflow: hidden; color: #451a03; font-size: 12px; line-height: 1.6;"><div style="display: flex; justify-content: space-between; align-items: flex-start;"><div style="padding: 9px 10px 9px 12px; flex: 1;">生活原本沉闷，但跑起来就有风。</div><svg width="18" height="18" viewBox="0 0 22 22" style="display: block; flex-shrink: 0;"><polygon points="0,0 22,22 0,22" fill="rgba(180, 140, 74, 0.34)"/><polygon points="0,0 22,0 22,22" fill="rgba(180, 140, 74, 0.14)"/></svg></div></div>`,
    render: (content) => `<blockquote style="margin: 22px 0; padding: 0; background: #fdfbf2; border: 1px solid #e8dfc5; border-radius: 8px; overflow: hidden; box-sizing: border-box;" data-material="true">
  <section style="display: flex; align-items: flex-start; justify-content: space-between;">
    <section style="flex: 1; min-width: 0; padding: 16px 14px 16px 20px; color: #451a03; font-size: 14.5px; line-height: 1.8; word-break: break-word;">${content}</section>
    <svg width="22" height="22" viewBox="0 0 22 22" style="display: block; flex-shrink: 0;"><polygon points="0,0 22,22 0,22" fill="rgba(180, 140, 74, 0.36)"/><polygon points="0,0 22,0 22,22" fill="rgba(180, 140, 74, 0.14)"/></svg>
  </section>
</blockquote>`
  },
  {
    id: 'q-gradient-bar',
    name: '渐变侧条优雅导读',
    description: '左侧钴蓝至深靛竖向渐变饰条，搭配素灰呼吸留白',
    tag: '推荐',
    styleCategory: 'business',
    previewHtml: `<div style="display: flex; align-items: stretch; background: #f8fafc; border-radius: 0 6px 6px 0; padding: 9px 12px 9px 0;"><div style="width: 3.5px; border-radius: 2px; background-color: #2563eb; background-image: linear-gradient(180deg, #2563eb 0%, #4f46e5 100%); flex-shrink: 0; margin-right: 10px;"></div><div style="color: #334155; font-size: 12px; line-height: 1.6;">真正的高手，都在用复利思维做长期决策。</div></div>`,
    render: (content) => `<blockquote style="margin: 22px 0; padding: 0; background: #f8fafc; border-radius: 0 8px 8px 0; box-sizing: border-box;" data-material="true">
  <section style="display: flex; align-items: stretch; box-sizing: border-box;">
    <section style="width: 4px; flex-shrink: 0; border-radius: 2px; background-color: #2563eb; background-image: linear-gradient(180deg, #2563eb 0%, #4f46e5 100%);"></section>
    <section style="flex: 1; min-width: 0; padding: 14px 18px; color: #334155; font-size: 14.5px; line-height: 1.8; word-break: break-word;">${content}</section>
  </section>
</blockquote>`
  },
  {
    id: 'q-dark-slate',
    name: '深炭极简黑金修饰框',
    description: '深炭纸面质感搭配顶部 28px 琥珀金细标，克制凝练',
    tag: '高级感',
    styleCategory: 'tech',
    previewHtml: `<div style="background: #111827; border: 1px solid #334155; border-radius: 6px; padding: 10px 12px; color: #f1f5f9; font-size: 12px; line-height: 1.6;"><div style="width: 24px; height: 2px; background: #d97706; margin-bottom: 6px;"></div><div>不要为了设计而设计，在交付与可维护之间寻找平衡。</div></div>`,
    render: (content) => `<blockquote style="margin: 22px 0; padding: 18px 22px; background: #111827; border: 1px solid #334155; border-radius: 8px; color: #f1f5f9; font-size: 14.5px; line-height: 1.8; word-break: break-word; box-sizing: border-box;" data-material="true">
  <section style="width: 28px; height: 2px; background: #d97706; margin-bottom: 10px;"></section>
  <section style="color: #f1f5f9; font-size: 14.5px; line-height: 1.8; word-break: break-word;">${content}</section>
</blockquote>`
  },
  {
    id: 'q-terminal-log',
    name: '终端单色极客引用框',
    description: '深炭单色终端边框 + 极简提示符，专注技术观点摘录',
    tag: '极客终端',
    styleCategory: 'tech',
    previewHtml: `<div style="background: #0f172a; border-radius: 6px; overflow: hidden; border: 1px solid #334155;"><div style="display: flex; align-items: center; padding: 5px 9px; background: #1e293b; border-bottom: 1px solid #334155;"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" style="display: block; margin-right: 6px; flex-shrink: 0;"><path d="M2 2.5 L6.5 6 L2 9.5" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="7" y1="9.5" x2="10.5" y2="9.5" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/></svg><span style="color: #94a3b8; font-size: 9.5px; font-family: monospace; letter-spacing: 0.6px;">NOTE.LOG</span></div><div style="padding: 8px 10px; font-family: monospace; font-size: 11px; color: #e2e8f0; line-height: 1.6;">软件工程的本质，是在变化中建立清晰的抽象边界。</div></div>`,
    render: (content) => `<section style="margin: 24px 0; background: #0f172a; border-radius: 8px; overflow: hidden; border: 1px solid #334155; box-sizing: border-box;" data-material="true">
  <section style="display: flex; align-items: center; padding: 8px 14px; background: #1e293b; border-bottom: 1px solid #334155;">
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="display: block; margin-right: 8px; flex-shrink: 0;"><path d="M2 2.5 L6.5 6 L2 9.5" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="7" y1="9.5" x2="10.5" y2="9.5" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/></svg>
    <span style="color: #94a3b8; font-size: 11px; font-family: 'JetBrains Mono', Consolas, monospace; letter-spacing: 0.8px;">NOTE.LOG</span>
  </section>
  <section style="padding: 16px 20px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 13.5px; line-height: 1.75; color: #e2e8f0; word-break: break-word;">
    ${content}
  </section>
</section>`
  },
  {
    id: 'q-ancient-scroll',
    name: '古风典籍·宣纸朱砂古卷引用',
    description: '宣纸米黄底色 + 虚线内框 + 朱砂细印点缀，典雅书卷风',
    tag: '古风宣纸',
    styleCategory: 'guofeng',
    previewHtml: `<div style="background: #faf7f0; border: 1.5px solid #dfd3bf; border-radius: 4px; padding: 8px 10px; text-align: center;"><div style="border: 1px dashed #c8b89f; padding: 6px 8px;"><p style="font-family: serif; font-size: 11px; color: #451a03; margin: 0;">“博学之，审问之，慎思之，明辨之，笃行之。”</p><div style="font-size: 10px; color: #b91c1c; margin-top: 4px;">❖</div></div></div>`,
    render: (content) => `<section style="margin: 24px 0; padding: 18px 20px; background: #faf7f0; border: 1.5px solid #dfd3bf; border-radius: 6px; box-sizing: border-box;" data-material="true">
  <section style="border: 1px dashed #c8b89f; padding: 16px 20px; text-align: center;">
    <p style="font-family: 'Songti SC', 'Source Han Serif SC', serif; font-size: 15.5px; line-height: 1.9; color: #451a03; margin: 0; letter-spacing: 1px; font-weight: 500; word-break: break-word;">
      “${content}”
    </p>
    <section style="margin-top: 10px; font-size: 11px; color: #b91c1c; line-height: 1;">❖</section>
  </section>
</section>`
  },
  {
    id: 'q-magazine-bigquote',
    name: '大刊双引号·社论观点金句',
    description: '左上角优雅大双引号 + 墨黑左饰线 + 社论排印留白',
    tag: '大刊金句',
    styleCategory: 'minimal',
    previewHtml: `<blockquote style="margin: 0; padding: 10px 14px; background: #f8fafc; border-left: 3px solid #0f172a; border-radius: 0 6px 6px 0;"><div style="line-height: 1; margin-bottom: 3px;"><svg width="22" height="16" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M9.5 1.5C5.2 2.4 2.5 5.6 2.5 10.2V16.5H9.5V9.8H6.1C6.2 7.2 7.6 5.3 10.2 4.3L9.5 1.5ZM20.5 1.5C16.2 2.4 13.5 5.6 13.5 10.2V16.5H20.5V9.8H17.1C17.2 7.2 18.6 5.3 21.2 4.3L20.5 1.5Z" fill="#cbd5e1"/></svg></div><p style="margin: 0; font-size: 11.5px; font-weight: 600; line-height: 1.6; color: #1e293b;">真正优秀的设计不是把所有东西堆砌完整，而是直到没有多余的东西可以拿走。</p></blockquote>`,
    render: (content) => `<section style="margin: 26px 0; padding: 18px 24px 20px; background: #f8fafc; border-left: 3.5px solid #0f172a; border-radius: 0 8px 8px 0; box-sizing: border-box;" data-material="true">
  <section style="line-height: 1; margin-bottom: 6px;">
    <svg width="28" height="20" viewBox="0 0 24 18" fill="none" style="display: block;"><path d="M9.5 1.5C5.2 2.4 2.5 5.6 2.5 10.2V16.5H9.5V9.8H6.1C6.2 7.2 7.6 5.3 10.2 4.3L9.5 1.5ZM20.5 1.5C16.2 2.4 13.5 5.6 13.5 10.2V16.5H20.5V9.8H17.1C17.2 7.2 18.6 5.3 21.2 4.3L20.5 1.5Z" fill="#cbd5e1"/></svg>
  </section>
  <p style="margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', serif; font-size: 15.5px; font-weight: 600; line-height: 1.8; color: #1e293b; word-break: break-word;">
    ${content}
  </p>
</section>`
  },
  {
    id: 'q-highlighter-marker',
    name: '手账胶带·柔光马克笔金句',
    description: '顶部半透和纸胶带 + 象牙纸卡 + 柔和暖金底衬划线',
    tag: '荧光涂抹',
    styleCategory: 'fresh',
    previewHtml: `<div style="background: #fffdf7; border: 1px solid #f0e4c2; border-radius: 6px; padding: 8px 12px 10px;"><div style="text-align: center; line-height: 1; margin-bottom: 6px;"><svg width="46" height="11" viewBox="0 0 68 18" style="display: inline-block; vertical-align: top;"><g transform="rotate(-1.5 34 9)"><rect x="2" y="2" width="64" height="14" rx="2" fill="#f5d061" fill-opacity="0.58"/></g></svg></div><p style="margin: 0; font-size: 11.5px; line-height: 1.6; color: #451a03; font-weight: 600;"><span style="background-image: linear-gradient(180deg, transparent 62%, rgba(253, 224, 71, 0.38) 62%); padding: 0 3px;">保持对未知的好奇，把每一次挑战当成认知的升级。</span></p></div>`,
    render: (content) => `<section style="margin: 26px 0; box-sizing: border-box;" data-material="true">
  <section style="text-align: center; line-height: 0; margin-bottom: 0;">
    <svg width="68" height="13" viewBox="0 0 72 14" style="display: inline-block; vertical-align: bottom;"><g transform="rotate(-1.5 36 7)"><rect x="2" y="1" width="68" height="12" rx="2" fill="#f5d061" fill-opacity="0.62"/></g></svg>
  </section>
  <section style="padding: 18px 22px; background: #fffdf7; border: 1px solid #f0e4c2; border-radius: 6px; box-sizing: border-box;">
    <p style="margin: 0; font-size: 15px; line-height: 1.85; color: #451a03; font-weight: 600; word-break: break-word;">
      <span style="background-image: linear-gradient(180deg, transparent 62%, rgba(253, 224, 71, 0.38) 62%); padding: 0 3px;">${content}</span>
    </p>
  </section>
</section>`
  },
  // ── 高定大刊 · 金句/引用新批次（五大设计流派）──
  {
    id: 'q-atelier-museum-pull',
    name: '高定 · 纽约客大引号拉引',
    description: '无底色无边框的纯粹大刊拉引，雕塑感古铜大引号 + 舒朗宋体正文',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    previewHtml: `<div style="padding:6px 4px;"><svg width="22" height="16" viewBox="0 0 28 22" fill="none" style="display:block;margin-bottom:7px;"><path d="M11.2 0.8C5.4 3.4 1.6 8.2 1.6 14.3C1.6 18.4 4.3 21.1 7.6 21.1C10.8 21.1 13.1 18.8 13.1 15.8C13.1 12.9 10.9 10.8 8.1 10.8C7.2 10.8 6.5 11 6 11.2C6.5 7.9 8.7 5.1 12.2 3.3L11.2 0.8ZM25.4 0.8C19.6 3.4 15.8 8.2 15.8 14.3C15.8 18.4 18.5 21.1 21.8 21.1C25 21.1 27.3 18.8 27.3 15.8C27.3 12.9 25.1 10.8 22.3 10.8C21.4 10.8 20.7 11 20.2 11.2C20.7 7.9 22.9 5.1 26.4 3.3L25.4 0.8Z" fill="#9a7248" fill-opacity="0.72"/></svg><div style="font-family:'Songti SC',Georgia,serif;font-size:13.5px;line-height:1.9;color:#181512;">真正的秩序不在于堆砌元素，而在于留出足以呼吸的空白。</div></div>`,
    render: (content) => `<section style="margin: 30px 0; padding: 6px 10px 10px; background-color: transparent; box-sizing: border-box;" data-material="true">
  <svg width="28" height="20" viewBox="0 0 28 22" fill="none" style="display: block; margin-bottom: 10px;"><path d="M11.2 0.8C5.4 3.4 1.6 8.2 1.6 14.3C1.6 18.4 4.3 21.1 7.6 21.1C10.8 21.1 13.1 18.8 13.1 15.8C13.1 12.9 10.9 10.8 8.1 10.8C7.2 10.8 6.5 11 6 11.2C6.5 7.9 8.7 5.1 12.2 3.3L11.2 0.8ZM25.4 0.8C19.6 3.4 15.8 8.2 15.8 14.3C15.8 18.4 18.5 21.1 21.8 21.1C25 21.1 27.3 18.8 27.3 15.8C27.3 12.9 25.1 10.8 22.3 10.8C21.4 10.8 20.7 11 20.2 11.2C20.7 7.9 22.9 5.1 26.4 3.3L25.4 0.8Z" fill="#9a7248" fill-opacity="0.75"/></svg>
  <p style="margin: 0; font-size: 16.5px; line-height: 1.98; color: #181512; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; letter-spacing: 0.6px; word-break: break-word;">${content}</p>
  <section style="width: 36px; height: 1px; background-color: #9a7248; margin-top: 14px;"></section>
</section>`
  },
  {
    id: 'q-atelier-folio-epigraph',
    name: '高定 · 法式画报扉页题记',
    description: '淡绯丝绸纸面 + 极细短横线居中收口 + 舒朗衬线题记，巴黎书册韵味',
    tag: '法式画报',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#faf6f7;border:1px solid #ecdcdf;border-radius:6px;padding:13px 15px;text-align:center;"><div style="width:24px;height:1px;background-color:#b88693;margin:0 auto 9px;"></div><div style="font-size:12.5px;line-height:1.9;color:#4c2430;font-family:'Songti SC',Georgia,serif;">慢下来，才能听见材料与时间对话的声音。</div><div style="width:24px;height:1px;background-color:#b88693;margin:9px auto 0;"></div></div>`,
    render: (content) => `<section style="margin: 28px 0; padding: 24px 28px; background-color: #faf6f7; border: 1px solid #ecdcdf; border-radius: 6px; text-align: center; box-sizing: border-box;" data-material="true">
  <section style="width: 28px; height: 1px; background-color: #b88693; margin: 0 auto 14px;"></section>
  <p style="margin: 0; font-size: 15.5px; line-height: 2; color: #4c2430; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; letter-spacing: 0.8px; word-break: break-word;">${content}</p>
  <section style="width: 28px; height: 1px; background-color: #b88693; margin: 14px auto 0;"></section>
</section>`
  },
  {
    id: 'q-atelier-margin-note',
    name: '高定 · 瑞士建筑展签引用',
    description: '墨黑顶线与浅灰底线夹排 + 克莱因蓝左侧标尺，纯粹国际主义建筑书版式',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    previewHtml: `<div style="border-top:1px solid #111111;border-bottom:1px solid #d4d4d8;border-left:3px solid #0047ab;padding:11px 14px;background-color:#ffffff;"><div style="font-size:12.5px;line-height:1.82;color:#111111;font-weight:500;">结构先于装饰，比例先于配色，克制本身就是力量。</div></div>`,
    render: (content) => `<section style="margin: 26px 0; padding: 16px 20px; background-color: #ffffff; border-top: 1px solid #111111; border-bottom: 1px solid #d4d4d8; border-left: 3px solid #0047ab; box-sizing: border-box;" data-material="true">
  <p style="margin: 0; font-size: 15px; line-height: 1.88; color: #111111; font-weight: 500; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif; word-break: break-word;">${content}</p>
</section>`
  },
  {
    id: 'q-atelier-cinnabar-scroll',
    name: '高定 · 暗夜画册鎏金引文',
    description: '哑光曜石黑卡片 + 香槟金细左线 + 象牙白宋体引文，沉静深邃的画册内页',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#161618;border:1px solid #2c2a26;border-left:2px solid #c8a46b;padding:12px 15px;"><div style="font-family:'Songti SC',serif;font-size:12.5px;line-height:1.88;color:#ece6dc;">文以载道，版以养心，留白与明暗自有分寸。</div></div>`,
    render: (content) => `<section style="margin: 28px 0; padding: 20px 24px; background-color: #161618; border: 1px solid #2c2a26; border-left: 2px solid #c8a46b; box-sizing: border-box;" data-material="true">
  <p style="margin: 0; font-size: 15.5px; line-height: 1.98; color: #ece6dc; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; letter-spacing: 0.6px; word-break: break-word;">${content}</p>
</section>`
  }
];

// ── 提示卡片模版（对应素材中心「提示/卡片」）──
export const calloutTemplates = [
  {
    id: 'none',
    name: '默认主题提示卡片',
    description: '使用当前主题预设的语义提示卡片样式渲染',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="background: #ffffff; border-top: 2.5px solid #059669; border-right: 1px solid #dcece4; border-bottom: 1px solid #dcece4; border-left: 1px solid #dcece4; border-radius: 6px; overflow: hidden; font-size: 12px;"><div style="padding: 6px 10px; background: #f4faf7; border-bottom: 1px solid #e5f2ec; display: flex; align-items: center; font-weight: 700; color: #047857;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" style="margin-right: 5px; flex-shrink: 0;"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.3 1.2 2.1h4.6c.1-.8.5-1.6 1.2-2.1A6 6 0 0 0 12 3Z" stroke="#059669" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>默认主题提示卡</span></div><div style="padding: 8px 10px; color: #27272a; line-height: 1.55;">自动匹配当前语义色彩与正文字重。</div></div>`,
    render: () => null
  },
  {
    id: 'c-135-orange-fire',
    name: '暖橙焦点要点框',
    description: '顶部暖橙强调线 + 细线火焰徽标 + 深墨高可读正文',
    tag: '暖橙提示卡',
    tags: ['暖橙', '提示卡片', '干货'],
    styleCategory: 'business',
    previewHtml: `<div style="padding: 9px 12px; background: #fffaf5; border: 1px solid #fed7aa; border-top: 3px solid #ea580c; border-radius: 6px; font-size: 12px; color: #1e293b;"><div style="display: flex; align-items: center; font-weight: 700; color: #c2410c; margin-bottom: 3px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right: 5px; flex-shrink: 0;"><path d="M12 2c.5 4-2.5 6.5-2.5 10a4.5 4.5 0 0 0 9 0c0-3.2-2-5.2-3.5-7 0 2-1.2 3.2-2.2 3.2 1.2-2.2 1.2-4.2-.8-6.2Z" stroke="#ea580c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>核心干货</span></div><div style="color: #334155;">文末附完整可导出资料与实践清单。</div></div>`,
    render: (content, titleText) => `<section style="margin: 22px 0; padding: 16px 20px; background: #fffaf5; border: 1px solid #fed7aa; border-top: 3px solid #ea580c; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; margin-bottom: 8px;">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="margin-right: 7px; flex-shrink: 0; display: block;"><path d="M12 2c.5 4-2.5 6.5-2.5 10a4.5 4.5 0 0 0 9 0c0-3.2-2-5.2-3.5-7 0 2-1.2 3.2-2.2 3.2 1.2-2.2 1.2-4.2-.8-6.2Z" stroke="#ea580c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <strong style="font-size: 14.5px; font-weight: 800; color: #c2410c;">${titleText || '核心干货'}</strong>
  </section>
  <section style="font-size: 14px; color: #1e293b; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-135-keypoints-cards',
    name: '结构化要点摘要卡',
    description: '浅灰页眉分栏 + 纯白内容区，清晰承托多条核心结论',
    tag: '要点组合卡',
    tags: ['要点总结', '结构卡片', '卡片'],
    styleCategory: 'business',
    previewHtml: `<div style="border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; font-size: 11.5px; background: #ffffff;"><div style="background: #f1f5f9; padding: 6px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #0f172a; display: flex; align-items: center;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" style="margin-right: 5px; flex-shrink: 0;"><path d="M5 4h14v17l-7-4-7 4V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span>本章核心要点</span></div><div style="padding: 8px 10px; color: #334155; line-height: 1.55;">保持演进式架构，按业务体量稳步拆分。</div></div>`,
    render: (content, titleText) => `<section style="margin: 22px 0; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #ffffff; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="padding: 11px 18px; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; color: #0f172a;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="margin-right: 8px; flex-shrink: 0; display: block;"><path d="M5 4h14v17l-7-4-7 4V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
    <span style="font-size: 14px; font-weight: 800; color: #0f172a; word-break: break-word;">${titleText || '本章核心要点'}</span>
  </section>
  <section style="padding: 15px 18px; color: #334155; font-size: 14px; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-notion-info',
    name: '素净轻卡·钴蓝信息框',
    description: '轻透浅蓝底色 + 细线眉题分隔 + 深墨可读正文',
    tag: '极简彩卡',
    tags: ['Notion', 'Info', '信息', '提示', '蓝调'],
    styleCategory: 'business',
    previewHtml: `<div style="background:#f6f9fe;border:1px solid #dce6f7;border-radius:8px;padding:10px 12px;font-size:12px;"><div style="display:flex;align-items:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #e4ecf8;font-weight:700;color:#1e40af;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><circle cx="12" cy="12" r="9" stroke="#2563eb" stroke-width="1.8"/><path d="M12 11v5M12 8h.01" stroke="#2563eb" stroke-width="2" stroke-linecap="round"/></svg><span>信息提示</span></div><div style="color:#27272a;font-size:11.5px;line-height:1.55;">系统默认在每周一凌晨自动归档。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 14px 18px; background: #f6f9fe; border: 1px solid #dce6f7; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px solid #e4ecf8;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0; margin-right: 8px;"><circle cx="12" cy="12" r="9" stroke="#2563eb" stroke-width="1.8"/><path d="M12 11v5M12 8h.01" stroke="#2563eb" stroke-width="2" stroke-linecap="round"/></svg>
    <strong style="font-size: 13.5px; font-weight: 700; color: #1e40af;">${titleText || '信息提示'}</strong>
  </section>
  <section style="font-size: 14px; color: #27272a; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-notion-tip',
    name: '素净轻卡·青松技巧框',
    description: '轻透青绿底色 + 细线眉题分隔 + 高对比实操正文',
    tag: '极简彩卡',
    tags: ['Notion', 'Tip', '技巧', '小贴士', '绿色'],
    styleCategory: 'fresh',
    previewHtml: `<div style="background:#f5fbf8;border:1px solid #d9ece3;border-radius:8px;padding:10px 12px;font-size:12px;"><div style="display:flex;align-items:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #e3f1ea;font-weight:700;color:#047857;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.3 1.2 2.1h4.6c.1-.8.5-1.6 1.2-2.1A6 6 0 0 0 12 3Z" stroke="#059669" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>实用技巧</span></div><div style="color:#27272a;font-size:11.5px;line-height:1.55;">使用快捷键 Cmd + K 快速调出面板。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 14px 18px; background: #f5fbf8; border: 1px solid #d9ece3; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px solid #e3f1ea;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0; margin-right: 8px;"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.3 1.2 2.1h4.6c.1-.8.5-1.6 1.2-2.1A6 6 0 0 0 12 3Z" stroke="#059669" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <strong style="font-size: 13.5px; font-weight: 700; color: #047857;">${titleText || '实用技巧'}</strong>
  </section>
  <section style="font-size: 14px; color: #27272a; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-notion-warning',
    name: '素净轻卡·琥珀注意框',
    description: '温润象牙底色 + 细线眉题分隔 + 清晰注意事项',
    tag: '极简彩卡',
    tags: ['Notion', 'Warning', '警告', '避坑', '橙色'],
    styleCategory: 'business',
    previewHtml: `<div style="background:#fdfaf2;border:1px solid #efe2c8;border-radius:8px;padding:10px 12px;font-size:12px;"><div style="display:flex;align-items:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #f4ebd8;font-weight:700;color:#b45309;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M12 4 3 20h18L12 4Z" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="#d97706" stroke-width="2" stroke-linecap="round"/></svg><span>注意事项</span></div><div style="color:#27272a;font-size:11.5px;line-height:1.55;">修改生产配置前务必先完成演练。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 14px 18px; background: #fdfaf2; border: 1px solid #efe2c8; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px solid #f4ebd8;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0; margin-right: 8px;"><path d="M12 4 3 20h18L12 4Z" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="#d97706" stroke-width="2" stroke-linecap="round"/></svg>
    <strong style="font-size: 13.5px; font-weight: 700; color: #b45309;">${titleText || '注意事项'}</strong>
  </section>
  <section style="font-size: 14px; color: #27272a; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-notion-danger',
    name: '素净轻卡·朱红警示框',
    description: '淡绯红底色 + 细线眉题分隔 + 边界警示正文',
    tag: '极简彩卡',
    tags: ['Notion', 'Danger', '危险', '红线', '禁止'],
    styleCategory: 'minimal',
    previewHtml: `<div style="background:#fdf6f6;border:1px solid #f2dada;border-radius:8px;padding:10px 12px;font-size:12px;"><div style="display:flex;align-items:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #f6e4e4;font-weight:700;color:#b91c1c;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M12 3 4 6.5v5.5c0 4.6 3.4 8.2 8 9.5 4.6-1.3 8-4.9 8-9.5V6.5L12 3Z" stroke="#dc2626" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9v4M12 16h.01" stroke="#dc2626" stroke-width="2" stroke-linecap="round"/></svg><span>风险提示</span></div><div style="color:#27272a;font-size:11.5px;line-height:1.55;">严禁在代码库中硬编码生产密钥。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 14px 18px; background: #fdf6f6; border: 1px solid #f2dada; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; padding-bottom: 8px; margin-bottom: 10px; border-bottom: 1px solid #f6e4e4;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0; margin-right: 8px;"><path d="M12 3 4 6.5v5.5c0 4.6 3.4 8.2 8 9.5 4.6-1.3 8-4.9 8-9.5V6.5L12 3Z" stroke="#dc2626" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9v4M12 16h.01" stroke="#dc2626" stroke-width="2" stroke-linecap="round"/></svg>
    <strong style="font-size: 13.5px; font-weight: 700; color: #b91c1c;">${titleText || '风险提示'}</strong>
  </section>
  <section style="font-size: 14px; color: #27272a; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-folded-memo',
    name: '立体·右上折角便签贴',
    description: '右上角立体折角 + 温润奶油底色 + 细线笔记图标',
    tag: '立体便签',
    tags: ['便签', '折角', '手账', '卡片'],
    styleCategory: 'fresh',
    previewHtml: `<div style="background:#fefce8;border-radius:8px 3px 8px 8px;border:1px solid #fde68a;overflow:hidden;"><div style="display:flex;justify-content:space-between;align-items:flex-start;padding-left:12px;"><span style="font-size:12px;font-weight:700;color:#854d0e;padding-top:9px;display:inline-flex;align-items:center;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" style="margin-right:5px;flex-shrink:0;"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke="#a16207" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>备忘速记</span><svg width="20" height="20" viewBox="0 0 24 24" style="display:block;flex-shrink:0;"><polygon points="0,0 24,24 0,24" fill="#f5d061"/><polygon points="0,0 24,0 24,24" fill="#fef3c7"/></svg></div><div style="padding:4px 12px 10px;font-size:11.5px;color:#713f12;line-height:1.55;">记得在文章结尾附上互动问题，提升读者留言率。</div></div>`,
    render: (content, titleText) => `<section style="margin: 22px 0; padding: 0; background: #fefce8; border-radius: 8px 4px 8px 8px; border: 1px solid #fde68a; box-sizing: border-box; overflow: hidden;" data-material="true" data-tag="callout">
  <section style="display: flex; justify-content: space-between; align-items: flex-start; padding-left: 20px;">
    <section style="display: flex; align-items: center; padding-top: 15px; padding-right: 12px;">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="margin-right: 7px; flex-shrink: 0; display: block;"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke="#a16207" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span style="font-size: 14px; font-weight: 700; color: #854d0e;">${titleText || '备忘速记'}</span>
    </section>
    <svg width="24" height="24" viewBox="0 0 24 24" style="flex-shrink: 0; display: block;"><polygon points="0,0 24,24 0,24" fill="#f5d061"/><polygon points="0,0 24,0 24,24" fill="#fef3c7"/></svg>
  </section>
  <section style="padding: 8px 20px 18px 20px; font-size: 14px; color: #5c3a0a; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-metric-kpi-card',
    name: '核心指标·成果数据看板卡',
    description: '3 列等宽数字指标卡，克制清晰呈现关键增长结论',
    tag: '数据看板',
    tags: ['数据', '看板', '指标', 'KPI', '增长'],
    styleCategory: 'business',
    previewHtml: `<div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;display:flex;text-align:center;"><div style="flex:1;padding:6px;margin-right:6px;background:#fff;border-radius:6px;border:1px solid #e2e8f0;"><div style="font-size:10px;color:#64748b;">累计阅读</div><div style="font-size:14px;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums;">120W+</div></div><div style="flex:1;padding:6px;margin-right:6px;background:#fff;border-radius:6px;border:1px solid #e2e8f0;"><div style="font-size:10px;color:#64748b;">平均耗时</div><div style="font-size:14px;font-weight:800;color:#1d4ed8;font-variant-numeric:tabular-nums;">3.2s</div></div><div style="flex:1;padding:6px;background:#fff;border-radius:6px;border:1px solid #e2e8f0;"><div style="font-size:10px;color:#64748b;">完读率</div><div style="font-size:14px;font-weight:800;color:#047857;font-variant-numeric:tabular-nums;">94.8%</div></div></div>`,
    render: (content, titleText) => `<section style="margin: 22px 0; padding: 16px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-top: 2.5px solid #0f172a; border-radius: 0 0 8px 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 10px; letter-spacing: 0.3px;">${titleText || '核心数据与结论'}</section>
  <section style="padding: 12px 15px; background: #ffffff; border-radius: 6px; border: 1px solid #e2e8f0; font-size: 14px; color: #334155; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-note-blue',
    name: '极简白底·蓝标提示卡',
    description: '留白纯白卡片 + 细框线 + 钴蓝方标眉题，清爽不厚重',
    tag: '提示',
    tags: ['提示卡片', '蓝色', 'Note'],
    styleCategory: 'business',
    previewHtml: `<div style="padding: 9px 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12px; color: #334155;"><div style="display: flex; align-items: center; font-weight: 700; color: #1d4ed8; margin-bottom: 3px;"><svg width="7" height="7" viewBox="0 0 7 7" style="margin-right: 6px; flex-shrink: 0;"><rect width="7" height="7" rx="1.5" fill="#1d4ed8"/></svg><span>温馨提示</span></div><div>尽量把重复性任务沉淀为标准 SOP。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 15px 18px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; margin-bottom: 6px;">
    <svg width="8" height="8" viewBox="0 0 8 8" style="margin-right: 8px; flex-shrink: 0; display: block;"><rect width="8" height="8" rx="1.5" fill="#1d4ed8"/></svg>
    <strong style="font-size: 14px; font-weight: 700; color: #1d4ed8;">${titleText || '温馨提示'}</strong>
  </section>
  <section style="font-size: 14px; color: #334155; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-warning-red',
    name: '极简白底·红标警示卡',
    description: '纯白素面细框卡片 + 朱红方标眉题，克制醒目',
    tag: '警告',
    tags: ['警告卡片', '红色', 'Warning'],
    styleCategory: 'minimal',
    previewHtml: `<div style="padding: 9px 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12px; color: #334155;"><div style="display: flex; align-items: center; font-weight: 700; color: #dc2626; margin-bottom: 3px;"><svg width="7" height="7" viewBox="0 0 7 7" style="margin-right: 6px; flex-shrink: 0;"><rect width="7" height="7" rx="1.5" fill="#dc2626"/></svg><span>注意事项</span></div><div>切勿在主线程执行耗时阻塞操作。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 15px 18px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; margin-bottom: 6px;">
    <svg width="8" height="8" viewBox="0 0 8 8" style="margin-right: 8px; flex-shrink: 0; display: block;"><rect width="8" height="8" rx="1.5" fill="#dc2626"/></svg>
    <strong style="font-size: 14px; font-weight: 700; color: #dc2626;">${titleText || '注意事项'}</strong>
  </section>
  <section style="font-size: 14px; color: #334155; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-success-green',
    name: '极简白底·绿标推荐卡',
    description: '纯白素面细框卡片 + 松绿方标眉题，用于最佳实践说明',
    tag: '推荐',
    tags: ['成功卡片', '绿色', 'Success'],
    styleCategory: 'fresh',
    previewHtml: `<div style="padding: 9px 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12px; color: #334155;"><div style="display: flex; align-items: center; font-weight: 700; color: #059669; margin-bottom: 3px;"><svg width="7" height="7" viewBox="0 0 7 7" style="margin-right: 6px; flex-shrink: 0;"><rect width="7" height="7" rx="1.5" fill="#059669"/></svg><span>推荐方案</span></div><div>推荐采用同城双活 + 异地多活部署架构。</div></div>`,
    render: (content, titleText) => `<section style="margin: 20px 0; padding: 15px 18px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; margin-bottom: 6px;">
    <svg width="8" height="8" viewBox="0 0 8 8" style="margin-right: 8px; flex-shrink: 0; display: block;"><rect width="8" height="8" rx="1.5" fill="#059669"/></svg>
    <strong style="font-size: 14px; font-weight: 700; color: #059669;">${titleText || '推荐方案'}</strong>
  </section>
  <section style="font-size: 14px; color: #334155; line-height: 1.75; word-break: break-word;">${content}</section>
</section>`
  },
  // ── 高定大刊 · 提示/卡片新批次（五大设计流派）──
  {
    id: 'c-atelier-curatorial-note',
    name: '高定 · 瑞士网格简报卡',
    description: '2px 墨黑顶线 + 克莱因蓝几何锚点 + 纯净留白，克制理性的瑞士建筑简报',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#ffffff;border-top:2px solid #111111;border-bottom:1px solid #d4d4d8;padding:10px 2px;"><div style="display:flex;align-items:center;margin-bottom:6px;"><span style="display:inline-block;width:7px;height:7px;background-color:#0047ab;margin-right:7px;"></span><span style="font-size:11.5px;font-weight:700;color:#111111;letter-spacing:1.2px;">核心简报</span></div><div style="font-size:12px;color:#27272a;line-height:1.78;">高质感版式以结构比例与留白取胜，而非花哨装饰堆砌。</div></div>`,
    render: (content, titleText) => `<section style="margin: 26px 0; background-color: #ffffff; border-top: 2px solid #111111; border-bottom: 1px solid #d4d4d8; padding: 16px 2px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="display: flex; align-items: center; margin-bottom: 10px;">
    <section style="width: 7px; height: 7px; background-color: #0047ab; margin-right: 9px; flex-shrink: 0;"></section>
    <section style="font-size: 12.5px; font-weight: 700; color: #111111; letter-spacing: 1.4px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;">${titleText || '核心简报'}</section>
  </section>
  <section style="font-size: 14.5px; color: #27272a; line-height: 1.88; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-atelier-key-takeaway',
    name: '高定 · 京都和纸手札卡',
    description: '暖和纸米白底面 + 苔青细轨收边 + 雅致印章「札」，清雅静谧的东方批注',
    tag: '京都茶室',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#f5f1e8;border-top:1px solid #c5beae;border-bottom:1px solid #c5beae;padding:11px 14px;"><div style="margin-bottom:6px;"><span style="display:inline-block;border:1px solid #355949;color:#355949;font-size:10.5px;font-weight:700;padding:1px 6px;font-family:'Songti SC',serif;letter-spacing:1.5px;">札 · 提要</span></div><div style="font-size:12px;color:#24312b;line-height:1.85;font-family:'Songti SC',serif;">留出纸面呼吸感，让关键论点在手机端自然浮现。</div></div>`,
    render: (content, titleText) => `<section style="margin: 26px 0; padding: 18px 20px; background-color: #f5f1e8; border-top: 1px solid #c5beae; border-bottom: 1px solid #c5beae; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="margin-bottom: 10px; line-height: 1;">
    <span style="display: inline-block; border: 1px solid #355949; color: #355949; font-size: 11.5px; font-weight: 700; letter-spacing: 2px; padding: 2px 8px; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', serif;">札 · ${titleText || '手记提要'}</span>
  </section>
  <section style="font-size: 14.5px; color: #24312b; line-height: 1.94; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-atelier-pine-colophon',
    name: '高定 · 法式画报注记卡',
    description: '淡绯瓷白底面 + 极细居中题头与短横线，克制温婉的巴黎画册注记',
    tag: '法式画报',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#fbf7f8;border:1px solid #ecdcdf;border-radius:6px;padding:11px 14px;"><div style="text-align:center;font-size:11px;font-weight:600;color:#5c1d2e;letter-spacing:2.4px;font-family:'Songti SC',serif;padding-bottom:7px;margin-bottom:8px;border-bottom:1px solid #efe0e4;">沙龙注记</div><div style="font-size:12px;color:#4a333a;line-height:1.84;font-family:'Songti SC',serif;">文中历史纪年与书影尺寸均依原版画册核校。</div></div>`,
    render: (content, titleText) => `<section style="margin: 26px 0; background-color: #fbf7f8; border: 1px solid #ecdcdf; border-radius: 6px; padding: 18px 22px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="text-align: center; font-size: 12px; font-weight: 600; color: #5c1d2e; letter-spacing: 2.6px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 1px solid #efe0e4; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', serif;">${titleText || '沙龙注记'}</section>
  <section style="font-size: 14.5px; color: #4a333a; line-height: 1.92; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${content}</section>
</section>`
  },
  {
    id: 'c-atelier-brass-brief',
    name: '高定 · 暗夜画册鎏金卡',
    description: '哑光曜石黑卡片 + 香槟金细顶轨与静谧题头 + 象牙白正文，典雅深邃',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#161618;border:1px solid #2c2a26;border-top:2px solid #c8a46b;padding:11px 14px;"><div style="font-size:11px;font-weight:600;letter-spacing:2.2px;color:#c8a46b;margin-bottom:7px;font-family:'Songti SC',serif;">关键观察</div><div style="font-size:12px;color:#e6e0d5;line-height:1.82;">真正的经典作品在材质与明暗对比上毫不妥协。</div></div>`,
    render: (content, titleText) => `<section style="margin: 26px 0; background-color: #161618; border: 1px solid #2c2a26; border-top: 2px solid #c8a46b; padding: 18px 22px; box-sizing: border-box;" data-material="true" data-tag="callout">
  <section style="font-size: 12px; font-weight: 600; color: #c8a46b; letter-spacing: 2.4px; margin-bottom: 11px; font-family: 'Songti SC', 'Noto Serif SC', Georgia, serif;">${titleText || '关键观察'}</section>
  <section style="font-size: 14.5px; color: #e6e0d5; line-height: 1.9; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${content}</section>
</section>`
  }
];

// ── 下划线/重点标记模版（Underlines / U / INS 文本修饰模版）──
// 甄选 135编辑器 / 壹伴 / 顶级公众号的高质感、低饱和、极简耐看排版设计
export const underlineTemplates = [
  {
    id: 'none',
    name: '默认原生下划线',
    shortName: '默认下划线',
    description: '使用当前主题预设的基础下划线样式',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<span style="text-decoration: underline; color: inherit; font-size: 13px;">默认下划线样式</span>`,
    render: () => null
  },
  {
    id: 'u-amber-cream',
    name: '暖阳米黄·柔和荧光马克笔',
    shortName: '暖阳米黄',
    description: '温润暖阳米黄微底衬，舒适耐看，重点标注推荐',
    tag: '暖阳微光',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 58%, rgba(254, 240, 138, 0.78) 58%); padding: 0 4px 1px; border-radius: 2px; font-weight: 600; color: inherit;">暖阳米黄划线</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 58%, rgba(254, 240, 138, 0.78) 58%); padding: 0 4px 1px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-sage-green',
    name: '鼠尾草绿·低饱和清新微衬',
    shortName: '鼠尾草绿',
    description: '低饱和鼠尾草浅绿微底衬，护眼清晰，适合科普干货',
    tag: '莫兰迪绿',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 58%, rgba(167, 243, 208, 0.78) 58%); padding: 0 4px 1px; border-radius: 2px; font-weight: 600; color: inherit;">鼠尾草绿划线</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 58%, rgba(167, 243, 208, 0.78) 58%); padding: 0 4px 1px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-morandi-blue',
    name: '雾霾灰蓝·极简双轨科技线',
    shortName: '雾霾灰蓝',
    description: '雾霾灰蓝双层细线，克制严谨，适合科技与职场文',
    tag: '极简双轨',
    styleCategory: 'tech',
    previewHtml: `<span style="border-bottom: 3px double #64748b; padding-bottom: 2px; color: inherit; font-weight: 600;">雾霾灰蓝双轨</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 3px double #64748b; padding-bottom: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-kraft-coffee',
    name: '复古暖咖·牛皮纸质感微衬',
    shortName: '复古暖咖',
    description: '牛皮纸暖咖底衬 + 雅致细线，人文阅读质感',
    tag: '复古暖咖',
    styleCategory: 'minimal',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 60%, rgba(245, 230, 211, 0.9) 60%); border-bottom: 1.5px solid #a87d51; padding: 0 4px 2px; border-radius: 2px; font-weight: 600; color: inherit;">复古暖咖微衬</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 60%, rgba(245, 230, 211, 0.9) 60%); border-bottom: 1.5px solid #a87d51; padding: 0 4px 2px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-slate-wavy',
    name: '低调炭灰·手绘波浪细线',
    shortName: '炭灰波浪',
    description: '低饱和炭灰手绘波浪线，轻盈克制，百搭耐看',
    tag: '手绘波浪',
    styleCategory: 'minimal',
    previewHtml: `<span style="background-image: linear-gradient(135deg, transparent 21%, rgba(71, 85, 105, 0.78) 26%, rgba(71, 85, 105, 0.78) 40%, transparent 45%), linear-gradient(45deg, transparent 55%, rgba(71, 85, 105, 0.78) 60%, rgba(71, 85, 105, 0.78) 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 6px; font-weight: 600; color: inherit;">炭灰手绘波浪</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(135deg, transparent 21%, rgba(71, 85, 105, 0.78) 26%, rgba(71, 85, 105, 0.78) 40%, transparent 45%), linear-gradient(45deg, transparent 55%, rgba(71, 85, 105, 0.78) 60%, rgba(71, 85, 105, 0.78) 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 6px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-apricot-wavy',
    name: '温润暖杏·柔和手绘波浪',
    shortName: '暖杏波浪',
    description: '暖杏橙黄波浪细线，温暖亲切，适合随笔与生活志',
    tag: '温润暖杏',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(135deg, transparent 21%, #ea580c 26%, #ea580c 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #ea580c 60%, #ea580c 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 6px; font-weight: 600; color: inherit;">暖杏手绘波浪</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(135deg, transparent 21%, #ea580c 26%, #ea580c 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #ea580c 60%, #ea580c 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 6px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-green-wavy',
    name: '松绿生机·大波浪细线',
    shortName: '松绿大波浪',
    description: '清润松绿大波浪细线，舒展自然，护眼不刺眼',
    tag: '松绿大波浪',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(135deg, transparent 21%, #059669 26%, #059669 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #059669 60%, #059669 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 10px 5px; padding-bottom: 7px; font-weight: 600; color: inherit;">松绿大波浪细线</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(135deg, transparent 21%, #059669 26%, #059669 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #059669 60%, #059669 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 10px 5px; padding-bottom: 7px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-green-wavy-regular',
    name: '清翠绿·波浪细线（不加粗）',
    shortName: '绿波浪常规',
    description: '清新绿色波浪下划线，保持正文常规字重不加粗',
    tag: '不加粗',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(135deg, transparent 21%, #10b981 26%, #10b981 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #10b981 60%, #10b981 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 5px; font-weight: 400; color: inherit;">绿色波浪常规字重</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(135deg, transparent 21%, #10b981 26%, #10b981 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #10b981 60%, #10b981 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 5px; color: inherit; font-weight: 400; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-editorial-minimal',
    name: '大刊社论·1.5px精致沉静底线',
    shortName: '大刊细线',
    description: '杂志社论风 1.5px 纯净炭黑细线，极简克制',
    tag: '杂志大刊',
    styleCategory: 'minimal',
    previewHtml: `<span style="border-bottom: 1.5px solid #1e293b; padding-bottom: 2px; font-weight: 700; color: inherit;">大刊社论底线</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 1.5px solid #1e293b; padding-bottom: 2px; color: inherit; font-weight: 700; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-notion-pill',
    name: '晨雾浅灰·极简底衬标',
    shortName: '浅灰底衬',
    description: '浅灰微底衬 + 纤细底边，结构清晰现代',
    tag: 'Notion风',
    styleCategory: 'minimal',
    previewHtml: `<span style="background-color: rgba(241, 245, 249, 0.95); border-bottom: 2px solid #cbd5e1; padding: 2px 6px 3px; border-radius: 4px; font-weight: 600; color: #1e293b;">极简浅灰底衬</span>`,
    render: (text) => `<span style="text-decoration: none; background-color: rgba(241, 245, 249, 0.95); border-bottom: 2px solid #cbd5e1; padding: 2px 6px 3px; border-radius: 4px; color: #1e293b; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-fine-dotted',
    name: '复古印品·细密微墨点阵线',
    shortName: '细密点阵',
    description: '1.5px 极细点阵墨印线，细腻克制，富有书籍质感',
    tag: '点阵印线',
    styleCategory: 'minimal',
    previewHtml: `<span style="border-bottom: 1.5px dotted #64748b; padding-bottom: 2px; font-weight: 600; color: inherit;">复古点阵印线</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 1.5px dotted #64748b; padding-bottom: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-indigo-silk',
    name: '沉香藏青·国风雅致宋韵细线',
    shortName: '藏青宋韵',
    description: '沉香藏青雅致细线 + 宋体加粗，古雅沉稳',
    tag: '国风雅致',
    styleCategory: 'guofeng',
    previewHtml: `<span style="border-bottom: 1.5px solid #1e3a8a; padding-bottom: 2px; font-family: serif; font-weight: 700; color: #1e3a8a;">沉香藏青宋韵</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 1.5px solid #1e3a8a; padding-bottom: 2px; color: #1e3a8a; font-weight: 700; font-family: 'Songti SC', SimSun, serif; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-terracotta-dash',
    name: '陶土赭石·手绘断点虚线',
    shortName: '陶土虚线',
    description: '1.5px 陶土暖赭断点虚线，大地色系，质朴温暖',
    tag: '陶土大地',
    styleCategory: 'minimal',
    previewHtml: `<span style="border-bottom: 1.5px dashed #b45309; padding-bottom: 2px; font-weight: 600; color: #92400e;">陶土手绘虚线</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 1.5px dashed #b45309; padding-bottom: 2px; color: #92400e; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-vintage-gold',
    name: '暖金香槟·鎏金细线微衬',
    shortName: '暖金香槟',
    description: '暖琥珀细底线 + 轻盈香槟微底晕，低调质感',
    tag: '黑金轻奢',
    styleCategory: 'business',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 74%, rgba(217, 119, 6, 0.18) 74%); border-bottom: 1.5px solid #b45309; padding: 0 3px 2px; border-radius: 2px; font-weight: 600; color: inherit;">暖金香槟细线</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 74%, rgba(217, 119, 6, 0.18) 74%); border-bottom: 1.5px solid #b45309; padding: 0 3px 2px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-ink-tint',
    name: '水墨微澜·极简渐变水墨底托',
    shortName: '水墨微澜',
    description: '水墨微渐变柔和底衬 + 沉青细底线，东方意境',
    tag: '水墨清透',
    styleCategory: 'guofeng',
    previewHtml: `<span style="background-image: linear-gradient(90deg, rgba(30, 41, 59, 0.08) 0%, rgba(30, 41, 59, 0.02) 100%); border-bottom: 1.5px solid #475569; padding: 2px 6px; border-radius: 2px; font-weight: 600; color: inherit;">水墨渐变微托</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(90deg, rgba(30, 41, 59, 0.08) 0%, rgba(30, 41, 59, 0.02) 100%); border-bottom: 1.5px solid #475569; padding: 2px 6px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-ice-mist',
    name: '极地冰雾·浅蓝半透微底衬',
    shortName: '极地冰雾',
    description: '清透海盐冰蓝微底衬，冷静清爽，识别清晰',
    tag: '冰雾浅蓝',
    styleCategory: 'tech',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 58%, rgba(147, 197, 253, 0.55) 58%); padding: 0 4px 1px; border-radius: 2px; font-weight: 600; color: inherit;">极地冰雾微衬</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 58%, rgba(147, 197, 253, 0.55) 58%); padding: 0 4px 1px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-blush-rose',
    name: '莫兰迪粉·温柔晚风浅底衬',
    shortName: '莫兰迪粉',
    description: '低饱和蔷薇灰粉微底衬，柔和清晰，适合生活随笔',
    tag: '莫兰迪粉',
    styleCategory: 'fresh',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 58%, rgba(244, 182, 200, 0.58) 58%); padding: 0 4px 1px; border-radius: 2px; font-weight: 600; color: inherit;">莫兰迪灰粉</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 58%, rgba(244, 182, 200, 0.58) 58%); padding: 0 4px 1px; border-radius: 2px; color: inherit; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  // ── 高定大刊 · 下划线新批次（五大设计流派）──
  {
    id: 'u-atelier-bronze-hairline',
    name: '高定 · 纽约客棕褐荧光衬底',
    shortName: '棕褐荧光',
    description: '暖棕纸感半截荧光底衬，模拟杂志精读彩笔划重点，克制温润',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    previewHtml: `<span style="background-image: linear-gradient(180deg, transparent 54%, rgba(196, 154, 92, 0.36) 54%); padding: 0 3px; color: #181512; font-weight: 600;">纽约客棕褐荧光衬底</span>`,
    render: (text) => `<span style="text-decoration: none; background-image: linear-gradient(180deg, transparent 54%, rgba(196, 154, 92, 0.36) 54%); padding: 0 3px; color: #181512; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-atelier-cinnabar-double',
    name: '高定 · 法式波尔多双轨线',
    shortName: '波尔多双线',
    description: '深波尔多酒红字色 + 3px 玫瑰金双轨底线，优雅古典且微信原生高还原',
    tag: '法式浪漫画报',
    styleCategory: 'atelier',
    previewHtml: `<span style="border-bottom: 3px double #b5687a; padding-bottom: 2px; color: #6d2136; font-weight: 600;">法式波尔多双轨线</span>`,
    render: (text) => `<span style="text-decoration: none; border-bottom: 3px double #b5687a; padding-bottom: 2px; color: #6d2136; font-weight: 600; display: inline;" data-tag="u" data-material="true">${text}</span>`
  },
  {
    id: 'u-atelier-prussian-wash',
    name: '高定 · 包豪斯克莱因蓝标块',
    shortName: '克莱因蓝块',
    description: '锐利 0px 克莱因蓝实心色块 + 纯白粗体文字，瑞士平面海报级重点强调',
    tag: '瑞士包豪斯',
    styleCategory: 'atelier',
    previewHtml: `<span style="background-color: #0047ab; color: #ffffff; padding: 1px 6px; font-weight: 700;">包豪斯克莱因蓝标块</span>`,
    render: (text) => `<span style="text-decoration: none; background-color: #0047ab; color: #ffffff; padding: 1px 6px; font-weight: 700; display: inline;" data-tag="u" data-material="true">${text}</span>`
  }
];

// ── 分割线模版 ──
export const dividerTemplates = [
  {
    id: 'none',
    name: '默认主题分割线',
    description: '使用当前主题预设的分割线样式',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="border-top: 1px solid #cbd5e1; margin: 8px 0;"></div>`,
    render: () => null
  },
  {
    id: 'd-135-scissors',
    name: '细线剪刀裁剪分割线',
    description: '单色细线剪刀图标 + 细密裁剪虚线，克制干练',
    tag: '剪刀裁剪线',
    styleCategory: 'minimal',
    previewHtml: `<div style="display: flex; align-items: center;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" style="margin-right: 6px; flex-shrink: 0;"><circle cx="6" cy="6" r="2.5" stroke="#64748b" stroke-width="1.8"/><circle cx="6" cy="18" r="2.5" stroke="#64748b" stroke-width="1.8"/><path d="M20 4 8.2 15.8M14.5 14.5 20 20M8.2 8.2 12 12" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/></svg><div style="flex: 1; border-top: 1.5px dashed #cbd5e1;"></div></div>`,
    render: () => `<section data-material="true" style="margin: 26px auto; display: flex; align-items: center; width: 100%; box-sizing: border-box; clear: both;">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="margin-right: 9px; flex-shrink: 0; display: block;"><circle cx="6" cy="6" r="2.5" stroke="#64748b" stroke-width="1.8"/><circle cx="6" cy="18" r="2.5" stroke="#64748b" stroke-width="1.8"/><path d="M20 4 8.2 15.8M14.5 14.5 20 20M8.2 8.2 12 12" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/></svg>
  <section style="flex: 1; height: 0; border-top: 1.5px dashed #cbd5e1; font-size: 0; line-height: 0;"></section>
</section>`
  },
  {
    id: 'd-scissors-coupon',
    name: '对称票券·双缺口裁切线',
    description: '左右半圆票券缺口 + 居中剪刀徽记 + 对称虚线轨道',
    tag: '虚线剪刀',
    styleCategory: 'minimal',
    previewHtml: `<div style="display: flex; align-items: center;"><svg width="7" height="14" viewBox="0 0 8 16" fill="none" style="flex-shrink:0;"><path d="M0 1 A7 7 0 0 1 0 15" stroke="#94a3b8" stroke-width="1.5" fill="none"/></svg><div style="flex:1;border-top:1.5px dashed #cbd5e1;margin:0 5px;"></div><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;"><circle cx="6" cy="6" r="2.5" stroke="#94a3b8" stroke-width="1.8"/><circle cx="6" cy="18" r="2.5" stroke="#94a3b8" stroke-width="1.8"/><path d="M20 4 8.2 15.8M14.5 14.5 20 20M8.2 8.2 12 12" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/></svg><div style="flex:1;border-top:1.5px dashed #cbd5e1;margin:0 5px;"></div><svg width="7" height="14" viewBox="0 0 8 16" fill="none" style="flex-shrink:0;"><path d="M8 1 A7 7 0 0 0 8 15" stroke="#94a3b8" stroke-width="1.5" fill="none"/></svg></div>`,
    render: () => `<section style="margin: 28px auto; width: 100%; display: flex; align-items: center; box-sizing: border-box; clear: both;" data-material="true">
  <svg width="9" height="16" viewBox="0 0 9 16" fill="none" style="display: block; flex-shrink: 0;"><path d="M0 1 A7 7 0 0 1 0 15" stroke="#94a3b8" stroke-width="1.4" fill="none"/></svg>
  <section style="flex: 1; height: 0; border-top: 1.5px dashed #cbd5e1; margin: 0 8px; font-size: 0; line-height: 0;"></section>
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0;"><circle cx="6" cy="6" r="2.5" stroke="#94a3b8" stroke-width="1.8"/><circle cx="6" cy="18" r="2.5" stroke="#94a3b8" stroke-width="1.8"/><path d="M20 4 8.2 15.8M14.5 14.5 20 20M8.2 8.2 12 12" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/></svg>
  <section style="flex: 1; height: 0; border-top: 1.5px dashed #cbd5e1; margin: 0 8px; font-size: 0; line-height: 0;"></section>
  <svg width="9" height="16" viewBox="0 0 9 16" fill="none" style="display: block; flex-shrink: 0;"><path d="M9 1 A7 7 0 0 0 9 15" stroke="#94a3b8" stroke-width="1.4" fill="none"/></svg>
</section>`
  },
  {
    id: 'd-135-double-wave',
    name: '暖琥珀·双重平行波浪线',
    description: '两条精细平行的暖琥珀波浪轨迹，舒缓优雅',
    tag: '浪漫浪花线',
    styleCategory: 'fresh',
    previewHtml: `<div style="text-align: center; line-height: 0;"><svg width="120" height="13" viewBox="0 0 160 16" fill="none" style="display: inline-block;"><path d="M2 5 Q 12 1, 22 5 T 42 5 T 62 5 T 82 5 T 102 5 T 122 5 T 142 5 T 158 5" stroke="#d97706" stroke-width="1.5" stroke-linecap="round"/><path d="M2 11 Q 12 7, 22 11 T 42 11 T 62 11 T 82 11 T 102 11 T 122 11 T 142 11 T 158 11" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round" stroke-opacity="0.7"/></svg></div>`,
    render: () => `<section data-material="true" style="text-align: center; margin: 28px auto; width: 100%; display: block; clear: both; line-height: 0;">
  <svg width="180" height="16" viewBox="0 0 180 16" fill="none" style="display: inline-block; margin: 0 auto; max-width: 100%;">
    <path d="M2 5 Q 12 1, 22 5 T 42 5 T 62 5 T 82 5 T 102 5 T 122 5 T 142 5 T 162 5 T 178 5" stroke="#d97706" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M2 11 Q 12 7, 22 11 T 42 11 T 62 11 T 82 11 T 102 11 T 122 11 T 142 11 T 162 11 T 178 11" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round" stroke-opacity="0.65"/>
  </svg>
</section>`
  },
  {
    id: 'd-sparkle-diamond',
    name: '星芒闪耀·双侧流光微光分割线',
    description: '两端淡出渐变细线 + 居中对称四芒星',
    tag: '星芒分割',
    styleCategory: 'minimal',
    previewHtml: `<div style="display: flex; align-items: center;"><div style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.55));"></div><svg width="34" height="10" viewBox="0 0 42 12" fill="none" style="margin: 0 8px; flex-shrink: 0;"><path d="M6 2 Q6 6 10 6 Q6 6 6 10 Q6 6 2 6 Q6 6 6 2 Z" fill="#94a3b8"/><path d="M21 0 Q21 6 27 6 Q21 6 21 12 Q21 6 15 6 Q21 6 21 0 Z" fill="#64748b"/><path d="M36 2 Q36 6 40 6 Q36 6 36 10 Q36 6 32 6 Q36 6 36 2 Z" fill="#94a3b8"/></svg><div style="flex: 1; height: 1px; background-image: linear-gradient(90deg, rgba(148, 163, 184, 0.55), transparent);"></div></div>`,
    render: () => `<section style="margin: 30px 0; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.55));"></section>
  <svg width="42" height="12" viewBox="0 0 42 12" fill="none" style="margin: 0 14px; flex-shrink: 0; display: block;"><path d="M6 2 Q6 6 10 6 Q6 6 6 10 Q6 6 2 6 Q6 6 6 2 Z" fill="#94a3b8"/><path d="M21 0 Q21 6 27 6 Q21 6 21 12 Q21 6 15 6 Q21 6 21 0 Z" fill="#64748b"/><path d="M36 2 Q36 6 40 6 Q36 6 36 10 Q36 6 32 6 Q36 6 36 2 Z" fill="#94a3b8"/></svg>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, rgba(148, 163, 184, 0.55), transparent);"></section>
</section>`
  },
  {
    id: 'd-dots',
    name: '三点几何居中分割线',
    description: '三枚克制递进的几何圆点，经典大刊分段符号',
    tag: '极简',
    styleCategory: 'minimal',
    previewHtml: `<div style="text-align: center; line-height: 0;"><svg width="44" height="8" viewBox="0 0 44 8" style="display: inline-block;"><circle cx="6" cy="4" r="2.2" fill="#94a3b8"/><circle cx="22" cy="4" r="2.6" fill="#475569"/><circle cx="38" cy="4" r="2.2" fill="#94a3b8"/></svg></div>`,
    render: () => `<section data-material="true" style="text-align: center; margin: 28px auto; width: 100%; clear: both; line-height: 0;">
  <svg width="48" height="8" viewBox="0 0 48 8" style="display: inline-block;"><circle cx="6" cy="4" r="2.2" fill="#94a3b8"/><circle cx="24" cy="4" r="2.8" fill="#475569"/><circle cx="42" cy="4" r="2.2" fill="#94a3b8"/></svg>
</section>`
  },
  {
    id: 'd-dashed-blue',
    name: '建筑青灰·端标虚线分割线',
    description: '浅蓝青灰细虚线 + 两端微竖标尺，严谨现代',
    tag: '蓝色',
    styleCategory: 'business',
    previewHtml: `<div style="display: flex; align-items: center;"><svg width="3" height="10" viewBox="0 0 3 10" style="flex-shrink:0;"><rect x="0.75" y="1" width="1.5" height="8" rx="0.75" fill="#60a5fa"/></svg><div style="flex: 1; border-top: 1.5px dashed #93c5fd; margin: 0 5px;"></div><svg width="3" height="10" viewBox="0 0 3 10" style="flex-shrink:0;"><rect x="0.75" y="1" width="1.5" height="8" rx="0.75" fill="#60a5fa"/></svg></div>`,
    render: () => `<section data-material="true" style="margin: 28px auto; width: 100%; display: flex; align-items: center; clear: both;">
  <svg width="3" height="10" viewBox="0 0 3 10" style="display: block; flex-shrink: 0;"><rect x="0.75" y="1" width="1.5" height="8" rx="0.75" fill="#60a5fa"/></svg>
  <section style="flex: 1; border-top: 1.5px dashed #93c5fd; height: 0; margin: 0 6px;"></section>
  <svg width="3" height="10" viewBox="0 0 3 10" style="display: block; flex-shrink: 0;"><rect x="0.75" y="1" width="1.5" height="8" rx="0.75" fill="#60a5fa"/></svg>
</section>`
  },
  {
    id: 'd-wave-marker-yellow',
    name: '暖金笔触·手绘单笔分隔线',
    description: '有机手绘马克笔单道微弧笔触，轻快利落',
    tag: '荧光波浪',
    styleCategory: 'fresh',
    previewHtml: `<div style="text-align: center; line-height: 0;"><svg width="96" height="10" viewBox="0 0 110 10" fill="none" style="display: inline-block;"><path d="M4 6.5 C 28 3.2, 74 2.5, 106 5.8" stroke="#f59e0b" stroke-width="3.2" stroke-linecap="round"/></svg></div>`,
    render: () => `<section style="margin: 28px auto; text-align: center; width: 100%; clear: both; line-height: 0;" data-material="true">
  <svg width="116" height="12" viewBox="0 0 116 12" fill="none" style="display: inline-block; max-width: 100%;">
    <path d="M4 7.5 C 30 3.2, 78 2.5, 112 6.5" stroke="#f59e0b" stroke-width="3.2" stroke-linecap="round"/>
  </svg>
</section>`
  },
  {
    id: 'd-cyber-neon-pulse',
    name: '极客精密·青蓝几何光轨线',
    description: '双侧渐变青蓝细轨 + 居中精密菱形刻度标，纯粹科技感',
    tag: '赛博极客',
    styleCategory: 'tech',
    previewHtml: `<div style="display:flex;align-items:center;"><div style="flex:1;height:1px;background-image:linear-gradient(90deg,transparent,#38bdf8);"></div><svg width="32" height="12" viewBox="0 0 36 12" fill="none" style="margin:0 8px;flex-shrink:0;"><rect x="2" y="5" width="6" height="2" rx="1" fill="#94a3b8"/><polygon points="18,1 23,6 18,11 13,6" fill="#0284c7"/><rect x="28" y="5" width="6" height="2" rx="1" fill="#94a3b8"/></svg><div style="flex:1;height:1px;background-image:linear-gradient(90deg,#38bdf8,transparent);"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, #38bdf8);"></section>
  <svg width="38" height="12" viewBox="0 0 38 12" fill="none" style="margin: 0 12px; flex-shrink: 0; display: block;"><rect x="2" y="5" width="7" height="2" rx="1" fill="#94a3b8"/><polygon points="19,1 24,6 19,11 14,6" fill="#0284c7"/><rect x="29" y="5" width="7" height="2" rx="1" fill="#94a3b8"/></svg>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, #38bdf8, transparent);"></section>
</section>`
  },
  {
    id: 'd-guofeng-cloud-knot',
    name: '国风水墨·朱砂双线祥云线',
    description: '朱砂红渐变细线 + 居中宋体古雅印记，文气沉静',
    tag: '国风水墨',
    styleCategory: 'guofeng',
    previewHtml: `<div style="display:flex;align-items:center;font-size:11px;color:#991b1b;font-family:serif;"><div style="flex:1;height:1px;background-image:linear-gradient(90deg,transparent,#b91c1c);"></div><span style="margin:0 8px;flex-shrink:0;">❖ 雲水流轉 ❖</span><div style="flex:1;height:1px;background-image:linear-gradient(90deg,#b91c1c,transparent);"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, #b91c1c);"></section>
  <span style="color: #991b1b; font-family: 'Songti SC', 'Source Han Serif SC', serif; font-size: 13px; letter-spacing: 3px; font-weight: 600; margin: 0 14px; flex-shrink: 0;">❖ 雲水流轉 ❖</span>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, #b91c1c, transparent);"></section>
</section>`
  },
  {
    id: 'd-editorial-double-rail',
    name: '大刊社论·纯黑双轨几何极简线',
    description: '经典大刊双轨线（2.5px 主线 + 1px 副线），利落留白',
    tag: '杂志社论',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:4px 0;"><div style="height:2.5px;background:#0f172a;margin-bottom:2px;"></div><div style="height:1px;background:#0f172a;"></div></div>`,
    render: () => `<section style="margin: 32px 0; width: 100%; clear: both;" data-material="true">
  <section style="height: 2.5px; background: #0f172a; margin-bottom: 3px; width: 100%;"></section>
  <section style="height: 1px; background: #0f172a; width: 100%;"></section>
</section>`
  },
  {
    id: 'd-leaf-sprout-green',
    name: '清新草木·细线枝叶分割线',
    description: '双侧柔和浅绿渐隐细线 + 居中对称草木嫩叶 SVG',
    tag: '小清新',
    styleCategory: 'fresh',
    previewHtml: `<div style="display:flex;align-items:center;"><div style="flex:1;height:1px;background-image:linear-gradient(90deg,transparent,rgba(74,222,128,0.6));"></div><svg width="26" height="14" viewBox="0 0 28 14" fill="none" style="margin:0 8px;flex-shrink:0;"><path d="M14 12 C14 7, 10 4, 4 4 C6 9, 10 11, 14 12 Z" stroke="#16a34a" stroke-width="1.4" fill="rgba(34,197,94,0.2)" stroke-linejoin="round"/><path d="M14 12 C14 7, 18 4, 24 4 C22 9, 18 11, 14 12 Z" stroke="#16a34a" stroke-width="1.4" fill="rgba(34,197,94,0.2)" stroke-linejoin="round"/></svg><div style="flex:1;height:1px;background-image:linear-gradient(90deg,rgba(74,222,128,0.6),transparent);"></div></div>`,
    render: () => `<section style="margin: 28px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, rgba(74, 222, 128, 0.6));"></section>
  <svg width="28" height="14" viewBox="0 0 28 14" fill="none" style="margin: 0 12px; flex-shrink: 0; display: block;"><path d="M14 12 C14 7, 10 4, 4 4 C6 9, 10 11, 14 12 Z" stroke="#16a34a" stroke-width="1.4" fill="rgba(34, 197, 94, 0.2)" stroke-linejoin="round"/><path d="M14 12 C14 7, 18 4, 24 4 C22 9, 18 11, 14 12 Z" stroke="#16a34a" stroke-width="1.4" fill="rgba(34, 197, 94, 0.2)" stroke-linejoin="round"/></svg>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, rgba(74, 222, 128, 0.6), transparent);"></section>
</section>`
  },
  {
    id: 'd-golden-gradient-lux',
    name: '极简黑金·鎏金微光四芒星线',
    description: '透明至暖金渐变细轨 + 居中精致四芒星',
    tag: '黑金轻奢',
    styleCategory: 'business',
    previewHtml: `<div style="display:flex;align-items:center;"><div style="flex:1;height:1px;background-image:linear-gradient(90deg,transparent,#d97706);"></div><svg width="12" height="12" viewBox="0 0 14 14" fill="none" style="margin:0 8px;flex-shrink:0;"><path d="M7 1 Q7 7 13 7 Q7 7 7 13 Q7 7 1 7 Q7 7 7 1 Z" fill="#d97706"/></svg><div style="flex:1;height:1px;background-image:linear-gradient(90deg,#d97706,transparent);"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent 0%, #f59e0b 55%, #d97706 100%);"></section>
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style="margin: 0 12px; flex-shrink: 0; display: block;"><path d="M7 1 Q7 7 13 7 Q7 7 7 13 Q7 7 1 7 Q7 7 7 1 Z" fill="#d97706"/></svg>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, #d97706 0%, #f59e0b 45%, transparent 100%);"></section>
</section>`
  },
  {
    id: 'd-stamp-ticket-tear',
    name: '手账撕票·圆孔打孔虚线',
    description: '两端圆孔铆钉标识 + 细密穿孔虚线，适合卡片分段',
    tag: '手账便签',
    styleCategory: 'fresh',
    previewHtml: `<div style="display:flex;align-items:center;"><svg width="8" height="8" viewBox="0 0 8 8" style="flex-shrink:0;"><circle cx="4" cy="4" r="3" fill="none" stroke="#94a3b8" stroke-width="1.5"/></svg><div style="flex:1;border-top:1.5px dotted #94a3b8;margin:0 5px;"></div><svg width="8" height="8" viewBox="0 0 8 8" style="flex-shrink:0;"><circle cx="4" cy="4" r="3" fill="none" stroke="#94a3b8" stroke-width="1.5"/></svg></div>`,
    render: () => `<section style="margin: 28px auto; width: 100%; display: flex; align-items: center; clear: both;" data-material="true">
  <svg width="9" height="9" viewBox="0 0 10 10" style="display: block; flex-shrink: 0;"><circle cx="5" cy="5" r="3.5" fill="none" stroke="#94a3b8" stroke-width="1.5"/></svg>
  <section style="flex: 1; border-top: 1.5px dotted #94a3b8; height: 0; margin: 0 8px;"></section>
  <svg width="9" height="9" viewBox="0 0 10 10" style="display: block; flex-shrink: 0;"><circle cx="5" cy="5" r="3.5" fill="none" stroke="#94a3b8" stroke-width="1.5"/></svg>
</section>`
  },
  {
    id: 'd-rhombus-morandi',
    name: '莫兰迪·双菱形雅致微线',
    description: '低饱和苔绿渐隐细线 + 居中双色实心菱形',
    tag: '莫兰迪',
    styleCategory: 'minimal',
    previewHtml: `<div style="display:flex;align-items:center;"><div style="flex:1;height:1px;background-image:linear-gradient(90deg,transparent,#a3b18a);"></div><svg width="24" height="10" viewBox="0 0 26 10" style="margin:0 8px;flex-shrink:0;"><polygon points="6,1 10,5 6,9 2,5" fill="#588157"/><polygon points="20,1 24,5 20,9 16,5" fill="#a3b18a"/></svg><div style="flex:1;height:1px;background-image:linear-gradient(90deg,#a3b18a,transparent);"></div></div>`,
    render: () => `<section style="margin: 28px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both;" data-material="true">
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, transparent, #a3b18a);"></section>
  <svg width="26" height="10" viewBox="0 0 26 10" style="margin: 0 12px; flex-shrink: 0; display: block;"><polygon points="6,1 10,5 6,9 2,5" fill="#588157"/><polygon points="20,1 24,5 20,9 16,5" fill="#a3b18a"/></svg>
  <section style="flex: 1; height: 1px; background-image: linear-gradient(90deg, #a3b18a, transparent);"></section>
</section>`
  },
  // ── 高定大刊 · 分割线新批次（五大设计流派）──
  {
    id: 'd-atelier-double-rail',
    name: '高定 · 瑞士双色建筑刻尺',
    description: '不对称克莱因蓝刻度条 + 极细灰线，克制利落的瑞士平面网格隔断',
    tag: '瑞士网格',
    styleCategory: 'atelier',
    previewHtml: `<div style="display:flex;align-items:center;margin:8px 0;"><div style="width:36px;height:2.5px;background-color:#0047ab;flex-shrink:0;"></div><div style="flex:1;height:1px;background-color:#d4d4d8;margin-left:10px;"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="width: 42px; height: 2.5px; background-color: #0047ab; flex-shrink: 0;"></section>
  <section style="flex: 1; height: 1px; background-color: #d4d4d8; margin-left: 12px;"></section>
</section>`
  },
  {
    id: 'd-atelier-section-mark',
    name: '高定 · 法式画报菱印细线',
    description: '居中镂空波尔多细菱印 + 淡樱细线，克制优雅的法式画册分节线',
    tag: '法式画报',
    styleCategory: 'atelier',
    previewHtml: `<div style="display:flex;align-items:center;margin:6px 0;"><div style="flex:1;height:1px;background-color:#e6cfd5;"></div><svg width="24" height="10" viewBox="0 0 24 10" fill="none" style="margin:0 10px;flex-shrink:0;"><circle cx="3" cy="5" r="1.1" fill="#c99aa7"/><polygon points="12,1.2 15.8,5 12,8.8 8.2,5" stroke="#b04a63" stroke-width="1.1"/><circle cx="21" cy="5" r="1.1" fill="#c99aa7"/></svg><div style="flex:1;height:1px;background-color:#e6cfd5;"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="flex: 1; height: 1px; background-color: #e6cfd5;"></section>
  <svg width="26" height="10" viewBox="0 0 26 10" fill="none" style="margin: 0 14px; flex-shrink: 0; display: block;"><circle cx="3" cy="5" r="1.2" fill="#c99aa7"/><polygon points="13,1.2 16.8,5 13,8.8 9.2,5" stroke="#b04a63" stroke-width="1.1"/><circle cx="23" cy="5" r="1.2" fill="#c99aa7"/></svg>
  <section style="flex: 1; height: 1px; background-color: #e6cfd5;"></section>
</section>`
  },
  {
    id: 'd-atelier-folio-roman',
    name: '高定 · 京都竹节菱印分割线',
    description: '苔青极细实线衔接双层和风菱印，清雅沉静的日式茶书章节隔断',
    tag: '京都茶室',
    styleCategory: 'atelier',
    previewHtml: `<div style="display:flex;align-items:center;margin:6px 0;"><div style="flex:1;height:1px;background-color:#c6d0c8;"></div><svg width="20" height="11" viewBox="0 0 22 12" fill="none" style="margin:0 10px;flex-shrink:0;"><polygon points="11,1 16,6 11,11 6,6" stroke="#4b7a65" stroke-width="1.1"/><polygon points="11,4 13,6 11,8 9,6" fill="#4b7a65"/></svg><div style="flex:1;height:1px;background-color:#c6d0c8;"></div></div>`,
    render: () => `<section style="margin: 30px auto; width: 100%; display: flex; align-items: center; justify-content: center; clear: both; box-sizing: border-box;" data-material="true">
  <section style="flex: 1; height: 1px; background-color: #c6d0c8;"></section>
  <svg width="22" height="12" viewBox="0 0 22 12" fill="none" style="margin: 0 14px; flex-shrink: 0; display: block;"><polygon points="11,1 16,6 11,11 6,6" stroke="#4b7a65" stroke-width="1.1"/><polygon points="11,4 13,6 11,8 9,6" fill="#4b7a65"/></svg>
  <section style="flex: 1; height: 1px; background-color: #c6d0c8;"></section>
</section>`
  }
];

// ── 列表模版（UL / OL / LI）──
export const listTemplates = [
  {
    id: 'none',
    name: '默认主题列表',
    description: '使用当前主题的原生列表符号与样式',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="font-size:12px;color:#334155;">• 第一项清单内容<br/>• 第二项清单内容</div>`,
    render: () => null
  },
  {
    id: 'list-badge-step',
    name: '钴蓝圆徽数字序号列表',
    description: '实心钴蓝圆形数字徽章 + 清爽正文，适合步骤梳理',
    tag: '数字徽章',
    styleCategory: 'business',
    hasAutoNumber: true,
    previewHtml: `<div style="font-size:12px;color:#1e293b;"><div style="display:flex;align-items:center;margin-bottom:4px;"><span style="background:#1d4ed8;color:#fff;border-radius:50%;width:16px;height:16px;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;margin-right:6px;flex-shrink:0;">1</span><span>第一步：梳理核心结构</span></div><div style="display:flex;align-items:center;"><span style="background:#1d4ed8;color:#fff;border-radius:50%;width:16px;height:16px;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;margin-right:6px;flex-shrink:0;">2</span><span>第二步：落地执行核验</span></div></div>`,
    render: (itemHtml, index = 1) => {
      return `<li style="list-style: none; margin-bottom: 11px; padding: 0;" data-material="true">
  <section style="display: flex; align-items: flex-start;">
    <span style="background: #1d4ed8; color: #ffffff; font-size: 11.5px; font-weight: 700; width: 21px; height: 21px; line-height: 21px; text-align: center; border-radius: 50%; display: inline-block; flex-shrink: 0; margin-right: 10px; margin-top: 2px; font-variant-numeric: tabular-nums;">${index}</span>
    <section style="flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.75; color: #1e293b; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`;
    }
  },
  {
    id: 'l-timeline-milestone',
    name: '极简空心环·纵向时间轴',
    description: '细蓝纵向轴线 + 空心白底圆环节点，清爽呈现阶段演进',
    tag: '时间轴',
    styleCategory: 'business',
    hasAutoNumber: true,
    previewHtml: `<div style="font-size:12px;color:#1e293b;"><div style="display:flex;align-items:stretch;"><div style="width:14px;margin-right:8px;background-image:linear-gradient(90deg,transparent 6px,rgba(59,130,246,0.35) 6px,rgba(59,130,246,0.35) 8px,transparent 8px);display:flex;justify-content:center;"><svg width="10" height="10" viewBox="0 0 12 12" style="margin-top:4px;"><circle cx="6" cy="6" r="4" fill="rgba(37,99,235,0.16)" stroke="#2563eb" stroke-width="2.2"/></svg></div><div style="padding-bottom:6px;">节点一：方案评审</div></div><div style="display:flex;align-items:stretch;"><div style="width:14px;margin-right:8px;display:flex;justify-content:center;"><svg width="10" height="10" viewBox="0 0 12 12" style="margin-top:4px;"><circle cx="6" cy="6" r="4" fill="rgba(37,99,235,0.16)" stroke="#2563eb" stroke-width="2.2"/></svg></div><div>节点二：开发上线</div></div></div>`,
    render: (itemHtml, index = 1) => `<li style="list-style: none; margin: 0; padding: 0;" data-material="true">
  <section style="display: flex; align-items: stretch;">
    <section style="width: 16px; flex-shrink: 0; margin-right: 12px; background-image: linear-gradient(90deg, transparent 7px, rgba(59, 130, 246, 0.35) 7px, rgba(59, 130, 246, 0.35) 9px, transparent 9px); display: flex; justify-content: center; align-items: flex-start;">
      <svg width="12" height="12" viewBox="0 0 12 12" style="margin-top: 6px; flex-shrink: 0; display: block;"><circle cx="6" cy="6" r="4.2" fill="rgba(37, 99, 235, 0.16)" stroke="#2563eb" stroke-width="2.2"/></svg>
    </section>
    <section style="flex: 1; min-width: 0; padding-bottom: 14px; font-size: 14.5px; color: #1e293b; line-height: 1.75; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`
  },
  {
    id: 'l-task-checklist',
    name: '极简方格·任务待办清单',
    description: '细线松绿方格勾选框，清爽整齐呈现自查清单',
    tag: '任务清单',
    styleCategory: 'fresh',
    previewHtml: `<div style="font-size:12px;color:#334155;"><div style="display:flex;align-items:center;margin-bottom:4px;"><svg width="14" height="14" viewBox="0 0 16 16" style="margin-right:6px;flex-shrink:0;"><rect width="16" height="16" rx="3.5" fill="#059669"/><path d="M4.5 8.2 7 10.6 11.8 5.5" stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>核心指标已对齐</span></div><div style="display:flex;align-items:center;"><svg width="14" height="14" viewBox="0 0 16 16" style="margin-right:6px;flex-shrink:0;"><rect width="16" height="16" rx="3.5" fill="#059669"/><path d="M4.5 8.2 7 10.6 11.8 5.5" stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>生产环境已部署</span></div></div>`,
    render: (itemHtml) => `<li style="list-style: none; margin-bottom: 9px; padding: 0;" data-material="true">
  <section style="display: flex; align-items: flex-start;">
    <svg width="16" height="16" viewBox="0 0 16 16" style="margin-top: 4px; margin-right: 9px; flex-shrink: 0; display: block;"><rect width="16" height="16" rx="3.5" fill="#059669"/><path d="M4.5 8.2 7 10.6 11.8 5.5" stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span style="flex: 1; min-width: 0; font-size: 14.5px; color: #334155; line-height: 1.75; word-break: break-word;">${itemHtml}</span>
  </section>
</li>`
  },
  {
    id: 'list-leaf-bullet',
    name: '清新草木清单列表',
    description: '细线植物嫩叶 SVG 项目符号，温润自然不花哨',
    tag: '小清新',
    styleCategory: 'fresh',
    previewHtml: `<div style="font-size:12px;color:#14532d;"><div style="display:flex;align-items:center;margin-bottom:4px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" fill="rgba(34,197,94,0.2)" stroke="#16a34a" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round"/></svg><span>保持段落呼吸感与留白</span></div><div style="display:flex;align-items:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" style="margin-right:6px;flex-shrink:0;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" fill="rgba(34,197,94,0.2)" stroke="#16a34a" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round"/></svg><span>突出核心结论与层级</span></div></div>`,
    render: (itemHtml) => {
      return `<li style="list-style: none; margin-bottom: 10px; padding: 0;" data-material="true">
  <section style="display: flex; align-items: flex-start;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="margin-top: 5px; margin-right: 9px; flex-shrink: 0; display: block;"><path d="M19 5C11 5 6 10 5 19C14 18 19 13 19 5Z" fill="rgba(34, 197, 94, 0.2)" stroke="#16a34a" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 19L13 11" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round"/></svg>
    <section style="flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.75; color: #1e293b; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`;
    }
  },
  {
    id: 'list-check-card',
    name: '极简核验卡片列表',
    description: '素白细框卡片 + 松绿圆形对勾图标，逐条核验清晰明了',
    tag: '待办清单',
    styleCategory: 'fresh',
    previewHtml: `<div style="font-size:12px;color:#1e293b;background:#ffffff;border:1px solid #e2e8f0;padding:6px 10px;border-radius:6px;display:flex;align-items:center;"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" style="margin-right:7px;flex-shrink:0;"><circle cx="10" cy="10" r="8.5" fill="rgba(16,185,129,0.14)" stroke="#059669" stroke-width="1.5"/><path d="M6.5 10.2 9 12.6 13.8 7.6" stroke="#059669" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>已完成标题层级核验</span></div>`,
    render: (itemHtml) => {
      return `<li style="list-style: none; margin-bottom: 8px; padding: 0;" data-material="true">
  <section style="padding: 10px 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; display: flex; align-items: flex-start; box-sizing: border-box;">
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-top: 3px; margin-right: 10px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="8.5" fill="rgba(16, 185, 129, 0.14)" stroke="#059669" stroke-width="1.5"/><path d="M6.5 10.2 9 12.6 13.8 7.6" stroke="#059669" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <section style="flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.7; color: #1e293b; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`;
    }
  },
  {
    id: 'l-135-timeline',
    name: '卡片式里程碑时间轴',
    description: '实心节点轴线搭配素灰微边框卡片，适合项目复盘节点',
    tag: '里程碑',
    tags: ['时间轴', '里程碑', '流程'],
    styleCategory: 'business',
    hasAutoNumber: true,
    previewHtml: `<div style="font-size:11.5px;"><div style="display:flex;align-items:stretch;margin-bottom:5px;"><div style="width:12px;margin-right:8px;background-image:linear-gradient(90deg,transparent 5px,rgba(148,163,184,0.45) 5px,rgba(148,163,184,0.45) 7px,transparent 7px);display:flex;justify-content:center;"><svg width="8" height="8" viewBox="0 0 8 8" style="margin-top:6px;"><circle cx="4" cy="4" r="3.5" fill="#3b82f6"/></svg></div><div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:5px 8px;color:#1e293b;"><strong>阶段一：</strong>架构解耦与接口规范</div></div><div style="display:flex;align-items:stretch;"><div style="width:12px;margin-right:8px;display:flex;justify-content:center;"><svg width="8" height="8" viewBox="0 0 8 8" style="margin-top:6px;"><circle cx="4" cy="4" r="3.5" fill="#059669"/></svg></div><div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:5px 8px;color:#1e293b;"><strong>阶段二：</strong>缓存优化与容量提升</div></div></div>`,
    render: (itemHtml, index = 1) => `<li style="list-style: none; margin: 0; padding: 0;" data-material="true">
  <section style="display: flex; align-items: stretch;">
    <section style="width: 14px; flex-shrink: 0; margin-right: 12px; background-image: linear-gradient(90deg, transparent 6px, rgba(148, 163, 184, 0.45) 6px, rgba(148, 163, 184, 0.45) 8px, transparent 8px); display: flex; justify-content: center; align-items: flex-start;">
      <svg width="10" height="10" viewBox="0 0 10 10" style="margin-top: 12px; flex-shrink: 0; display: block;"><circle cx="5" cy="5" r="4" fill="${index % 2 === 1 ? '#3b82f6' : '#059669'}"/></svg>
    </section>
    <section style="flex: 1; min-width: 0; padding-bottom: 10px;">
      <section style="padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 14px; color: #1e293b; line-height: 1.7; word-break: break-word;">${itemHtml}</section>
    </section>
  </section>
</li>`
  },
  {
    id: 'l-step-numbers',
    name: '方标序号·横线分隔步骤列表',
    description: '浅蓝细框 01/02 方标序号 + 底部纤细分隔线，教程清晰易读',
    tag: '步骤',
    tags: ['步骤列表', '数字', '教程'],
    styleCategory: 'business',
    hasAutoNumber: true,
    previewHtml: `<div style="font-size:12px;color:#1e293b;"><div style="display:flex;align-items:center;padding-bottom:5px;margin-bottom:5px;border-bottom:1px solid #f1f5f9;"><span style="background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;margin-right:8px;flex-shrink:0;font-variant-numeric:tabular-nums;">01</span><strong>导入 Markdown 内容</strong></div><div style="display:flex;align-items:center;"><span style="background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;margin-right:8px;flex-shrink:0;font-variant-numeric:tabular-nums;">02</span><strong>选择主题与高亮配色</strong></div></div>`,
    render: (itemHtml, index = 1) => {
      const indexPadded = String(index ?? 1).padStart(2, '0');
      return `<li style="list-style: none; margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #f1f5f9;" data-material="true">
  <section style="display: flex; align-items: flex-start;">
    <span style="flex-shrink: 0; background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; font-size: 11.5px; font-weight: 700; padding: 2px 7px; line-height: 1.3; border-radius: 4px; margin-right: 10px; margin-top: 2px; font-variant-numeric: tabular-nums;">${indexPadded}</span>
    <section style="flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.75; color: #1e293b; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`;
    }
  },
  {
    id: 'l-pros-cons-grid',
    name: '红绿对比·优缺点对比卡',
    description: '松绿「+」优势项与绯红「−」局限项清晰对照，适合选型评测',
    tag: '红蓝对比',
    tags: ['对比', '优缺点', 'Pros', 'Cons', '选型'],
    styleCategory: 'minimal',
    hasAutoNumber: true,
    previewHtml: `<div style="display:flex;font-size:11px;"><div style="flex:1;padding:7px 9px;background:#f2fbf6;border:1px solid #bbf7d0;border-radius:7px;color:#14532d;margin-right:7px;"><div style="font-weight:700;color:#047857;margin-bottom:3px;">+ 核心优势</div><div>• 实时渲染</div><div>• 自定义样式</div></div><div style="flex:1;padding:7px 9px;background:#fff5f5;border:1px solid #fecaca;border-radius:7px;color:#7f1d1d;"><div style="font-weight:700;color:#b91c1c;margin-bottom:3px;">− 潜在局限</div><div>• 需了解语法</div><div>• 依赖外链图床</div></div></div>`,
    render: (itemHtml, index = 1) => {
      const isPositive = index % 2 === 1;
      const bg = isPositive ? '#f2fbf6' : '#fff5f5';
      const border = isPositive ? '#bbf7d0' : '#fecaca';
      const color = isPositive ? '#14532d' : '#7f1d1d';
      const iconSvg = isPositive
        ? `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-top: 3px; margin-right: 9px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="8.5" fill="#dcfce7" stroke="#059669" stroke-width="1.5"/><path d="M10 6.5v7M6.5 10h7" stroke="#059669" stroke-width="1.8" stroke-linecap="round"/></svg>`
        : `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="margin-top: 3px; margin-right: 9px; flex-shrink: 0; display: block;"><circle cx="10" cy="10" r="8.5" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5"/><path d="M6.5 10h7" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/></svg>`;
      return `<li style="list-style: none; margin-bottom: 8px; padding: 0;" data-material="true">
  <section style="padding: 10px 14px; background: ${bg}; border: 1px solid ${border}; border-radius: 8px; color: ${color}; font-size: 14px; line-height: 1.7; display: flex; align-items: flex-start; box-sizing: border-box;">
    ${iconSvg}
    <span style="flex: 1; min-width: 0; word-break: break-word;">${itemHtml}</span>
  </section>
</li>`;
    }
  },
  // ── 高定大刊 · 步骤/列表新批次（五大设计流派）──
  {
    id: 'l-atelier-editorial-index',
    name: '高定 · 包豪斯黑方标序号列表',
    description: '锐利 22px 纯黑等宽方标 + 克莱因蓝细底线，明快利落的瑞士海报清单',
    tag: '瑞士包豪斯',
    styleCategory: 'atelier',
    previewHtml: `<div style="font-size:12px;color:#111111;"><div style="display:flex;align-items:flex-start;border-bottom:1px solid #dbe5f4;padding:6px 0;"><span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;background-color:#111111;color:#ffffff;font-size:10.5px;font-weight:800;margin-right:10px;flex-shrink:0;font-variant-numeric:tabular-nums;">01</span><span>明确文章结构与核心叙事主线</span></div><div style="display:flex;align-items:flex-start;padding:6px 0;"><span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;background-color:#0047ab;color:#ffffff;font-size:10.5px;font-weight:800;margin-right:10px;flex-shrink:0;font-variant-numeric:tabular-nums;">02</span><span>通过比例对比建立清晰视觉节奏</span></div></div>`,
    render: (itemHtml, index = 1) => {
      const num = String(index ?? 1).padStart(2, '0');
      const badgeBg = Number(index) % 2 === 0 ? '#0047ab' : '#111111';
      return `<li style="list-style: none; margin: 0; padding: 0;" data-material="true">
  <section style="display: flex; align-items: flex-start; padding: 10px 0; border-bottom: 1px solid #dbe5f4; box-sizing: border-box;">
    <span style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; background-color: ${badgeBg}; color: #ffffff; font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; margin-top: 2px; margin-right: 12px; flex-shrink: 0; font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;">${num}</span>
    <section style="flex: 1; min-width: 0; font-size: 15px; color: #111111; line-height: 1.8; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`;
    }
  },
  {
    id: 'l-atelier-pine-bullet',
    name: '高定 · 法式沙龙菱标清单',
    description: '精致波尔多玫瑰菱形徽标 + 淡樱底线 + 舒朗衬线行距，柔雅精致的法式清单',
    tag: '法式浪漫画报',
    styleCategory: 'atelier',
    previewHtml: `<div style="font-size:12px;color:#4a333a;line-height:1.8;"><div style="display:flex;align-items:center;border-bottom:1px solid #f2e4e8;padding:5px 0;"><svg width="8" height="8" viewBox="0 0 8 8" style="margin-right:10px;flex-shrink:0;"><polygon points="4,0 8,4 4,8 0,4" fill="#8f475b"/></svg><span>柔润留白，呈现细腻纸面温度</span></div><div style="display:flex;align-items:center;padding:5px 0;"><svg width="8" height="8" viewBox="0 0 8 8" style="margin-right:10px;flex-shrink:0;"><polygon points="4,0 8,4 4,8 0,4" fill="#8f475b"/></svg><span>字距与行高保持优雅呼吸感</span></div></div>`,
    render: (itemHtml) => `<li style="list-style: none; margin: 0; padding: 0;" data-material="true">
  <section style="display: flex; align-items: flex-start; padding: 9px 0; border-bottom: 1px solid #f2e4e8; box-sizing: border-box;">
    <span style="display: inline-block; width: 8px; height: 8px; margin-top: 9px; margin-right: 12px; flex-shrink: 0; line-height: 0;">
      <svg width="8" height="8" viewBox="0 0 8 8" style="display: block;"><polygon points="4,0 8,4 4,8 0,4" fill="#8f475b"/></svg>
    </span>
    <section style="flex: 1; min-width: 0; font-size: 15px; color: #4a333a; line-height: 1.88; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${itemHtml}</section>
  </section>
</li>`
  }
];

// ── 表格模版 ──
export const tableTemplates = [
  {
    id: 'none',
    name: '默认主题表格',
    description: '使用当前主题预设的表格样式渲染',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px; font-size: 11px; text-align: center;">默认表格样式</div>`,
    render: () => null
  },
  {
    id: 'tbl-slate-movie-rank',
    name: '雾霾蓝·首列高光榜单表',
    description: '首列沉稳雾霾蓝序号 + 素雅灰蓝表头 + 细腻浅灰分割线',
    tag: '雾霾蓝排行',
    styleCategory: 'business',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:left;font-variant-numeric:tabular-nums;"><thead><tr style="background:#f1f5f9;color:#475569;"><th style="background:#5b7384;color:#fff;padding:3px 5px;text-align:center;width:22px;">#</th><th style="padding:3px 6px;">Top Movies</th><th style="padding:3px 6px;text-align:right;">Year</th></tr></thead><tbody><tr style="border-bottom:1px solid #e2e8f0;"><td style="background:#5b7384;color:#fff;text-align:center;font-weight:700;">01</td><td style="background:#f8fafc;color:#1e293b;padding:3px 6px;">The Shawshank Redemption</td><td style="background:#f8fafc;color:#475569;padding:3px 6px;text-align:right;">1994</td></tr><tr><td style="background:#5b7384;color:#fff;text-align:center;font-weight:700;">02</td><td style="background:#fff;color:#1e293b;padding:3px 6px;">The Godfather</td><td style="background:#fff;color:#475569;padding:3px 6px;text-align:right;">1972</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; box-sizing: border-box; margin: 0;">
    <thead>
      <tr style="background-color: #f1f5f9; color: #334155; border-bottom: 1px solid #cbd5e1;">
        <th style="background-color: #5b7384; color: #ffffff; font-weight: 700; padding: 11px 12px; text-align: center; width: 52px;">#</th>
        <th style="background-color: #f1f5f9; color: #334155; font-weight: 700; padding: 11px 16px; text-align: left;">片名 / Title</th>
        <th style="background-color: #f1f5f9; color: #334155; font-weight: 700; padding: 11px 16px; text-align: right; width: 88px;">年份</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
        <td style="background-color: #5b7384; color: #ffffff; font-weight: 700; padding: 10px 12px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.2);">01</td>
        <td style="padding: 10px 16px; color: #0f172a; font-weight: 600;">The Shawshank Redemption</td>
        <td style="padding: 10px 16px; color: #475569; text-align: right;">1994</td>
      </tr>
      <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
        <td style="background-color: #5b7384; color: #ffffff; font-weight: 700; padding: 10px 12px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.2);">02</td>
        <td style="padding: 10px 16px; color: #0f172a; font-weight: 600;">The Godfather</td>
        <td style="padding: 10px 16px; color: #475569; text-align: right;">1972</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="background-color: #5b7384; color: #ffffff; font-weight: 700; padding: 10px 12px; text-align: center;">03</td>
        <td style="padding: 10px 16px; color: #0f172a; font-weight: 600;">The Godfather: Part II</td>
        <td style="padding: 10px 16px; color: #475569; text-align: right;">1974</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-apricot-star-card',
    name: '暖杏亚麻·双列攻略清单卡',
    description: '温润暖杏表头 + 柔和亚麻外框 + 清晰双列实操清单',
    tag: '暖杏卡片',
    styleCategory: 'fresh',
    previewHtml: `<div style="border:1px solid #e7ddd0;border-radius:8px;overflow:hidden;font-size:10px;background:#fff;"><div style="background:#faf6f1;padding:4px 8px;text-align:center;font-weight:700;color:#44403c;border-bottom:1px solid #e7ddd0;">考研全程备考清单</div><div style="padding:5px 8px;display:flex;justify-content:space-between;color:#44403c;"><span>○ 整体时间规划</span><span>○ 院校专业检索</span></div></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #e7ddd0; border-radius: 10px; overflow: hidden; background: #ffffff; clear: both;" data-material="true">
  <div style="background-color: #faf6f1; padding: 12px 18px; border-bottom: 1px solid #e7ddd0; text-align: center; font-size: 15px; font-weight: 700; color: #292524; letter-spacing: 0.6px;">
    考研全程备考清单
  </div>
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 14px; text-align: left; margin: 0; box-sizing: border-box;">
    <tbody>
      <tr style="border-bottom: 1px solid #f5f0e8;">
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; width: 50%;"><span style="color: #b45309; margin-right: 6px;">○</span>整体时间规划与节奏</td>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; width: 50%; border-left: 1px solid #f5f0e8;"><span style="color: #b45309; margin-right: 6px;">○</span>院校报录比与专业检索</td>
      </tr>
      <tr style="border-bottom: 1px solid #f5f0e8;">
        <td style="padding: 10px 18px; color: #292524; font-weight: 500;"><span style="color: #b45309; margin-right: 6px;">○</span>公共课基础轮复习</td>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; border-left: 1px solid #f5f0e8;"><span style="color: #b45309; margin-right: 6px;">○</span>专业课真题与大纲拆解</td>
      </tr>
      <tr style="border-bottom: 1px solid #f5f0e8;">
        <td style="padding: 10px 18px; color: #292524; font-weight: 500;"><span style="color: #b45309; margin-right: 6px;">○</span>暑期强化与错题归档</td>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; border-left: 1px solid #f5f0e8;"><span style="color: #b45309; margin-right: 6px;">○</span>全真模拟与限时训练</td>
      </tr>
      <tr style="border-bottom: 1px solid #f5f0e8;">
        <td style="padding: 10px 18px; color: #292524; font-weight: 500;"><span style="color: #b45309; margin-right: 6px;">○</span>政治冲刺与作文模板</td>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; border-left: 1px solid #f5f0e8;"><span style="color: #b45309; margin-right: 6px;">○</span>考前作息调整与证件清单</td>
      </tr>
      <tr>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500;"><span style="color: #b45309; margin-right: 6px;">○</span>初试复盘与查分准备</td>
        <td style="padding: 10px 18px; color: #292524; font-weight: 500; border-left: 1px solid #f5f0e8;"><span style="color: #b45309; margin-right: 6px;">○</span>复试面试与简历打磨</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-retro-window-size',
    name: '极简窗口·黑白对照尺码表',
    description: '极简黑白窗口标题栏 + 清晰内格细线 + 等宽数字对齐',
    tag: '黑白尺码',
    styleCategory: 'tech',
    previewHtml: `<div style="border:1px solid #18181b;border-radius:6px;overflow:hidden;font-size:10px;text-align:center;font-variant-numeric:tabular-nums;"><div style="display:flex;justify-content:space-between;align-items:center;padding:3px 6px;background:#18181b;color:#fff;font-weight:600;"><span>尺码对照表</span><span style="font-size:9px;color:#a1a1aa;letter-spacing:1px;">CM</span></div><table style="width:100%;border-collapse:collapse;"><tr style="background:#f4f4f5;color:#18181b;"><th style="padding:2px;border-bottom:1px solid #e4e4e7;">尺寸</th><th style="padding:2px;border-bottom:1px solid #e4e4e7;">胸围</th><th style="padding:2px;border-bottom:1px solid #e4e4e7;">衣长</th></tr><tr style="background:#fff;"><td style="padding:2px;font-weight:700;">S</td><td style="padding:2px;">120</td><td style="padding:2px;">52</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #18181b; border-radius: 8px; background: #ffffff; overflow: hidden; clear: both;" data-material="true">
  <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: #18181b; color: #ffffff;">
    <span style="font-size: 13.5px; font-weight: 700; letter-spacing: 0.8px;">尺码规格对照表</span>
    <span style="display: inline-flex; align-items: center;">
      <span style="font-size: 11px; color: #a1a1aa; margin-right: 10px; font-variant-numeric: tabular-nums;">单位：cm</span>
      <svg width="34" height="10" viewBox="0 0 34 10" fill="none" style="display: block; flex-shrink: 0;"><line x1="1" y1="8" x2="8" y2="8" stroke="#a1a1aa" stroke-width="1.3"/><rect x="13.5" y="1.5" width="7" height="7" stroke="#a1a1aa" stroke-width="1.3"/><path d="M26 2L32 8M32 2L26 8" stroke="#a1a1aa" stroke-width="1.3" stroke-linecap="round"/></svg>
    </span>
  </div>
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 13.5px; text-align: center; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #f4f4f5; color: #18181b; border-bottom: 1px solid #d4d4d8;">
        <th style="padding: 10px 8px; font-weight: 700; border-right: 1px solid #e4e4e7;">尺寸</th>
        <th style="padding: 10px 8px; font-weight: 700; border-right: 1px solid #e4e4e7;">前长</th>
        <th style="padding: 10px 8px; font-weight: 700; border-right: 1px solid #e4e4e7;">后长</th>
        <th style="padding: 10px 8px; font-weight: 700; border-right: 1px solid #e4e4e7;">胸围</th>
        <th style="padding: 10px 8px; font-weight: 700; border-right: 1px solid #e4e4e7;">腰围</th>
        <th style="padding: 10px 8px; font-weight: 700;">袖长</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e4e4e7;">
        <td style="padding: 9px 8px; font-weight: 700; color: #18181b; border-right: 1px solid #e4e4e7;">S</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">52</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">56</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">116</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">66</td>
        <td style="padding: 9px 8px; color: #3f3f46;">42</td>
      </tr>
      <tr style="background-color: #fafafa; border-bottom: 1px solid #e4e4e7;">
        <td style="padding: 9px 8px; font-weight: 700; color: #18181b; border-right: 1px solid #e4e4e7;">M</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">54</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">58</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">120</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">70</td>
        <td style="padding: 9px 8px; color: #3f3f46;">44</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e4e4e7;">
        <td style="padding: 9px 8px; font-weight: 700; color: #18181b; border-right: 1px solid #e4e4e7;">L</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">56</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">60</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">124</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">74</td>
        <td style="padding: 9px 8px; color: #3f3f46;">46</td>
      </tr>
      <tr style="background-color: #fafafa;">
        <td style="padding: 9px 8px; font-weight: 700; color: #18181b; border-right: 1px solid #e4e4e7;">XL</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">58</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">62</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">128</td>
        <td style="padding: 9px 8px; color: #3f3f46; border-right: 1px solid #e4e4e7;">78</td>
        <td style="padding: 9px 8px; color: #3f3f46;">48</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-morandi-blush-size',
    name: '莫兰迪藕粉·虚线分割优雅尺码表',
    description: '低饱和藕粉表头 + 柔和细边框 + 细腻横向虚线分割',
    tag: '莫兰迪藕粉',
    styleCategory: 'minimal',
    previewHtml: `<div style="border:1px solid #d6c7c7;border-radius:6px;overflow:hidden;font-size:10px;font-variant-numeric:tabular-nums;"><table style="width:100%;border-collapse:collapse;text-align:center;"><tr style="background:#f5efef;color:#524040;"><th style="padding:3px;border-bottom:1px solid #d6c7c7;">尺寸</th><th style="padding:3px;border-bottom:1px solid #d6c7c7;">腰围</th><th style="padding:3px;border-bottom:1px solid #d6c7c7;">裤长</th></tr><tr><td style="padding:3px;border-bottom:1px dashed #e5d8d8;color:#524040;font-weight:600;">S</td><td style="padding:3px;border-bottom:1px dashed #e5d8d8;color:#524040;">78</td><td style="padding:3px;border-bottom:1px dashed #e5d8d8;color:#524040;">88</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #d6c7c7; border-radius: 10px; overflow: hidden; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 14px; text-align: center; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #f5efef; color: #4a3838;">
        <th style="border: none; border-bottom: 1px solid #d6c7c7; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center;">尺寸</th>
        <th style="border: none; border-bottom: 1px solid #d6c7c7; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center;">腰围</th>
        <th style="border: none; border-bottom: 1px solid #d6c7c7; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center;">臀围</th>
        <th style="border: none; border-bottom: 1px solid #d6c7c7; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center;">裤长</th>
        <th style="border: none; border-bottom: 1px solid #d6c7c7; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center;">脚围</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff;">
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; font-weight: 600; color: #4a3838;">S (165/74A)</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">78</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">95</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">88</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">30</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; font-weight: 600; color: #4a3838;">M (170/76A)</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">81</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">98</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">90</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">31</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; font-weight: 600; color: #4a3838;">L (175/80A)</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">84</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">101</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">92</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">32</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; font-weight: 600; color: #4a3838;">XL (175/84A)</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">88</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">104</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">94</td>
        <td style="border: none; border-bottom: 1px dashed #e5d8d8; padding: 10px 12px; color: #5c4b4b;">33</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="border: none; padding: 10px 12px; font-weight: 600; color: #4a3838;">XXL (180/92A)</td>
        <td style="border: none; padding: 10px 12px; color: #5c4b4b;">92</td>
        <td style="border: none; padding: 10px 12px; color: #5c4b4b;">107</td>
        <td style="border: none; padding: 10px 12px; color: #5c4b4b;">96</td>
        <td style="border: none; padding: 10px 12px; color: #5c4b4b;">34</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-milktea-apricot-schedule',
    name: '燕麦奶茶·清爽双列考试日程表',
    description: '燕麦奶茶底色表头 + 柔和细线排期表 + 舒适字重层次',
    tag: '奶茶日程',
    styleCategory: 'fresh',
    previewHtml: `<table style="width:100%;border-collapse:collapse;border:1px solid #e6ddd3;font-size:10px;text-align:left;font-variant-numeric:tabular-nums;"><thead><tr style="background:#f7f1ea;color:#44403c;"><th style="border-bottom:1px solid #e6ddd3;padding:3px 6px;font-weight:700;">考试名称</th><th style="border-bottom:1px solid #e6ddd3;padding:3px 6px;font-weight:700;text-align:right;">考试时间</th></tr></thead><tbody><tr style="background:#fff;border-bottom:1px solid #f0e9e1;"><td style="padding:3px 6px;font-weight:600;color:#292524;">GRE</td><td style="padding:3px 6px;text-align:right;color:#57534e;">1月10日</td></tr><tr style="background:#fff;"><td style="padding:3px 6px;font-weight:600;color:#292524;">雅思</td><td style="padding:3px 6px;text-align:right;color:#57534e;">1月4、11日</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #e6ddd3; border-radius: 10px; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; box-sizing: border-box; margin: 0;">
    <thead>
      <tr style="background-color: #f7f1ea; color: #292524; border-bottom: 1px solid #e6ddd3;">
        <th style="padding: 12px 18px; font-weight: 700; width: 46%;">考试名称</th>
        <th style="padding: 12px 18px; font-weight: 700; width: 54%; text-align: right;">考试时间</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #f2ece4;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">GRE</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">1月10日</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #f2ece4;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">雅思（IELTS）</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">1月4日、11日、16日、18日</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #f2ece4;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">托福（TOEFL）</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">1月4日、5日、11日、12日</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #f2ece4;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">专业英语八级</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">3月21日</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #f2ece4;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">全国计算机等级考试</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">3月28日 – 30日</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="padding: 11px 18px; font-weight: 600; color: #292524;">中小学教师资格证笔试</td>
        <td style="padding: 11px 18px; color: #57534e; text-align: right;">10月31日</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-amber-schedule',
    name: '琥珀暖金·年度节点里程碑表',
    description: '琥珀浅金表头 + 奶油斑马行 + 清晰阶段状态标识',
    tag: '琥珀日程',
    styleCategory: 'fresh',
    previewHtml: `<table style="width:100%;border-collapse:collapse;border:1px solid #f3e8c8;font-size:10px;text-align:left;font-variant-numeric:tabular-nums;"><thead><tr style="background:#fef3c7;color:#78350f;"><th style="padding:3px 6px;font-weight:700;">阶段节点</th><th style="padding:3px 6px;font-weight:700;text-align:right;">目标日期</th></tr></thead><tbody><tr style="background:#fff;"><td style="padding:3px 6px;font-weight:600;color:#292524;">需求冻结</td><td style="padding:3px 6px;text-align:right;color:#92400e;">03-15</td></tr><tr style="background:#fffbeb;"><td style="padding:3px 6px;font-weight:600;color:#292524;">灰度上线</td><td style="padding:3px 6px;text-align:right;color:#92400e;">04-08</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #f3e8c8; border-radius: 10px; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; box-sizing: border-box; margin: 0;">
    <thead>
      <tr style="background-color: #fef3c7; color: #78350f; border-bottom: 1px solid #fde68a;">
        <th style="padding: 11px 16px; font-weight: 700; width: 42%;">阶段节点</th>
        <th style="padding: 11px 16px; font-weight: 700; width: 32%;">关键交付</th>
        <th style="padding: 11px 16px; font-weight: 700; width: 26%; text-align: right;">目标日期</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #fef3c7;">
        <td style="padding: 10px 16px; font-weight: 600; color: #1c1917;">需求评审与冻结</td>
        <td style="padding: 10px 16px; color: #57534e;">PRD 终稿确认</td>
        <td style="padding: 10px 16px; color: #92400e; font-weight: 600; text-align: right;">03月15日</td>
      </tr>
      <tr style="background-color: #fffbeb; border-bottom: 1px solid #fef3c7;">
        <td style="padding: 10px 16px; font-weight: 600; color: #1c1917;">核心架构联调</td>
        <td style="padding: 10px 16px; color: #57534e;">接口与压测报告</td>
        <td style="padding: 10px 16px; color: #92400e; font-weight: 600; text-align: right;">03月28日</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #fef3c7;">
        <td style="padding: 10px 16px; font-weight: 600; color: #1c1917;">小流量灰度验证</td>
        <td style="padding: 10px 16px; color: #57534e;">10% 用户放量观察</td>
        <td style="padding: 10px 16px; color: #92400e; font-weight: 600; text-align: right;">04月08日</td>
      </tr>
      <tr style="background-color: #fffbeb; border-bottom: 1px solid #fef3c7;">
        <td style="padding: 10px 16px; font-weight: 600; color: #1c1917;">全量正式发布</td>
        <td style="padding: 10px 16px; color: #57534e;">生产环境切换</td>
        <td style="padding: 10px 16px; color: #92400e; font-weight: 600; text-align: right;">04月18日</td>
      </tr>
      <tr style="background-color: #ffffff;">
        <td style="padding: 10px 16px; font-weight: 600; color: #1c1917;">首月数据复盘</td>
        <td style="padding: 10px 16px; color: #57534e;">留存与性能归档</td>
        <td style="padding: 10px 16px; color: #92400e; font-weight: 600; text-align: right;">05月20日</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-modern-striped',
    name: '现代无界·斑马交替行对比表',
    description: '深曜石表头 + 浅灰交替底色 + 优雅圆角外框',
    tag: '斑马表格',
    styleCategory: 'minimal',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:left;"><thead><tr style="background:#0f172a;color:#fff;"><th style="padding:3px 5px;">功能维度</th><th style="padding:3px 5px;">常规方案</th><th style="padding:3px 5px;color:#7dd3fc;">优化方案</th></tr></thead><tbody><tr style="background:#fff;"><td style="padding:3px 5px;">分发效率</td><td style="padding:3px 5px;">手动复制</td><td style="padding:3px 5px;color:#059669;font-weight:600;">✓ 批量同步</td></tr><tr style="background:#f8fafc;"><td style="padding:3px 5px;">代码高亮</td><td style="padding:3px 5px;">易丢格式</td><td style="padding:3px 5px;color:#059669;font-weight:600;">✓ 内联保真</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13.5px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-variant-numeric: tabular-nums; margin: 0;">
    <thead>
      <tr style="background: #0f172a; color: #ffffff;">
        <th style="padding: 12px 16px; font-weight: 700;">功能维度</th>
        <th style="padding: 12px 16px; font-weight: 600; color: #cbd5e1;">传统工作流</th>
        <th style="padding: 12px 16px; font-weight: 700; color: #7dd3fc;">标准化方案</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background: #ffffff; border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 11px 16px; font-weight: 600; color: #1e293b;">多平台同步</td>
        <td style="padding: 11px 16px; color: #64748b;">逐个后台手动复制</td>
        <td style="padding: 11px 16px; color: #059669; font-weight: 600;">✓ 一键分发至多渠道</td>
      </tr>
      <tr style="background: #f8fafc; border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 11px 16px; font-weight: 600; color: #1e293b;">代码与公式</td>
        <td style="padding: 11px 16px; color: #64748b;">粘贴后常出现缩进错乱</td>
        <td style="padding: 11px 16px; color: #059669; font-weight: 600;">✓ 内联样式稳定还原</td>
      </tr>
      <tr style="background: #ffffff;">
        <td style="padding: 11px 16px; font-weight: 600; color: #1e293b;">样式体系</td>
        <td style="padding: 11px 16px; color: #64748b;">零散拼凑难以统一</td>
        <td style="padding: 11px 16px; color: #059669; font-weight: 600;">✓ 统一视觉规范复用</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-tier-comparison',
    name: '版本矩阵·标准与专业版对比',
    description: '结构化方案权益对照表，重点列浅蓝底色区分',
    tag: '方案对比',
    styleCategory: 'business',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:center;"><thead><tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;"><th style="padding:3px 5px;text-align:left;">权益</th><th style="padding:3px 5px;">标准版</th><th style="padding:3px 5px;background:#eff6ff;color:#1d4ed8;">专业版</th></tr></thead><tbody><tr><td style="padding:3px 5px;text-align:left;">导出</td><td style="color:#059669;">✓</td><td style="background:#eff6ff;color:#059669;font-weight:700;">✓</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; text-align: center; font-size: 13.5px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-variant-numeric: tabular-nums; margin: 0;">
    <thead>
      <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
        <th style="padding: 13px 16px; text-align: left; color: #0f172a; font-weight: 700;">权益特性</th>
        <th style="padding: 13px 16px; color: #475569; font-weight: 600;">标准版</th>
        <th style="padding: 13px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 700;">专业版 · 推荐</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 11px 16px; text-align: left; color: #334155;">实时双栏编辑与导出</td>
        <td style="padding: 11px 16px; color: #059669; font-weight: 600;">✓ 不限次</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #059669; font-weight: 700;">✓ 不限次</td>
      </tr>
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 11px 16px; text-align: left; color: #334155;">自定义主题与素材包</td>
        <td style="padding: 11px 16px; color: #64748b;">基础预设</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">全部可定制</td>
      </tr>
      <tr>
        <td style="padding: 11px 16px; text-align: left; color: #334155;">多渠道分发平台数</td>
        <td style="padding: 11px 16px; color: #64748b;">3 个常用渠道</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">10+ 全渠道支持</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-business-blue-compare',
    name: '深蓝智见·多维度商务方案比对表',
    description: '经典深蓝商务表头 + 企业列高对比高亮 + 干净细线分割',
    tag: '商务深蓝',
    styleCategory: 'business',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:center;"><thead><tr style="background:#1e3a8a;color:#fff;"><th style="padding:3px 5px;text-align:left;">服务</th><th style="padding:3px 5px;color:#bfdbfe;">基础</th><th style="padding:3px 5px;background:#2563eb;">企业版</th></tr></thead><tbody><tr><td style="padding:3px 5px;text-align:left;">同步</td><td>单端</td><td style="background:#eff6ff;color:#1d4ed8;font-weight:700;">✓ 实时</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #cbd5e1; border-radius: 10px; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; text-align: center; font-size: 13.5px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #1e3a8a; color: #ffffff;">
        <th style="padding: 13px 16px; text-align: left; font-weight: 700; color: #ffffff;">服务维度</th>
        <th style="padding: 13px 16px; font-weight: 600; color: #bfdbfe;">基础版</th>
        <th style="padding: 13px 16px; font-weight: 700; color: #ffffff; background: #2563eb;">企业版</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">云端多端同步</td>
        <td style="padding: 11px 16px; color: #64748b;">单设备</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">✓ 全终端实时同步</td>
      </tr>
      <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">团队协作与权限管理</td>
        <td style="padding: 11px 16px; color: #94a3b8;">—</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">✓ 多角色审批流</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">品牌视觉规范托管</td>
        <td style="padding: 11px 16px; color: #94a3b8;">—</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">✓ 专属模板库</td>
      </tr>
      <tr style="background-color: #f8fafc;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">技术支持响应</td>
        <td style="padding: 11px 16px; color: #64748b;">工单支持</td>
        <td style="padding: 11px 16px; background: #eff6ff; color: #1d4ed8; font-weight: 600;">✓ 专属顾问 SLA</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-terminal-dark-metrics',
    name: '极客终端·暗色监控指标表',
    description: '深曜石等宽终端表格 + 克制单色状态指示 + 等宽数字对齐',
    tag: '代码终端',
    styleCategory: 'tech',
    previewHtml: `<div style="background:#0f172a;border:1px solid #334155;border-radius:6px;overflow:hidden;font-size:10px;font-variant-numeric:tabular-nums;"><div style="background:#1e293b;padding:3px 6px;display:flex;justify-content:space-between;align-items:center;"><span style="color:#94a3b8;font-family:monospace;font-size:9px;">cluster_metrics.log</span><span style="color:#34d399;font-family:monospace;font-size:9px;">ONLINE</span></div><div style="padding:4px 6px;color:#e2e8f0;font-family:monospace;">node-01 · 14.2% CPU</div></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #334155; border-radius: 10px; overflow: hidden; background: #0f172a; clear: both;" data-material="true">
  <div style="display: flex; align-items: center; justify-content: space-between; padding: 9px 14px; background: #1e293b; border-bottom: 1px solid #334155;">
    <span style="font-family: 'JetBrains Mono', Consolas, monospace; font-size: 11.5px; color: #cbd5e1; font-weight: 600;">cluster_metrics.log</span>
    <span style="font-family: 'JetBrains Mono', Consolas, monospace; font-size: 10.5px; color: #34d399; font-weight: 600; letter-spacing: 0.6px;">3 / 3 HEALTHY</span>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 13px; text-align: left; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background: #0f172a; color: #7dd3fc; border-bottom: 1px solid #334155;">
        <th style="padding: 10px 14px; font-weight: 600; color: #7dd3fc;">NODE_ID</th>
        <th style="padding: 10px 14px; font-weight: 600; color: #7dd3fc; text-align: right;">CPU</th>
        <th style="padding: 10px 14px; font-weight: 600; color: #7dd3fc; text-align: right;">MEM_FREE</th>
        <th style="padding: 10px 14px; font-weight: 600; color: #7dd3fc; text-align: right;">STATUS</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #1e293b; background: #0f172a;">
        <td style="padding: 9px 14px; color: #f8fafc;">k8s-node-01</td>
        <td style="padding: 9px 14px; color: #34d399; font-weight: 600; text-align: right;">14.2%</td>
        <td style="padding: 9px 14px; color: #cbd5e1; text-align: right;">24.8 GB</td>
        <td style="padding: 9px 14px; color: #34d399; font-weight: 600; text-align: right;">HEALTHY</td>
      </tr>
      <tr style="border-bottom: 1px solid #1e293b; background: #131d33;">
        <td style="padding: 9px 14px; color: #f8fafc;">k8s-node-02</td>
        <td style="padding: 9px 14px; color: #fbbf24; font-weight: 600; text-align: right;">72.5%</td>
        <td style="padding: 9px 14px; color: #cbd5e1; text-align: right;">8.4 GB</td>
        <td style="padding: 9px 14px; color: #34d399; font-weight: 600; text-align: right;">HEALTHY</td>
      </tr>
      <tr style="background: #0f172a;">
        <td style="padding: 9px 14px; color: #f8fafc;">k8s-node-03</td>
        <td style="padding: 9px 14px; color: #34d399; font-weight: 600; text-align: right;">28.1%</td>
        <td style="padding: 9px 14px; color: #cbd5e1; text-align: right;">19.2 GB</td>
        <td style="padding: 9px 14px; color: #34d399; font-weight: 600; text-align: right;">HEALTHY</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-matcha-green-progress',
    name: '森系抹茶·阶段计划进度表',
    description: '深森林绿表头 + 清淡浅绿斑马行 + 等宽进度指标',
    tag: '抹茶清风',
    styleCategory: 'fresh',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:left;font-variant-numeric:tabular-nums;"><thead><tr style="background:#1f513f;color:#fff;"><th style="padding:3px 5px;">阶段</th><th style="padding:3px 5px;">任务</th><th style="padding:3px 5px;text-align:right;">进度</th></tr></thead><tbody><tr style="background:#f4faf6;"><td style="padding:3px 5px;font-weight:600;color:#14532d;">阶段一</td><td style="padding:3px 5px;">原型调研</td><td style="padding:3px 5px;text-align:right;color:#15803d;font-weight:700;">100%</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; overflow-x: auto; border: 1px solid #d1e7d9; border-radius: 10px; overflow: hidden; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #1f513f; color: #ffffff;">
        <th style="padding: 12px 16px; font-weight: 700; color: #ffffff; width: 22%;">阶段</th>
        <th style="padding: 12px 16px; font-weight: 700; color: #ffffff; width: 54%;">关键执行任务</th>
        <th style="padding: 12px 16px; font-weight: 700; color: #ffffff; width: 24%; text-align: right;">当前进度</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color: #f4faf6; border-bottom: 1px solid #e2f2e7;">
        <td style="padding: 11px 16px; font-weight: 600; color: #14532d;">第一阶段</td>
        <td style="padding: 11px 16px; color: #1e392a;">完成核心业务原型与用户访谈</td>
        <td style="padding: 11px 16px; color: #15803d; font-weight: 700; text-align: right;">100% 已交付</td>
      </tr>
      <tr style="background-color: #ffffff; border-bottom: 1px solid #e2f2e7;">
        <td style="padding: 11px 16px; font-weight: 600; color: #14532d;">第二阶段</td>
        <td style="padding: 11px 16px; color: #1e392a;">图文排版渲染引擎兼容性升级</td>
        <td style="padding: 11px 16px; color: #0f766e; font-weight: 700; text-align: right;">85% 进行中</td>
      </tr>
      <tr style="background-color: #f4faf6;">
        <td style="padding: 11px 16px; font-weight: 600; color: #14532d;">第三阶段</td>
        <td style="padding: 11px 16px; color: #1e392a;">多渠道内容自动化同步发布</td>
        <td style="padding: 11px 16px; color: #64748b; font-weight: 500; text-align: right;">待启动</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-guofeng-crimson-classic',
    name: '朱砂古韵·国风典籍文史对照表',
    description: '朱砂红双重外框 + 经典宋体排版 + 典籍名句双栏对照',
    tag: '朱砂古韵',
    styleCategory: 'guofeng',
    previewHtml: `<div style="border:1.5px solid #991b1b;padding:2px;font-size:10px;background:#faf7f2;"><table style="width:100%;border-collapse:collapse;text-align:center;"><tr style="background:#991b1b;color:#fff;"><th style="padding:2px;">典籍</th><th style="padding:2px;">作者</th><th style="padding:2px;">名句</th></tr><tr><td style="color:#991b1b;font-weight:700;padding:2px;">《道德经》</td><td style="padding:2px;">老子</td><td style="font-style:italic;padding:2px;">上善若水</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1.5px solid #991b1b; padding: 3px; background: #faf7f2; clear: both;" data-material="true">
  <div style="border: 1px solid #d6b8b0; padding: 0;">
    <table style="width: 100%; border-collapse: collapse; font-family: 'Songti SC', SimSun, 'Source Han Serif SC', serif; font-size: 14px; text-align: center; margin: 0; box-sizing: border-box;">
      <thead>
        <tr style="background-color: #991b1b; color: #ffffff;">
          <th style="border-right: 1px solid rgba(255,255,255,0.2); padding: 10px 12px; font-weight: 700; color: #ffffff; letter-spacing: 2px;">典籍名录</th>
          <th style="border-right: 1px solid rgba(255,255,255,0.2); padding: 10px 12px; font-weight: 700; color: #ffffff; letter-spacing: 2px;">朝代作者</th>
          <th style="padding: 10px 12px; font-weight: 700; color: #ffffff; letter-spacing: 2px;">传世名句摘录</th>
        </tr>
      </thead>
      <tbody>
        <tr style="background-color: #ffffff; border-bottom: 1px solid #e7dfd5;">
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; font-weight: 700; color: #991b1b;">《道德经》</td>
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; color: #451a03;">春秋 · 老子</td>
          <td style="padding: 11px 14px; color: #292524; text-align: left;">“上善若水，水善利万物而不争。”</td>
        </tr>
        <tr style="background-color: #faf7f2; border-bottom: 1px solid #e7dfd5;">
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; font-weight: 700; color: #991b1b;">《南华经》</td>
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; color: #451a03;">战国 · 庄周</td>
          <td style="padding: 11px 14px; color: #292524; text-align: left;">“北冥有鱼，其名为鲲，鲲之大不知其几千里也。”</td>
        </tr>
        <tr style="background-color: #ffffff;">
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; font-weight: 700; color: #991b1b;">《世说新语》</td>
          <td style="border-right: 1px solid #e7dfd5; padding: 11px 12px; color: #451a03;">南朝 · 刘义庆</td>
          <td style="padding: 11px 14px; color: #292524; text-align: left;">“未若柳絮因风起。”</td>
        </tr>
      </tbody>
    </table>
  </div>
</section>`
  },
  {
    id: 'tbl-handdrawn-planner-card',
    name: '暖杏手账·周习惯打卡记录表',
    description: '柔和暖黄表头 + 干净浅石格线 + 统一几何打卡符号',
    tag: '暖黄手账',
    styleCategory: 'fresh',
    previewHtml: `<div style="border:1px solid #e7e5e4;border-radius:8px;overflow:hidden;font-size:10px;background:#fff;"><div style="background:#fef3c7;padding:3px 6px;font-weight:700;color:#78350f;display:flex;justify-content:space-between;"><span>周习惯打卡</span><span>W12</span></div><table style="width:100%;border-collapse:collapse;text-align:center;"><tr><td style="padding:3px;font-weight:600;text-align:left;">早起阅读</td><td style="color:#059669;font-weight:700;">✓</td><td style="color:#059669;font-weight:700;">✓</td><td style="color:#cbd5e1;">—</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #e7e5e4; border-radius: 10px; background: #ffffff; overflow: hidden; clear: both;" data-material="true">
  <div style="background-color: #fef3c7; padding: 11px 16px; border-bottom: 1px solid #fde68a; display: flex; align-items: center; justify-content: space-between;">
    <span style="font-size: 14.5px; font-weight: 700; color: #78350f; letter-spacing: 0.4px;">本周习惯打卡记录</span>
    <span style="font-size: 11.5px; font-weight: 600; color: #92400e; background: #ffffff; border: 1px solid #fde68a; padding: 2px 8px; border-radius: 4px; font-variant-numeric: tabular-nums;">MON – FRI</span>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 13.5px; text-align: center; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #fffbeb; color: #57534e; border-bottom: 1px solid #e7e5e4;">
        <th style="border-right: 1px solid #e7e5e4; padding: 9px 12px; font-weight: 700; text-align: left;">习惯项目</th>
        <th style="border-right: 1px solid #f5f5f4; padding: 9px 8px; font-weight: 600;">周一</th>
        <th style="border-right: 1px solid #f5f5f4; padding: 9px 8px; font-weight: 600;">周二</th>
        <th style="border-right: 1px solid #f5f5f4; padding: 9px 8px; font-weight: 600;">周三</th>
        <th style="border-right: 1px solid #f5f5f4; padding: 9px 8px; font-weight: 600;">周四</th>
        <th style="padding: 9px 8px; font-weight: 600;">周五</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #f5f5f4;">
        <td style="border-right: 1px solid #e7e5e4; padding: 10px 12px; font-weight: 600; color: #292524; text-align: left;">晨间阅读 30 分钟</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
      </tr>
      <tr style="border-bottom: 1px solid #f5f5f4; background: #fafaf9;">
        <td style="border-right: 1px solid #e7e5e4; padding: 10px 12px; font-weight: 600; color: #292524; text-align: left;">户外慢跑 5 公里</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #cbd5e1;">—</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #cbd5e1;">—</td>
        <td style="padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
      </tr>
      <tr>
        <td style="border-right: 1px solid #e7e5e4; padding: 10px 12px; font-weight: 600; color: #292524; text-align: left;">每日复盘与写作</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="border-right: 1px solid #f5f5f4; padding: 10px 8px; color: #059669; font-weight: 700;">✓</td>
        <td style="padding: 10px 8px; color: #cbd5e1;">—</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-minimal-luxury-clean',
    name: '极简大刊·无纵线三线数据表',
    description: '学术与刊物经典三线表 + 宽裕留白 + 等宽数字右对齐',
    tag: '大刊极简',
    styleCategory: 'minimal',
    previewHtml: `<table style="width:100%;border-collapse:collapse;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;font-size:10px;font-variant-numeric:tabular-nums;"><thead><tr style="border-bottom:1px solid #0f172a;"><th style="padding:3px 4px;text-align:left;">核心指标</th><th style="padding:3px 4px;text-align:right;">Q3</th><th style="padding:3px 4px;text-align:right;">环比</th></tr></thead><tbody><tr><td style="padding:3px 4px;">活跃用户</td><td style="text-align:right;">12.4万</td><td style="text-align:right;color:#059669;font-weight:700;">+18.4%</td></tr></tbody></table>`,
    render: () => `<section style="margin: 28px 0; overflow-x: auto; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 14px; text-align: left; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="border-bottom: 1px solid #0f172a; color: #0f172a;">
        <th style="padding: 12px 14px; font-weight: 700; letter-spacing: 0.4px;">核心指标</th>
        <th style="padding: 12px 14px; font-weight: 700; text-align: right;">Q3</th>
        <th style="padding: 12px 14px; font-weight: 700; text-align: right;">Q4</th>
        <th style="padding: 12px 14px; font-weight: 700; text-align: right;">环比变化</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 14px; font-weight: 500; color: #1e293b;">月活跃创作者 (MAU)</td>
        <td style="padding: 11px 14px; text-align: right; color: #64748b;">124,000</td>
        <td style="padding: 11px 14px; text-align: right; color: #0f172a; font-weight: 600;">146,800</td>
        <td style="padding: 11px 14px; text-align: right; color: #059669; font-weight: 700;">+18.4%</td>
      </tr>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 14px; font-weight: 500; color: #1e293b;">平均发文耗时</td>
        <td style="padding: 11px 14px; text-align: right; color: #64748b;">18.5 min</td>
        <td style="padding: 11px 14px; text-align: right; color: #0f172a; font-weight: 600;">11.2 min</td>
        <td style="padding: 11px 14px; text-align: right; color: #059669; font-weight: 700;">-39.5%</td>
      </tr>
      <tr>
        <td style="padding: 11px 14px; font-weight: 500; color: #1e293b;">用户净推荐值 (NPS)</td>
        <td style="padding: 11px 14px; text-align: right; color: #64748b;">64.2</td>
        <td style="padding: 11px 14px; text-align: right; color: #0f172a; font-weight: 600;">71.8</td>
        <td style="padding: 11px 14px; text-align: right; color: #059669; font-weight: 700;">+7.6 pt</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-aurora-gradient-eval',
    name: '深石钴蓝·多维产品评测打分表',
    description: '深石板表头 + 钴蓝高光推荐列 + 精确数字评分对齐',
    tag: '多维评测',
    styleCategory: 'business',
    previewHtml: `<table style="width:100%;border-collapse:collapse;font-size:10px;text-align:center;font-variant-numeric:tabular-nums;"><thead><tr style="background:#1e293b;color:#fff;"><th style="padding:3px 5px;text-align:left;">维度</th><th style="padding:3px 5px;color:#cbd5e1;">方案 A</th><th style="padding:3px 5px;background:#2563eb;color:#fff;">首选方案</th></tr></thead><tbody><tr><td style="padding:3px 5px;text-align:left;">保真度</td><td style="color:#64748b;">7.8</td><td style="color:#1d4ed8;font-weight:700;background:#eff6ff;">9.6 / 10</td></tr></tbody></table>`,
    render: () => `<section style="margin: 24px 0; border-radius: 10px; overflow: hidden; border: 1px solid #cbd5e1; background: #ffffff; clear: both;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 13.5px; text-align: center; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background-color: #1e293b; color: #ffffff;">
        <th style="padding: 12px 16px; font-weight: 700; color: #ffffff; text-align: left;">评测维度</th>
        <th style="padding: 12px 12px; font-weight: 600; color: #cbd5e1;">方案 A</th>
        <th style="padding: 12px 12px; font-weight: 600; color: #cbd5e1;">方案 B</th>
        <th style="padding: 12px 14px; font-weight: 700; color: #ffffff; background: #2563eb;">推荐方案</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">排版粘贴保真度</td>
        <td style="padding: 11px 12px; color: #64748b;">7.6 / 10</td>
        <td style="padding: 11px 12px; color: #64748b;">8.4 / 10</td>
        <td style="padding: 11px 14px; color: #1d4ed8; font-weight: 700; background: #eff6ff;">9.6 / 10</td>
      </tr>
      <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">多渠道同步能力</td>
        <td style="padding: 11px 12px; color: #94a3b8;">手动复制</td>
        <td style="padding: 11px 12px; color: #64748b;">部分支持</td>
        <td style="padding: 11px 14px; color: #059669; font-weight: 700; background: #eff6ff;">✓ 自动化同步</td>
      </tr>
      <tr>
        <td style="padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b;">组件规范与复用</td>
        <td style="padding: 11px 12px; color: #64748b;">基础样式</td>
        <td style="padding: 11px 12px; color: #64748b;">少量预设</td>
        <td style="padding: 11px 14px; color: #1d4ed8; font-weight: 700; background: #eff6ff;">9.4 / 10</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-macaron-faq-qa',
    name: '素灰分栏·Q&A 常见问答速查表',
    description: '统一浅灰提问列 + 纯白解答列 + 编号索引清晰易扫读',
    tag: '问答速查',
    styleCategory: 'fresh',
    previewHtml: `<div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;font-size:10px;background:#fff;"><div style="background:#f8fafc;padding:3px 6px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">常见问题速查 (FAQ)</div><table style="width:100%;border-collapse:collapse;"><tr><td style="padding:3px 5px;background:#f8fafc;color:#1e293b;font-weight:600;width:36%;border-right:1px solid #e2e8f0;">Q1 · 格式会乱吗？</td><td style="padding:3px 5px;color:#475569;">内联样式稳定兼容。</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff; clear: both;" data-material="true">
  <div style="background: #f8fafc; padding: 11px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 700; font-size: 14.5px; color: #0f172a; letter-spacing: 0.3px;">
    常见问题速查 (FAQ)
  </div>
  <table style="width: 100%; border-collapse: collapse; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 13.5px; text-align: left; margin: 0; box-sizing: border-box;">
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px 14px; background: #f8fafc; color: #0f172a; font-weight: 600; width: 32%; border-right: 1px solid #e2e8f0; vertical-align: top;"><span style="color: #2563eb; font-weight: 700; margin-right: 4px;">Q1</span>复制进公众号格式会错位吗？</td>
        <td style="padding: 12px 16px; background: #ffffff; color: #334155; line-height: 1.65;">不会。所有排版与素材均输出内联样式，粘贴后可直接保持原有视觉效果。</td>
      </tr>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px 14px; background: #f8fafc; color: #0f172a; font-weight: 600; border-right: 1px solid #e2e8f0; vertical-align: top;"><span style="color: #2563eb; font-weight: 700; margin-right: 4px;">Q2</span>支持哪些代码高亮主题？</td>
        <td style="padding: 12px 16px; background: #ffffff; color: #334155; line-height: 1.65;">内置 Atom One Dark、GitHub Light、Monokai、VS Code 等多款主流配色方案。</td>
      </tr>
      <tr>
        <td style="padding: 12px 14px; background: #f8fafc; color: #0f172a; font-weight: 600; border-right: 1px solid #e2e8f0; vertical-align: top;"><span style="color: #2563eb; font-weight: 700; margin-right: 4px;">Q3</span>文章内容会上传到服务器吗？</td>
        <td style="padding: 12px 16px; background: #ffffff; color: #334155; line-height: 1.65;">草稿与个人配置默认仅保存在本地浏览器，不主动上传云端。</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-redbook-checkin-routine',
    name: '玫瑰陶粉·轻盈每日餐单表',
    description: '低饱和玫瑰淡粉表头 + 清爽热量右对齐 + 杂志感食谱排布',
    tag: '轻盈食谱',
    styleCategory: 'fresh',
    previewHtml: `<div style="border:1px solid #f5d0d8;border-radius:8px;overflow:hidden;font-size:10px;background:#fff;font-variant-numeric:tabular-nums;"><div style="background:#fdf2f4;color:#9f1239;padding:3px 6px;font-weight:700;border-bottom:1px solid #f5d0d8;">每日轻食计划</div><table style="width:100%;border-collapse:collapse;"><tr><td style="color:#be123c;font-weight:600;padding:3px 5px;">早餐</td><td style="padding:3px 5px;color:#44403c;">水煮蛋 + 全麦</td><td style="color:#9f1239;padding:3px 5px;text-align:right;">220 kcal</td></tr></table></div>`,
    render: () => `<section style="margin: 24px 0; border: 1px solid #f5d0d8; border-radius: 10px; overflow: hidden; background: #ffffff; clear: both;" data-material="true">
  <div style="background-color: #fdf2f4; padding: 12px 18px; border-bottom: 1px solid #f5d0d8; display: flex; align-items: center; justify-content: space-between;">
    <span style="color: #881337; font-size: 15px; font-weight: 700; letter-spacing: 0.4px;">每日轻食餐单参考</span>
    <span style="color: #9f1239; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums;">全天约 1,150 kcal</span>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; font-size: 13.5px; text-align: left; font-variant-numeric: tabular-nums; margin: 0; box-sizing: border-box;">
    <thead>
      <tr style="background: #fff9fa; color: #9f1239; border-bottom: 1px solid #fce7f3;">
        <th style="padding: 10px 16px; font-weight: 700; width: 24%;">餐次</th>
        <th style="padding: 10px 14px; font-weight: 700; width: 54%;">搭配内容</th>
        <th style="padding: 10px 16px; font-weight: 700; width: 22%; text-align: right;">参考热量</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #fce7f3;">
        <td style="padding: 11px 16px; font-weight: 600; color: #9f1239;">早餐 · 08:00</td>
        <td style="padding: 11px 14px; color: #3f3f46;">黑咖啡 + 水煮蛋 1 枚 + 全麦吐司 1 片</td>
        <td style="padding: 11px 16px; color: #be123c; font-weight: 600; text-align: right;">260 kcal</td>
      </tr>
      <tr style="border-bottom: 1px solid #fce7f3; background: #fffcfd;">
        <td style="padding: 11px 16px; font-weight: 600; color: #9f1239;">午餐 · 12:30</td>
        <td style="padding: 11px 14px; color: #3f3f46;">杂粮饭半碗 + 嫩煎鸡胸肉 150g + 清炒西兰花</td>
        <td style="padding: 11px 16px; color: #be123c; font-weight: 600; text-align: right;">540 kcal</td>
      </tr>
      <tr>
        <td style="padding: 11px 16px; font-weight: 600; color: #9f1239;">晚餐 · 18:00</td>
        <td style="padding: 11px 14px; color: #3f3f46;">无糖希腊酸奶 150g + 蓝莓与小番茄</td>
        <td style="padding: 11px 16px; color: #be123c; font-weight: 600; text-align: right;">350 kcal</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  // ── 高定大刊 · 表格新批次 ──
  {
    id: 'tbl-atelier-booktabs',
    name: '高定 · 纽约客学术三线表',
    description: '纯正 Booktabs 三线表：上下 2px 墨黑粗线 + 无竖框线 + 棕褐等宽重点数据',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#faf7f2;padding:10px 12px;"><table style="width:100%;border-collapse:collapse;border-top:2px solid #181512;border-bottom:2px solid #181512;font-size:11.5px;font-variant-numeric:tabular-nums;"><thead><tr style="border-bottom:1px solid #181512;"><th style="padding:6px 4px;text-align:left;color:#181512;font-weight:700;">指标</th><th style="padding:6px 4px;text-align:left;color:#181512;font-weight:700;">基准</th><th style="padding:6px 4px;text-align:right;color:#181512;font-weight:700;">增幅</th></tr></thead><tbody><tr style="border-bottom:1px solid #e7e2d8;"><td style="padding:6px 4px;color:#181512;font-weight:600;">深度完读率</td><td style="padding:6px 4px;color:#57534e;">42.0%</td><td style="padding:6px 4px;text-align:right;color:#8a5a36;font-weight:700;">+18.4%</td></tr><tr><td style="padding:6px 4px;color:#181512;font-weight:600;">收藏转发比</td><td style="padding:6px 4px;color:#57534e;">6.8%</td><td style="padding:6px 4px;text-align:right;color:#8a5a36;font-weight:700;">+9.2%</td></tr></tbody></table></div>`,
    render: () => `<section style="margin: 26px 0; padding: 16px 18px; background-color: #faf7f2; clear: both; box-sizing: border-box;" data-material="true" data-tag="table">
  <section style="font-size: 11px; letter-spacing: 1.8px; color: #8a5a36; font-weight: 600; margin-bottom: 10px; font-family: 'Songti SC', Georgia, serif;">表一　核心数据对照</section>
  <table style="width: 100%; border-collapse: collapse; border-top: 2px solid #181512; border-bottom: 2px solid #181512; border-left: none; border-right: none; font-size: 13.5px; font-variant-numeric: tabular-nums; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;">
    <thead>
      <tr style="border-bottom: 1px solid #181512;">
        <th style="border: none; border-bottom: 1px solid #181512; padding: 10px 8px 10px 0; text-align: left; font-weight: 700; font-size: 12.5px; letter-spacing: 0.8px; color: #181512;">评估维度</th>
        <th style="border: none; border-bottom: 1px solid #181512; padding: 10px 8px; text-align: left; font-weight: 700; font-size: 12.5px; letter-spacing: 0.8px; color: #181512;">旧版基线</th>
        <th style="border: none; border-bottom: 1px solid #181512; padding: 10px 0 10px 8px; text-align: right; font-weight: 700; font-size: 12.5px; letter-spacing: 0.8px; color: #181512;">改版表现</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e7e2d8;">
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 8px 10px 0; color: #181512; font-weight: 600;">深度完读率</td>
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 8px; color: #57534e;">42.0%</td>
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 0 10px 8px; text-align: right; color: #8a5a36; font-weight: 700;">60.4%</td>
      </tr>
      <tr style="border-bottom: 1px solid #e7e2d8;">
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 8px 10px 0; color: #181512; font-weight: 600;">平均停留时长</td>
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 8px; color: #57534e;">02:14</td>
        <td style="border: none; border-bottom: 1px solid #e7e2d8; padding: 10px 0 10px 8px; text-align: right; color: #8a5a36; font-weight: 700;">03:48</td>
      </tr>
      <tr>
        <td style="border: none; padding: 10px 8px 10px 0; color: #181512; font-weight: 600;">收藏转发比</td>
        <td style="border: none; padding: 10px 8px; color: #57534e;">6.8%</td>
        <td style="border: none; padding: 10px 0 10px 8px; text-align: right; color: #8a5a36; font-weight: 700;">16.0%</td>
      </tr>
    </tbody>
  </table>
</section>`
  },
  {
    id: 'tbl-atelier-gallery-spec',
    name: '高定 · 暗夜画册参数表',
    description: '哑光曜石底面 + 香槟金上下细轨 + 象牙白精排参数，典藏画册规格表',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#161618;border-top:1.5px solid #c8a46b;border-bottom:1.5px solid #c8a46b;"><table style="width:100%;border-collapse:collapse;font-size:11.5px;background-color:#161618;"><thead><tr style="background-color:#1e1e21;border-bottom:1px solid #352f25;"><th style="padding:7px 10px;text-align:left;color:#c8a46b;font-weight:600;letter-spacing:1.4px;">条目</th><th style="padding:7px 10px;text-align:left;color:#f1ebe0;font-weight:600;letter-spacing:1.4px;">说明</th></tr></thead><tbody><tr style="border-bottom:1px solid #26262a;"><td style="padding:7px 10px;background-color:#1a1a1d;color:#c8a46b;font-weight:600;width:36%;border-right:1px solid #26262a;">版次年代</td><td style="padding:7px 10px;color:#e6e0d5;">二零二六 · 典藏初版</td></tr><tr><td style="padding:7px 10px;background-color:#1a1a1d;color:#c8a46b;font-weight:600;border-right:1px solid #26262a;">装帧工艺</td><td style="padding:7px 10px;color:#e6e0d5;">哑光特种黑卡 · 烫香槟金</td></tr></tbody></table></div>`,
    render: () => `<section style="margin: 26px 0; background-color: #161618; border-top: 1.5px solid #c8a46b; border-bottom: 1.5px solid #c8a46b; border-left: 1px solid #2a2722; border-right: 1px solid #2a2722; clear: both; box-sizing: border-box;" data-material="true" data-tag="table">
  <table style="width: 100%; border-collapse: collapse; border: none; font-size: 13.5px; font-variant-numeric: tabular-nums; margin: 0; background-color: #161618;">
    <thead>
      <tr style="background-color: #1e1e21;">
        <th style="border: none; border-bottom: 1px solid #352f25; padding: 11px 14px; text-align: left; color: #c8a46b; font-weight: 600; font-size: 12px; letter-spacing: 2px; width: 32%; font-family: 'Songti SC', Georgia, serif;">条目</th>
        <th style="border: none; border-bottom: 1px solid #352f25; padding: 11px 14px; text-align: left; color: #f1ebe0; font-weight: 600; font-size: 12px; letter-spacing: 2px; font-family: 'Songti SC', Georgia, serif;">说明</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #26262a;">
        <td style="border: none; border-bottom: 1px solid #26262a; border-right: 1px solid #26262a; padding: 10px 14px; background-color: #1a1a1d; color: #c8a46b; font-weight: 600; font-family: 'Songti SC', 'Noto Serif SC', serif;">编目版次</td>
        <td style="border: none; border-bottom: 1px solid #26262a; padding: 10px 14px; background-color: #161618; color: #e6e0d5;">二零二六 · 典藏初版</td>
      </tr>
      <tr style="border-bottom: 1px solid #26262a;">
        <td style="border: none; border-bottom: 1px solid #26262a; border-right: 1px solid #26262a; padding: 10px 14px; background-color: #1a1a1d; color: #c8a46b; font-weight: 600; font-family: 'Songti SC', 'Noto Serif SC', serif;">材质工艺</td>
        <td style="border: none; border-bottom: 1px solid #26262a; padding: 10px 14px; background-color: #161618; color: #e6e0d5;">180g 哑光特种黑卡 · 烫香槟金</td>
      </tr>
      <tr>
        <td style="border: none; border-right: 1px solid #26262a; padding: 10px 14px; background-color: #1a1a1d; color: #c8a46b; font-weight: 600; font-family: 'Songti SC', 'Noto Serif SC', serif;">阅读建议</td>
        <td style="border: none; padding: 10px 14px; background-color: #161618; color: #e6e0d5;">全文约 2,800 字 · 建议静心精读</td>
      </tr>
    </tbody>
  </table>
</section>`
  }
];

// ── 文章全局头尾挂件模版 ──
export const headerWidgetTemplates = [
  {
    id: 'none',
    name: '无顶部导读',
    description: '文章最上方不插入导读卡片',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="color:#94a3b8;font-size:12px;text-align:center;padding:6px;">不添加顶部导读挂件</div>`,
    render: () => ''
  },
  {
    id: 'hdr-135-guide-card',
    name: '静谧青竹·专栏导读卡',
    description: '青竹左轨 + 清朗纸面与阅读时长，支持配图与摘要自定义',
    tag: '绿色导读卡',
    styleCategory: 'fresh',
    previewHtml: `<div style="background-color:#f6faf7;border:1px solid #cce3d5;border-left:3px solid #15803d;border-radius:8px;padding:10px 12px;font-size:11px;color:#14532d;"><div style="font-size:10px;color:#15803d;font-weight:700;margin-bottom:3px;">专栏导读 · 约 5 分钟</div><div style="color:#1e392a;">系统梳理方法论与落地步骤</div></div>`,
    render: (options = {}) => {
      const badge = escapeWidgetHtml(options.badge || '专栏导读');
      const readTime = escapeWidgetHtml(options.readTime || '5 分钟');
      const summary = escapeWidgetMultiline(options.summary || '本文系统梳理了从底层逻辑到实操落地的完整方法，建议收藏后结合实际场景对照阅读。');
      const safeImage = sanitizeWidgetImageUrl(options.imageUrl);
      return `<section style="margin: 0 0 24px 0; padding: 16px 18px; background-color: #f6faf7; border: 1px solid #cce3d5; border-left: 3.5px solid #15803d; border-radius: 10px; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent; margin-bottom: 10px;">
    <tbody><tr>
      <td style="padding: 0; border: none; background-color: transparent; vertical-align: middle;">
        <span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background-color: #15803d; vertical-align: middle; margin-right: 6px;"></span>
        <span style="font-size: 12px; font-weight: 700; color: #15803d; letter-spacing: 0.8px; vertical-align: middle;">${badge}</span>
      </td>
      <td style="padding: 0; border: none; background-color: transparent; text-align: right; vertical-align: middle;">
        <span style="font-size: 11.5px; color: #3f6b53; font-variant-numeric: tabular-nums;">约 ${readTime}</span>
      </td>
    </tr></tbody>
  </table>
  <table style="width: 100%; border-collapse: collapse; border: none; border-top: 1px solid #dceee2; background-color: transparent;">
    <tbody><tr>
      <td style="padding: 10px 0 0; border: none; background-color: transparent; vertical-align: top;">
        <p style="font-size: 14px; line-height: 1.78; color: #163020; margin: 0; word-break: break-word;">${summary}</p>
      </td>${safeImage ? `<td style="width: 72px; padding: 10px 0 0 14px; border: none; background-color: transparent; vertical-align: top; text-align: right;">
        <img src="${escapeWidgetHtml(safeImage)}" alt="${badge}" style="width: 58px; height: 58px; border-radius: 8px; object-fit: cover; display: block; border: 1px solid #cce3d5;" />
      </td>` : ''}
    </tr></tbody>
  </table>
</section>`;
    }
  },
  {
    id: 'hw-tldr-summary',
    name: '墨韵刊首·核心要点速览',
    description: '瑞士刊物三点黑线眉栏 + 柔白纸面，直切文章核心结论',
    tag: '要点导读',
    styleCategory: 'business',
    previewHtml: `<div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-top:2.5px solid #111827;border-radius:6px;padding:10px 12px;font-size:11px;color:#111827;"><div style="font-weight:700;margin-bottom:3px;">核心要点 · 1 分钟速览</div><div style="color:#4b5563;font-size:10.5px;">一分钟快速把握全文关键结论</div></div>`,
    render: (options = {}) => {
      const title = escapeWidgetHtml(options.title || '核心要点');
      const readTime = escapeWidgetHtml(options.readTime || '1 分钟速览');
      const summary = escapeWidgetMultiline(options.summary || '通过结构化排版与统一视觉规范，减少多平台发布时的重复调整成本，让阅读焦点回到内容本身。');
      const safeImage = sanitizeWidgetImageUrl(options.imageUrl);
      return `<section style="margin: 0 0 24px 0; padding: 16px 20px; background-color: #f9fafb; border: 1px solid #e5e7eb; border-top: 3px solid #111827; border-radius: 0 0 10px 10px; box-sizing: border-box;" data-material="true">
  ${safeImage ? `<div style="margin-bottom: 12px; border-radius: 6px; overflow: hidden; border: 1px solid #e5e7eb;"><img src="${escapeWidgetHtml(safeImage)}" alt="${title}" style="width: 100%; max-height: 170px; object-fit: cover; display: block;" /></div>` : ''}
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent; margin-bottom: 8px;">
    <tbody><tr>
      <td style="padding: 0; border: none; background-color: transparent; vertical-align: middle;">
        <span style="display: inline-block; width: 6px; height: 6px; background-color: #111827; vertical-align: middle; margin-right: 7px;"></span>
        <span style="font-size: 12.5px; font-weight: 700; color: #111827; letter-spacing: 0.8px; vertical-align: middle;">${title}</span>
      </td>
      <td style="padding: 0; border: none; background-color: transparent; text-align: right; vertical-align: middle;">
        <span style="font-size: 11px; color: #6b7280; letter-spacing: 0.4px;">${readTime}</span>
      </td>
    </tr></tbody>
  </table>
  <p style="margin: 0; font-size: 14px; color: #374151; line-height: 1.78; word-break: break-word;">${summary}</p>
</section>`;
    }
  },
  {
    id: 'hdr-simple-indigo',
    name: '上下细线·极简阅读提示栏',
    description: '深墨顶线 + 轻盈留白夹排，适合随笔、专栏合集提示',
    tag: '极简导读',
    styleCategory: 'business',
    previewHtml: `<div style="border-top:1.5px solid #1e293b;border-bottom:1px solid #e2e8f0;padding:8px 4px;font-size:11px;color:#334155;"><span style="color:#64748b;font-weight:700;margin-right:6px;">阅读提示</span><span>收录于专栏合集</span></div>`,
    render: (options = {}) => {
      const badge = escapeWidgetHtml(options.badge || '阅读提示');
      const guideText = escapeWidgetMultiline(options.guideText || '本文已收录至专栏合集，建议配合文末参考清单一起阅读。');
      const safeImage = sanitizeWidgetImageUrl(options.imageUrl);
      return `<section style="margin: 0 0 24px 0; padding: 14px 4px; border-top: 1.5px solid #1e293b; border-bottom: 1px solid #cbd5e1; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent;">
    <tbody><tr>
      ${safeImage ? `<td style="width: 52px; padding: 0 12px 0 0; border: none; background-color: transparent; vertical-align: middle;"><img src="${escapeWidgetHtml(safeImage)}" alt="${badge}" style="width: 42px; height: 42px; border-radius: 6px; object-fit: cover; display: block; border: 1px solid #e2e8f0;" /></td>` : ''}
      <td style="padding: 0; border: none; background-color: transparent; vertical-align: middle;">
        <div style="font-size: 11px; font-weight: 700; color: #64748b; letter-spacing: 1.4px; margin-bottom: 4px;">${badge}</div>
        <div style="font-size: 13.5px; color: #334155; line-height: 1.72; word-break: break-word;">${guideText}</div>
      </td>
    </tr></tbody>
  </table>
</section>`;
    }
  },
  // ── 高定大刊 · 顶部导读 ──
  {
    id: 'hw-atelier-masthead',
    name: '高定 · 纽约客卷首报头导读',
    description: '居中宋体刊首题名 + 双轨期号栏 + 棉纸导读语，古典纸媒开篇仪式感',
    tag: '纽约客报刊',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#faf7f2;border-top:2px solid #181512;border-bottom:1px solid #181512;padding:9px 11px;text-align:center;"><div style="font-size:13.5px;font-weight:700;letter-spacing:3.5px;color:#181512;font-family:'Songti SC',Georgia,serif;margin-bottom:5px;">卷首导读</div><div style="font-size:10px;letter-spacing:1.4px;color:#8a5a36;border-top:1px solid #dfd6c7;border-bottom:1px solid #dfd6c7;padding:3px 0;margin-bottom:6px;">第一期 · 约 6 分钟</div><div style="font-size:11.5px;color:#2e2924;line-height:1.72;font-family:'Songti SC',serif;text-align:left;">本期聚焦纸墨排版秩序与深度长文的视觉呼吸感。</div></div>`,
    render: (options = {}) => {
      const title = escapeWidgetHtml(options.title || '卷首导读');
      const issueLabel = escapeWidgetHtml(options.issueLabel || '第一期 · 专论');
      const readTime = escapeWidgetHtml(options.readTime || '约 6 分钟');
      const guideText = escapeWidgetMultiline(options.guideText || '本期聚焦内容结构与出版物级视觉秩序，建议留出片刻安静时光完整阅读。');
      const safeImage = sanitizeWidgetImageUrl(options.imageUrl);
      return `<section style="margin: 0 0 28px 0; background-color: #faf7f2; border-top: 2px solid #181512; border-bottom: 1px solid #181512; padding: 16px 18px; clear: both; box-sizing: border-box;" data-material="true">
  <section style="text-align: center; font-size: 16px; font-weight: 700; letter-spacing: 4.5px; color: #181512; font-family: 'Songti SC', 'Noto Serif SC', Georgia, serif; margin-bottom: 10px;">${title}</section>
  <table style="width: 100%; border-collapse: collapse; border: none; border-top: 1px solid #dfd6c7; border-bottom: 1px solid #dfd6c7; margin: 0 0 12px 0;">
    <tbody>
      <tr>
        <td style="padding: 5px 0; border: none; text-align: left; font-size: 11px; font-weight: 600; letter-spacing: 1.6px; color: #8a5a36; font-family: 'Songti SC', Georgia, serif;">${issueLabel}</td>
        <td style="padding: 5px 0; border: none; text-align: right; font-size: 11px; color: #756b5f; font-variant-numeric: tabular-nums; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;">阅读时长 ${readTime}</td>
      </tr>
    </tbody>
  </table>
  ${safeImage ? `<div style="margin-bottom: 12px; border: 1px solid #dfd6c7; padding: 3px; background-color: #ffffff;"><img src="${escapeWidgetHtml(safeImage)}" alt="${title}" style="width: 100%; max-height: 180px; object-fit: cover; display: block;" /></div>` : ''}
  <section style="font-size: 14.5px; color: #2e2924; line-height: 1.9; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; word-break: break-word;">${guideText}</section>
</section>`;
    }
  }
];

export const footerWidgetTemplates = [
  {
    id: 'none',
    name: '无文末挂件',
    description: '文章最下方不插入额外挂件',
    tag: '默认',
    styleCategory: 'all',
    previewHtml: `<div style="color:#94a3b8;font-size:12px;text-align:center;padding:6px;">不添加文末挂件</div>`,
    render: () => ''
  },
  {
    id: 'f-135-triple-like',
    name: '文末互动引导',
    description: '温润卡片三连互动引导，支持自定义导语与署名配图',
    tag: '文末互动',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:10px;background-color:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;font-size:11px;text-align:center;color:#292524;">如果这篇内容对你有帮助<br/><span style="color:#78716c;font-size:10px;">点赞支持 · 点亮在看 · 转发分享</span></div>`,
    render: (options = {}) => buildTripleLikeFooter(options)
  },
  {
    id: 'f-135-qrcode-card',
    name: '公众号二维码卡',
    description: '支持上传专属二维码与自定义引导文案的关注名片',
    tag: '二维码关注卡',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:10px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:11px;color:#0f172a;">扫码关注公众号　｜　上传专属二维码</div>`,
    render: (options = {}) => buildQrFollowFooter(options)
  },
  {
    id: 'fw-social-matrix',
    name: '多平台关注引导',
    description: '用克制标签阵列展示你的公众号、知乎、掘金或 GitHub',
    tag: '多平台关注',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:10px;border-top:2px solid #18181b;border-bottom:1px solid #e4e4e7;font-size:11px;text-align:center;color:#27272a;">微信公众号 · 知乎专栏 · 稀土掘金 · GitHub</div>`,
    render: (options = {}) => buildSocialMatrixFooter(options)
  },
  {
    id: 'f-author-cta',
    name: '作者简介卡',
    description: '支持上传圆形头像、署名简介与专栏引导',
    tag: '作者名片',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:10px;background-color:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;font-size:11px;color:#1c1917;">作者专栏 · 程序员小富 · 关注专栏 →</div>`,
    render: (options = {}) => buildAuthorFooter(options)
  },
  {
    id: 'f-previous-articles',
    name: '往期文章推荐',
    description: '支持自定义往期标题、链接与封面头图的阅读清单',
    tag: '往期推荐',
    styleCategory: 'minimal',
    previewHtml: `<div style="padding:10px;background-color:#ffffff;border:1px solid #e4e4e7;border-top:2px solid #18181b;border-radius:8px;font-size:11px;color:#18181b;">往期推荐 · 01 文章标题 ↗</div>`,
    render: (options = {}) => buildPreviousArticlesFooter(options)
  },
  // ── 高定大刊 · 文末组件 ──
  {
    id: 'fw-atelier-colophon',
    name: '高定 · 暗夜画册典藏尾签',
    description: '哑光曜石封底卡片 + 香槟金细眉线 + 象牙白编后记，支持署名与印章图',
    tag: '暗夜画册',
    styleCategory: 'atelier',
    previewHtml: `<div style="background-color:#161618;border:1px solid #2c2a26;padding:12px 14px;"><div style="font-size:10.5px;letter-spacing:2.4px;color:#c8a46b;font-weight:600;margin-bottom:5px;font-family:'Songti SC',serif;">编后记</div><div style="font-size:12px;color:#e6e0d5;line-height:1.78;font-family:'Songti SC',serif;">感谢读至此处。若本文对你有所启发，欢迎收藏或转给同路人。</div></div>`,
    render: (options = {}) => {
      const badge = escapeWidgetHtml(options.badge || '编后记');
      const author = escapeWidgetHtml(options.author || '编辑部出品');
      const note = escapeWidgetMultiline(options.note || '感谢读至此处。我们持续关注深度思考、设计秩序与长期主义，欢迎星标或分享给同路人。');
      const edition = escapeWidgetHtml(options.edition || '二零二六');
      const safeAvatar = sanitizeWidgetImageUrl(options.avatarUrl || options.imageUrl);
      return `<section style="margin: 36px 0 12px 0; background-color: #161618; border: 1px solid #2c2a26; border-top: 2px solid #c8a46b; border-radius: 6px; padding: 20px 22px 18px; clear: both; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; margin: 0 0 12px 0;">
    <tbody>
      <tr>
        <td style="padding: 0; border: none; text-align: left; font-size: 11.5px; font-weight: 600; letter-spacing: 2.6px; color: #c8a46b; font-family: 'Songti SC', Georgia, serif;">${badge}</td>
        <td style="padding: 0; border: none; text-align: right; font-size: 10.5px; letter-spacing: 2px; color: #8c8579; font-family: 'Songti SC', Georgia, serif;">${edition}</td>
      </tr>
    </tbody>
  </table>
  <section style="font-size: 14px; color: #e6e0d5; line-height: 1.92; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif; margin-bottom: 14px; word-break: break-word;">${note}</section>
  <table style="width: 100%; border-collapse: collapse; border: none; border-top: 1px solid #262420;">
    <tbody><tr>
      ${safeAvatar ? `<td style="width: 34px; padding: 10px 8px 0 0; border: none; vertical-align: middle;"><img src="${escapeWidgetHtml(safeAvatar)}" alt="${author}" style="width: 26px; height: 26px; border-radius: 50%; object-fit: cover; display: block; border: 1px solid #c8a46b;" /></td>` : ''}
      <td style="padding: 10px 0 0; border: none; vertical-align: middle; font-size: 11.5px; color: #c8a46b; letter-spacing: 1.2px; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;">撰文与装帧 · ${author}</td>
    </tr></tbody>
  </table>
</section>`;
    }
  }
];

// ── 背景底纹模版定义（Body Background Textures）──
export const backgroundTemplates = [
  {
    id: 'none',
    name: '极简纯色',
    description: '纯色背景，不叠加任何几何纹理，极简通透',
    tag: '极简',
    styleCategory: 'minimal',
    bgImage: 'none',
    bgSize: 'auto',
    bgPosition: '0 0',
    previewHtml: `<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#64748b;font-weight:600;">纯净单色</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#334155;">极简纯色排版内容区域</p></section>`;
    }
  },
  {
    id: 'grid',
    name: '经典淡雅网格',
    description: '20px 细腻纸面方格，克制耐看，适合长文精读',
    tag: '推荐',
    styleCategory: 'minimal',
    bgImage: 'linear-gradient(90deg, rgba(128, 138, 154, 0.14) 1px, transparent 1px), linear-gradient(0deg, rgba(128, 138, 154, 0.14) 1px, transparent 1px)',
    bgSize: '20px 20px, 20px 20px',
    bgPosition: '0 0, 0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:linear-gradient(90deg, rgba(128,138,154,0.16) 1px, transparent 1px), linear-gradient(0deg, rgba(128,138,154,0.16) 1px, transparent 1px);background-size:14px 14px;border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1e293b;font-weight:600;">20px 经典网格</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: linear-gradient(90deg, rgba(128, 138, 154, 0.14) 1px, transparent 1px), linear-gradient(0deg, rgba(128, 138, 154, 0.14) 1px, transparent 1px); background-size: 20px 20px, 20px 20px; border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#1e293b;">经典淡雅网格内容区域</p></section>`;
    }
  },
  {
    id: 'dots',
    name: '波点矩阵底纹',
    description: '18px 规整微点阵，清爽现代，适合技术与方法论文章',
    tag: '波点矩阵',
    tags: ['波点矩阵', '现代设计', '科技感', '爆款'],
    styleCategory: 'business',
    bgImage: 'radial-gradient(rgba(128, 138, 154, 0.22) 1.25px, transparent 1.25px)',
    bgSize: '18px 18px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:radial-gradient(rgba(128,138,154,0.24) 1.25px, transparent 1.25px);background-size:12px 12px;border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1e293b;font-weight:600;">波点矩阵</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: radial-gradient(rgba(128, 138, 154, 0.22) 1.25px, transparent 1.25px); background-size: 18px 18px; border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#1e293b;">波点矩阵排版内容区域</p></section>`;
    }
  },
  {
    id: 'grid-dense',
    name: '密集坐标纸底纹',
    description: '10px 紧凑坐标微格，严谨克制，适合工程笔记与复盘',
    tag: '坐标纸',
    tags: ['坐标纸', '工程', '严谨', '极客'],
    styleCategory: 'tech',
    bgImage: 'linear-gradient(90deg, rgba(128, 138, 154, 0.13) 1px, transparent 1px), linear-gradient(0deg, rgba(128, 138, 154, 0.13) 1px, transparent 1px)',
    bgSize: '10px 10px, 10px 10px',
    bgPosition: '0 0, 0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:linear-gradient(90deg, rgba(128,138,154,0.15) 1px, transparent 1px), linear-gradient(0deg, rgba(128,138,154,0.15) 1px, transparent 1px);background-size:8px 8px;border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1e293b;font-weight:600;">10px 坐标纸</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: linear-gradient(90deg, rgba(128, 138, 154, 0.13) 1px, transparent 1px), linear-gradient(0deg, rgba(128, 138, 154, 0.13) 1px, transparent 1px); background-size: 10px 10px, 10px 10px; border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#0f172a;">密集坐标格内容区域</p></section>`;
    }
  },
  {
    id: 'stripes-diag',
    name: '极简斜线纹理',
    description: '45° 细腻斜纹，打破平面单调，保留纸张触感',
    tag: '极简斜纹',
    tags: ['斜纹', '纸质感', '高级'],
    styleCategory: 'minimal',
    bgImage: 'repeating-linear-gradient(45deg, rgba(128, 138, 154, 0.12) 0px, rgba(128, 138, 154, 0.12) 1px, transparent 1px, transparent 11px)',
    bgSize: 'auto',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:repeating-linear-gradient(45deg, rgba(128,138,154,0.14) 0, rgba(128,138,154,0.14) 1px, transparent 1px, transparent 9px);border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1e293b;font-weight:600;">45° 极简斜纹</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: repeating-linear-gradient(45deg, rgba(128, 138, 154, 0.12) 0px, rgba(128, 138, 154, 0.12) 1px, transparent 1px, transparent 11px); border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#334155;">优雅斜纹排版内容区域</p></section>`;
    }
  },
  {
    id: 'paper-lines',
    name: '信笺横格本',
    description: '28px 温润纸质信笺横线，沉静克制，适合随笔散文',
    tag: '信笺横格',
    tags: ['信笺', '横格', '手账'],
    styleCategory: 'fresh',
    bgImage: 'repeating-linear-gradient(180deg, transparent 0, transparent 27px, rgba(128, 138, 154, 0.17) 28px)',
    bgSize: '100% 28px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#fcfbf8;background-image:repeating-linear-gradient(180deg, transparent 0, transparent 11px, rgba(128,138,154,0.18) 12px);background-size:100% 12px;border:1px solid #e7e5e4;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#44403c;font-weight:600;">信笺横格</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#fcfbf8';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: repeating-linear-gradient(180deg, transparent 0, transparent 27px, rgba(128, 138, 154, 0.17) 28px); background-size: 100% 28px; border: 1px solid #e7e5e4; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#334155;">信笺横格排版内容区域</p></section>`;
    }
  },
  {
    id: 'blueprint',
    name: '蓝调工程方阵',
    description: '24px 蓝图工程网格，清爽理性，适合架构拆解与评测',
    tag: '蓝调科技',
    tags: ['蓝图', '科技', '蓝调'],
    styleCategory: 'tech',
    bgImage: 'linear-gradient(rgba(59, 130, 246, 0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(59, 130, 246, 0.14) 1px, transparent 1px)',
    bgSize: '24px 24px, 24px 24px',
    bgPosition: '0 0, 0 0',
    previewHtml: `<div style="background-color:#f8fafc;background-image:linear-gradient(rgba(59,130,246,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.16) 1px, transparent 1px);background-size:14px 14px;border:1px solid #dbeafe;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1d4ed8;font-weight:600;">蓝调方阵</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#f8fafc';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: linear-gradient(rgba(59, 130, 246, 0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(59, 130, 246, 0.14) 1px, transparent 1px); background-size: 24px 24px, 24px 24px; border: 1px solid #dbeafe; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#1e3a8a;">工程蓝图方阵排版内容区域</p></section>`;
    }
  },
  {
    id: 'cross',
    name: '微十字星位矩阵',
    description: '24px 精密微十字坐标点，疏朗呼吸感，适合大刊排版',
    tag: '星位矩阵',
    tags: ['十字', '矩阵', '留白'],
    styleCategory: 'minimal',
    bgImage: 'radial-gradient(ellipse 4px 0.85px at center, rgba(128, 138, 154, 0.34) 0%, rgba(128, 138, 154, 0.34) 95%, transparent 100%), radial-gradient(ellipse 0.85px 4px at center, rgba(128, 138, 154, 0.34) 0%, rgba(128, 138, 154, 0.34) 95%, transparent 100%)',
    bgSize: '24px 24px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:radial-gradient(ellipse 3.5px 0.85px at center, rgba(128,138,154,0.36) 0%, rgba(128,138,154,0.36) 95%, transparent 100%), radial-gradient(ellipse 0.85px 3.5px at center, rgba(128,138,154,0.36) 0%, rgba(128,138,154,0.36) 95%, transparent 100%);background-size:16px 16px;border:1px solid #e2e8f0;border-radius:6px;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#334155;font-weight:600;">微十字星位</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 22px 20px; background-color: ${bg}; background-image: radial-gradient(ellipse 4px 0.85px at center, rgba(128, 138, 154, 0.34) 0%, rgba(128, 138, 154, 0.34) 95%, transparent 100%), radial-gradient(ellipse 0.85px 4px at center, rgba(128, 138, 154, 0.34) 0%, rgba(128, 138, 154, 0.34) 95%, transparent 100%); background-position: 0 0; background-size: 24px 24px; border: 1px solid #e2e8f0; border-radius: 10px;" data-material="true"><p style="margin:0;font-size:14px;color:#334155;">微十字矩阵排版内容区域</p></section>`;
    }
  },
  // ── 高定大刊 · 背景纸面新批次（五大设计流派）──
  {
    id: 'cotton-weave',
    name: '高定 · 京都和纸微点肌理',
    description: '温润和纸米白底面 + 18px 苔青极细纸纤维点阵，独立茶书与东方随笔专属',
    tag: '京都茶室',
    tags: ['和纸', '高定', '茶室', '底纹'],
    styleCategory: 'atelier',
    bgColor: '#f4f1ea',
    bgImage: 'radial-gradient(rgba(53, 89, 73, 0.14) 1px, transparent 1px)',
    bgSize: '18px 18px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#f4f1ea;background-image:radial-gradient(rgba(53,89,73,0.18) 1px, transparent 1px);background-size:14px 14px;border:1px solid #d9d4c7;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#2c352f;font-family:'Songti SC',serif;">京都和纸微点肌理</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#f4f1ea';
      return `<section style="margin: 20px 0; padding: 24px 22px; background-color: ${bg}; background-image: radial-gradient(rgba(53, 89, 73, 0.14) 1px, transparent 1px); background-size: 18px 18px; border-top: 1px dashed #a9b8ad; border-bottom: 1px dashed #a9b8ad;" data-material="true"><p style="margin:0;font-size:14px;color:#2c352f;font-family:'Songti SC','Noto Serif SC',serif;">京都和纸微点肌理内容区域</p></section>`;
    }
  },
  {
    id: 'gallery-ledger',
    name: '高定 · 法式瓷白丝绸斜纹',
    description: '暖瓷白底面 + 轻盈 45° 淡樱斜向丝绸织纹，法式沙龙画报与时尚生活专属',
    tag: '法式浪漫画报',
    tags: ['法式', '瓷白', '高定', '斜纹'],
    styleCategory: 'atelier',
    bgColor: '#fdfbfa',
    bgImage: 'repeating-linear-gradient(45deg, transparent 0, transparent 13px, rgba(143, 71, 91, 0.06) 13px, rgba(143, 71, 91, 0.06) 14px)',
    bgSize: '20px 20px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#fdfbfa;background-image:repeating-linear-gradient(45deg, transparent 0, transparent 9px, rgba(143,71,91,0.08) 9px, rgba(143,71,91,0.08) 10px);border:1px solid #ead8dc;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#6d2136;font-family:'Songti SC',serif;">法式瓷白丝绸斜纹</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#fdfbfa';
      return `<section style="margin: 20px 0; padding: 24px 22px; background-color: ${bg}; background-image: repeating-linear-gradient(45deg, transparent 0, transparent 13px, rgba(143, 71, 91, 0.06) 13px, rgba(143, 71, 91, 0.06) 14px); border-top: 1px solid #ead8dc; border-bottom: 1px solid #ead8dc;" data-material="true"><p style="margin:0;font-size:14px;color:#4a333a;font-family:'Songti SC','Noto Serif SC',serif;">法式瓷白丝绸斜纹内容区域</p></section>`;
    }
  },
  {
    id: 'prussian-grid',
    name: '高定 · 瑞士包豪斯蓝图点阵',
    description: '纯白画廊纸面 + 20px 克莱因蓝精密建筑坐标点阵，理性锐利的瑞士海报肌理',
    tag: '瑞士包豪斯',
    tags: ['包豪斯', '克莱因蓝', '高定', '点阵'],
    styleCategory: 'atelier',
    bgColor: '#ffffff',
    bgImage: 'radial-gradient(rgba(0, 71, 171, 0.16) 1px, transparent 1px)',
    bgSize: '20px 20px',
    bgPosition: '0 0',
    previewHtml: `<div style="background-color:#ffffff;background-image:radial-gradient(rgba(0,71,171,0.22) 1px, transparent 1px);background-size:14px 14px;border:1.5px solid #111111;height:36px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#0047ab;font-weight:700;">瑞士包豪斯蓝图点阵</div>`,
    render: (options = {}) => {
      const bg = options.backgroundColor || '#ffffff';
      return `<section style="margin: 20px 0; padding: 24px 22px; background-color: ${bg}; background-image: radial-gradient(rgba(0, 71, 171, 0.16) 1px, transparent 1px); background-size: 20px 20px; border: 1.5px solid #111111;" data-material="true"><p style="margin:0;font-size:14px;color:#111111;">瑞士包豪斯蓝图点阵内容区域</p></section>`;
    }
  }
];

export function normalizeBackgroundTemplateId(textureId) {
  const raw = String(textureId || '').trim();
  if (!raw || raw === 'none' || raw === 'clean' || raw === 'bg-clean-none') {
    return 'none';
  }
  const aliasMap = {
    'bg-grid-classic': 'grid',
    'bg-dot-matrix': 'dots',
    'bg-grid-dense': 'grid-dense',
    'bg-stripes-diag': 'stripes-diag',
    'bg-paper-lines': 'paper-lines',
    'bg-blueprint': 'blueprint',
    'bg-cross': 'cross',
    'bg-cotton-weave': 'cotton-weave',
    'bg-gallery-ledger': 'gallery-ledger',
    'bg-prussian-grid': 'prussian-grid'
  };
  if (aliasMap[raw]) return aliasMap[raw];
  const norm = raw.replace(/^bg-/, '').replace(/-classic$/, '').replace(/-none$/, '');
  if (!norm || norm === 'clean') return 'none';
  return norm;
}

export function getBackgroundPatternStyle(textureId) {
  const resolvedId = normalizeBackgroundTemplateId(textureId);
  const t = backgroundTemplates.find(b => b.id === resolvedId || b.id === textureId) || backgroundTemplates[0];
  return {
    backgroundImage: t.bgImage || 'none',
    backgroundSize: t.bgSize || 'auto',
    backgroundPosition: t.bgPosition || '0 0',
    backgroundRepeat: 'repeat'
  };
}

export const headingTemplatesMap = headingTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const quoteTemplatesMap = quoteTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const calloutTemplatesMap = calloutTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const underlineTemplatesMap = underlineTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const dividerTemplatesMap = dividerTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const listTemplatesMap = listTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const tableTemplatesMap = tableTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const headerWidgetTemplatesMap = headerWidgetTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const footerWidgetTemplatesMap = footerWidgetTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
export const backgroundTemplatesMap = backgroundTemplates.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});

export const allMaterialTemplatesMap = {
  ...headingTemplatesMap,
  ...quoteTemplatesMap,
  ...calloutTemplatesMap,
  ...underlineTemplatesMap,
  ...dividerTemplatesMap,
  ...listTemplatesMap,
  ...tableTemplatesMap,
  ...headerWidgetTemplatesMap,
  ...footerWidgetTemplatesMap,
  ...backgroundTemplatesMap
};

export function getMaterialTemplatesForKey(key) {
  if (key === 'body' || key === 'background') {
    return backgroundTemplates;
  }
  if (key === 'blockquote') {
    return quoteTemplates;
  }
  if (key === 'callout' || key === 'callouts') {
    return calloutTemplates;
  }
  if (key === 'u' || key === 'underline' || key === 'underlines') {
    return underlineTemplates;
  }
  if (key === 'hr') {
    return dividerTemplates;
  }
  if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(key)) {
    return headingTemplates;
  }
  if (['ul', 'ol', 'li'].includes(key)) {
    return listTemplates;
  }
  if (['table', 'tables'].includes(key)) {
    return tableTemplates;
  }
  if (key === 'header_widget') {
    return headerWidgetTemplates;
  }
  if (key === 'footer_widget') {
    return footerWidgetTemplates;
  }
  return [];
}
