'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const store=require('./lib/storage');
const {validateApplication}=require('./lib/validation');
const {hashToken,secureCompare,verifyPassword,staffUsers,getKey}=require('./lib/security');
const {createReceiptPdf}=require('./lib/pdf');
const google=require('./lib/google');

const PORT=Number(process.env.PORT)||3000;
const PUBLIC_DIR=path.resolve(__dirname,'public');
const MAX_BODY_BYTES=1_500_000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES=new Set(['for_review','duplicate_review','verified','needs_clarification','declined','rejected_duplicate']);
const COOKIE_NAME=process.env.NODE_ENV==='production'?'__Host-tupad_admin':'tupad_admin';
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'};
const attempts=new Map();
const sendJson=(res,status,data)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));};
const apiError=(res,status,code,message)=>sendJson(res,status,{ok:false,code,message});

function ipKey(req) {
  const forwarded=process.env.TRUST_PROXY==='1' && req.headers['x-forwarded-for'];
  return String((forwarded && String(forwarded).split(',').at(-1).trim()) || req.socket.remoteAddress || 'unknown').slice(0,100);
}
function limited(req,kind,max=12,windowMs=600000){
  const key=kind+':'+ipKey(req),now=Date.now();
  if(attempts.size>30000) for(const [k,v] of attempts) if(v.expires<now)attempts.delete(k);
  const entry=attempts.get(key);
  const result=!entry||entry.expires<now?{count:1,expires:now+windowMs}:{count:entry.count+1,expires:entry.expires};
  attempts.set(key,result);return result.count>max;
}
function readJson(req){return new Promise((resolve,reject)=>{
  let bytes=0;const chunks=[];let oversized=false;
  req.on('data',chunk=>{bytes+=chunk.length;if(bytes>MAX_BODY_BYTES){oversized=true;return;}if(!oversized)chunks.push(chunk);});
  req.on('end',()=>{if(oversized)return reject(Object.assign(new Error('Request too large'),{status:413}));
    try{const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!result||typeof result!=='object'||Array.isArray(result))throw Error();resolve(result);}
    catch{return reject(Object.assign(new Error('Invalid JSON payload'),{status:400}));}});
  req.on('error',reject);
});}
function authorizationToken(req){const auth=String(req.headers.authorization||'');return /^Bearer [A-Za-z0-9_-]{32,100}$/.test(auth)?auth.slice(7):'';}
function cookieToken(req){const match=String(req.headers.cookie||'').match(new RegExp('(?:^|;\\s*)'+COOKIE_NAME+'=([A-Za-z0-9_-]{32,100})(?:;|$)'));return match?match[1]:'';}
function setCookie(res,value,clear=false){const parts=[`${COOKIE_NAME}=${value}`,'Path=/','HttpOnly','SameSite=Strict','Max-Age='+(clear?0:28800)];if(process.env.NODE_ENV==='production')parts.push('Secure');res.setHeader('Set-Cookie',parts.join('; '));}
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return true;
  try{const url=new URL(origin);return url.host===req.headers.host && (url.protocol==='https:' || (process.env.NODE_ENV!=='production'&&url.protocol==='http:'));}
  catch{return false;}
}
function filters(u){const status=u.searchParams.get('status')||'',program=u.searchParams.get('program')||'',q=(u.searchParams.get('q')||'').trim().slice(0,100);
  if(status&&!STATUSES.has(status))throw Object.assign(new Error('Invalid application status filter'),{status:400});
  if(program&&!Object.hasOwn(store.PROGRAMS,program))throw Object.assign(new Error('Invalid program filter'),{status:400});
  return {status,program,q};}
function csv(rows){const headers=['Reference','Program','Applicant Name','Barangay','Review Status','Possible Duplicate','Google Sheets','Submitted (UTC)'];
  const safe=value=>{let s=String(value??'');if(/^[\s]*[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  return '\uFEFF'+[headers,...rows.map(r=>[r.reference_number,r.program_title,r.applicant_name,r.barangay,r.status,r.duplicate_flag?'Yes':'No',r.sheets_state,new Date(r.created_at).toISOString()])].map(row=>row.map(safe).join(',')).join('\r\n');
}
async function auth(req,res,{csrf=false,adminOnly=false}={}){
  const token=cookieToken(req),user=await store.getSession(token);
  if(!user){apiError(res,401,'LOGIN_REQUIRED','Staff login required.');return null;}
  if(adminOnly&&user.role!=='admin'){apiError(res,403,'ROLE_DENIED','Administrator access required.');return null;}
  if(csrf&&(!sameOrigin(req)||!secureCompare(req.headers['x-csrf-token']||'',user.csrf))){apiError(res,403,'CSRF','This request could not be verified. Reload the staff dashboard.');return null;}
  return {...user,token};
}
async function handleApi(req,res,u){
  const p=u.pathname,method=req.method;
  if(p==='/health'&&method==='GET') return sendJson(res,200,{ok:true,service:'tupad-beneficiary-site',databaseReady:store.ready(),googleSheetsConfigured:google.configured(),staffConfigured:staffUsers().length>0});
  if(!store.ready())return apiError(res,503,'DATABASE_NOT_READY','Application storage is not connected. Contact Rosario PESO.');

  if(p==='/api/drafts'&&method==='POST'){
    if(limited(req,'draft_create',process.env.TRUST_PROXY==='1'?25:800))return apiError(res,429,'RATE_LIMIT','Too many draft requests.');
    const body=await readJson(req);
    if(!Object.hasOwn(store.PROGRAMS,body.programKey))return apiError(res,400,'PROGRAM','Invalid program.');
    return sendJson(res,201,{ok:true,...await store.createDraft(body.programKey)});
  }
  const draftMatch=p.match(/^\/api\/drafts\/([0-9a-f-]{36})$/i);
  if(draftMatch&&['GET','PUT','DELETE'].includes(method)){
    const id=draftMatch[1],token=authorizationToken(req);
    if(!UUID.test(id)||!token)return apiError(res,401,'DRAFT_KEY','Draft access key is missing.');
    if(method==='GET'){
      const snapshot=await store.getDraft(id,token);
      return snapshot?sendJson(res,200,{ok:true,snapshot}):apiError(res,404,'DRAFT_NOT_FOUND','Draft expired or unavailable.');
    }
    if(method==='DELETE'){await store.deleteDraft(id,token);return sendJson(res,200,{ok:true});}
    if(limited(req,'draft_write',process.env.TRUST_PROXY==='1'?200:3000))return apiError(res,429,'RATE_LIMIT','Draft update limit reached.');
    const body=await readJson(req);
    if(!Object.hasOwn(store.PROGRAMS,body.programKey)||!body.snapshot||typeof body.snapshot!=='object'||Array.isArray(body.snapshot))return apiError(res,400,'DRAFT_INVALID','Invalid draft.');
    const snapshot=body.snapshot;
    if(snapshot.programKey!==body.programKey || !snapshot.data||typeof snapshot.data!=='object'||Array.isArray(snapshot.data) || Object.keys(snapshot.data).length>250 ||
      (snapshot.signature && (typeof snapshot.signature!=='string'||!/^data:image\/png;base64,/.test(snapshot.signature)||snapshot.signature.length>500000)))return apiError(res,400,'DRAFT_INVALID','Draft data is invalid.');
    const saved=await store.updateDraft(id,token,body.programKey,snapshot);
    return saved?sendJson(res,200,{ok:true}):apiError(res,404,'DRAFT_NOT_FOUND','Draft expired or unavailable.');
  }
  if(p==='/api/applications'&&method==='POST'){
    if(limited(req,'submit',process.env.TRUST_PROXY==='1'?14:350))return apiError(res,429,'RATE_LIMIT','Too many submission attempts.');
    const body=await readJson(req);
    if(body?.data?.website)return apiError(res,400,'INVALID','Invalid submission.');
    const validation=validateApplication(body);
    if(validation)return apiError(res,400,'INVALID_APPLICATION',validation);
    const result=await store.createApplication(body);
    if(result.conflict)return apiError(res,409,'SUBMISSION_CONFLICT','A different application has already been submitted with this attempt ID. Start a new form or contact PESO.');
    // PostgreSQL is the source of truth; Google sync is optional and must never turn a saved application into a failed submission.
    const id=(await store.applicationDetailByReference(result.applicationId))?.id;
    if(id && google.configured())await google.syncApplication(id);
    return sendJson(res,200,result);
  }
  const receipt=p.match(/^\/api\/receipts\/(TUPAD-[A-Z0-9-]{10,50})$/);
  if(receipt&&method==='GET'){
    const token=authorizationToken(req);
    if(!token)return apiError(res,401,'RECEIPT_TOKEN','Receipt key required.');
    const row=await store.getApplicationForReceipt(receipt[1],token);
    if(!row)return apiError(res,404,'RECEIPT_NOT_FOUND','Receipt unavailable.');
    const pdf=createReceiptPdf(row);
    res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${row.reference_number}.pdf"`,'Content-Length':pdf.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(pdf);
  }
  if(p==='/api/staff/login'&&method==='POST'){
    if(limited(req,'staff_login',8,15*60000))return apiError(res,429,'RATE_LIMIT','Too many login attempts. Try again later.');
    if(!sameOrigin(req))return apiError(res,403,'ORIGIN','Login origin not permitted.');
    const body=await readJson(req),username=String(body.username||'').trim(),password=String(body.password||'');
    const user=staffUsers().find(u=>u.username.toLowerCase()===username.toLowerCase());
    // Run a real scrypt even for unknown usernames to reduce user enumeration.
    const fallback='scrypt$00000000000000000000000000000000$'+'0'.repeat(128);
    const pass=password.length<=200&&verifyPassword(password,user?.hash||fallback);
    if(!pass||!user)return apiError(res,401,'LOGIN_FAILED','Invalid username or password.');
    const token=crypto.randomBytes(32).toString('base64url'),csrf=crypto.randomBytes(32).toString('base64url');
    await store.createSession(user.username,user.role,token,csrf);
    await store.logAudit(user.username,'login');
    setCookie(res,token);return sendJson(res,200,{ok:true,username:user.username,role:user.role,csrf});
  }
  if(p==='/api/staff/me'&&method==='GET'){
    const user=await auth(req,res);if(!user)return;
    return sendJson(res,200,{ok:true,username:user.username,role:user.role,csrf:user.csrf});
  }
  if(p==='/api/staff/logout'&&method==='POST'){
    const user=await auth(req,res,{csrf:true});if(!user)return;
    await store.endSession(user.token);setCookie(res,'',true);return sendJson(res,200,{ok:true});
  }
  if(p.startsWith('/api/staff/')){
    const mutation=['POST','PATCH','PUT','DELETE'].includes(method);
    const user=await auth(req,res,{csrf:mutation});if(!user)return;
    if(p==='/api/staff/summary'&&method==='GET')return sendJson(res,200,{ok:true,...await store.summary()});
    if(p==='/api/staff/applications'&&method==='GET'){
      const options=filters(u),page=Math.max(1,Math.min(100000,Number(u.searchParams.get('page'))||1));
      return sendJson(res,200,{ok:true,...await store.listApplications({...options,page,limit:20})});
    }
    if(p==='/api/staff/export.csv'&&method==='GET'){
      if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required for exports.');
      const rows=await store.listExport(filters(u));
      await store.logAudit(user.username,'csv_export',null,`rows=${rows.length}`);
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="TUPAD-Applications.csv"','Cache-Control':'no-store'});
      return res.end(csv(rows));
    }
    if(p==='/api/staff/audit'&&method==='GET'){
      if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required.');
      return sendJson(res,200,{ok:true,events:await store.getAudit(100)});
    }
    if(p==='/api/staff/sync-sheets'&&method==='POST'){
      if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required.');
      if(!google.configured())return apiError(res,503,'SHEETS_NOT_CONFIGURED','Google Sheets integration not configured.');
      const ids=await store.pendingSheetRecords(15);
      let synced=0,failed=0;
      for(const id of ids){const result=await google.syncApplication(id);result.ok?synced++:failed++;}
      await store.logAudit(user.username,'sheets_sync',null,`synced=${synced},failed=${failed}`);
      return sendJson(res,200,{ok:true,synced,failed});
    }
    const detail=p.match(/^\/api\/staff\/applications\/([0-9a-f-]{36})$/i);
    if(detail&&UUID.test(detail[1])){
      const id=detail[1];
      if(method==='GET'){
        const item=await store.applicationDetail(id);
        if(!item)return apiError(res,404,'NOT_FOUND','Application not found.');
        await store.logAudit(user.username,'application_view',id);
        const {encrypted_payload,applicant_key_hash,payload_fingerprint,submission_id,...safe}=item;
        return sendJson(res,200,{ok:true,application:safe});
      }
      if(method==='PATCH'){
        const body=await readJson(req),status=String(body.status||''),note=String(body.note||'').trim();
        if(!STATUSES.has(status)||note.length>300)return apiError(res,400,'STATUS_INVALID','Invalid status or note.');
        if(status==='rejected_duplicate'&&user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Only an administrator can reject potential duplicates.');
        const changed=await store.changeStatus(id,status,user.username,note);
        if(!changed)return apiError(res,404,'NOT_FOUND','Application not found.');
        return sendJson(res,200,{ok:true,...changed});
      }
    }
    return apiError(res,404,'NOT_FOUND','Staff endpoint not found.');
  }
  return apiError(res,404,'NOT_FOUND','Endpoint not found.');
}

function staticPage(req,res,pathname){
  let decoded;
  try{decoded=decodeURIComponent(pathname);}catch{return res.writeHead(400).end('Bad request');}
  const requested=decoded==='/'?'index.html':decoded.replace(/^\/+/, '');
  const full=path.resolve(PUBLIC_DIR,requested);
  if(!full.startsWith(PUBLIC_DIR+path.sep)||requested.startsWith('.'))return res.writeHead(403).end('Forbidden');
  if(path.extname(full).toLowerCase()==='.map')return res.writeHead(404).end('Not found');
  fs.stat(full,(err,stat)=>{
    if(err||!stat.isFile())return res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found');
    const ext=path.extname(full).toLowerCase();
    if(!MIME[ext])return res.writeHead(403).end('Forbidden');
    res.writeHead(200,{'Content-Type':MIME[ext],'Cache-Control':['.html','.css','.js'].includes(ext)?'no-store':'public, max-age=86400'});
    fs.createReadStream(full).pipe(res);
  });
}
const server=http.createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self'");
  res.setHeader('X-Permitted-Cross-Domain-Policies','none');
  if(process.env.NODE_ENV==='production')res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
  let u;try{u=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`);}catch{return res.writeHead(400).end('Bad request');}
  if(u.pathname==='/health'||u.pathname.startsWith('/api/')){
    Promise.resolve(handleApi(req,res,u)).catch(error=>{
      console.error('API operation failed:',error?.code||error?.message||'unknown');
      if(!res.headersSent)apiError(res,error.status||500,error.code==='DB_NOT_READY'?'DATABASE_NOT_READY':'SERVER_ERROR',error.status===400?error.message:'The request could not be completed.');
      else res.end();
    });
    return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end('Method not allowed');
  staticPage(req,res,u.pathname);
});

if(require.main===module){
  // Serve the public landing page even if the DB isn't configured yet, but never pretend to accept applications.
  (async()=>{
    try{
      getKey('DATA_ENCRYPTION_KEY');getKey('DUPLICATE_HMAC_KEY');staffUsers();
      await store.initDatabase();console.log('PostgreSQL application storage is ready.');
    }catch(e){console.error('Application storage is NOT ready:',e.message);}
    server.listen(PORT,'0.0.0.0',()=>console.log(`TUPAD website listening on port ${PORT}`));
  })();
}
module.exports={server,readJson,limited,csv};
