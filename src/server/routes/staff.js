'use strict';
const crypto=require('node:crypto');
const store=require('../../core/store');
const {verifyPassword,staffUsers}=require('../../core/security');
const google=require('../../services/google');
const {UUID,STATUSES}=require('../constants');
const {auth,setCookie,sameOrigin}=require('../auth');
const {limited}=require('../rate-limit');
const {filters,csv}=require('../reports');
const {sendJson,apiError,readJson}=require('../http');
const {handleAdminOperations}=require('./admin-operations');

async function handleStaff(req,res,url) {
  const p=url.pathname,method=req.method;
  if(p==='/api/staff/login'&&method==='POST'){
    if(limited(req,'staff_login',8,15*60000))return apiError(res,429,'RATE_LIMIT','Too many login attempts. Try again later.');
    if(!sameOrigin(req))return apiError(res,403,'ORIGIN','Login origin not permitted.');
    const body=await readJson(req),username=String(body.username||'').trim(),password=String(body.password||'');
    const user=(await store.getStaffAccount(username))||staffUsers().find(u=>u.username.toLowerCase()===username.toLowerCase());
    // Perform scrypt for unknown usernames too, to reduce username enumeration.
    const fallback='scrypt$00000000000000000000000000000000$'+'0'.repeat(128);
    const pass=password.length<=200&&verifyPassword(password,user?.hash||fallback);
    if(!pass||!user)return apiError(res,401,'LOGIN_FAILED','Invalid username or password.');
    const token=crypto.randomBytes(32).toString('base64url'),csrf=crypto.randomBytes(32).toString('base64url');
    await store.createSession(user.username,user.role,token,csrf);
    await store.logAudit(user.username,'login');
    setCookie(res,token);
    return sendJson(res,200,{ok:true,username:user.username,role:user.role,csrf});
  }
  if(p==='/api/staff/me'&&method==='GET'){
    const user=await auth(req,res);if(!user)return true;
    return sendJson(res,200,{ok:true,username:user.username,role:user.role,csrf:user.csrf});
  }
  if(p==='/api/staff/logout'&&method==='POST'){
    const user=await auth(req,res,{csrf:true});if(!user)return true;
    await store.endSession(user.token);
    setCookie(res,'',true);
    return sendJson(res,200,{ok:true});
  }
  if(!p.startsWith('/api/staff/'))return false;
  const mutation=['POST','PATCH','PUT','DELETE'].includes(method);
  const user=await auth(req,res,{csrf:mutation});if(!user)return true;

  if(await handleAdminOperations(req,res,url,user))return true;

  if(p==='/api/staff/summary'&&method==='GET')return sendJson(res,200,{ok:true,...await store.summary()});
  if(p==='/api/staff/applications'&&method==='GET'){
    const options=filters(url),page=Math.max(1,Math.min(100000,Number(url.searchParams.get('page'))||1));
    return sendJson(res,200,{ok:true,...await store.listApplications({...options,page,limit:20})});
  }
  if(p==='/api/staff/export.csv'&&method==='GET'){
    if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required for exports.');
    const rows=await store.listExport(filters(url));
    await store.logAudit(user.username,'csv_export',null,`rows=${rows.length}`);
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="TUPAD-Applications.csv"','Cache-Control':'no-store'});
    res.end(csv(rows));return true;
  }
  if(p==='/api/staff/audit'&&method==='GET'){
    if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required.');
    return sendJson(res,200,{ok:true,events:await store.getAudit(100)});
  }
  if(p==='/api/staff/sync-sheets'&&method==='POST'){
    if(user.role!=='admin')return apiError(res,403,'ROLE_DENIED','Administrator access required.');
    if(!google.configured())return apiError(res,503,'SHEETS_NOT_CONFIGURED','Google Sheets integration not configured.');
    const queue=await store.pendingSheetDeletions(15);
    let deleted=0,deletionFailed=0,synced=0,failed=0;
    for(const item of queue){
      const result=await google.deleteApplication(item.reference_number,item.program_key);
      if(result.ok){deleted++;await store.confirmSheetDeletion(item.reference_number);}
      else deletionFailed++;
    }
    const ids=await store.pendingSheetRecords(15);
    for(const id of ids){const result=await google.syncApplication(id);result.ok?synced++:failed++;}
    await store.logAudit(user.username,'sheets_sync',null,`synced=${synced},failed=${failed},deleted=${deleted},deletionFailed=${deletionFailed}`);
    return sendJson(res,200,{ok:true,synced,failed,deleted,deletionFailed});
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
      const sheetResult=google.configured()?await google.syncApplication(id):{ok:false};
      return sendJson(res,200,{ok:true,...changed,sheetsSynced:!!sheetResult.ok});
    }
  }
  return apiError(res,404,'NOT_FOUND','Staff endpoint not found.');
}
module.exports={handleStaff};
