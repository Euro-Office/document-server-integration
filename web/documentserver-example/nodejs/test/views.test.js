// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'views-test-'));
const views = path.join(__dirname, '..', 'views');
const notice = 'Euro-Office is not affiliated with, endorsed by, or sponsored by Ascensio System SIA.';

let example;
let base;

before(async () => {
  process.env.NODE_CONFIG = JSON.stringify({
    server: { appName: 'test', storageFolder: storage, enableForgotten: true },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  await new Promise((resolve) => { example.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${example.address().port}`;
});

after(() => {
  example.closeAllConnections();
  example.close();
  fs.rmSync(storage, { recursive: true, force: true });
});

['/', '/forgotten'].forEach((page) => {
  test(`${page} shows the Euro-Office notice and licence`, async () => {
    const html = await (await fetch(new URL(page, base))).text();

    assert.ok(html.includes(notice));
    assert.ok(html.includes('https://www.apache.org/licenses/LICENSE-2.0'));
    assert.ok(html.includes('https://github.com/Euro-Office/document-server-integration'));
  });
});

test('no view links to ONLYOFFICE sales or documentation', () => {
  fs.readdirSync(views).forEach((file) => {
    const source = fs.readFileSync(path.join(views, file), 'utf8');

    assert.doesNotMatch(source, /onlyoffice\.com|All rights reserved|Ascensio Systems/i, file);
    assert.doesNotMatch(source, /alt="ONLYOFFICE"|for ONLYOFFICE editors/, file);
  });
});
