'use strict';
// Addresses for the files kept in the site's storage bucket rather than in this folder. The bucket is private, so a
// visitor is handed one file by an address signed here that stops working after a while (AWS Signature Version 4, in
// the query string), and downloads it from the bucket itself.

const crypto = require('crypto');

const hmac = (key, text) => crypto.createHmac('sha256', key).update(text).digest();
const quote = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// The bucket as the host's settings name it, or null when one of them is missing.
function bucketFrom(env) {
  const b = {
    bucket: env.DOWNLOADS_BUCKET, endpoint: env.DOWNLOADS_ENDPOINT, region: env.DOWNLOADS_REGION,
    id: env.DOWNLOADS_KEY_ID, secret: env.DOWNLOADS_KEY_SECRET,
  };
  return Object.values(b).every(Boolean) ? b : null;
}

// Where its files are fetched from, as the signed addresses name it: what the pages' Content-Security-Policy lets a video
// come from.
function bucketOrigin(b) {
  const end = new URL(b.endpoint);
  return `${end.protocol}//${b.bucket}.${end.host}`;
}

// `method` is part of what is signed: an address made for GET does not answer a HEAD.
function signedUrl(b, key, { method = 'GET', seconds = 3600, now = new Date() } = {}) {
  const end = new URL(b.endpoint);
  const host = `${b.bucket}.${end.host}`;
  const at = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const scope = `${at.slice(0, 8)}/${b.region}/s3/aws4_request`;
  const file = '/' + key.split('/').map(quote).join('/');
  const query = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${b.id}/${scope}`],
    ['X-Amz-Date', at],
    ['X-Amz-Expires', String(seconds)],
    ['X-Amz-SignedHeaders', 'host'],
  ].map(([k, v]) => `${k}=${quote(v)}`).join('&');
  const request = [method, file, query, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const text = ['AWS4-HMAC-SHA256', at, scope, crypto.createHash('sha256').update(request).digest('hex')].join('\n');
  const signing = scope.split('/').reduce((k, part) => hmac(k, part), 'AWS4' + b.secret);
  return `${end.protocol}//${host}${file}?${query}&X-Amz-Signature=${hmac(signing, text).toString('hex')}`;
}

module.exports = { bucketFrom, bucketOrigin, signedUrl };
