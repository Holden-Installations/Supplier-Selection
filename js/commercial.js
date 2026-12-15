/* Commercial extensions. No token, no local data persistence, no board schema mutation. */
const COMMERCIAL = Object.freeze({
  materialBoard: 5100466517,
  materialLink: 'board_relation_mm9p9v9y',
  materialProject: 'board_relation_mm5ay7h7',
  materialOrder: 'date_mm6hyhyp',
  materialPO: 'date_mm6j3c3d',
  materialSite: 'date_mm5bnvxb',
  materialAward: 'date_mm5a5jyw',
  supplierContacts: ['text_mm5amjzc', 'email_mm9pysxv', 'phone_mm9pk5g5'],
  contactFields: ['email_mma2409z', 'phone_mma2dpt2'],
  scopeStatuses: ['Not Started', 'In Progress', 'Partially Ordered', 'Complete', 'Blocked']
});
const commercialLocks = new Set();
const commercialCache = new Map();
const commercialOriginalScopeCard = scopeCard;
const commercialOriginalRow = subScopeRow;
const commercialOriginalQuotationRow = quotationRow;
const commercialOriginalRender = render;
const commercialOriginalFetchScopes = fetchScopes;
const commercialOriginalSubModel = subScopeModel;
const commercialOriginalQuery = queryMonday;
const commercialOriginalUpdateSubscope = updateSubscope;
const commercialOriginalArchiveSubscope = archiveSubscope;

function commercialId(v) {
  const s = String(v ?? '');
  if (!/^[1-9]\d*$/.test(s) || !Number.isSafeInteger(Number(s))) throw new Error('Invalid item identifier.');
  return s;
}
function commercialName(v) {
  const s = String(v ?? '').trim();
  if (!s || s.length > 255) throw new Error('Enter a name between 1 and 255 characters.');
  return s;
}
function commercialMoney(v, required = false) {
  if (v == null || String(v).trim() === '') {
    if (required) throw new Error('Enter a value.');
    return null;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(v).trim())) throw new Error('Enter a non-negative euro amount with at most two decimal places.');
  const n = Number(v);
  if (!Number.isFinite(n) || !Number.isSafeInteger(Math.round(n * 100))) throw new Error('Amount exceeds the supported range.');
  return n;
}
function commercialDate(v) {
  if (v == null || v === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10) !== v) throw new Error('Invalid date.');
  return v;
}
function commercialKey(v) { return String(v ?? '').trim().toLowerCase(); }
function commercialEarliest(values) { return values.filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v || '')).sort()[0] || ''; }
function commercialVariance(budget, amount) { return budget == null || amount == null ? null : Math.round((budget - amount) * 100) / 100; }
function commercialQuoteDelta(quoted, agreed) { return commercialVariance(quoted, agreed); }
function commercialIds(values) { return [...new Set((values || []).map(commercialId))].sort(); }
function commercialContext() { if (state.contextBoard !== BOARD_ID) throw new Error('Open the app on Bulk Orders.'); }
function commercialSameIds(a,b) { return JSON.stringify(commercialIds(a)) === JSON.stringify(commercialIds(b)); }
function commercialRelationIds(column) {
  if(Array.isArray(column.linked_item_ids)) return commercialIds(column.linked_item_ids);
  if(Array.isArray(column.linked_items)) return commercialIds(column.linked_items.map(i=>i.id));
  throw new Error('Board relationship unavailable.');
}
function commercialJson(v) { return typeof v === 'string' ? JSON.parse(v) : v; }
function commercialNotice(message, type = 'success') { Promise.resolve(monday.execute('notice', {message,type})).catch(() => {}); }
async function commercialLock(key, work) {
  commercialContext();
  if (commercialLocks.has(key)) throw new Error('Another operation is in progress.');
  commercialLocks.add(key);
  try { return await work(); } finally { commercialLocks.delete(key); }
}
async function commercialCached(key, loader, ttl = 60000) {
  const hit = commercialCache.get(key);
  if (hit && Date.now() - hit.time < ttl) return hit.promise;
  const entry = {time:Date.now(), promise: Promise.resolve().then(loader)};
  commercialCache.set(key, entry);
  try { return await entry.promise; } catch (e) { if (commercialCache.get(key) === entry) commercialCache.delete(key); throw e; }
}
async function commercialBoardSchema(boardId) {
  return commercialCached('schema:'+boardId, async () => {
    const data = await commercialOriginalQuery(`query { boards(ids: [${commercialId(boardId)}]) { id columns { id type settings } groups { id title } } }`);
    const board = data?.boards?.find(b => String(b.id) === String(boardId));
    if (!board) throw new Error(`Board ${boardId} is inaccessible.`);
    return board;
  }, 300000);
}
async function commercialCheckColumn(boardId, id, type, target) {
  const board = await commercialBoardSchema(boardId);
  const c = board.columns.find(c => c.id === id);
  if (!c || c.type !== type) throw new Error(`Column ${id} on board ${boardId} is missing or has changed type.`);
  if (target) {
    const settings = commercialJson(c.settings);
    if (!Array.isArray(settings?.boardIds) || settings.boardIds.length !== 1 || String(settings.boardIds[0]) !== String(target)) throw new Error(`Column ${id} no longer links exclusively to board ${target}.`);
  }
  return c;
}
async function commercialCoreSchema() {
  return commercialCached('core-schema', async () => {
    await Promise.all([
      commercialCheckColumn(BOARD_ID, 'subtasks_mm9p49wd', 'subtasks', SUBITEM_BOARD_ID),
      commercialCheckColumn(BOARD_ID, SCOPE_COLS.budget, 'numbers'),
      commercialCheckColumn(BOARD_ID, SCOPE_COLS.due, 'date'),
      commercialCheckColumn(BOARD_ID, SCOPE_COLS.status, 'status'),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.supplier, 'board_relation', SUPPLIER_BOARD_ID),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.value, 'numbers'),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.status, 'status'),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.quotations, 'long_text'),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.quotationFiles, 'file'),
      commercialCheckColumn(SUBITEM_BOARD_ID, SUB_COLS.specificationFiles, 'file')
    ]);
    return true;
  },300000);
}
// All existing mutations also pass the same board/context check.
queryMonday = async function(query) {
  if (/^\s*mutation\b/.test(query)) { commercialContext(); await commercialCoreSchema(); commercialContext(); }
  return commercialOriginalQuery(query);
};
async function commercialPages(boardId, fields) {
  const first = await queryMonday(`query { boards(ids:[${commercialId(boardId)}]) { id items_page(limit:100) { cursor items { ${fields} } } } }`);
  const board = first?.boards?.find(b => String(b.id) === String(boardId));
  if (!board?.items_page) throw new Error(`Unable to load board ${boardId}.`);
  let page = board.items_page;
  const items = [...page.items];
  const cursors = new Set();
  while (page.cursor) {
    if (cursors.has(page.cursor)) throw new Error('Repeated board cursor.');
    cursors.add(page.cursor);
    const next = await queryMonday(`query { next_items_page(limit:100, cursor:${JSON.stringify(page.cursor)}) { cursor items { ${fields} } } }`);
    page = next?.next_items_page;
    if (!page || !Array.isArray(page.items)) throw new Error('Incomplete board results.');
    items.push(...page.items);
  }
  return [...new Map(items.map(item=>[String(item.id),item])).values()];
}
fetchSupplierRegister = async function(force = false) {
  if (force) commercialCache.delete('suppliers');
  return commercialCached('suppliers', async () => {
    const items = await commercialPages(SUPPLIER_BOARD_ID, `id name column_values(ids:${JSON.stringify(COMMERCIAL.supplierContacts)}) { id text } subitems { id name column_values(ids:${JSON.stringify(COMMERCIAL.contactFields)}) { id text } }`);
    return items.map(item => {
      const primary = {name:textOf(item,COMMERCIAL.supplierContacts[0]), email:textOf(item,COMMERCIAL.supplierContacts[1]), phone:textOf(item,COMMERCIAL.supplierContacts[2])};
      const contacts = [primary,...(item.subitems || []).map(s => ({name:s.name,email:textOf(s,COMMERCIAL.contactFields[0]),phone:textOf(s,COMMERCIAL.contactFields[1])}))].filter(c=>c.name||c.email||c.phone);
      return {id:String(item.id), name:item.name, contacts:[...new Map(contacts.map(c=>[JSON.stringify([commercialKey(c.name),commercialKey(c.email),commercialKey(c.phone)]),c])).values()]};
    }).sort((a,b)=>a.name.localeCompare(b.name));
  },60000);
};
function commercialContactMarkup(supplier) {
  if (!supplier) return 'Select a supplier.';
  if (!supplier.contacts.length) return 'No contact information recorded.';
  return supplier.contacts.map(c=>`<div><strong>${esc(c.name || 'Contact')}</strong> ${esc(c.email)} ${esc(c.phone)}</div>`).join('');
}
function commercialAttachContacts(dialog,suppliers) {
  const select = dialog.querySelector('select[name="supplier"]');
  if (!select) return;
  const panel = document.createElement('div'); panel.className='commercial-info'; panel.setAttribute('aria-live','polite');
  select.after(panel);
  function update(){ panel.innerHTML = commercialContactMarkup(suppliers.find(s=>s.id===select.value)); }
  select.addEventListener('change',update); update();
}
async function commercialMaterialSchema() {
  await Promise.all([
    commercialCheckColumn(SUBITEM_BOARD_ID, COMMERCIAL.materialLink, 'board_relation', COMMERCIAL.materialBoard),
    commercialCheckColumn(COMMERCIAL.materialBoard, COMMERCIAL.materialProject, 'board_relation'),
    ...[COMMERCIAL.materialOrder,COMMERCIAL.materialPO,COMMERCIAL.materialSite,COMMERCIAL.materialAward].map(c=>commercialCheckColumn(COMMERCIAL.materialBoard,c,'date'))
  ]);
}
async function commercialMaterials(force = false) {
  if (force) commercialCache.delete('materials');
  return commercialCached('materials', async () => {
    await commercialMaterialSchema();
    const columns=[COMMERCIAL.materialProject,COMMERCIAL.materialOrder,COMMERCIAL.materialPO,COMMERCIAL.materialSite,COMMERCIAL.materialAward];
    const rows=await commercialPages(COMMERCIAL.materialBoard, `id name column_values(ids:${JSON.stringify(columns)}) { id text ... on BoardRelationValue { linked_items { id name } } }`);
    return rows.map(i=>({id:String(i.id),name:i.name,projects:(colOf(i,COMMERCIAL.materialProject).linked_items||[]).map(p=>p.name),order:textOf(i,COMMERCIAL.materialOrder),po:textOf(i,COMMERCIAL.materialPO),site:textOf(i,COMMERCIAL.materialSite),award:textOf(i,COMMERCIAL.materialAward)}));
  },60000);
}
function commercialParent(childId) { return state.scopes.find(s=>s.children.some(c=>c.id===String(childId))); }
function commercialMaterialMatch(row, scope) { return row.projects.length === 1 && commercialKey(row.projects[0])===commercialKey(scope.project); }
subScopeModel = function(item) {
  const model = commercialOriginalSubModel(item);
  const relation=colOf(item,COMMERCIAL.materialLink),linked=relation.linked_items;
  let materialIds=null,supplierIds=model.supplierIds;
  try{materialIds=commercialRelationIds(relation);}catch(e){}
  try{supplierIds=commercialRelationIds(colOf(item,SUB_COLS.supplier));}catch(e){}
  return {...model,supplierIds,materialIds,materialNames:Array.isArray(linked)?linked.map(i=>i.name):[]};
};
fetchScopes = async function() {
  await commercialCoreSchema();
  const scopes=await commercialOriginalFetchScopes();
  // Optional data must not prevent quotation work if access is missing.
  try { state.commercialMaterials=await commercialMaterials(); state.commercialMaterialError=null; }
  catch (e) { state.commercialMaterials=[]; state.commercialMaterialError=e.message; }
  return scopes;
};
function commercialMaterialDetails(child) {
  const rows=(state.commercialMaterials||[]).filter(r=>(child.materialIds||[]).includes(r.id));
  const order=commercialEarliest(rows.map(r=>r.order));
  const po=commercialEarliest(rows.map(r=>r.po));
  const award=commercialEarliest(rows.map(r=>r.award));
  const site=commercialEarliest(rows.map(r=>r.site));
  const missing=child.materialIds==null || rows.length!==child.materialIds.length;
  return `<div class="commercial-info"><strong>Material requirements: ${esc(child.materialIds?.length ?? 'unavailable')}</strong> ${esc(child.materialNames.join(', '))}<br>Target award (material): ${esc(fmtDate(award))} · Order required: ${esc(fmtDate(order))} · PO required: ${esc(fmtDate(po))} · First site install: ${esc(fmtDate(site))}${missing?' · Some linked data is unavailable.':''}${state.commercialMaterialError?' · '+esc(state.commercialMaterialError):''}</div>`;
}
function commercialDialog(title, body, handler, options={}) {
  if (document.querySelector('dialog[open]')) return null;
  const dialog=document.createElement('dialog'); dialog.className='quotation-editor commercial-dialog';
  dialog.innerHTML=`<form><h2>${esc(title)}</h2>${body}<p class="commercial-error" role="alert"></p><div class="editor-actions"><button type="button" data-cancel>Cancel</button><button type="submit" class="primary-btn">${esc(options.saveLabel||'Save')}</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), error=dialog.querySelector('[role="alert"]');
  let busy=false;
  function setBusy(v){busy=v;form.querySelectorAll('button').forEach(b=>b.disabled=v);}
  dialog.querySelector('[data-cancel]').onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const fields=new FormData(form);setBusy(true);error.textContent='';try{await handler(fields,dialog);dialog.close();await loadBoard();}catch(e){error.textContent=e.message||String(e);AM.reportApiFailure(e);}finally{setBusy(false);}});
  dialog.showModal(); return dialog;
}
async function commercialChange(boardId,itemId,values) {
  commercialContext();
  const data=await queryMonday(`mutation { change_multiple_column_values(board_id:${commercialId(boardId)},item_id:${commercialId(itemId)},column_values:${JSON.stringify(JSON.stringify(values))},create_labels_if_missing:false) { id } }`);
  if(String(data?.change_multiple_column_values?.id)!==String(itemId))throw new Error('Write not confirmed. Refresh before retrying.');
}
async function commercialReadScope(id) {
  const d=await queryMonday(`query { items(ids:[${commercialId(id)}]) { id name board { id } group { id title } parent_item { id } subitems { id name } updates(limit:1) { id } column_values(ids:${JSON.stringify(Object.values(SCOPE_COLS))}) { id text } } }`);
  const i=d?.items?.[0];if(!i||String(i.board?.id)!==String(BOARD_ID)||i.parent_item)throw new Error('Invalid scope record.');return i;
}
function commercialScopeSnapshot(i){return JSON.stringify([i.name,i.group?.id,numOf(i,SCOPE_COLS.budget),textOf(i,SCOPE_COLS.due),textOf(i,SCOPE_COLS.status)]);}
function commercialScopeDisplayName(i){const prefix=(i.group?.title||'')+' - ';return i.name.startsWith(prefix)?i.name.slice(prefix.length):i.name;}
async function commercialScopeEditor(id=null) {
  if(document.querySelector('dialog[open]'))return;
  commercialContext();
  const [board, original]=await Promise.all([commercialBoardSchema(BOARD_ID),id?commercialReadScope(id):null]);
  const snapshot=original?commercialScopeSnapshot(original):null;
  const groups=board.groups||[];
  const selectedGroup=original?.group?.id || groups.find(g=>g.title===state.project)?.id || '';
  const status=original?textOf(original,SCOPE_COLS.status):'Not Started';
  const opts=COMMERCIAL.scopeStatuses.map(s=>`<option ${status===s?'selected':''}>${esc(s)}</option>`).join('');
  const dialog=commercialDialog(id?'Edit scope':'Create scope',`<label>Project<select name="group" required ${id?'disabled':''}><option value="">Select project</option>${groups.map(g=>`<option value="${esc(g.id)}" ${g.id===selectedGroup?'selected':''}>${esc(g.title)}</option>`).join('')}</select></label><label>Scope name<input name="name" maxlength="255" required value="${esc(original?commercialScopeDisplayName(original):'')}"></label><label>Budget (€)<input name="budget" type="number" min="0" step="0.01" value="${esc(original?numOf(original,SCOPE_COLS.budget)??'':'')}"></label><label>Required supplier decision / booking order date<input name="due" type="date" value="${esc(original?textOf(original,SCOPE_COLS.due):'')}"></label><label>Scope status<select name="status"><option value="" ${!status?'selected':''}>Not recorded</option>${opts}</select></label><p class="muted">The decision date is the programme date recorded on Bulk Orders. Project cannot be changed here.</p>`,async fields=>commercialLock('scope:'+ (id||'new'),async()=>{
    const groupId=id?selectedGroup:String(fields.get('group'));const group=groups.find(g=>g.id===groupId);if(!group)throw new Error('Invalid project.');
    const shortName=commercialName(fields.get('name'));
    const name=original&&original.name.startsWith(group.title+' - ')?commercialName(group.title+' - '+shortName):shortName;
    const budget=commercialMoney(fields.get('budget')), due=commercialDate(fields.get('due')), nextStatus=String(fields.get('status')||'');
    if(nextStatus&&!COMMERCIAL.scopeStatuses.includes(nextStatus))throw new Error('Invalid scope status.');
    const latestScopes=await commercialOriginalFetchScopes();
    if(latestScopes.some(s=>s.projectId===groupId&&s.id!==String(id)&&commercialKey(s.name)===commercialKey(shortName)))throw new Error('A scope with this name exists in the project.');
    const values={[SCOPE_COLS.budget]:budget==null?'':String(budget),[SCOPE_COLS.due]:due?{date:due}:null};
    if(nextStatus)values[SCOPE_COLS.status]={label:nextStatus};else values[SCOPE_COLS.status]=null;
    let target=id;
    if(id){const latest=await commercialReadScope(id);if(commercialScopeSnapshot(latest)!==snapshot)throw new Error('Scope changed. Reopen the editor.');await commercialChange(BOARD_ID,id,{name,...values});}
    else{const d=await queryMonday(`mutation { create_item(board_id:${BOARD_ID},group_id:${JSON.stringify(groupId)},item_name:${JSON.stringify(name)},column_values:${JSON.stringify(JSON.stringify(values))}) { id } }`);target=d?.create_item?.id;if(!target)throw new Error('Creation not confirmed. Refresh before retrying.');}
    const saved=await commercialReadScope(target);
    if(saved.name!==name||saved.group?.id!==groupId||numOf(saved,SCOPE_COLS.budget)!==budget||textOf(saved,SCOPE_COLS.due)!==(due||'')||textOf(saved,SCOPE_COLS.status)!==nextStatus)throw new Error('Write returned but verification failed. Refresh before retrying.');
    state.expanded.add(String(target)); commercialNotice('Scope saved.');
  }));
  if(dialog&&original){const button=document.createElement('button');button.type='button';button.textContent='Archive empty scope';button.className='danger-btn';dialog.querySelector('.editor-actions').prepend(button);button.onclick=async()=>{if(!window.confirm('Archive this empty scope?'))return;button.disabled=true;try{await commercialLock('scope:'+id,async()=>{const latest=await commercialReadScope(id);if(commercialScopeSnapshot(latest)!==snapshot||!Array.isArray(latest.subitems)||latest.subitems.length||!Array.isArray(latest.updates)||latest.updates.length||numOf(latest,SCOPE_COLS.budget)!=null||textOf(latest,SCOPE_COLS.due)||!['','Not Started'].includes(textOf(latest,SCOPE_COLS.status)))throw new Error('Only unchanged, empty, unbudgeted scopes without updates can be archived.');const d=await queryMonday(`mutation { archive_item(item_id:${commercialId(id)}) { id } }`);if(String(d?.archive_item?.id)!==String(id))throw new Error('Archive not confirmed.');});dialog.close();await loadBoard();}catch(e){dialog.querySelector('[role="alert"]').textContent=e.message;button.disabled=false;}};}
}
editBudgetCell = function(button){return commercialScopeEditor(button.dataset.editBudget).catch(e=>commercialNotice(e.message,'error'));};
async function commercialAddSubscope(scopeId) {
  const original=await commercialReadScope(scopeId);
  commercialDialog('Add sub-scope',`<label>Name<input name="name" required maxlength="255"></label>`,async f=>commercialLock('scope:'+scopeId,async()=>{
    const name=commercialName(f.get('name'));const latest=await commercialReadScope(scopeId);
    if(latest.group?.id!==original.group?.id)throw new Error('Scope project changed.');
    if(latest.subitems.some(s=>commercialKey(s.name)===commercialKey(name)))throw new Error('Sub-scope already exists.');
    const d=await queryMonday(`mutation { create_subitem(parent_item_id:${commercialId(scopeId)},item_name:${JSON.stringify(name)}) { id name } }`);
    if(!d?.create_subitem?.id||d.create_subitem.name!==name)throw new Error('Creation not confirmed. Refresh before retrying.');state.expanded.add(String(scopeId));commercialNotice('Sub-scope created.');
  }));
}
addSubscope = function(id){return commercialAddSubscope(id).catch(e=>commercialNotice(e.message,'error'));};
updateSubscope = function(id,values,original){return commercialLock('sub:'+id,()=>commercialOriginalUpdateSubscope(id,values,original));};
archiveSubscope = function(id,original){return commercialLock('sub:'+id,()=>commercialOriginalArchiveSubscope(id,original));};
async function commercialReadMaterialLink(id){
  const i=await readSubscopeForEdit(id);const c=colOf(i,COMMERCIAL.materialLink);if(!Array.isArray(c.linked_item_ids))throw new Error('Material links unavailable.');return {item:i, ids:commercialIds(c.linked_item_ids)};
}
async function commercialMaterialEditor(id){
  if(document.querySelector('dialog[open]'))return;
  const parent=commercialParent(id);if(!parent)throw new Error('Scope no longer exists.');
  const [old,rows]=await Promise.all([commercialReadMaterialLink(id),commercialMaterials(true)]);
  const allowed=rows.filter(r=>commercialMaterialMatch(r,parent));const byId=new Map(rows.map(r=>[r.id,r]));
  const options=[...allowed,...old.ids.filter(id=>!allowed.some(r=>r.id===id)).map(id=>byId.get(id)||{id,name:'Unavailable material '+id,projects:[]})];
  commercialDialog('Link material requirements',`<p>${esc(parent.project)}. Only material records from this project can be added.</p><input type="search" data-material-search placeholder="Filter material requirements"><div class="commercial-materials">${options.map(r=>`<label data-material-option><input type="checkbox" name="material" value="${esc(r.id)}" ${old.ids.includes(r.id)?'checked':''}> ${esc(r.name)}${commercialMaterialMatch(r,parent)?'':' (existing link outside project or unavailable)'} · Order ${esc(fmtDate(r.order))}</label>`).join('')||'<p>No material requirements for this project.</p>'}</div><p class="muted">Existing mismatched links may be retained or removed; new links must match the project.</p>`,async f=>commercialLock('sub:'+id,async()=>{
    const selected=commercialIds(f.getAll('material'));
    const [latest,fresh,scope]=await Promise.all([commercialReadMaterialLink(id),commercialMaterials(true),commercialReadScope(parent.id)]);
    if(scope.group?.title!==parent.project||String(latest.item.parent_item?.id)!==String(parent.id)||!commercialSameIds(latest.ids,old.ids))throw new Error('Project or material links changed. Reopen.');
    for(const mid of selected)if(!old.ids.includes(mid)&&!fresh.some(r=>r.id===mid&&commercialMaterialMatch(r,parent)))throw new Error('A selected material is no longer available for this project.');
    if(!commercialSameIds(selected,latest.ids))await commercialChange(SUBITEM_BOARD_ID,id,{[COMMERCIAL.materialLink]:{item_ids:selected.map(Number)}});
    const saved=await commercialReadMaterialLink(id);if(!commercialSameIds(saved.ids,selected))throw new Error('Unable to verify material links. Refresh before retrying.');commercialNotice('Material links saved.');
  }));
  const dialog=document.querySelector('dialog[open]');const filter=dialog?.querySelector('[data-material-search]');if(filter)filter.oninput=()=>dialog.querySelectorAll('[data-material-option]').forEach(x=>x.hidden=!commercialKey(x.textContent).includes(commercialKey(filter.value)));
}

// Keep version 1 records compatible; reject ambiguous data instead of silently dropping it.
parseQuotationData = function(raw) {
  if(!raw?.trim())return {data:emptyQuotationData(),error:null};
  try {
    const data=JSON.parse(raw);
    if(data?.version!==1||!Array.isArray(data.quotations))throw new Error('Unsupported quotation data structure.');
    const ids=new Set(), suppliers=new Set();
    data.selectedQuoteId=data.selectedQuoteId==null?null:String(data.selectedQuoteId);
    data.quotations=data.quotations.map(q=>{
      if(!q||typeof q!=='object'||q.id==null||!String(q.id).trim())throw new Error('Invalid quotation identifier.');
      const id=String(q.id), supplierId=commercialId(q.supplierId);
      if(ids.has(id)||suppliers.has(supplierId))throw new Error('Duplicate quotation or supplier. Reconcile this record before editing.');
      ids.add(id);suppliers.add(supplierId);
      return {...q,id,supplierId,assetIds:commercialIds(q.assetIds||[]),...(q.specificationAssetIds?{specificationAssetIds:commercialIds(q.specificationAssetIds)}:{})};
    });
    if(data.selectedQuoteId!==null&&!ids.has(data.selectedQuoteId))throw new Error('Selected quotation is missing.');
    if(data.quotations.some(q=>q.status==='Selected'&&q.id!==data.selectedQuoteId))throw new Error('Conflicting selected quotation records.');
    return {data,error:null};
  }catch(e){return {data:null,error:e.message};}
};
function commercialValidateQuotes(data,latest){
  const parsed=parseQuotationData(JSON.stringify(data));if(parsed.error)throw new Error(parsed.error);
  const qfiles=new Set(quotationFilesOf(latest).map(f=>String(f.id))),sfiles=new Set(quotationFilesOf(latest,SUB_COLS.specificationFiles).map(f=>String(f.id)));
  const assigned=new Set();
  for(const q of parsed.data.quotations){
    if(q.quotedValue!=null)commercialMoney(q.quotedValue);
    if(q.agreedValue!=null)commercialMoney(q.agreedValue);
    if(q.leadTimeDays!=null&&(!Number.isSafeInteger(q.leadTimeDays)||q.leadTimeDays<0))throw new Error('Lead time must be a non-negative whole number.');
    const issued=commercialDate(q.rfqIssued),received=commercialDate(q.quotationReceived);
    if(issued&&received&&received<issued)throw new Error('Quotation received date cannot precede request date.');
    for(const a of q.assetIds){if(!qfiles.has(a)||assigned.has(a))throw new Error('A quotation document is unavailable or assigned to multiple suppliers.');assigned.add(a);}
    for(const a of q.specificationAssetIds||[])if(!sfiles.has(a))throw new Error('A specification document is unavailable.');
  }
  return parsed.data;
}
function commercialAwardValue(selected,previous,stored){
  if(!selected)return null;
  if(selected.agreedValue!=null)return commercialMoney(selected.agreedValue,true);
  if(previous?.id===selected.id&&stored!=null)return commercialMoney(stored,true);
  return commercialMoney(selected.quotedValue,true);
}
function commercialAwardSnapshot(item){return JSON.stringify([textOf(item,SUB_COLS.status),numOf(item,SUB_COLS.value),commercialRelationIds(colOf(item,SUB_COLS.supplier))]);}
saveQuotationData = async function(itemId,data,originalRaw,originalAward=null){
  return commercialLock('sub:'+itemId,async()=>{
    const latest=await fetchQuotationItem(itemId);const raw=textOf(latest,SUB_COLS.quotations);
    if(raw!==originalRaw||(originalAward!==null&&commercialAwardSnapshot(latest)!==originalAward))throw new Error('Quotations or award changed. Reopen the editor.');
    const before=parseQuotationData(raw);if(before.error)throw new Error(before.error);
    data=commercialValidateQuotes(data,latest);
    const old=before.data.quotations.find(q=>q.id===before.data.selectedQuoteId),selected=data.quotations.find(q=>q.id===data.selectedQuoteId);
    const linkedIds=commercialRelationIds(colOf(latest,SUB_COLS.supplier));
    const status=textOf(latest,SUB_COLS.status),locked=['Order Placed','Blocked'].includes(status);
    const stored=numOf(latest,SUB_COLS.value);
    if(old&&!selected)throw new Error('Select a replacement before removing an awarded quotation.');
    // Existing legacy awards cannot be overwritten by adding or editing a bid.
    if(!old&&linkedIds.length&&selected&&(linkedIds.length!==1||!linkedIds.includes(selected.supplierId)))throw new Error('Existing supplier assignment conflicts with the award. Reconcile it before selecting a different supplier.');
    if(old&&(linkedIds.length!==1||linkedIds[0]!==old.supplierId|| (old.agreedValue!=null&&old.agreedValue!==stored)))throw new Error('Stored supplier and quotation award disagree. Reconcile before editing.');
    const award=commercialAwardValue(selected,old,stored);
    const commercialFields=q=>JSON.stringify(q?[q.id,q.supplierId,q.quotedValue,q.leadTimeDays,q.agreedValue??null]:null);
    if(locked&&(commercialFields(old)!==commercialFields(selected)||(selected&&award!==stored)))throw new Error('Award is locked for an ordered or blocked sub-scope.');
    const originalSuppliers=new Set(before.data.quotations.map(q=>q.supplierId));
    const newSuppliers=data.quotations.filter(q=>!originalSuppliers.has(q.supplierId));
    if(newSuppliers.length||(selected&&!locked)){
      const suppliers=await fetchSupplierRegister(true);const ids=new Set(suppliers.map(s=>s.id));
      if(newSuppliers.some(q=>!ids.has(q.supplierId))||(selected&&!ids.has(selected.supplierId)))throw new Error('A supplier is no longer available in the register.');
    }
    let desiredStatus=status;
    const columns={};
    if(selected){
      if(!selected.quotationReceived||!Number.isFinite(selected.quotedValue)||selected.quotedValue<0||!Number.isSafeInteger(selected.leadTimeDays)||selected.leadTimeDays<0)throw new Error('An award requires a received quotation, valid amount and lead time.');
      if(!locked){
        selected.agreedValue=award;
        desiredStatus='Supplier Selected';columns[SUB_COLS.supplier]={item_ids:[Number(selected.supplierId)]};columns[SUB_COLS.value]=String(award);columns[SUB_COLS.status]={label:desiredStatus};
      }
    }else if(!locked&&!linkedIds.length&&stored==null){
      desiredStatus=data.quotations.some(q=>q.quotationReceived)?'Under Review':data.quotations.some(q=>q.rfqIssued)?'Awaiting Quotation':'Not Started';
      columns[SUB_COLS.status]={label:desiredStatus};
    }
    // Normalize the displayed status of the current comparison, not the native order status.
    data.quotations=data.quotations.map(q=>({...q,status:q.id===data.selectedQuoteId?'Selected':q.quotationReceived?'Received':q.rfqIssued?'Requested':'Not Requested'}));
    const serialized=JSON.stringify(data);if(serialized.length>2000)throw new Error(`Quotation storage limit exceeded (${serialized.length}/2000). No changes saved. A larger approved storage model is required.`);
    columns[SUB_COLS.quotations]={text:serialized};
    // Re-read after the supplier-register call; best-effort optimistic concurrency (no CAS in monday).
    const check=await fetchQuotationItem(itemId);
    if(textOf(check,SUB_COLS.quotations)!==raw||textOf(check,SUB_COLS.status)!==status||numOf(check,SUB_COLS.value)!==stored||!commercialSameIds(commercialRelationIds(colOf(check,SUB_COLS.supplier)),linkedIds))throw new Error('Commercial record changed. Reopen the editor.');
    commercialValidateQuotes(data,check);
    await commercialChange(SUBITEM_BOARD_ID,itemId,columns);
    const saved=await fetchQuotationItem(itemId);
    if(textOf(saved,SUB_COLS.quotations)!==serialized)throw new Error('Quotation write could not be verified. Refresh before retrying.');
    if(columns[SUB_COLS.status]&&textOf(saved,SUB_COLS.status)!==desiredStatus)throw new Error('Status write could not be verified. Refresh before retrying.');
    if(columns[SUB_COLS.supplier]&&(!commercialSameIds(commercialRelationIds(colOf(saved,SUB_COLS.supplier)),[selected.supplierId])||numOf(saved,SUB_COLS.value)!==award))throw new Error('Award write could not be verified. Refresh before retrying.');
  });
};
async function commercialAwardEditor(itemId,quoteId){
  if(document.querySelector('dialog[open]'))return;
  const item=await fetchQuotationItem(itemId);const raw=textOf(item,SUB_COLS.quotations),p=parseQuotationData(raw);if(p.error)throw new Error(p.error);
  const q=p.data.quotations.find(q=>q.id===String(quoteId));if(!q)throw new Error('Quotation no longer exists. Refresh the board.');
  const status=textOf(item,SUB_COLS.status);if(['Order Placed','Blocked'].includes(status))throw new Error('Award is locked.');
  if(!q.quotationReceived||!Number.isFinite(q.quotedValue)||!Number.isSafeInteger(q.leadTimeDays))throw new Error('Complete the quotation before awarding.');
  const old=p.data.quotations.find(q=>q.id===p.data.selectedQuoteId);
  const amount=commercialAwardValue(q,old,numOf(item,SUB_COLS.value));
  commercialDialog(old?.id===q.id?'Edit agreed value':'Award supplier',`<p><strong>${esc(q.supplierName||q.supplierId)}</strong> · Quoted ${esc(money(q.quotedValue))}</p><label>Agreed value (€)<input type="number" min="0" step="0.01" required name="agreed" value="${esc(amount)}"></label><p class="muted">Saving sets the successful supplier and agreed value. It does not create a purchase order.</p>`,async f=>{
    const value=commercialMoney(f.get('agreed'),true);
    const data={...p.data,selectedQuoteId:q.id,quotations:p.data.quotations.map(x=>({...x,...(x.id===q.id?{agreedValue:value,status:'Selected'}:{status:x.quotationReceived?'Received':x.rfqIssued?'Requested':'Not Requested'})}))};
    await saveQuotationData(itemId,data,raw,commercialAwardSnapshot(item));commercialNotice('Award saved.');
  },{saveLabel:'Save award'});
}
selectSupplier = function(itemId,quoteId){return commercialAwardEditor(itemId,quoteId).catch(e=>commercialNotice(e.message,'error'));};
async function commercialMarkOrdered(id){
  const item=await fetchQuotationItem(id),raw=textOf(item,SUB_COLS.quotations),p=parseQuotationData(raw);if(p.error)throw new Error(p.error);
  const quote=p.data.quotations.find(q=>q.id===p.data.selectedQuoteId),stored=numOf(item,SUB_COLS.value);
  if(!quote||stored==null||textOf(item,SUB_COLS.status)!=='Supplier Selected')throw new Error('Only a confirmed award can be marked ordered.');
  commercialDialog('Mark order placed',`<p>Confirm that the order was actually placed with ${esc(quote.supplierName)} for ${esc(money(stored))}.</p><label><input type="checkbox" required name="confirmed"> Order has been placed outside this app.</label>`,async()=>commercialLock('sub:'+id,async()=>{
    const latest=await fetchQuotationItem(id);
    if(textOf(latest,SUB_COLS.quotations)!==raw||numOf(latest,SUB_COLS.value)!==stored||textOf(latest,SUB_COLS.status)!=='Supplier Selected'||!commercialSameIds(commercialRelationIds(colOf(latest,SUB_COLS.supplier)),[quote.supplierId]))throw new Error('Award changed. Reopen.');
    await commercialChange(SUBITEM_BOARD_ID,id,{[SUB_COLS.status]:{label:'Order Placed'}});
    const saved=await fetchQuotationItem(id);if(textOf(saved,SUB_COLS.status)!=='Order Placed')throw new Error('Order status not verified. Refresh.');commercialNotice('Order marked placed.');
  }),{saveLabel:'Confirm order placed'});
}
// Documents retain their actual monday asset IDs. No public asset URL or credential is stored.
const commercialOriginalFiles = quotationFilesOf;
quotationFilesOf = function(item,columnId=SUB_COLS.quotationFiles){return commercialOriginalFiles(item,columnId).map(f=>({...f,itemId:String(item.id),columnId}));};
quotationFileLink = function(file){
  if(!file)return 'File unavailable';
  return `<button type="button" class="commercial-file" data-file-id="${esc(file.id)}" data-file-item="${esc(file.itemId)}" data-file-column="${esc(file.columnId)}">${esc(file.name)} · Preview</button>${/^https:\/\//i.test(file.url||'')?` <a href="${esc(file.url)}" target="_blank" rel="noopener noreferrer">Open file</a>`:''}`;
};
async function commercialPreview(button){
  commercialContext();const itemId=commercialId(button.dataset.fileItem),assetId=commercialId(button.dataset.fileId),columnId=button.dataset.fileColumn;
  if(![SUB_COLS.quotationFiles,SUB_COLS.specificationFiles].includes(columnId))throw new Error('Invalid document column.');
  const item=await fetchQuotationItem(itemId);if(!quotationFilesOf(item,columnId).some(f=>f.id===assetId))throw new Error('Document no longer exists. Refresh.');
  await monday.execute('openFilesDialog',{boardId:SUBITEM_BOARD_ID,itemId:Number(itemId),columnId,assetId:Number(assetId)});
}
async function commercialDocuments(id){
  if(document.querySelector('dialog[open]'))return;
  commercialContext();const initial=await fetchQuotationItem(id);
  if(document.querySelector('dialog[open]'))return;
  const dialog=document.createElement('dialog');dialog.className='quotation-editor commercial-dialog';
  dialog.innerHTML=`<h2>Manage documents</h2><p class="muted">Upload to this sub-scope. Associate a quotation file with its supplier in Edit Quotation.</p><h3>Quotation files</h3><div data-file-list="quotes"></div><button type="button" data-upload="quotes">Upload quotation</button><h3>Specification files</h3><div data-file-list="specs"></div><button type="button" data-upload="specs">Upload specification</button><p class="commercial-error" role="alert"></p><div class="editor-actions"><button type="button" data-doc-refresh>Refresh files</button><button type="button" data-doc-close>Close</button></div>`;
  document.body.append(dialog);let busy=false,timer,seq=0;
  const error=dialog.querySelector('[role="alert"]');
  const col={quotes:SUB_COLS.quotationFiles,specs:SUB_COLS.specificationFiles};
  function display(item){for(const [key,column] of Object.entries(col)){const files=quotationFilesOf(item,column);dialog.querySelector(`[data-file-list="${key}"]`).innerHTML=files.map(f=>`<div>${quotationFileLink(f)}</div>`).join('')||'<p class="muted">No documents.</p>';}}
  async function refresh(){const request=++seq;const item=await fetchQuotationItem(id);if(dialog.open&&request===seq)display(item);}
  function fail(e){if(dialog.open)error.textContent=e.message||String(e);}
  const unsub=monday.listen('events',({data})=>{if(dialog.open&&data?.type==='change_column_value'&&String(data.itemId)===String(id)){clearTimeout(timer);timer=setTimeout(()=>refresh().catch(fail),500);}});
  dialog.addEventListener('close',()=>{clearTimeout(timer);if(typeof unsub==='function')unsub();dialog.remove();loadBoard();},{once:true});
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.querySelector('[data-doc-close]').onclick=()=>{if(!busy)dialog.close();};
  dialog.querySelector('[data-doc-refresh]').onclick=()=>refresh().catch(fail);
  for(const btn of dialog.querySelectorAll('[data-upload]'))btn.onclick=async()=>{if(busy)return;busy=true;btn.disabled=true;error.textContent='';try{commercialContext();await commercialCoreSchema();await monday.execute('triggerFilesUpload',{boardId:SUBITEM_BOARD_ID,itemId:Number(commercialId(id)),columnId:col[btn.dataset.upload]});await refresh();}catch(e){fail(e);}finally{busy=false;btn.disabled=false;}};
  display(initial);dialog.showModal();
}
async function commercialSupplierContacts(supplierId){
  const suppliers=await fetchSupplierRegister();const s=suppliers.find(s=>s.id===supplierId);if(!s)throw new Error('Supplier is unavailable.');
  if(document.querySelector('dialog[open]'))return;const dialog=document.createElement('dialog');dialog.className='quotation-editor commercial-dialog';dialog.innerHTML=`<h2>${esc(s.name)}</h2><div class="commercial-info">${commercialContactMarkup(s)}</div><button type="button">Close</button>`;document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
function commercialScopeTotals(scope){
  const children=scope.children||[];
  const agreed=children.map(c=>c.supplierIds?.length===1?c.value:null);
  const lows=children.map(c=>{const values=(c.quotationData?.quotations||[]).filter(q=>q.quotationReceived&&Number.isFinite(q.quotedValue)).map(q=>q.quotedValue);return values.length?Math.min(...values):null;});
  const sumComplete=values=>values.length&&values.every(v=>Number.isFinite(v))?Math.round(values.reduce((a,b)=>a+b,0)*100)/100:null;
  const agreedTotal=sumComplete(agreed),lowTotal=sumComplete(lows);
  return {agreedTotal,lowTotal,awardVariance:commercialVariance(scope.budget,agreedTotal),quoteVariance:commercialVariance(scope.budget,lowTotal)};
}
scopeCard = function(scope,children){
  const x=commercialScopeTotals(scope);
  const summary=`<div class="commercial-summary"><button type="button" data-commercial-scope="${esc(scope.id)}">Edit scope</button><span>Budget less lowest received quotes: <strong>${esc(money(x.quoteVariance))}</strong></span><span>Budget less agreed awards: <strong>${esc(money(x.awardVariance))}</strong></span><small>Variance shown only when every sub-scope has a value. Positive = under budget.</small></div>`;
  return commercialOriginalScopeCard(scope,children).replace('</section>',summary+'</section>');
};
subScopeRow = function(child){
  let html=commercialOriginalRow(child);
  html=html.replace('<div class="row-actions">',`<div class="row-actions"><button type="button" data-commercial-material="${esc(child.id)}">Materials (${esc(child.materialIds?.length??'?')})</button>${child.status==='Supplier Selected'?`<button type="button" data-commercial-ordered="${esc(child.id)}">Mark ordered</button>`:''}`);
  return html.replace('<td colspan="5">','<td colspan="5">'+commercialMaterialDetails(child));
};
quotationRow = function(q,data,child){
  let html=commercialOriginalQuotationRow(q,data,child);
  const selected=q.id===data.selectedQuoteId;
  const diff=selected?commercialQuoteDelta(q.quotedValue,child.value):null;
  const details=`<small><button type="button" data-commercial-contact="${esc(q.supplierId)}">Contacts</button>${selected?` · Agreed ${esc(money(child.value))} · Quote less award ${esc(money(diff))}`:''}</small>`;
  html=html.replace('<td>','<td>'+details);
  if(selected&&!['Order Placed','Blocked'].includes(child.status))html=html.replace('<div class="row-actions">',`<div class="row-actions"><button type="button" data-commercial-award="${esc(q.id)}" data-commercial-award-item="${esc(child.id)}">Edit award</button>`);
  return html;
};
render = function(){
  commercialOriginalRender();const filters=document.querySelector('#app .filters');
  if(filters){const b=document.createElement('button');b.type='button';b.className='primary-btn';b.dataset.commercialNewScope='1';b.textContent='+ Scope';b.disabled=!state.lastLoaded||!!state.error;filters.append(b);}
};
// Events for the custom interface, including controls in modal dialogs.
document.addEventListener('click',event=>{
  const b=event.target.closest?.('button');if(!b||b.disabled)return;
  let task;
  if(b.hasAttribute('data-commercial-new-scope'))task=()=>commercialScopeEditor();
  else if(b.dataset.commercialScope)task=()=>commercialScopeEditor(b.dataset.commercialScope);
  else if(b.dataset.commercialMaterial)task=()=>commercialMaterialEditor(b.dataset.commercialMaterial);
  else if(b.dataset.commercialDocs)task=()=>commercialDocuments(b.dataset.commercialDocs);
  else if(b.dataset.commercialAward)task=()=>commercialAwardEditor(b.dataset.commercialAwardItem,b.dataset.commercialAward);
  else if(b.dataset.commercialOrdered)task=()=>commercialMarkOrdered(b.dataset.commercialOrdered);
  else if(b.dataset.commercialContact)task=()=>commercialSupplierContacts(b.dataset.commercialContact);
  else if(b.dataset.fileId)task=()=>commercialPreview(b);
  if(task){event.preventDefault();Promise.resolve().then(task).catch(e=>{AM.reportApiFailure(e);commercialNotice(e.message,'error');});}
});
