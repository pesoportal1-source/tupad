'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {server}=require('../src/server/app');
const store=require('../src/core/store');
const {createApplicantsTablePdf}=require('../src/services/report-pdf');
const root=path.resolve(__dirname,'..');
test('public login button, staff tabs and Google removal workflow are present',()=>{
  const home=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
  const staff=fs.readFileSync(path.join(root,'src/server/views/pesoadmin.html'),'utf8');
  const google=fs.readFileSync(path.join(root,'google-apps-script/Code.gs'),'utf8');
  const sql=fs.readFileSync(path.join(root,'sql/schema.sql'),'utf8');
  assert.match(home,/href="\/pesoadmin"[^>]*>.*Login as PESO\./);
  for(const id of ['staff-pdf-form','staff-user-form','staff-edit-form','staff-delete-applicant']){
    assert.match(staff,new RegExp('id="'+id+'"'));
  }
  assert.match(google,/delete_application/);
  assert.match(google,/removeReferenceAcrossTabs_/);
  assert.match(google,/trashSignature_/);
  assert.match(sql,/sheet_deletion_queue/);
  assert.match(sql,/staff_accounts/);
});
test('filtered applicant report is a portrait six-column PDF',()=>{
  const buffer=createApplicantsTablePdf([{name:'Sample Applicant',gender:'Female',age:26,
    address:'Rosario La Union',program:'SkillPass',contactNumber:'09170000000'}],{Program:'SkillPass'});
  const content=buffer.toString('latin1');
  assert.match(content,/^%PDF-1\.4/);
  assert.match(content,/\/MediaBox \[0 0 595 842\]/);
  for(const col of ['Name','Gender','Age','Address','Program Selected','Contact Number'])
    assert.ok(content.includes('('+col+')'),col);
  assert.ok(content.includes('Sample Applicant'));
});
test('new admin endpoints reject missing staff authentication',async t=>{
  const original=store.ready;
  store.ready=()=>true;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));store.ready=original;});
  const base='http://127.0.0.1:'+server.address().port;
  for(const url of ['/api/staff/admin-users','/api/staff/export-applicants.pdf?program=skillpass']){
    const response=await fetch(base+url);
    assert.equal(response.status,401,url);
  }
  const response=await fetch(base+'/api/staff/applications/123e4567-e89b-42d3-a456-426614174000',
    {method:'DELETE'});
  assert.equal(response.status,401);
});
