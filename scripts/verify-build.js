'use strict';
// This project serves plain HTML/CSS/JS. Railway's build step validates the deployment;
// it does not bundle, minify, or change the supplied PESO registration form.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const required=[
  'server.js', 'package.json', 'sql/schema.sql',
  'src/core/store.js', 'src/core/security.js', 'src/core/validation.js', 'src/core/programs.js',
  'src/services/google.js','src/services/pdf.js',
  'src/server/app.js','src/server/bootstrap.js','src/server/router.js',
  'src/server/routes/drafts.js','src/server/routes/applications.js','src/server/routes/staff.js',
  'public/index.html','public/programs.html','public/registration.html',
  'src/server/views/pesoadmin.html','public/privacy.html',
  'public/css/base.css','public/css/landing.css','public/css/programs.css',
  'public/css/registration.css','public/css/admin.css',
  'public/css/landing-modern.css','public/css/programs-modern.css','public/css/registration-modern.css',
  'public/js/landing.js','public/js/programs.js','public/js/registration.js','public/js/admin.js',
  'public/img/peso-logo.png','public/img/rosario-seal.png',
  'public/img/skillpass.webp','public/img/tropa-negosyo-trabaho.webp',
  'public/img/sagip-trabaho.webp','public/img/kahanap.webp',
  'public/img/match-fund-lgu.webp','public/img/tulong-aral.webp',
  'public/img/trabahong-dagat.webp'
];
const missing=required.filter(file=>!fs.existsSync(path.join(root,file)));
if(missing.length){console.error('Missing deployment files:',missing.join(', '));process.exit(1);}
let checked=0;
function checkJs(directory){
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    const location=path.join(directory,entry.name);
    if(entry.isDirectory())checkJs(location);
    else if(entry.name.endsWith('.js')){
      const result=spawnSync(process.execPath,['--check',location],{encoding:'utf8'});
      if(result.status!==0){console.error('JavaScript syntax error:',path.relative(root,location),result.stderr);process.exit(1);}
      checked++;
    }
  }
}
for(const folder of ['src','public/js','scripts']) checkJs(path.join(root,folder));
// Test files are optional in the deployed repository. Validate them when present,
// without failing production builds when the tests/ directory is omitted.
const testsDir = path.join(root,'tests');
if (fs.existsSync(testsDir) && fs.statSync(testsDir).isDirectory()) checkJs(testsDir);
const entryResult=spawnSync(process.execPath,['--check',path.join(root,'server.js')],{encoding:'utf8'});
if(entryResult.status!==0){console.error(entryResult.stderr);process.exit(1);}
console.log(`Build verification passed: ${checked+1} JavaScript files and ${required.length} required project files. No compilation needed.`);
