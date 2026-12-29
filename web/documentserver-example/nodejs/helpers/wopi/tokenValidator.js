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

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const wopiValidator = require('@mercadoeletronico/wopi-proof-validator');
const DocManager = require('../docManager');
const reqConsts = require('./request');
const utils = require('./utils');

// Access tokens are only read back by this process, so they are signed with a key of its own.
// They end when the example restarts.
const accessTokenKey = crypto.randomBytes(32);

// a signed access token for one file in one user folder, valid until ttl (ms since epoch)
exports.getAccessToken = (fileName, folder, userid, ttl) => jwt.sign({
  fileName, folder, userid, exp: Math.floor(ttl / 1000),
}, accessTokenKey);

exports.isValidToken = async (req, res, next) => {
  try {
    req.DocManager = new DocManager(req, res);
    // the file id is "name@folder", split the same way the files controller splits it
    const [fileName, folder] = String(req.params.id).split('@');
    try {
      req.wopiAccess = jwt.verify(req.query.access_token, accessTokenKey, { algorithms: ['HS256'] });
    } catch (err) {
      req.wopiAccess = null;
    }
    if (!req.wopiAccess || req.wopiAccess.fileName !== fileName
      || req.wopiAccess.folder !== req.DocManager.curUserHostAddress(folder)) {
      res.status(401).send('Invalid access token');
      return;
    }

    const proofKey = await utils.getProofKey();
    if (!proofKey) {
      next();
      return;
    }

    const timestamp = req.headers[reqConsts.requestHeaders.Timestamp.toLowerCase()];
    const proof = req.headers[reqConsts.requestHeaders.Proof.toLowerCase()];
    const proofold = req.headers[reqConsts.requestHeaders.ProofOld.toLowerCase()];

    let isValid = false;
    if (!timestamp || !proof || !proofold) {
      console.warn(`Proof keys: timestamp ${timestamp} , proof ${proof} , proofold ${proofold}`);
    } else {
      isValid = wopiValidator.check(
        {
          url: `${req.DocManager.getServerPath()}${req.originalUrl || req.url}`,
          accessToken: req.query.access_token,
          timestamp,
        },
        {
          proof,
          proofold,
        },
        {
          modulus: proofKey.modulus,
          exponent: proofKey.exponent,
          oldmodulus: proofKey.oldmodulus,
          oldexponent: proofKey.oldexponent,
        },
      );
    }
    if (isValid) {
      next();
    } else {
      console.warn('Proof key verification failed');
      res.status(403).send('Not verified');
    }
  } catch (error) {
    console.error(error);
    res.status(500).send(`Verification error: ${error.message}`);
  }
};
