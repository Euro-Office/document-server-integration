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
  fs.mkdirSync(path.join(userFolder, 'doc.docx-history', '1'), { recursive: true });
  fs.writeFileSync(path.join(userFolder, 'doc.docx-history', '1', 'prev.docx'), 'version 1');
  fs.mkdirSync(path.join(storage, 'other'));
  fs.writeFileSync(path.join(storage, 'other', 'doc.docx'), 'other folder');
});

after(() => {
  example.closeAllConnections();
  example.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

const openEditor = async (fileName, requestHeaders, query = `&action=${action}`) => {
  const res = await fetch(
    `${base}/editor?fileName=${encodeURIComponent(fileName)}&userid=uid-1${query}`,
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

// a token as the document server signs it for a url it fetches
const serverToken = (url) => jwt.sign({ payload: { url } }, secret);
const withToken = (url, token) => fetch(url, { headers: { Authorization: `Bearer ${token}` } });

test('download link token is accepted only for the folder it was issued for', async () => {
  const { config } = await openEditor('doc.docx', headers, '&directUrl=true');
  const link = new URL(config.document.directUrl);
  assert.equal(link.searchParams.get('useraddress'), 'tester');

  assert.equal(await (await fetch(link)).text(), 'current');
  link.searchParams.set('useraddress', 'other');
  assert.equal((await fetch(link)).status, 403);
  link.searchParams.delete('useraddress');
  assert.equal((await fetch(link, { headers: { 'X-Forwarded-For': 'other' } })).status, 403);
});

test('download header token is accepted only for the folder it names', async () => {
  const url = `${base}/download?fileName=doc.docx&useraddress=other`;
  const ownFolder = `${base}/download?fileName=doc.docx&useraddress=tester`;

  assert.equal(await (await withToken(url, serverToken(url))).text(), 'other folder');
  assert.equal((await withToken(ownFolder, serverToken(url))).status, 403);
});

test('history accepts only a token issued for that version of that file', async () => {
  const historyObj = await (await fetch(`${base}/historyObj`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: 'doc.docx' }),
  })).json();
  const { url } = historyObj.historyData[0];
  assert.match(url, /\/history\?/);

  assert.equal(await (await withToken(url, serverToken(url))).text(), 'version 1');

  const otherFile = url.replace('fileName=doc.docx', 'fileName=prev.docx');
  assert.equal((await withToken(otherFile, serverToken(url))).status, 403);
  const otherPurpose = url.replace('/history?', '/download?');
  assert.equal((await withToken(url, serverToken(otherPurpose))).status, 403);
  const editorToken = (await openEditor('doc.docx', headers)).config.token;
  assert.equal((await withToken(url, editorToken)).status, 403);
  assert.equal((await fetch(url)).status, 403);
});
