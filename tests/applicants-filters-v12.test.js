'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const store=require('../src/core/store');
const {createApplicantsTablePdf}=require('../src/services/report-pdf');
const root=path.resolve(__dirname,'..');

test('Applicants filter has requested selectable barangays and one-line results',()=>{
  const html=fs.readFileSync(path.join(root,'src/server/views/pesoadmin.html'),'utf8');
  assert.match(html,/data-section="applicants">Filter Applicants/);
  assert.match(html,/data-section="reports">Applicants/);
  for(const barangay of [
    'Alipang','Ambangonan','Amlang','Bacani','Bangar','Bani','Benteng-Sapilang',
    'Cadumanian','Camp One','Carunuan East','Carunuan West','Casilagan',
    'Cataguingtingan','Concepcion','Damortis','Gumot-Nagcolaran','Inabaan Norte',
    'Inabaan Sur','Marcos','Nagtagaan','Nangcamotian','Parasapas','Poblacion East',
    'Poblacion West','Puzon','Rabon','San Jose','Subusub','Tabtabungao','Tanglag',
    'Tay-ac','Udiao'
  ])assert.ok(html.includes('<option value="'+barangay+'">'),barangay);
  for(const value of ['male','female','both','youth','non-youth'])assert.ok(html.includes('value="'+value+'"'),value);
  for(const id of ['staff-report-rows','staff-report-download','staff-report-prev','staff-report-next'])assert.ok(html.includes('id="'+id+'"'),id);
});

test('Age groups and gender Both form disjoint, consistent filters',()=>{
  const match=store.matchesReportDemographics;
  assert.equal(match({gender:'Male'},{gender:'both',age:'youth'},29),true);
  assert.equal(match({gender:'Female'},{gender:'both',age:'non-youth'},30),true);
  assert.equal(match({gender:'Male'},{gender:'both',age:'youth'},30),false);
  assert.equal(match({gender:'Female'},{gender:'female',age:'non-youth'},29),false);
  assert.equal(match({gender:'Other'},{gender:'both',age:''},45),false);
  assert.equal(match({gender:'Female'},{gender:'male',age:''},45),false);
  assert.equal(match({gender:'Female'},{gender:'both',age:''},null),true);
});

test('Filtered portrait PDF has exactly six columns, one physical applicant line',()=>{
  const pdf=createApplicantsTablePdf([{
    name:'Sample Applicant',gender:'Female',age:29,
    address:'Poblacion East Rosario La Union',contactNumber:'09170000000',program:'SkillPass'
  }],{Age:'Under 30'}).toString('latin1');
  assert.match(pdf,/\/MediaBox \[0 0 595 842\]/);
  const headers=['Name','Gender','Age','Address','Contact Number','Program Selected'];
  let last=-1;
  for(const heading of headers){
    const next=pdf.indexOf('('+heading+')');
    assert.ok(next>last,heading+' should appear in the correct order');
    last=next;
  }
  assert.ok(pdf.includes('Sample Applicant'));
  assert.ok(pdf.includes('09170000000'));
});
