import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  WECHAT_COOKIE_DOMAINS,
  hasWechatAuthCookies,
  buildWechatCookieFallbackStatus,
  extractWechatTokenFromUrl,
  extractWechatRedirectUrl,
  parseWechatHomeResponse
} = require('./wechat-login-check.cjs');

test('WECHAT_COOKIE_DOMAINS scopes strictly to mp.weixin.qq.com', () => {
  assert.deepEqual(WECHAT_COOKIE_DOMAINS, ['mp.weixin.qq.com']);
});

test('hasWechatAuthCookies rejects empty, generic qq.com, expired/EXPIRED, and anonymous mp.weixin.qq.com cookies', () => {
  assert.equal(hasWechatAuthCookies([]), false);
  assert.equal(
    hasWechatAuthCookies([
      { name: 'pgv_pvid', value: '1234567890', domain: '.qq.com' },
      { name: 'slave_sid', value: 'spoofed_other_subdomain_sid', domain: '.qq.com' },
      { name: 'slave_user', value: 'gh_12345', domain: '.qq.com' }
    ]),
    false
  );
  assert.equal(
    hasWechatAuthCookies([
      { name: 'ua_id', value: 'anonymous_ua_id_123456', domain: 'mp.weixin.qq.com' },
      { name: 'mm_lang', value: 'zh_CN', domain: 'mp.weixin.qq.com' },
      { name: 'rand_info', value: 'CAESIA...', domain: 'mp.weixin.qq.com' },
      { name: 'ticket_uin', value: 'EXPIRED', domain: 'mp.weixin.qq.com' },
      { name: 'slave_sid', value: 'EXPIRED', domain: 'mp.weixin.qq.com' },
      { name: 'slave_user', value: 'deleted', domain: 'mp.weixin.qq.com' }
    ]),
    false
  );
});

test('hasWechatAuthCookies accepts real authenticated mp.weixin.qq.com and .weixin.qq.com session cookies', () => {
  assert.equal(
    hasWechatAuthCookies([
      { name: 'slave_sid', value: 'c2xhdmVfc2lkX3ZhbHVlXzEyMzQ1', domain: 'mp.weixin.qq.com' },
      { name: 'slave_user', value: 'gh_abcdef123456', domain: 'mp.weixin.qq.com' }
    ]),
    true
  );
  assert.equal(
    hasWechatAuthCookies([
      { name: 'data_ticket', value: 'dGlja2V0X3ZhbHVlXzEyMzQ1Ng==', domain: '.mp.weixin.qq.com' },
      { name: 'data_bizuin', value: '3891234567', domain: '.mp.weixin.qq.com' }
    ]),
    true
  );
  // Base64 bizuin or .weixin.qq.com domain
  assert.equal(
    hasWechatAuthCookies([
      { name: 'slave_sid', value: 'c2xhdmVfc2lkX3ZhbHVlXzEyMzQ1', domain: '.weixin.qq.com' },
      { name: 'bizuin', value: 'Mzg5MTIzNDU2Nw==', domain: 'mp.weixin.qq.com' }
    ]),
    true
  );
  // Expired session cookies must be ignored
  assert.equal(
    hasWechatAuthCookies(
      [
        { name: 'slave_sid', value: 'c2xhdmVfc2lkX3ZhbHVlXzEyMzQ1', domain: 'mp.weixin.qq.com', expirationDate: 1700000000 },
        { name: 'slave_user', value: 'gh_abcdef123456', domain: 'mp.weixin.qq.com', expirationDate: 1700000000 }
      ],
      1734000000 * 1000
    ),
    false
  );
});

test('buildWechatCookieFallbackStatus requires strong multi-cookie session proof and rejects anonymous cookies', () => {
  assert.equal(
    buildWechatCookieFallbackStatus([
      { name: 'ua_id', value: 'anon_1234567890', domain: 'mp.weixin.qq.com' },
      { name: 'rand_info', value: 'CAESIA123456', domain: 'mp.weixin.qq.com' }
    ]),
    null
  );

  assert.deepEqual(
    buildWechatCookieFallbackStatus([
      { name: 'slave_sid', value: 'c2xhdmVfc2lkX3ZhbHVlXzEyMzQ1', domain: 'mp.weixin.qq.com' },
      { name: 'slave_user', value: 'gh_abcdef123456', domain: 'mp.weixin.qq.com' },
      { name: 'data_ticket', value: 'dGlja2V0X3ZhbHVlXzEyMzQ1Ng==', domain: 'mp.weixin.qq.com' }
    ]),
    {
      loggedIn: true,
      userId: 'gh_abcdef123456',
      username: '微信公众号',
      avatar: null
    }
  );
});

test('extractWechatTokenFromUrl and extractWechatRedirectUrl handle authenticated home redirects safely', () => {
  assert.equal(
    extractWechatTokenFromUrl('https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=1482910482'),
    '1482910482'
  );
  assert.equal(
    extractWechatTokenFromUrl('https://mp.weixin.qq.com/cgi-bin/loginpage?token=1482910482'),
    ''
  );
  assert.equal(
    extractWechatRedirectUrl(
      '<script>location.href = "/cgi-bin/home?t=home/index&lang=zh_CN&token=1482910482";</script>'
    ),
    'https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=1482910482'
  );
  assert.equal(
    extractWechatRedirectUrl(
      '<script>location.href = "https://evil.example.com/cgi-bin/home?token=1482910482";</script>'
    ),
    ''
  );
});

test('parseWechatHomeResponse rejects unauthenticated login page even with decoy data/t JS patterns', () => {
  const loginPageHtml = `
    <!DOCTYPE html>
    <html>
      <head><title>微信公众平台</title></head>
      <body>
        <div class="login_frame">
          <p>请使用微信扫描二维码登录</p>
        </div>
        <script>
          window.__INIT__ = {
            data: { foo: 1 },
            routes: { t: "home/index" },
            action: "/cgi-bin/bizlogin?action=startlogin"
          };
          window.wx.commonData = {
            version: "5.0.0",
            data: {
              t: "" || "",
              ticket: "",
              user_name: "",
              nick_name: ""
            }
          };
        </script>
      </body>
    </html>
  `;

  assert.deepEqual(
    parseWechatHomeResponse({
      finalUrl: 'https://mp.weixin.qq.com/',
      html: loginPageHtml
    }),
    { loggedIn: false }
  );

  // Even with redirect query param mentioning cgi-bin/home or empty token=
  assert.deepEqual(
    parseWechatHomeResponse({
      finalUrl: 'https://mp.weixin.qq.com/cgi-bin/loginpage?url=%2Fcgi-bin%2Fhome&token=',
      html: loginPageHtml
    }),
    { loggedIn: false }
  );
});

test('parseWechatHomeResponse accepts genuine authenticated mp.weixin.qq.com home response and decodes entities', () => {
  const authedHtml = `
    <!DOCTYPE html>
    <html>
      <body>
        <img class="weui-desktop-account__thumb" src="http://mmbiz.qpic.cn/avatar.jpg" />
        <script>
          window.wx.commonData = {
            version: "5.0.0",
            uin: "12345",
            data: {
              t: "1482910482" || "",
              ticket: "abc123ticket456",
              user_name: "gh_9a8b7c6d5e4f",
              nick_name: "EasyMD&amp;实验室",
              time: "1734000000"
            }
          };
        </script>
      </body>
    </html>
  `;

  const result = parseWechatHomeResponse({
    finalUrl: 'https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=1482910482',
    html: authedHtml
  });

  assert.equal(result.loggedIn, true);
  assert.equal(result.token, '1482910482');
  assert.equal(result.ticket, 'abc123ticket456');
  assert.equal(result.userId, 'gh_9a8b7c6d5e4f');
  assert.equal(result.username, 'EasyMD&实验室');
  assert.equal(result.avatar, 'https://mmbiz.qpic.cn/avatar.jpg');
});
