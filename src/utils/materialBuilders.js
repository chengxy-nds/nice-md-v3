/**
 * Shared header/footer builders for the material library and global widgets.
 * Used by both materialCatalog and materialTemplates.
 * All CSS obeys WeChat MP inline-style compatibility rules.
 */
import {
  escapeWidgetHtml,
  escapeWidgetMultiline,
  sanitizeWidgetImageUrl,
  parsePreviousArticlesText,
  parseSocialChannelsText
} from './widgetSchema';

function renderOptionalThumb(rawUrl, size = 56, shape = 'square') {
  const safeUrl = sanitizeWidgetImageUrl(rawUrl);
  if (!safeUrl) return '';
  const radius = shape === 'circle' ? '50%' : '8px';
  return `<img src="${escapeWidgetHtml(safeUrl)}" alt="" style="width: ${size}px; height: ${size}px; border-radius: ${radius}; object-fit: cover; display: block; border: 1px solid #e4e4e7;" />`;
}

function renderOptionalBanner(rawUrl, borderColor = '#e4e4e7') {
  const safeUrl = sanitizeWidgetImageUrl(rawUrl);
  if (!safeUrl) return '';
  return `<div style="margin-bottom: 14px; border-radius: 8px; overflow: hidden; border: 1px solid ${borderColor};"><img src="${escapeWidgetHtml(safeUrl)}" alt="" style="width: 100%; max-height: 180px; object-fit: cover; display: block;" /></div>`;
}

export const buildTripleLikeFooter = (input = {}, legacySubTitle) => {
  const opts = typeof input === 'string'
    ? { tip: input, subTitle: legacySubTitle }
    : (input || {});
  const tip = escapeWidgetHtml(opts.tip || '如果这篇内容对你有帮助');
  const subTitle = escapeWidgetHtml(opts.subTitle || '欢迎点赞、在看或转发给需要的朋友');
  const thumbHtml = renderOptionalThumb(opts.imageUrl, 44, 'square');

  return `<section style="margin: 28px 0 16px; padding: 20px 18px 18px; background-color: #fafaf9; border: 1px solid #e7e5e4; border-radius: 12px; text-align: center; box-sizing: border-box;" data-material="true">
  ${thumbHtml ? `<div style="margin: 0 auto 10px; width: 44px;">${thumbHtml}</div>` : ''}
  <div style="color: #1c1917; font-size: 15px; font-weight: 600; letter-spacing: 0.3px; line-height: 1.5;">${tip}</div>
  ${subTitle ? `<p style="margin: 4px 0 16px; color: #78716c; font-size: 12.5px; line-height: 1.55;">${subTitle}</p>` : '<div style="height: 14px;"></div>'}
  <table style="width: 100%; border-collapse: separate; border-spacing: 8px 0; table-layout: fixed; border: none; background-color: transparent;">
    <tbody><tr>
      <td style="width: 33.33%; padding: 10px 6px; background-color: #ffffff; border: 1px solid #eceae6; border-radius: 8px; color: #292524; font-size: 12.5px; font-weight: 500; text-align: center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M7 10v11M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" stroke="#44403c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span style="display: block;">点赞支持</span>
      </td>
      <td style="width: 33.33%; padding: 10px 6px; background-color: #ffffff; border: 1px solid #eceae6; border-radius: 8px; color: #292524; font-size: 12.5px; font-weight: 500; text-align: center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4L12 3z" stroke="#44403c" stroke-width="1.7" stroke-linejoin="round"/></svg>
        <span style="display: block;">点亮在看</span>
      </td>
      <td style="width: 33.33%; padding: 10px 6px; background-color: #ffffff; border: 1px solid #eceae6; border-radius: 8px; color: #292524; font-size: 12.5px; font-weight: 500; text-align: center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" stroke="#44403c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span style="display: block;">转发分享</span>
      </td>
    </tr></tbody>
  </table>
</section>`;
};

export const buildQrFollowFooter = (input = {}, legacySubTitle) => {
  const opts = typeof input === 'string'
    ? { title: input, subTitle: legacySubTitle }
    : (input || {});
  const badge = escapeWidgetHtml(opts.badge || '公众号 · 持续更新');
  const title = escapeWidgetHtml(opts.title || '扫码关注公众号');
  const subTitle = escapeWidgetMultiline(opts.subTitle || '每周更新实用内容与深度复盘');
  const safeQr = sanitizeWidgetImageUrl(opts.qrImageUrl || opts.imageUrl);

  const qrSlotHtml = safeQr
    ? `<img src="${escapeWidgetHtml(safeQr)}" alt="${title}" style="width: 82px; height: 82px; border-radius: 6px; object-fit: cover; display: block;" />`
    : `<div style="width: 82px; height: 82px; border-radius: 6px; background-color: #f8fafc; text-align: center; display: table;">
        <div style="display: table-cell; vertical-align: middle;">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 4px;"><rect x="3" y="3" width="7" height="7" rx="1.2" stroke="#475569" stroke-width="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.2" stroke="#475569" stroke-width="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.2" stroke="#475569" stroke-width="1.6"/><rect x="5.5" y="5.5" width="2" height="2" fill="#475569"/><rect x="16.5" y="5.5" width="2" height="2" fill="#475569"/><rect x="5.5" y="16.5" width="2" height="2" fill="#475569"/><path d="M14 14h2.5v2.5H14zM18.5 14H21v2.5h-2.5zM14 18.5h2.5V21H14zM18 18h3v3h-3z" fill="#475569"/></svg>
          <span style="color: #64748b; font-size: 10px; letter-spacing: 0.4px; display: block;">待传二维码</span>
        </div>
      </div>`;

  return `<section style="margin: 28px 0 16px; padding: 18px 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent;">
    <tbody><tr>
      <td style="padding: 0 16px 0 0; border: none; background-color: transparent; vertical-align: middle;">
        <div style="width: 20px; height: 2px; background-color: #0f172a; margin-bottom: 8px;"></div>
        <div style="margin-bottom: 4px; color: #64748b; font-size: 11px; font-weight: 600; letter-spacing: 0.08em;">${badge}</div>
        <div style="color: #0f172a; font-size: 16px; font-weight: 700; line-height: 1.4;">${title}</div>
        <p style="margin: 6px 0 0; color: #475569; font-size: 12.5px; line-height: 1.65;">${subTitle}</p>
      </td>
      <td style="width: 96px; padding: 0; border: none; background-color: transparent; text-align: right; vertical-align: middle;">
        <div style="display: inline-block; padding: 6px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px;">
          ${qrSlotHtml}
        </div>
      </td>
    </tr></tbody>
  </table>
</section>`;
};

export const buildAuthorFooter = (input = {}, legacyDesc) => {
  const opts = typeof input === 'string'
    ? { author: input, desc: legacyDesc }
    : (input || {});
  const badge = escapeWidgetHtml(opts.badge || '作者专栏');
  const rawAuthor = opts.author || '程序员小富';
  const author = escapeWidgetHtml(rawAuthor);
  const ctaText = escapeWidgetHtml(opts.ctaText || '关注专栏');
  const desc = escapeWidgetMultiline(opts.desc || '专注分享后端架构、实用工具与创作经验。');
  const safeAvatar = sanitizeWidgetImageUrl(opts.avatarUrl || opts.imageUrl);
  const initialChar = escapeWidgetHtml(String(rawAuthor).trim().charAt(0) || '文');

  const avatarHtml = safeAvatar
    ? `<img src="${escapeWidgetHtml(safeAvatar)}" alt="${author}" style="width: 44px; height: 44px; border-radius: 50%; object-fit: cover; display: block; border: 1px solid #e7e5e4;" />`
    : `<div style="width: 44px; height: 44px; border-radius: 50%; background-color: #18181b; color: #fafaf9; text-align: center; line-height: 44px; font-size: 16px; font-weight: 600;">${initialChar}</div>`;

  return `<section style="margin: 28px 0 16px; padding: 18px 20px; background-color: #fafaf9; border: 1px solid #e7e5e4; border-radius: 12px; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent;">
    <tbody><tr>
      <td style="width: 56px; padding: 0 12px 0 0; border: none; background-color: transparent; vertical-align: middle;">
        ${avatarHtml}
      </td>
      <td style="padding: 0; border: none; background-color: transparent; vertical-align: middle;">
        <div style="margin-bottom: 2px; color: #78716c; font-size: 11px; letter-spacing: 0.08em;">${badge}</div>
        <div style="color: #1c1917; font-size: 15.5px; font-weight: 700; line-height: 1.35;">${author}</div>
      </td>
      <td style="padding: 0 0 0 10px; border: none; background-color: transparent; text-align: right; vertical-align: middle; white-space: nowrap;">
        <span style="display: inline-block; padding: 5px 11px; background-color: #ffffff; border: 1px solid #d6d3d1; border-radius: 6px; color: #1c1917; font-size: 12px; font-weight: 500;">${ctaText}&nbsp;→</span>
      </td>
    </tr><tr>
      <td colspan="3" style="padding: 13px 0 0; border: none; background-color: transparent;"><div style="border-top: 1px solid #eceae6; padding-top: 11px; color: #57534e; font-size: 13px; line-height: 1.7;">${desc}</div></td>
    </tr></tbody>
  </table>
</section>`;
};

export const buildSocialMatrixFooter = (input = {}) => {
  const opts = input || {};
  const title = escapeWidgetHtml(opts.title || '在其他平台找到我');
  const subTitle = escapeWidgetHtml(opts.subTitle || '技术文章与创作动态持续更新');
  const channels = parseSocialChannelsText(opts.socialChannels);
  const thumbHtml = renderOptionalThumb(opts.imageUrl, 44, 'square');

  const chipsHtml = channels
    .map(
      (name) =>
        `<span style="display: inline-block; margin: 3px 4px; padding: 4px 11px; background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 6px; color: #27272a; font-size: 12px; font-weight: 500; line-height: 1.4;">${escapeWidgetHtml(name)}</span>`
    )
    .join('');

  return `<section style="margin: 28px 0 16px; padding: 20px 16px; background-color: #ffffff; border-top: 2px solid #18181b; border-bottom: 1px solid #e4e4e7; text-align: center; box-sizing: border-box;" data-material="true">
  ${thumbHtml ? `<div style="margin: 0 auto 10px; width: 44px;">${thumbHtml}</div>` : ''}
  <div style="color: #18181b; font-size: 15px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.5;">${title}</div>
  ${subTitle ? `<p style="margin: 4px 0 12px; color: #71717a; font-size: 12px; line-height: 1.5;">${subTitle}</p>` : '<div style="height: 10px;"></div>'}
  <div style="line-height: 1.6;">${chipsHtml}</div>
</section>`;
};

export const buildPreviousArticlesFooter = (input = {}, legacyItems) => {
  const opts = typeof input === 'string'
    ? { title: input, items: legacyItems }
    : (input || {});
  const title = escapeWidgetHtml(opts.title || '往期推荐');
  const ctaText = escapeWidgetHtml(opts.ctaText || '查看全部');
  const bannerHtml = renderOptionalBanner(opts.imageUrl, '#e4e4e7');
  const items = Array.isArray(opts.items) && opts.items.length
    ? opts.items
    : parsePreviousArticlesText(opts.articlesText);

  return `<section style="margin: 28px 0 16px; padding: 18px 20px; background-color: #ffffff; border: 1px solid #e4e4e7; border-top: 2.5px solid #18181b; border-radius: 10px; box-sizing: border-box;" data-material="true">
  ${bannerHtml}
  <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent; margin-bottom: 6px;">
    <tbody><tr>
      <td style="padding: 0; border: none; background-color: transparent; color: #18181b; font-size: 15px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.4;">${title}</td>
      <td style="padding: 0; border: none; background-color: transparent; text-align: right; white-space: nowrap;">
        <span style="color: #71717a; font-size: 12px; font-weight: 500;">${ctaText}&nbsp;→</span>
      </td>
    </tr></tbody>
  </table>
  <div style="border-top: 1px solid #f4f4f5;">
${items
  .map(
    (item, i) => `    <a href="${escapeWidgetHtml(item.href || '#')}" style="display: block; padding: 10px 0;${i > 0 ? ' border-top: 1px solid #f4f4f5;' : ''} color: #27272a; font-size: 13.5px; line-height: 1.5; text-decoration: none; box-sizing: border-box;">
      <table style="width: 100%; border-collapse: collapse; border: none; background-color: transparent;">
        <tbody><tr>
          <td style="width: 26px; padding: 0; border: none; background-color: transparent; color: #a1a1aa; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; vertical-align: middle;">0${i + 1}</td>
          <td style="padding: 0 8px 0 0; border: none; background-color: transparent; color: #18181b; font-size: 13.5px; font-weight: 500; vertical-align: middle;">${escapeWidgetHtml(item.title)}</td>
          <td style="width: 18px; padding: 0; border: none; background-color: transparent; text-align: right; color: #a1a1aa; font-size: 12.5px; vertical-align: middle;">↗</td>
        </tr></tbody>
      </table>
    </a>`
  )
  .join('\n')}
  </div>
</section>`;
};
