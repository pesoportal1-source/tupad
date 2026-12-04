'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Homepage features the consistent white 07 flagship card',()=>{
  const html=read('public/index.html');
  const css=read('public/css/landing-modern.css');
  assert.match(html,/class="showcase__sticker showcase__sticker--clean"/);
  assert.match(html,/<strong>07<\/strong><span>FLAGSHIP<br>INNOVATIONS<\/span>/);
  assert.match(css,/\.showcase__sticker--clean\{/);
  assert.match(css,/aspect-ratio:auto/);
  assert.match(css,/transform:none/);
});

test('All public pages use the new marker-free interaction animation',()=>{
  for(const page of ['public/index.html','public/programs.html','public/registration.html']){
    const html=read(page);
    assert.match(html,/interaction-feedback\.css\?v=14/);
    assert.match(html,/interaction-feedback\.js\?v=14/);
  }
  const js=read('public/js/interaction-feedback.js');
  const css=read('public/css/interaction-feedback.css');
  assert.match(css,/tupad-button-bounce/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(js,/just-clicked/);
  assert.doesNotMatch(js,/tap-feedback-marker|marker\.textContent|['"]✓['"]/);
  assert.doesNotMatch(css,/tap-feedback-marker/);
});

test('Program grid no longer tracks Viewed labels or session state',()=>{
  const js=read('public/js/programs.js');
  const css=read('public/css/programs-modern.css');
  assert.doesNotMatch(js,/is-viewed|viewedKey|tupadViewedPrograms/);
  assert.doesNotMatch(css,/is-viewed|✓ Viewed/);
  assert.match(js,/compact-detail-next/);
  assert.match(js,/compact-detail-prev/);
});
