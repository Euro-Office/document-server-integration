// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// An upgrade can keep a config from before configUrl and formatsUrl, with
// languages as a code to name map. The example still reads the meta.
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'old-config-test-'));
const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-config-dir-'));

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(`127.0.0.1:${server.address().port}`));
});

const requests = [];
const docServer = http.createServer((req, res) => {
  requests.push(req.url);
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/meta/formats') {
    res.end(JSON.stringify([{
      name: 'docx', type: 'word', actions: ['view', 'edit'], convert: [], mime: [],
    }]));
  } else if (req.url === '/meta/config') {
    res.end(JSON.stringify({
      langs: ['en', 'de'],
      limits: { maxFileSize: 1000 },
      urls: { command: 'command', converter: 'converter', api: 'api.js' },
      authorization: { header: 'Authorization', prefix: 'Bearer ' },
    }));
  } else {
    res.statusCode = 404;
    res.end();
  }
});

let example;
let base;

before(async () => {
  const docServerHost = await listen(docServer);
  fs.cpSync(path.join(__dirname, '../config'), configDir, { recursive: true });
  const defaults = JSON.parse(fs.readFileSync(path.join(configDir, 'default.json')));
  delete defaults.server.configUrl;
  delete defaults.server.formatsUrl;
  defaults.server.languages = { en: 'English', de: 'Deutsch' };
  fs.writeFileSync(path.join(configDir, 'default.json'), JSON.stringify(defaults));
  process.env.NODE_CONFIG_DIR = configDir;
  process.env.NODE_CONFIG = JSON.stringify({
    server: {
      appName: 'test', storageFolder: storage, siteUrl: '/', internalSiteUrl: `http://${docServerHost}/`,
    },
  });
  example = http.createServer(require('../app')); // eslint-disable-line global-require
  base = `http://${await listen(example)}`;
});

after(() => {
  example.closeAllConnections();
  example.close();
  docServer.close();
  fs.rmSync(storage, { recursive: true, force: true });
  fs.rmSync(configDir, { recursive: true, force: true });
});

test('a config without configUrl and formatsUrl still reads the meta', async () => {
  const page = await fetch(`${base}/`, { signal: AbortSignal.timeout(5000) });

  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<option value="de">/);
  assert.doesNotMatch(html, /value="Deutsch"/);
  assert.deepEqual(requests.sort(), ['/meta/config', '/meta/formats']);
});
