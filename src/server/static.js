'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {PUBLIC_DIR} = require('./constants');
const STAFF_LOGIN_PAGE=path.resolve(__dirname,'views','pesoadmin.html');
const MIME={
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.ico':'image/x-icon', '.txt':'text/plain; charset=utf-8'
};
function staticPage(req,res,pathname) {
  let decoded;
  try { decoded=decodeURIComponent(pathname); } catch {res.writeHead(400).end('Bad request');return;}
  const requested=decoded==='/'?'index.html':decoded.replace(/^\/+/, '');
  const full=path.resolve(PUBLIC_DIR,requested);
  if (!full.startsWith(PUBLIC_DIR+path.sep) || requested.startsWith('.')) {res.writeHead(403).end('Forbidden');return;}
  if (path.extname(full).toLowerCase()==='.map') {res.writeHead(404).end('Not found');return;}
  fs.stat(full,(err,stat)=>{
    if (err || !stat.isFile()) {res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found');return;}
    const ext=path.extname(full).toLowerCase();
    if (!MIME[ext]) {res.writeHead(403).end('Forbidden');return;}
    res.writeHead(200,{'Content-Type':MIME[ext],'Cache-Control':['.html','.css','.js'].includes(ext)?'no-store':'public, max-age=86400'});
    fs.createReadStream(full).pipe(res);
  });
}
function staffPage(req,res) {
  // UI is intentionally not inside public/. This route does not grant access to staff APIs.
  res.writeHead(200,{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store, private',
    'X-Robots-Tag':'noindex, nofollow, noarchive'
  });
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(STAFF_LOGIN_PAGE).on('error',()=>res.destroy()).pipe(res);
}
module.exports={staticPage,staffPage};
