// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: Euro-Office contributors

// The packaged example runs with a relative siteUrl and no allowedFileHosts, so
// cache links have to work from internalSiteUrl alone.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-url-test-'));
const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});

const requested = [];
let documentServer;
let documentServerUrl;
let fileHost;
let fileHostUrl;
let example;
let base;

before(async () => {
  documentServer = http.createServer((req, res) => {
    requested.push(req.url);
    res.end('fetched');
  });
  documentServerUrl = await listen(documentServer);
  fileHost = http.createServer((req, res) => res.end('fetched'));
  fileHostUrl = await listen(fileHost);
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test',
      storageFolder: storage,
      siteUrl: '/',
      internalSiteUrl: `${documentServerUrl}/`,
      exampleUrl: `${documentServerUrl}/example/`,
      allowedFileHosts: ['http://listed.example', fileHostUrl],
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await listen(example);
});

after(() => {
  example.closeAllConnections();
  example.close();
  documentServer.close();
  fileHost.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

const create = (url) => fetch(`${base}/create`, {
  method: 'POST',
  headers: { 'X-Forwarded-For': 'tester', 'Content-Type': 'application/json' },
  body: JSON.stringify({ url, title: 'copy.txt' }),
  signal: AbortSignal.timeout(5000),
}).then((res) => res.json());

test('a cache link on the public address is fetched from internalSiteUrl', async () => {
  requested.length = 0;
  const result = await create('http://public.example:8080/cache/files/data/key/output.txt/copy.txt?md5=x');

  assert.equal(result.error, undefined);
  assert.deepEqual(requested, ['/cache/files/data/key/output.txt/copy.txt?md5=x']);
});

test('a cache link on a listed public host is fetched from internalSiteUrl', async () => {
  requested.length = 0;
  const result = await create('http://listed.example/cache/files/data/key/output.txt/copy.txt?md5=x');

  assert.equal(result.error, undefined);
  assert.deepEqual(requested, ['/cache/files/data/key/output.txt/copy.txt?md5=x']);
});

test('other links on a listed host are fetched as they are', async () => {
  const result = await create(`${fileHostUrl}/files/a%2Fb.txt`);

  assert.equal(result.error, undefined);
});

test('other links on the configured addresses are refused', async () => {
  requested.length = 0;
  const urls = [
    `${documentServerUrl}/internal/cluster/inactive`,
    `${documentServerUrl}/info/info.json`,
    `${documentServerUrl}/example/download?fileName=a.txt`,
    'http://listed.example/cache/files/..%2F..%2Finternal/x',
    'http://public.example:8080/cache/files/..%2F..%2Finternal/x',
    'http://other.example/file.txt',
    'file:///etc/passwd',
  ];
  const results = await Promise.all(urls.map(create));
  results.forEach((result, i) => assert.equal(result.error, 'File domain is incorrect', urls[i]));
  assert.deepEqual(requested, []);
});
