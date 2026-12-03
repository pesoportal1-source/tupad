'use strict';
const http=require('node:http');
const {securityHeaders,apiError}=require('./http');
const {staticPage,staffPage}=require('./static');
const {handleApi}=require('./router');

const server=http.createServer((req,res)=>{
  securityHeaders(res);
  let url;
  try { url=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`); }
  catch {res.writeHead(400).end('Bad request');return;}
  if(url.pathname==='/health'||url.pathname.startsWith('/api/')){
    Promise.resolve(handleApi(req,res,url)).catch(error=>{
      console.error('API operation failed:',error?.code||error?.message||'unknown');
      if(!res.headersSent)apiError(res,error.status||500,error.code==='DB_NOT_READY'?'DATABASE_NOT_READY':'SERVER_ERROR',error.status===400?error.message:'The request could not be completed.');
      else res.end();
    });
    return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end('Method not allowed');return;}
  // Do not allow the legacy login URL even if an old file remains after a partial GitHub update.
  if(url.pathname==='/admin.html' || url.pathname==='/admin') {
    res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end('Not found');
    return;
  }
  if(url.pathname==='/pesoadmin' || url.pathname==='/pesoadmin/') {
    staffPage(req,res);
    return;
  }
  // Clean public URLs. Keep legacy .html links working via canonical redirects.
  // This is URL presentation only; staff/API authorization is enforced separately.
  const cleanPages = {
    '/programs': '/programs.html',
    '/register': '/registration.html',
    '/privacy': '/privacy.html'
  };
  const oldPages = {
    '/index.html': '/',
    '/programs.html': '/programs',
    '/registration.html': '/register',
    '/privacy.html': '/privacy'
  };
  const requested = url.pathname;
  const withoutTrailingSlash = requested.length > 1 && requested.endsWith('/') ? requested.slice(0,-1) : null;
  const destination = oldPages[requested] || (withoutTrailingSlash && cleanPages[withoutTrailingSlash] ? withoutTrailingSlash : null);
  if(destination) {
    res.writeHead(308, {'Location': destination + url.search, 'Cache-Control': 'no-store'}).end();
    return;
  }
  staticPage(req,res,cleanPages[requested] || requested);
});
module.exports={server};
