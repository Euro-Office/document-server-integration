// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: Euro-Office contributors

const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Writable } = require('node:stream');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docmanager-test-'));
const storage = path.join(tmp, 'storage');
fs.mkdirSync(storage);
process.env.NODE_CONFIG = JSON.stringify({ server: { storageFolder: storage } });
const DocManager = require('../helpers/docManager'); // eslint-disable-line global-require

const userFolder = path.join(storage, '127.0.0.1');
const docManager = (id) => new DocManager({
  headers: {}, connection: { remoteAddress: '127.0.0.1' }, params: { id }, query: {},
}, {});
const user = { id: 'uid-1', name: 'John Smith' };
const isInside = (folder, p) => {
  const relative = path.relative(folder, p);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};
const names = ['../../outside.docx', '../outside.docx', 'a/../../b.docx', '..', '.', 'a/..', '../..', ''];

after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('storage paths resolve inside the user storage folder', () => {
  const dm = docManager();
  names.forEach((name) => {
    const p = dm.storagePath(name);
    assert.equal(isInside(userFolder, p), true, `${name} -> ${p}`);
  });
});

test('every user address gets a folder inside the storage folder', () => {
  ['.', '..', '...', '../..', '127.0.0.1'].forEach((address) => {
    const folder = docManager().storageRootPath(address);
    assert.equal(isInside(storage, folder) && path.relative(storage, folder) !== '', true, `${address} -> ${folder}`);
  });
});

test('history paths resolve inside the user storage folder', () => {
  const dm = docManager();
  dm.storagePath(''); // create the user folder
  names.forEach((name) => {
    [dm.historyPath(name, undefined, true), dm.forcesavePath(name, undefined, true)].forEach((p) => {
      assert.equal(isInside(userFolder, path.dirname(p)), true, `${name} -> ${p}`);
    });
  });
});

test('removing a file only deletes inside the user storage folder', () => {
  const dm = docManager();
  fs.writeFileSync(dm.storagePath('doc.docx'), 'content');
  const outside = path.join(tmp, 'doc.docx-history');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'keep.txt'), 'keep');

  dm.fileRemove('../../doc.docx');

  assert.equal(fs.existsSync(path.join(outside, 'keep.txt')), true);
  assert.equal(fs.existsSync(path.join(userFolder, 'doc.docx')), false);
});

test('file data is stored inside the history folder', () => {
  const dm = docManager();
  fs.writeFileSync(dm.storagePath('data.docx'), 'content');
  dm.saveFileData('../../data.docx', user.id, user.name);

  assert.equal(fs.existsSync(path.join(userFolder, 'data.docx-history', 'data.docx.txt')), true);
  assert.deepEqual(dm.getFileData('../../data.docx').slice(1), [user.id, user.name]);
});

test('editnew keeps an existing file and creates a new one', () => {
  const dm = docManager('report.docx');
  fs.writeFileSync(dm.storagePath('report.docx'), 'content');
  const fileName = dm.getCorrectName('report.docx');

  assert.equal(dm.requestEditnew(dm.req, fileName, user), 'report (1).docx');
  assert.equal(fs.readFileSync(path.join(userFolder, 'report.docx'), 'utf8'), 'content');
  assert.equal(fs.statSync(path.join(userFolder, 'report (1).docx')).size, 0);
});

test('a repeated editnew request reuses its empty file', () => {
  const dm = docManager('new.docx');
  assert.equal(dm.requestEditnew(dm.req, dm.getCorrectName('new.docx'), user), 'new.docx');

  assert.equal(dm.requestEditnew(dm.req, dm.getCorrectName('new.docx'), user), 'new.docx');
  const created = fs.readdirSync(userFolder).filter((f) => f.startsWith('new')).sort();
  assert.deepEqual(created, ['new.docx', 'new.docx-history']);
});

test('version paths need a user storage folder', () => {
  assert.throws(() => docManager().versionPath('doc.docx', 'unknown-user', 1));
});

test('a closed response closes the file it was sent from', async () => {
  const filePath = path.join(tmp, 'large.docx');
  fs.writeFileSync(filePath, Buffer.alloc(4 * 1024 * 1024));
  const res = Object.assign(new Writable({ highWaterMark: 1, write() {} }), { setHeader() {} });
  const createReadStream = mock.method(fs, 'createReadStream');
  new DocManager({}, res).sendFile(filePath, 'large.docx');
  const file = createReadStream.mock.calls[0].result;
  createReadStream.mock.restore();

  res.destroy();
  const closed = await Promise.race([
    new Promise((resolve) => { file.on('close', () => resolve(true)); }),
    new Promise((resolve) => { setTimeout(() => resolve(false), 1000); }),
  ]);
  assert.equal(closed, true);
});

test('forwarded headers are used only when they are a plain host, scheme or path', () => {
  const valid = (kind, values) => values.map((v) => DocManager.validHeader(v, kind));
  const hosts = ['example.com', 'example.com:8080', 'eo_example-1', '127.0.0.1:80', '[::1]:443'];
  const protos = ['http', 'https'];
  const paths = ['/', '/example', '/ds/example/', '/a%20b'];
  assert.deepEqual(valid('host', hosts), hosts);
  assert.deepEqual(valid('proto', protos), protos);
  assert.deepEqual(valid('path', paths), paths);

  const invalid = (kind, values) => values.forEach((v) => assert.equal(DocManager.validHeader(v, kind), undefined, v));
  invalid('host', ['', 'a b', 'a"b', 'a/b', 'a.com, b.com', 'a@b', 'a:b:c', 'a\\b', undefined, ['a']]);
  invalid('proto', ['', 'ftp', 'javascript', 'http:', 'https, http']);
  invalid('path', ['', 'example', '"}', '/a"b', "/a'b", '/a b', '/a\\b', '/a\tb', '/a?b', '/a#b', '/a<b', '/a\u2028']);
});

test('server address falls back to the request host for malformed forwarded headers', () => {
  const dm = (headers) => new DocManager({ headers, protocol: 'http', baseUrl: '/example' }, {});
  const host = { host: 'docs.test:8080' };

  assert.equal(dm({
    ...host,
    'x-forwarded-host': 'proxy.test',
    'x-forwarded-proto': 'https',
    'x-forwarded-prefix': '/ds',
    'x-forwarded-path': '/ds/example',
  }).getServerPath(), 'https://proxy.test/ds/ds/example');
  assert.equal(dm({
    ...host,
    'x-forwarded-host': 'evil"},{"a',
    'x-forwarded-proto': 'javascript',
    'x-forwarded-prefix': '"},"x":{"a',
    'x-forwarded-path': '/x y',
  }).getServerPath(), 'http://docs.test:8080/example');
  assert.equal(dm({ host: 'a"b' }).getServerHost(), 'http://localhost');
});
