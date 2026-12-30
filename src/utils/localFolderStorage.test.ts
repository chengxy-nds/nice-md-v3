import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRelativeLocalImagePath,
  normalizeLocalAssetPath,
  buildLocalImageAssetPath,
  buildLocalFolderFilePlan,
  resolveRelativeSubdirIfInside
} from './localFolderStorage.ts';

test('isRelativeLocalImagePath distinguishes local relative images from remote and data URLs', () => {
  assert.equal(isRelativeLocalImagePath('./assets/cover.png'), true);
  assert.equal(isRelativeLocalImagePath('assets/diagram.webp'), true);
  assert.equal(isRelativeLocalImagePath('photo.jpg'), true);
  assert.equal(isRelativeLocalImagePath('https://example.com/a.png'), false);
  assert.equal(isRelativeLocalImagePath('http://example.com/a.png'), false);
  assert.equal(isRelativeLocalImagePath('data:image/png;base64,abc'), false);
  assert.equal(isRelativeLocalImagePath('blob:http://localhost/123'), false);
  assert.equal(isRelativeLocalImagePath('/absolute/path.png'), false);
});

test('normalizeLocalAssetPath strips ./, query strings, and prevents escaping root', () => {
  assert.equal(normalizeLocalAssetPath('./assets/hero.png?v=1'), 'assets/hero.png');
  assert.equal(normalizeLocalAssetPath('notes/../../assets/pic.jpg'), 'assets/pic.jpg');
  assert.equal(normalizeLocalAssetPath('folder\\assets\\img.png'), 'folder/assets/img.png');
});

test('buildLocalImageAssetPath creates clean collision-free ./assets/ paths and supports custom assetsDir', () => {
  const first = buildLocalImageAssetPath('', 'My Photo 1.png', 'image/png', new Set());
  assert.equal(first.relativePath, 'assets/My-Photo-1.png');
  assert.equal(first.markdownPath, './assets/My-Photo-1.png');

  const second = buildLocalImageAssetPath('随笔', 'My Photo 1.png', 'image/png', new Set(['My-Photo-1.png']));
  assert.equal(second.relativePath, '随笔/assets/My-Photo-1-2.png');
  assert.equal(second.markdownPath, './assets/My-Photo-1-2.png');

  const customRel = buildLocalImageAssetPath('随笔', 'chart.png', 'image/png', new Set(), 'images');
  assert.equal(customRel.relativePath, '随笔/images/chart.png');
  assert.equal(customRel.markdownPath, './images/chart.png');
  assert.equal(customRel.externalDir, undefined);

  const customExt = buildLocalImageAssetPath('随笔', 'shot.jpg', 'image/jpeg', new Set(), '/Users/demo/Pictures');
  assert.equal(customExt.relativePath, 'shot.jpg');
  assert.equal(customExt.externalDir, '/Users/demo/Pictures');
});

test('resolveRelativeSubdirIfInside detects workspace subdirectories accurately', () => {
  assert.equal(resolveRelativeSubdirIfInside('/Users/me/EasyMD', '/Users/me/EasyMD/images'), 'images');
  assert.equal(resolveRelativeSubdirIfInside('C:\\Docs\\EasyMD', 'C:\\Docs\\EasyMD\\media\\pic'), 'media/pic');
  assert.equal(resolveRelativeSubdirIfInside('/Users/me/EasyMD', '/Users/me/Pictures'), null);
});

test('buildLocalFolderFilePlan builds deterministic group paths and skips deleted docs', () => {
  const plan = buildLocalFolderFilePlan(
    [
      { id: '1', title: '首页', content: '# Hi', groupId: 'g1' },
      { id: '2', title: '首页', content: '# Copy', groupId: 'g1' },
      { id: '3', title: '已删', content: 'x', isDeleted: true }
    ],
    [{ id: 'g1', name: '专栏' }]
  );
  assert.deepEqual(
    plan.map(p => p.relativePath),
    ['专栏/首页.md', '专栏/首页 (2).md']
  );
});
