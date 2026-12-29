/**
 *
 * (c) Copyright Ascensio System SIA 2026
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * Modified by Euro-Office contributors
 */

const config = require('config');
const urlModule = require('url');
const urllib = require('urllib');
const xmlParser = require('fast-xml-parser');
const he = require('he');
const fileUtility = require('../fileUtility');

const documentService = require('../documentService');

const configServer = config.get('server');

let cache = null;

// discovery is read from the configured document server address only, never from one a request names
const requestDiscovery = async function requestDiscovery() {
  const base = documentService.getInternalSiteUrl();
  if (!base) {
    console.log('Cannot get the WOPI discovery: set server.internalSiteUrl or an absolute server.siteUrl');
    return { actions: [], proofKey: null };
  }

  // eslint-disable-next-line no-unused-vars
  return new Promise((resolve, reject) => {
    const uri = new URL(configServer.get('wopi.discovery'), base).href;
    const actions = [];
    let proofKey = null;

    // parse url to allow request by relative url after
    // https://github.com/node-modules/urllib/pull/321/commits/514de1924bf17a38a6c2db2a22a6bc3494c0a959
    urllib.request(
      urlModule.parse(uri),
      {
        method: 'GET',
      },
      (err, data) => {
        if (data) {
          // create the discovery XML file with the parameters from the response
          const xmlParseOptions = {
            attributeNamePrefix: '',
            ignoreAttributes: false,
            parseAttributeValue: true,
            attrValueProcessor: (val) => he.decode(val, { isAttributeValue: true }),
          };
          const parser = new xmlParser.XMLParser(xmlParseOptions);
          // create the discovery XML file with the parameters from the response
          const discovery = parser.parse(data.toString());
          if (discovery['wopi-discovery']) {
            discovery['wopi-discovery']['net-zone'].app.forEach((app) => {
              let appAction = app.action;
              if (!Array.isArray(appAction)) {
                appAction = [appAction];
              }
              appAction.forEach((action) => {
                actions.push({ // write all the parameters to the actions element
                  app: app.name,
                  favIconUrl: app.favIconUrl,
                  checkLicense: app.checkLicense === 'true',
                  name: action.name,
                  ext: action.ext || '',
                  newext: action.newext || '',
                  progid: action.progid || '',
                  isDefault: !!action.default,
                  urlsrc: action.urlsrc,
                  requires: action.requires || '',
                });
              });
            });
            proofKey = discovery['wopi-discovery']['proof-key'];
          }
        }
        resolve({ actions, proofKey });
      },
    );
  });
};

const getDiscovery = async function getDiscovery() {
  let discovery = {};

  if (cache) return cache;

  try {
    discovery = await requestDiscovery();
  } catch (e) {
    return discovery;
  }

  cache = discovery;
  setTimeout(() => {
    cache = null;
    return cache;
  }, 1000 * 60 * 60); // 1 hour

  return discovery;
};

// get the wopi discovery actions information
const getDiscoveryInfo = async function getDiscoveryInfo() {
  const discovery = await getDiscovery();

  return discovery.actions;
};

// get the wopi discovery proof key
const getProofKey = async function getProofKey() {
  const discovery = await getDiscovery();

  return discovery.proofKey;
};

// get actions of the specified extension
const getActions = async function getActions(ext) {
  const actions = await getDiscoveryInfo(); // get the wopi discovery information
  const filtered = [];

  actions.forEach((action) => { // and filter it by the specified extention
    if (action.ext === ext) {
      filtered.push(action);
    }
  });

  return filtered;
};

// get an action for the specified extension and name
const getAction = async function getAction(ext, name) {
  const actions = await getDiscoveryInfo();
  let act = null;

  actions.forEach((action) => {
    if (action.ext === ext && action.name === name) {
      act = action;
    }
  });

  return act;
};

// get the default action for the specified extension
const getDefaultAction = async function getDefaultAction(ext) {
  const actions = await getDiscoveryInfo();
  let act = null;

  actions.forEach((action) => {
    if (action.ext === ext && action.isDefault) {
      act = action;
    }
  });

  return act;
};

// get the action url
const getActionUrl = function getActionUrl(host, userAddress, action, filename) {
  const WOPISrc = `${host}/wopi/files/${encodeURIComponent(filename)}@${encodeURIComponent(userAddress)}`;
  return `${action.urlsrc.replace(/<.*&>/g, '')}WOPISrc=${encodeURIComponent(WOPISrc)}`;
};

const getEditNewFileName = function getEditNewFileName(fileName, action) {
  if (!action || action.name !== 'editnew' || !action.newext) {
    return fileName;
  }

  const ext = fileUtility.getFileExtension(fileName);
  if (!ext) {
    return fileName;
  }

  return `${fileUtility.getFileName(fileName, true)}.${action.newext}`;
};

const getEditNewText = function getEditNewText(ext) {
  if (typeof ext !== 'string') return null;
  switch (ext) {
    case 'docx':
      return 'Document';
    case 'xlsx':
      return 'Spreadsheet';
    case 'pptx':
      return 'Presentation';
    case 'pdf':
      return 'PDF form';
    case 'diagram':
      return 'Diagram';
    default:
      return ext.toUpperCase();
  }
};

exports.getEditNewText = getEditNewText;
exports.getDiscoveryInfo = getDiscoveryInfo;
exports.getAction = getAction;
exports.getActions = getActions;
exports.getProofKey = getProofKey;
exports.getActionUrl = getActionUrl;
exports.getEditNewFileName = getEditNewFileName;
exports.getDefaultAction = getDefaultAction;
