'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {server}=require('../src/server/app');

test('clean URLs load and legacy pages redirect while preserving program selection', async t => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  for(const [route, marker] of [
    ['/', 'TUPAD Programs'],
    ['/programs', 'Program Selection'],
    ['/register?program=skillpass', 'selected-program-title'],
    ['/privacy', 'Applicant Data Privacy Notice'],
    ['/pesoadmin', 'PESO']
  ]) {
    const response=await fetch(origin+route,{redirect:'manual'});
    assert.equal(response.status,200,`${route} must load`);
    assert.match(await response.text(),new RegExp(marker));
  }
  for(const [oldRoute,newRoute] of [
    ['/index.html','/'],
    ['/programs.html','/programs'],
    ['/programs/','/programs'],
    ['/registration.html?program=kahanap','/register?program=kahanap'],
    ['/privacy.html','/privacy']
  ]) {
    const response=await fetch(origin+oldRoute,{redirect:'manual'});
    assert.equal(response.status,308,`${oldRoute} must redirect`);
    assert.equal(response.headers.get('location'),newRoute);
  }
  const oldAdmin=await fetch(origin+'/admin.html');
  assert.equal(oldAdmin.status,404);
});
