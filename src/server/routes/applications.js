'use strict';
const store=require('../../core/store');
const {validateApplication}=require('../../core/validation');
const {createReceiptPdf}=require('../../services/pdf');
const google=require('../../services/google');
const {authorizationToken}=require('../auth');
const {limited}=require('../rate-limit');
const {sendJson,apiError,readJson}=require('../http');

async function handleApplications(req,res,url) {
  const p=url.pathname,method=req.method;
  if(p==='/api/applications' && method==='POST') {
    if(limited(req,'submit',process.env.TRUST_PROXY==='1'?14:350))return apiError(res,429,'RATE_LIMIT','Too many submission attempts.');
    const body=await readJson(req);
    if(body?.data?.website)return apiError(res,400,'INVALID','Invalid submission.');
    const validation=validateApplication(body);
    if(validation)return apiError(res,400,'INVALID_APPLICATION',validation);
    const result=await store.createApplication(body);
    if(result.conflict)return apiError(res,409,'SUBMISSION_CONFLICT','A different application has already been submitted with this attempt ID. Start a new form or contact PESO.');
    // PostgreSQL remains the source of truth. A Google sync failure cannot reverse a saved submission.
    const id=(await store.applicationDetailByReference(result.applicationId))?.id;
    if(id && google.configured())await google.syncApplication(id);
    return sendJson(res,200,result);
  }
  const receipt=p.match(/^\/api\/receipts\/(TUPAD-[A-Z0-9-]{10,50})$/);
  if(!receipt || method!=='GET')return false;
  const token=authorizationToken(req);
  if(!token)return apiError(res,401,'RECEIPT_TOKEN','Receipt key required.');
  const row=await store.getApplicationForReceipt(receipt[1],token);
  if(!row)return apiError(res,404,'RECEIPT_NOT_FOUND','Receipt unavailable.');
  const pdf=createReceiptPdf(row);
  res.writeHead(200,{'Content-Type':'application/pdf',
    'Content-Disposition':`attachment; filename="${row.reference_number}.pdf"`,
    'Content-Length':pdf.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(pdf);
  return true;
}
module.exports={handleApplications};
