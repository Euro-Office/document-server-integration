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

let example;
let base;

before(async () => {
  process.env.NODE_CONFIG = JSON.stringify({ server: { appName: 'test', storageFolder: storage } });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await new Promise((resolve) => {
    example.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${example.address().port}`));
  });
  fs.mkdirSync(path.join(userFolder, 'doc.docx-history', '1'), { recursive: true });
  fs.writeFileSync(path.join(userFolder, 'doc.docx'), 'current');
  fs.writeFileSync(path.join(userFolder, 'doc.docx-history', '1', 'prev.docx'), 'version 1');
  fs.writeFileSync(path.join(userFolder, 'prev.docx'), 'other');
});

after(() => {
  example.closeAllConnections();
  example.close();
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

test('restore only accepts numbered versions', async () => {
  const restore = (version) => fetch(`${base}/restore`, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: 'doc.docx', version }),
  }).then((res) => res.json());

  assert.equal((await restore('..')).success, false);
  assert.equal(fs.readFileSync(path.join(userFolder, 'doc.docx'), 'utf8'), 'current');
  assert.equal((await restore(1)).success, true);
  assert.equal(fs.readFileSync(path.join(userFolder, 'doc.docx'), 'utf8'), 'version 1');
});
