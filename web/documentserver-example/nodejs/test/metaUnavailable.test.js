// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// No document server to read the meta from: the pages fall back to defaults.
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'meta-unavailable-test-'));

let example;
let base;

before(async () => {
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', storageFolder: storage, siteUrl: '/', internalSiteUrl: null, token: { enable: true },
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await new Promise((resolve) => {
    example.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${example.address().port}`));
  });
});

after(() => {
  example.closeAllConnections();
  example.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

test('the start page renders without the meta', async () => {
  assert.equal((await fetch(`${base}/`, { signal: AbortSignal.timeout(5000) })).status, 200);
});

test('a signed download is refused, not a crash, without the meta', async () => {
  const download = () => fetch(`${base}/download?fileName=doc.docx`, {
    headers: { Authorization: 'Bearer x' }, signal: AbortSignal.timeout(5000),
  });
  assert.equal((await download()).status, 403);
  assert.equal((await download()).status, 403);
});
