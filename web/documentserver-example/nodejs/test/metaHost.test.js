// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// The example reads the document server meta from internalSiteUrl. With the
// usual relative siteUrl it never falls back to the host a request names.
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'meta-host-test-'));
const formats = [{
  name: 'docx', type: 'word', actions: ['view', 'edit'], convert: [], mime: [],
}];

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`127.0.0.1:${server.address().port}`));
});

// a document server that answers the meta and counts what it was asked
const fakeDocServer = () => {
  const server = http.createServer((req, res) => {
    server.requests.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/meta/formats') {
      res.end(JSON.stringify(formats));
    } else {
      res.end(JSON.stringify({
        langs: ['en', 'de'],
        limits: { maxFileSize: 1000 },
        urls: { command: 'command', converter: 'converter', api: 'api.js' },
        authorization: { header: 'Authorization', prefix: 'Bearer ' },
      }));
    }
  });
  server.requests = [];
  return server;
};

const configured = fakeDocServer();
const requestHost = fakeDocServer();
let configuredHost;
let requestHostHost;
let example;
let base;

before(async () => {
  configuredHost = await listen(configured);
  requestHostHost = await listen(requestHost);
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', storageFolder: storage, siteUrl: '/', internalSiteUrl: `http://${configuredHost}/`,
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = `http://${await listen(example)}`;
});

after(() => {
  example.closeAllConnections();
  example.close();
  configured.close();
  requestHost.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

test('the meta comes from internalSiteUrl, never from the request host', async () => {
  const page = await fetch(`${base}/`, {
    headers: { 'X-Forwarded-Host': requestHostHost }, signal: AbortSignal.timeout(5000),
  });

  assert.equal(page.status, 200);
  assert.match(await page.text(), /<option value="de">/);
  assert.deepEqual(configured.requests.sort(), ['/meta/config', '/meta/formats']);
  assert.deepEqual(requestHost.requests, []);
});

test('only a configured full http(s) URL is a document server address', () => {
  const { getInternalSiteUrl } = require('../helpers/documentService'); // eslint-disable-line global-require

  assert.equal(getInternalSiteUrl('http://docs.internal/', '/'), 'http://docs.internal/');
  assert.equal(getInternalSiteUrl(null, 'https://docs.example.com/'), 'https://docs.example.com/');
  assert.equal(getInternalSiteUrl('', 'http://docs.example.com'), 'http://docs.example.com/');
  assert.equal(getInternalSiteUrl(null, '/'), null);
  assert.equal(getInternalSiteUrl(null, '//docs.example.com/'), null);
  assert.equal(getInternalSiteUrl(null, 'file:///etc/'), null);
  assert.equal(getInternalSiteUrl('', ''), null);
});
