// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

const test = require('node:test');
const assert = require('node:assert');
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
