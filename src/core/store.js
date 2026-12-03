"use strict";
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {encrypt, decrypt, duplicateKey, normalizeName, hashToken, receiptToken, staffUsers} = require('./security');
const {PROGRAMS} = require('./programs');
let pool;
async function initDatabase() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing; add a Railway PostgreSQL service.');
  const {Pool} = require('pg');
  const candidate = new Pool({connectionString:process.env.DATABASE_URL, max:10, connectionTimeoutMillis:8000, idleTimeoutMillis:30000,
    ...(process.env.PGSSLMODE === 'require' ? {ssl:{rejectUnauthorized:true}} : {})});
  try {
    await candidate.query(fs.readFileSync(path.resolve(__dirname, '../../sql/schema.sql'), 'utf8'));
    await candidate.query('DELETE FROM drafts WHERE expires_at < now()');
    await candidate.query('DELETE FROM staff_sessions WHERE expires_at < now()');
    pool = candidate;
    return true;
  } catch (error) {
    await candidate.end().catch(() => {});
    throw error;
  }
}
function requirePool() { if (!pool) throw Object.assign(new Error('Database is not ready.'),{code:'DB_NOT_READY'}); return pool; }
function ready() {return !!pool;}
function generateReference(id) {return `TUPAD-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${id.replace(/-/g,'').slice(0,12).toUpperCase()}`;}
async function createDraft(programKey) {
  const id=crypto.randomUUID(), token=crypto.randomBytes(32).toString('base64url');
  await requirePool().query('INSERT INTO drafts(id,token_hash,program_key,encrypted_snapshot) VALUES($1,$2,$3,$4)',
    [id,hashToken(token),programKey,encrypt({version:3,page:0,data:{},signature:''})]);
  return {id, token};
}
async function getDraft(id,token) {
  const result=await requirePool().query('SELECT encrypted_snapshot FROM drafts WHERE id=$1 AND token_hash=$2 AND expires_at>now()', [id,hashToken(token)]);
  return result.rows[0] ? decrypt(result.rows[0].encrypted_snapshot) : null;
}
async function updateDraft(id,token,programKey,snapshot) {
  const result=await requirePool().query(`UPDATE drafts SET encrypted_snapshot=$1,updated_at=now(),expires_at=now()+interval '7 days' WHERE id=$2 AND token_hash=$3 AND program_key=$4 AND expires_at>now() RETURNING id`,
    [encrypt(snapshot),id,hashToken(token),programKey]);
  return result.rowCount===1;
}
async function deleteDraft(id,token) {
  await requirePool().query('DELETE FROM drafts WHERE id=$1 AND token_hash=$2',[id,hashToken(token)]);
}
async function createApplication(payload) {
  const db=requirePool(), id=crypto.randomUUID(), data=payload.data;
  const programTitle=PROGRAMS[payload.programKey];
  const applicantName=[data.surname,data.firstName,data.middleName,data.suffix].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
  const key=duplicateKey(data);
  const fingerprint=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    // Lock by duplicate identity to prevent concurrent applications evading the flag.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
    const old=await client.query('SELECT id,submission_id,payload_fingerprint,reference_number,status,program_title,created_at FROM applications WHERE submission_id=$1',[payload.submissionId]);
    if (old.rows.length) {
      await client.query('COMMIT');
      if (old.rows[0].payload_fingerprint !== fingerprint) return {conflict:true};
      return formatReceipt(old.rows[0],payload.submissionId,true);
    }
    const dupe=await client.query('SELECT id FROM applications WHERE applicant_key_hash=$1 ORDER BY created_at ASC LIMIT 1',[key]);
    const dupId=dupe.rows[0]?.id || null;
    const status=dupId?'duplicate_review':'for_review';
    const ref=generateReference(id);
    const stored=await client.query(`INSERT INTO applications
      (id,submission_id,payload_fingerprint,reference_number,program_key,program_title,applicant_name,search_name,applicant_key_hash,barangay,status,duplicate_of,duplicate_flag,encrypted_payload,sheets_state)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id,submission_id,reference_number,status,program_title,created_at`,
      [id,payload.submissionId,fingerprint,ref,payload.programKey,programTitle,applicantName,normalizeName(applicantName),key,data.addressBarangay || data.barangay || '',status,dupId,!!dupId,encrypt({data,signatureData:payload.signatureData}),process.env.GOOGLE_APPS_SCRIPT_URL?'pending':'disabled']);
    await client.query('COMMIT');
    return formatReceipt(stored.rows[0],payload.submissionId,false);
  } catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
  finally {client.release();}
}
function formatReceipt(row,submissionId,replayed) {
  return {ok:true,applicationId:row.reference_number,programName:row.program_title,receivedAt:row.created_at,
    reviewStatus:'received',duplicateReview:row.status==='duplicate_review',
    receiptToken:receiptToken(submissionId,row.reference_number),replayed};
}
async function applicationDetailByReference(reference) {
  const r=await requirePool().query('SELECT id FROM applications WHERE reference_number=$1',[reference]);return r.rows[0]||null;
}
async function getApplicationForReceipt(reference,token) {
  const result=await requirePool().query('SELECT * FROM applications WHERE reference_number=$1',[reference]);
  if (!result.rows.length) return null;
  const row=result.rows[0];
  const expected=receiptToken(row.submission_id,row.reference_number);
  if (!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(String(token||'').padEnd(expected.length,' ').slice(0,expected.length))) || String(token||'').length!==expected.length) return null;
  return row;
}
async function createSession(username, role, token, csrf) {
  await requirePool().query('INSERT INTO staff_sessions(token_hash,staff_username,staff_role,csrf_token,expires_at) VALUES($1,$2,$3,$4,now()+interval \'8 hours\')',[hashToken(token),username,role,csrf]);
}
async function getSession(token) {
  if (!token) return null;
  const result=await requirePool().query('SELECT staff_username AS username,staff_role AS role,csrf_token AS csrf FROM staff_sessions WHERE token_hash=$1 AND expires_at>now()',[hashToken(token)]);
  const current=result.rows[0];
  if(!current)return null;
  const legacy=staffUsers().find(u=>u.username.toLowerCase()===current.username.toLowerCase());
  if(legacy)return {...current,role:legacy.role};
  const active=await getStaffAccount(current.username);
  return active ? {...current,role:active.role} : null;
}
async function endSession(token){await requirePool().query('DELETE FROM staff_sessions WHERE token_hash=$1',[hashToken(token)]);}
async function logAudit(username,action,id=null,detail='') {
  await requirePool().query('INSERT INTO audit_log(staff_username,action,application_id,detail) VALUES($1,$2,$3,$4)',[username,action,id,detail.slice(0,300)]);
}
async function summary() {
  const [totals, program, barangays] = await Promise.all([
    requirePool().query('SELECT status,COUNT(*)::int AS count FROM applications GROUP BY status'),
    requirePool().query('SELECT program_key,COUNT(*)::int AS count FROM applications GROUP BY program_key ORDER BY program_key'),
    requirePool().query("SELECT barangay,COUNT(*)::int AS count FROM applications WHERE barangay<>'' GROUP BY barangay ORDER BY count DESC LIMIT 12")
  ]);
  const statusCounts=Object.fromEntries(totals.rows.map(r=>[r.status,r.count]));
  return {statusCounts, total:Object.values(statusCounts).reduce((a,b)=>a+b,0), programs:program.rows, barangays:barangays.rows};
}
function searchWhere(q,status,program) {
  const args=[], parts=[];
  if (status){args.push(status);parts.push(`status=$${args.length}`);}
  if(program){args.push(program);parts.push(`program_key=$${args.length}`);}
  if(q){args.push(`%${normalizeName(q).replace(/[\\%_]/g,'\\$&')}%`);parts.push(`(search_name LIKE $${args.length} ESCAPE '\\' OR LOWER(reference_number) LIKE $${args.length} ESCAPE '\\')`);}
  return {args,clause:parts.length?`WHERE ${parts.join(' AND ')}`:''};
}
async function listApplications({q='',status='',program='',page=1,limit=20}) {
  const {args,clause}=searchWhere(q,status,program);
  const db=requirePool();
  const count=await db.query(`SELECT COUNT(*)::int AS total FROM applications ${clause}`,args);
  const row=await db.query(`SELECT id,reference_number,program_key,program_title,applicant_name,barangay,status,duplicate_flag,sheets_state,created_at,updated_at FROM applications ${clause} ORDER BY created_at DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,limit,(page-1)*limit]);
  return {total:count.rows[0].total,page,limit,rows:row.rows};
}
async function listExport({q='',status='',program=''}) {
  const {args,clause}=searchWhere(q,status,program);
  const r=await requirePool().query(`SELECT reference_number,program_title,applicant_name,barangay,status,duplicate_flag,sheets_state,created_at FROM applications ${clause} ORDER BY created_at DESC LIMIT 20000`,args);
  return r.rows;
}
async function applicationDetail(id) {
  const r=await requirePool().query('SELECT * FROM applications WHERE id=$1',[id]);
  if(!r.rows.length)return null;
  const row=r.rows[0];
  const content=decrypt(row.encrypted_payload);
  return {...row, data:content.data,signatureData:content.signatureData};
}
async function changeStatus(id,status,username,note) {
  const c=await requirePool().connect();
  try {
    await c.query('BEGIN');
    const old=await c.query('SELECT status FROM applications WHERE id=$1 FOR UPDATE',[id]);
    if(!old.rows.length){await c.query('ROLLBACK');return null;}
    await c.query('UPDATE applications SET status=$1,updated_at=now(),sheets_state=CASE WHEN sheets_state=\'disabled\' THEN \'disabled\' ELSE \'pending\' END WHERE id=$2',[status,id]);
    await c.query('INSERT INTO audit_log(staff_username,action,application_id,detail) VALUES($1,$2,$3,$4)',[username,'status_change',id,`${old.rows[0].status} -> ${status}${note?` | ${note.slice(0,180)}`:''}`]);
    await c.query('COMMIT');
    return {oldStatus:old.rows[0].status,status};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
async function getAudit(limit=100) {
  const r=await requirePool().query('SELECT id,staff_username,action,detail,happened_at,application_id FROM audit_log ORDER BY happened_at DESC LIMIT $1',[limit]);
  return r.rows;
}
async function pendingSheetRecords(limit=25) {
  const result=await requirePool().query("SELECT id FROM applications WHERE sheets_state IN ('pending','failed','disabled') ORDER BY created_at LIMIT $1",[limit]);
  return result.rows.map(r=>r.id);
}
async function setSheetsState(id,state) {
  await requirePool().query('UPDATE applications SET sheets_state=$1,sheets_synced_at=CASE WHEN $1=\'synced\' THEN now() ELSE sheets_synced_at END WHERE id=$2',[state,id]);
}

function applicantAge(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||'')))return null;
  const birth=new Date(value+'T00:00:00Z'),now=new Date();
  if(Number.isNaN(birth.getTime())||birth.getTime()>now.getTime())return null;
  let years=now.getUTCFullYear()-birth.getUTCFullYear();
  if(now.getUTCMonth()<birth.getUTCMonth()||(now.getUTCMonth()===birth.getUTCMonth()&&now.getUTCDate()<birth.getUTCDate()))years--;
  return years>=0&&years<=120?years:null;
}
async function updateApplication(id,changes,username){
  const c=await requirePool().connect();
  try {
    await c.query('BEGIN');
    const r=await c.query('SELECT * FROM applications WHERE id=$1 FOR UPDATE',[id]);
    if(!r.rowCount){await c.query('ROLLBACK');return null;}
    const old=r.rows[0],payload=decrypt(old.encrypted_payload),data={...payload.data};
    const keys=['surname','firstName','middleName','suffix','gender','dateOfBirth','contactNumber','email',
      'addressStreet','addressBarangay','addressCity','addressProvince'];
    for(const key of keys)if(Object.hasOwn(changes,key))data[key]=String(changes[key]??'').trim();
    const programKey=Object.hasOwn(PROGRAMS,changes.programKey)?changes.programKey:old.program_key;
    const name=[data.surname,data.firstName,data.middleName,data.suffix].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
    if(!data.surname||!data.firstName||!data.dateOfBirth||!name)
      throw Object.assign(new Error('Surname, first name and birth date are required.'),{status:400});
    const identity=duplicateKey(data);
    const dupe=await c.query('SELECT id FROM applications WHERE applicant_key_hash=$1 AND id<>$2 ORDER BY created_at LIMIT 1',[identity,id]);
    const dupeId=dupe.rows[0]?.id||null;
    const status=dupeId ? 'duplicate_review' : (old.status==='duplicate_review'?'for_review':old.status);
    await c.query(`UPDATE applications SET program_key=$1,program_title=$2,applicant_name=$3,search_name=$4,
      applicant_key_hash=$5,barangay=$6,status=$7,duplicate_of=$8,duplicate_flag=$9,encrypted_payload=$10,
      sheets_state=CASE WHEN sheets_state='disabled' THEN 'disabled' ELSE 'pending' END,updated_at=now()
      WHERE id=$11`,[programKey,PROGRAMS[programKey],name,normalizeName(name),identity,data.addressBarangay||'',
        status,dupeId,!!dupeId,encrypt({data,signatureData:payload.signatureData}),id]);
    await c.query('INSERT INTO audit_log(staff_username,action,application_id,detail) VALUES($1,$2,$3,$4)',
      [username,'application_edit',id,'Applicant information updated']);
    await c.query('COMMIT');
    return applicationDetail(id);
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
async function deleteApplication(id,username){
  const c=await requirePool().connect();
  try{
    await c.query('BEGIN');
    const found=await c.query('SELECT reference_number,program_key FROM applications WHERE id=$1 FOR UPDATE',[id]);
    if(!found.rowCount){await c.query('ROLLBACK');return null;}
    const row=found.rows[0];
    await c.query('INSERT INTO sheet_deletion_queue(reference_number,program_key) VALUES($1,$2) ON CONFLICT DO NOTHING',[row.reference_number,row.program_key]);
    // Other applicants may refer to this reference during duplicate review.
    await c.query('UPDATE applications SET duplicate_of=NULL WHERE duplicate_of=$1',[id]);
    await c.query('DELETE FROM applications WHERE id=$1',[id]);
    await c.query('INSERT INTO audit_log(staff_username,action,application_id,detail) VALUES($1,$2,NULL,$3)',
      [username,'application_delete','Deleted record '+row.reference_number]);
    await c.query('COMMIT');
    return row;
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
async function pendingSheetDeletions(limit=15){
  const r=await requirePool().query('SELECT reference_number,program_key FROM sheet_deletion_queue ORDER BY created_at LIMIT $1',[limit]);
  return r.rows;
}
async function confirmSheetDeletion(reference){
  await requirePool().query('DELETE FROM sheet_deletion_queue WHERE reference_number=$1',[reference]);
}
// Report filters are shared by the on-screen Applicants list and the PDF export.
function matchesReportDemographics(data,filters,years=applicantAge(data.dateOfBirth)){
  const gender=String(data.gender||'').trim().toLowerCase();
  if(filters.gender==='both'&&gender!=='male'&&gender!=='female')return false;
  if(filters.gender&&filters.gender!=='both'&&gender!==filters.gender)return false;
  if(filters.age==='youth'&&(years===null||years>=30))return false;
  if(filters.age==='non-youth'&&(years===null||years<30))return false;
  return true;
}
async function listApplicantsForPdf({program='',barangay='',gender='',age=''}={}){
  const parts=[],args=[];
  if(program){args.push(program);parts.push('program_key=$'+args.length);}
  if(barangay){args.push(barangay.trim().toLowerCase());parts.push('LOWER(TRIM(barangay))=$'+args.length);}
  const where=parts.length?'WHERE '+parts.join(' AND '):'';
  const rows=(await requirePool().query(`SELECT id,reference_number,program_title,encrypted_payload
    FROM applications ${where} ORDER BY applicant_name ASC LIMIT 20000`,args)).rows;
  const results=[];
  for(const row of rows){
    const data=decrypt(row.encrypted_payload).data||{};
    const personAge=applicantAge(data.dateOfBirth);
    if(!matchesReportDemographics(data,{gender,age},personAge))continue;
    results.push({
      id:row.id,
      name:[data.surname,data.firstName,data.middleName,data.suffix].filter(Boolean).join(' ').trim()||row.reference_number,
      gender:String(data.gender||'').trim()||'-',
      age:personAge??'-',
      address:[data.addressStreet,data.addressBarangay||data.barangay,data.addressCity||data.municipalityCity,
        data.addressProvince||data.province].filter(Boolean).join(', ')||'-',
      contactNumber:String(data.contactNumber||'').trim()||'-',
      program:row.program_title
    });
  }
  return results;
}

async function getStaffAccount(username){
  const r=await requirePool().query('SELECT username,password_hash AS hash,role,created_at,updated_at FROM staff_accounts WHERE LOWER(username)=LOWER($1)',[String(username||'').trim()]);
  return r.rows[0]||null;
}
async function listStaffAccounts(){
  const saved=(await requirePool().query('SELECT username,role,created_at,updated_at FROM staff_accounts ORDER BY username')).rows
    .map(x=>({...x,managed:'database'}));
  const legacy=staffUsers().map(x=>({username:x.username,role:x.role,managed:'railway',created_at:null,updated_at:null}));
  return [...legacy,...saved.filter(x=>!legacy.some(y=>y.username.toLowerCase()===x.username.toLowerCase()))];
}
async function createStaffAccount({username,hash,role}){
  await requirePool().query('INSERT INTO staff_accounts(username,password_hash,role) VALUES($1,$2,$3)',[username,hash,role]);
  return getStaffAccount(username);
}
async function updateStaffAccount(username,{hash,role}){
  const c=await requirePool().connect();
  try{
    await c.query('BEGIN');
    const original=await c.query('SELECT username,role FROM staff_accounts WHERE LOWER(username)=LOWER($1) FOR UPDATE',[username]);
    if(!original.rowCount){await c.query('ROLLBACK');return null;}
    if(role==='reviewer'&&original.rows[0].role==='admin'){
      const admins=(await c.query("SELECT COUNT(*)::int AS n FROM staff_accounts WHERE role='admin'")).rows[0].n+
        staffUsers().filter(x=>x.role==='admin').length;
      if(admins<=1)throw Object.assign(new Error('At least one admin must remain.'),{status:400});
    }
    if(hash||role)await c.query('UPDATE staff_accounts SET password_hash=COALESCE($1,password_hash),role=COALESCE($2,role),updated_at=now() WHERE LOWER(username)=LOWER($3)',[hash||null,role||null,username]);
    await c.query('DELETE FROM staff_sessions WHERE LOWER(staff_username)=LOWER($1)',[username]);
    await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  return getStaffAccount(username);
}
async function deleteStaffAccount(username){
  const c=await requirePool().connect();
  try{
    await c.query('BEGIN');
    const old=await c.query('SELECT username,role FROM staff_accounts WHERE LOWER(username)=LOWER($1) FOR UPDATE',[username]);
    if(!old.rowCount){await c.query('ROLLBACK');return false;}
    const n=(await c.query("SELECT COUNT(*)::int AS n FROM staff_accounts WHERE role='admin'")).rows[0].n+
      staffUsers().filter(x=>x.role==='admin').length;
    if(old.rows[0].role==='admin'&&n<=1)throw Object.assign(new Error('At least one administrator must remain.'),{status:400});
    await c.query('DELETE FROM staff_sessions WHERE LOWER(staff_username)=LOWER($1)',[username]);
    await c.query('DELETE FROM staff_accounts WHERE LOWER(username)=LOWER($1)',[username]);
    await c.query('COMMIT');return true;
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
module.exports={PROGRAMS,initDatabase,ready,createDraft,getDraft,updateDraft,deleteDraft,createApplication,getApplicationForReceipt,
  applicationDetailByReference,createSession,getSession,endSession,logAudit,summary,listApplications,listExport,applicationDetail,changeStatus,getAudit,pendingSheetRecords,setSheetsState,
  updateApplication,deleteApplication,pendingSheetDeletions,confirmSheetDeletion,listApplicantsForPdf,matchesReportDemographics,applicantAge,
  getStaffAccount,listStaffAccounts,createStaffAccount,updateStaffAccount,deleteStaffAccount};
