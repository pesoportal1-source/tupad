(()=>{'use strict';
const $=id=>document.getElementById(id);
let session=null,page=1,total=0,currentId=null;
const names={for_review:'For Review',duplicate_review:'Possible Duplicate',verified:'Verified',needs_clarification:'Needs Clarification',declined:'Declined',rejected_duplicate:'Rejected Duplicate'};
const programs={skillpass:'SkillPass',tropa:'Tropa Negosyo Trabaho',sagip:'Sagip-Trabaho',kahanap:'KaHanap',match:'Match Fund-LGU',tulong:'Tulong-Aral',dagat:'Trabahong-Dagat'};
const message=(text)=>{$('staff-message').textContent=text;clearTimeout(message.timer);message.timer=setTimeout(()=>$('staff-message').textContent='',7000);};
async function api(path,options={}){
  const headers={...(options.headers||{})};if(options.body)headers['Content-Type']='application/json';if(session&&options.method&&options.method!=='GET')headers['X-CSRF-Token']=session.csrf;
  const r=await fetch(path,{credentials:'same-origin',...options,headers});
  const json=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(json.message||'Request failed'),{status:r.status});return json;
}
function visible(active){$('staff-login-section').hidden=active;$('staff-dashboard').hidden=!active;$('staff-logout').hidden=!active;$('staff-current').textContent=active?`${session.username} · ${session.role}`:'';
  $('staff-export').hidden=!active||session.role!=='admin';$('staff-sync').hidden=!active||session.role!=='admin';$('staff-audit-section').hidden=!active||session.role!=='admin';window.pesoAdminUpgrade?.onSession?.();}
function create(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function metric(label,value){const div=create('div',undefined,'staff-stat');div.append(create('span',label),create('strong',String(value)));return div;}
function renderBars(id,rows,namemap){const root=$(id);root.replaceChildren();const max=Math.max(1,...rows.map(r=>Number(r.count)||0));if(!rows.length){root.append(create('p','No applications yet.'));return;}
  for(const row of rows){const wrap=create('div',undefined,'staff-bar-row');const label=create('span',namemap?.[row.program_key]||row.barangay||row.program_key||'Not specified');label.title=label.textContent;
    const track=create('div',undefined,'staff-bar-track'),fill=create('div',undefined,'staff-bar-fill');fill.style.width=`${100*(Number(row.count)||0)/max}%`;track.append(fill);wrap.append(label,track,create('strong',String(row.count)));root.append(wrap);}}
function filters(){const f=new FormData($('staff-filter-form'));return new URLSearchParams({q:String(f.get('q')||''),status:String(f.get('status')||''),program:String(f.get('program')||'')});}
async function loadOverview(){const r=await api('/api/staff/summary');const c=r.statusCounts||{};const root=$('staff-stats');root.replaceChildren(metric('Total applications',r.total),metric('For review',c.for_review||0),metric('Potential duplicates',c.duplicate_review||0),metric('Verified',c.verified||0),metric('Needs clarification',c.needs_clarification||0));
  renderBars('program-chart',r.programs||[],programs);renderBars('barangay-chart',r.barangays||[],null);}
function statusEl(s){const span=create('span',names[s]||s,'staff-status');span.dataset.status=s;return span;}
async function loadList(){const qs=filters();qs.set('page',String(page));const r=await api('/api/staff/applications?'+qs);total=r.total;$('staff-list-count').textContent=`${total} applications`;$('staff-page-number').textContent=`Page ${page} of ${Math.max(1,Math.ceil(total/20))}`;
  $('staff-previous').disabled=page<=1;$('staff-next').disabled=page*20>=total;
  const root=$('staff-rows');root.replaceChildren();if(!r.rows.length){const tr=create('tr'),td=create('td','No matching applications.');td.colSpan=7;tr.append(td);root.append(tr);}
  for(const row of r.rows){const tr=create('tr');for(const value of [row.reference_number,row.applicant_name,row.program_title,row.barangay||'—'])tr.append(create('td',String(value)));
    const status=create('td');status.append(statusEl(row.status));tr.append(status);tr.append(create('td',new Date(row.created_at).toLocaleDateString()));
    const action=create('td'),button=create('button','Review');button.type='button';button.addEventListener('click',()=>showDetail(row.id));action.append(button);tr.append(action);root.append(tr);}}
async function loadAudit(){if(!session||session.role!=='admin')return;const r=await api('/api/staff/audit');const root=$('staff-audit-rows');root.replaceChildren();for(const event of r.events){const tr=create('tr');for(const value of [new Date(event.happened_at).toLocaleString(),event.staff_username,event.action,event.detail||'—'])tr.append(create('td',String(value)));root.append(tr);}}
async function refresh(){await Promise.all([loadOverview(),loadList()]);if(session.role==='admin')await loadAudit();}
function detailItem(root,label,value){const p=create('p'),key=create('strong',label);let text;if(Array.isArray(value))text=value.join(', ')||'—';else text=String(value??'').trim()||'—';p.append(key,document.createTextNode(text));root.append(p);}
async function showDetail(id){try{const response=await api('/api/staff/applications/'+id);const app=response.application;currentId=id;
    $('staff-detail-title').textContent=app.applicant_name;$('staff-detail-reference').textContent=app.reference_number;
    const root=$('staff-detail-body');root.replaceChildren();const meta=create('div',undefined,'staff-detail-meta');
    for(const [label,value] of [['Program',app.program_title],['Barangay',app.barangay],['Received',new Date(app.created_at).toLocaleString()],['Potential duplicate',app.duplicate_flag?'YES — verify identity manually':'No exact match found'],['Google Sheets',app.sheets_state]]){
      const box=create('div');box.append(create('small',label),create('strong',String(value||'—')));meta.append(box);}root.append(meta);
    if(app.duplicate_of){const previous=create('button','Review earlier matching application');previous.type='button';previous.className='staff-primary';previous.addEventListener('click',()=>showDetail(app.duplicate_of));root.append(previous);}
    const section=create('h3','PESO Information System form data');root.append(section);
    const data=create('div',undefined,'staff-detail-fields');for(const [key,value] of Object.entries(app.data||{})){if(!value||Array.isArray(value)&&!value.length)continue;detailItem(data,key.replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2'),value);}root.append(data);
    if(app.signatureData){root.append(create('h3','Applicant signature'));const img=create('img');img.src=app.signatureData;img.alt='Applicant-provided signature';img.className='staff-detail-signature';root.append(img);}
    $('staff-status-form').elements.status.value=app.status;$('staff-status-form').elements.note.value='';
    const restricted=$('staff-status-form').querySelector('[data-admin-only]');restricted.disabled=session.role!=='admin';$('staff-detail-dialog').showModal();window.pesoAdminUpgrade?.onApplicantOpen?.(id);
  }catch(error){message(error.message);}}
$('staff-login-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.target.querySelector('button[type=submit]');button.disabled=true;
  try{const f=new FormData(event.target);session=await api('/api/staff/login',{method:'POST',body:JSON.stringify({username:f.get('username'),password:f.get('password')})});event.target.reset();$('staff-login-message').textContent='';visible(true);await refresh();}
  catch(e){$('staff-login-message').textContent=e.message;}finally{button.disabled=false;}});
$('staff-logout').addEventListener('click',async()=>{try{await api('/api/staff/logout',{method:'POST'});}catch{}session=null;visible(false);$('staff-detail-dialog').close();});
$('staff-refresh').addEventListener('click',()=>refresh().catch(e=>message(e.message)));
$('staff-filter-form').addEventListener('submit',e=>{e.preventDefault();page=1;loadList().catch(err=>message(err.message));});
$('staff-previous').addEventListener('click',()=>{page=Math.max(1,page-1);loadList().catch(e=>message(e.message));});
$('staff-next').addEventListener('click',()=>{if(page*20<total)page++;loadList().catch(e=>message(e.message));});
$('staff-detail-close').addEventListener('click',()=>$('staff-detail-dialog').close());
$('staff-detail-dialog').addEventListener('click',e=>{if(e.target===$('staff-detail-dialog'))$('staff-detail-dialog').close();});
$('staff-status-form').addEventListener('submit',async event=>{event.preventDefault();if(!currentId)return;const f=new FormData(event.target);
  try{await api('/api/staff/applications/'+currentId,{method:'PATCH',body:JSON.stringify({status:f.get('status'),note:f.get('note')})});$('staff-detail-dialog').close();message('Review status updated. Google Sheets sync is attempted immediately.');await refresh();}
  catch(e){message(e.message);}});
$('staff-export').addEventListener('click',async()=>{try{const response=await fetch('/api/staff/export.csv?'+filters(),{credentials:'same-origin'});if(!response.ok)throw Error('CSV export failed.');const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='TUPAD-Applications.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}catch(e){message(e.message);}});
$('staff-sync').addEventListener('click',async()=>{const btn=$('staff-sync');btn.disabled=true;try{const r=await api('/api/staff/sync-sheets',{method:'POST'});message(`Sheets: ${r.synced} updated, ${r.failed} failed, ${r.deleted||0} deleted, ${r.deletionFailed||0} deletions pending.`);await refresh();}catch(e){message(e.message);}finally{btn.disabled=false;}});
window.pesoAdminState={getSession:()=>session,getCurrentId:()=>currentId,refresh,showDetail,message};
api('/api/staff/me').then(r=>{session=r;visible(true);return refresh();}).catch(()=>{session=null;visible(false);});
})();
