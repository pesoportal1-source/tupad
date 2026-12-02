'use strict';
const http=require('node:http');
const {securityHeaders,apiError}=require('./http');
const {staticPage}=require('./static');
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
  staticPage(req,res,url.pathname);
});
module.exports={server};
