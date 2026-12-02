'use strict';
// Draft routes: never log or expose bearer tokens or applicant data.
const store=require('../../core/store');
const {PROGRAMS}=require('../../core/programs');
const {UUID}=require('../constants');
const {authorizationToken}=require('../auth');
const {limited}=require('../rate-limit');
const {sendJson,apiError,readJson}=require('../http');

async function handleDrafts(req,res,url) {
  const p=url.pathname,method=req.method;
  if(p==='/api/drafts' && method==='POST') {
    if(limited(req,'draft_create',process.env.TRUST_PROXY==='1'?25:800))return apiError(res,429,'RATE_LIMIT','Too many draft requests.');
    const body=await readJson(req);
    if(!Object.hasOwn(PROGRAMS,body.programKey))return apiError(res,400,'PROGRAM','Invalid program.');
    return sendJson(res,201,{ok:true,...await store.createDraft(body.programKey)});
  }
  const match=p.match(/^\/api\/drafts\/([0-9a-f-]{36})$/i);
  if (!match || !['GET','PUT','DELETE'].includes(method))return false;

  const id=match[1],token=authorizationToken(req);
  if(!UUID.test(id)||!token)return apiError(res,401,'DRAFT_KEY','Draft access key is missing.');
  if(method==='GET') {
    const snapshot=await store.getDraft(id,token);
    return snapshot?sendJson(res,200,{ok:true,snapshot}):apiError(res,404,'DRAFT_NOT_FOUND','Draft expired or unavailable.');
  }
  if(method==='DELETE') {
    await store.deleteDraft(id,token);
    return sendJson(res,200,{ok:true});
  }
  if(limited(req,'draft_write',process.env.TRUST_PROXY==='1'?200:3000))return apiError(res,429,'RATE_LIMIT','Draft update limit reached.');
  const body=await readJson(req);
  if(!Object.hasOwn(PROGRAMS,body.programKey)||!body.snapshot||typeof body.snapshot!=='object'||Array.isArray(body.snapshot))return apiError(res,400,'DRAFT_INVALID','Invalid draft.');
  const snapshot=body.snapshot;
  if(snapshot.programKey!==body.programKey || !snapshot.data||typeof snapshot.data!=='object'||Array.isArray(snapshot.data) || Object.keys(snapshot.data).length>250 ||
    (snapshot.signature && (typeof snapshot.signature!=='string'||!/^data:image\/png;base64,/.test(snapshot.signature)||snapshot.signature.length>500000)))return apiError(res,400,'DRAFT_INVALID','Draft data is invalid.');
  const saved=await store.updateDraft(id,token,body.programKey,snapshot);
  return saved?sendJson(res,200,{ok:true}):apiError(res,404,'DRAFT_NOT_FOUND','Draft expired or unavailable.');
}
module.exports={handleDrafts};
