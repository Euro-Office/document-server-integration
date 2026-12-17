// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

// what eurooffice-nextcloud sends with default admin settings, opened in the Files app frame
const presets = {
  nextcloud: {
    editorConfig: {
      customization: {
        compactHeader: true,
        feedback: true,
        forcesave: false,
        uiTheme: 'theme-system',
        close: { visible: true },
        goback: false,
      },
    },
  },
};

// the example signs the config, so only keys that can't point the server elsewhere are allowed
const allowed = {
  type: true,
  document: { permissions: true },
  editorConfig: {
    customization: true,
    lang: true,
    region: true,
    mode: true,
    coEditing: true,
  },
};

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const unsafeKeys = ['__proto__', 'constructor', 'prototype'];

const pick = (source, allow) => {
  const result = {};
  Object.keys(source).forEach((key) => {
    if (!Object.hasOwn(allow, key)) return;
    if (allow[key] === true) result[key] = source[key];
    else if (isObject(source[key])) result[key] = pick(source[key], allow[key]);
  });
  return result;
};

const merge = (target, source) => {
  const result = target;
  Object.keys(source).forEach((key) => {
    if (unsafeKeys.includes(key)) return;
    if (isObject(source[key]) && isObject(result[key])) merge(result[key], source[key]);
    else result[key] = source[key];
  });
  return result;
};

const parse = (json) => {
  if (!json) return {};
  let value;
  try {
    value = JSON.parse(json);
  } catch (ex) {
    value = null;
  }
  if (isObject(value)) return value;
  console.warn(`Ignoring invalid config override: ${json}`);
  return {};
};

// merges ?preset= and then ?config= into the editor config
const applyOverrides = (config, query) => {
  const preset = Object.hasOwn(presets, query.preset) ? structuredClone(presets[query.preset]) : {};
  merge(config, pick(preset, allowed));
  return merge(config, pick(parse(query.config), allowed));
};

module.exports = { presets, applyOverrides };
