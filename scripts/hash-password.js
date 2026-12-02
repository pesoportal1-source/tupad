#!/usr/bin/env node
const {hashPassword}=require('../src/core/security');
const password=process.argv[2];
if (!password || password.length<12) {console.error('Usage: node scripts/hash-password.js "a-unique-strong-12+-character-password"');process.exit(1);}
console.log(hashPassword(password));
