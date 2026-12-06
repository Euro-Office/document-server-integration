// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'wopi-editnew-test-'));
const discovery = '<?xml version="1.0" encoding="utf-8"?><wopi-discovery><net-zone name="external-http">'
  + '<app name="Word"><action name="editnew" ext="docx"'
  + ' urlsrc="http://ds.test/hosting/wopi/word/edit?&lt;wopisrc=WOPI_SOURCE&amp;&gt;"/></app>'
  + '<app name="Capabilities"><action name="getinfo" ext="" urlsrc="http://ds.test/"/></app>'
  + '</net-zone></wopi-discovery>';

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});
const editedFile = (html) => {
  const src = html.match(/<form id="office_form"[^>]*action="([^"]*)"/)[1].replace(/&amp;/g, '&');
  const wopiSrc = new URL(src).searchParams.get('WOPISrc');
  return decodeURIComponent(wopiSrc.split('/wopi/files/')[1].split('@')[0]);
};
const userFolder = () => path.join(storage, fs.readdirSync(storage)[0]);

let mockDs;
let example;
let base;

before(async () => {
  mockDs = http.createServer((req, res) => res.end(discovery));
  const dsUrl = await listen(mockDs);
  process.env.NODE_CONFIG = JSON.stringify({
    server: { appName: 'test', siteUrl: `${dsUrl}/`, storageFolder: storage },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await listen(example);
});

after(() => {
  example.closeAllConnections();
  example.close();
  mockDs.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

test('a repeated editnew request opens the same empty file', async () => {
  const first = await (await fetch(`${base}/wopi-action/new.docx?action=editnew`)).text();
  const again = await (await fetch(`${base}/wopi-action/new.docx?action=editnew`)).text();

  assert.equal(editedFile(first), 'new.docx');
  assert.equal(editedFile(again), 'new.docx');
});

test('editnew on a saved file opens the newly created file', async () => {
  fs.writeFileSync(path.join(userFolder(), 'new.docx'), 'content');

  const html = await (await fetch(`${base}/wopi-action/new.docx?action=editnew`)).text();

  assert.equal(editedFile(html), 'new (1).docx');
  assert.equal(fs.readFileSync(path.join(userFolder(), 'new.docx'), 'utf8'), 'content');
  assert.equal(fs.statSync(path.join(userFolder(), 'new (1).docx')).size, 0);
});
