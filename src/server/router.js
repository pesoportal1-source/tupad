'use strict';
const store=require('../core/store');
const {staffUsers}=require('../core/security');
const google=require('../services/google');
const {sendJson,apiError}=require('./http');
const {handleDrafts}=require('./routes/drafts');
const {handleApplications}=require('./routes/applications');
const {handleStaff}=require('./routes/staff');

async function handleApi(req,res,url) {
  if(url.pathname==='/health' && req.method==='GET'){
    return sendJson(res,200,{ok:true,service:'tupad-beneficiary-site',
      databaseReady:store.ready(),googleSheetsConfigured:google.configured(),staffConfigured:staffUsers().length>0});
  }
  if(!store.ready())return apiError(res,503,'DATABASE_NOT_READY','Application storage is not connected. Contact Rosario PESO.');
  if(await handleDrafts(req,res,url))return true;
  if(await handleApplications(req,res,url))return true;
  if(await handleStaff(req,res,url))return true;
  return apiError(res,404,'NOT_FOUND','Endpoint not found.');
}
module.exports={handleApi};
