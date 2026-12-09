/** Shared footer builders for the material library.
 * Used by both the material catalog (footer materials) and the
 * header/footer widget templates — kept in one place so the two
 * data modules below do not depend on each other. */

export const buildTripleLikeFooter = (tip = '如果这篇内容对你有帮助') => `<section style="margin: 28px 0 16px; padding: 20px 18px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-top: 2px solid #0f172a; border-radius: 0 0 8px 8px; text-align: center; box-sizing: border-box;" data-material="true">
  <p style="margin: 0 0 14px; color: #0f172a; font-size: 14.5px; font-weight: 600; letter-spacing: 0.3px; line-height: 1.5;">${tip}</p>
  <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
    <tbody><tr>
      <td style="width: 33.33%; padding: 8px 4px; border-right: 1px solid #e2e8f0; color: #334155; font-size: 13px; font-weight: 600; text-align: center;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M7 10v11M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span style="display: block;">点赞支持</span>
      </td>
      <td style="width: 33.33%; padding: 8px 4px; border-right: 1px solid #e2e8f0; color: #334155; font-size: 13px; font-weight: 600; text-align: center;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4L12 3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
        <span style="display: block;">点亮在看</span>
      </td>
      <td style="width: 33.33%; padding: 8px 4px; color: #334155; font-size: 13px; font-weight: 600; text-align: center;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 5px;"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span style="display: block;">转发分享</span>
      </td>
    </tr></tbody>
  </table>
</section>`;

export const buildQrFollowFooter = (
  title = '扫码关注公众号',
  subTitle = '每周更新实用内容与深度复盘'
) => `<section style="margin: 28px 0 16px; padding: 18px 20px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse;">
    <tbody><tr>
      <td style="padding-right: 16px; vertical-align: middle;">
        <div style="margin-bottom: 6px; color: #2563eb; font-size: 11px; font-weight: 700; letter-spacing: 0.08em;">公众号 · 持续更新</div>
        <div style="color: #0f172a; font-size: 16px; font-weight: 700; line-height: 1.4;">${title}</div>
        <p style="margin: 6px 0 0; color: #64748b; font-size: 12.5px; line-height: 1.6;">${subTitle}</p>
      </td>
      <td style="width: 96px; text-align: right; vertical-align: middle;">
        <div style="display: inline-table; width: 88px; height: 88px; border: 1px dashed #cbd5e1; border-radius: 6px; background: #f8fafc; color: #64748b; text-align: center; box-sizing: border-box;">
          <div style="display: table-cell; vertical-align: middle; font-size: 11.5px; line-height: 1.5;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style="display: block; margin: 0 auto 4px;"><rect x="3" y="3" width="7" height="7" rx="1" stroke="#64748b" stroke-width="1.6"/><rect x="14" y="3" width="7" height="7" rx="1" stroke="#64748b" stroke-width="1.6"/><rect x="3" y="14" width="7" height="7" rx="1" stroke="#64748b" stroke-width="1.6"/><path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" fill="#64748b"/></svg>
            <span style="color: #64748b; font-size: 10.5px; font-weight: 600;">替换二维码</span>
          </div>
        </div>
      </td>
    </tr></tbody>
  </table>
</section>`;

export const buildAuthorFooter = (
  author = '程序员小富',
  desc = '专注分享后端架构、实用工具与创作经验。'
) => `<section style="margin: 28px 0 16px; padding: 18px 20px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true">
  <table style="width: 100%; border-collapse: collapse;">
    <tbody><tr>
      <td style="width: 40px; padding-right: 12px; vertical-align: middle;">
        <div style="width: 38px; height: 38px; border-radius: 50%; background: #0f172a; color: #ffffff; text-align: center; line-height: 38px; font-size: 15px; font-weight: 700;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style="display: inline-block; vertical-align: middle;"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
      </td>
      <td style="vertical-align: middle;">
        <div style="margin-bottom: 2px; color: #64748b; font-size: 11px; letter-spacing: 0.06em;">作者专栏</div>
        <div style="color: #0f172a; font-size: 16px; font-weight: 700; line-height: 1.35;">${author}</div>
      </td>
      <td style="padding-left: 10px; text-align: right; vertical-align: middle; white-space: nowrap;">
        <span style="color: #2563eb; font-size: 12.5px; font-weight: 600;">关注专栏&nbsp;→</span>
      </td>
    </tr><tr>
      <td colspan="3" style="padding-top: 12px;"><div style="border-top: 1px solid #f1f5f9; padding-top: 10px; color: #475569; font-size: 13px; line-height: 1.65;">${desc}</div></td>
    </tr></tbody>
  </table>
</section>`;

export const buildSocialMatrixFooter = () => `<section style="margin: 28px 0 16px; padding: 18px 14px; border-top: 2px solid #0f172a; border-bottom: 1px solid #cbd5e1; text-align: center; box-sizing: border-box;" data-material="true">
  <div style="color: #0f172a; font-size: 15px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.5;">也欢迎在其他平台找到我</div>
  <p style="margin: 4px 0 12px; color: #64748b; font-size: 12px; line-height: 1.5;">技术文章与创作动态持续更新</p>
  <div style="color: #334155; font-size: 12.5px; font-weight: 600; line-height: 1.9;">
    微信公众号<span style="color: #cbd5e1; font-weight: 400;">&nbsp; / &nbsp;</span>知乎专栏<span style="color: #cbd5e1; font-weight: 400;">&nbsp; / &nbsp;</span>稀土掘金<span style="color: #cbd5e1; font-weight: 400;">&nbsp; / &nbsp;</span>GitHub
  </div>
</section>`;

export const buildPreviousArticlesFooter = (
  title = '往期推荐',
  items = [
    { title: '往期文章标题 1', href: '#' },
    { title: '往期文章标题 2', href: '#' },
    { title: '往期文章标题 3', href: '#' },
  ],
) => `<section style="margin: 28px 0 16px; padding: 18px 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box;" data-material="true">
  <div style="display: flex; align-items: baseline; justify-content: space-between;">
    <div style="color: #0f172a; font-size: 15.5px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.4;">${title}</div>
    <a href="#" style="color: #2563eb; font-size: 12px; font-weight: 600; white-space: nowrap; text-decoration: none; margin-left: 12px; flex-shrink: 0;">查看全部&nbsp;→</a>
  </div>
  <div style="margin-top: 12px; border-top: 1px solid #e2e8f0;">
${items.map((item, i) => `    <a href="${item.href}" style="display: flex; align-items: center; justify-content: space-between; padding: 11px 0;${i > 0 ? ' border-top: 1px solid #e2e8f0;' : ''} color: #1e293b; font-size: 14px; line-height: 1.5; text-decoration: none; box-sizing: border-box;">
      <span style="color: #94a3b8; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; margin-right: 10px; flex-shrink: 0;">0${i + 1}</span>
      <span style="flex: 1; min-width: 0; font-weight: 500;">${item.title}</span>
      <span style="color: #64748b; font-size: 13px; font-weight: 600; white-space: nowrap; margin-left: 12px; flex-shrink: 0;">→</span>
    </a>`).join('\n')}
  </div>
</section>`;
