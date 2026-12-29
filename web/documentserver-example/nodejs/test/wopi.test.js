// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'wopi-test-'));
const action = (name, ext, newext) => `<action name="${name}" ext="${ext}"${newext ? ` newext="${newext}"` : ''}`
  + ' urlsrc="http://ds.test/hosting/wopi/word/edit?&lt;wopisrc=WOPI_SOURCE&amp;&gt;"/>';
const discovery = '<?xml version="1.0" encoding="utf-8"?><wopi-discovery><net-zone name="external-http">'
  + `<app name="Word">${action('edit', 'docx')}${action('editnew', 'docx')}`
  + `${action('edit', 'dotx')}${action('editnew', 'dotx', 'docx')}</app>`
  + `<app name="Capabilities">${action('getinfo', '')}</app></net-zone></wopi-discovery>`;

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});
const files = () => fs.readdirSync(storage, { recursive: true }).filter((f) => f.endsWith('.docx'));
const wopiSrcFile = (html) => {
  const src = html.match(/<form id="office_form"[^>]*action="([^"]*)"/)[1].replace(/&amp;/g, '&');
  const wopiSrc = new URL(src).searchParams.get('WOPISrc');
  return decodeURIComponent(wopiSrc.split('/wopi/files/')[1].split('@')[0]);
};

let mockDs;
let otherHost;
let otherHostHits = 0;
let otherHostUrl;
let example;
let base;

before(async () => {
  mockDs = http.createServer((req, res) => res.end(discovery));
  const dsUrl = await listen(mockDs);
  otherHost = http.createServer((req, res) => { otherHostHits += 1; res.end(discovery); });
  otherHostUrl = await listen(otherHost);
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', siteUrl: '/', internalSiteUrl: `${dsUrl}/`, storageFolder: storage,
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = await listen(example);
});

after(() => {
  example.closeAllConnections();
  example.close();
  mockDs.close();
  otherHost.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

test('discovery is read from the configured address, not from forwarded headers', async () => {
  const html = await (await fetch(`${base}/wopi`, {
    headers: { 'X-Forwarded-Host': new URL(otherHostUrl).host, 'X-Forwarded-Prefix': '/other' },
  })).text();
  assert.match(html, /wopi-new\?fileExt=docx/);
  assert.equal(otherHostHits, 0);
});

test('index lists one create link per target extension', async () => {
  const html = await (await fetch(`${base}/wopi`)).text();
  const links = [...html.matchAll(/href="wopi-new\?fileExt=([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(links, ['docx']);
});

test('wopi-new names the file after the editnew newext', async () => {
  const res = await fetch(`${base}/wopi-new?fileExt=dotx`, { redirect: 'manual' });
  assert.match(res.headers.get('location'), /\/wopi-action\/new\.docx\?action=editnew/);
});

test('editnew creates the file and points the action at it', async () => {
  const html = await (await fetch(`${base}/wopi-action/new.docx?action=editnew`)).text();
  assert.equal(wopiSrcFile(html), 'new.docx');
  assert.deepEqual(files().map((f) => path.basename(f)), ['new.docx']);
});

test('opening an existing file keeps its name', async () => {
  const html = await (await fetch(`${base}/wopi-action/new.docx?action=edit`)).text();
  assert.equal(wopiSrcFile(html), 'new.docx');
  assert.equal(files().length, 1);
});
