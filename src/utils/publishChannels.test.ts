import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PUBLISH_CHANNEL_CATEGORIES,
  TOTAL_PUBLISH_CHANNEL_COUNT,
} from './publishChannels.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('publishChannels catalog matches LaunchpadModal.vue platform IDs 1-to-1 and all SVG icons exist', () => {
  const launchpadSource = fs.readFileSync(
    path.join(ROOT, 'src/components/LaunchpadModal.vue'),
    'utf8'
  );
  const startIdx = launchpadSource.indexOf('const platforms = ref([');
  const endIdx = launchpadSource.indexOf(']);', startIdx);
  assert.ok(startIdx > 0 && endIdx > startIdx, 'LaunchpadModal platforms list should exist');

  const block = launchpadSource.slice(startIdx, endIdx);
  const launchpadIds = Array.from(block.matchAll(/id:\s*'([^']+)'/g))
    .map((m) => m[1])
    .filter((id) => id !== 'zip-download');

  const catalogChannels = PUBLISH_CHANNEL_CATEGORIES.flatMap((c) => c.channels);
  const catalogIds = catalogChannels.map((c) => c.id);

  assert.equal(TOTAL_PUBLISH_CHANNEL_COUNT, launchpadIds.length);
  assert.deepEqual(
    [...catalogIds].sort(),
    [...launchpadIds].sort(),
    'Homepage channel catalog must exactly match LaunchpadModal supported channels'
  );

  for (const ch of catalogChannels) {
    const svgPath = path.join(ROOT, 'public', ch.icon.replace(/^\//, ''));
    assert.ok(fs.existsSync(svgPath), `Missing SVG icon for ${ch.id}: ${svgPath}`);
  }
});
