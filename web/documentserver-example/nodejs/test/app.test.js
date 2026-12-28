// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'app-test-'));
const userFolder = path.join(storage, 'tester');
const headers = { 'X-Forwarded-For': 'tester' };

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});

let fileHost;
let fileHostUrl;
let example;
let base;

before(async () => {
  fileHost = http.createServer((req, res) => {
    // also answers as the document server the formats come from
    if (req.url === '/meta/formats') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify([{
        name: 'docx', type: 'word', actions: ['view', 'edit'], convert: [], mime: [],
      }]));
      return;
    }
    if (req.url === '/meta/config') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        langs: ['en'],
        limits: { maxFileSize: 1000 },
        urls: { command: 'command', converter: 'converter', api: 'api.js' },
        authorization: { header: 'Authorization', prefix: 'Bearer ' },
      }));
      return;
    }
    res.end('fetched');
  });
  fileHostUrl = await listen(fileHost);
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', storageFolder: storage, allowedFileHosts: [fileHostUrl], internalSiteUrl: fileHostUrl,
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await listen(example);
  fs.mkdirSync(path.join(userFolder, 'doc.docx-history', '1'), { recursive: true });
  fs.writeFileSync(path.join(userFolder, 'doc.docx'), 'current');
  fs.writeFileSync(path.join(userFolder, 'doc.docx-history', '1', 'prev.docx'), 'version 1');
  fs.writeFileSync(path.join(userFolder, 'prev.docx'), 'other');
});

after(() => {
  example.closeAllConnections();
  example.close();
  fileHost.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

test('download only serves regular files', async () => {
  const download = (query) => fetch(`${base}/download?useraddress=tester${query}`);

  assert.equal((await download('')).status, 404);
  assert.equal((await download('&fileName=doc.docx-history')).status, 404);
  assert.equal((await download('&fileName=missing.docx')).status, 404);
  assert.equal(await (await download('&fileName=doc.docx')).text(), 'current');
});

test('history only serves numbered versions', async () => {
  const url = `${base}/history?fileName=doc.docx&file=prev.docx&useraddress=tester&ver=`;

  assert.equal(await (await fetch(`${url}1`)).text(), 'version 1');
  assert.equal((await fetch(`${url}..`)).status, 400);
});

const restore = (version, fileName = 'doc.docx', url = undefined) => fetch(`${base}/restore`, {
  method: 'PUT',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ fileName, version, url }),
  signal: AbortSignal.timeout(5000),
}).then((res) => res.json());

test('restore only accepts a stored file', async () => {
  assert.equal((await restore(undefined, '..', `${fileHostUrl}/doc.docx`)).error, 'File not found');
  assert.equal((await restore(undefined, '', `${fileHostUrl}/doc.docx`)).success, false);
  assert.equal(fs.readFileSync(path.join(userFolder, 'doc.docx'), 'utf8'), 'current');
});

test('restore from a url keeps the previous content in the history folder', async () => {
  fs.writeFileSync(path.join(userFolder, 'fresh.docx'), 'fresh');

  assert.equal((await restore(undefined, 'fresh.docx', `${fileHostUrl}/fresh.docx`)).success, true);
  assert.equal(fs.readFileSync(path.join(userFolder, 'fresh.docx'), 'utf8'), 'fetched');
  assert.equal(fs.readFileSync(path.join(userFolder, 'fresh.docx-history', '1', 'prev.docx'), 'utf8'), 'fresh');
});

test('restore of a file without history reads only its own history folder', async () => {
  fs.writeFileSync(path.join(userFolder, 'single.docx'), 'single');
  fs.mkdirSync(path.join(storage, '1'));
  fs.writeFileSync(path.join(storage, '1', 'prev.docx'), 'other');
  const cwd = process.cwd();
  process.chdir(storage);
  try {
    assert.equal((await restore(1, 'single.docx')).success, false);
  } finally {
    process.chdir(cwd);
  }
  assert.equal(fs.readFileSync(path.join(userFolder, 'single.docx'), 'utf8'), 'single');
});

test('restore only accepts numbered versions', async () => {
  assert.equal((await restore('..')).success, false);
  assert.equal(fs.readFileSync(path.join(userFolder, 'doc.docx'), 'utf8'), 'current');
  assert.equal((await restore(1)).success, true);
  assert.equal(fs.readFileSync(path.join(userFolder, 'doc.docx'), 'utf8'), 'version 1');
});

test('restore answers a file name it cannot use without stopping the server', async () => {
  assert.equal((await restore(1, 'a\0b.docx')).success, false);
  assert.equal((await restore(1, ['doc.docx'])).success, false);
  assert.equal((await fetch(`${base}/download?useraddress=tester&fileName=doc.docx`)).status, 200);
});

test('example users get their editor settings', async () => {
  const editor = async (userid) => (await fetch(
    `${base}/editor?fileName=doc.docx&userid=${userid}`,
    { headers },
  )).text();

  const anonymous = await editor('uid-0');
  assert.match(anonymous, /"disable":\["asc\.\{9DC93CDB-B576-4F0C-B55E-FCC9C48DD007\}"\]/);
  assert.doesNotMatch(await editor('uid-2'), /"disable"/);
  assert.match(await editor('uid-3'), /"submitForm": true/);
});

test('the start filling message shows the event data only when there is some', async () => {
  const page = await (await fetch(`${base}/editor?fileName=doc.docx&userid=uid-1`, { headers })).text();
  const [source] = page.match(/var onStartFilling = function\(event\) \{[\s\S]*?\n\s*\};/);
  const messages = [];
  // eslint-disable-next-line no-new-func
  const onStartFilling = new Function('innerAlert', `${source} return onStartFilling;`)((m) => messages.push(m));

  onStartFilling({});
  onStartFilling({ data: { roles: 1 } });
  assert.deepEqual(messages, [
    'The form is ready to fill out.',
    'The form is ready to fill out.\n{"roles":1}',
  ]);
});
