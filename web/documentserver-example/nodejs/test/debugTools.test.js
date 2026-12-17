// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

const test = require('node:test');
const assert = require('node:assert');
const { isAllowedCommand, createCallbackLog } = require('../helpers/debugTools');

test('only allowlisted commands pass', () => {
  ['forcesave', 'info', 'drop', 'version'].forEach((c) => assert.ok(isAllowedCommand(c)));
  ['meta', 'deleteForgotten', 'license', '', undefined, 'toString'].forEach((c) => assert.ok(!isAllowedCommand(c)));
});

test('callback log keeps the last entries per file and strips the token', () => {
  const log = createCallbackLog(3, 10);
  for (let i = 0; i < 5; i++) log.add('a.docx', { status: i, token: 'secret' });
  const entries = log.get('a.docx');
  assert.deepStrictEqual(entries.map((e) => e.status), [2, 3, 4]);
  assert.ok(entries.every((e) => !('token' in e) && e.time));
  assert.deepStrictEqual(log.get('missing.docx'), []);
});

test('callback log drops the least recently updated file', () => {
  const log = createCallbackLog(3, 2);
  log.add('a.docx', { status: 1 });
  log.add('b.docx', { status: 1 });
  log.add('a.docx', { status: 2 });
  log.add('c.docx', { status: 1 });
  assert.deepStrictEqual(log.get('b.docx'), []);
  assert.strictEqual(log.get('a.docx').length, 2);
  assert.strictEqual(log.get('c.docx').length, 1);
});
