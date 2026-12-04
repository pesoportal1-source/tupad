'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const file=name=>fs.readFileSync(path.join(root,name),'utf8');

test('Homepage highlights seven flagship innovations without obsolete copy',()=>{
  const html=file('public/index.html');
  for(const phrase of ['PATHWAYS TO OPPORTUNITY','Continue to program selection in this tab','Registration form pages','ONE PORTAL']){
    assert.ok(!html.includes(phrase),'Unexpected previous homepage copy: '+phrase);
  }
  assert.match(html,/7 TUPAD Flagship Innovations/);
  assert.match(html,/Different Programs to suit you/);
  assert.match(html,/href="\/pesoadmin"/);
  assert.match(html,/href="\/programs"/);
});

test('Program gallery shows TUPAD introduction and flagship counter',()=>{
  const html=file('public/programs.html');
  assert.match(html,/Tulong Panghanapbuhay sa Ating Disadvantaged Workers \(TUPAD\)/);
  assert.match(html,/temporary employment and immediate income support/);
  assert.match(html,/Department Order No\. 239-E, Series of 2026/);
  assert.match(html,/integrated work-to-skills, work-to-enterprise, and work-to-employment pathways/);
  assert.match(html,/FLAGSHIP<br\/>INNOVATIONS/);
  assert.doesNotMatch(html,/Explore all seven opportunities/);
  assert.equal((html.match(/class="program-tile"/g)||[]).length,7);
});

test('Privacy redesign keeps critical disclosures and expected navigation',()=>{
  const html=file('public/privacy.html'),css=file('public/css/privacy.css');
  for(const item of [
    'For office review before public launch:',
    'government identification numbers, and your drawn signature',
    'temporary drafts are encrypted before storage',
    'Drafts are saved for up to seven days',
    'record-retention and secure deletion policies',
    'Security measures reduce risk',
    'Republic Act No. 10173'
  ]) assert.ok(html.includes(item),'Privacy disclosure missing: '+item);
  for(const anchor of ['information-collected','purpose','storage','drafts','access-and-retention','security']){
    assert.match(html,new RegExp('id="'+anchor+'"'));
  }
  assert.match(html,/href="\/programs"/);
  assert.match(css,/@media\(max-width:680px\)/);
});
