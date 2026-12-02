"use strict";
const crypto = require('node:crypto');

function getKey(variable) {
  const raw = process.env[variable] || '';
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error(`${variable} must be 64 hexadecimal characters (32 bytes).`);
  return Buffer.from(raw, 'hex');
}
function encrypt(value) {
  const key = getKey('DATA_ENCRYPTION_KEY');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const content = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = Buffer.concat([cipher.update(content), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(v => v.toString('base64url')).join('.');
}
function decrypt(value) {
  const [iv, tag, encrypted] = String(value).split('.').map(s => Buffer.from(s || '', 'base64url'));
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Invalid encrypted record.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey('DATA_ENCRYPTION_KEY'), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
}
function hmac(value) { return crypto.createHmac('sha256', getKey('DUPLICATE_HMAC_KEY')).update(value).digest('hex'); }
function normalizeName(value) { return String(value || '').normalize('NFKC').trim().toLocaleLowerCase('en').replace(/\s+/g, ' '); }
function duplicateKey(data) { return hmac([normalizeName(data.surname), normalizeName(data.firstName), String(data.dateOfBirth)].join('|')); }
function hashToken(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function receiptToken(submissionId, reference) { return hmac(`receipt:${submissionId}:${reference}`); }
function secureCompare(a, b) {
  const lhs = Buffer.from(String(a)), rhs = Buffer.from(String(b));
  return lhs.length === rhs.length && crypto.timingSafeEqual(lhs, rhs);
}
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  if (!password || password.length < 12) throw new Error('Use a staff password at least 12 characters long.');
  const digest = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex');
  return `scrypt$${salt}$${digest}`;
}
function verifyPassword(password, savedHash) {
  if (typeof savedHash !== 'string' || !/^scrypt\$[a-f\d]{32}\$[a-f\d]{128}$/i.test(savedHash)) return false;
  const [, salt, saved] = savedHash.split('$');
  const actual = crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(actual, Buffer.from(saved, 'hex'));
}
function staffUsers() {
  if (process.env.STAFF_USERS_JSON) {
    let users;
    try { users = JSON.parse(process.env.STAFF_USERS_JSON); } catch { throw new Error('STAFF_USERS_JSON is not valid JSON.'); }
    if (!Array.isArray(users) || !users.length || users.some(u => !/^[a-z0-9._-]{3,40}$/i.test(u.username || '') || !['admin','reviewer'].includes(u.role) || !/^scrypt\$/.test(u.hash || ''))) {
      throw new Error('STAFF_USERS_JSON must be a list of {username, hash, role} staff accounts.');
    }
    return users;
  }
  if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD_HASH) return [{username:process.env.ADMIN_USERNAME, hash:process.env.ADMIN_PASSWORD_HASH, role:'admin'}];
  return [];
}
module.exports = {encrypt, decrypt, hmac, normalizeName, duplicateKey, hashToken, receiptToken, secureCompare, hashPassword, verifyPassword, staffUsers, getKey};
