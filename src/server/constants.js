'use strict';
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '../..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_BYTES = 1_500_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(['for_review','duplicate_review','verified','needs_clarification','declined','rejected_duplicate']);
const COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-tupad_admin' : 'tupad_admin';

module.exports = {PROJECT_ROOT, PUBLIC_DIR, PORT, MAX_BODY_BYTES, UUID, STATUSES, COOKIE_NAME};
