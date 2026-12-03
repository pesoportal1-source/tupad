'use strict';
// These routes are invoked only after staff cookie auth and CSRF checks.
const store=require('../../core/store');
const google=require('../../services/google');
const {hashPassword,staffUsers}=require('../../core/security');
const {UUID}=require('../constants');
const {apiError,sendJson,readJson}=require('../http');
const {PROGRAMS}=require('../../core/programs');
const {createApplicantsTablePdf}=require('../../services/report-pdf');
const usernameOk=value=>/^[a-z0-9._-]{3,40}$/i.test(value||'');
const adminOnly=(res,user)=>user.role==='admin'?true:(apiError(res,403,'ROLE_DENIED','Administrator permission required.'),false);
async function handleAdminOperations(req,res,url,user){
  const p=url.pathname,method=req.method;
  // One filter definition for the preview table and its matching PDF download.
  if((p==='/api/staff/export-applicants.pdf'||p==='/api/staff/filtered-applicants')&&method==='GET'){
    if(!adminOnly(res,user))return true;
    const program=String(url.searchParams.get('program')||'').trim();
    const barangay=String(url.searchParams.get('barangay')||'').trim().slice(0,80);
    const gender=String(url.searchParams.get('gender')||'').trim().toLowerCase();
    const age=String(url.searchParams.get('age')||'').trim().toLowerCase();
    if(!program&&!barangay&&!gender&&!age)return apiError(res,400,'FILTER_REQUIRED','Select at least one filter before viewing applicants or downloading.');
    if(program&&!Object.hasOwn(PROGRAMS,program))return apiError(res,400,'PROGRAM_INVALID','Invalid program.');
    if(gender&&!['male','female','both'].includes(gender))return apiError(res,400,'GENDER_INVALID','Choose Male, Female or Both.');
    if(age&&!['youth','non-youth'].includes(age))return apiError(res,400,'AGE_INVALID','Choose Youth (below 30) or Non-Youth (30 and above).');
    const filter={program,barangay,gender,age};
    const rows=await store.listApplicantsForPdf(filter);
    if(p==='/api/staff/filtered-applicants'){
      const page=Math.max(1,Math.min(1000,Number(url.searchParams.get('page'))||1)),limit=25;
      return sendJson(res,200,{ok:true,total:rows.length,page,limit,rows:rows.slice((page-1)*limit,page*limit)});
    }
    const pdf=createApplicantsTablePdf(rows,{
      Program:PROGRAMS[program]||'',Barangay:barangay,
      Gender:gender==='both'?'Male and Female':gender,
      Age:age==='youth'?'Under 30':age==='non-youth'?'30 and above':''
    });
    await store.logAudit(user.username,'pdf_export',null,'rows='+rows.length);
    res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="TUPAD-Applicants-Filtered.pdf"','Content-Length':pdf.length,'Cache-Control':'no-store'});
    res.end(pdf);return true;
  }
  if(p==='/api/staff/admin-users'&&['GET','POST'].includes(method)){
    if(!adminOnly(res,user))return true;
    if(method==='GET')return sendJson(res,200,{ok:true,users:await store.listStaffAccounts()});
    const body=await readJson(req);
    const username=String(body.username||'').trim(),role=String(body.role||''),password=String(body.password||'');
    if(!usernameOk(username)||!['admin','reviewer'].includes(role)||password.length<12||password.length>200)
      return apiError(res,400,'INVALID_USER','Username, role and a password of 12-200 characters are required.');
    if(staffUsers().some(u=>u.username.toLowerCase()===username.toLowerCase())||await store.getStaffAccount(username))
      return apiError(res,409,'USER_EXISTS','Staff username already exists.');
    try{
      const added=await store.createStaffAccount({username,role,hash:hashPassword(password)});
      await store.logAudit(user.username,'staff_user_create',null,username+' ('+role+')');
      return sendJson(res,201,{ok:true,user:{username:added.username,role:added.role,managed:'database'}});
    }catch(error){
      if(error.code==='23505')return apiError(res,409,'USER_EXISTS','Staff username already exists.');
      throw error;
    }
  }
  const account=p.match(/^\/api\/staff\/admin-users\/([a-z0-9._-]{3,40})$/i);
  if(account&&['PATCH','DELETE'].includes(method)){
    if(!adminOnly(res,user))return true;
    const name=account[1];
    if(staffUsers().some(u=>u.username.toLowerCase()===name.toLowerCase()))
      return apiError(res,403,'RAILWAY_MANAGED','This account is controlled by Railway Variables.');
    if(method==='DELETE'){
      if(name.toLowerCase()===user.username.toLowerCase())return apiError(res,400,'SELF_DELETE','You cannot delete your active account.');
      const removed=await store.deleteStaffAccount(name);
      if(!removed)return apiError(res,404,'NOT_FOUND','User not found.');
      await store.logAudit(user.username,'staff_user_delete',null,name);
      return sendJson(res,200,{ok:true});
    }
    const body=await readJson(req),role=String(body.role||''),password=String(body.password||'');
    if(role&&!['admin','reviewer'].includes(role))return apiError(res,400,'INVALID_ROLE','Invalid role.');
    if(password&&(password.length<12||password.length>200))return apiError(res,400,'INVALID_PASSWORD','Password must be 12-200 characters.');
    if(!role&&!password)return apiError(res,400,'NO_CHANGES','Choose a role or a new password.');
    const revised=await store.updateStaffAccount(name,{role:role||undefined,hash:password?hashPassword(password):undefined});
    if(!revised)return apiError(res,404,'NOT_FOUND','User not found.');
    await store.logAudit(user.username,'staff_user_edit',null,name);
    return sendJson(res,200,{ok:true,user:{username:revised.username,role:revised.role,managed:'database'}});
  }
  const application=p.match(/^\/api\/staff\/applications\/([0-9a-f-]{36})$/i);
  if(application&&UUID.test(application[1])){
    const id=application[1];
    if(method==='DELETE'){
      if(!adminOnly(res,user))return true;
      const deleted=await store.deleteApplication(id,user.username);
      if(!deleted)return apiError(res,404,'NOT_FOUND','Applicant not found.');
      const result=google.configured()?await google.deleteApplication(deleted.reference_number,deleted.program_key):{ok:false};
      if(result.ok)await store.confirmSheetDeletion(deleted.reference_number);
      return sendJson(res,200,{ok:true,reference:deleted.reference_number,sheetsDeleted:result.ok,sheetsDeletionPending:!result.ok});
    }
    if(method==='PATCH'&&url.searchParams.get('edit')==='1'){
      if(!adminOnly(res,user))return true;
      const body=await readJson(req),fields={};
      for(const key of ['programKey','surname','firstName','middleName','suffix','dateOfBirth','gender','email',
        'contactNumber','addressStreet','addressBarangay','addressCity','addressProvince'])
        if(Object.hasOwn(body,key))fields[key]=body[key];
      if(fields.programKey&&!Object.hasOwn(PROGRAMS,fields.programKey))return apiError(res,400,'PROGRAM_INVALID','Invalid program.');
      const revised=await store.updateApplication(id,fields,user.username);
      if(!revised)return apiError(res,404,'NOT_FOUND','Applicant not found.');
      const sync=google.configured()?await google.syncApplication(id):{ok:false};
      const {encrypted_payload,applicant_key_hash,payload_fingerprint,submission_id,...safe}=revised;
      return sendJson(res,200,{ok:true,application:safe,sheetsSynced:!!sync.ok});
    }
  }
  return false;
}
module.exports={handleAdminOperations};
