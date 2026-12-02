'use strict';
// Lightweight per-process rate-limiting (same behavior as v5).
// For multiple application replicas, enforce a shared limit at the gateway or in Redis.
const attempts = new Map();
function ipKey(req) {
  const forwarded = process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for'];
  return String((forwarded && String(forwarded).split(',').at(-1).trim()) || req.socket.remoteAddress || 'unknown').slice(0, 100);
}
function limited(req, kind, max = 12, windowMs = 600000) {
  const key = `${kind}:${ipKey(req)}`;
  const now = Date.now();
  if (attempts.size > 30000) for (const [k, v] of attempts) if (v.expires < now) attempts.delete(k);
  const entry = attempts.get(key);
  const current = !entry || entry.expires < now ? {count:1, expires:now+windowMs} : {count:entry.count+1, expires:entry.expires};
  attempts.set(key, current);
  return current.count > max;
}
module.exports = {limited, ipKey};
