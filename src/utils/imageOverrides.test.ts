import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeImageStyle,
  setSingleImageStyleProp,
  removeSingleImageOverride,
  countDocImageOverrides,
  hasImageOverride,
  applySingleImageOverrideToStyleString,
  resolveCaptionAlignForMargin,
} from './imageOverrides';

test('mergeImageStyle layers single-image override over global img style', () => {
  const merged = mergeImageStyle(
    { borderRadius: '4px', maxWidth: '90%', margin: '0 auto' },
    { maxWidth: '50%', margin: '0 auto 0 0' }
  );
  assert.equal(merged.borderRadius, '4px');
  assert.equal(merged.maxWidth, '50%');
  assert.equal(merged.margin, '0 auto 0 0');
  assert.equal(merged.boxShadow, 'none');
});

test('setSingleImageStyleProp isolates edits to one image index and prunes values matching global', () => {
  const globalImg = { borderRadius: '8px', maxWidth: '100%', margin: '0 auto', boxShadow: 'none', border: 'none' };
  let map = setSingleImageStyleProp({}, 1, 'maxWidth', '50%', globalImg);
  map = setSingleImageStyleProp(map, 1, 'borderRadius', '16px', globalImg);

  assert.equal(hasImageOverride(map, 0), false);
  assert.equal(hasImageOverride(map, 1), true);
  assert.equal(countDocImageOverrides(map), 1);
  assert.deepEqual(map['1'], { maxWidth: '50%', borderRadius: '16px' });

  // Setting back to global defaults cleans up the override completely
  map = setSingleImageStyleProp(map, 1, 'maxWidth', '100%', globalImg);
  map = setSingleImageStyleProp(map, 1, 'borderRadius', '8px', globalImg);
  assert.equal(hasImageOverride(map, 1), false);
  assert.equal(countDocImageOverrides(map), 0);
});

test('removeSingleImageOverride removes only the targeted image index', () => {
  const map = {
    '0': { maxWidth: '70%' },
    '1': { borderRadius: '16px' },
  };
  const next = removeSingleImageOverride(map, 1);
  assert.equal(hasImageOverride(next, 0), true);
  assert.equal(hasImageOverride(next, 1), false);
});

test('applySingleImageOverrideToStyleString overrides sizing, alignment, and border while keeping vertical margins', () => {
  const existing = 'width: 260px !important; max-width: 100% !important; height: auto !important; display: block !important; margin: 16px auto !important; border-radius: 8px; box-shadow: none;';
  const next = applySingleImageOverrideToStyleString(existing, {
    maxWidth: '50%',
    margin: '0 auto 0 0',
    borderRadius: '16px',
    border: '1px solid #e1e4e8',
  });

  assert.match(next, /margin-top:\s*16px\s*!important/i);
  assert.match(next, /margin-bottom:\s*16px\s*!important/i);
  assert.match(next, /margin-left:\s*0\s*!important/i);
  assert.match(next, /margin-right:\s*auto\s*!important/i);
  assert.match(next, /max-width:\s*50%\s*!important/i);
  assert.match(next, /width:\s*50%\s*!important/i);
  assert.match(next, /border-radius:\s*16px\s*!important/i);
  assert.match(next, /border:\s*1px solid #e1e4e8\s*!important/i);
  assert.doesNotMatch(next, /width:\s*260px/i);
});

test('resolveCaptionAlignForMargin maps margin shorthands to text alignment', () => {
  assert.equal(resolveCaptionAlignForMargin('0 auto 0 0'), 'left');
  assert.equal(resolveCaptionAlignForMargin('0 auto'), 'center');
  assert.equal(resolveCaptionAlignForMargin('0 0 0 auto'), 'right');
  assert.equal(resolveCaptionAlignForMargin(undefined), null);
});
