// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const secret = 'request-validation-test-secret';
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'signed-requests-test-'));
const userFolder = path.join(storage, 'tester');
const headers = { 'X-Forwarded-For': 'tester' };
const unusualName = '"},"injected":{"a.docx';
const unusualHeaders = {
  ...headers,
  'X-Forwarded-Host': 'host"},"injected":{"a',
  'X-Forwarded-Prefix': '"},"injected":{"a',
  'X-Forwarded-Path': '/x"</script><script>',
};
const action = encodeURIComponent('{"bookmark":"</script><script>window.injected=1</script>\u2028"}');

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});

let example;
let base;

before(async () => {
  process.env.NODE_CONFIG = JSON.stringify({
    server: { appName: 'test', storageFolder: storage, token: { enable: true, secret } },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await listen(example);
  fs.mkdirSync(userFolder, { recursive: true });
  fs.writeFileSync(path.join(userFolder, 'doc.docx'), 'current');
  fs.writeFileSync(path.join(userFolder, unusualName), 'current');
});

after(() => {
  example.closeAllConnections();
  example.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

const openEditor = async (fileName, requestHeaders) => {
  const res = await fetch(
    `${base}/editor?fileName=${encodeURIComponent(fileName)}&userid=uid-1&action=${action}`,
    { headers: requestHeaders },
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  const config = JSON.parse(html.match(/config = (.*);\n\s*config\.events/)[1]);
  const { iat, exp, ...signed } = jwt.verify(config.token, secret);
  return { html, config, signed };
};

const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
  }
  return typeof value;
};

test('editor config keeps its structure whatever the request carries', async () => {
  const normal = await openEditor('doc.docx', headers);
  const unusual = await openEditor(unusualName, unusualHeaders);

  assert.deepEqual(shape(unusual.signed), shape(normal.signed));
  assert.equal(unusual.signed.document.title, unusualName);
  assert.equal(unusual.signed.injected, undefined);
  assert.equal(unusual.signed.document.injected, undefined);
});

test('editor page script block parses back to the signed config', async () => {
  const { html, config, signed } = await openEditor(unusualName, unusualHeaders);

  assert.deepEqual(config, { ...signed, token: config.token });
  assert.equal(signed.token, '');
  assert.equal(config.editorConfig.actionLink.bookmark, '</script><script>window.injected=1</script>\u2028');
  assert.doesNotMatch(html, /<script>window\.injected/);
  assert.doesNotMatch(html, /\u2028/);
});
