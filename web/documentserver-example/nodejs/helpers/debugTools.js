// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

const allowedCommands = ['forcesave', 'info', 'drop', 'version'];

const isAllowedCommand = (command) => allowedCommands.includes(command);

// keep the last callbacks per file in memory, both the entries per file and the number of files are bounded
const createCallbackLog = (perFile = 20, maxFiles = 100) => {
  const log = new Map();
  return {
    add(fileName, body) {
      const { token, ...entry } = body;
      const list = log.get(fileName) || [];
      log.delete(fileName); // re-insert so the most recently updated file is last
      list.push({ time: new Date().toISOString(), ...entry });
      if (list.length > perFile) list.shift();
      log.set(fileName, list);
      if (log.size > maxFiles) log.delete(log.keys().next().value);
    },
    get: (fileName) => log.get(fileName) || [],
  };
};

module.exports = { isAllowedCommand, createCallbackLog };
