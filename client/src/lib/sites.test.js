import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteAt } from './sites.js';

test('only an admin is told that the admin site exists', () => {
  for (const path of ['/admin', '/admin/Food', '/admin/login']) {
    for (const role of [undefined, 'user', 'seller', 'captain', 'pharmacist']) assert.equal(siteAt(path, role), undefined);
    assert.equal(siteAt(path, 'admin').id, 'admin');
  }
  assert.equal(siteAt('/partners/desk').id, 'partners');
});
