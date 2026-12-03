/**
 * Rosario PESO / TUPAD private reporting & signature archive.
 * v5: PostgreSQL is authoritative. Google is a reporting copy.
 * Paste into Extensions -> Apps Script of the destination SPREADSHEET.
 * Set Script Property TUPAD_WEBHOOK_SECRET to match Railway GOOGLE_APPS_SCRIPT_SECRET.
 * Optional TUPAD_SIGNATURE_FOLDER_ID: ID of restricted private Drive folder.
 * Deploy as Web app: Execute as Me / Access Anyone (endpoint checks secret).
 */
const PROGRAM_SHEETS=Object.freeze({
  skillpass:'SkillPass',tropa:'Tropa Negosyo Trabaho',sagip:'Sagip-Trabaho',
  kahanap:'KaHanap',match:'Match Fund-LGU',tulong:'Tulong-Aral',dagat:'Trabahong-Dagat'
});
// Keep original v4 first 23 column positions to avoid breaking existing Sheets.
const HEADERS=[
  'Submitted At','Application ID','Program','Surname','First Name','Middle Name','Suffix','Date of Birth',
  'Gender','Email Address','Contact Number','House / Street / Village','Barangay','Municipality / City',
  'Province','Employment Status','Signature File (Google Drive)','Application Details (JSON)',
  'Preferred Occupations','Job Location Preference','Educational Background','Other Skills','Submission ID',
  'PESO Review Status','Possible Duplicate','Last Synced At'
];
function doGet(){return respond_({ok:true,service:'Rosario PESO reporting endpoint'});}
function doPost(e){
  let locked=false,lock=LockService.getScriptLock();
  try{
    const body=JSON.parse((e&&e.postData&&e.postData.contents)||'{}');
    const secret=PropertiesService.getScriptProperties().getProperty('TUPAD_WEBHOOK_SECRET');
    if(!secret||secret.length<24||body.secret!==secret)return respond_({ok:false,code:'UNAUTHORIZED'});
    if(!PROGRAM_SHEETS[body.programKey]||
       !/^TUPAD-[A-Z0-9-]{10,50}$/.test(String(body.reference||''))||
       !body.data||typeof body.data!=='object'||!body.signatureData)return respond_({ok:false,code:'INVALID_SYNC'});
    lock.waitLock(25000);locked=true;
    const book=SpreadsheetApp.getActiveSpreadsheet();
    if(!book)throw new Error('This script must be bound to a spreadsheet.');
    if(body.action==='delete_application'){
      const deleted=removeReferenceAcrossTabs_(book,body.reference,null);
      trashSignature_(body.reference);
      return respond_({ok:true,deleted:deleted>0,applicationId:body.reference});
    }
    if(body.action!=='sync_application'||!body.data||typeof body.data!=='object'||!body.signatureData)
      return respond_({ok:false,code:'INVALID_SYNC'});
    const sheet=getOrCreateSheet_(book,PROGRAM_SHEETS[body.programKey]);
    const data=body.data;
    const details=Object.assign({},data);delete details.website;
    const detailJSON=JSON.stringify(details);
    if(detailJSON.length>45000)throw new Error('Applicant JSON too large for a spreadsheet cell.');
    const existing=findRow_(sheet,body.reference);
    const signatureURL=saveSignature_(body.signatureData,body.reference);
    const occupations=[1,2,3,4].map(n=>data['preferredOccupation'+n]).filter(Boolean).join('; ');
    const education=['elementary','secondary','tertiary','graduate'].map(level=>data['education_'+level+'_school']?level+': '+data['education_'+level+'_school']:'').filter(Boolean).join('; ');
    const skills=(data.skills||[]).concat([data.otherSkill1,data.otherSkill2].filter(Boolean)).join('; ');
    const safe=escapeSheet_;
    const row=[new Date(body.submittedAt),body.reference,PROGRAM_SHEETS[body.programKey],
      safe(data.surname),safe(data.firstName),safe(data.middleName),safe(data.suffix),safe(data.dateOfBirth),
      safe(data.gender),safe(data.email),safe(data.contactNumber),safe(data.addressStreet),
      safe(data.addressBarangay||data.barangay),safe(data.addressCity||data.municipalityCity),safe(data.addressProvince||data.province),
      safe(data.employmentStatus),signatureURL,detailJSON,safe(occupations),safe((data.jobLocation||[]).join('; ')),
      safe(education),safe(skills),safe(body.submissionId),safe(body.status),body.duplicateFlag?'YES':'NO',new Date()];
    if(existing){sheet.getRange(existing,1,1,row.length).setValues([row]);}
    else{sheet.appendRow(row);}
    // When PESO changes a pathway, remove the old row from other program tabs.
    removeReferenceAcrossTabs_(book,body.reference,PROGRAM_SHEETS[body.programKey]);
    return respond_({ok:true,applicationId:body.reference,updated:Boolean(existing)});
  }catch(error){console.error('TUPAD Google sync failed: '+String(error));return respond_({ok:false,code:'SYNC_ERROR'});}
  finally{if(locked)lock.releaseLock();}
}
function getOrCreateSheet_(book,name){
  let s=book.getSheetByName(name);if(!s)s=book.insertSheet(name);
  if(s.getMaxColumns()<HEADERS.length)s.insertColumnsAfter(s.getMaxColumns(),HEADERS.length-s.getMaxColumns());
  s.getRange(1,1,1,HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#8bd0fa');
  s.setFrozenRows(1);return s;
}
function findRow_(sheet,ref){
  if(sheet.getLastRow()<2)return 0;
  const values=sheet.getRange(2,2,sheet.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0])===ref)return i+2;
  return 0;
}
function removeReferenceAcrossTabs_(book,ref,excludedSheet){
  let removed=0;
  for(const name of Object.values(PROGRAM_SHEETS)){
    if(name===excludedSheet)continue;
    const sheet=book.getSheetByName(name);
    if(!sheet||sheet.getLastRow()<2)continue;
    const values=sheet.getRange(2,2,sheet.getLastRow()-1,1).getDisplayValues();
    for(let i=values.length-1;i>=0;i--){
      if(String(values[i][0])===ref){sheet.deleteRow(i+2);removed++;}
    }
  }
  return removed;
}
function trashSignature_(ref){
  const folderId=PropertiesService.getScriptProperties().getProperty('TUPAD_SIGNATURE_FOLDER_ID');
  if(!folderId)return;
  const files=DriveApp.getFolderById(folderId).getFilesByName(ref+'.png');
  while(files.hasNext())files.next().setTrashed(true);
}
function saveSignature_(dataURL,ref){
  const match=String(dataURL||'').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if(!match||dataURL.length>500000)throw Error('Invalid signature.');
  const bytes=Utilities.base64Decode(match[1]);
  if(bytes.length<100||bytes.length>375000||bytes.slice(0,8).map(x=>(x+256)%256).join(',')!=='137,80,78,71,13,10,26,10')throw Error('Invalid PNG signature.');
  const props=PropertiesService.getScriptProperties();
  let folderId=props.getProperty('TUPAD_SIGNATURE_FOLDER_ID');
  let folder;
  if(folderId)folder=DriveApp.getFolderById(folderId);
  else{folder=DriveApp.createFolder('TUPAD Signatures');props.setProperty('TUPAD_SIGNATURE_FOLDER_ID',folder.getId());}
  const name=ref+'.png',existing=folder.getFilesByName(name);
  if(existing.hasNext())return existing.next().getUrl();
  return folder.createFile(Utilities.newBlob(bytes,'image/png',name)).getUrl();
}
function escapeSheet_(v){const str=v==null?'':String(v);return /^[=+\-@\t\r]/.test(str)?"'"+str:str;}
function respond_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
