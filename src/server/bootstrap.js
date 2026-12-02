'use strict';
const store=require('../core/store');
const {getKey,staffUsers}=require('../core/security');
const {PORT}=require('./constants');

async function start(server){
  // Keep the public information pages available even without PostgreSQL.
  // Applicant submissions and staff APIs remain disabled until storage is ready.
  try{
    getKey('DATA_ENCRYPTION_KEY');
    getKey('DUPLICATE_HMAC_KEY');
    staffUsers();
    await store.initDatabase();
    console.log('PostgreSQL application storage is ready.');
  }catch(error){
    console.error('Application storage is NOT ready:',error.message);
  }
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(PORT,'0.0.0.0',()=>{
      server.off('error',reject);
      console.log(`TUPAD website listening on port ${PORT}`);
      resolve(server);
    });
  });
}
module.exports={start};
