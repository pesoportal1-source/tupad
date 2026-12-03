'use strict';
const storage=require('../core/store');
function configured() {return !!(process.env.GOOGLE_APPS_SCRIPT_URL && process.env.GOOGLE_APPS_SCRIPT_SECRET);}
async function syncApplication(id) {
  if(!configured()) return {ok:false,reason:'not_configured'};
  const url=new URL(process.env.GOOGLE_APPS_SCRIPT_URL);
  if(url.protocol!=='https:' || url.hostname!=='script.google.com') throw new Error('Invalid Google Apps Script endpoint.');
  const details=await storage.applicationDetail(id);
  if(!details) return {ok:false,reason:'missing'};
  const request={action:'sync_application', secret:process.env.GOOGLE_APPS_SCRIPT_SECRET,
    reference:details.reference_number,programKey:details.program_key,programTitle:details.program_title,
    status:details.status,duplicateFlag:details.duplicate_flag,submittedAt:details.created_at,submissionId:details.submission_id,
    data:details.data,signatureData:details.signatureData};
  try {
    let response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),redirect:'manual',signal:AbortSignal.timeout(12000)});
    if([301,302,303].includes(response.status) && response.headers.get('location')) {
      const target=new URL(response.headers.get('location'),url);
      if(target.protocol!=='https:' || !['script.googleusercontent.com','script.google.com'].includes(target.hostname)) throw new Error('Unexpected Google redirect.');
      response=await fetch(target,{redirect:'manual',signal:AbortSignal.timeout(12000)});
    }
    const content=await response.text();
    const result=JSON.parse(content);
    if(!response.ok || !result.ok) throw new Error('Google did not confirm the write.');
    await storage.setSheetsState(id,'synced');
    return {ok:true};
  }catch(error){
    await storage.setSheetsState(id,'failed').catch(()=>{});
    // Do not log applicant contents or spreadsheet secrets.
    console.error('Google Sheets synchronization failed for application',id, error.message);
    return {ok:false,reason:'sync_failed'};
  }
}

async function deleteApplication(reference,programKey) {
  if(!configured()) return {ok:false,reason:'not_configured'};
  const url=new URL(process.env.GOOGLE_APPS_SCRIPT_URL);
  if(url.protocol!=='https:'||url.hostname!=='script.google.com') return {ok:false,reason:'invalid_endpoint'};
  const request={action:'delete_application',secret:process.env.GOOGLE_APPS_SCRIPT_SECRET,reference,programKey};
  try{
    let response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),redirect:'manual',signal:AbortSignal.timeout(12000)});
    if([301,302,303].includes(response.status)&&response.headers.get('location')){
      const target=new URL(response.headers.get('location'),url);
      if(target.protocol!=='https:'||!['script.googleusercontent.com','script.google.com'].includes(target.hostname))throw Error('Unexpected Google redirect.');
      response=await fetch(target,{redirect:'manual',signal:AbortSignal.timeout(12000)});
    }
    const result=JSON.parse(await response.text());
    if(!response.ok||!result.ok)throw Error('Google did not confirm removal.');
    return {ok:true};
  }catch(error){
    console.error('Google Sheets deletion failed',reference,error.message);
    return {ok:false,reason:'delete_failed'};
  }
}
module.exports={syncApplication,deleteApplication,configured};
