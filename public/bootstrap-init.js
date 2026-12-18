/* Synchronous pre-mount bootstrap (external script for Chrome MV3 CSP compliance) */
(function () {
  try {
    var raw = localStorage.getItem('easymd_appearance_mode_v1');
    var mode = (raw === 'light' || raw === 'dark' || raw === 'system') ? raw : 'system';
    var rawStyle = localStorage.getItem('easymd_dark_theme_style_v1');
    var darkStyle = rawStyle === 'idea' ? 'idea' : 'graphite';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var effective = mode === 'dark' ? 'dark' : (mode === 'light' ? 'light' : (prefersDark ? 'dark' : 'light'));
    var root = document.documentElement;
    root.classList.toggle('dark', effective === 'dark');
    root.setAttribute('data-color-mode', effective);
    root.setAttribute('data-appearance-mode', mode);
    root.setAttribute('data-dark-style', darkStyle);
    root.style.colorScheme = effective;
  } catch (e) {}

  try {
    window.addEventListener('error', function (ev) {
      var target = ev && ev.target;
      if (!target || (target.tagName !== 'SCRIPT' && target.tagName !== 'LINK')) return;
      var isModule = target.type === 'module' || target.rel === 'modulepreload';
      if (!isModule) return;
      var key = 'easymd_entry_reload_at';
      var last = Number(sessionStorage.getItem(key) || 0);
      var now = Date.now();
      if (!last || now - last > 30000) {
        sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    }, true);
  } catch (e) {}

  /* Synchronous setImmediate polyfill before ES modules evaluate (required by mammoth/bluebird) */
  if (!window.setImmediate) {
    window.setImmediate = function (fn) {
      var args = Array.prototype.slice.call(arguments, 1);
      return setTimeout(function () { fn.apply(null, args); }, 0);
    };
    window.clearImmediate = function (id) {
      clearTimeout(id);
    };
  }
})();
