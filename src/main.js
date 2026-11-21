// Note: window.setImmediate polyfill now lives in index.html as a synchronous
// classic script, so it runs BEFORE the ES module bundle is evaluated.
// (See the comment in index.html for why ordering matters for mammoth/bluebird.)
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import 'highlight.js/styles/atom-one-dark.css'
import { ensureMarkdownExtensions } from './utils/markdownExtensions'
import { injectThemeTypographyCss } from './utils/themeTypography'
import { initGlobalTooltip } from './utils/globalTooltip'
import { initAppearanceMode } from './utils/appearanceMode'

initAppearanceMode();
ensureMarkdownExtensions();

// Inject per-theme markdown typography at the END of <head> so the
// non-scoped [data-theme="..."] rules override the components' scoped
// :deep() defaults (equal specificity → later source order wins).
injectThemeTypographyCss();

// Initialize sleek universal dark tooltip
initGlobalTooltip();

createApp(App).mount('#app')
