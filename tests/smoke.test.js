"use strict";
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {server}=require('../server');
const {getKey}=require('../src/core/security');
const root=path.join(__dirname,'..');

test('all requested public pages and static assets load, without a database',async()=>{
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',error=>error?reject(error):resolve()));
  try{
    const base=`http://127.0.0.1:${server.address().port}`;
    for(const page of ['/','/programs.html','/registration.html?program=skillpass','/pesoadmin','/privacy.html','/css/programs.css','/js/registration.js','/img/rosario-seal.png','/img/peso-logo.png']){
      const response=await fetch(base+page);
      assert.equal(response.status,200,`${page} should load`);
      assert.ok((await response.arrayBuffer()).byteLength>0,`${page} should not be empty`);
    }
    for(const old of ['/admin.html','/admin','/staff']){
      const response=await fetch(base+old);
      assert.equal(response.status,404,`old staff login ${old} must not be publicly served`);
    }
    const staffPage=await fetch(base+'/pesoadmin');
    assert.equal(staffPage.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
    assert.match(staffPage.headers.get('cache-control'),/no-store/);
    const programsText=await (await fetch(base+'/programs.html')).text();
    assert.doesNotMatch(programsText,/PESO staff sign in|admin\.html/);
    const homeText=await (await fetch(base+'/')).text();
    assert.match(homeText,/href="\/programs\.html"/);
    assert.doesNotMatch(homeText,/target="_blank"/);
        const status=await (await fetch(base+'/health')).json();
    assert.equal(status.ok,true);
    assert.equal(status.databaseReady,false,'do not claim DB is ready without a connection');
    const rejected=await fetch(base+'/api/drafts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({programKey:'skillpass'})});
    assert.equal(rejected.status,503,'never accept applicants if DB is unavailable');
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('private code and SQL files are not served',async()=>{
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',error=>error?reject(error):resolve()));
  try{
    const base=`http://127.0.0.1:${server.address().port}`;
    for(const url of ['/server.js','/sql/schema.sql','/../package.json','/%2e%2e/server.js']){
      const response=await fetch(base+url);
      assert.notEqual(response.status,200,`${url} must not expose server files`);
    }
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('required keys reject malformed values',()=>{
  const previous=process.env.DATA_ENCRYPTION_KEY;
  try{
    process.env.DATA_ENCRYPTION_KEY='not-a-hex-key';
    assert.throws(()=>getKey('DATA_ENCRYPTION_KEY'),/64 hexadecimal characters/);
  }finally{
    if(previous===undefined)delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY=previous;
  }
});

test('required program keys and four-page form remain available',()=>{
  const programs=fs.readFileSync(path.join(root,'public/programs.html'),'utf8');
  const form=fs.readFileSync(path.join(root,'public/registration.html'),'utf8');
  for(const key of ['skillpass','tropa','sagip','kahanap','match','tulong','dagat']){
    assert.match(programs,new RegExp(key),`program ${key} should be present`);
  }
  assert.match(form,/Personal Information/);
  assert.match(form,/Job Preference/);
  assert.match(form,/Educational Background/);
  assert.match(form,/Work Experience/);
});


test('failed PostgreSQL initialization never reports databaseReady',async()=>{
  const Module=require('node:module');
  const storage=require('../src/core/store');
  const previousLoad=Module._load;
  const previousUrl=process.env.DATABASE_URL;
  let closed=false;
  class FailingPool {
    async query(){throw new Error('simulated PostgreSQL connection failure');}
    async end(){closed=true;}
  }
  try{
    process.env.DATABASE_URL='postgresql://not-a-real-database';
    Module._load=function(request,parent,isMain){
      if(request==='pg')return {Pool:FailingPool};
      return previousLoad.apply(this,arguments);
    };
    await assert.rejects(storage.initDatabase(),/simulated PostgreSQL connection failure/);
    assert.equal(storage.ready(),false,'failed connection must not be marked ready');
    assert.equal(closed,true,'failed PostgreSQL pool must be closed');
  }finally{
    Module._load=previousLoad;
    if(previousUrl===undefined)delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL=previousUrl;
  }
});
