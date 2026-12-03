/* PESO staff dashboard enhancements: no extra permissions are granted by this UI. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const bridge=()=>window.pesoAdminState;
const current=()=>bridge()?.getSession();
const toast=msg=>bridge()?.message(msg);
const panels=[...document.querySelectorAll('.staff-panel')];
const tabs=[...document.querySelectorAll('.staff-tab')];
let activeTab='overview';
let reportPage=1,reportTotal=0,reportApplied=false,reportRequest=0;
async function api(path,options={}){
  const session=current();
  if(!session)throw Error('Please sign in again.');
  const headers={...(options.headers||{})};
  if(options.body)headers['Content-Type']='application/json';
  if(options.method && options.method!=='GET')headers['X-CSRF-Token']=session.csrf;
  const response=await fetch(path,{...options,headers,credentials:'same-origin'});
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(value.message||'Request failed.');
  return value;
}
function selectTab(key){
  const session=current(),admin=session?.role==='admin';
  if(['users','reports','audit'].includes(key)&&!admin)return;
  activeTab=key;
  for(const panel of panels)panel.hidden=panel.dataset.panel!==key;
  for(const tab of tabs){
    const on=tab.dataset.section===key;
    tab.classList.toggle('is-active',on);
    tab.setAttribute('aria-current',on?'page':'false');
  }
  if(key==='reports'&&reportApplied)void loadReportList().catch(e=>toast(e.message));
  if(key==='users')void loadUsers().catch(e=>toast(e.message));
  if(key==='applicants')void bridge()?.refresh().catch(e=>toast(e.message));
}
for(const tab of tabs)tab.addEventListener('click',()=>selectTab(tab.dataset.section));
function onSession(){
  const admin=current()?.role==='admin';
  for(const tab of tabs)if(['users','reports','audit'].includes(tab.dataset.section))tab.hidden=!admin;
  $('staff-edit-form').hidden=!admin;
  selectTab('overview');
}
function fillApplicant(app){
  const form=$('staff-edit-form'),data=app.data||{};
  for(const field of ['surname','firstName','middleName','suffix','gender','dateOfBirth','contactNumber','email',
    'addressStreet','addressBarangay','addressCity','addressProvince']){
    if(form.elements[field])form.elements[field].value=String(data[field]||'');
  }
  form.elements.programKey.value=app.program_key;
}
async function onApplicantOpen(id){
  if(current()?.role!=='admin'){ $('staff-edit-form').hidden=true;return; }
  $('staff-edit-form').hidden=false;
  try{const result=await api('/api/staff/applications/'+encodeURIComponent(id));fillApplicant(result.application);}
  catch(error){toast(error.message);}
}
$('staff-edit-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const id=bridge()?.getCurrentId();
  if(!id)return;
  const button=e.target.querySelector('[type=submit]');
  button.disabled=true;
  try{
    const updates=Object.fromEntries(new FormData(e.target).entries());
    const result=await api('/api/staff/applications/'+encodeURIComponent(id)+'?edit=1',
      {method:'PATCH',body:JSON.stringify(updates)});
    $('staff-detail-dialog').close();
    await bridge().refresh();
    if(reportApplied)await loadReportList();
    toast(result.sheetsSynced?'Applicant saved and synced to Google Sheets.':'Applicant saved. Google Sheets sync is pending/failed; use Sync Google Sheets to retry.');
  }catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
$('staff-delete-applicant').addEventListener('click',async()=>{
  const id=bridge()?.getCurrentId();
  if(!id||!confirm('Permanently delete this applicant from PostgreSQL? Google Sheets removal will be attempted and retried if needed.'))return;
  const button=$('staff-delete-applicant');button.disabled=true;
  try{
    const result=await api('/api/staff/applications/'+encodeURIComponent(id),{method:'DELETE'});
    $('staff-detail-dialog').close();
    await bridge().refresh();
    if(reportApplied)await loadReportList();
    toast(result.sheetsDeleted?'Applicant deleted from database and Google Sheets.':'Applicant deleted from database. Google Sheets removal is queued; use Sync Google Sheets to retry.');
  }catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
// The Applicants tab is an interactive, paginated view of the exact PDF filter set.
const reportForm=$('staff-pdf-form');
function selectedReportFilters(){
  const qs=new URLSearchParams();
  for(const [key,value] of new FormData(reportForm)){
    if(String(value).trim())qs.set(key,String(value).trim());
  }
  return qs;
}
function emptyReport(message){
  const root=$('staff-report-rows');
  root.replaceChildren();
  const tr=document.createElement('tr'),td=document.createElement('td');
  td.colSpan=7;td.textContent=message;tr.append(td);root.append(tr);
}
function renderReportRows(rows){
  const root=$('staff-report-rows');
  root.replaceChildren();
  if(!rows.length){emptyReport('No applicants match these filters.');return;}
  for(const item of rows){
    const tr=document.createElement('tr');
    for(const value of [item.name,item.gender,item.age,item.address,item.contactNumber,item.program]){
      const td=document.createElement('td');
      td.textContent=String(value??'—');
      td.title=td.textContent;
      tr.append(td);
    }
    const actions=document.createElement('td');
    actions.className='staff-report-row-actions';
    const edit=document.createElement('button');
    edit.type='button';edit.textContent='Edit';edit.className='staff-report-edit';
    edit.addEventListener('click',async()=>{
      try{
        await bridge()?.showDetail(item.id);
        $('staff-edit-form').querySelector('[name="surname"]')?.focus();
      }catch(error){toast(error.message);}
    });
    const del=document.createElement('button');
    del.type='button';del.textContent='Delete';del.className='staff-danger staff-report-delete';
    del.addEventListener('click',async()=>{
      if(!confirm('Permanently delete '+item.name+'? The Google Sheets copy will be removed or queued for retry.'))return;
      del.disabled=true;
      try{
        const result=await api('/api/staff/applications/'+encodeURIComponent(item.id),{method:'DELETE'});
        toast(result.sheetsDeleted?'Applicant deleted from PostgreSQL and Google Sheets.':'Applicant deleted from PostgreSQL. Google Sheets deletion queued for retry.');
        await bridge()?.refresh();
        await loadReportList();
      }catch(error){toast(error.message);}
      finally{del.disabled=false;}
    });
    actions.append(edit,del);tr.append(actions);root.append(tr);
  }
}
async function loadReportList(){
  if(!reportApplied)return;
  const qs=selectedReportFilters();
  if(![...qs].length){resetReportView();return;}
  qs.set('page',String(reportPage));
  const token=++reportRequest;
  $('staff-report-message').textContent='Loading matching applicants…';
  const result=await api('/api/staff/filtered-applicants?'+qs);
  if(token!==reportRequest)return;
  reportTotal=result.total;
  if(reportPage>1&&reportTotal<=(reportPage-1)*25){
    reportPage=Math.max(1,Math.ceil(reportTotal/25));
    return loadReportList();
  }
  renderReportRows(result.rows);
  const pages=Math.max(1,Math.ceil(reportTotal/25));
  $('staff-report-count').textContent=reportTotal+' matching applicants';
  $('staff-report-page-number').textContent='Page '+reportPage+' of '+pages;
  $('staff-report-prev').disabled=reportPage<=1;
  $('staff-report-next').disabled=reportPage>=pages;
  $('staff-report-message').textContent=reportTotal?'Showing '+result.rows.length+' of '+reportTotal+' applicants. Edit and Delete act on the database and Google Sheets copy.':'No applicants matched the selected filters.';
}
function resetReportView(){
  ++reportRequest;reportApplied=false;reportPage=1;reportTotal=0;
  $('staff-report-count').textContent='Choose your filters';
  $('staff-report-page-number').textContent='Page 1 of 1';
  $('staff-report-prev').disabled=true;$('staff-report-next').disabled=true;
  $('staff-report-message').textContent='Choose at least one filter to display applicants.';
  emptyReport('Apply a filter to see applicants.');
}
reportForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(![...selectedReportFilters()].length){
    toast('Select at least one Program, Barangay, Gender or Age filter.');
    resetReportView();
    return;
  }
  reportPage=1;reportApplied=true;
  try{await loadReportList();}catch(error){$('staff-report-message').textContent=error.message;toast(error.message);}
});
reportForm.addEventListener('change',()=>{
  if(![...selectedReportFilters()].length){resetReportView();return;}
  reportApplied=true;reportPage=1;
  void loadReportList().catch(error=>{$('staff-report-message').textContent=error.message;toast(error.message);});
});
reportForm.addEventListener('reset',()=>{resetReportView();});
$('staff-report-prev').addEventListener('click',()=>{if(reportPage>1){reportPage--;void loadReportList().catch(e=>toast(e.message));}});
$('staff-report-next').addEventListener('click',()=>{if(reportPage*25<reportTotal){reportPage++;void loadReportList().catch(e=>toast(e.message));}});
$('staff-report-download').addEventListener('click',async()=>{
  const qs=selectedReportFilters();
  if(![...qs].length){toast('Select at least one filter before downloading a PDF.');return;}
  const btn=$('staff-report-download'),label=btn.textContent;
  btn.disabled=true;btn.textContent='Generating PDF…';
  try{
    const response=await fetch('/api/staff/export-applicants.pdf?'+qs,{credentials:'same-origin'});
    if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.message||'PDF download failed.');}
    download(await response.blob(),'TUPAD-Applicants-Filtered.pdf');
    toast('Filtered portrait PDF generated.');
  }catch(error){toast(error.message);}
  finally{btn.disabled=false;btn.textContent=label;}
});
const userForm=$('staff-user-form');
userForm.elements.password.required=true;
function resetUserForm(){
  userForm.reset();
  userForm.elements.originalUsername.value='';
  userForm.elements.username.disabled=false;
  userForm.elements.password.required=true;
  $('staff-user-save').textContent='Create user';
  $('staff-user-cancel').hidden=true;
}
function editUser(user){
  userForm.elements.originalUsername.value=user.username;
  userForm.elements.username.value=user.username;
  userForm.elements.username.disabled=true;
  userForm.elements.role.value=user.role;
  userForm.elements.password.value='';
  userForm.elements.password.required=false;
  $('staff-user-save').textContent='Save changes';
  $('staff-user-cancel').hidden=false;
  userForm.scrollIntoView({behavior:'smooth',block:'nearest'});
}
$('staff-user-cancel').addEventListener('click',resetUserForm);
async function loadUsers(){
  if(current()?.role!=='admin')return;
  const result=await api('/api/staff/admin-users');
  const root=$('staff-user-rows');root.replaceChildren();
  if(!result.users.length){
    const row=document.createElement('tr'),col=document.createElement('td');col.colSpan=4;col.textContent='No staff users.';row.append(col);root.append(row);return;
  }
  for(const user of result.users){
    const tr=document.createElement('tr');
    for(const value of [user.username,user.role,user.managed==='railway'?'Railway Variables':'PESO admin']){
      const td=document.createElement('td');td.textContent=value;tr.append(td);
    }
    const action=document.createElement('td');
    if(user.managed!=='railway'){
      const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.addEventListener('click',()=>editUser(user));action.append(edit);
      if(user.username.toLowerCase()!==current().username.toLowerCase()){
        const del=document.createElement('button');del.type='button';del.className='staff-danger';del.textContent='Delete';
        del.addEventListener('click',async()=>{
          if(!confirm('Delete staff account '+user.username+'? Existing sessions will be revoked.'))return;
          try{await api('/api/staff/admin-users/'+encodeURIComponent(user.username),{method:'DELETE'});await loadUsers();toast('Staff user deleted.');}
          catch(e){toast(e.message);}
        });
        action.append(del);
      }
    }else action.textContent='Manage in Railway';
    tr.append(action);root.append(tr);
  }
}
userForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const selected=userForm.elements.originalUsername.value;
  const role=userForm.elements.role.value, password=userForm.elements.password.value;
  const username=userForm.elements.username.value.trim();
  const button=$('staff-user-save');button.disabled=true;
  try{
    if(selected){
      const body={role};if(password)body.password=password;
      await api('/api/staff/admin-users/'+encodeURIComponent(selected),{method:'PATCH',body:JSON.stringify(body)});
      toast('Staff account updated; old sessions revoked.');
    }else{
      await api('/api/staff/admin-users',{method:'POST',body:JSON.stringify({username,role,password})});
      toast('New staff account created.');
    }
    resetUserForm();await loadUsers();
  }catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
window.pesoAdminUpgrade={onSession,onApplicantOpen};
// Other admin sessions get recent changes on refresh and in the next background poll.
setInterval(()=>{if(current()&&!document.hidden&&!$('staff-detail-dialog').open)void bridge()?.refresh().catch(()=>{});},15000);
})();