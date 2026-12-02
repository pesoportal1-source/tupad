'use strict';
const store = require('../core/store');
const {secureCompare} = require('../core/security');
const {COOKIE_NAME} = require('./constants');
const {apiError} = require('./http');

function authorizationToken(req) {
  const auth = String(req.headers.authorization || '');
  return /^Bearer [A-Za-z0-9_-]{32,100}$/.test(auth) ? auth.slice(7) : '';
}
function cookieToken(req) {
  const match = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)'+COOKIE_NAME+'=([A-Za-z0-9_-]{32,100})(?:;|$)'));
  return match ? match[1] : '';
}
function setCookie(res, value, clear=false) {
  const parts = [`${COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age='+(clear ? 0 : 28800)];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.host === req.headers.host && (url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:'));
  } catch { return false; }
}
async function auth(req,res,{csrf=false,adminOnly=false}={}) {
  const token = cookieToken(req);
  const user = await store.getSession(token);
  if (!user) { apiError(res,401,'LOGIN_REQUIRED','Staff login required.'); return null; }
  if (adminOnly && user.role !== 'admin') { apiError(res,403,'ROLE_DENIED','Administrator access required.'); return null; }
  if (csrf && (!sameOrigin(req) || !secureCompare(req.headers['x-csrf-token'] || '',user.csrf))) {
    apiError(res,403,'CSRF','This request could not be verified. Reload the staff dashboard.'); return null;
  }
  return {...user,token};
}
module.exports = {authorizationToken,cookieToken,setCookie,sameOrigin,auth};
