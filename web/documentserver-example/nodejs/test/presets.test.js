// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

const test = require('node:test');
const assert = require('node:assert');
const { presets, applyOverrides } = require('../helpers/presets');

const baseConfig = () => ({
  document: { key: 'k', url: 'http://example/file', permissions: { edit: true, chat: true } },
  editorConfig: {
    callbackUrl: 'http://example/track',
    lang: 'en',
    customization: { about: true, close: { visible: false }, goback: { url: 'http://example/' } },
    user: { id: 'uid-1' },
  },
  type: 'desktop',
});

test('nextcloud preset mirrors the connector defaults', () => {
  const config = applyOverrides(baseConfig(), { preset: 'nextcloud' });
  assert.deepStrictEqual(config.editorConfig.customization, {
    about: true,
    compactHeader: true,
    feedback: true,
    forcesave: false,
    uiTheme: 'theme-system',
    close: { visible: true },
    goback: false,
  });
});

test('config override merges after the preset', () => {
  const config = applyOverrides(baseConfig(), {
    preset: 'nextcloud',
    config: JSON.stringify({
      type: 'mobile',
      document: { permissions: { chat: false } },
      editorConfig: { lang: 'de', customization: { compactHeader: false } },
    }),
  });
  assert.strictEqual(config.type, 'mobile');
  assert.deepStrictEqual(config.document.permissions, { edit: true, chat: false });
  assert.strictEqual(config.editorConfig.lang, 'de');
  assert.strictEqual(config.editorConfig.customization.compactHeader, false);
  assert.strictEqual(config.editorConfig.customization.uiTheme, 'theme-system');
});

test('keys outside the allowlist are dropped', () => {
  const config = applyOverrides(baseConfig(), {
    config: JSON.stringify({
      token: 'x',
      document: { url: 'http://attacker/', key: 'other' },
      editorConfig: { callbackUrl: 'http://attacker/', user: { id: 'admin' } },
      height: '1px',
    }),
  });
  assert.deepStrictEqual(config, baseConfig());
});

test('invalid or unknown input leaves the config untouched', () => {
  ['{not json', '[1]', '"text"', 'null'].forEach((value) => {
    assert.deepStrictEqual(applyOverrides(baseConfig(), { config: value }), baseConfig());
  });
  assert.deepStrictEqual(applyOverrides(baseConfig(), { preset: 'constructor' }), baseConfig());
  assert.deepStrictEqual(applyOverrides(baseConfig(), {}), baseConfig());
});

test('prototype keys are not merged', () => {
  applyOverrides(baseConfig(), {
    config: '{"editorConfig": {"customization": {"__proto__": {"polluted": true}}}}',
  });
  assert.strictEqual({}.polluted, undefined);
});

test('presets are not mutated by later overrides', () => {
  const config = baseConfig();
  delete config.editorConfig.customization;
  applyOverrides(config, {
    preset: 'nextcloud',
    config: '{"editorConfig": {"customization": {"close": {"visible": false}}}}',
  });
  assert.deepStrictEqual(presets.nextcloud.editorConfig.customization.close, { visible: true });
});

test('plugins cannot be overridden', () => {
  const config = baseConfig();
  config.editorConfig.plugins = { pluginsData: [] };
  const override = { editorConfig: { plugins: { pluginsData: ['http://x/config.json'] } } };
  const merged = applyOverrides(config, { config: JSON.stringify(override) });
  assert.deepStrictEqual(merged.editorConfig.plugins.pluginsData, []);
});
