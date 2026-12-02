'use strict';
const {STATUSES} = require('./constants');
const {PROGRAMS} = require('../core/programs');

function filters(url) {
  const status=url.searchParams.get('status')||'';
  const program=url.searchParams.get('program')||'';
  const q=(url.searchParams.get('q')||'').trim().slice(0,100);
  if (status && !STATUSES.has(status)) throw Object.assign(new Error('Invalid application status filter'),{status:400});
  if (program && !Object.hasOwn(PROGRAMS,program)) throw Object.assign(new Error('Invalid program filter'),{status:400});
  return {status,program,q};
}
function csv(rows) {
  const headers=['Reference','Program','Applicant Name','Barangay','Review Status','Possible Duplicate','Google Sheets','Submitted (UTC)'];
  const safe=value => {
    let s=String(value??'');
    if (/^[\s]*[=+@\-\t\r]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  return '\uFEFF'+[headers,...rows.map(r=>[r.reference_number,r.program_title,r.applicant_name,r.barangay,r.status,r.duplicate_flag?'Yes':'No',r.sheets_state,new Date(r.created_at).toISOString()])].map(row=>row.map(safe).join(',')).join('\r\n');
}
module.exports = {filters,csv};
