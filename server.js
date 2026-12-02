'use strict';
// Minimal Railway entry point. Keep feature logic under src/ for maintenance.
const {server}=require('./src/server/app');
const {start}=require('./src/server/bootstrap');

if(require.main===module){
  start(server).catch(error=>{
    console.error('Web server could not start:',error.message);
    process.exitCode=1;
  });
}
// Export the server for Node's built-in test runner.
module.exports={
  server,
  // Keep the small helper exports available to existing tests or maintenance scripts.
  readJson:require('./src/server/http').readJson,
  limited:require('./src/server/rate-limit').limited,
  csv:require('./src/server/reports').csv
};
