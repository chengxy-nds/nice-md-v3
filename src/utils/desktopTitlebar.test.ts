import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_TITLEBAR_HEIGHT,
  getDesktopMenuGroups,
  getDesktopTitleBarConfig,
  resolveDesktopPlatform,
  resolveTitleBarOverlayColors,
} from './desktopTitlebar';

test('desktop titlebar hides on regular web and adapts per desktop platform', () => {
  const webCfg = getDesktopTitleBarConfig({ isDesktopClient: false, isElectron: false, platform: 'win32' });
  assert.equal(webCfg.visible, false);
  assert.equal(webCfg.showMenus, false);

  const winElectron = getDesktopTitleBarConfig({ isDesktopClient: true, isElectron: true, platform: 'win32' });
  assert.equal(winElectron.visible, true);
  assert.equal(winElectron.showMenus, true);
  assert.equal(winElectron.showSimulatedControls, false);

  const winPreview = getDesktopTitleBarConfig({ isDesktopClient: true, isElectron: false, platform: 'win32' });
  assert.equal(winPreview.visible, true);
  assert.equal(winPreview.showMenus, true);
  assert.equal(winPreview.showSimulatedControls, true);

  const macElectron = getDesktopTitleBarConfig({ isDesktopClient: true, isElectron: true, platform: 'darwin' });
  assert.equal(macElectron.visible, true);
  assert.equal(macElectron.isMac, true);
  assert.equal(macElectron.showMenus, false);
  assert.equal(macElectron.showSimulatedControls, false);
});

test('resolveDesktopPlatform respects electron platform and query preview override', () => {
  assert.equal(resolveDesktopPlatform({ electronPlatform: 'darwin', search: '?desktop=1' }), 'darwin');
  assert.equal(resolveDesktopPlatform({ electronPlatform: '', search: '?desktop=1&platform=darwin' }), 'darwin');
  assert.equal(resolveDesktopPlatform({ electronPlatform: '', search: '?desktop=1' }), 'win32');
});

test('desktop menu groups contain four clean top-level menus and include native Electron actions when packaged', () => {
  const webPreviewGroups = getDesktopMenuGroups({ isElectron: false });
  assert.deepEqual(
    webPreviewGroups.map((g) => g.label),
    ['文件', '编辑', '视图', '帮助']
  );
  assert.equal(
    webPreviewGroups[0].items.some((i) => i.id === 'quit'),
    false
  );

  const electronGroups = getDesktopMenuGroups({ isElectron: true });
  assert.equal(
    electronGroups[0].items.some((i) => i.id === 'quit' && i.nativeAction === 'quit'),
    true
  );
  assert.equal(
    electronGroups[2].items.some((i) => i.id === 'devtools' && i.nativeAction === 'toggleDevTools'),
    true
  );
});

test('overlay colors match light, warm graphite dark, and IDEA dark shell tokens', () => {
  assert.deepEqual(resolveTitleBarOverlayColors('light'), {
    color: '#faf9f6',
    symbolColor: '#3f3f46',
    height: DESKTOP_TITLEBAR_HEIGHT,
  });
  assert.deepEqual(resolveTitleBarOverlayColors('dark'), {
    color: '#21211f',
    symbolColor: '#d6d4ce',
    height: DESKTOP_TITLEBAR_HEIGHT,
  });
  assert.deepEqual(resolveTitleBarOverlayColors('dark', 'idea'), {
    color: '#2b2d30',
    symbolColor: '#cfd2d8',
    height: DESKTOP_TITLEBAR_HEIGHT,
  });
});
