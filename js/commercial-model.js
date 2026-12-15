/* Supplier Selection commercial data model. No browser or monday dependencies. */
(function(root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.SSModel = model;
})(typeof globalThis === 'object' ? globalThis : this, function() {
  'use strict';
  const LIMIT = 2000;
  const key = v => String(v ?? '').trim().toLowerCase();
  const id = v => { const s = String(v ?? ''); if (!/^[1-9]\d*$/.test(s) || !Number.isSafeInteger(Number(s))) throw Error('Invalid item ID.'); return s; };
  const ids = a => [...new Set(a.map(id))].sort();
  const equalIds = (a,b) => JSON.stringify(ids(a)) === JSON.stringify(ids(b));
  const cents = (v, required = false) => {
    if (v == null || String(v).trim() === '') { if (required) throw Error('Enter a value.'); return null; }
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(v).trim())) throw Error('Enter a non-negative amount with up to two decimal places.');
    const n = Math.round(Number(v) * 100);
    if (!Number.isSafeInteger(n)) throw Error('Amount is too large.');
    return n;
  };
  const amount = (v, required = false) => {const c=cents(v,required);return c===null?null:c/100;};
  const sum = a => { const n=a.reduce((s,v)=>s+(cents(v)??0),0); if(!Number.isSafeInteger(n))throw Error('Total is too large.');return n/100; };
  const difference = (a,b) => a==null?null:(cents(a,true)-cents(b,true))/100;
  const lead = (v, required=false) => { if(v==null||String(v).trim()===''){if(required)throw Error('Enter a lead time.');return null;} if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v)))throw Error('Enter a non-negative whole number of days.');return Number(v); };
  const date = v => { if(v==null||v==='')return null; if(!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Invalid date.'); const t=new Date(v+'T00:00:00Z');if(!Number.isFinite(t.getTime())||t.toISOString().slice(0,10)!==v)throw Error('Invalid date.');return v; };
  const name = v => {const s=String(v??'').trim();if(!s||s.length>255)throw Error('Enter a name of 1–255 characters.');return s;};
  const assetIds = v => {if(v==null)return [];if(!Array.isArray(v))throw Error('Invalid document IDs.');return ids(v);};
  function normalize(q){
    if(!q||typeof q!=='object'||!String(q.id??'').trim())throw Error('Invalid quotation ID.');
    const r={...q,id:String(q.id),supplierId:id(q.supplierId),supplierName:String(q.supplierName??''),quotedValue:amount(q.quotedValue),leadTimeDays:lead(q.leadTimeDays),rfqIssued:date(q.rfqIssued),quotationReceived:date(q.quotationReceived),comments:String(q.comments??''),assetIds:assetIds(q.assetIds),agreedValue:amount(q.agreedValue)};
    if(r.rfqIssued&&r.quotationReceived&&r.quotationReceived<r.rfqIssued)throw Error('Receipt date cannot precede request date.');
    if(r.agreedValue!==null){amount(r.quotedValue,true);lead(r.leadTimeDays,true);}
    if(q.specificationAssetIds!==undefined)r.specificationAssetIds=assetIds(q.specificationAssetIds); // retain legacy references
    delete r.status; // status is derived; do not retain conflicting flags
    return r;
  }
  function validate(d){
    if(!d||d.version!==2||!Array.isArray(d.quotations))throw Error('Unsupported quotation data.');
    const q=d.quotations.map(normalize), qids=new Set(), suppliers=new Set(), files=new Set();
    for(const x of q){if(qids.has(x.id)||suppliers.has(x.supplierId))throw Error('Duplicate supplier or quotation.');qids.add(x.id);suppliers.add(x.supplierId);for(const f of x.assetIds){if(files.has(f))throw Error('Quotation document is already assigned to another supplier.');files.add(f);}}
    return {...d,version:2,quotations:q};
  }
  const awards = d => d.quotations.filter(q=>q.agreedValue!==null);
  const awardTotal = d => awards(d).length?sum(awards(d).map(q=>q.agreedValue)):null;
  const awardIds = d => ids(awards(d).map(q=>q.supplierId));
  function parse(raw, linked=[], value=null){
    let d;
    if(!String(raw??'').trim())d={version:2,quotations:[]};
    else {try{d=JSON.parse(raw);}catch{throw Error('Quotation data is not valid JSON. Existing data was not changed.');}}
    if(d?.version===1){
      if(!Array.isArray(d.quotations))throw Error('Invalid legacy quotations.');
      const selected=d.selectedQuoteId==null?null:String(d.selectedQuoteId);
      if(selected&&!d.quotations.some(q=>String(q.id)===selected))throw Error('Legacy selected quotation is missing.');
      const {selectedQuoteId, ...rest}=d;
      d={...rest,version:2,quotations:d.quotations.map(q=>({...q,agreedValue:String(q.id)===selected?amount(value??q.quotedValue,true):null}))};
    }
    d=validate(d);
    // Never overwrite an external/legacy award that is not represented by the quotations.
    if(!equalIds(awardIds(d),linked)||((awardTotal(d)??0)!==(amount(value)??0)))throw Error('Existing supplier links or agreed value do not match quotation data. Resolve the discrepancy before editing awards.');
    return d;
  }
  function serialize(d){const raw=JSON.stringify(validate(d));if(raw.length>LIMIT)throw Error('Quotation storage exceeds 2,000 characters. Shorten comments or remove an unselected supplier; nothing was saved.');return raw;}
  function childStatus(d, current=''){
    if(['Order Placed','Blocked'].includes(current))return current;
    if(awards(d).length)return 'Supplier Selected';
    if(d.quotations.some(q=>q.quotationReceived||q.quotedValue!==null))return 'Under Review';
    if(d.quotations.some(q=>q.rfqIssued))return 'Awaiting Quotation';
    return 'Not Started';
  }
  function scopeStatus(children){
    const states=children.map(c=>c.status||'Not Started');
    if(states.some(s=>!['Not Started','Awaiting Quotation','Under Review','Supplier Selected','Order Placed','Blocked'].includes(s)))throw Error('Unknown sub-scope status.');
    if(states.includes('Blocked'))return 'Blocked';
    if(states.length&&states.every(s=>s==='Order Placed'))return 'Complete';
    if(states.includes('Order Placed'))return 'Partially Ordered';
    return states.some(s=>s!=='Not Started')?'In Progress':'Not Started';
  }
  function totals(children){const budgets=children.map(c=>c.budget).filter(v=>v!==null&&v!==undefined);const budget=budgets.length?sum(budgets):null;const agreed=sum(children.map(c=>c.value));return {budget,agreed,remaining:difference(budget,agreed),missing:children.length-budgets.length,status:scopeStatus(children)};}
  function changeQuote(d, quoteId, patch){let found=false;const quotations=d.quotations.map(q=>{if(q.id!==quoteId)return q;found=true;return {...q,...patch};});if(!found)throw Error('Quotation no longer exists.');return validate({...d,quotations});}
  function setAward(d, quoteId, value){return changeQuote(d,quoteId,{agreedValue:value===null?null:amount(value,true)});}
  function assertUnlocked(status){if(['Order Placed','Blocked'].includes(status))throw Error('Supplier awards are locked for this sub-scope.');}
  function assertArchive(child){if(child.status==='Order Placed'||child.status==='Blocked'||child.dataError||!child.data||awards(child.data).length||child.supplierIds.length||child.value!==null||child.materialIds.length)throw Error('Cannot archive: this sub-scope contains an award, material order, locked status or inconsistent records.');}
  function best(d){const q=d.quotations;const p=q.filter(x=>x.quotedValue!==null).map(x=>x.quotedValue);const l=q.filter(x=>x.leadTimeDays!==null).map(x=>x.leadTimeDays);return {price:p.length?Math.min(...p):null,lead:l.length?Math.min(...l):null};}
  return {LIMIT,key,id,ids,equalIds,amount,sum,difference,lead,date,name,validate,parse,serialize,awards,awardTotal,awardIds,childStatus,scopeStatus,totals,changeQuote,setAward,assertUnlocked,assertArchive,best};
});
