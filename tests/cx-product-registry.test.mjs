import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { discoveryProducts, productsForGroup } from '../lib/cx-product-registry.mjs';

test('discovery IDs are unique and records immutable', () => {
  assert.equal(new Set(discoveryProducts.map(p => p.id)).size, discoveryProducts.length);
  assert.ok(Object.isFrozen(discoveryProducts));
  assert.ok(discoveryProducts.every(Object.isFrozen));
});
test('unreleased products remain excluded', () => {
  for (const id of ['vision','wisdom','perspective','journeys','rituals']) {
    assert.ok(!discoveryProducts.some(p => p.id === id));
  }
});
test('discoverable destinations are local existing pages', () => {
  for (const p of discoveryProducts) {
    assert.match(p.href, /^\/(?!\/)/);
    const path = p.href.split('#')[0].slice(1) || 'index.html';
    assert.ok(existsSync(new URL('../' + path, import.meta.url)), p.href);
  }
});
test('wellbeing includes REFLECT and SEREN discovery', () => {
  const ids = productsForGroup('wellbeing').map(p => p.id);
  assert.ok(ids.includes('reflect'));
  assert.ok(ids.includes('seren'));
  assert.deepEqual(productsForGroup('unknown'), []);
});
