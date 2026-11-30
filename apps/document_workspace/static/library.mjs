export function filterDocuments(documents, filters) {
 const words=String(filters.query||'').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 const matches=documents.filter(doc=>{
  const text=(doc.name+' '+(doc.tags||[]).join(' ')).toLocaleLowerCase();
  return (filters.archive==='all'||!!doc.archived===(filters.archive==='archived'))
   &&(!filters.starred||doc.starred)&&(!filters.format||doc.format===filters.format)
   &&(!filters.tag||(doc.tags||[]).some(t=>t.toLocaleLowerCase()===filters.tag))
   &&words.every(word=>text.includes(word));
 });
 return matches.sort((a,b)=>filters.sort==='name'?a.name.localeCompare(b.name):
  filters.sort==='favorites'?(Number(b.starred)-Number(a.starred)||b.created_at.localeCompare(a.created_at)):
  b.created_at.localeCompare(a.created_at)||a.name.localeCompare(b.name));
}
export function documentLibrary({api,esc,uid,icon,units,fileSize,dateLabel,getProject,onSaved,notice}) {
 let project=null,filters={query:'',archive:'active',starred:false,tag:'',format:'',sort:'newest'};
 const pending=new Set();
 function cards(documents,projectId){
  if(project!==projectId){project=projectId;filters={query:'',archive:'active',starred:false,tag:'',format:'',sort:'newest'};}
  const tags=[...new Set(documents.flatMap(d=>(d.tags||[]).map(t=>t.toLocaleLowerCase())))].sort();
  if(filters.tag&&!tags.includes(filters.tag))filters.tag='';
  return `<div class="library-filters"><label>Find documents<input id="library-query" type="search" maxlength="300" placeholder="Search names or tags" value="${esc(filters.query)}"></label><label>View<select id="library-archive"><option value="active">Active documents</option><option value="archived">Archived documents</option><option value="all">All documents</option></select></label><label>Format<select id="library-format"><option value="">All formats</option><option value="pdf">PDF</option><option value="docx">Word</option><option value="md">Markdown</option><option value="txt">Text</option></select></label><label>Tag<select id="library-tag"><option value="">All tags</option>${tags.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select></label><label>Sort<select id="library-sort"><option value="newest">Newest first</option><option value="name">Name</option><option value="favorites">Favorites first</option></select></label><label class="library-star-filter"><input id="library-starred" type="checkbox" ${filters.starred?'checked':''}>Favorites only</label><button id="library-clear" class="text-button">Clear filters</button></div><p id="library-count" role="status" aria-live="polite"></p><div class="document-grid" id="library-grid">${documents.map(d=>`<article class="document-item" data-library-document="${esc(d.id)}"><button class="document-card" data-document="${esc(d.id)}" aria-label="Read ${esc(d.name)}"><div class="document-thumbnail"><div class="mini-paper">${icon('file')}<i></i><i></i><i></i><i></i></div>${d.archived?'<span class="document-archive-badge">Archived</span>':''}</div><div class="document-card-info"><strong class="document-card-name">${esc(d.name)}</strong><div class="document-card-meta"><span>${d.pages} ${units(d)} · ${fileSize(d.bytes)}</span><span>${dateLabel(d.created_at)}</span></div></div></button><div class="document-tags">${(d.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('')||'<small>No tags</small>'}</div><div class="document-actions"><button class="text-button" data-star="${esc(d.id)}" aria-label="${d.starred?'Remove from':'Add to'} favorites: ${esc(d.name)}" aria-pressed="${!!d.starred}">${d.starred?'★ Favorite':'☆ Favorite'}</button><button class="text-button" data-organize="${esc(d.id)}">Manage document</button></div></article>`).join('')}</div><div class="empty-state" id="library-no-match" hidden><h2>No documents match these filters.</h2><p>Try another search, show archived documents, or clear the filters.</p></div>`;
 }
 function bind(root,documents){
  if(!root.querySelector('#library-grid'))return;
  const id=project;
  for(const key of ['archive','format','tag','sort'])root.querySelector('#library-'+key).value=filters[key];
  function apply(){const matched=filterDocuments(documents,filters),ids=new Set(matched.map(d=>d.id)),grid=root.querySelector('#library-grid');
   root.querySelectorAll('[data-library-document]').forEach(card=>card.hidden=!ids.has(card.dataset.libraryDocument));
   for(const doc of matched)grid.append(root.querySelector(`[data-library-document="${doc.id}"]`));
   root.querySelector('#library-count').textContent=`${matched.length} of ${documents.length} documents · ${documents.filter(d=>d.archived).length} archived`;
   root.querySelector('#library-no-match').hidden=matched.length!==0;
  }
  root.querySelector('#library-query').addEventListener('input',e=>{filters.query=e.target.value;apply();});
  for(const key of ['archive','format','tag','sort'])root.querySelector('#library-'+key).addEventListener('change',e=>{filters[key]=e.target.value;apply();});
  root.querySelector('#library-starred').addEventListener('change',e=>{filters.starred=e.target.checked;apply();});
  root.querySelector('#library-clear').addEventListener('click',()=>{filters={query:'',archive:'active',starred:false,tag:'',format:'',sort:'newest'};root.querySelector('#library-query').value='';for(const key of ['archive','format','tag','sort'])root.querySelector('#library-'+key).value=filters[key];root.querySelector('#library-starred').checked=false;apply();});
  root.querySelectorAll('[data-organize]').forEach(button=>button.addEventListener('click',()=>edit(documents.find(d=>d.id===button.dataset.organize),id)));
  root.querySelectorAll('[data-star]').forEach(button=>button.addEventListener('click',async()=>{
   const doc=documents.find(d=>d.id===button.dataset.star);if(pending.has(doc.id))return;pending.add(doc.id);button.disabled=true;
   try{await api(`/api/projects/${uid(id)}/documents/${uid(doc.id)}/organize`,{method:'POST',body:{name:doc.name,tags:doc.tags||[],starred:!doc.starred,archived:!!doc.archived,revision:doc.organization_revision||0}});await onSaved(id);}
   catch(e){notice(e.message);await onSaved(id);}finally{pending.delete(doc.id);button.disabled=false;}
  }));apply();
 }
 function edit(doc,id){
  if(!doc||getProject()!==id)return;
  const dialog=document.createElement('dialog');dialog.className='evidence-dialog';
  dialog.innerHTML=`<form><h2>Manage document</h2><label>Document name<input name="name" required maxlength="180" value="${esc(doc.name)}"></label><p>Keep the .${esc(doc.format)} extension. Renaming keeps the file contents and existing citations.</p><label>Tags<input name="tags" maxlength="247" value="${esc((doc.tags||[]).join(', '))}" placeholder="For example: policies, vendor-a, reviewed"></label><p>Separate tags with commas · up to eight tags · 30 characters each.</p><label class="library-check"><input type="checkbox" name="starred" ${doc.starred?'checked':''}>Favorite</label><label class="library-check"><input type="checkbox" name="archived" ${doc.archived?'checked':''}>Archive document</label><p>Archived documents leave automatic project searches and new evidence-table selections. Original files, notes, and saved citations remain available. Uncheck Archive to restore.</p><p role="alert" class="evidence-error"></p><div class="evidence-actions"><button type="button" class="secondary-button" data-cancel>Cancel</button><button type="submit" class="primary-button">Save document</button></div></form>`;
  document.body.append(dialog);dialog.showModal();dialog.querySelector('[name=name]').focus();dialog.addEventListener('close',()=>dialog.remove());dialog.querySelector('[data-cancel]').addEventListener('click',()=>dialog.close());
  dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const save=dialog.querySelector('[type=submit]');save.disabled=true;
   try{await api(`/api/projects/${uid(id)}/documents/${uid(doc.id)}/organize`,{method:'POST',body:{name:dialog.querySelector('[name=name]').value,tags:dialog.querySelector('[name=tags]').value.split(',').map(t=>t.trim()).filter(Boolean),starred:dialog.querySelector('[name=starred]').checked,archived:dialog.querySelector('[name=archived]').checked,revision:doc.organization_revision||0}});await onSaved(id);dialog.close();}
   catch(error){dialog.querySelector('[role=alert]').textContent=error.message;save.disabled=false;}
  });
 }
 return {cards,bind};
}
