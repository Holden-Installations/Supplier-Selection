'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/<html[\s>]/i);assert.match(html,/<\/html>/i);
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi)].map(m=>m[1]);
const expected=['./js/monitoring.js','./js/vendor/monday-sdk.js','./js/config.js','./js/monday-api.js','./js/state.js','./js/utils.js','./js/quotations.js','./js/data-loader.js','./js/view-model.js','./js/quotation-view.js','./js/render.js','./js/scopes.js','./js/events.js','./js/subscopes.js','./js/quotation-editor.js','./js/commercial.js','./js/app.js'];
assert.deepEqual(scripts,expected,'Unexpected application script load order');
const contents=[];
for(const src of scripts){const file=path.resolve(root,src);assert.ok(file.startsWith(root+path.sep));const data=fs.readFileSync(file,'utf8');new vm.Script(data,{filename:src});if(src!=='./js/monitoring.js'&&src!=='./js/vendor/monday-sdk.js')contents.push(data);console.log('Syntax passed: '+src);}
// All application scripts share a classic-script global scope. Detect collisions.
new vm.Script(contents.join('\n;\n'),{filename:'combined-app.js'});
for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
assert.match(html,/\.\/css\/styles\.css\?v=18/);assert.ok(fs.statSync(path.join(root,'css/styles.css')).size>0);
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
assert.ok(read('js/config.js').includes('v21-commercial-integrity'));
assert.ok(read('js/config.js').includes('material: "board_relation_mm9p9v9y"'));
assert.ok(read('js/quotation-editor.js').includes('commercialAttachContacts(dialog, suppliers)'));
assert.ok(read('js/quotation-view.js').includes('data-commercial-docs'));
assert.ok(!read('js/quotation-view.js').includes('data-item='));
assert.ok(read('js/quotation-editor.js').includes('commercialAwardSnapshot(item)'));
console.log('Static production assets, global declaration compatibility, script order and integration anchors: PASS');
