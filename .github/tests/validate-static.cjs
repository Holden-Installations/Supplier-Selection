'use strict';
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/<html[\s>]/i);assert.match(html,/<\/html>/i);
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi)].map(m=>m[1].split('?')[0]);
const expected=['./js/monitoring.js','./js/vendor/monday-sdk.js','./js/config.js','./js/monday-api.js','./js/utils.js','./js/commercial-model.js','./js/app.js'];
assert.deepEqual(scripts,expected,'Unexpected application script load order');const sources=[];
for(const src of scripts){const f=path.resolve(root,src);assert.ok(f.startsWith(root+path.sep));const s=fs.readFileSync(f,'utf8');new vm.Script(s,{filename:src});if(!src.includes('/vendor/')&&!src.includes('monitoring.js'))sources.push(s);console.log('Syntax passed: '+src);}
new vm.Script(sources.join('\n;\n'),{filename:'combined-app.js'});assert.match(html,/\.\/css\/styles\.css\?v=22/);assert.ok(fs.statSync(path.join(root,'css/styles.css')).size>0);const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');const config=fs.readFileSync(path.join(root,'js/config.js'),'utf8');assert.match(config,/v22-restricted-commercial/);assert.match(app,/numeric_mma2avet/);assert.ok(!/openItemCard|create_item\s*\(|data-action="edit-scope"|data-action="new-scope"|data-action="material"/.test(app),'An excluded control is present');assert.match(app,/create_subitem/);assert.match(app,/openFilesDialog/);assert.match(app,/triggerFilesUpload/);assert.match(app,/M\.awardIds/);assert.match(app,/M\.totals/);console.log('Static deployment package and restricted control checks: PASS');
