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
  fs.rmSync(storage, { recursive: true, force: true, maxRetries: 5 });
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

test('wopi file routes need the access token issued for that file and folder', async () => {
  const html = await (await fetch(`${base}/wopi-action/new.docx?action=edit&userid=uid-2`)).text();
  const src = html.match(/<form id="office_form"[^>]*action="([^"]*)"/)[1].replace(/&amp;/g, '&');
  const fileUrl = new URL(new URL(src).searchParams.get('WOPISrc')).pathname.replace(/^.*\/wopi\//, `${base}/wopi/`);
  const token = html.match(/name="access_token" value="([^"]*)"/)[1];
  const otherFolder = fileUrl.replace(/@[^/]*$/, '@other');
  const wopi = (url, accessToken, init = {}) => fetch(
    accessToken === undefined ? url : `${url}?access_token=${encodeURIComponent(accessToken)}`,
    init,
  );
  const post = (override, extra = {}) => ({ method: 'POST', headers: { 'X-WOPI-Override': override, ...extra } });

  const routes = [
    [fileUrl],
    [`${fileUrl}/contents`],
    [fileUrl, post('LOCK', { 'X-WOPI-Lock': 'L' })],
    [fileUrl, post('GET_LOCK')],
    [fileUrl, post('PUT_RELATIVE', { 'X-WOPI-SuggestedTarget': '.docx' })],
    [`${fileUrl}/contents`, { method: 'POST', headers: { 'X-WOPI-Lock': 'L' }, body: 'x' }],
  ];
  // eslint-disable-next-line no-restricted-syntax
  for (const [url, init] of routes) {
    /* eslint-disable no-await-in-loop */
    assert.equal((await wopi(url, undefined, init)).status, 401, url);
    assert.equal((await wopi(url, 'test', init)).status, 401, url);
    assert.equal((await wopi(url.replace('new.docx', 'other.docx'), token, init)).status, 401, url);
    assert.equal((await wopi(url.replace(fileUrl, otherFolder), token, init)).status, 401, url);
    /* eslint-enable no-await-in-loop */
  }

  const info = await (await wopi(fileUrl, token)).json();
  assert.equal(info.BaseFileName, 'new.docx');
  assert.equal(info.UserId, 'uid-2');
  assert.equal((await wopi(fileUrl, token, post('LOCK', { 'X-WOPI-Lock': 'L' }))).status, 200);
  const save = { method: 'POST', headers: { 'X-WOPI-Lock': 'L' }, body: 'saved' };
  assert.equal((await wopi(`${fileUrl}/contents`, token, save)).status, 200);
  assert.equal(await (await wopi(`${fileUrl}/contents`, token)).text(), 'saved');
  assert.equal((await wopi(fileUrl, token, post('PUT_RELATIVE', { 'X-WOPI-SuggestedTarget': '.docx' }))).status, 200);
});
