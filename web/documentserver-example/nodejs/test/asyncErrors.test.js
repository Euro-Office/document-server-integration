// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// Malformed requests to async routes get an error response and leave the server running.
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'async-errors-test-'));

let example;
let base;

before(async () => {
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', storageFolder: storage, siteUrl: '/', internalSiteUrl: null, token: { enable: false },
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

const requests = [
  ['GET', '/download?fileName=a&fileName=b'],
  ['GET', '/history?ver=1'],
  ['POST', '/rename', {}],
  ['POST', '/convert', { filename: 'doc.docx', fileExt: 1 }],
  ['POST', '/upload'],
];

requests.forEach(([method, route, body]) => {
  test(`${method} ${route} answers and the server stays up`, async () => {
    const response = await fetch(`${base}${route}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    assert.ok(response.status >= 200 && response.status < 600);
    assert.equal((await fetch(`${base}/`, { signal: AbortSignal.timeout(5000) })).status, 200);
  });
});

test('a document server command without the meta calls back with the error', async () => {
  const documentService = require('../helpers/documentService'); // eslint-disable-line global-require
  const err = await new Promise((resolve) => { documentService.commandRequest('version', 'key', resolve); });
  assert.ok(err instanceof Error);
});

test('a conversion without a file name reaches the document server', async () => {
  const documentService = require('../helpers/documentService'); // eslint-disable-line global-require
  const err = await new Promise((resolve) => {
    documentService.getConvertedUri('http://127.0.0.1:9/a.docx', '.docx', '.pdf', 'key', false, resolve);
  });
  assert.ok(!(err instanceof TypeError), String(err));
});
