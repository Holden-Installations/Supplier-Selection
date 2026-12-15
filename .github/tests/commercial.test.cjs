'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(process.env.COMMERCIAL_TEST_SOURCE || path.resolve(__dirname,'../../js/commercial.js'),'utf8');
const bootstrap=`
const BOARD_ID=5109239190, SUBITEM_BOARD_ID=5109239328, SUPPLIER_BOARD_ID=5100466671;
const SCOPE_COLS={due:'date4',budget:'numeric_mm9phjd7',status:'status'};
const SUB_COLS={supplier:'board_relation_mm9pdewb',value:'numeric_mm9p27k2',status:'status',quotations:'long_text_mm9pagq4',quotationFiles:'file_mm9phemx',specificationFiles:'file_mm9pee7y',material:'board_relation_mm9p9v9y'};
const state={contextBoard:BOARD_ID,scopes:[]};
const AM={reportApiFailure(){}};
const monday={execute:async()=>{},listen:()=>()=>{}};
const document={addEventListener(){}};
function esc(v){return String(v??'');}
function colOf(i,id){return i.column_values?.find(c=>c.id===id)||{};}
function textOf(i,id){return colOf(i,id).text||'';}
function numOf(i,id){const t=textOf(i,id);return String(t).trim()&&Number.isFinite(Number(t))?Number(t):null;}
function money(v){return String(v??'');} function fmtDate(v){return v||'';}
function emptyQuotationData(){return {version:1,selectedQuoteId:null,quotations:[]};}
function quotationFilesOf(i,id=SUB_COLS.quotationFiles){return (colOf(i,id).files||[]).map(f=>({id:String(f.asset_id),name:f.name,url:f.asset?.url||''}));}
function loadBoard(){} function scopeCard(){return '<section></section>';} function subScopeRow(){return '<tr><td colspan="5"></td><td><div class="row-actions"></div></td></tr>';} function quotationRow(){return '<tr><td></td></tr>';} function render(){} function fetchScopes(){} function subScopeModel(){return {};}
async function queryMonday(q){return mockQuery(q);}
function fetchSupplierRegister(){} function parseQuotationData(){} function saveQuotationData(){} function selectSupplier(){} function quotationFileLink(){} function editBudgetCell(){} function addSubscope(){} function updateSubscope(){} function archiveSubscope(){}
async function fetchQuotationItem(){return mockItem;}
let mockItem, writes=[], mockQuery=async()=>{throw new Error('Unexpected API request');};
`;
function setup(){const c=vm.createContext({console,Date,JSON,Number,String,Promise,Set,Map,Math});vm.runInContext(bootstrap,c);vm.runInContext(source,c,{filename:'commercial.js'});return {c,run:s=>vm.runInContext(s,c)};}
const plain=v=>JSON.parse(JSON.stringify(v));
function installMock(run){run(`
  mockItem={id:'123',column_values:[
    {id:SUB_COLS.quotations,text:''},{id:SUB_COLS.supplier,linked_items:[]},{id:SUB_COLS.value,text:''},{id:SUB_COLS.status,text:'Not Started'},
    {id:SUB_COLS.quotationFiles,files:[{asset_id:'11',name:'quote.pdf'}]}, {id:SUB_COLS.specificationFiles,files:[{asset_id:'12',name:'spec.pdf'}]}
  ]};
  fetchSupplierRegister=async()=>[{id:'100',name:'A',contacts:[]},{id:'101',name:'B',contacts:[]}];
  commercialChange=async(board,id,values)=>{writes.push({board,id,values});for(const [k,v] of Object.entries(values)){const c=colOf(mockItem,k);if(k===SUB_COLS.supplier)c.linked_items=v.item_ids.map(id=>({id:String(id)}));else if(k===SUB_COLS.quotations)c.text=v.text;else if(k===SUB_COLS.status)c.text=v.label;else c.text=v;}};
  function offer(id='q1',supplierId='100',amount=100){return {id,supplierId,supplierName:'Supplier',rfqIssued:'2026-01-01',quotationReceived:'2026-01-02',quotedValue:amount,leadTimeDays:10,assetIds:[],status:'Received'};}
  function comparison(qs,selectedQuoteId=null){return {version:1,selectedQuoteId,quotations:qs};}
`);}
test('money and dates reject invalid or blank required values',()=>{const {run}=setup();assert.equal(run(`commercialMoney('0',true)`),0);assert.equal(run(`commercialMoney('123.45')`),123.45);assert.equal(run(`commercialMoney('')`),null);for(const v of ['-1','1.999','1e3','NaN',''])assert.throws(()=>run(`commercialMoney(${JSON.stringify(v)},true)`));assert.equal(run(`commercialDate('2028-02-29')`),'2028-02-29');assert.throws(()=>run(`commercialDate('2026-02-29')`));});
test('quotation parser normalizes IDs, rejects duplicate suppliers and missing selection',()=>{const {run}=setup();installMock(run);assert.equal(run(`parseQuotationData(JSON.stringify(comparison([offer(7)],'7'))).data.selectedQuoteId`),'7');assert.ok(run(`parseQuotationData(JSON.stringify(comparison([offer('a'),offer('b')]))).error`));assert.ok(run(`parseQuotationData(JSON.stringify(comparison([offer()],'missing'))).error`));});
test('quotation files exclusive, specification files shareable and dates ordered',()=>{const {run}=setup();installMock(run);assert.throws(()=>run(`commercialValidateQuotes(comparison([{...offer(),assetIds:['11']},{...offer('q2','101'),assetIds:['11']}]),mockItem)`));assert.doesNotThrow(()=>run(`commercialValidateQuotes(comparison([{...offer(),specificationAssetIds:['12']},{...offer('q2','101'),specificationAssetIds:['12']}]),mockItem)`));assert.throws(()=>run(`commercialValidateQuotes(comparison([{...offer(),assetIds:['99']}]),mockItem)`));assert.throws(()=>run(`commercialValidateQuotes(comparison([{...offer(),quotationReceived:'2025-01-01'}]),mockItem)`));});
test('save quote, award negotiated amount, and preserve award on subsequent edits',async()=>{const {run}=setup();installMock(run);await run(`saveQuotationData('123',comparison([offer()]),'')`);assert.equal(run(`textOf(mockItem,SUB_COLS.status)`),'Under Review');await run(`saveQuotationData('123',comparison([{...offer(),agreedValue:90}], 'q1'),textOf(mockItem,SUB_COLS.quotations))`);assert.equal(run(`numOf(mockItem,SUB_COLS.value)`),90);assert.equal(run(`colOf(mockItem,SUB_COLS.supplier).linked_items[0].id`),'100');await run(`saveQuotationData('123',comparison([{...offer(),quotedValue:110,agreedValue:90}], 'q1'),textOf(mockItem,SUB_COLS.quotations))`);assert.equal(run(`numOf(mockItem,SUB_COLS.value)`),90);});
test('stale snapshots, unknown suppliers, locked awards, and oversized storage fail without writing',async()=>{const {run}=setup();installMock(run);await assert.rejects(run(`saveQuotationData('123',comparison([offer()]),'stale')`),/changed/);await assert.rejects(run(`saveQuotationData('123',comparison([offer('q1','999')]),'')`),/no longer/);await assert.rejects(run(`saveQuotationData('123',comparison([{...offer(),comments:'x'.repeat(2200)}]),'')`),/limit/);assert.equal(run('writes.length'),0);await run(`saveQuotationData('123',comparison([{...offer(),agreedValue:90}], 'q1'),'')`);run(`colOf(mockItem,SUB_COLS.status).text='Order Placed'`);await assert.rejects(run(`saveQuotationData('123',comparison([{...offer(),agreedValue:80}], 'q1'),textOf(mockItem,SUB_COLS.quotations))`),/locked/);assert.equal(run('writes.length'),1);});
test('material links require exact project relationship, totals stay incomplete until priced',()=>{const {run}=setup();assert.equal(run(`commercialMaterialMatch({projects:['2026-003 | THF072']},{project:'2026-003 | THF072'})`),true);assert.equal(run(`commercialMaterialMatch({projects:['other']},{project:'2026-003 | THF072'})`),false);assert.equal(run(`commercialMaterialMatch({projects:['a','b']},{project:'a'})`),false);assert.equal(run(`commercialEarliest(['2027-01-01','','2026-12-01'])`),'2026-12-01');assert.deepEqual(plain(run(`commercialScopeTotals({budget:200,children:[{value:90,supplierIds:['100'],quotationData:{quotations:[{quotedValue:100,quotationReceived:'2026-01-02'}]}}]})`)),{agreedTotal:90,lowTotal:100,awardVariance:110,quoteVariance:100});assert.equal(run(`commercialScopeTotals({budget:200,children:[{value:90,supplierIds:[]},{value:null}]}).awardVariance`),null);});
test('per-item locks and context guard reject concurrent or cross-board writes',async()=>{const {run}=setup();run(`let release;const first= commercialLock('x',()=>new Promise(r=>release=r));`);await assert.rejects(run(`commercialLock('x',async()=>{})`),/progress/);run('release()');await run('first');await assert.doesNotReject(run(`commercialLock('x',async()=>{})`));run('state.contextBoard=999');await assert.rejects(run(`commercialLock('x',async()=>{})`),/Bulk Orders/);});
test('relation schema drift blocks write rather than guessing board IDs',async()=>{const {run}=setup();run(`mockQuery=async()=>({boards:[{id:String(SUBITEM_BOARD_ID),columns:[{id:COMMERCIAL.materialLink,type:'board_relation',settings:{boardIds:[5109882295]}}],groups:[]} ]});`);await assert.rejects(run(`commercialCheckColumn(SUBITEM_BOARD_ID,COMMERCIAL.materialLink,'board_relation',COMMERCIAL.materialBoard)`),/no longer/);});
