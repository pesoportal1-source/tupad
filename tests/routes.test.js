'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('../src/core/store');
const google=require('../src/services/google');
const {hashPassword}=require('../src/core/security');
const {server}=require('../server');

// Simulated route checks, not a live PostgreSQL or Google integration test.
test('split routes preserve draft, submission, receipt, staff login, CSRF and review APIs',async()=>{
  const originals={};
  const overrides={
    ready:()=>true,
    createDraft:async()=>({id:'11111111-1111-4111-8111-111111111111',token:'x'.repeat(43)}),
    createApplication:async()=>({ok:true,applicationId:'TUPAD-20261202-AAAAAAAAAAAA',receiptToken:'t'.repeat(64),duplicateReview:false}),
    applicationDetailByReference:async()=>({id:'11111111-1111-4111-8111-111111111111'}),
    getApplicationForReceipt:async()=>({reference_number:'TUPAD-20261202-AAAAAAAAAAAA',applicant_name:'Test Applicant',program_title:'SkillPass',created_at:'2026-12-02T00:00:00Z'}),
    createSession:async()=>{},
    getSession:async()=>null,
    logAudit:async()=>{},
    summary:async()=>({total:0,statusCounts:{},programs:[],barangays:[]}),
    listApplications:async()=>({total:0,page:1,limit:20,rows:[]}),
    changeStatus:async()=>({oldStatus:'for_review',status:'verified'})
  };
  for(const [key,val] of Object.entries(overrides)){originals[key]=store[key];store[key]=val;}
  const priorAdmin=process.env.ADMIN_USERNAME;
  const priorHash=process.env.ADMIN_PASSWORD_HASH;
  const priorStaff=process.env.STAFF_USERS_JSON;
  const originalGoogle=google.configured;
  process.env.ADMIN_USERNAME='test_admin';
  process.env.ADMIN_PASSWORD_HASH=hashPassword('Test-password-123456!');
  delete process.env.STAFF_USERS_JSON;
  google.configured=()=>false;

  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',error=>error?reject(error):resolve()));
  try {
    const base=`http://127.0.0.1:${server.address().port}`;
    const post=(p,payload,headers={})=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(payload)});
    let r=await post('/api/drafts',{programKey:'skillpass'});
    assert.equal(r.status,201);
    assert.equal((await r.json()).token.length,43);
    r=await post('/api/drafts',{programKey:'unknown'});
    assert.equal(r.status,400);

    r=await fetch(base+'/api/staff/summary');
    assert.equal(r.status,401);
    r=await post('/api/staff/login',{username:'test_admin',password:'bad-password'});
    assert.equal(r.status,401);
    r=await post('/api/staff/login',{username:'test_admin',password:'Test-password-123456!'});
    assert.equal(r.status,200);
    const cookie=r.headers.get('set-cookie').split(';')[0];
    const {csrf}=await r.json();
    store.getSession=async()=>({username:'test_admin',role:'admin',csrf});
    r=await fetch(base+'/api/staff/summary',{headers:{cookie}});
    assert.equal(r.status,200);
    assert.equal((await r.json()).total,0);
    const id='11111111-1111-4111-8111-111111111111';
    r=await fetch(base+'/api/staff/applications/'+id,{method:'PATCH',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({status:'verified'})});
    assert.equal(r.status,403,'mutation requires anti-CSRF token');
    r=await fetch(base+'/api/staff/applications/'+id,{method:'PATCH',headers:{cookie,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify({status:'verified'})});
    assert.equal(r.status,200);
    assert.equal((await r.json()).status,'verified');

    // Required PESO form fields remain unchanged.
    const signature='data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(92)]).toString('base64');
    const payload={programKey:'skillpass',submissionId:'submission-test-123',data:{surname:'Test',firstName:'Applicant',dateOfBirth:'1990-01-01',contactNumber:'09171234567',certify:['Yes']},signatureData:signature};
    r=await post('/api/applications',payload);
    assert.equal(r.status,200);
    assert.equal((await r.json()).applicationId,'TUPAD-20261202-AAAAAAAAAAAA');
    r=await fetch(base+'/api/receipts/TUPAD-20261202-AAAAAAAAAAAA',{headers:{authorization:'Bearer '+'t'.repeat(64)}});
    assert.equal(r.status,200);
    assert.match(r.headers.get('content-type'),/application\/pdf/);
    assert.equal((await r.arrayBuffer()).byteLength>0,true);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    for(const [key,val] of Object.entries(originals))store[key]=val;
    google.configured=originalGoogle;
    if(priorAdmin===undefined)delete process.env.ADMIN_USERNAME;else process.env.ADMIN_USERNAME=priorAdmin;
    if(priorHash===undefined)delete process.env.ADMIN_PASSWORD_HASH;else process.env.ADMIN_PASSWORD_HASH=priorHash;
    if(priorStaff===undefined)delete process.env.STAFF_USERS_JSON;else process.env.STAFF_USERS_JSON=priorStaff;
  }
});
