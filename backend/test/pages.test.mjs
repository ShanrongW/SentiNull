import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findAsset } from '../src/http/static.mjs';

const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));

test('dashboard pages resolve directly while unknown routes stay missing', async () => {
  for (const path of ['/', '/cpu', '/gpu/', '/memory', '/storage', '/network', '/sensors']) {
    const asset = await findAsset(frontend, path);
    assert.equal(asset?.contentType, 'text/html; charset=utf-8', path);
  }
  assert.equal(await findAsset(frontend, '/unrecognized-page'), null);
});
