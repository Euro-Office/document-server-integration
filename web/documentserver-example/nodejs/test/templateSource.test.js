// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const fileUtility = require('../helpers/fileUtility');

test('formats without a template convert from the bundled template of their type', () => {
  const expected = {
    odt: 'docx',
    rtf: 'docx',
    txt: 'docx',
    html: 'docx',
    md: 'docx',
    epub: 'docx',
    fb2: 'docx',
    ods: 'xlsx',
    csv: 'xlsx',
    odp: 'pptx',
  };
  Object.entries(expected).forEach(
    ([ext, source]) => assert.strictEqual(fileUtility.getTemplateSource(ext), source, ext),
  );
});

test('formats with a template or no conversion path have no source', () => {
  ['docx', 'xlsx', 'pptx', 'pdf', 'vsdx', 'doc', 'unknown'].forEach(
    (ext) => assert.strictEqual(fileUtility.getTemplateSource(ext), null, ext),
  );
});

test('bundled samples resolve by plain file name only', () => {
  assert.ok(fileUtility.getSamplePath('sample.vsdx'));
  const invalid = [
    '../app.js', '../../package.json', 'sub/sample.vsdx', '.hidden', 'missing.odt', 'README.md',
    '', undefined, ['sample.vsdx'],
  ];
  invalid.forEach(
    (name) => assert.strictEqual(fileUtility.getSamplePath(name), null, String(name)),
  );
});

test('every sample chip on the index page opens a bundled file', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'views', 'index.ejs'), 'utf8');
  const files = [...index.matchAll(/\['[^']+', '([^']+\.\w+)'/g)].map((match) => match[1]);
  assert.ok(files.length >= 12, `found ${files.length} chips`);
  files.forEach((name) => assert.ok(fileUtility.getSamplePath(name), name));
});
